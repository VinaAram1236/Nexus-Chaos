export enum CardType {
  SpeedBoost = 'speed_boost',
  Shield = 'shield',
  RocketBarrage = 'rocket_barrage',
  FreezeRay = 'freeze_ray',
  Repair = 'repair',
  TurboDraft = 'turbo_draft',
  EMPBlast = 'emp_blast',
  OilSlick = 'oil_slick',
  NitroBurst = 'nitro_burst',
  MirrorShield = 'mirror_shield'
}

export interface CardDefinition {
  type: CardType;
  name: string;
  description: string;
  cooldownMs: number;
  energyCost: number;
}

export const CARD_DEFINITIONS: Record<CardType, CardDefinition> = {
  [CardType.SpeedBoost]: {
    type: CardType.SpeedBoost,
    name: 'Speed Boost',
    description: 'Double max speed for 4 seconds',
    cooldownMs: 8000,
    energyCost: 1
  },
  [CardType.Shield]: {
    type: CardType.Shield,
    name: 'Energy Shield',
    description: 'Block 50 damage for 5 seconds',
    cooldownMs: 12000,
    energyCost: 2
  },
  [CardType.RocketBarrage]: {
    type: CardType.RocketBarrage,
    name: 'Rocket Barrage',
    description: 'Fire 5 homing rockets',
    cooldownMs: 15000,
    energyCost: 3
  },
  [CardType.FreezeRay]: {
    type: CardType.FreezeRay,
    name: 'Freeze Ray',
    description: 'Slow nearby enemies for 3 seconds',
    cooldownMs: 10000,
    energyCost: 2
  },
  [CardType.Repair]: {
    type: CardType.Repair,
    name: 'Field Repair',
    description: 'Restore 40 HP instantly',
    cooldownMs: 14000,
    energyCost: 2
  },
  [CardType.TurboDraft]: {
    type: CardType.TurboDraft,
    name: 'Turbo Draft',
    description: 'Slipstream boost when near others',
    cooldownMs: 6000,
    energyCost: 1
  },
  [CardType.EMPBlast]: {
    type: CardType.EMPBlast,
    name: 'EMP Blast',
    description: 'Disable weapons in radius for 2s',
    cooldownMs: 18000,
    energyCost: 3
  },
  [CardType.OilSlick]: {
    type: CardType.OilSlick,
    name: 'Oil Slick',
    description: 'Drop slippery trap behind you',
    cooldownMs: 9000,
    energyCost: 1
  },
  [CardType.NitroBurst]: {
    type: CardType.NitroBurst,
    name: 'Nitro Burst',
    description: 'Instant forward dash + damage trail',
    cooldownMs: 11000,
    energyCost: 2
  },
  [CardType.MirrorShield]: {
    type: CardType.MirrorShield,
    name: 'Mirror Shield',
    description: 'Reflect next projectile back',
    cooldownMs: 16000,
    energyCost: 3
  }
};

export const ALL_CARD_TYPES = Object.values(CardType);

export function randomCard(): CardType {
  return ALL_CARD_TYPES[Math.floor(Math.random() * ALL_CARD_TYPES.length)];
}
