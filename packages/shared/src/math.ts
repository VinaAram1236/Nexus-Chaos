import type { Vec3 } from './types.js';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

export function normalize2D(x: number, z: number): { x: number; z: number } {
  const len = Math.sqrt(x * x + z * z);
  if (len < 0.0001) return { x: 0, z: 0 };
  return { x: x / len, z: z / len };
}

export function angleDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function generateCheckpoints(count: number, radius: number): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    points.push({
      x: Math.cos(angle) * radius,
      y: 0.5,
      z: Math.sin(angle) * radius
    });
  }
  return points;
}

export function isOnTrack(x: number, z: number, radius: number, width: number): boolean {
  const dist = Math.sqrt(x * x + z * z);
  return Math.abs(dist - radius) <= width / 2;
}

export function trackSpeedBonus(x: number, z: number, radius: number, width: number): number {
  return isOnTrack(x, z, radius, width) ? 1.15 : 0.85;
}

export function randomSpawnPoint(index: number, total: number, radius = 65): Vec3 {
  const angle = (index / total) * Math.PI * 2;
  return {
    x: Math.cos(angle) * radius,
    y: 1,
    z: Math.sin(angle) * radius
  };
}
