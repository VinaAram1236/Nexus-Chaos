import * as THREE from 'three';
import type { GameState, PlayerState } from '@nexus-chaos/shared';
import { ARENA_SIZE, MAP_PRESETS, TRACK_RADIUS, TRACK_WIDTH } from '@nexus-chaos/shared';

const STATIC_PREVIEW =
  import.meta.env.VITE_STATIC_MODE === 'true' ||
  location.protocol === 'file:' ||
  location.hostname.endsWith('.github.io');

interface VehicleMesh {
  group: THREE.Group;
  body: THREE.Mesh;
  nameSprite?: THREE.Sprite;
  targetPosition: THREE.Vector3;
  targetYaw: number;
}

export class Renderer3D {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private vehicles = new Map<string, VehicleMesh>();
  private projectiles = new Map<string, THREE.Mesh>();
  private traps = new Map<string, THREE.Mesh>();
  private checkpoints: THREE.Mesh[] = [];
  private boosts = new Map<string, THREE.Mesh>();
  private trackMesh: THREE.Mesh = new THREE.Mesh();
  private ground: THREE.Mesh = new THREE.Mesh();
  private grid: THREE.GridHelper = new THREE.GridHelper();
  private running = false;
  private localId = '';
  private targetCam = new THREE.Vector3();
  private currentMapId: keyof typeof MAP_PRESETS = 'neon';

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();

