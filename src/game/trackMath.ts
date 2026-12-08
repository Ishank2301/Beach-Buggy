import {
  BoostPad,
  JumpRamp,
  MysteryItemBox,
  PatrolCrab,
  SurfaceType,
  TrackCoin,
  TrackSample,
} from './types';

export const TRACK_HALF_WIDTH = 9.0; // 18m wide arcade track!
export const TRACK_SHOULDER_WIDTH = 4.2; // soft outer sand strip before cliff/barrier
export const TRACK_HARD_LIMIT = TRACK_HALF_WIDTH + TRACK_SHOULDER_WIDTH;
export const TOTAL_LAPS = 3;

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// Sunlit tropical volcanic island closed circuit (~520m circumference).
// Starts along the sunny southern sandy beach heading +Z -> curves around East Lagoon
// -> climbs North Volcanic Bluff -> crosses Elevated Wooden Cove Bridge -> sweeps through
// West Palm Oasis Hairpin -> descends back onto the Beach Straight!
const CONTROL_POINTS: Vec3[] = [
  { x: 0, y: 0.75, z: 0 },        // 0: Start/Finish Beach Straight
  { x: 0, y: 0.75, z: 54 },       // 1: Beach straight end
  { x: 26, y: 0.9, z: 98 },       // 2: Turquoise Bay gentle right-sweep
  { x: 76, y: 1.4, z: 112 },      // 3: Lagoon Tidepool Jump Straight
  { x: 116, y: 3.0, z: 86 },      // 4: East Palm Curve (climbing)
  { x: 124, y: 5.8, z: 34 },      // 5: Volcanic Cliff Ascent
  { x: 100, y: 6.8, z: -20 },     // 6: Tiki Lookout Ridge
  { x: 52, y: 6.4, z: -48 },      // 7: Wooden Cove Bridge Approach
  { x: 2, y: 6.2, z: -64 },       // 8: Wooden Cove Bridge Mid
  { x: -50, y: 5.5, z: -76 },     // 9: West Bluff Sweep
  { x: -92, y: 3.4, z: -50 },     // 10: Palm Oasis Hairpin Entry
  { x: -86, y: 1.8, z: -6 },      // 11: Oasis Sweeper Exit
  { x: -46, y: 1.1, z: -38 },     // 12: S-Chicane Dune
  { x: -12, y: 0.8, z: -44 },     // 13: Final Beach Corner -> into Start Straight
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function evalRawCurve(u: number): Vec3 {
  const n = CONTROL_POINTS.length;
  const wrapped = ((u % 1) + 1) % 1;
  const scaled = wrapped * n;
  const idx = Math.floor(scaled) % n;
  const localT = scaled - Math.floor(scaled);

  const p0 = CONTROL_POINTS[(idx - 1 + n) % n];
  const p1 = CONTROL_POINTS[idx];
  const p2 = CONTROL_POINTS[(idx + 1) % n];
  const p3 = CONTROL_POINTS[(idx + 2) % n];

  return {
    x: catmullRom(p0.x, p1.x, p2.x, p3.x, localT),
    y: catmullRom(p0.y, p1.y, p2.y, p3.y, localT),
    z: catmullRom(p0.z, p1.z, p2.z, p3.z, localT),
  };
}

function surfaceAtT(t: number): SurfaceType {
  // Bridge spans roughly t = 0.50 to 0.61
  if (t >= 0.5 && t <= 0.615) return 'bridge';
  // Volcanic rocky bluff spans t = 0.34 to 0.50 and 0.615 to 0.72
  if (t >= 0.34 && t <= 0.72) return 'bluff';
  return 'sand';
}

export interface IslandTrackData {
  samples: TrackSample[];
  totalLength: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  boostPads: BoostPad[];
  jumpRamps: JumpRamp[];
  initialItemBoxes: MysteryItemBox[];
  initialCoins: TrackCoin[];
  initialCrabs: PatrolCrab[];
  minimapPoints: Array<{ x: number; y: number }>;
}

const SAMPLE_COUNT = 260;

function buildTrackData(): IslandTrackData {
  // First oversample to compute arc-length parameterization
  const rawSteps = 1200;
  const rawPts: Vec3[] = [];
  const cumLen: number[] = [0];

  for (let i = 0; i <= rawSteps; i++) {
    const pt = evalRawCurve(i / rawSteps);
    rawPts.push(pt);
    if (i > 0) {
      const prev = rawPts[i - 1];
      const dx = pt.x - prev.x;
      const dy = pt.y - prev.y;
      const dz = pt.z - prev.z;
      cumLen.push(cumLen[i - 1] + Math.hypot(dx, dy, dz));
    }
  }

  const totalLength = cumLen[rawSteps];
  const positions: Vec3[] = [];

  let rawIdx = 0;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const targetDist = (i / SAMPLE_COUNT) * totalLength;
    while (rawIdx < rawSteps - 1 && cumLen[rawIdx + 1] < targetDist) {
      rawIdx++;
    }
    const segLen = Math.max(1e-6, cumLen[rawIdx + 1] - cumLen[rawIdx]);
    const alpha = (targetDist - cumLen[rawIdx]) / segLen;
    const a = rawPts[rawIdx];
    const b = rawPts[rawIdx + 1];
    positions.push({
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
      z: a.z + (b.z - a.z) * alpha,
    });
  }

  const samples: TrackSample[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = positions[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const curr = positions[i];
    const next = positions[(i + 1) % SAMPLE_COUNT];

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const len = Math.max(1e-6, Math.hypot(dx, dy, dz));
    const tx = dx / len;
    const ty = dy / len;
    const tz = dz / len;

    // Horizontal right vector: cross(forward_xz, up) -> (-tz, 0, tx) normalized
    // Wait: in Three.js right-handed (+X right, +Y up, +Z toward viewer):
    // If forward = (0, 0, 1), right = forward x up = (0,0,1) x (0,1,0) = (-1, 0, 0)
    // Wait: let's check cross(T, UP): (ty*0 - tz*1, tz*0 - tx*0, tx*1 - ty*0) = (-tz, 0, tx).
    // Let's verify: when facing +Z (tx=0, tz=1), right is -X (-1, 0, 0)! Because looking toward +Z from above (+Y), right hand points to -X.
    const hLen = Math.max(1e-6, Math.hypot(tx, tz));
    const rx = -tz / hLen;
    const rz = tx / hLen;

    // Curvature sign via 2D cross product of incoming & outgoing tangents
    const inX = curr.x - prev.x;
    const inZ = curr.z - prev.z;
    const outX = next.x - curr.x;
    const outZ = next.z - curr.z;
    const inLen = Math.max(1e-6, Math.hypot(inX, inZ));
    const outLen = Math.max(1e-6, Math.hypot(outX, outZ));
    const cross = (inX / inLen) * (outZ / outLen) - (inZ / inLen) * (outX / outLen);

    const t = i / SAMPLE_COUNT;
    samples.push({
      t,
      dist: t * totalLength,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      rx,
      rz,
      curvature: cross,
      surface: surfaceAtT(t),
    });

    if (curr.x < minX) minX = curr.x;
    if (curr.x > maxX) maxX = curr.x;
    if (curr.z < minZ) minZ = curr.z;
    if (curr.z > maxZ) maxZ = curr.z;
  }

  const sampleAt = (t: number): TrackSample => {
    const wrapped = ((t % 1) + 1) % 1;
    const f = wrapped * SAMPLE_COUNT;
    const i0 = Math.floor(f) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    const a = f - Math.floor(f);
    const s0 = samples[i0];
    const s1 = samples[i1];
    const tx = s0.tx + (s1.tx - s0.tx) * a;
    const ty = s0.ty + (s1.ty - s0.ty) * a;
    const tz = s0.tz + (s1.tz - s0.tz) * a;
    const tLen = Math.max(1e-6, Math.hypot(tx, ty, tz));
    const ntx = tx / tLen;
    const nty = ty / tLen;
    const ntz = tz / tLen;
    const hLen = Math.max(1e-6, Math.hypot(ntx, ntz));
    return {
      t: wrapped,
      dist: wrapped * totalLength,
      x: s0.x + (s1.x - s0.x) * a,
      y: s0.y + (s1.y - s0.y) * a,
      z: s0.z + (s1.z - s0.z) * a,
      tx: ntx,
      ty: nty,
      tz: ntz,
      rx: -ntz / hLen,
      rz: ntx / hLen,
      curvature: s0.curvature + (s1.curvature - s0.curvature) * a,
      surface: s0.surface,
    };
  };

  // Boost pads placed at strategic straights & corner exits
  const boostPadSpecs: Array<{ t: number; lateral: number }> = [
    { t: 0.08, lateral: 0.0 },
    { t: 0.28, lateral: -0.22 },
    { t: 0.44, lateral: 0.2 },
    { t: 0.56, lateral: 0.0 }, // Middle of wooden bridge!
    { t: 0.77, lateral: -0.25 },
    { t: 0.92, lateral: 0.0 },
  ];
  const boostPads: BoostPad[] = boostPadSpecs.map((spec, id) => {
    const s = sampleAt(spec.t);
    const latMeters = spec.lateral * TRACK_HALF_WIDTH;
    return {
      id,
      t: spec.t,
      lateral: latMeters,
      x: s.x + s.rx * latMeters,
      y: s.y,
      z: s.z + s.rz * latMeters,
      yaw: Math.atan2(s.tx, s.tz),
    };
  });

  // Wooden Jump Ramps
  const rampSpecs: Array<{ t: number; lateral: number }> = [
    { t: 0.21, lateral: 0.0 }, // Lagoon bay jump
    { t: 0.67, lateral: 0.15 }, // Post-bridge cliff leap
  ];
  const jumpRamps: JumpRamp[] = rampSpecs.map((spec, id) => {
    const s = sampleAt(spec.t);
    const latMeters = spec.lateral * TRACK_HALF_WIDTH;
    return {
      id,
      t: spec.t,
      lateral: latMeters,
      x: s.x + s.rx * latMeters,
      y: s.y,
      z: s.z + s.rz * latMeters,
      yaw: Math.atan2(s.tx, s.tz),
      length: 7.5,
      width: 6.2,
      height: 1.9,
    };
  });

  // Mystery Power-Up Bubble rows (4 rows of 3 bubbles across the track!)
  const itemRowTs = [0.13, 0.36, 0.62, 0.85];
  const initialItemBoxes: MysteryItemBox[] = [];
  let boxId = 0;
  for (const t of itemRowTs) {
    const s = sampleAt(t);
    for (const frac of [-0.52, 0, 0.52]) {
      const latMeters = frac * TRACK_HALF_WIDTH;
      initialItemBoxes.push({
        id: boxId++,
        t,
        lateral: latMeters,
        x: s.x + s.rx * latMeters,
        y: s.y + 1.15,
        z: s.z + s.rz * latMeters,
        respawnTimer: 0,
      });
    }
  }

  // Golden Tiki Coin arcs along juicy racing lines
  const coinArcSpecs: Array<{ startT: number; count: number; lateral: number }> = [
    { startT: 0.04, count: 4, lateral: 0.0 },
    { startT: 0.16, count: 5, lateral: 0.35 },
    { startT: 0.31, count: 4, lateral: -0.35 },
    { startT: 0.52, count: 4, lateral: 0.0 },
    { startT: 0.72, count: 5, lateral: -0.3 },
    { startT: 0.89, count: 4, lateral: 0.2 },
  ];
  const initialCoins: TrackCoin[] = [];
  let coinId = 0;
  for (const arc of coinArcSpecs) {
    for (let j = 0; j < arc.count; j++) {
      const t = (arc.startT + j * 0.011) % 1;
      const s = sampleAt(t);
      const latMeters = arc.lateral * TRACK_HALF_WIDTH;
      initialCoins.push({
        id: coinId++,
        t,
        lateral: latMeters,
        x: s.x + s.rx * latMeters,
        y: s.y + 0.9,
        z: s.z + s.rz * latMeters,
        respawnTimer: 0,
      });
    }
  }

  // Scuttling Giant Beach Crabs on coastal sandy stretches
  const crabSpecs = [
    { t: 0.25, phase: 0, speed: 1.5 },
    { t: 0.41, phase: 1.8, speed: 1.7 },
    { t: 0.81, phase: 3.1, speed: 1.6 },
  ];
  const initialCrabs: PatrolCrab[] = crabSpecs.map((c, id) => {
    const s = sampleAt(c.t);
    const lat = Math.sin(c.phase) * (TRACK_HALF_WIDTH * 0.65);
    return {
      id,
      t: c.t,
      phase: c.phase,
      speed: c.speed,
      lateral: lat,
      x: s.x + s.rx * lat,
      y: s.y,
      z: s.z + s.rz * lat,
      yaw: Math.atan2(s.rx, s.rz),
    };
  });

  // Minimap normalized coordinates (0..100 with 10px margin)
  const padX = (maxX - minX) * 0.12 + 12;
  const padZ = (maxZ - minZ) * 0.12 + 12;
  const span = Math.max(maxX - minX + padX * 2, maxZ - minZ + padZ * 2);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const minimapPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 4) {
    const s = samples[i];
    minimapPoints.push({
      x: 50 + ((s.x - cx) / span) * 84,
      y: 50 - ((s.z - cz) / span) * 84,
    });
  }

  return {
    samples,
    totalLength,
    bounds: { minX, maxX, minZ, maxZ },
    boostPads,
    jumpRamps,
    initialItemBoxes,
    initialCoins,
    initialCrabs,
    minimapPoints,
  };
}

