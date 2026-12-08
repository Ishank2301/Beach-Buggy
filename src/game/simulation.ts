import {
  ActiveHazard,
  ActiveProjectile,
  AiPolicy,
  BUGGY_SPECS,
  BuggyId,
  GamePhase,
  InputState,
  MysteryItemBox,
  PatrolCrab,
  PowerUpType,
  RaceHudSnapshot,
  RacerState,
  SimEvent,
  TrackCoin,
} from './types';
import {
  ISLAND_TRACK,
  TOTAL_LAPS,
  TRACK_HALF_WIDTH,
  TRACK_HARD_LIMIT,
  forwardTrackDelta,
  getRampLiftAt,
  normalizeAngle,
  projectOntoTrack,
  sampleTrack,
  sampleTrackAtDistance,
  worldToMinimap,
} from './trackMath';

const POWER_UP_POOL: PowerUpType[] = ['nitro', 'shield', 'coconut', 'crabtrap'];

const AI_ROSTER: Array<{
  id: string;
  name: string;
  buggyId: BuggyId;
  policy: AiPolicy;
  bodyColor: number;
  accentColor: number;
  rollCageColor: number;
  helmetColor: number;
  skill: number;
}> = [
  {
    id: 'ai_rez',
    name: 'Rez',
    buggyId: 'coraldart',
    policy: 'apex_chaser',
    bodyColor: 0xdc2626,
    accentColor: 0xfef08a,
    rollCageColor: 0xf8fafc,
    helmetColor: 0x1e293b,
    skill: 0.94,
  },
  {
    id: 'ai_mcskelly',
    name: 'McSkelly',
    buggyId: 'tikicrusher',
    policy: 'bruiser_flanker',
    bodyColor: 0x0f766e,
    accentColor: 0xf97316,
    rollCageColor: 0x1f2937,
    helmetColor: 0xf8fafc,
    skill: 0.9,
  },
  {
    id: 'ai_leilani',
    name: 'Leilani',
    buggyId: 'sandripper',
    policy: 'drift_opportunist',
    bodyColor: 0xeab308,
    accentColor: 0x0284c7,
    rollCageColor: 0xfffbeb,
    helmetColor: 0xec4899,
    skill: 0.87,
  },
];

export interface RaceSimulationState {
  phase: GamePhase;
  selectedBuggy: BuggyId;
  countdownTimer: number; // starts at 3.2 -> counts down to 0
  lastCountdownWhole: number;
  raceTime: number;
  hitstopTimer: number;
  lapBannerTimer: number;
  racers: RacerState[];
  itemBoxes: MysteryItemBox[];
  coins: TrackCoin[];
  crabs: PatrolCrab[];
  projectiles: ActiveProjectile[];
  hazards: ActiveHazard[];
  nextEntityId: number;
  rngState: number;
  bestTime: number | null;
  totalBankCoins: number;
  isNewBest: boolean;
  finishDelayTimer: number;
}

function nextRand(sim: RaceSimulationState): number {
  sim.rngState = (sim.rngState * 1664525 + 1013904223) >>> 0;
  return sim.rngState / 4294967296;
}

export function pickPowerUpForPosition(
  sim: RaceSimulationState,
  position: number,
): PowerUpType {
  const r = nextRand(sim);
  if (position === 1) {
    // Leader gets defensive tools & occasional nitro
    if (r < 0.42) return 'crabtrap';
    if (r < 0.78) return 'shield';
    return 'nitro';
  }
  if (position >= 3) {
    // Trailing racers favor speed & attack
    if (r < 0.48) return 'nitro';
    if (r < 0.82) return 'coconut';
    return 'shield';
  }
  return POWER_UP_POOL[Math.floor(r * POWER_UP_POOL.length)];
}

