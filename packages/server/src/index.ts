import { WebSocketServer, WebSocket } from 'ws';
import { v4 as uuidv4 } from 'uuid';
import {
  MessageType,
  decodeMessage,
  encodeMessage,
  type ClientMessage,
  type ServerMessage
} from '@nexus-chaos/shared';
import { RoomManager } from './RoomManager.js';

const PORT = Number(process.env.PORT ?? 3847);

interface ClientConnection {
  id: string;
  ws: WebSocket;
  name: string;
  roomId: string | null;
}

const roomManager = new RoomManager();
const clients = new Map<string, ClientConnection>();

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(encodeMessage(msg));
  }
}

function broadcastState(): void {
  for (const room of roomManager.getAllRooms()) {
    const state = room.getState();
    const msg: ServerMessage = { type: MessageType.State, state };
    const payload = encodeMessage(msg);
    for (const playerId of room.getPlayerIds()) {
      const client = clients.get(playerId);
      if (client?.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
    }
  }
}

const HOST = process.env.HOST ?? '0.0.0.0';
const wss = new WebSocketServer({ host: HOST, port: PORT });

console.log(`🏁 Nexus Chaos server running on ws://${HOST}:${PORT}`);

function broadcastRoomList(): void {
  const msg: ServerMessage = {
    type: MessageType.RoomList,
    rooms: roomManager.listRooms()
  };
  const payload = encodeMessage(msg);
  for (const client of clients.values()) {
    if (client.roomId === null && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  const clientId = uuidv4();
  clients.set(clientId, { id: clientId, ws, name: 'Guest', roomId: null });

  send(ws, {
    type: MessageType.Welcome,
    playerId: clientId,
    serverVersion: '1.0.0'
  });

  send(ws, {
    type: MessageType.RoomList,
    rooms: roomManager.listRooms()
  });

  ws.on('message', (raw) => {
    try {
      const msg = decodeMessage<ClientMessage>(raw.toString());
      const client = clients.get(clientId);
      if (!client) return;

      switch (msg.type) {
        case MessageType.Join: {
          const name = msg.name.slice(0, 16) || 'Racer';
          client.name = name;
          const room = roomManager.joinRoom(msg.roomId, clientId, name);
          client.roomId = room.id;
          send(ws, {
            type: MessageType.Joined,
            roomId: room.id,
            playerId: clientId,
            name
          });
          broadcastRoomList();
          break;
        }
        case MessageType.CreateRoom: {
          const room = roomManager.createRoom(msg.name.slice(0, 24) || 'Chaos Room');
          roomManager.joinRoom(room.id, clientId, client.name);
          client.roomId = room.id;
          send(ws, {
            type: MessageType.Joined,
            roomId: room.id,
            playerId: clientId,
            name: client.name
          });
          broadcastRoomList();
          break;
        }
        case MessageType.Input: {
          if (client.roomId) {
            roomManager.getRoom(client.roomId)?.handleInput(clientId, msg.input);
          }
          break;
        }
        case MessageType.PlayCard: {
          if (client.roomId) {
            roomManager.getRoom(client.roomId)?.playCard(clientId, msg.slot);
          }
          break;
        }
        case MessageType.Chat: {
          if (client.roomId) {
            const chatMsg: ServerMessage = {
              type: MessageType.Chat,
              text: msg.text.slice(0, 120),
              from: client.name
            };
            const payload = encodeMessage(chatMsg);
            for (const pid of roomManager.getRoom(client.roomId)?.getPlayerIds() ?? []) {
              const c = clients.get(pid);
              if (c?.ws.readyState === WebSocket.OPEN) c.ws.send(payload);
            }
          }
          break;
        }
        case MessageType.Ping: {
          send(ws, { type: MessageType.Pong, timestamp: msg.timestamp });
          break;
        }
      }
    } catch (err) {
      send(ws, { type: MessageType.Error, message: 'Invalid message' });
    }
  });

  ws.on('close', () => {
    const client = clients.get(clientId);
    if (client?.roomId) {
      roomManager.leaveRoom(client.roomId, clientId);
      broadcastRoomList();
    }
    clients.delete(clientId);
  });
});

setInterval(() => {
  roomManager.tickAll();
  broadcastState();
}, 50);

setInterval(broadcastRoomList, 3000);
git add index.ts