export const ISLAND_TRACK: IslandTrackData = buildTrackData();

export function sampleTrack(t: number): TrackSample {
  const samples = ISLAND_TRACK.samples;
  const n = samples.length;
  const wrapped = ((t % 1) + 1) % 1;
  const f = wrapped * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const a = f - Math.floor(f);
  const s0 = samples[i0];
  const s1 = samples[i1];

  const tx = s0.tx + (s1.tx - s0.tx) * a;
  const ty = s0.ty + (s1.ty - s0.ty) * a;
  const tz = s0.tz + (s1.tz - s0.tz) * a;
  const tLen = Math.max(1e-6, Math.hypot(tx, ty, tz));
  const ntx = tx / tLen;
  const nty = ty / tLen;
  const ntz = tz / tLen;
  const hLen = Math.max(1e-6, Math.hypot(ntx, ntz));

  return {
    t: wrapped,
    dist: wrapped * ISLAND_TRACK.totalLength,
    x: s0.x + (s1.x - s0.x) * a,
    y: s0.y + (s1.y - s0.y) * a,
    z: s0.z + (s1.z - s0.z) * a,
    tx: ntx,
    ty: nty,
    tz: ntz,
    rx: -ntz / hLen,
    rz: ntx / hLen,
    curvature: s0.curvature + (s1.curvature - s0.curvature) * a,
    surface: s0.surface,
  };
}