export function createRaceSimulation(
  selectedBuggy: BuggyId = 'sandripper',
  bestTime: number | null = null,
  totalBankCoins = 0,
  seed = 1337,
): RaceSimulationState {
  const playerSpec = BUGGY_SPECS[selectedBuggy];

  // Staggered 2x2 grid behind start line (t = 0.975 .. 0.992), facing cleanly down the wide beach straight
  const gridSlots = [
    { t: 0.99, lat: -3.2 }, // P1 front-left
    { t: 0.986, lat: 3.2 }, // P2 front-right
    { t: 0.981, lat: -3.2 }, // P3 back-left
    { t: 0.977, lat: 3.2 }, // P4 back-right (Player starts P4 for exciting overtakes — classic Beach Buggy!)
  ];

  const racers: RacerState[] = [];

  AI_ROSTER.forEach((ai, i) => {
    const slot = gridSlots[i];
    const s = sampleTrack(slot.t);
    racers.push({
      id: ai.id,
      name: ai.name,
      isPlayer: false,
      buggyId: ai.buggyId,
      aiPolicy: ai.policy,
      bodyColor: ai.bodyColor,
      accentColor: ai.accentColor,
      rollCageColor: ai.rollCageColor,
      helmetColor: ai.helmetColor,
      x: s.x + s.rx * slot.lat,
      y: s.y,
      z: s.z + s.rz * slot.lat,
      vy: 0,
      yaw: Math.atan2(s.tx, s.tz),
      pitch: 0,
      roll: 0,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      grounded: true,
      drifting: false,
      driftDir: 0,
      driftCharge: 0,
      boostTimer: 0,
      boostPower: 0,
      heldItem: null,
      shieldTimer: 0,
      spinoutTimer: 0,
      hitFlashTimer: 0,
      squashY: 1,
      squashVel: 0,
      sampleIdx: Math.floor(slot.t * ISLAND_TRACK.samples.length),
      trackT: slot.t,
      lateralOffset: slot.lat,
      lap: 1,
      maxCheckpoint: 0,
      totalProgress: slot.t - 1, // slightly negative before crossing start
      finished: false,
      finishTime: 0,
      coins: 0,
      wrongWay: false,
      aiTargetLateral: slot.lat,
      aiDecisionTimer: 0.5 + i * 0.3,
      aiItemCooldown: 2.0,
      aiSpeedSkill: ai.skill,
    });
  });

  // Player in slot 3 (back-right on open wide sandy beach facing Start/Finish Tiki Arch!)
  const pSlot = gridSlots[3];
  const ps = sampleTrack(pSlot.t);
  racers.push({
    id: 'player',
    name: 'You',
    isPlayer: true,
    buggyId: selectedBuggy,
    bodyColor: playerSpec.bodyColor,
    accentColor: playerSpec.accentColor,
    rollCageColor: playerSpec.rollCageColor,
    helmetColor: playerSpec.helmetColor,
    x: ps.x + ps.rx * pSlot.lat,
    y: ps.y,
    z: ps.z + ps.rz * pSlot.lat,
    vy: 0,
    yaw: Math.atan2(ps.tx, ps.tz),
    pitch: 0,
    roll: 0,
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
    grounded: true,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    boostTimer: 0,
    boostPower: 0,
    heldItem: null,
    shieldTimer: 0,
    spinoutTimer: 0,
    hitFlashTimer: 0,
    squashY: 1,
    squashVel: 0,
    sampleIdx: Math.floor(pSlot.t * ISLAND_TRACK.samples.length),
    trackT: pSlot.t,
    lateralOffset: pSlot.lat,
    lap: 1,
    maxCheckpoint: 0,
    totalProgress: pSlot.t - 1,
    finished: false,
    finishTime: 0,
    coins: 0,
    wrongWay: false,
    aiTargetLateral: 0,
    aiDecisionTimer: 0,
    aiItemCooldown: 0,
    aiSpeedSkill: 1,
  });

  return {
    phase: 'title',
    selectedBuggy,
    countdownTimer: 2.35,
    lastCountdownWhole: 4,
    raceTime: 0,
    hitstopTimer: 0,
    lapBannerTimer: 0,
    racers,
    itemBoxes: ISLAND_TRACK.initialItemBoxes.map((b) => ({ ...b })),
    coins: ISLAND_TRACK.initialCoins.map((c) => ({ ...c })),
    crabs: ISLAND_TRACK.initialCrabs.map((c) => ({ ...c })),
    projectiles: [],
    hazards: [],
    nextEntityId: 1,
    rngState: seed,
    bestTime,
    totalBankCoins,
    isNewBest: false,
    finishDelayTimer: 0,
  };
}

export function getPlayerRacer(sim: RaceSimulationState): RacerState {
  const p = sim.racers.find((r) => r.isPlayer);
  return p || sim.racers[0];
}

