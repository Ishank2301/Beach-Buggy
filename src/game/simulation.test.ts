import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ISLAND_TRACK,
  TOTAL_LAPS,
  TRACK_HARD_LIMIT,
  projectOntoTrack,
  sampleTrack,
} from './trackMath';
import {
  activatePowerUp,
  buildHudSnapshot,
  createRaceSimulation,
  getPlayerRacer,
  stepRaceSimulation,
  stepRacerPhysics,
} from './simulation';
import { InputState } from './types';

const IDLE_INPUT: InputState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  drift: false,
  useItemJustPressed: false,
};

test('closed track spline is continuous across t=0/t=1 and produces orthogonal frames', () => {
  assert.ok(ISLAND_TRACK.totalLength > 300, 'Track should have substantial length');
  const s0 = sampleTrack(0);
  const s1 = sampleTrack(0.9999);
  const gap = Math.hypot(s0.x - s1.x, s0.y - s1.y, s0.z - s1.z);
  assert.ok(gap < 1.0, `Expected smooth loop closure, got gap=${gap}`);

  // Tangent and horizontal right vector must be orthogonal
  const dot = s0.tx * s0.rx + s0.tz * s0.rz;
  assert.ok(Math.abs(dot) < 1e-4, `Expected orthogonal tangent/right, got dot=${dot}`);
});

test('projectOntoTrack accurately recovers trackT and lateral offset', () => {
  const s = sampleTrack(0.35);
  const lat = 4.2;
  const x = s.x + s.rx * lat;
  const z = s.z + s.rz * lat;
  const proj = projectOntoTrack(x, z);
  assert.ok(Math.abs(proj.t - 0.35) < 0.015, `Expected t ~0.35, got ${proj.t}`);
  assert.ok(Math.abs(proj.lateral - lat) < 0.4, `Expected lateral ~${lat}, got ${proj.lateral}`);
});

test('player accelerates smoothly after countdown and survives idle seconds', () => {
  const sim = createRaceSimulation('sandripper');
  sim.phase = 'playing';

  // Survive 3.5s idle during countdown + green light without NaN or escaping track
  for (let i = 0; i < 120; i++) {
    stepRaceSimulation(sim, IDLE_INPUT, 1 / 30);
  }
  const player = getPlayerRacer(sim);
  assert.ok(Number.isFinite(player.x) && Number.isFinite(player.z));
  assert.ok(Math.abs(player.lateralOffset) <= TRACK_HARD_LIMIT + 0.1);

  // Now hold forward for 2s
  const driveInput: InputState = { ...IDLE_INPUT, forward: true };
  for (let i = 0; i < 60; i++) {
    stepRaceSimulation(sim, driveInput, 1 / 30);
  }
  assert.ok(player.speed > 20, `Expected player to accelerate >20 m/s, got ${player.speed}`);
});

test('nitro boost raises speed and shield absorbs hazard impact without spinout', () => {
  const sim = createRaceSimulation('tikicrusher');
  sim.phase = 'playing';
  sim.countdownTimer = -1;
  const player = getPlayerRacer(sim);
  const events: ReturnType<typeof stepRaceSimulation> = [];

  player.heldItem = 'nitro';
  assert.equal(activatePowerUp(sim, player, events), true);
  assert.ok(player.boostTimer > 1.5);
  assert.equal(player.heldItem, null);

  // Give player shield and place a hazard right on top of them
  player.heldItem = 'shield';
  assert.equal(activatePowerUp(sim, player, events), true);
  assert.ok(player.shieldTimer > 5);

  sim.hazards.push({
    id: 999,
    ownerId: 'ai_rez',
    trackDist: player.trackT * ISLAND_TRACK.totalLength,
    lateral: player.lateralOffset,
    x: player.x,
    y: player.y,
    z: player.z,
    life: 10,
    armDelay: 0,
  });

  const stepEvents = stepRaceSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(player.spinoutTimer, 0, 'Shield should prevent spinout');
  assert.equal(player.shieldTimer, 0, 'Shield should be consumed on block');
  assert.ok(stepEvents.some((e) => e.type === 'shield_block'));
});

test('lap counter increments only after clearing checkpoints and triggers finish after 3 laps', () => {
  const sim = createRaceSimulation('coraldart');
  sim.phase = 'playing';
  sim.countdownTimer = -1;
  const player = getPlayerRacer(sim);
  const events: ReturnType<typeof stepRaceSimulation> = [];

  // Reversing over finish line without checkpoints must NOT increment lap
  player.trackT = 0.92;
  player.maxCheckpoint = 0;
  const sStart = sampleTrack(0.03);
  player.x = sStart.x;
  player.z = sStart.z;
  player.sampleIdx = 0;
  stepRacerPhysics(sim, player, IDLE_INPUT, 1 / 60, events, player);
  assert.equal(player.lap, 1);

  // Clearing checkpoints 1..3 and crossing line increments lap cleanly
  player.lap = TOTAL_LAPS;
  player.maxCheckpoint = 3;
  player.trackT = 0.94;
  player.x = sStart.x;
  player.z = sStart.z;
  player.sampleIdx = 0;
  stepRacerPhysics(sim, player, IDLE_INPUT, 1 / 60, events, player);
  assert.equal(player.finished, true);
  assert.ok(events.some((e) => e.type === 'finish'));

  const snap = buildHudSnapshot(sim);
  assert.equal(snap.totalLaps, TOTAL_LAPS);
  assert.equal(snap.standings.length, 4);
});