export function sampleTrackAtDistance(dist: number): TrackSample {
  return sampleTrack(dist / ISLAND_TRACK.totalLength);
}

export interface TrackProjection {
  sampleIdx: number;
  t: number;
  lateral: number;
  distSq: number;
  sample: TrackSample;
}

export function projectOntoTrack(
  x: number,
  z: number,
  hintIdx?: number,
): TrackProjection {
  const samples = ISLAND_TRACK.samples;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIdx !== undefined) {
    // Search local window first (±24 samples) for O(1) speed and loop safety
    const windowRadius = 24;
    for (let offset = -windowRadius; offset <= windowRadius; offset++) {
      const idx = (hintIdx + offset + n) % n;
      const s = samples[idx];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  }

  // Fallback global search if far from hint or no hint
  if (hintIdx === undefined || bestDistSq > 45 * 45) {
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }

  const s = samples[bestIdx];
  const next = samples[(bestIdx + 1) % n];
  const segLen = ISLAND_TRACK.totalLength / n;
  const dx = x - s.x;
  const dz = z - s.z;
  const along = dx * s.tx + dz * s.tz;
  const frac = Math.max(-0.5, Math.min(0.5, along / Math.max(0.1, segLen)));
  const exactT = (((bestIdx + frac) / n) % 1 + 1) % 1;
  const refined = sampleTrack(exactT);
  const rdx = x - refined.x;
  const rdz = z - refined.z;
  const lateral = rdx * refined.rx + rdz * refined.rz;

  // Keep next referenced only for clarity if needed
  void next;

  return {
    sampleIdx: bestIdx,
    t: exactT,
    lateral,
    distSq: rdx * rdx + rdz * rdz,
    sample: refined,
  };
}

