import type { MapConfig, MapId } from './types.js';

export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;
export const MAX_PLAYERS = 24;
export const MIN_PLAYERS_TO_START = 1;
export const ARENA_SIZE = 200;
export const TRACK_RADIUS = 70;
export const TRACK_WIDTH = 18;
export const VEHICLE_MAX_SPEED = 28;
export const VEHICLE_ACCEL = 18;
export const VEHICLE_FRICTION = 0.92;
export const VEHICLE_TURN_SPEED = 2.8;
export const PROJECTILE_SPEED = 55;
export const PROJECTILE_DAMAGE = 12;
export const PROJECTILE_LIFETIME_MS = 2500;
export const FIRE_COOLDOWN_MS = 350;
export const MAX_HEALTH = 100;
export const RESPAWN_MS = 3000;
export const CHECKPOINT_COUNT = 8;
export const LAP_COUNT = 3;
export const CARD_DRAW_INTERVAL_MS = 12000;
export const MAX_HAND_SIZE = 5;
export const MATCH_DURATION_MS = 300000;

export const MAP_PRESETS: Record<MapId, MapConfig> = {
  neon: {
    id: 'neon',
    name: 'Neon Circuit',
    arenaSize: 200,
    trackRadius: 70,
    trackWidth: 18,
    groundColor: 0x1f083a,
    accentColor: 0xff0055,
    fogColor: 0x12002b,
    wallColor: 0xff007f,
    boostColor: 0x00e5ff
  },
  ember: {
    id: 'ember',
    name: 'Ember Drift',
    arenaSize: 200,
    trackRadius: 73,
    trackWidth: 18,
    groundColor: 0x2a1208,
    accentColor: 0xff6a00,
    fogColor: 0x250b00,
    wallColor: 0xff8c42,
    boostColor: 0xffd166
  },
  glacier: {
    id: 'glacier',
    name: 'Glacier Run',
    arenaSize: 220,
    trackRadius: 76,
    trackWidth: 20,
    groundColor: 0x081b2c,
    accentColor: 0x72ddff,
    fogColor: 0x081a2d,
    wallColor: 0x80d8ff,
    boostColor: 0x7ef9ff
  },
  void: {
    id: 'void',
    name: 'Void Rift',
    arenaSize: 210,
    trackRadius: 68,
    trackWidth: 17,
    groundColor: 0x0d0d1f,
    accentColor: 0xa855f7,
    fogColor: 0x090812,
    wallColor: 0xc084fc,
    boostColor: 0xff4ecd
  }
};

export const COLORS = [
  '#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#a55eea',
  '#ff6b81', '#70a1ff', '#7bed9f', '#5352ed', '#ff6348',
  '#00d2d3', '#ff9ff3', '#54a0ff', '#5f27cd', '#01a3a4',
  '#f368e0', '#222f3e', '#576574', '#10ac84', '#ee5253',
  '#0abde3', '#feca57', '#48dbfb', '#ff9f43'
];
