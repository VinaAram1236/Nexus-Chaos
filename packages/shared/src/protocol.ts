import type { CardType } from './cards.js';
import type { GameState, MapId, PlayerInput, RoomInfo } from './types.js';

export enum MessageType {
  Welcome = 'welcome',
  Join = 'join',
  Joined = 'joined',
  Input = 'input',
  State = 'state',
  Fire = 'fire',
  PlayCard = 'play_card',
  Chat = 'chat',
  Error = 'error',
  RoomList = 'room_list',
  CreateRoom = 'create_room',
  Ping = 'ping',
  Pong = 'pong'
}

export interface BaseMessage {
  type: MessageType;
}

export interface WelcomeMessage extends BaseMessage {
  type: MessageType.Welcome;
  playerId: string;
  serverVersion: string;
}

export interface JoinMessage extends BaseMessage {
  type: MessageType.Join;
  name: string;
  roomId?: string;
}

export interface JoinedMessage extends BaseMessage {
  type: MessageType.Joined;
  roomId: string;
  playerId: string;
  name: string;
}

export interface InputMessage extends BaseMessage {
  type: MessageType.Input;
  input: PlayerInput;
}

export interface StateMessage extends BaseMessage {
  type: MessageType.State;
  state: GameState;
}

export interface PlayCardMessage extends BaseMessage {
  type: MessageType.PlayCard;
  slot: number;
}

export interface ChatMessage extends BaseMessage {
  type: MessageType.Chat;
  text: string;
  from: string;
}

export interface ErrorMessage extends BaseMessage {
  type: MessageType.Error;
  message: string;
}

export interface RoomListMessage extends BaseMessage {
  type: MessageType.RoomList;
  rooms: RoomInfo[];
}

export interface CreateRoomMessage extends BaseMessage {
  type: MessageType.CreateRoom;
  name: string;
  mapId?: MapId;
}

export interface PingMessage extends BaseMessage {
  type: MessageType.Ping;
  timestamp: number;
}

export interface PongMessage extends BaseMessage {
  type: MessageType.Pong;
  timestamp: number;
}

export type ServerMessage =
  | WelcomeMessage
  | JoinedMessage
  | StateMessage
  | ChatMessage
  | ErrorMessage
  | RoomListMessage
  | PongMessage;

export type ClientMessage =
  | JoinMessage
  | InputMessage
  | PlayCardMessage
  | ChatMessage
  | CreateRoomMessage
  | PingMessage;

export function encodeMessage(msg: ServerMessage | ClientMessage): string {
  return JSON.stringify(msg);
}

export function decodeMessage<T extends ServerMessage | ClientMessage>(data: string): T {
  return JSON.parse(data) as T;
}
