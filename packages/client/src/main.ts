import {
  MessageType,
  CARD_DEFINITIONS,
  ALL_CARD_TYPES,
  MAP_PRESETS,
  decodeMessage,
  encodeMessage,
  type ClientMessage,
  type GameState,
  type MapId,
  type PlayerInput,
  type RoomInfo,
  type ServerMessage
} from '@nexus-chaos/shared';
import { Renderer3D } from './Renderer3D.js';
import { InputManager } from './InputManager.js';

const WS_HOST = import.meta.env.VITE_WS_HOST ?? location.hostname;
const WS_PORT = Number(import.meta.env.VITE_WS_PORT ?? 3847);
const WS_PROTOCOL = location.protocol === 'https:' ? 'wss' : 'ws';
const WS_URL = `${WS_PROTOCOL}://${WS_HOST}:${WS_PORT}`;
const STATIC_MODE =
  import.meta.env.VITE_STATIC_MODE === 'true' ||
  location.protocol === 'file:' ||
  location.hostname.endsWith('.github.io');

export class NetworkClient {
  private ws: WebSocket | null = null;
  private playerId = '';
  private inputSeq = 0;
  private heartbeatTimer: number | null = null;
  onState: ((state: GameState) => void) | null = null;
  onJoined: ((roomId: string) => void) | null = null;
  onChat: ((from: string, text: string) => void) | null = null;
  onConnected: (() => void) | null = null;
  onError: ((msg: string) => void) | null = null;
  onRoomList: ((rooms: RoomInfo[]) => void) | null = null;
  onDisconnected: (() => void) | null = null;
  private demoState: GameState | null = null;
  private demoTimer: number | null = null;
  private demoMapId: MapId = 'neon';
  private demoInput: Omit<PlayerInput, 'seq' | 'timestamp'> = {
    throttle: 0,
    steer: 0,
    brake: false,
    fire: false,
    aimYaw: 0,
    cardSlot: null
  };

