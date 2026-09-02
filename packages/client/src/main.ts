import {
  MessageType,
  CARD_DEFINITIONS,
  decodeMessage,
  encodeMessage,
  type ClientMessage,
  type GameState,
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

  connect(): Promise<void> {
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
    this.send({ type: MessageType.Join, name, roomId });
  }

  sendInput(input: Omit<PlayerInput, 'seq' | 'timestamp'>): void {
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
    this.send({ type: MessageType.PlayCard, slot });
  }

  createRoom(name: string, mapId?: 'neon' | 'ember' | 'glacier' | 'void'): void {
    this.send({ type: MessageType.CreateRoom, name, mapId });
  }

  chat(text: string): void {
    this.send({ type: MessageType.Chat, text, from: this.playerId || 'local' });
  }

  getPlayerId(): string {
    return this.playerId;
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
    updateHUD(state, localPlayerId);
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
    localPlayerId = network.getPlayerId();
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