    // Background: Bright Cyber Deep Purple
    this.scene.background = new THREE.Color(0x12002b);
    this.scene.fog = new THREE.Fog(0x12002b, 80, 250);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !STATIC_PREVIEW });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, STATIC_PREVIEW ? 1 : 2));
    this.renderer.shadowMap.enabled = !STATIC_PREVIEW;

    this.setupLights();
    this.setupArena();
    this.trackMesh = this.createTrack();
    this.scene.add(this.trackMesh);
    this.applyMapTheme('neon');

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private setupLights(): void {
    // Ambient Light: Magenta Tint
    const ambient = new THREE.AmbientLight(0x8822ff, 0.8);
    this.scene.add(ambient);

    // Directional Sunlight: Bright Cyan Glow
    const sun = new THREE.DirectionalLight(0x00ffff, 1.5);
    sun.position.set(50, 80, 30);
    sun.castShadow = !STATIC_PREVIEW;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -120;
    sun.shadow.camera.right = 120;
    sun.shadow.camera.top = 120;
    sun.shadow.camera.bottom = -120;
    this.scene.add(sun);

    // Arena Point Light: Neon Pink Highlight
    const rim = new THREE.PointLight(0xff007f, 1.5, 200);
    rim.position.set(0, 30, 0);
    this.scene.add(rim);
  }

  private setupArena(): void {
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE),
      new THREE.MeshStandardMaterial({ color: 0x1f083a, roughness: 0.7 })
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.grid = new THREE.GridHelper(ARENA_SIZE, 40, 0x00ffff, 0x6600cc);
    this.grid.position.y = 0.01;
    this.scene.add(this.grid);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xff007f,
      emissive: 0x99004d,
      transparent: true,
      opacity: 0.5
    });
    const wallGeo = new THREE.BoxGeometry(ARENA_SIZE, 8, 1);
    const half = ARENA_SIZE / 2;
    for (const [x, z, ry] of [[0, -half, 0], [0, half, 0], [-half, 0, Math.PI / 2], [half, 0, Math.PI / 2]] as const) {
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(x, 4, z);
      wall.rotation.y = ry;
      this.scene.add(wall);
    }
  }

  private applyMapTheme(mapId: keyof typeof MAP_PRESETS): void {
    const preset = MAP_PRESETS[mapId] ?? MAP_PRESETS.neon;
    this.currentMapId = mapId;

    this.ground.material = new THREE.MeshStandardMaterial({ color: preset.groundColor, roughness: 0.7 });
    this.grid.material = new THREE.LineBasicMaterial({ color: preset.accentColor, transparent: true, opacity: 0.7 });
    this.scene.background = new THREE.Color(preset.fogColor);
    this.scene.fog = new THREE.Fog(preset.fogColor, 80, 250);

    const ringColor = new THREE.Color(preset.accentColor);
    const trackBase = this.trackMesh.material as THREE.MeshStandardMaterial;
    trackBase.color.set(preset.groundColor);
    trackBase.emissive.setHex(preset.groundColor);

    const ring = this.trackMesh.children[0] as THREE.Mesh;
    const ringMat = ring.material as THREE.MeshStandardMaterial;
    ringMat.color.copy(ringColor);
    ringMat.emissive.copy(ringColor.clone().multiplyScalar(0.4));

    this.trackMesh.scale.set(1, 1, 1);
    const radius = preset.trackRadius;
    const width = preset.trackWidth;
    const curve = new THREE.EllipseCurve(0, 0, radius, radius, 0, Math.PI * 2, false, 0);
    const points = curve.getPoints(128);
    const shape = new THREE.Shape();
    shape.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i].x, points[i].y);
    const geo = new THREE.ShapeGeometry(shape);
    this.trackMesh.geometry.dispose();
    this.trackMesh.geometry = geo;

    const ringGeo = new THREE.RingGeometry(radius - width / 2, radius + width / 2, 64);
    ring.geometry.dispose();
    ring.geometry = ringGeo;
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    const scale = preset.arenaSize / ARENA_SIZE;
    if (Math.abs(scale - 1) > 0.01) {
      this.ground.scale.setScalar(scale);
      this.grid.scale.setScalar(scale);
    }
  }

  private createTrack(): THREE.Mesh {
    const curve = new THREE.EllipseCurve(0, 0, TRACK_RADIUS, TRACK_RADIUS, 0, Math.PI * 2, false, 0);
    const points = curve.getPoints(128);
    const shape = new THREE.Shape();
    shape.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      shape.lineTo(points[i].x, points[i].y);
    }

    const geo = new THREE.ShapeGeometry(shape);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2e0054,
      emissive: 0x190033,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;

    const ringGeo = new THREE.RingGeometry(TRACK_RADIUS - TRACK_WIDTH / 2, TRACK_RADIUS + TRACK_WIDTH / 2, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xff0055,
      emissive: 0x880022,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.6
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    mesh.add(ring);
    return mesh;
  }

  start(): void {
    this.running = true;
    this.animate();
  }

  updateState(state: GameState, localId: string): void {
    this.localId = localId;
    if (state.mapId !== this.currentMapId) {
      this.applyMapTheme(state.mapId ?? this.currentMapId);
    }

    const seen = new Set<string>();
    for (const p of state.players) {
      seen.add(p.id);
      this.updateVehicle(p);
    }
    for (const [id, v] of this.vehicles) {
      if (!seen.has(id)) {
        this.scene.remove(v.group);
        this.vehicles.delete(id);
      }
    }

    // Projectiles: Neon Purple Spheres
    const projSeen = new Set(state.projectiles.map((p) => p.id));
    for (const proj of state.projectiles) {
      let mesh = this.projectiles.get(proj.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.4, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xbf00ff, emissive: 0x7700cc })
        );
        this.scene.add(mesh);
        this.projectiles.set(proj.id, mesh);
      }
      mesh.position.set(proj.x, proj.y, proj.z);
    }
    for (const [id, mesh] of this.projectiles) {
      if (!projSeen.has(id)) {
        this.scene.remove(mesh);
        this.projectiles.delete(id);
      }
    }

    const trapSeen = new Set(state.traps.map((t) => t.id));
    for (const trap of state.traps) {
      let mesh = this.traps.get(trap.id);
      if (!mesh) {
        const color = trap.type === 'oil' ? 0x111111 : 0xff00aa;
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(trap.radius, trap.radius, 0.2, 16),
          new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.6 })
        );
        this.scene.add(mesh);
        this.traps.set(trap.id, mesh);
      }
      mesh.position.set(trap.x, 0.1, trap.z);
    }
    for (const [id, mesh] of this.traps) {
      if (!trapSeen.has(id)) {
        this.scene.remove(mesh);
        this.traps.delete(id);
      }
    }

    const boostSeen = new Set(state.boosts.filter((b) => b.active).map((b) => b.id));
    for (const boost of state.boosts) {
      if (!boost.active) continue;
      let mesh = this.boosts.get(boost.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.8, 0),
          new THREE.MeshStandardMaterial({
            color: MAP_PRESETS[state.mapId ?? 'neon'].boostColor,
            emissive: MAP_PRESETS[state.mapId ?? 'neon'].boostColor,
            emissiveIntensity: 2.2,
            metalness: 0.5,
            roughness: 0.2
          })
        );
        this.scene.add(mesh);
        this.boosts.set(boost.id, mesh);
      }
      mesh.position.set(boost.x, 1.6 + Math.sin(state.tick / 10 + boost.x) * 0.3, boost.z);
      mesh.scale.setScalar(1.2 + Math.sin(state.tick / 7 + boost.z) * 0.18);
      mesh.rotation.y += 0.08;
    }
    for (const [id, mesh] of this.boosts) {
      if (!boostSeen.has(id)) {
        this.scene.remove(mesh);
        this.boosts.delete(id);
      }
    }

    // Checkpoint Gates: Neon Cyan (Replaces Green Gates)
    if (this.checkpoints.length === 0 && state.checkpoints.length > 0) {
      for (const cp of state.checkpoints) {
        const gate = new THREE.Mesh(
          new THREE.TorusGeometry(6, 0.4, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x008888 })
        );
        gate.rotation.x = Math.PI / 2;
        gate.position.set(cp.x, 3, cp.z);
        this.scene.add(gate);
        this.checkpoints.push(gate);
      }
    }
  }

  private updateVehicle(p: PlayerState): void {
    let v = this.vehicles.get(p.id);
    if (!v) {
      v = this.createVehicle(p.color);
      this.vehicles.set(p.id, v);
      this.scene.add(v.group);
    }

    v.targetPosition.set(p.x, p.y, p.z);
    v.targetYaw = p.yaw;

    // Force Vehicle Body Color: Metallic Gold (Overrides default red)
    const mat = v.body.material as THREE.MeshStandardMaterial;
    mat.color.set(0xffaa00);
    mat.opacity = p.alive ? 1 : 0.28;
    mat.transparent = !p.alive;

    const shield = p.activeEffects.some((e) => e.type === 'shield');
    if (shield && !v.group.getObjectByName('shield')) {
      const s = new THREE.Mesh(
        new THREE.SphereGeometry(2.5, 16, 16),
        new THREE.MeshStandardMaterial({
          color: 0x00ffff,
          transparent: true,
          opacity: 0.3,
          emissive: 0x00aaaa,
          emissiveIntensity: 0.7
        })
      );
      s.name = 'shield';
      v.group.add(s);
    } else if (!shield) {
      const s = v.group.getObjectByName('shield');
      if (s) v.group.remove(s);
    }
  }

  private createVehicle(color: string): VehicleMesh {
    const group = new THREE.Group();

    // Vehicle Base: Gold Finish
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.8, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xffaa00, metalness: 0.8, roughness: 0.2 })
    );
    body.position.y = 0.6;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.6, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x050510, metalness: 0.9, roughness: 0.1 })
    );
    cabin.position.set(0, 1.1, -0.3);
    cabin.castShadow = true;
    group.add(cabin);

    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.12, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x200033, metalness: 0.5, roughness: 0.2 })
    );
    wing.position.set(0, 0.46, 0.6);
    group.add(wing);

    for (const sx of [-0.95, 0.95]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.4, 16),
        new THREE.MeshStandardMaterial({ color: 0x00ffff, metalness: 0.5, roughness: 0.2 })
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.35, 1.2);
      wheel.castShadow = true;
      group.add(wheel);
      const wheel2 = wheel.clone();
      wheel2.position.set(sx, 0.35, -1.2);
      group.add(wheel2);
    }

    const gun = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xff007f })
    );
    gun.rotation.x = Math.PI / 2;
    gun.position.set(0, 0.9, 2.2);
    group.add(gun);

    return {
      group,
      body,
      targetPosition: group.position.clone(),
      targetYaw: group.rotation.y
    };
  }

  private animate = (): void => {
    if (!this.running) return;
    requestAnimationFrame(this.animate);

    const local = this.vehicles.get(this.localId);
    if (local) {
      const pos = local.group.position;
      const yaw = local.group.rotation.y;
      const camDist = 14;
      const camHeight = 7;
      this.targetCam.set(
        pos.x - Math.sin(yaw) * camDist,
        pos.y + camHeight,
        pos.z - Math.cos(yaw) * camDist
      );
      this.camera.position.lerp(this.targetCam, STATIC_PREVIEW ? 0.16 : 0.08);
      this.camera.lookAt(pos.x, pos.y + 1.2, pos.z);
    }

    this.vehicles.forEach((v) => {
      v.group.position.lerp(v.targetPosition, STATIC_PREVIEW ? 0.75 : 0.18);
      const currentYaw = v.group.rotation.y;
      const diff = ((v.targetYaw - currentYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      v.group.rotation.y += diff * 0.14;
    });

    this.renderer.render(this.scene, this.camera);
  };
}