  connect(): Promise<void> {
    if (STATIC_MODE) {
      this.onConnected?.();
      this.onRoomList?.([
        { id: 'local-preview', name: 'Local Preview', mapId: 'neon', mapName: 'Neon Circuit', playerCount: 0, maxPlayers: 1, phase: 'racing' }
      ]);
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(WS_URL);
      this.ws.onopen = () => {
        this.startHeartbeat();
        resolve();
      };
      this.ws.onerror = () => reject(new Error('Connection failed'));
      this.ws.onclose = () => {
        this.stopHeartbeat();
        this.onDisconnected?.();
      };
      this.ws.onmessage = (ev) => this.handleMessage(ev.data as string);
    });
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      this.send({ type: MessageType.Ping, timestamp: Date.now() });
    }, 5000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private handleMessage(raw: string): void {
    const msg = decodeMessage<ServerMessage>(raw);
    switch (msg.type) {
      case MessageType.Welcome:
        this.playerId = msg.playerId;
        this.onConnected?.();
        break;
      case MessageType.Joined:
        this.onJoined?.(msg.roomId);
        break;
      case MessageType.State:
        this.onState?.(msg.state);
        break;
      case MessageType.Chat:
        this.onChat?.(msg.from, msg.text);
        break;
      case MessageType.Error:
        this.onError?.(msg.message);
        break;
      case MessageType.RoomList:
        this.onRoomList?.(msg.rooms);
        break;
      case MessageType.Pong:
        break;
    }
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(encodeMessage(msg));
    }
  }

  join(name: string, roomId?: string): void {
    if (STATIC_MODE) {
      const playerId = 'local-player';
      this.playerId = playerId;
      this.demoState = this.createDemoState(playerId, name);
      this.onJoined?.(roomId ?? 'local-preview');
      this.onState?.(this.demoState);
      this.demoTimer = window.setInterval(() => {
        if (!this.demoState) return;
        const player = this.demoState.players[0];
        const dt = 1 / 60;
        const maxSpeed = 32;
        const speed = Math.hypot(player.vx, player.vz);
        player.yaw += this.demoInput.steer * 2.4 * dt * (0.5 + Math.min(1, speed / maxSpeed));
        const acceleration = this.demoInput.brake ? -24 : this.demoInput.throttle * 16;
        player.vx += Math.sin(player.yaw) * acceleration * dt;
        player.vz += Math.cos(player.yaw) * acceleration * dt;
        const nextSpeed = Math.hypot(player.vx, player.vz);
        if (nextSpeed > maxSpeed) {
          player.vx = (player.vx / nextSpeed) * maxSpeed;
          player.vz = (player.vz / nextSpeed) * maxSpeed;
        }
        if (this.demoInput.brake || this.demoInput.throttle === 0) {
          player.vx *= 0.94;
          player.vz *= 0.94;
        }
        player.x = Math.max(-95, Math.min(95, player.x + player.vx * dt));
        player.z = Math.max(-95, Math.min(95, player.z + player.vz * dt));
        const nextCheckpoint = this.demoState.checkpoints[player.checkpoint];
        if (nextCheckpoint && Math.hypot(player.x - nextCheckpoint.x, player.z - nextCheckpoint.z) < 12) {
          player.checkpoint += 1;
          if (player.checkpoint >= this.demoState.checkpoints.length) {
            player.checkpoint = 0;
            player.lap += 1;
            player.score += 100;
          }
        }
        for (const boost of this.demoState.boosts) {
          if (boost.active && Math.hypot(player.x - boost.x, player.z - boost.z) < 4) {
            boost.active = false;
            boost.respawnAt = Date.now() + 5000;
            player.energy = Math.min(10, player.energy + boost.amount);
          } else if (!boost.active && boost.respawnAt <= Date.now()) {
            boost.active = true;
            const position = this.randomBoostPosition();
            boost.x = position.x;
            boost.z = position.z;
          }
        }
        if (this.demoInput.fire && this.demoState.tick % 4 === 0) {
          this.demoState.projectiles.push({
            id: `demo-projectile-${this.demoState.tick}`,
            ownerId: player.id,
            x: player.x + Math.sin(player.yaw) * 2,
            y: 1,
            z: player.z + Math.cos(player.yaw) * 2,
            vx: Math.sin(player.yaw) * 45,
            vz: Math.cos(player.yaw) * 45,
            damage: 10,
            homing: false,
            expiresAt: Date.now() + 1500
          });
        }
        this.demoState.projectiles = this.demoState.projectiles
          .filter((projectile) => projectile.expiresAt > Date.now())
          .map((projectile) => ({
            ...projectile,
            x: projectile.x + projectile.vx * dt,
            z: projectile.z + projectile.vz * dt
          }));
        this.demoState.tick += 1;
        this.demoState.serverTime = Date.now();
        this.demoState.timeRemaining = Math.max(0, this.demoState.timeRemaining - 1000 / 60);
        this.onState?.(this.demoState);
      }, 16);
      return;
    }
    this.send({ type: MessageType.Join, name, roomId });
  }

  sendInput(input: Omit<PlayerInput, 'seq' | 'timestamp'>): void {
    if (STATIC_MODE) {
      this.demoInput = input;
      return;
    }
    this.send({
      type: MessageType.Input,
      input: {
        ...input,
        seq: ++this.inputSeq,
        timestamp: Date.now()
      }
    });
  }

  playCard(slot: number): void {
    if (STATIC_MODE && this.demoState) {
      const player = this.demoState.players[0];
      if (player.energy > 0 && player.hand[slot]) {
        player.energy -= 1;
        player.activeEffects = [{ type: 'card', expiresAt: Date.now() + 3000 }];
      }
      return;
    }
    this.send({ type: MessageType.PlayCard, slot });
  }

  createRoom(name: string, mapId?: 'neon' | 'ember' | 'glacier' | 'void'): void {
    if (STATIC_MODE) {
      this.demoMapId = mapId ?? 'neon';
      this.onRoomList?.([
        {
          id: 'local-preview',
          name,
          mapId: this.demoMapId,
          mapName: MAP_PRESETS[this.demoMapId].name,
          playerCount: 0,
          maxPlayers: 1,
          phase: 'racing'
        }
      ]);
      return;
    }
    this.send({ type: MessageType.CreateRoom, name, mapId });
  }

  chat(text: string): void {
    if (STATIC_MODE) {
      this.onChat?.(this.demoState?.players[0]?.name ?? 'Racer', text);
      return;
    }
    this.send({ type: MessageType.Chat, text, from: this.playerId || 'local' });
  }

  getPlayerId(): string {
    return this.playerId;
  }

  private createDemoState(id: string, name: string): GameState {
    const player = {
      id,
      name,
      color: '#ffb000',
      x: 70,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vz: 0,
      health: 100,
      maxHealth: 100,
      lap: 0,
      checkpoint: 1,
      kills: 0,
      deaths: 0,
      score: 0,
      energy: 5,
      hand: ALL_CARD_TYPES.slice(0, 5),
      activeEffects: [],
      alive: true,
      weaponDisabledUntil: 0
    };
    return {
      tick: 0,
      serverTime: Date.now(),
      phase: 'racing',
      countdown: 0,
      timeRemaining: 300000,
      mapId: this.demoMapId,
      mapName: MAP_PRESETS[this.demoMapId].name,
      players: [player],
      projectiles: [],
      traps: [],
      checkpoints: Array.from({ length: 8 }, (_, index) => ({
        index,
        x: Math.cos((index / 8) * Math.PI * 2) * 70,
        z: Math.sin((index / 8) * Math.PI * 2) * 70
      })),
      boosts: Array.from({ length: 8 }, (_, index) => ({
        id: `demo-boost-${index}`,
        ...this.randomBoostPosition(),
        y: 1.5,
        amount: 1,
        active: true,
        respawnAt: 0
      })),
      leaderboard: [{ id, name, score: 0, lap: 0, kills: 0 }]
    };
  }

  private randomBoostPosition(): { x: number; z: number } {
    return { x: -85 + Math.random() * 170, z: -85 + Math.random() * 170 };
  }
}