export function getSortedStandings(sim: RaceSimulationState): RacerState[] {
  return [...sim.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}

export function getRacerPosition(sim: RaceSimulationState, racerId: string): number {
  const sorted = getSortedStandings(sim);
  const idx = sorted.findIndex((r) => r.id === racerId);
  return idx >= 0 ? idx + 1 : 4;
}

export function activatePowerUp(
  sim: RaceSimulationState,
  racer: RacerState,
  events: SimEvent[],
): boolean {
  if (!racer.heldItem || racer.spinoutTimer > 0) return false;
  const item = racer.heldItem;
  racer.heldItem = null;
  const spec = BUGGY_SPECS[racer.buggyId];

  if (item === 'nitro') {
    racer.boostTimer = Math.max(racer.boostTimer, 2.3);
    racer.boostPower = Math.max(racer.boostPower, spec.boostBonus + 5);
    racer.squashY = 0.84;
    events.push({
      type: 'nitro',
      x: racer.x,
      y: racer.y,
      z: racer.z,
      isPlayer: racer.isPlayer,
      powerUp: 'nitro',
    });
    return true;
  }

  if (item === 'shield') {
    racer.shieldTimer = 6.5;
    events.push({
      type: 'shield',
      x: racer.x,
      y: racer.y,
      z: racer.z,
      isPlayer: racer.isPlayer,
      powerUp: 'shield',
    });
    return true;
  }

  if (item === 'coconut') {
    const startDist =
      (racer.trackT * ISLAND_TRACK.totalLength + 4.0) % ISLAND_TRACK.totalLength;
    const s = sampleTrackAtDistance(startDist);
    sim.projectiles.push({
      id: sim.nextEntityId++,
      ownerId: racer.id,
      trackDist: startDist,
      lateral: racer.lateralOffset,
      x: s.x + s.rx * racer.lateralOffset,
      y: s.y + 0.9,
      z: s.z + s.rz * racer.lateralOffset,
      speed: 78,
      life: 4.5,
    });
    events.push({
      type: 'coconut_fire',
      x: racer.x,
      y: racer.y,
      z: racer.z,
      isPlayer: racer.isPlayer,
      powerUp: 'coconut',
    });
    return true;
  }

  if (item === 'crabtrap') {
    const dropDist =
      (racer.trackT * ISLAND_TRACK.totalLength - 4.2 + ISLAND_TRACK.totalLength) %
      ISLAND_TRACK.totalLength;
    const s = sampleTrackAtDistance(dropDist);
    sim.hazards.push({
      id: sim.nextEntityId++,
      ownerId: racer.id,
      trackDist: dropDist,
      lateral: racer.lateralOffset,
      x: s.x + s.rx * racer.lateralOffset,
      y: s.y + 0.15,
      z: s.z + s.rz * racer.lateralOffset,
      life: 18,
      armDelay: 0.45,
    });
    events.push({
      type: 'crabtrap_drop',
      x: racer.x,
      y: racer.y,
      z: racer.z,
      isPlayer: racer.isPlayer,
      powerUp: 'crabtrap',
    });
    return true;
  }

  return false;
}

function applyHitToRacer(
  sim: RaceSimulationState,
  target: RacerState,
  events: SimEvent[],
): void {
  if (target.shieldTimer > 0) {
    target.shieldTimer = 0;
    target.hitFlashTimer = 0.25;
    events.push({
      type: 'shield_block',
      x: target.x,
      y: target.y,
      z: target.z,
      isPlayer: target.isPlayer,
    });
    return;
  }
  if (target.spinoutTimer > 0.2) return;

  target.spinoutTimer = 0.85;
  target.hitFlashTimer = 0.18;
  target.speed *= 0.36;
  target.boostTimer = 0;
  target.driftCharge = 0;
  target.drifting = false;
  target.squashY = 0.72;
  if (target.isPlayer) {
    sim.hitstopTimer = Math.max(sim.hitstopTimer, 0.045);
  }
  events.push({
    type: 'hit_impact',
    x: target.x,
    y: target.y,
    z: target.z,
    isPlayer: target.isPlayer,
  });
}

function computeAiInput(
  sim: RaceSimulationState,
  racer: RacerState,
  player: RacerState,
  dt: number,
): InputState {
  racer.aiDecisionTimer -= dt;
  racer.aiItemCooldown = Math.max(0, racer.aiItemCooldown - dt);

  if (racer.aiDecisionTimer <= 0) {
    racer.aiDecisionTimer = 0.55 + nextRand(sim) * 0.65;

    if (racer.aiPolicy === 'apex_chaser') {
      const look = sampleTrack((racer.trackT + 0.04) % 1);
      racer.aiTargetLateral =
        Math.abs(look.curvature) > 0.015
          ? Math.sign(look.curvature) * -TRACK_HALF_WIDTH * 0.45
          : (nextRand(sim) - 0.5) * 3.5;
    } else if (racer.aiPolicy === 'bruiser_flanker') {
      // Weaves to block player if nearby
      const dT = forwardTrackDelta(player.trackT, racer.trackT);
      if (dT > 0.005 && dT < 0.07) {
        racer.aiTargetLateral = Math.max(
          -TRACK_HALF_WIDTH * 0.6,
          Math.min(TRACK_HALF_WIDTH * 0.6, player.lateralOffset),
        );
      } else {
        racer.aiTargetLateral = (nextRand(sim) - 0.5) * TRACK_HALF_WIDTH * 1.1;
      }
    } else {
      // Drift opportunist seeks mystery bubbles & boost pads
      let bestLat = (nextRand(sim) - 0.5) * TRACK_HALF_WIDTH * 0.85;
      for (const pad of ISLAND_TRACK.boostPads) {
        const dtPad = forwardTrackDelta(racer.trackT, pad.t);
        if (dtPad > 0.005 && dtPad < 0.065) {
          bestLat = pad.lateral;
          break;
        }
      }
      if (!racer.heldItem) {
        for (const box of sim.itemBoxes) {
          if (box.respawnTimer > 0) continue;
          const dtBox = forwardTrackDelta(racer.trackT, box.t);
          if (dtBox > 0.005 && dtBox < 0.055) {
            bestLat = box.lateral;
            break;
          }
        }
      }
      racer.aiTargetLateral = bestLat;
    }
  }

  // Look ahead along track spline
  const lookAheadT = (racer.trackT + 0.036) % 1;
  const targetSample = sampleTrack(lookAheadT);
  const tx = targetSample.x + targetSample.rx * racer.aiTargetLateral;
  const tz = targetSample.z + targetSample.rz * racer.aiTargetLateral;
  const desiredYaw = Math.atan2(tx - racer.x, tz - racer.z);
  const yawErr = normalizeAngle(desiredYaw - racer.yaw);

  let useItem = false;
  if (racer.heldItem && racer.aiItemCooldown <= 0) {
    if (racer.heldItem === 'nitro' || racer.heldItem === 'shield') {
      useItem = true;
    } else if (racer.heldItem === 'coconut') {
      // Fire if someone is ahead within range
      const ahead = sim.racers.some(
        (other) =>
          other.id !== racer.id &&
          forwardTrackDelta(racer.trackT, other.trackT) > 0.01 &&
          forwardTrackDelta(racer.trackT, other.trackT) < 0.14,
      );
      if (ahead) useItem = true;
    } else if (racer.heldItem === 'crabtrap') {
      const behind = sim.racers.some(
        (other) =>
          other.id !== racer.id &&
          forwardTrackDelta(other.trackT, racer.trackT) > 0.008 &&
          forwardTrackDelta(other.trackT, racer.trackT) < 0.09,
      );
      if (behind) useItem = true;
    }
    if (useItem) racer.aiItemCooldown = 3.5;
  }

  return {
    forward: true,
    backward: false,
    left: yawErr > 0.08,
    right: yawErr < -0.08,
    drift: Math.abs(yawErr) > 0.42 && racer.speed > 26,
    useItemJustPressed: useItem,
  };
}

export function stepRacerPhysics(
  sim: RaceSimulationState,
  racer: RacerState,
  input: InputState,
  dt: number,
  events: SimEvent[],
  player: RacerState,
): void {
  const spec = BUGGY_SPECS[racer.buggyId];

  // Timers
  racer.boostTimer = Math.max(0, racer.boostTimer - dt);
  if (racer.boostTimer <= 0) racer.boostPower = 0;
  racer.shieldTimer = Math.max(0, racer.shieldTimer - dt);
  racer.hitFlashTimer = Math.max(0, racer.hitFlashTimer - dt);

  // Spring squash-and-stretch recovery
  const springForce = (1 - racer.squashY) * 140 - racer.squashVel * 14;
  racer.squashVel += springForce * dt;
  racer.squashY = Math.max(0.65, Math.min(1.3, racer.squashY + racer.squashVel * dt));

  // Spinout handling
  if (racer.spinoutTimer > 0) {
    racer.spinoutTimer = Math.max(0, racer.spinoutTimer - dt);
    racer.speed = Math.max(0, racer.speed - 18 * dt);
    const fx = Math.sin(racer.yaw);
    const fz = Math.cos(racer.yaw);
    racer.x += fx * racer.speed * dt;
    racer.z += fz * racer.speed * dt;
  } else {
    // Power-up edge trigger
    if (input.useItemJustPressed) {
      activatePowerUp(sim, racer, events);
    }

    // Determine effective top speed (fair rubber-banding for AI, coin bonus for all)
    let speedMultiplier = 1.0 + Math.min(racer.coins, 15) * 0.008;
    if (!racer.isPlayer) {
      const progressGap = player.totalProgress - racer.totalProgress;
      // Keep pack competitive without feeling cheap
      const rubberBand = Math.max(-0.08, Math.min(0.11, progressGap * 0.28));
      speedMultiplier *= racer.aiSpeedSkill + rubberBand;
    }

    const onOffroad = Math.abs(racer.lateralOffset) > TRACK_HALF_WIDTH;
    const offroadFactor = onOffroad && racer.boostTimer <= 0 ? 0.72 : 1.0;

    const maxForward =
      (spec.topSpeed * speedMultiplier + (racer.boostTimer > 0 ? racer.boostPower : 0)) *
      offroadFactor;

    // Acceleration / Braking
    if (input.forward || racer.boostTimer > 0) {
      const accelBoost = racer.boostTimer > 0 ? 2.1 : 1.0;
      if (racer.speed < maxForward) {
        racer.speed = Math.min(maxForward, racer.speed + spec.accel * accelBoost * dt);
      } else {
        // Smooth decay back toward maxForward when boost ends
        racer.speed = Math.max(maxForward, racer.speed - 24 * dt);
      }
    } else if (input.backward) {
      if (racer.speed > 0) {
        racer.speed = Math.max(0, racer.speed - 44 * dt);
      } else {
        racer.speed = Math.max(-14, racer.speed - 18 * dt);
      }
    } else {
      // Natural coasting drag
      const drag = onOffroad ? 16 : 9.5;
      if (Math.abs(racer.speed) <= drag * dt) {
        racer.speed = 0;
      } else {
        racer.speed -= Math.sign(racer.speed) * drag * dt;
      }
    }

    // Steering & Drift Mini-Turbo
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const targetSteer = steerInput * 0.55;
    racer.steerAngle += (targetSteer - racer.steerAngle) * Math.min(1, 14 * dt);

    const canDrift =
      input.drift && racer.grounded && racer.speed > 18 && Math.abs(steerInput) > 0;

    if (canDrift) {
      if (!racer.drifting) {
        racer.drifting = true;
        racer.driftDir = steerInput;
        racer.squashY = 0.88;
      }
      racer.driftCharge = Math.min(1, racer.driftCharge + dt * 0.72);
    } else if (racer.drifting) {
      // Release drift -> grant mini-turbo if charged!
      if (racer.driftCharge >= 0.45) {
        const power = racer.driftCharge >= 0.85 ? 14 : 9.5;
        const dur = racer.driftCharge >= 0.85 ? 1.15 : 0.75;
        racer.boostTimer = Math.max(racer.boostTimer, dur);
        racer.boostPower = Math.max(racer.boostPower, power);
        racer.squashY = 0.86;
        events.push({
          type: 'drift_boost',
          x: racer.x,
          y: racer.y,
          z: racer.z,
          isPlayer: racer.isPlayer,
        });
      }
      racer.drifting = false;
      racer.driftDir = 0;
      racer.driftCharge = 0;
    }

    // Yaw rate scales cleanly with speed so buggy doesn't spin in place
    const speedRatio = Math.min(1, Math.abs(racer.speed) / 14);
    const reverseSign = racer.speed >= -0.1 ? 1 : -1;
    let turnRate = spec.handling * steerInput * speedRatio * reverseSign;
    if (racer.drifting) {
      // Drift widens turning envelope smoothly
      turnRate = spec.handling * (racer.driftDir * 0.65 + steerInput * 0.72) * speedRatio;
    }

    racer.yaw = normalizeAngle(racer.yaw + turnRate * dt);

    // Subtle body roll into corners
    const targetRoll = -steerInput * speedRatio * (racer.drifting ? 0.22 : 0.13);
    racer.roll += (targetRoll - racer.roll) * Math.min(1, 10 * dt);

    // Velocity integration (slight lateral drift slip angle when drifting)
    const moveYaw = racer.drifting
      ? racer.yaw - racer.driftDir * 0.18
      : racer.yaw;
    racer.x += Math.sin(moveYaw) * racer.speed * dt;
    racer.z += Math.cos(moveYaw) * racer.speed * dt;
  }

  // Wheel rotation synced to distance traveled
  racer.wheelSpin += (racer.speed * dt) / 0.55;

  // Project onto track spline for elevation, boundaries, and lap tracking
  const prevT = racer.trackT;
  const proj = projectOntoTrack(racer.x, racer.z, racer.sampleIdx);
  racer.sampleIdx = proj.sampleIdx;
  racer.trackT = proj.t;
  racer.lateralOffset = proj.lateral;

  // Enforce natural outer beach / cliff boundary so buggies never escape into ocean void
  if (Math.abs(racer.lateralOffset) > TRACK_HARD_LIMIT) {
    const sign = Math.sign(racer.lateralOffset);
    racer.lateralOffset = sign * TRACK_HARD_LIMIT;
    racer.x = proj.sample.x + proj.sample.rx * racer.lateralOffset;
    racer.z = proj.sample.z + proj.sample.rz * racer.lateralOffset;
    // Gently align heading back along track tangent & scrub a touch of speed
    const trackYaw = Math.atan2(proj.sample.tx, proj.sample.tz);
    const diff = normalizeAngle(trackYaw - racer.yaw);
    racer.yaw = normalizeAngle(racer.yaw + diff * 0.35);
    racer.speed *= 0.88;
  }

  // Elevation + Jump Ramps + Gravity
  const ramp = getRampLiftAt(racer.x, racer.z);
  const floorY = proj.sample.y + ramp.liftY;

  if (racer.grounded) {
    racer.y = floorY;
    if (ramp.onRamp && ramp.launchVy > 0 && racer.speed > 20) {
      racer.grounded = false;
      racer.vy = ramp.launchVy * Math.min(1.25, racer.speed / 34);
      racer.squashY = 1.18;
      events.push({
        type: 'jump',
        x: racer.x,
        y: racer.y,
        z: racer.z,
        isPlayer: racer.isPlayer,
      });
    }
  } else {
    racer.vy -= 28 * dt; // snappy arcade gravity
    racer.y += racer.vy * dt;
    if (racer.y <= floorY) {
      racer.y = floorY;
      racer.vy = 0;
      racer.grounded = true;
      racer.squashY = 0.78;
      // Small landing speed reward
      racer.boostTimer = Math.max(racer.boostTimer, 0.35);
      racer.boostPower = Math.max(racer.boostPower, 6);
      events.push({
        type: 'land',
        x: racer.x,
        y: racer.y,
        z: racer.z,
        isPlayer: racer.isPlayer,
      });
    }
  }

  // Pitch from track slope or air velocity
  const targetPitch = racer.grounded
    ? -Math.asin(Math.max(-0.5, Math.min(0.5, proj.sample.ty))) - (ramp.onRamp ? 0.24 : 0)
    : Math.max(-0.35, Math.min(0.35, -racer.vy * 0.025));
  racer.pitch += (targetPitch - racer.pitch) * Math.min(1, 10 * dt);

  // Wrong-way detection
  const headingDot =
    Math.sin(racer.yaw) * proj.sample.tx + Math.cos(racer.yaw) * proj.sample.tz;
  racer.wrongWay = racer.speed > 5 && headingDot < -0.35;

  // Checkpoint gating (prevents reversing across start line to cheat laps)
  if (racer.trackT > 0.22 && racer.trackT < 0.42 && racer.maxCheckpoint === 0) {
    racer.maxCheckpoint = 1;
  } else if (racer.trackT > 0.45 && racer.trackT < 0.68 && racer.maxCheckpoint === 1) {
    racer.maxCheckpoint = 2;
  } else if (racer.trackT > 0.7 && racer.trackT < 0.92 && racer.maxCheckpoint === 2) {
    racer.maxCheckpoint = 3;
  }

  // Detect forward crossing of start/finish line (prevT near 1 -> trackT near 0)
  if (prevT > 0.85 && racer.trackT < 0.15) {
    if (racer.maxCheckpoint >= 3 && !racer.finished) {
      racer.maxCheckpoint = 0;
      if (racer.lap >= TOTAL_LAPS) {
        racer.finished = true;
        racer.finishTime = sim.raceTime;
        events.push({
          type: 'finish',
          x: racer.x,
          y: racer.y,
          z: racer.z,
          isPlayer: racer.isPlayer,
          value: getRacerPosition(sim, racer.id),
        });
      } else {
        racer.lap += 1;
        if (racer.isPlayer) {
          sim.lapBannerTimer = 2.0;
        }
        events.push({
          type: 'lap',
          x: racer.x,
          y: racer.y,
          z: racer.z,
          isPlayer: racer.isPlayer,
          value: racer.lap,
        });
      }
    }
  }

  // Update monotonic totalProgress for accurate 1st-4th ranking
  const adjustedT =
    racer.lap === 1 && racer.maxCheckpoint === 0 && racer.trackT > 0.85
      ? racer.trackT - 1
      : racer.trackT;
  racer.totalProgress = racer.finished
    ? TOTAL_LAPS + 1 + (1000 - racer.finishTime) * 0.001
    : (racer.lap - 1) + adjustedT;
}

export function stepRaceSimulation(
  sim: RaceSimulationState,
  playerInput: InputState,
  rawDt: number,
): SimEvent[] {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: SimEvent[] = [];

  if (sim.phase !== 'playing') {
    return events;
  }

  // Hitstop freezes physics briefly on heavy impact while visuals stay crisp
  if (sim.hitstopTimer > 0) {
    sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
    return events;
  }

  sim.lapBannerTimer = Math.max(0, sim.lapBannerTimer - dt);

  // Update patrolling crabs even during countdown for live world feel
  for (const crab of sim.crabs) {
    crab.phase += crab.speed * dt;
    crab.lateral = Math.sin(crab.phase) * (TRACK_HALF_WIDTH * 0.68);
    const s = sampleTrack(crab.t);
    crab.x = s.x + s.rx * crab.lateral;
    crab.y = s.y;
    crab.z = s.z + s.rz * crab.lateral;
    crab.yaw = Math.atan2(s.rx * Math.cos(crab.phase), s.rz * Math.cos(crab.phase));
  }

  // Countdown phase before green light
  if (sim.countdownTimer > 0) {
    sim.countdownTimer -= dt;
    const whole = Math.ceil(sim.countdownTimer);
    if (whole < sim.lastCountdownWhole && whole >= 0) {
      sim.lastCountdownWhole = whole;
      events.push({
        type: 'countdown',
        x: 0,
        y: 0,
        z: 0,
        isPlayer: true,
        value: whole,
      });
    }
    if (sim.countdownTimer > 0) {
      return events;
    }
  } else if (sim.countdownTimer > -1.0) {
    sim.countdownTimer -= dt;
  }

  sim.raceTime += dt;

  // Respawn timers for coins & mystery boxes
  for (const box of sim.itemBoxes) {
    if (box.respawnTimer > 0) box.respawnTimer = Math.max(0, box.respawnTimer - dt);
  }
  for (const coin of sim.coins) {
    if (coin.respawnTimer > 0) coin.respawnTimer = Math.max(0, coin.respawnTimer - dt);
  }

  const player = getPlayerRacer(sim);

  // Step all racers
  for (const racer of sim.racers) {
    const input =
      racer.isPlayer && !racer.finished
        ? playerInput
        : computeAiInput(sim, racer, player, dt);
    stepRacerPhysics(sim, racer, input, dt, events, player);
  }

  // Racer-to-racer bump collisions (elastic impulse + shield ram!)
  for (let i = 0; i < sim.racers.length; i++) {
    for (let j = i + 1; j < sim.racers.length; j++) {
      const a = sim.racers[i];
      const b = sim.racers[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minDist = 2.65;
      if (dist > 0.001 && dist < minDist && Math.abs(a.y - b.y) < 1.8) {
        const overlap = (minDist - dist) * 0.55;
        const nx = dx / dist;
        const nz = dz / dist;
        const specA = BUGGY_SPECS[a.buggyId];
        const specB = BUGGY_SPECS[b.buggyId];
        const ratioA = specB.mass / (specA.mass + specB.mass);
        const ratioB = specA.mass / (specA.mass + specB.mass);
        a.x -= nx * overlap * ratioA;
        a.z -= nz * overlap * ratioA;
        b.x += nx * overlap * ratioB;
        b.z += nz * overlap * ratioB;

        // Shield ram spins out unshielded rival
        if (a.shieldTimer > 0 && b.shieldTimer <= 0) {
          applyHitToRacer(sim, b, events);
        } else if (b.shieldTimer > 0 && a.shieldTimer <= 0) {
          applyHitToRacer(sim, a, events);
        }
      }
    }
  }

  // Interactions with Boost Pads, Coins, Mystery Bubbles, Crabs
  for (const racer of sim.racers) {
    // Boost pads
    for (const pad of ISLAND_TRACK.boostPads) {
      const dx = racer.x - pad.x;
      const dz = racer.z - pad.z;
      if (dx * dx + dz * dz < 3.4 * 3.4 && racer.grounded) {
        if (racer.boostTimer < 0.75) {
          racer.boostTimer = Math.max(racer.boostTimer, 1.15);
          racer.boostPower = Math.max(racer.boostPower, 15);
          events.push({
            type: 'boost_pad',
            x: pad.x,
            y: pad.y,
            z: pad.z,
            isPlayer: racer.isPlayer,
          });
        }
      }
    }

    // Coins
    for (const coin of sim.coins) {
      if (coin.respawnTimer > 0) continue;
      const dx = racer.x - coin.x;
      const dz = racer.z - coin.z;
      if (dx * dx + dz * dz < 2.2 * 2.2 && Math.abs(racer.y - coin.y) < 2.4) {
        coin.respawnTimer = 8.0;
        racer.coins += 1;
        racer.speed = Math.min(racer.speed + 1.6, BUGGY_SPECS[racer.buggyId].topSpeed + 20);
        events.push({
          type: 'coin',
          x: coin.x,
          y: coin.y,
          z: coin.z,
          isPlayer: racer.isPlayer,
        });
      }
    }

    // Mystery Bubbles
    for (const box of sim.itemBoxes) {
      if (box.respawnTimer > 0) continue;
      const dx = racer.x - box.x;
      const dz = racer.z - box.z;
      if (dx * dx + dz * dz < 2.5 * 2.5 && Math.abs(racer.y - box.y) < 2.6) {
        box.respawnTimer = 6.0;
        if (!racer.heldItem) {
          const pos = getRacerPosition(sim, racer.id);
          racer.heldItem = pickPowerUpForPosition(sim, pos);
          events.push({
            type: 'item_pickup',
            x: box.x,
            y: box.y,
            z: box.z,
            isPlayer: racer.isPlayer,
            powerUp: racer.heldItem,
          });
        }
      }
    }

    // Giant Beach Crabs
    for (const crab of sim.crabs) {
      const dx = racer.x - crab.x;
      const dz = racer.z - crab.z;
      if (dx * dx + dz * dz < 2.2 * 2.2 && racer.grounded) {
        applyHitToRacer(sim, racer, events);
      }
    }
  }

  // Step Coconut Projectiles (homing slightly toward nearest ahead racer)
  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const p = sim.projectiles[i];
    p.life -= dt;
    p.trackDist = (p.trackDist + p.speed * dt) % ISLAND_TRACK.totalLength;
    const pT = p.trackDist / ISLAND_TRACK.totalLength;

    // Gentle lateral homing toward closest target ahead
    let targetLat = p.lateral;
    let bestAhead = 0.14;
    for (const r of sim.racers) {
      if (r.id === p.ownerId) continue;
      const d = forwardTrackDelta(pT, r.trackT);
      if (d > -0.005 && d < bestAhead) {
        bestAhead = d;
        targetLat = r.lateralOffset;
      }
    }
    p.lateral += (targetLat - p.lateral) * Math.min(1, 5.5 * dt);

    const s = sampleTrackAtDistance(p.trackDist);
    p.x = s.x + s.rx * p.lateral;
    p.y = s.y + 0.9;
    p.z = s.z + s.rz * p.lateral;

    let hit = false;
    for (const r of sim.racers) {
      if (r.id === p.ownerId) continue;
      const dx = r.x - p.x;
      const dz = r.z - p.z;
      if (dx * dx + dz * dz < 2.7 * 2.7 && Math.abs(r.y - p.y) < 2.4) {
        applyHitToRacer(sim, r, events);
        hit = true;
        break;
      }
    }

    if (hit || p.life <= 0) {
      sim.projectiles.splice(i, 1);
    }
  }

  // Step Dropped Crab Traps
  for (let i = sim.hazards.length - 1; i >= 0; i--) {
    const h = sim.hazards[i];
    h.life -= dt;
    h.armDelay = Math.max(0, h.armDelay - dt);

    let triggered = false;
    if (h.armDelay <= 0) {
      for (const r of sim.racers) {
        if (r.id === h.ownerId && h.life > 16.5) continue;
        const dx = r.x - h.x;
        const dz = r.z - h.z;
        if (dx * dx + dz * dz < 2.4 * 2.4 && r.grounded) {
          applyHitToRacer(sim, r, events);
          triggered = true;
          break;
        }
      }
    }

    if (triggered || h.life <= 0) {
      sim.hazards.splice(i, 1);
    }
  }

  // Transition to gameover slightly after player finishes so celebration beat lands!
  if (player.finished) {
    sim.finishDelayTimer += dt;
    if (sim.finishDelayTimer >= 0.85) {
      sim.phase = 'gameover';
      if (sim.bestTime === null || player.finishTime < sim.bestTime) {
        sim.bestTime = player.finishTime;
        sim.isNewBest = true;
      }
      sim.totalBankCoins += player.coins;
    }
  }

  return events;
}

export function buildHudSnapshot(sim: RaceSimulationState): RaceHudSnapshot {
  const player = getPlayerRacer(sim);
  const sorted = getSortedStandings(sim);
  const playerPos = sorted.findIndex((r) => r.isPlayer) + 1;

  return {
    phase: sim.phase,
    countdown:
      sim.countdownTimer > 0
        ? Math.min(3, Math.ceil(sim.countdownTimer / 0.78))
        : sim.countdownTimer > -0.8
          ? 0
          : -1,
    raceTime: sim.raceTime,
    lap: Math.min(player.lap, TOTAL_LAPS),
    totalLaps: TOTAL_LAPS,
    position: Math.max(1, playerPos),
    totalRacers: sim.racers.length,
    speedKmh: Math.round(Math.abs(player.speed) * 3.2),
    driftCharge: player.driftCharge,
    isBoosting: player.boostTimer > 0,
    shieldActive: player.shieldTimer > 0,
    heldItem: player.heldItem,
    coins: player.coins,
    wrongWay: player.wrongWay,
    lapBannerTimer: sim.lapBannerTimer,
    minimapDots: sim.racers.map((r) => {
      const m = worldToMinimap(r.x, r.z);
      return {
        id: r.id,
        x: m.x,
        y: m.y,
        isPlayer: r.isPlayer,
        color: r.isPlayer
          ? '#ffd166'
          : `#${r.bodyColor.toString(16).padStart(6, '0')}`,
      };
    }),
    standings: sorted.map((r, i) => ({
      id: r.id,
      name: r.name,
      isPlayer: r.isPlayer,
      position: i + 1,
      finished: r.finished,
      finishTime: r.finishTime,
      buggyId: r.buggyId,
      hexColor: `#${r.bodyColor.toString(16).padStart(6, '0')}`,
    })),
    bestTime: sim.bestTime,
    totalBankCoins: sim.totalBankCoins,
    isNewBest: sim.isNewBest,
  };
}
