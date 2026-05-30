/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import { GameConfig, BlockType, Particle, ProjectileData, EnemyTank, Vector2D, TurretData, ScrapDrop } from "../types";
import { audioSynth } from "../utils/audio";
import { Play, RotateCcw, Volume2, VolumeX, Shield, Swords, Sparkles, Compass, AlertTriangle } from "lucide-react";

interface GameViewportProps {
  config: GameConfig;
  onExplosion: () => void;
  onShoot: () => void;
}

const TILE_SIZE = 40; // pixel size in 2D map space

// Audio Toggle State
let audioEnabledGlobal = false;

export default function GameViewport({ config, onExplosion, onShoot }: GameViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Sound configuration
  const [soundEnabled, setSoundEnabled] = useState(audioEnabledGlobal);

  // Game states
  const [gameState, setGameState] = useState<"IDLE" | "PLAYING" | "GAMEOVER" | "VICTORY">("IDLE");
  const [score, setScore] = useState(0);
  const [enemiesRemaining, setEnemiesRemaining] = useState(5);
  const [baseHealth, setBaseHealth] = useState(1); // Eagle Base is destructible

  // Game core entities - allocated dynamically depending on config.gridSize
  const mapRef = useRef<BlockType[][]>(
    Array(25)
      .fill(null)
      .map(() => Array(25).fill(0))
  );
  const blockDamageRef = useRef<number[][]>(
    Array(25)
      .fill(null)
      .map(() => Array(25).fill(0))
  );

  // Smooth camera positions
  const camX = useRef<number>(0);
  const camY = useRef<number>(0);

  // Player tank variables
  const playerX = useRef<number>(0);
  const playerY = useRef<number>(0);
  const playerAngle = useRef<number>(0); // 0: Up (aligned to iso axis)
  const playerTargetAngle = useRef<number>(0);
  const playerHealth = useRef<number>(3);
  const isPlayerMoving = useRef<boolean>(false);
  const shootCooldownTimer = useRef<number>(0);
  const hitFlash = useRef<number>(0); // Flashing white on damage

  // Active inputs
  const keysActive = useRef<Record<string, boolean>>({});

  // Virtual joystick configurations
  const joystickCenter = useRef<Vector2D | null>(null);
  const joystickCurrent = useRef<Vector2D | null>(null);
  const isUsingJoystick = useRef<boolean>(false);

  // Active dynamic entities
  const projectiles = useRef<ProjectileData[]>([]);
  const particles = useRef<Particle[]>([]);
  const enemies = useRef<EnemyTank[]>([]);
  const particleIdCounter = useRef(0);
  const projectileIdCounter = useRef(0);
  const enemyIdCounter = useRef(0);

  // Tower Defense System & Scrap Variables
  const scrapCount = useRef<number>(25); // Start with 25 scrap so they can afford 1 turret right away
  const [scrapDisplay, setScrapDisplay] = useState(25);
  const scrapDrops = useRef<ScrapDrop[]>([]);
  const turrets = useRef<TurretData[]>([]);
  const turretIdCounter = useRef(0);
  const scrapIdCounter = useRef(0);
  const [buildStatusMessage, setBuildStatusMessage] = useState<string>("");
  const messageTimeout = useRef<any>(null);

  // Fog of War Matrices (Diablo Style)
  const revealedRef = useRef<boolean[][]>([]);
  const visibleRef = useRef<boolean[][]>([]);

  // ----------------------------------------------------
  // Dynamic Grid Renderer & BFS Procedural Map Builder (Diablo Style)
  // ----------------------------------------------------
  const resetMap = () => {
    const size = config.gridSize;
    
    // Allocate dual empty matrices
    const freshMap: BlockType[][] = Array(size)
      .fill(null)
      .map(() => Array(size).fill(0));

    const damage: number[][] = Array(size)
      .fill(null)
      .map(() => Array(size).fill(0));

    // Define HQ location (Eagle base) bottom center
    const hqR = size - 1;
    const hqC = Math.floor(size / 2);
    freshMap[hqR][hqC] = 4; // Headquarters base tile

    // Protect Headquarters with brick block surrounds
    const shieldPositions = [
      { r: hqR, c: hqC - 1 },
      { r: hqR - 1, c: hqC - 1 },
      { r: hqR - 1, c: hqC },
      { r: hqR - 1, c: hqC + 1 },
      { r: hqR, c: hqC + 1 }
    ];

    shieldPositions.forEach((pos) => {
      if (pos.r >= 0 && pos.r < size && pos.c >= 0 && pos.c < size) {
        freshMap[pos.r][pos.c] = 2; // brick defenses
      }
    });

    // Spawning coordinates
    const playerSpawnOffset = { r: size - 3, c: hqC }; // Player spawns right above defense
    const enemySpawns = [
      { r: 0, c: 1 },
      { r: 0, c: Math.floor(size / 2) },
      { r: 0, c: size - 2 }
    ];

    // Procedural random rolls for other cells (Diablo-style cellular generator)
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        // Skip HQ, spawning areas, and protective perimeter
        if (r === hqR && c === hqC) continue;
        if (shieldPositions.some((pos) => pos.r === r && pos.c === c)) continue;
        if (r === playerSpawnOffset.r && c === playerSpawnOffset.c) continue;
        if (enemySpawns.some((esp) => esp.r === r && esp.c === c)) continue;

        // Skip immediately adjacent tiles to spawn zones to prevent instant trapping
        if (r <= 1 && Math.abs(c - hqC) <= 1) continue;
        if (r >= size - 4 && Math.abs(c - hqC) <= 1) continue;

        // Roll probability
        if (Math.random() < config.wallDensity) {
          // SteelWall (1) or BrickWall (2) based on slider percentage
          const isBrick = Math.random() < config.brickRatio;
          freshMap[r][c] = isBrick ? 2 : 1;
        }
      }
    }

    // ----------------------------------------------------
    // Pathfinding playability validation (BFS Check)
    // ----------------------------------------------------
    const isLevelPlayable = (start: {r: number, c: number}, goal: {r: number, c: number}) => {
      const queue: {r: number, c: number}[] = [start];
      const visited = Array(size).fill(null).map(() => Array(size).fill(false));
      visited[start.r][start.c] = true;

      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (curr.r === goal.r && curr.c === goal.c) return true;

        const adj = [
          { r: curr.r - 1, c: curr.c },
          { r: curr.r + 1, c: curr.c },
          { r: curr.r, c: curr.c - 1 },
          { r: curr.r, c: curr.c + 1 }
        ];

        for (const next of adj) {
          if (next.r >= 0 && next.r < size && next.c >= 0 && next.c < size) {
            // Free spaces (0) are navigable. Water(3) is impassable for tanks.
            const block = freshMap[next.r][next.c];
            if (!visited[next.r][next.c] && (block === 0 || block === 4)) {
              visited[next.r][next.c] = true;
              queue.push(next);
            }
          }
        }
      }
      return false;
    };

    // Verify player is able to traverse from spawner up to the central map factory and enemy gates
    const keyGate = { r: 1, c: Math.floor(size / 2) };
    const playable = isLevelPlayable(keyGate, playerSpawnOffset);

    // If BFS fails, dig/carve a Diablo-style linear channel from spawns to player base
    if (!playable) {
      let curR = keyGate.r;
      let curC = keyGate.c;
      const targetR = playerSpawnOffset.r;
      const targetC = playerSpawnOffset.c;

      while (curR !== targetR || curC !== targetC) {
        if (curR < targetR) curR++;
        else if (curR > targetR) curR--;
        else if (curC < targetC) curC++;
        else if (curC > targetC) curC--;

        // Carve (except HQ itself)
        if (freshMap[curR][curC] !== 4) {
          freshMap[curR][curC] = 0;
        }
      }
    }

    // Allocate the Breakthrough HQ (Finish point / exit) at top center
    freshMap[0][Math.floor(size / 2)] = 5;

    mapRef.current = freshMap;
    blockDamageRef.current = damage;

    // Reset Fog of War matrices
    revealedRef.current = Array(size).fill(null).map(() => Array(size).fill(false));
    visibleRef.current = Array(size).fill(null).map(() => Array(size).fill(false));

    // Reset Turret Defense & Scrap arrays
    scrapCount.current = 25;
    setScrapDisplay(25);
    scrapDrops.current = [];
    turrets.current = [];
    turretIdCounter.current = 0;
    scrapIdCounter.current = 0;

    // Reset smooth camera values
    camX.current = (size * TILE_SIZE) / 2;
    camY.current = (size * TILE_SIZE) / 2;
  };

  // Convert map coordinates to isometric projection (2.5D camera angle of 45-30 degrees)
  const getIsometricPos = (wfX: number, wfY: number, wfZ: number = 0) => {
    const angleRad = Math.PI / 6; // 30-degree tilt
    const isoX = (wfX - wfY) * Math.cos(angleRad);
    const isoY = (wfX + wfY) * Math.sin(angleRad) - wfZ;
    return { x: isoX, y: isoY };
  };

  // Radar/Minimap & Fog of War state updates on player movement
  const updateFogOfWar = () => {
    const size = config.gridSize;
    if (!revealedRef.current.length || !visibleRef.current.length) {
      revealedRef.current = Array(size).fill(null).map(() => Array(size).fill(false));
      visibleRef.current = Array(size).fill(null).map(() => Array(size).fill(false));
    }

    // Reset current active direct sight visibility
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!visibleRef.current[r]) {
          visibleRef.current[r] = Array(size).fill(false);
        }
        visibleRef.current[r][c] = false;
      }
    }

    // Match player position to direct vision
    const pCol = Math.floor(playerX.current / TILE_SIZE);
    const pRow = Math.floor(playerY.current / TILE_SIZE);
    const visionTiles = 4.5; // active sight distance radius (~5 tiles)

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const dist = Math.hypot(pCol - c, pRow - r);
        if (dist <= visionTiles) {
          if (visibleRef.current[r]) visibleRef.current[r][c] = true;
          if (revealedRef.current[r]) revealedRef.current[r][c] = true;
        }
      }
    }

    // Expand discovery around active defensive turrets too!
    for (const turret of turrets.current) {
      const tCol = Math.floor(turret.x / TILE_SIZE);
      const tRow = Math.floor(turret.y / TILE_SIZE);
      const turretVisionTiles = 3.2;

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const dist = Math.hypot(tCol - c, tRow - r);
          if (dist <= turretVisionTiles) {
            if (visibleRef.current[r]) visibleRef.current[r][c] = true;
            if (revealedRef.current[r]) revealedRef.current[r][c] = true;
          }
        }
      }
    }
  };

  // Overlay flat isometric diamond shade shapes onto specific cells
  const drawIsoDiamondOverlay = (ctx: CanvasRenderingContext2D, col: number, row: number, color: string) => {
    const topX = col * TILE_SIZE;
    const topY = row * TILE_SIZE;
    
    const p0 = getIsometricPos(topX, topY, 0);
    const p1 = getIsometricPos(topX + TILE_SIZE, topY, 0);
    const p2 = getIsometricPos(topX + TILE_SIZE, topY + TILE_SIZE, 0);
    const p3 = getIsometricPos(topX, topY + TILE_SIZE, 0);
    
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  // Area overlaps check collider
  const checkCollider = (wfX: number, wfY: number, checkWaterAllowed: boolean = false) => {
    const size = config.gridSize;
    const bound = size * TILE_SIZE;

    // Outer boundary collision limits
    if (wfX < 12 || wfX > bound - 12 || wfY < 12 || wfY > bound - 12) {
      return true;
    }

    const radius = 12; // tank radius bounding box
    const cellsToCheck = [
      { r: Math.floor((wfY - radius) / TILE_SIZE), c: Math.floor((wfX - radius) / TILE_SIZE) },
      { r: Math.floor((wfY - radius) / TILE_SIZE), c: Math.floor((wfX + radius) / TILE_SIZE) },
      { r: Math.floor((wfY + radius) / TILE_SIZE), c: Math.floor((wfX - radius) / TILE_SIZE) },
      { r: Math.floor((wfY + radius) / TILE_SIZE), c: Math.floor((wfX + radius) / TILE_SIZE) },
    ];

    for (const cell of cellsToCheck) {
      if (cell.r >= 0 && cell.r < size && cell.c >= 0 && cell.c < size) {
        const rowData = mapRef.current[cell.r];
        if (rowData) {
          const type = rowData[cell.c];
          if (type === 1 || type === 2 || type === 4) {
            return true; // Wall obstacle blocks movement
          }
          if (type === 3 && !checkWaterAllowed) {
            return true; // Water blocks tanks, but lets bullets float over
          }
        }
      }
    }
    return false;
  };

  // OOP-based damage model for Walls
  const damageBlock = (col: number, row: number, originX: number, originY: number) => {
    const size = config.gridSize;
    if (row < 0 || row >= size || col < 0 || col >= size) return;
    
    const rowData = mapRef.current[row];
    if (!rowData) return;
    const type = rowData[col];
    
    if (type === 2) {
      // Brick Wall (Destructible Wall - takes 2 hits like classic Battle City)
      const dmgRow = blockDamageRef.current[row];
      const currentDamage = dmgRow ? (dmgRow[col] || 0) : 0;
      
      if (currentDamage >= 1) {
        // Brick shattered (Shatter event)
        mapRef.current[row][col] = 0;
        blockDamageRef.current[row][col] = 0;
        
        // Spawn brick fragments (glowing red-orange bricks particle placeholder chunks)
        spawnParticles(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2, "#ca8a04", 16);
        spawnParticles(originX, originY, "#b45309", 10);

        // Spawn scrap items on brick destroy
        spawnScrapDrop(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2, 2);
        
        if (soundEnabled) audioSynth.playExplosion();
        onExplosion();
      } else {
        // First crack
        blockDamageRef.current[row][col] = currentDamage + 1;
        // Spawn smaller clay chips/sparks placeholder particles
        spawnParticles(originX, originY, "#ea580c", 8);
        if (soundEnabled) audioSynth.playHit();
      }
    } else if (type === 1) {
      // Steel Wall (Indestructible block) - Spawns metallic silver spark particles
      spawnParticles(originX, originY, "#e2e8f0", 6);
      if (soundEnabled) audioSynth.playHit();
    } else if (type === 4) {
      // Eagle base HQ direct hit - Game Over triggered
      mapRef.current[row][col] = 0;
      setBaseHealth(0);
      setGameState("GAMEOVER");
      // Massive golden/yellow debris sparks
      spawnParticles(col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2, "#fbbf24", 45);
      if (soundEnabled) audioSynth.playExplosion();
      onExplosion();
    }
  };

  // Particle systems spawning algorithm
  const spawnParticles = (px: number, py: number, color: string, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.0 + Math.random() * 2.8;
      particleIdCounter.current++;
      particles.current.push({
        id: particleIdCounter.current,
        x: px,
        y: py,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.8 + Math.random() * 3.5,
        color: color,
        life: 1.0,
      });
    }
  };

  const spawnScrapDrop = (x: number, y: number, amount: number) => {
    scrapIdCounter.current++;
    scrapDrops.current.push({
      id: scrapIdCounter.current,
      x: x + (Math.random() - 0.5) * 12,
      y: y + (Math.random() - 0.5) * 12,
      amount: amount
    });
  };

  const triggerPlaceTurret = () => {
    const cost = 15;
    if (scrapCount.current < cost) {
      showBuildMessage("Недостаточно лома! Нужно 15 Scrap.");
      return;
    }

    // Get grid position under player
    const gridX = Math.floor(playerX.current / TILE_SIZE);
    const gridY = Math.floor(playerY.current / TILE_SIZE);
    const size = config.gridSize;

    if (gridX < 0 || gridX >= size || gridY < 0 || gridY >= size) return;

    // Check if cell is empty (type === 0)
    const type = mapRef.current[gridY]?.[gridX];
    if (type !== 0) {
      showBuildMessage("Здесь нельзя строить! Клетка должна быть пустой.");
      return;
    }

    // Check if a turret is already there
    const alreadyHasTurret = turrets.current.some(t => t.gridX === gridX && t.gridY === gridY);
    if (alreadyHasTurret) {
      showBuildMessage("В этой клетке уже стоит турель!");
      return;
    }

    // Spend scrap and build turret
    scrapCount.current -= cost;
    setScrapDisplay(scrapCount.current);

    turretIdCounter.current++;
    const tX = gridX * TILE_SIZE + TILE_SIZE / 2;
    const tY = gridY * TILE_SIZE + TILE_SIZE / 2;

    turrets.current.push({
      id: turretIdCounter.current,
      gridX,
      gridY,
      x: tX,
      y: tY,
      angle: 0,
      cooldownTimer: 0,
      health: 100
    });

    spawnParticles(tX, tY, "#10b981", 15); // green construction sparkles
    if (soundEnabled) {
      audioSynth.playHit();
    }
    showBuildMessage("Оборонительная турель успешно развернута!");
  };

  const showBuildMessage = (msg: string) => {
    setBuildStatusMessage(msg);
    if (messageTimeout.current) clearTimeout(messageTimeout.current);
    messageTimeout.current = setTimeout(() => {
      setBuildStatusMessage("");
    }, 2500);
  };

  const updateTurrets = (dt: number) => {
    for (const turret of turrets.current) {
      if (turret.cooldownTimer > 0) {
        turret.cooldownTimer -= dt;
      }

      // Find nearest enemy in range
      const range = 180; // range in pixels
      let nearestEnemy: EnemyTank | null = null;
      let minDistance = Infinity;

      for (const enemy of enemies.current) {
        const dx = enemy.x - turret.x;
        const dy = enemy.y - turret.y;
        const dist = Math.hypot(dx, dy);
        if (dist < range && dist < minDistance) {
          minDistance = dist;
          nearestEnemy = enemy;
        }
      }

      if (nearestEnemy) {
        // Aim dome towards enemy (converted from pixel spaces)
        const dx = nearestEnemy.x - turret.x;
        const dy = nearestEnemy.y - turret.y;
        const targetAngleRad = Math.atan2(dy, dx);
        const targetAngleDeg = (targetAngleRad * 180) / Math.PI;

        let diff = targetAngleDeg - turret.angle;
        while (diff < -180) diff += 360;
        while (diff > 180) diff -= 360;
        turret.angle += diff * dt * 5.0; // Slerp speed

        // Shoot at enemy when cooldown reaches 0
        if (turret.cooldownTimer <= 0) {
          turret.cooldownTimer = 1.2; // 1.2 second fire rate

          // Spawn bullet moving in direction of aimed angle
          const angleRad = (turret.angle * Math.PI) / 180;
          const vx = Math.cos(angleRad) * (config.projectileSpeed * 40); // convert m/s to pixels/s
          const vy = Math.sin(angleRad) * (config.projectileSpeed * 40);

          projectileIdCounter.current++;
          projectiles.current.push({
            id: projectileIdCounter.current,
            x: turret.x + Math.cos(angleRad) * 16,
            y: turret.y + Math.sin(angleRad) * 16,
            vx,
            vy,
            radius: 3.0,
            firedByPlayer: true // fights against enemies
          });

          if (soundEnabled) {
            audioSynth.playShoot();
          }
          onShoot();
        }
      }
    }
  };

  // Launch tank projectile
  const fireProjectile = (firedByPlayer: boolean, originX: number, originY: number, angleDegrees: number) => {
    const angleRad = (angleDegrees * Math.PI) / 180;
    const vx = Math.sin(angleRad) * config.projectileSpeed;
    const vy = -Math.cos(angleRad) * config.projectileSpeed;

    projectileIdCounter.current++;
    projectiles.current.push({
      id: projectileIdCounter.current,
      x: originX + Math.sin(angleRad) * 16,
      y: originY - Math.cos(angleRad) * 16,
      vx,
      vy,
      radius: 3.5,
      firedByPlayer,
    });

    if (soundEnabled) audioSynth.playShoot();
    onShoot();
  };

  // Setup core starting locations
  const startGame = () => {
    resetMap();
    const size = config.gridSize;

    playerX.current = (size * TILE_SIZE) / 2;
    playerY.current = size * TILE_SIZE - 60; // Spawns safely bottom center
    playerAngle.current = 0;
    playerTargetAngle.current = 0;
    playerHealth.current = 3;
    setBaseHealth(1);
    setScore(0);
    setEnemiesRemaining(5);

    projectiles.current = [];
    particles.current = [];
    enemies.current = [];

    // Spawn 3 initial enemy tanks spaced isometrically at top edge of the generated map
    const cols = [1, Math.floor(size / 2), size - 2];
    for (let i = 0; i < 3; i++) {
      enemyIdCounter.current++;
      enemies.current.push({
        id: enemyIdCounter.current,
        x: cols[i] * TILE_SIZE + TILE_SIZE / 2,
        y: TILE_SIZE + 20,
        angle: 180, // Facing down towards the base HQ
        targetAngle: 180,
        health: 1,
        cooldownTimer: 1.0 + Math.random() * 2.0,
        lastMoveTime: 0,
        moveDirection: 'DOWN',
        type: i === 1 ? 'fast' : 'basic',
      });
    }

    setGameState("PLAYING");
    updateFogOfWar();
    if (soundEnabled) {
      audioSynth.playEngine(false);
    }
  };

  // Mobile virtual joysticks
  const handleJoystickStart = (clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const touchX = clientX - rect.left;
    const touchY = clientY - rect.top;

    if (touchX < rect.width / 2) {
      isUsingJoystick.current = true;
      joystickCenter.current = { x: touchX, y: touchY };
      joystickCurrent.current = { x: touchX, y: touchY };
    }
  };

  const handleJoystickMove = (clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    if (!isUsingJoystick.current || !joystickCenter.current) return;
    const rect = canvas.getBoundingClientRect();
    const touchX = clientX - rect.left;
    const touchY = clientY - rect.top;

    const dx = touchX - joystickCenter.current.x;
    const dy = touchY - joystickCenter.current.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxRadius = 40;

    if (distance > maxRadius) {
      joystickCurrent.current = {
        x: joystickCenter.current.x + (dx / distance) * maxRadius,
        y: joystickCenter.current.y + (dy / distance) * maxRadius,
      };
    } else {
      joystickCurrent.current = { x: touchX, y: touchY };
    }
  };

  const handleJoystickEnd = () => {
    isUsingJoystick.current = false;
    joystickCenter.current = null;
    joystickCurrent.current = null;
  };

  // Key updates
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysActive.current[k] = true;
      keysActive.current[e.key] = true; // Arrows support

      if (k === "b") {
        triggerPlaceTurret();
      }

      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(e.key)) {
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysActive.current[k] = false;
      keysActive.current[e.key] = false;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      audioSynth.stopEngine();
    };
  }, []);

  // Update Game Loop Frame
  useEffect(() => {
    let animationId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;

      if (gameState === "PLAYING") {
        updateGameCore(dt);
      }
      renderGameFrame();

      animationId = requestAnimationFrame(loop);
    };

    const updateGameCore = (dt: number) => {
      const size = config.gridSize;

      if (shootCooldownTimer.current > 0) {
        shootCooldownTimer.current -= dt;
      }
      if (hitFlash.current > 0) {
        hitFlash.current -= dt * 4;
      }

      // Track controls inputs
      let rawDx = 0;
      let rawDy = 0;

      if (keysActive.current["w"] || keysActive.current["arrowup"]) rawDy = -1;
      if (keysActive.current["s"] || keysActive.current["arrowdown"]) rawDy = 1;
      if (keysActive.current["a"] || keysActive.current["arrowleft"]) rawDx = -1;
      if (keysActive.current["d"] || keysActive.current["arrowright"]) rawDx = 1;

      // Virtual joystick
      if (isUsingJoystick.current && joystickCenter.current && joystickCurrent.current) {
        const jdX = joystickCurrent.current.x - joystickCenter.current.x;
        const jdY = joystickCurrent.current.y - joystickCenter.current.y;
        if (Math.abs(jdX) > 10 || Math.abs(jdY) > 10) {
          if (Math.abs(jdX) > Math.abs(jdY)) {
            rawDx = jdX > 0 ? 1 : -1;
          } else {
            rawDy = jdY > 0 ? 1 : -1;
          }
        }
      }

      const inputTriggered = rawDx !== 0 || rawDy !== 0;
      isPlayerMoving.current = inputTriggered;

      if (inputTriggered) {
        let desiredAngle = playerAngle.current;

        if (rawDx === 1) desiredAngle = 90; // RIGHT
        else if (rawDx === -1) desiredAngle = 270; // LEFT
        else if (rawDy === -1) desiredAngle = 0; // UP
        else if (rawDy === 1) desiredAngle = 180; // DOWN

        playerTargetAngle.current = desiredAngle;

        if (config.isDiscreteMovement) {
          playerAngle.current = desiredAngle;
        } else {
          let diff = desiredAngle - playerAngle.current;
          while (diff < -180) diff += 360;
          while (diff > 180) diff -= 360;

          const turnStep = config.turnSpeed * dt;
          if (Math.abs(diff) <= turnStep) {
            playerAngle.current = desiredAngle;
          } else {
            playerAngle.current += Math.sign(diff) * turnStep;
          }
        }

        // Apply movement vector forward
        const moveRad = (playerAngle.current * Math.PI) / 180;
        const speedMultiplier = config.moveSpeed * dt * 50;

        const nextPX = playerX.current + Math.sin(moveRad) * speedMultiplier;
        const nextPY = playerY.current - Math.cos(moveRad) * speedMultiplier;

        if (!checkCollider(nextPX, nextPY)) {
          playerX.current = nextPX;
          playerY.current = nextPY;
        } else {
          // Slide helper
          if (Math.sin(moveRad) !== 0) {
            if (!checkCollider(playerX.current, nextPY)) playerY.current = nextPY;
          } else if (Math.cos(moveRad) !== 0) {
            if (!checkCollider(nextPX, playerY.current)) playerX.current = nextPX;
          }
        }
      }

      if (soundEnabled) {
        audioSynth.playEngine(inputTriggered);
      }

      // Fire weapon
      if (keysActive.current[" "] || keysActive.current["f"]) {
        if (shootCooldownTimer.current <= 0) {
          fireProjectile(true, playerX.current, playerY.current, playerAngle.current);
          shootCooldownTimer.current = config.cooldown;
        }
      }

      // Update Fog of War direct lines of sight
      updateFogOfWar();

      // Check if player reached the Breakthrough Exit / Command HQ (Block type 5)
      const pGridCol = Math.floor(playerX.current / TILE_SIZE);
      const pGridRow = Math.floor(playerY.current / TILE_SIZE);
      if (pGridCol >= 0 && pGridCol < size && pGridRow >= 0 && pGridRow < size) {
        if (mapRef.current[pGridRow]?.[pGridCol] === 5) {
          setGameState("VICTORY");
          spawnParticles(playerX.current, playerY.current, "#06b6d4", 45);
          if (soundEnabled) {
            audioSynth.playExplosion();
          }
        }
      }

      // Enemies AI State Machine FSM (PATROL, CHASE, SHOOT_WALL)
      enemies.current.forEach((enemy) => {
        enemy.cooldownTimer -= dt;

        if (!enemy.aiState) {
          enemy.aiState = "PATROL";
          enemy.stuckTimer = 0;
        }

        const distToPlayer = Math.hypot(playerX.current - enemy.x, playerY.current - enemy.y);
        
        // Find closest threat target: player or nearby turrets
        let activeTarget = { x: playerX.current, y: playerY.current, isPlayer: true };
        let targetDist = distToPlayer;

        for (const turret of turrets.current) {
          const distToTurret = Math.hypot(turret.x - enemy.x, turret.y - enemy.y);
          if (distToTurret < targetDist) {
            targetDist = distToTurret;
            activeTarget = { x: turret.x, y: turret.y, isPlayer: false };
          }
        }

        // FSM State transitions based on range checks and sight indicators
        if (targetDist < 190) { // ~6.5 tiles separation radius
          // Measure if forward movement direction is blocked by a Brick Wall (type 2)
          const enemyGridCol = Math.floor(enemy.x / TILE_SIZE);
          const enemyGridRow = Math.floor(enemy.y / TILE_SIZE);
          let checkCol = enemyGridCol;
          let checkRow = enemyGridRow;

          if (enemy.moveDirection === 'UP') checkRow--;
          else if (enemy.moveDirection === 'DOWN') checkRow++;
          else if (enemy.moveDirection === 'LEFT') checkCol--;
          else if (enemy.moveDirection === 'RIGHT') checkCol++;

          const facingBlock = mapRef.current[checkRow]?.[checkCol] ?? 0;
          if (facingBlock === 2) {
            enemy.aiState = "SHOOT_WALL";
          } else {
            enemy.aiState = "CHASE";
          }
        } else {
          enemy.aiState = "PATROL";
        }

        // Action Executions depending on current behavioral mode
        let evX = 0;
        let evY = 0;
        let speedMultiplier = 1.0;

        if (enemy.aiState === "SHOOT_WALL") {
          // SHOOT_WALL: Blocked by destructibles. Halt pathing and shoot bullet to blast path open
          speedMultiplier = 0.0;
          if (enemy.cooldownTimer <= 0) {
            fireProjectile(false, enemy.x, enemy.y, enemy.angle);
            enemy.cooldownTimer = 1.2 + Math.random() * 0.8; // shorter reload specifically for demolition
          }
        } else if (enemy.aiState === "CHASE") {
          // CHASE: Target found, orient dome/wheels and shoot immediately when aligned with separator axis
          speedMultiplier = enemy.type === 'fast' ? 1.35 : (enemy.type === 'heavy' ? 0.75 : 1.0);
          
          const nowSec = performance.now() / 1000;
          if (nowSec - enemy.lastMoveTime > 0.8 + Math.random() * 0.8) {
            const dx = activeTarget.x - enemy.x;
            const dy = activeTarget.y - enemy.y;

            if (Math.abs(dx) > Math.abs(dy)) {
              enemy.moveDirection = dx > 0 ? 'RIGHT' : 'LEFT';
            } else {
              enemy.moveDirection = dy > 0 ? 'DOWN' : 'UP';
            }
            enemy.lastMoveTime = nowSec;

            if (enemy.moveDirection === 'UP') enemy.angle = 0;
            if (enemy.moveDirection === 'DOWN') enemy.angle = 180;
            if (enemy.moveDirection === 'LEFT') enemy.angle = 270;
            if (enemy.moveDirection === 'RIGHT') enemy.angle = 90;
          }

          if (enemy.cooldownTimer <= 0) {
            const dx = Math.abs(enemy.x - activeTarget.x);
            const dy = Math.abs(enemy.y - activeTarget.y);
            let sShoot = false;

            if (dx < 20 && Math.sign(activeTarget.y - enemy.y) === (enemy.angle === 180 ? 1 : -1)) {
              sShoot = true;
            } else if (dy < 20 && Math.sign(activeTarget.x - enemy.x) === (enemy.angle === 90 ? 1 : -1)) {
              sShoot = true;
            }

            if (sShoot) {
              fireProjectile(false, enemy.x, enemy.y, enemy.angle);
              enemy.cooldownTimer = 1.4 + Math.random() * 2.0;
            }
          }
        } else {
          // PATROL: Idle wander and search area paths
          speedMultiplier = 0.65;
          const nowSec = performance.now() / 1000;
          if (nowSec - enemy.lastMoveTime > 2.0 + Math.random() * 1.5) {
            const direct: ('UP' | 'DOWN' | 'LEFT' | 'RIGHT')[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
            if (enemy.y < playerY.current && Math.random() > 0.3) {
              direct.push('DOWN'); // bias downwards search paths
            }
            enemy.moveDirection = direct[Math.floor(Math.random() * direct.length)];
            enemy.lastMoveTime = nowSec;

            if (enemy.moveDirection === 'UP') enemy.angle = 0;
            if (enemy.moveDirection === 'DOWN') enemy.angle = 180;
            if (enemy.moveDirection === 'LEFT') enemy.angle = 270;
            if (enemy.moveDirection === 'RIGHT') enemy.angle = 90;
          }

          if (enemy.cooldownTimer <= 0 && Math.random() < 0.25) {
            fireProjectile(false, enemy.x, enemy.y, enemy.angle);
            enemy.cooldownTimer = 2.0 + Math.random() * 2.5;
          }
        }

        const enemySpeed = enemy.type === 'fast' ? config.moveSpeed * 1.25 : config.moveSpeed * 0.75;
        const currentSpeed = enemySpeed * dt * 50 * speedMultiplier;

        if (enemy.moveDirection === 'UP') evY = -currentSpeed;
        if (enemy.moveDirection === 'DOWN') evY = currentSpeed;
        if (enemy.moveDirection === 'LEFT') evX = -currentSpeed;
        if (enemy.moveDirection === 'RIGHT') evX = currentSpeed;

        const nextEx = enemy.x + evX;
        const nextEy = enemy.y + evY;

        if (!checkCollider(nextEx, nextEy)) {
          enemy.x = nextEx;
          enemy.y = nextEy;
        } else {
          // Divert stuck AI routes immediately to avoid getting lodged
          enemy.lastMoveTime = 0;
          const altDirs: ('UP' | 'DOWN' | 'LEFT' | 'RIGHT')[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
          enemy.moveDirection = altDirs[Math.floor(Math.random() * altDirs.length)];
          if (enemy.moveDirection === 'UP') enemy.angle = 0;
          if (enemy.moveDirection === 'DOWN') enemy.angle = 180;
          if (enemy.moveDirection === 'LEFT') enemy.angle = 270;
          if (enemy.moveDirection === 'RIGHT') enemy.angle = 90;
        }
      });

      // Bullets physics handling
      projectiles.current = projectiles.current.filter((proj) => {
        proj.x += proj.vx * dt * 50;
        proj.y += proj.vy * dt * 50;

        const maxBound = size * TILE_SIZE;
        if (proj.x < 0 || proj.x > maxBound || proj.y < 0 || proj.y > maxBound) {
          spawnParticles(proj.x, proj.y, "#64748b", 4);
          return false; // delete bullet
        }

        const gCol = Math.floor(proj.x / TILE_SIZE);
        const gRow = Math.floor(proj.y / TILE_SIZE);

        if (gCol >= 0 && gCol < size && gRow >= 0 && gRow < size) {
          const rowData = mapRef.current[gRow];
          if (rowData) {
            const type = rowData[gCol];
            if (type !== undefined && type !== 0 && type !== 3) {
              damageBlock(gCol, gRow, proj.x, proj.y);
              return false; // delete bullet
            }
          }
        }

        // Hit player tank or enemy
        if (proj.firedByPlayer) {
          for (let i = 0; i < enemies.current.length; i++) {
            const enemy = enemies.current[i];
            if (Math.hypot(proj.x - enemy.x, proj.y - enemy.y) < 18) {
              enemy.health--;
              spawnParticles(proj.x, proj.y, "#f43f5e", 10);
              
              if (enemy.health <= 0) {
                enemies.current.splice(i, 1);
                setScore((prev) => prev + 100);

                // Spawn Scrap drops on enemy destruction
                const scrapAmount = enemy.type === 'heavy' ? 8 : (enemy.type === 'fast' ? 5 : 3);
                spawnScrapDrop(enemy.x, enemy.y, scrapAmount);

                setEnemiesRemaining((prev) => {
                  const remaining = Math.max(0, prev - 1);
                  if (remaining === 0) {
                    setGameState("VICTORY");
                  }
                  return remaining;
                });
                spawnParticles(enemy.x, enemy.y, "#d97706", 24);
                if (soundEnabled) audioSynth.playExplosion();
                onExplosion();
              } else {
                if (soundEnabled) audioSynth.playHit();
              }
              return false;
            }
          }
        } else {
          if (Math.hypot(proj.x - playerX.current, proj.y - playerY.current) < 18) {
            playerHealth.current--;
            hitFlash.current = 1.0;
            spawnParticles(proj.x, proj.y, "#f43f5e", 12);

            if (playerHealth.current <= 0) {
              setGameState("GAMEOVER");
              spawnParticles(playerX.current, playerY.current, "#ef4444", 32);
              if (soundEnabled) audioSynth.playExplosion();
              onExplosion();
            } else {
              if (soundEnabled) audioSynth.playHit();
            }
            return false;
          }
        }

        return true;
      });

      // Debris / particle decays
      particles.current = particles.current.filter((part) => {
        part.x += part.vx;
        part.y += part.vy;
        part.life -= dt * 2.2;
        return part.life > 0;
      });

      // ----------------------------------------------------
      // Scrap Collection Detection
      // ----------------------------------------------------
      for (let i = scrapDrops.current.length - 1; i >= 0; i--) {
        const scrap = scrapDrops.current[i];
        const dist = Math.hypot(playerX.current - scrap.x, playerY.current - scrap.y);
        
        // Magnet collect radius (e.g., 22px)
        if (dist < 22) {
          spawnParticles(scrap.x, scrap.y, "#fac014", 6); // Golden flashes
          scrapCount.current += scrap.amount;
          setScrapDisplay(scrapCount.current);
          if (soundEnabled) {
            audioSynth.playHit(); // light feedback ding
          }
          scrapDrops.current.splice(i, 1);
        }
      }

      // ----------------------------------------------------
      // Turret Updates (Tower Defense Attacks)
      // ----------------------------------------------------
      updateTurrets(dt);

      // Camera smooth damping follower
      const dampingSpeed = 1 - config.camSmoothTime;
      camX.current += (playerX.current - camX.current) * dampingSpeed;
      camY.current += (playerY.current - camY.current) * dampingSpeed;
    };

    // Render the Top-down minimap/radar overlay canvas
    const renderMinimap = () => {
      const minimapCanvas = document.getElementById("minimap-canvas") as HTMLCanvasElement | null;
      if (!minimapCanvas) return;
      const mCtx = minimapCanvas.getContext("2d");
      if (!mCtx) return;

      const size = config.gridSize;
      const mSize = minimapCanvas.width;
      mCtx.clearRect(0, 0, mSize, mSize);

      // Draw a subtle grid lines backdrop
      mCtx.strokeStyle = "rgba(16, 185, 129, 0.05)";
      mCtx.lineWidth = 0.5;
      const step = mSize / size;
      for (let i = 0; i <= size; i++) {
        mCtx.beginPath();
        mCtx.moveTo(i * step, 0);
        mCtx.lineTo(i * step, mSize);
        mCtx.stroke();

        mCtx.beginPath();
        mCtx.moveTo(0, i * step);
        mCtx.lineTo(mSize, i * step);
        mCtx.stroke();
      }

      // Draw each cell represented if revealed
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const isRevealed = revealedRef.current[r]?.[c];
          const isVisible = visibleRef.current[r]?.[c];

          if (isRevealed) {
            const blockType = mapRef.current[r]?.[c];
            mCtx.fillStyle = "rgba(16, 185, 129, 0.08)"; // Explored corridor (very dark green tile tint)

            if (blockType === 1) {
              mCtx.fillStyle = isVisible ? "rgba(148, 163, 184, 0.75)" : "rgba(71, 85, 105, 0.4)"; // Steel Wall
            } else if (blockType === 2) {
              mCtx.fillStyle = isVisible ? "rgba(249, 115, 22, 0.75)" : "rgba(124, 45, 18, 0.4)"; // Brick Wall
            } else if (blockType === 4) {
              mCtx.fillStyle = "#eab308"; // Headquarters Base (Yellow)
            } else if (blockType === 5) {
              mCtx.fillStyle = "#06b6d4"; // Breakthrough Command HQ Finish (Teal)
            }

            mCtx.fillRect(c * step, r * step, step - 0.5, step - 0.5);
          } else {
            // Unexplored (pitch black)
            mCtx.fillStyle = "#030712";
            mCtx.fillRect(c * step, r * step, step, step);
          }
        }
      }

      // Draw active player on radar (glowing green dot)
      const pCol = playerX.current / TILE_SIZE;
      const pRow = playerY.current / TILE_SIZE;
      mCtx.beginPath();
      mCtx.arc(pCol * step, pRow * step, 3, 0, Math.PI * 2);
      mCtx.fillStyle = "#10b981"; // Pulse green player
      mCtx.fill();
      mCtx.strokeStyle = "#ffffff";
      mCtx.lineWidth = 1;
      mCtx.stroke();

      // Draw active turrets if any
      for (const t of turrets.current) {
        const tCol = t.x / TILE_SIZE;
        const tRow = t.y / TILE_SIZE;
        mCtx.beginPath();
        mCtx.arc(tCol * step, tRow * step, 2, 0, Math.PI * 2);
        mCtx.fillStyle = "#60a5fa"; // cyan blue turret indicator
        mCtx.fill();
      }

      // Draw active enemy tanks on radar, ONLY if they are inside player's direct line of sight (visibleRef is true)!
      enemies.current.forEach((enemy) => {
        const eCol = Math.floor(enemy.x / TILE_SIZE);
        const eRow = Math.floor(enemy.y / TILE_SIZE);
        const isVisible = visibleRef.current[eRow]?.[eCol];

        if (isVisible) {
          const px = (enemy.x / TILE_SIZE) * step;
          const py = (enemy.y / TILE_SIZE) * step;
          mCtx.beginPath();
          mCtx.arc(px, py, 2.5, 0, Math.PI * 2);
          mCtx.fillStyle = "#ef4444"; // Hot red threat
          mCtx.fill();
        }
      });
    };

    // Isometric Projection drawing loops
    const renderGameFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);

      // Deep space canvas paint brush bg
      ctx.fillStyle = "#090d16"; 
      ctx.fillRect(0, 0, rect.width, rect.height);

      const size = config.gridSize;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      // Project translation center offsets
      const smoothCamIso = getIsometricPos(camX.current, camY.current);
      const viewOffsetX = centerX - smoothCamIso.x;
      const viewOffsetY = centerY - smoothCamIso.y;

      ctx.save();
      ctx.translate(viewOffsetX, viewOffsetY);

      // ----------------------------------------------------
      // DRAW ISOMETRIC LAND GROUND FLAT PLANE (Earth context)
      // ----------------------------------------------------
      const totalArenaSize = size * TILE_SIZE;
      ctx.beginPath();
      const p0 = getIsometricPos(0, 0);
      const p1 = getIsometricPos(totalArenaSize, 0);
      const p2 = getIsometricPos(totalArenaSize, totalArenaSize);
      const p3 = getIsometricPos(0, totalArenaSize);

      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();

      // Earth concrete colors
      ctx.fillStyle = "#111827"; 
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = "#1e293b";
      ctx.stroke();

      // Draw light ground grid boundaries coordinates
      ctx.strokeStyle = "rgba(51, 65, 85, 0.15)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= size; i++) {
        const offset = i * TILE_SIZE;
        // Horizontal
        const gdA = getIsometricPos(0, offset);
        const gdB = getIsometricPos(totalArenaSize, offset);
        ctx.beginPath();
        ctx.moveTo(gdA.x, gdA.y);
        ctx.lineTo(gdB.x, gdB.y);
        ctx.stroke();

        // Vertical
        const gdC = getIsometricPos(offset, 0);
        const gdD = getIsometricPos(offset, totalArenaSize);
        ctx.beginPath();
        ctx.moveTo(gdC.x, gdC.y);
        ctx.lineTo(gdD.x, gdD.y);
        ctx.stroke();
      }

      // ----------------------------------------------------
      // SORTED ISOMETRIC DEPTH OBJECT DRAWING (Painters Order)
      // ----------------------------------------------------
      for (let depth = 0; depth < size * 2; depth++) {
        for (let row = 0; row < size; row++) {
          const col = depth - row;
          if (col >= 0 && col < size) {
            const isRevealed = revealedRef.current[row]?.[col] ?? false;
            const isVisible = visibleRef.current[row]?.[col] ?? false;

            if (!isRevealed) {
              // Complete dark unexplored cell overlay
              drawIsoDiamondOverlay(ctx, col, row, "#090d16");
            } else {
              // Draw the cell's physical block (walls, hq)
              const rowData = mapRef.current[row];
              if (rowData) {
                const blockType = rowData[col];
                if (blockType !== undefined && blockType !== 0) {
                  drawIsoBlock(ctx, col, row, blockType);
                }
              }

              // Draw deployed turrets on this cell in visual depth ordering
              const cellTurret = turrets.current.find(t => t.gridX === col && t.gridY === row);
              if (cellTurret) {
                drawIsoTurret(ctx, col, row, cellTurret.angle);
              }

              // Draw scattered scrap metal drops on this cell in visual depth ordering
              const cellScraps = scrapDrops.current.filter(
                s => Math.floor(s.x / TILE_SIZE) === col && Math.floor(s.y / TILE_SIZE) === row
              );
              cellScraps.forEach(scrap => {
                drawIsoScrap(ctx, col, row, scrap.id);
              });

              // Apply visited semi-dark fog shroud if player has moved away from this cell
              if (!isVisible) {
                drawIsoDiamondOverlay(ctx, col, row, "rgba(9, 13, 22, 0.68)");
              }
            }
          }
        }
      }

      // Render Player and AI Enemies
      if (gameState === "PLAYING" || gameState === "GAMEOVER") {
        // Player
        drawIsoTank(ctx, playerX.current, playerY.current, playerAngle.current, "#059669", true);

        // Enemies (only draw if inside active line-of-sight visibility!)
        enemies.current.forEach((enemy) => {
          const eCol = Math.floor(enemy.x / TILE_SIZE);
          const eRow = Math.floor(enemy.y / TILE_SIZE);
          const isVisible = visibleRef.current[eRow]?.[eCol] ?? false;

          if (isVisible) {
            const skinColor = enemy.type === 'fast' ? "#d97706" : "#dc2626";
            drawIsoTank(ctx, enemy.x, enemy.y, enemy.angle, skinColor, false);
          }
        });
      }

      // Render projectiles
      projectiles.current.forEach((proj) => {
        const bulletIso = getIsometricPos(proj.x, proj.y, 8); // height above ground 8m
        ctx.beginPath();
        ctx.arc(bulletIso.x, bulletIso.y, proj.radius, 0, Math.PI * 2);
        ctx.fillStyle = proj.firedByPlayer ? "#10b981" : "#ef4444";
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // Render Particles sparks placeholders
      particles.current.forEach((part) => {
        const partZ = (1 - part.life) * 32; // ascends upwards like dust clouds
        const pIso = getIsometricPos(part.x, part.y, partZ);
        ctx.beginPath();
        ctx.arc(pIso.x, pIso.y, part.size * part.life, 0, Math.PI * 2);
        ctx.fillStyle = part.color;
        ctx.globalAlpha = part.life;
        ctx.fill();
        ctx.globalAlpha = 1.0; // reset transparency
      });

      ctx.restore();

      // Draw Top-down Minimap HUD layer onto its secondary canvas target
      renderMinimap();

      // Draw onscreen virtual joystick knob on active mouse pulls
      if (isUsingJoystick.current && joystickCenter.current && joystickCurrent.current) {
        ctx.beginPath();
        ctx.arc(joystickCenter.current.x, joystickCenter.current.y, 40, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.fill();
        ctx.strokeStyle = "rgba(52, 211, 153, 0.4)";
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(joystickCurrent.current.x, joystickCurrent.current.y, 16, 0, Math.PI * 2);
        ctx.fillStyle = "#10b981";
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    };

    // Rendering isometric 2.5D boxes
    const drawIsoBlock = (ctx: CanvasRenderingContext2D, col: number, row: number, type: BlockType) => {
      const topX = col * TILE_SIZE;
      const topY = row * TILE_SIZE;
      const wallHeight = 28;

      const base0 = getIsometricPos(topX, topY, 0);
      const base1 = getIsometricPos(topX + TILE_SIZE, topY, 0);
      const base2 = getIsometricPos(topX + TILE_SIZE, topY + TILE_SIZE, 0);
      const base3 = getIsometricPos(topX, topY + TILE_SIZE, 0);

      const roof0 = getIsometricPos(topX, topY, wallHeight);
      const roof1 = getIsometricPos(topX + TILE_SIZE, topY, wallHeight);
      const roof2 = getIsometricPos(topX + TILE_SIZE, topY + TILE_SIZE, wallHeight);
      const roof3 = getIsometricPos(topX, topY + TILE_SIZE, wallHeight);

      let topColor = "#1f2937";
      let leftColor = "#111827";
      let rightColor = "#1f2937";

      if (type === 1) {
        // SteelWall (Indestructible Silver Plates)
        topColor = "#94a3b8"; 
        leftColor = "#334155";
        rightColor = "#475569";
      } else if (type === 2) {
        // BrickWall (Destructible Red bricks)
        topColor = "#ea580c"; 
        leftColor = "#7c2d12";
        rightColor = "#9a3412";
      } else if (type === 4) {
        // Headquarters (Yellow Gold eagle colors)
        topColor = "#eab308";
        leftColor = "#854d0e";
        rightColor = "#a16207";
      } else if (type === 5) {
        // Breakthrough Command HQ (Exit point) - glowing neon teal colors!
        topColor = "#22d3ee";
        leftColor = "#0891b2";
        rightColor = "#0e7490";
      }

      // Left face
      ctx.beginPath();
      ctx.moveTo(base0.x, base0.y);
      ctx.lineTo(base3.x, base3.y);
      ctx.lineTo(roof3.x, roof3.y);
      ctx.lineTo(roof0.x, roof0.y);
      ctx.closePath();
      ctx.fillStyle = leftColor;
      ctx.fill();

      // Right face
      ctx.beginPath();
      ctx.moveTo(base3.x, base3.y);
      ctx.lineTo(base2.x, base2.y);
      ctx.lineTo(roof2.x, roof2.y);
      ctx.lineTo(roof3.x, roof3.y);
      ctx.closePath();
      ctx.fillStyle = rightColor;
      ctx.fill();

      // Roof face
      ctx.beginPath();
      ctx.moveTo(roof0.x, roof0.y);
      ctx.lineTo(roof1.x, roof1.y);
      ctx.lineTo(roof2.x, roof2.y);
      ctx.lineTo(roof3.x, roof3.y);
      ctx.closePath();
      ctx.fillStyle = topColor;
      ctx.fill();

      // Fine lines
      ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Rendering damage cracks overlay on brick ruins
      if (type === 2) {
        const damageLevel = blockDamageRef.current[row][col];
        if (damageLevel >= 1) {
          ctx.beginPath();
          ctx.moveTo(roof0.x + 4, roof0.y + 4);
          ctx.lineTo(roof2.x - 4, roof2.y - 4);
          ctx.moveTo(roof1.x - 4, roof1.y + 4);
          ctx.lineTo(roof3.x + 4, roof3.y - 4);
          ctx.strokeStyle = "#290800";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Drawing Base HUD overlay symbol
      if (type === 4) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 9px tracking-wide monospace";
        ctx.textAlign = "center";
        const hqIso = getIsometricPos(topX + TILE_SIZE / 2, topY + TILE_SIZE / 2, wallHeight + 1);
        ctx.fillText("HQ", hqIso.x, hqIso.y + 3);
      } else if (type === 5) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 9px tracking-wide monospace";
        ctx.textAlign = "center";
        const hqIso = getIsometricPos(topX + TILE_SIZE / 2, topY + TILE_SIZE / 2, wallHeight + 1);
        ctx.fillText("EXIT", hqIso.x, hqIso.y + 3);

        // Concentric radar circles for EXIT point
        ctx.beginPath();
        ctx.arc(hqIso.x, hqIso.y - 6, 6, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(34, 211, 238, 0.85)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    };

    const drawIsoScrap = (ctx: CanvasRenderingContext2D, col: number, row: number, id: number) => {
      // Bobbing animation based on frame time
      const pulse = Math.sin(performance.now() * 0.005 + id * 2) * 3;
      const centerX = col * TILE_SIZE + TILE_SIZE / 2;
      const centerY = row * TILE_SIZE + TILE_SIZE / 2;
      const scrapIso = getIsometricPos(centerX, centerY, 4 + pulse);

      // Draw a cute spinning golden hexagon / diamond gear
      ctx.beginPath();
      const sides = 6;
      const r = 6;
      for (let i = 0; i <= sides; i++) {
        const phi = (i * Math.PI * 2) / sides + (performance.now() * 0.002);
        const sx = scrapIso.x + Math.cos(phi) * r * 1.3;
        const sy = scrapIso.y + Math.sin(phi) * r * 0.8; // compressed for isometric perspective
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fillStyle = "#fbbf24"; // Bright amber gold
      ctx.fill();
      ctx.strokeStyle = "#eab308";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Glowing core
      ctx.beginPath();
      ctx.arc(scrapIso.x, scrapIso.y, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    };

    const drawIsoTurret = (ctx: CanvasRenderingContext2D, col: number, row: number, angle: number) => {
      const topX = col * TILE_SIZE;
      const topY = row * TILE_SIZE;
      const baseHeight = 12;

      // Base vertices
      const base0 = getIsometricPos(topX + 6, topY + 6, 0);
      const base1 = getIsometricPos(topX + TILE_SIZE - 6, topY + 6, 0);
      const base2 = getIsometricPos(topX + TILE_SIZE - 6, topY + TILE_SIZE - 6, 0);
      const base3 = getIsometricPos(topX + 6, topY + TILE_SIZE - 6, 0);

      const roof0 = getIsometricPos(topX + 6, topY + 6, baseHeight);
      const roof1 = getIsometricPos(topX + TILE_SIZE - 6, topY + 6, baseHeight);
      const roof2 = getIsometricPos(topX + TILE_SIZE - 6, topY + TILE_SIZE - 6, baseHeight);
      const roof3 = getIsometricPos(topX + 6, topY + TILE_SIZE - 6, baseHeight);

      // Colors for the mechanical base (Tech slate gray/blue)
      const topColor = "#475569";
      const leftColor = "#1e293b";
      const rightColor = "#0f172a";

      // Base Left Face
      ctx.beginPath();
      ctx.moveTo(base0.x, base0.y);
      ctx.lineTo(base3.x, base3.y);
      ctx.lineTo(roof3.x, roof3.y);
      ctx.lineTo(roof0.x, roof0.y);
      ctx.closePath();
      ctx.fillStyle = leftColor;
      ctx.fill();

      // Base Right Face
      ctx.beginPath();
      ctx.moveTo(base3.x, base3.y);
      ctx.lineTo(base2.x, base2.y);
      ctx.lineTo(roof2.x, roof2.y);
      ctx.lineTo(roof3.x, roof3.y);
      ctx.closePath();
      ctx.fillStyle = rightColor;
      ctx.fill();

      // Base Top/Roof Face
      ctx.beginPath();
      ctx.moveTo(roof0.x, roof0.y);
      ctx.lineTo(roof1.x, roof1.y);
      ctx.lineTo(roof2.x, roof2.y);
      ctx.lineTo(roof3.x, roof3.y);
      ctx.closePath();
      ctx.fillStyle = topColor;
      ctx.fill();

      // Outline base edges smoothly
      ctx.strokeStyle = "rgba(0, 0, 0, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Turret Dome Sphere sitting at height 12 (centered on tile)
      const centerX = topX + TILE_SIZE / 2;
      const centerY = topY + TILE_SIZE / 2;
      const domeCenterIso = getIsometricPos(centerX, centerY, baseHeight);

      // Draw Turret Barrel (thick metallic line)
      const angleRad = (angle * Math.PI) / 180;
      const barrelLen = 15;
      const bEndX = centerX + Math.cos(angleRad) * barrelLen;
      const bEndY = centerY + Math.sin(angleRad) * barrelLen;
      const barrelEndIso = getIsometricPos(bEndX, bEndY, baseHeight + 5);

      ctx.beginPath();
      ctx.moveTo(domeCenterIso.x, domeCenterIso.y);
      ctx.lineTo(barrelEndIso.x, barrelEndIso.y);
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw Turret Dome (Sphere - shaded with radial gradient)
      const radius = 9.5;
      const gradient = ctx.createRadialGradient(
        domeCenterIso.x - 3,
        domeCenterIso.y - 3,
        1,
        domeCenterIso.x,
        domeCenterIso.y,
        radius
      );
      gradient.addColorStop(0, "#34d399"); // Glowing friendly green emerald sphere dome
      gradient.addColorStop(0.5, "#059669");
      gradient.addColorStop(1, "#064e3b");

      ctx.beginPath();
      ctx.arc(domeCenterIso.x, domeCenterIso.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    };

    // Drawing Isometric 2.5D Tank models out of cylinders and plates
    const drawIsoTank = (
      ctx: CanvasRenderingContext2D,
      tx: number,
      ty: number,
      angleDegrees: number,
      color: string,
      isPlayer: boolean
    ) => {
      // Calculate shadows
      const s0 = getIsometricPos(tx - 13, ty - 13, 0);
      const s1 = getIsometricPos(tx + 13, ty - 13, 0);
      const s2 = getIsometricPos(tx + 13, ty + 13, 0);
      const s3 = getIsometricPos(tx - 13, ty + 13, 0);

      ctx.beginPath();
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.lineTo(s3.x, s3.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.fill();

      // High contrast damage blinking
      const flashOn = isPlayer && hitFlash.current > 0;
      const fillColor = flashOn ? `rgba(254, 205, 211, ${hitFlash.current})` : color;

      // Draw body base
      const hBase = 8;
      const b0 = getIsometricPos(tx - 11, ty - 11, hBase);
      const b1 = getIsometricPos(tx + 11, ty - 11, hBase);
      const b2 = getIsometricPos(tx + 11, ty + 11, hBase);
      const b3 = getIsometricPos(tx - 11, ty + 11, hBase);

      // Render Left Tracks
      ctx.beginPath();
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s3.x, s3.y);
      ctx.lineTo(b3.x, b3.y);
      ctx.lineTo(b0.x, b0.y);
      ctx.closePath();
      ctx.fillStyle = "#1e293b";
      ctx.fill();

      // Render Right Tracks
      ctx.beginPath();
      ctx.moveTo(s3.x, s3.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.lineTo(b3.x, b3.y);
      ctx.closePath();
      ctx.fillStyle = "#334155";
      ctx.fill();

      // Center chassis deck roof
      ctx.beginPath();
      ctx.moveTo(b0.x, b0.y);
      ctx.lineTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.lineTo(b3.x, b3.y);
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();

      // Draw Top Rotating Gun Turret dome
      const hDome = 13;
      const turretIso = getIsometricPos(tx, ty, hDome);
      ctx.beginPath();
      ctx.arc(turretIso.x, turretIso.y, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = isPlayer ? "#047857" : "#b91c1c";
      ctx.fill();

      // Gun Barrel pointing projection lines
      const moveRad = (angleDegrees * Math.PI) / 180;
      const barrelEndX = tx + Math.sin(moveRad) * 16;
      const barrelEndY = ty - Math.cos(moveRad) * 16;
      const barrelTipIso = getIsometricPos(barrelEndX, barrelEndY, hDome - 1.5);

      ctx.beginPath();
      ctx.moveTo(turretIso.x, turretIso.y);
      ctx.lineTo(barrelTipIso.x, barrelTipIso.y);
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Barrel ring tip
      ctx.beginPath();
      ctx.arc(barrelTipIso.x, barrelTipIso.y, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      // Player laser alignment pointer
      if (isPlayer) {
        const ptX = tx + Math.sin(moveRad) * 70;
        const ptY = ty - Math.cos(moveRad) * 70;
        const ptrIso = getIsometricPos(ptX, ptY, hBase + 1);

        ctx.beginPath();
        ctx.moveTo(barrelTipIso.x, barrelTipIso.y);
        ctx.lineTo(ptrIso.x, ptrIso.y);
        ctx.strokeStyle = "rgba(16, 185, 129, 0.3)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    };

    renderGameFrame();
    animationId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [gameState, config, soundEnabled]);

  // Click Virtual Joystick
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    handleJoystickStart(e.clientX, e.clientY, canvas);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    handleJoystickMove(e.clientX, e.clientY, canvas);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || e.touches.length === 0) return;
    handleJoystickStart(e.touches[0].clientX, e.touches[0].clientY, canvas);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || e.touches.length === 0) return;
    handleJoystickMove(e.touches[0].clientX, e.touches[0].clientY, canvas);
  };

  const toggleSound = () => {
    const nextState = !soundEnabled;
    setSoundEnabled(nextState);
    audioEnabledGlobal = nextState;
    if (!nextState) {
      audioSynth.stopEngine();
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0c111d] rounded-2xl overflow-hidden border border-[#272f3f] shadow-2xl">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between px-5 py-3 bg-[#161e2e] border-b border-[#222a3a] gap-2">
        <div className="flex items-center space-x-2.5">
          <Compass className="h-4 w-4 text-emerald-400 animate-spin-slow" />
          <h3 className="font-sans font-bold text-xs text-slate-200 uppercase tracking-wider">
            2.5D Isometric Procedural Generator & Simulator
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Sound Toggle */}
          <button
            onClick={toggleSound}
            className={`p-1.5 rounded-lg border transition ${
              soundEnabled
                ? "bg-slate-700/60 border-slate-500 text-emerald-400"
                : "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-400"
            }`}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Active parameters HUD */}
          <div className="hidden sm:flex items-center space-x-1.5 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800/80 font-mono text-[10px] text-slate-400">
            <span>Grid: <strong className="text-emerald-400">{config.gridSize}x{config.gridSize}</strong></span>
          </div>

          {/* Score metrics */}
          <div className="flex items-center space-x-2 bg-slate-900/80 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs text-slate-300">
            <Swords className="h-3 w-3 text-red-500" />
            <span>Очки: <strong className="text-white">{score}</strong></span>
          </div>

          {/* Scrap balance */}
          <div className="flex items-center space-x-2 bg-amber-950/45 px-2.5 py-1 rounded-md border border-amber-500/30 font-mono text-xs text-amber-300 shadow-md">
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            <span>Металл (Scrap): <strong className="text-amber-400">{scrapDisplay}</strong></span>
          </div>

          <div className="flex items-center space-x-2 bg-slate-900/80 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs text-slate-300">
            <Shield className="h-3 w-3 text-emerald-500" />
            <span>Штаб: <strong className="text-white">{baseHealth > 0 ? "100%" : "Разрушен"}</strong></span>
          </div>

          <div className="flex items-center space-x-2 bg-slate-900/80 px-2.5 py-1 rounded-md border border-slate-800 font-mono text-xs text-slate-300">
            <Sparkles className="h-3 w-3 text-purple-400" />
            <span>Враги: <strong className="text-white">{enemiesRemaining}</strong></span>
          </div>
        </div>
      </div>

      {/* Main viewport canvas */}
      <div 
        ref={containerRef}
        className="relative flex-1 min-h-[300px] bg-[#030712] cursor-crosshair overflow-hidden touch-none"
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleJoystickEnd}
          onMouseLeave={handleJoystickEnd}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleJoystickEnd}
          className="absolute inset-0 w-full h-full block"
        />

        {/* Top-Right radar map overlay */}
        {gameState === "PLAYING" && (
          <div className="absolute top-4 right-4 z-20 w-[128px] h-[155px] bg-slate-950/90 border border-slate-700/60 rounded-xl overflow-hidden shadow-2xl flex flex-col pointer-events-none font-mono">
            <div className="bg-slate-900/90 py-1 text-center border-b border-slate-800 text-[8px] font-bold text-emerald-400 select-none uppercase tracking-widest leading-none">
              РАДАР / MINI-MAP
            </div>
            <div className="flex-1 relative flex items-center justify-center p-2 bg-[#020617]/70">
              <canvas
                id="minimap-canvas"
                width={112}
                height={112}
                className="w-28 h-28 block bg-slate-950/40 rounded border border-slate-800/60"
              />
            </div>
          </div>
        )}

        {/* Start Game overlay */}
        {gameState !== "PLAYING" && (
          <div className="absolute inset-0 bg-[#030712]/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center select-none z-10 animate-fade-in">
            <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono font-bold tracking-widest px-3 py-1 rounded-full uppercase mb-3">
              ПРОМТ №2: Стены, Лабиринты и Столкновения
            </div>
            
            {gameState === "IDLE" && (
              <>
                <h2 className="text-xl font-bold text-gray-100 tracking-tight mb-3">
                  Генератор Испытаний «Танки 2.5D»
                </h2>
                <div className="bg-slate-900/80 p-3.5 border border-slate-800 rounded-xl text-left text-xs text-slate-400 max-w-lg mb-6 space-y-2">
                  <div className="flex items-start space-x-2">
                    <span className="text-emerald-400 font-bold font-mono">1.</span>
                    <span><strong>Procedural Grid Generator:</strong> Каждый запуск создаёт уникальную карту заданных размеров.</span>
                  </div>
                  <div className="flex items-start space-x-2">
                    <span className="text-emerald-400 font-bold font-mono">2.</span>
                    <span><strong>Два типа преград:</strong> Металл (<span className="text-slate-300">SteelWall</span> - неразрушим) и Кирпич (<span className="text-orange-400">BrickWall</span> - ломается).</span>
                  </div>
                  <div className="flex items-start space-x-2">
                    <span className="text-emerald-400 font-bold font-mono">3.</span>
                    <span><strong>Гарантия BFS пути:</strong> Алгоритм проверяет карту в стиле Diablo и всегда оставляет свободный проход.</span>
                  </div>
                </div>
              </>
            )}

            {gameState === "GAMEOVER" && (
              <>
                <div className="flex items-center space-x-2 mb-2">
                  <AlertTriangle className="h-6 w-6 text-red-500" />
                  <h2 className="text-2xl font-black text-red-500 tracking-tight">
                    БАЗА УНИЧТОЖЕНА
                  </h2>
                </div>
                <p className="text-xs text-slate-400 max-w-sm mb-6">
                  {baseHealth <= 0 
                    ? "Враги пробили заграждение и уничтожили Штаб-Квартиру Eagle HQ!" 
                    : "Танк игрока не выдержал сосредоточенного вражеского огня."}
                </p>
              </>
            )}

            {gameState === "VICTORY" && (
              <>
                <div className="flex items-center space-x-2 mb-2">
                  <Compass className="h-6 w-6 text-emerald-400 animate-pulse" />
                  <h2 className="text-2xl font-black text-emerald-400 tracking-tight">
                    ПОБЕДА НА УРОВНЕ!
                  </h2>
                </div>
                <p className="text-xs text-slate-400 max-w-sm mb-6">
                  Все танки агрессоров разгромлены! Блоки разрушались точно с физическими искрами частиц.
                </p>
              </>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={startGame}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center space-x-2 shadow-lg shadow-emerald-950/40 active:scale-95 transition"
              >
                <Play className="h-3.5 w-3.5" />
                <span>ЗАПУСТИТЬ ПРОЦЕДУРНЫЙ УРОВЕНЬ</span>
              </button>
            </div>

            <div className="mt-8 text-left text-[10px] font-mono text-slate-500 max-w-md border-t border-slate-900 pt-3.5 flex justify-between w-full">
              <div>
                <span className="text-emerald-400 font-semibold">WASD / Стрелки</span> — Ход танка
              </div>
              <div>
                <span className="text-emerald-400 font-semibold">Пробел / F</span> — Выстрел снарядом
              </div>
            </div>
          </div>
        )}

        {/* In-game HUD */}
        {gameState === "PLAYING" && (
          <div className="absolute top-5 left-5 pointer-events-none select-none z-10 bg-slate-950/80 border border-slate-800/80 px-3 py-1.5 rounded-xl flex items-center space-x-2 font-mono text-[10px]">
            <div className="flex space-x-1">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-2 text-[8px] w-4.5 rounded-sm border ${
                    i < playerHealth.current
                      ? "bg-emerald-500 border-emerald-400 animate-pulse"
                      : "bg-slate-850 border-slate-750"
                  }`}
                />
              ))}
            </div>
            <span className="text-slate-400 pl-1.5 border-l border-slate-800">БРОНЯ ТАНКА</span>
          </div>
        )}

        {/* Mobile controls active in play state */}
        {gameState === "PLAYING" && (
          <div className="absolute bottom-5 right-5 z-10 lg:hidden flex space-x-3">
            <button
              onTouchStart={() => {
                keysActive.current[" "] = true;
              }}
              onTouchEnd={() => {
                keysActive.current[" "] = false;
              }}
              className="h-14 w-14 rounded-full bg-red-650 active:bg-red-550 border-2 border-white/30 flex items-center justify-center text-white font-bold text-xs shadow-2xl"
            >
              ОГОНЬ
            </button>
          </div>
        )}

        {/* Build Toast Notification */}
        {buildStatusMessage && (
          <div className="absolute top-[72px] left-1/2 transform -translate-x-1/2 bg-slate-900/95 border border-slate-750 font-sans font-bold text-[10px] text-slate-200 uppercase tracking-wider px-3.5 py-2 rounded-xl flex items-center space-x-2 shadow-2xl z-20 animate-pulse">
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
            <span>{buildStatusMessage}</span>
          </div>
        )}

        {/* Tower Defense Construction Panel overlay */}
        {gameState === "PLAYING" && (
          <div className="absolute bottom-5 left-5 z-10 flex flex-col space-y-2 pointer-events-auto select-none">
            <button
              onClick={triggerPlaceTurret}
              className={`px-4 py-2 border rounded-xl flex items-center space-x-2.5 font-bold transition-all shadow-lg active:scale-95 ${
                scrapDisplay >= 15
                  ? "bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white cursor-pointer"
                  : "bg-slate-900 border-slate-850 text-slate-500 cursor-not-allowed"
              }`}
            >
              <Shield className="h-4 w-4 text-emerald-400" />
              <div className="text-left font-sans">
                <div className="text-[10px] uppercase font-bold tracking-wider leading-none">Развернуть Турель</div>
                <div className="text-[9px] text-slate-300 font-mono mt-0.5">Стоимость: 15 Scrap • Клавиша "B"</div>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
