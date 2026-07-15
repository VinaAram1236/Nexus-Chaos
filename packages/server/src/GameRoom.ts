import {
  ARENA_SIZE,
  CARD_DRAW_INTERVAL_MS,
  CHECKPOINT_COUNT,
  COLORS,
  FIRE_COOLDOWN_MS,
  LAP_COUNT,
  MATCH_DURATION_MS,
  MAX_HAND_SIZE,
  MAX_HEALTH,
  MAX_PLAYERS,
  MIN_PLAYERS_TO_START,
  PROJECTILE_DAMAGE,
  PROJECTILE_LIFETIME_MS,
  PROJECTILE_SPEED,
  RESPAWN_MS,
  TICK_MS,
  TICK_RATE,
  TRACK_RADIUS,
  TRACK_WIDTH,
  VEHICLE_ACCEL,
  VEHICLE_FRICTION,
  VEHICLE_MAX_SPEED,
  VEHICLE_TURN_SPEED,
  CardType,
  CARD_DEFINITIONS,
  randomCard,
  clamp,
  distance2D,
  generateCheckpoints,
  isOnTrack,
  randomSpawnPoint,
  trackSpeedBonus,
  type ActiveEffect,
  type GameState,
  type LeaderboardEntry,
  type PlayerInput,
  type PlayerState,
  type ProjectileState,
  type TrapState
} from '@nexus-chaos/shared';
import { v4 as uuidv4 } from 'uuid';

interface InternalPlayer {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  health: number;
  lap: number;
  checkpoint: number;
  kills: number;
  deaths: number;
  score: number;
  energy: number;
  hand: CardType[];
  activeEffects: ActiveEffect[];
  alive: boolean;
  lastFire: number;
  lastCardDraw: number;
  respawnAt: number;
  weaponDisabledUntil: number;
  cardCooldowns: Map<CardType, number>;
  input: PlayerInput;
  shieldRemaining: number;
  mirrorActive: boolean;
}

export class GameRoom {
  readonly id: string;
  readonly name: string;
  readonly maxPlayers = MAX_PLAYERS;

