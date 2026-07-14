import type { CardType } from './cards.js';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerInput {
  seq: number;
  throttle: number;
  steer: number;
  brake: boolean;
  fire: boolean;
  aimYaw: number;
  cardSlot: number | null;
  timestamp: number;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  health: number;
  maxHealth: number;
  lap: number;
  checkpoint: number;
  kills: number;
  deaths: number;
  score: number;
  energy: number;
  hand: CardType[];
  activeEffects: ActiveEffect[];
  alive: boolean;
  weaponDisabledUntil: number;
}

export interface ActiveEffect {
  type: string;
  expiresAt: number;
  value?: number;
}

export interface ProjectileState {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  homing: boolean;
  expiresAt: number;
}

export interface TrapState {
  id: string;
  ownerId: string;
  type: 'oil' | 'emp';
  x: number;
  z: number;
  radius: number;
  expiresAt: number;
}

export interface CheckpointState {
  index: number;
  x: number;
  z: number;
}

export interface GameState {
  tick: number;
  serverTime: number;
  phase: 'lobby' | 'countdown' | 'racing' | 'finished';
  countdown: number;
  timeRemaining: number;
  players: PlayerState[];
  projectiles: ProjectileState[];
  traps: TrapState[];
  checkpoints: CheckpointState[];
  leaderboard: LeaderboardEntry[];
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  lap: number;
  kills: number;
}

export interface RoomInfo {
  id: string;
  name: string;
  playerCount: number;
  maxPlayers: number;
  phase: string;
}