function formatTime(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, '0')}`;
}

async function main(): Promise<void> {
  const lobby = document.getElementById('lobby')!;
  const hud = document.getElementById('hud')!;
  const joinBtn = document.getElementById('join-btn') as HTMLButtonElement;
  const nameInput = document.getElementById('name-input') as HTMLInputElement;
  const statusEl = document.getElementById('status')!;
  const roomListEl = document.getElementById('room-list')!;
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const createRoomInput = document.getElementById('room-name-input') as HTMLInputElement;
  const createRoomBtn = document.getElementById('create-room-btn') as HTMLButtonElement;
  const mapSelect = document.getElementById('map-select') as HTMLSelectElement;

  const renderer = new Renderer3D(canvas);
  const input = new InputManager(canvas);
  const network = new NetworkClient();

  let localPlayerId = '';
  let lastState: GameState | null = null;
  let selectedRoomId: string | null = null;
  let reconnectTimer: number | null = null;
  let lastHudUpdateAt = 0;

  function disconnectStatus(message: string): void {
    statusEl.textContent = message;
    statusEl.classList.add('status-warning');
  }

  function connectStatus(message: string): void {
    statusEl.textContent = message;
    statusEl.classList.remove('status-warning');
  }

  function renderRoomList(rooms: RoomInfo[]): void {
    if (rooms.length === 0) {
      roomListEl.innerHTML = '<div class="room-empty">No active arenas yet. Create one or join the default arena.</div>';
      selectedRoomId = null;
      return;
    }

    roomListEl.innerHTML = rooms
      .map((r) => `
        <button class="room-entry" data-room-id="${r.id}">
          <strong>${r.name}</strong>
          <span>${r.playerCount}/${r.maxPlayers}</span>
          <small>${r.mapName} • ${r.phase}</small>
        </button>
      `)
      .join('');

    roomListEl.querySelectorAll<HTMLButtonElement>('.room-entry').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedRoomId = btn.dataset.roomId ?? null;
        roomListEl.querySelectorAll('.room-entry').forEach((entry) => entry.classList.remove('selected'));
        btn.classList.add('selected');
      });
    });
  }

  async function connectWithRetry(): Promise<void> {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    try {
      connectStatus('Connecting to server...');
      await network.connect();
    } catch {
      disconnectStatus('Connection failed. Retrying in 2 seconds...');
      reconnectTimer = window.setTimeout(() => void connectWithRetry(), 2000);
    }
  }

  network.onRoomList = (rooms) => {
    renderRoomList(rooms);
  };

  network.onConnected = () => {
    connectStatus('Connected! Pick a room or join the default arena.');
  };

  network.onError = (message) => {
    disconnectStatus(`Server error: ${message}`);
  };

  network.onDisconnected = () => {
    disconnectStatus('Disconnected from server. Retrying...');
    reconnectTimer = window.setTimeout(() => void connectWithRetry(), 2000);
  };

  network.onJoined = () => {
    localPlayerId = network.getPlayerId();
    lobby.classList.add('hidden');
    hud.classList.remove('hidden');
    connectStatus('Arena joined. Good luck!');
    renderer.start();
  };

  network.onChat = (from, text) => {
    const log = document.getElementById('chat-log')!;
    const div = document.createElement('div');
    div.textContent = `${from}: ${text}`;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  };

  network.onState = (state) => {
    lastState = state;
    renderer.updateState(state, localPlayerId);
    const now = performance.now();
    if (now - lastHudUpdateAt >= 150) {
      lastHudUpdateAt = now;
      updateHUD(state, localPlayerId);
    }
  };

  function updateHUD(state: GameState, myId: string): void {
    const me = state.players.find((p) => p.id === myId);
    document.getElementById('phase-label')!.textContent = state.phase.toUpperCase();
    document.getElementById('timer')!.textContent =
      state.phase === 'countdown'
        ? `Starting in ${state.countdown}...`
        : state.phase === 'racing'
          ? formatTime(state.timeRemaining)
          : '--:--';
    if (me) {
      document.getElementById('lap-info')!.textContent = `Lap ${me.lap}/3`;
      document.getElementById('health-fill')!.style.width = `${(me.health / me.maxHealth) * 100}%`;
      document.getElementById('kills')!.textContent = String(me.kills);
      document.getElementById('score')!.textContent = String(me.score);
      document.getElementById('energy')!.textContent = String(me.energy);

      const cardsEl = document.getElementById('cards')!;
      cardsEl.innerHTML = me.hand
        .map((card, i) => {
          const def = CARD_DEFINITIONS[card];
          return `<div class="card" data-slot="${i}"><span class="key">${i + 1}</span><span class="name">${def.name}</span>${def.description}</div>`;
        })
        .join('');
      cardsEl.querySelectorAll('.card').forEach((el) => {
        el.addEventListener('click', () => {
          network.playCard(Number((el as HTMLElement).dataset.slot));
        });
      });
    }

    const lb = document.getElementById('leaderboard')!;
    lb.innerHTML =
      '<h3>Leaderboard</h3>' +
      state.leaderboard
        .slice(0, 8)
        .map((e, i) => `<div><span>${i + 1}. ${e.name}</span><span>${e.score}</span></div>`)
        .join('');
  }

  joinBtn.addEventListener('click', () => {
    network.join(nameInput.value.trim() || 'Racer', selectedRoomId ?? undefined);
  });

  createRoomBtn.addEventListener('click', () => {
    const name = createRoomInput.value.trim() || `Arena ${Date.now() % 1000}`;
    const mapId = mapSelect.value as 'neon' | 'ember' | 'glacier' | 'void';
    network.createRoom(name, mapId);
    createRoomInput.value = '';
    connectStatus(`Creating room “${name}” on ${mapSelect.options[mapSelect.selectedIndex].text}...`);
  });

  const chatInput = document.getElementById('chat-input') as HTMLInputElement;
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && chatInput.value.trim()) {
      network.chat(chatInput.value.trim());
      chatInput.value = '';
    }
  });

  function gameLoop(): void {
    if (lastState && localPlayerId) {
      const inp = input.getInput();
      network.sendInput(inp);
    }
    requestAnimationFrame(gameLoop);
  }

  await connectWithRetry();
  gameLoop();
}

main();
