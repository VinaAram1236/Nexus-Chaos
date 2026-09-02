import { v4 as uuidv4 } from 'uuid';
import type { MapId, RoomInfo } from '@nexus-chaos/shared';
import { GameRoom } from './GameRoom.js';

export class RoomManager {
  private rooms = new Map<string, GameRoom>();
  private defaultRoomId: string;

  constructor() {
    const defaultRoom = this.createRoom('Main Arena', 'neon');
    this.defaultRoomId = defaultRoom.id;
  }

  createRoom(name: string, mapId: MapId = 'neon'): GameRoom {
    const room = new GameRoom(uuidv4(), name, mapId);
    this.rooms.set(room.id, room);
    return room;
  }

  getRoom(id: string): GameRoom | undefined {
    return this.rooms.get(id);
  }

  getAllRooms(): GameRoom[] {
    return [...this.rooms.values()];
  }

  joinRoom(roomId: string | undefined, playerId: string, name: string): GameRoom {
    let room = roomId ? this.rooms.get(roomId) : undefined;
    if (!room || room.isFull()) {
      room = this.rooms.get(this.defaultRoomId)!;
      if (room.isFull()) {
        room = this.createRoom(`Arena ${this.rooms.size + 1}`);
      }
    }
    room.addPlayer(playerId, name);
    return room;
  }

  leaveRoom(roomId: string, playerId: string): void {
    const room = this.rooms.get(roomId);
    room?.removePlayer(playerId);
    if (room && room.isEmpty()) {
      this.rooms.delete(roomId);
    }
  }

  listRooms(): RoomInfo[] {
    return [...this.rooms.values()].map((r) => ({
      id: r.id,
      name: r.name,
      mapId: r.getMapId(),
      mapName: r.getMapName(),
      playerCount: r.getPlayerCount(),
      maxPlayers: r.maxPlayers,
      phase: r.getPhase()
    }));
  }

  tickAll(): void {
    for (const room of this.rooms.values()) {
      room.tick();
    }
  }
}
