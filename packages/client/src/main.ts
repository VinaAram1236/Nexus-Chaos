import {
  MessageType,
  CARD_DEFINITIONS,
  decodeMessage,
  encodeMessage,
  type ClientMessage,
  type GameState,
  type PlayerInput,
  type ServerMessage
} from '@nexus-chaos/shared';
import { Renderer3D } from './Renderer3D.js';
import { InputManager } from './InputManager.js';

const WS_URL = `ws://${location.hostname}:3847`;

export class NetworkClient {
  private ws: WebSocket | null = null;
  private playerId = '';
  private inputSeq = 0;
  onState: ((state: GameState) => void) | null = null;
  onJoined: ((roomId: string) => void) | null = null;
  onChat: ((from: string, text: string) => void) | null = null;
  onConnected: (() => void) | null = null;
  onError: ((msg: string) => void) | null = null;
  onRoomList: ((rooms: { id: string; name: string; playerCount: number; maxPlayers: number }[]) => void) | null = null;

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(WS_URL);
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new Error('Connection failed'));
      this.ws.onmessage = (ev) => this.handleMessage(ev.data as string);
    });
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

  chat(text: string): void {
    this.send({ type: MessageType.Chat, text });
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

  const renderer = new Renderer3D(canvas);
  const input = new InputManager(canvas);
  const network = new NetworkClient();

  let localPlayerId = '';
  let lastState: GameState | null = null;

  network.onRoomList = (rooms) => {
    roomListEl.innerHTML = rooms
      .map((r) => `<div>${r.name}: ${r.playerCount}/${r.maxPlayers} (${r.phase})</div>`)
      .join('');
  };

  network.onConnected = () => {
    statusEl.textContent = 'Connected! Enter name and join.';
  };

  network.onJoined = () => {
    lobby.classList.add('hidden');
    hud.classList.remove('hidden');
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
    network.join(nameInput.value.trim() || 'Racer');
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

  try {
    statusEl.textContent = 'Connecting to server...';
    await network.connect();
    gameLoop();
  } catch {
    statusEl.textContent = 'Failed to connect. Run: npm run dev (from project root)';
  }
}

main();
