/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GameConfig {
  moveSpeed: number;           // Tank physical movement speed, default 5.0
  turnSpeed: number;           // Tank rotation speed (deg/s) or discrete toggle
  isDiscreteMovement: boolean; // Turn 90-degree snap & step movement (Battle City authentic style)
  projectileSpeed: number;     // Speed of projectile (m/s)
  cooldown: number;            // Fire cooldown in seconds
  camDistance: number;         // Camera ortho height
  camSmoothTime: number;       // Camera follow damping lerp factor (0 to 1) All parameter adjustments automatically parameterize C# scripts!
  explosionParticleCount: number; // Volume of debris particles on destructible shatter
  gridSize: number;            // Custom procedural grid size (e.g. 13 to 21)
  wallDensity: number;         // Ratio of obstacles spawned randomly (0.0 to 1.0)
  brickRatio: number;          // Percent of spawned obstacles that are destructible bricks (0.0 to 1.0)
}

export type BlockType = 0 | 1 | 2 | 3 | 4 | 5; // 0: Empty, 1: Steel (Indestructible), 2: Brick (Destructible), 3: Water, 4: Eagle Base, 5: Breakthrough Command HQ (Finish)

export interface Vector2D {
  x: number;
  y: number;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number; // 0 to 1
}

export interface ProjectileData {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  firedByPlayer: boolean;
}

export interface EnemyTank {
  id: number;
  x: number;
  y: number;
  angle: number; // 0 to 360, multiples of 90 for discrete
  targetAngle: number;
  health: number;
  cooldownTimer: number;
  lastMoveTime: number;
  moveDirection: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
  type: 'basic' | 'fast' | 'heavy';
  aiState?: 'PATROL' | 'CHASE' | 'SHOOT_WALL';
  waypointX?: number; // target tile coordinate
  waypointY?: number;
  stuckTimer?: number;
}

export interface SoundSynth {
  playShoot: () => void;
  playExplosion: () => void;
  playHit: () => void;
  playEngine: (moving: boolean) => void;
  stopEngine: () => void;
}

export interface TurretData {
  id: number;
  gridX: number;
  gridY: number;
  x: number;
  y: number;
  angle: number;
  cooldownTimer: number;
  health: number;
}

export interface ScrapDrop {
  id: number;
  x: number;
  y: number;
  amount: number;
}