  private players = new Map<string, InternalPlayer>();
  private projectiles: ProjectileState[] = [];
  private traps: TrapState[] = [];
  private checkpoints = generateCheckpoints(CHECKPOINT_COUNT, TRACK_RADIUS);
  private tickCount = 0;
  private phase: GameState['phase'] = 'lobby';
  private countdown = 5;
  private matchStart = 0;
  private lastTickTime = Date.now();
  private colorIndex = 0;

  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }

  getPhase(): string {
    return this.phase;
  }

  getPlayerCount(): number {
    return this.players.size;
  }

  isFull(): boolean {
    return this.players.size >= this.maxPlayers;
  }

  isEmpty(): boolean {
    return this.players.size === 0;
  }

  getPlayerIds(): string[] {
    return [...this.players.keys()];
  }

  addPlayer(id: string, name: string): void {
    if (this.players.has(id) || this.isFull()) return;
    const spawn = randomSpawnPoint(this.players.size, this.maxPlayers);
    this.players.set(id, {
      id,
      name,
      color: COLORS[this.colorIndex++ % COLORS.length],
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      yaw: Math.atan2(-spawn.x, -spawn.z),
      vx: 0,
      vz: 0,
      health: MAX_HEALTH,
      lap: 0,
      checkpoint: 0,
      kills: 0,
      deaths: 0,
      score: 0,
      energy: 3,
      hand: [randomCard(), randomCard(), randomCard()],
      activeEffects: [],
      alive: true,
      lastFire: 0,
      lastCardDraw: Date.now(),
      respawnAt: 0,
      weaponDisabledUntil: 0,
      cardCooldowns: new Map(),
      input: { seq: 0, throttle: 0, steer: 0, brake: false, fire: false, aimYaw: 0, cardSlot: null, timestamp: 0 },
      shieldRemaining: 0,
      mirrorActive: false
    });
  }

  removePlayer(id: string): void {
    this.players.delete(id);
  }

  handleInput(playerId: string, input: PlayerInput): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.input = input;
    if (input.cardSlot !== null && input.cardSlot >= 0) {
      this.playCard(playerId, input.cardSlot);
    }
  }

  playCard(playerId: string, slot: number): void {
    const p = this.players.get(playerId);
    if (!p || !p.alive || this.phase !== 'racing') return;
    if (slot < 0 || slot >= p.hand.length) return;

    const card = p.hand[slot];
    const def = CARD_DEFINITIONS[card];
    const now = Date.now();
    const cd = p.cardCooldowns.get(card) ?? 0;
    if (now < cd || p.energy < def.energyCost) return;

    p.energy -= def.energyCost;
    p.cardCooldowns.set(card, now + def.cooldownMs);
    p.hand.splice(slot, 1);
    this.applyCard(p, card, now);
    p.score += 5;
  }

  private applyCard(p: InternalPlayer, card: CardType, now: number): void {
    switch (card) {
      case CardType.SpeedBoost:
        p.activeEffects.push({ type: 'speed_boost', expiresAt: now + 4000, value: 2 });
        break;
      case CardType.Shield:
        p.shieldRemaining = 50;
        p.activeEffects.push({ type: 'shield', expiresAt: now + 5000 });
        break;
      case CardType.RocketBarrage:
        for (let i = 0; i < 5; i++) {
          const spread = (i - 2) * 0.15;
          this.spawnProjectile(p, PROJECTILE_DAMAGE * 1.5, true, p.yaw + spread);
        }
        break;
      case CardType.FreezeRay:
        for (const other of this.players.values()) {
          if (other.id === p.id || !other.alive) continue;
          if (distance2D(p.x, p.z, other.x, other.z) < 25) {
            other.activeEffects.push({ type: 'frozen', expiresAt: now + 3000, value: 0.3 });
          }
        }
        break;
      case CardType.Repair:
        p.health = clamp(p.health + 40, 0, MAX_HEALTH);
        break;
      case CardType.TurboDraft:
        p.activeEffects.push({ type: 'draft', expiresAt: now + 6000 });
        break;
      case CardType.EMPBlast:
        this.traps.push({
          id: uuidv4(),
          ownerId: p.id,
          type: 'emp',
          x: p.x,
          z: p.z,
          radius: 20,
          expiresAt: now + 4000
        });
        break;
      case CardType.OilSlick:
        this.traps.push({
          id: uuidv4(),
          ownerId: p.id,
          type: 'oil',
          x: p.x - Math.sin(p.yaw) * 3,
          z: p.z - Math.cos(p.yaw) * 3,
          radius: 6,
          expiresAt: now + 8000
        });
        break;
      case CardType.NitroBurst: {
        p.vx += Math.sin(p.yaw) * 25;
        p.vz += Math.cos(p.yaw) * 25;
        p.activeEffects.push({ type: 'nitro_trail', expiresAt: now + 1500 });
        break;
      }
      case CardType.MirrorShield:
        p.mirrorActive = true;
        p.activeEffects.push({ type: 'mirror', expiresAt: now + 4000 });
        break;
    }
  }

  tick(): void {
    const now = Date.now();
    const dt = TICK_MS / 1000;
    this.tickCount++;

    if (this.phase === 'lobby' && this.players.size >= MIN_PLAYERS_TO_START) {
      this.phase = 'countdown';
      this.countdown = 5;
    }

    if (this.phase === 'countdown') {
      if (this.tickCount % TICK_RATE === 0) this.countdown--;
      if (this.countdown <= 0) {
        this.phase = 'racing';
        this.matchStart = now;
      }
      return;
    }

    if (this.phase === 'racing') {
      if (now - this.matchStart >= MATCH_DURATION_MS) {
        this.phase = 'finished';
        return;
      }

      for (const p of this.players.values()) {
        this.updatePlayer(p, dt, now);
      }
      this.updateProjectiles(dt, now);
      this.updateTraps(now);
      this.cleanupEffects(now);
    }
  }

  private updatePlayer(p: InternalPlayer, dt: number, now: number): void {
    if (!p.alive) {
      if (now >= p.respawnAt) {
        const spawn = randomSpawnPoint(Math.floor(Math.random() * 8), 8);
        p.x = spawn.x;
        p.z = spawn.z;
        p.y = spawn.y;
        p.vx = 0;
        p.vz = 0;
        p.health = MAX_HEALTH;
        p.alive = true;
        p.shieldRemaining = 0;
        p.mirrorActive = false;
      }
      return;
    }

    p.activeEffects = p.activeEffects.filter((e) => e.expiresAt > now);
    if (p.mirrorActive && !p.activeEffects.some((e) => e.type === 'mirror')) {
      p.mirrorActive = false;
    }

    const frozen = p.activeEffects.find((e) => e.type === 'frozen');
    const speedMult = p.activeEffects.find((e) => e.type === 'speed_boost')?.value ?? 1;
    const draftActive = p.activeEffects.some((e) => e.type === 'draft');

    let maxSpeed = VEHICLE_MAX_SPEED * (frozen ? (frozen.value ?? 0.3) : 1) * speedMult;
    maxSpeed *= trackSpeedBonus(p.x, p.z, TRACK_RADIUS, TRACK_WIDTH);

    if (draftActive) {
      for (const other of this.players.values()) {
        if (other.id !== p.id && other.alive && distance2D(p.x, p.z, other.x, other.z) < 12) {
          maxSpeed *= 1.4;
          break;
        }
      }
    }

    const { throttle, steer, brake, fire, aimYaw } = p.input;
    p.yaw += steer * VEHICLE_TURN_SPEED * dt * (0.5 + Math.min(1, Math.hypot(p.vx, p.vz) / maxSpeed));

    const accel = brake ? -VEHICLE_ACCEL * 1.5 : throttle * VEHICLE_ACCEL;
    p.vx += Math.sin(p.yaw) * accel * dt;
    p.vz += Math.cos(p.yaw) * accel * dt;
    p.vx *= VEHICLE_FRICTION;
    p.vz *= VEHICLE_FRICTION;

    const speed = Math.hypot(p.vx, p.vz);
    if (speed > maxSpeed) {
      p.vx = (p.vx / speed) * maxSpeed;
      p.vz = (p.vz / speed) * maxSpeed;
    }

    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.x = clamp(p.x, -ARENA_SIZE / 2, ARENA_SIZE / 2);
    p.z = clamp(p.z, -ARENA_SIZE / 2, ARENA_SIZE / 2);

    if (fire && now >= p.lastFire && now >= p.weaponDisabledUntil) {
      p.lastFire = now + FIRE_COOLDOWN_MS;
      this.spawnProjectile(p, PROJECTILE_DAMAGE, false, aimYaw || p.yaw);
    }

    if (p.activeEffects.some((e) => e.type === 'nitro_trail')) {
      for (const other of this.players.values()) {
        if (other.id !== p.id && other.alive && distance2D(p.x, p.z, other.x, other.z) < 4) {
          this.damagePlayer(other, p, 8, now);
        }
      }
    }

    this.checkCheckpoint(p);
    this.drawCards(p, now);

    if (now - p.lastCardDraw >= CARD_DRAW_INTERVAL_MS && p.hand.length < MAX_HAND_SIZE) {
      p.hand.push(randomCard());
      p.lastCardDraw = now;
      p.energy = clamp(p.energy + 1, 0, 5);
    }
  }

  private drawCards(p: InternalPlayer, now: number): void {
    void now;
    void p;
  }

  private spawnProjectile(owner: InternalPlayer, damage: number, homing: boolean, yaw: number): void {
    this.projectiles.push({
      id: uuidv4(),
      ownerId: owner.id,
      x: owner.x + Math.sin(yaw) * 2,
      y: owner.y + 0.5,
      z: owner.z + Math.cos(yaw) * 2,
      vx: Math.sin(yaw) * PROJECTILE_SPEED,
      vz: Math.cos(yaw) * PROJECTILE_SPEED,
      damage,
      homing,
      expiresAt: Date.now() + PROJECTILE_LIFETIME_MS
    });
  }

  private updateProjectiles(dt: number, now: number): void {
    const remaining: ProjectileState[] = [];
    for (const proj of this.projectiles) {
      if (now >= proj.expiresAt) continue;

      if (proj.homing) {
        let nearest: InternalPlayer | null = null;
        let nearestDist = Infinity;
        for (const p of this.players.values()) {
          if (p.id === proj.ownerId || !p.alive) continue;
          const d = distance2D(proj.x, proj.z, p.x, p.z);
          if (d < nearestDist && d < 40) {
            nearestDist = d;
            nearest = p;
          }
        }
        if (nearest) {
          const dx = nearest.x - proj.x;
          const dz = nearest.z - proj.z;
          const len = Math.hypot(dx, dz) || 1;
          const turn = 3 * dt;
          proj.vx = proj.vx * (1 - turn) + (dx / len) * PROJECTILE_SPEED * turn;
          proj.vz = proj.vz * (1 - turn) + (dz / len) * PROJECTILE_SPEED * turn;
        }
      }

      proj.x += proj.vx * dt;
      proj.z += proj.vz * dt;

      let hit = false;
      for (const p of this.players.values()) {
        if (p.id === proj.ownerId || !p.alive) continue;
        if (distance2D(proj.x, proj.z, p.x, p.z) < 3) {
          const owner = this.players.get(proj.ownerId);
          if (owner) {
            if (p.mirrorActive) {
              this.projectiles.push({
                ...proj,
                id: uuidv4(),
                ownerId: p.id,
                vx: -proj.vx,
                vz: -proj.vz,
                homing: false,
                expiresAt: now + 1500
              });
              p.mirrorActive = false;
            } else {
              this.damagePlayer(p, owner, proj.damage, now);
            }
          }
          hit = true;
          break;
        }
      }
      if (!hit) remaining.push(proj);
    }
    this.projectiles = remaining;
  }

  private damagePlayer(target: InternalPlayer, attacker: InternalPlayer, damage: number, now: number): void {
    if (target.shieldRemaining > 0) {
      const absorbed = Math.min(target.shieldRemaining, damage);
      target.shieldRemaining -= absorbed;
      damage -= absorbed;
    }
    target.health -= damage;
    if (target.health <= 0) {
      target.alive = false;
      target.deaths++;
      target.respawnAt = now + RESPAWN_MS;
      attacker.kills++;
      attacker.score += 25;
    }
  }

  private updateTraps(now: number): void {
    this.traps = this.traps.filter((t) => t.expiresAt > now);
    for (const trap of this.traps) {
      for (const p of this.players.values()) {
        if (!p.alive) continue;
        if (distance2D(p.x, p.z, trap.x, trap.z) > trap.radius) continue;
        if (trap.type === 'oil') {
          p.vx *= 0.7;
          p.vz *= 0.7;
          p.yaw += 0.05;
        } else if (trap.type === 'emp') {
          p.weaponDisabledUntil = now + 2000;
        }
      }
    }
  }

  private checkCheckpoint(p: InternalPlayer): void {
    const cp = this.checkpoints[p.checkpoint];
    if (!cp) return;
    if (distance2D(p.x, p.z, cp.x, cp.z) > 12) return;

    p.checkpoint++;
    p.score += 10;
    if (p.checkpoint >= CHECKPOINT_COUNT) {
      p.checkpoint = 0;
      p.lap++;
      p.score += 100;
      if (p.lap >= LAP_COUNT) {
        p.score += 500;
        this.phase = 'finished';
      }
    }
  }

  private cleanupEffects(now: number): void {
    for (const p of this.players.values()) {
      p.activeEffects = p.activeEffects.filter((e) => e.expiresAt > now);
    }
  }

  getState(): GameState {
    const now = Date.now();
    const players: PlayerState[] = [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      pitch: 0,
      vx: p.vx,
      vz: p.vz,
      health: p.health,
      maxHealth: MAX_HEALTH,
      lap: p.lap,
      checkpoint: p.checkpoint,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      energy: p.energy,
      hand: [...p.hand],
      activeEffects: [...p.activeEffects],
      alive: p.alive,
      weaponDisabledUntil: p.weaponDisabledUntil
    }));

    const leaderboard: LeaderboardEntry[] = players
      .map((p) => ({ id: p.id, name: p.name, score: p.score, lap: p.lap, kills: p.kills }))
      .sort((a, b) => b.score - a.score || b.lap - a.lap || b.kills - a.kills);

    return {
      tick: this.tickCount,
      serverTime: now,
      phase: this.phase,
      countdown: this.countdown,
      timeRemaining: this.phase === 'racing' ? Math.max(0, MATCH_DURATION_MS - (now - this.matchStart)) : 0,
      players,
      projectiles: [...this.projectiles],
      traps: [...this.traps],
      checkpoints: this.checkpoints.map((c, i) => ({ index: i, x: c.x, z: c.z })),
      leaderboard
    };
  }
}