export function worldToMinimap(x: number, z: number): { x: number; y: number } {
  const { minX, maxX, minZ, maxZ } = ISLAND_TRACK.bounds;
  const padX = (maxX - minX) * 0.12 + 12;
  const padZ = (maxZ - minZ) * 0.12 + 12;
  const span = Math.max(maxX - minX + padX * 2, maxZ - minZ + padZ * 2);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  return {
    x: 50 + ((x - cx) / span) * 84,
    y: 50 - ((z - cz) / span) * 84,
  };
}

export function getRampLiftAt(x: number, z: number): { onRamp: boolean; liftY: number; launchVy: number } {
  for (const ramp of ISLAND_TRACK.jumpRamps) {
    const dx = x - ramp.x;
    const dz = z - ramp.z;
    const sinY = Math.sin(ramp.yaw);
    const cosY = Math.cos(ramp.yaw);
    // Forward axis of ramp is (sinY, cosY), right axis is (-cosY, sinY)
    const localForward = dx * sinY + dz * cosY;
    const localRight = -dx * cosY + dz * sinY;
    const halfL = ramp.length * 0.5;
    const halfW = ramp.width * 0.5;

    if (
      localForward >= -halfL &&
      localForward <= halfL &&
      Math.abs(localRight) <= halfW
    ) {
      const progress = (localForward + halfL) / ramp.length; // 0..1
      return {
        onRamp: true,
        liftY: progress * ramp.height,
        launchVy: progress > 0.78 ? 11.5 : 0,
      };
    }
  }
  return { onRamp: false, liftY: 0, launchVy: 0 };
}

export function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function forwardTrackDelta(fromT: number, toT: number): number {
  let d = toT - fromT;
  if (d < -0.5) d += 1;
  if (d > 0.5) d -= 1;
  return d;
}
