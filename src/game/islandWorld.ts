import * as THREE from 'three';
import {
  ISLAND_TRACK,
  TRACK_HALF_WIDTH,
  TRACK_HARD_LIMIT,
  sampleTrack,
} from './trackMath';
import { ProceduralTextureSet } from './textures';

export interface IslandSceneHandles {
  oceanMesh: THREE.Mesh;
  itemBoxMeshes: Map<number, THREE.Group>;
  coinMeshes: Map<number, THREE.Mesh>;
  crabMeshes: Map<number, THREE.Group>;
  palmFrondGroups: THREE.Object3D[];
  tikiEyeLights: THREE.Mesh[];
  dispose: () => void;
}

// Build continuous 3D road ribbon split by surface type (sand / bridge / bluff)
function buildTrackRibbons(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  receiveShadows: boolean,
): THREE.Object3D[] {
  const created: THREE.Object3D[] = [];
  const samples = ISLAND_TRACK.samples;
  const n = samples.length;

  const makeRibbon = (
    halfW: number,
    yOffset: number,
    filterSurface: 'all' | 'bridge',
    material: THREE.Material,
  ) => {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    let vCount = 0;
    for (let i = 0; i < n; i++) {
      const s0 = samples[i];
      const s1 = samples[(i + 1) % n];
      if (filterSurface === 'bridge' && s0.surface !== 'bridge') continue;
      if (filterSurface === 'all' && s0.surface === 'bridge') continue;

      const lx0 = s0.x - s0.rx * halfW;
      const lz0 = s0.z - s0.rz * halfW;
      const rx0 = s0.x + s0.rx * halfW;
      const rz0 = s0.z + s0.rz * halfW;

      const lx1 = s1.x - s1.rx * halfW;
      const lz1 = s1.z - s1.rz * halfW;
      const rx1 = s1.x + s1.rx * halfW;
      const rz1 = s1.z + s1.rz * halfW;

      const v0 = (i / 4);
      const v1 = ((i + 1) / 4);

      positions.push(
        lx0, s0.y + yOffset, lz0,
        rx0, s0.y + yOffset, rz0,
        lx1, s1.y + yOffset, lz1,
        rx1, s1.y + yOffset, rz1,
      );
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uvs.push(0, v0, 1, v0, 0, v1, 1, v1);

      indices.push(vCount, vCount + 1, vCount + 2, vCount + 1, vCount + 3, vCount + 2);
      vCount += 4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = receiveShadows;
    scene.add(mesh);
    created.push(mesh);
  };

  // Main sandy racing surface
  const sandMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandMap,
    bumpMap: textures.sandBump,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.02,
  });
  makeRibbon(TRACK_HALF_WIDTH + 0.8, 0.0, 'all', sandMat);

  // Soft outer beach shoulder skirt sloping smoothly down into terrain/sand
  const shoulderPositions: number[] = [];
  const shoulderIndices: number[] = [];
  let sv = 0;
  const innerW = TRACK_HALF_WIDTH + 0.6;
  const outerW = TRACK_HARD_LIMIT + 14;
  for (let i = 0; i < n; i++) {
    const s0 = samples[i];
    const s1 = samples[(i + 1) % n];
    if (s0.surface === 'bridge') continue;

    for (const side of [-1, 1]) {
      const ix0 = s0.x + s0.rx * side * innerW;
      const iz0 = s0.z + s0.rz * side * innerW;
      const ox0 = s0.x + s0.rx * side * outerW;
      const oz0 = s0.z + s0.rz * side * outerW;

      const ix1 = s1.x + s1.rx * side * innerW;
      const iz1 = s1.z + s1.rz * side * innerW;
      const ox1 = s1.x + s1.rx * side * outerW;
      const oz1 = s1.z + s1.rz * side * outerW;

      const dropY0 = Math.max(-1.6, s0.y - (s0.surface === 'bluff' ? 4.8 : 1.4));
      const dropY1 = Math.max(-1.6, s1.y - (s1.surface === 'bluff' ? 4.8 : 1.4));

      shoulderPositions.push(
        ix0, s0.y - 0.05, iz0,
        ox0, dropY0, oz0,
        ix1, s1.y - 0.05, iz1,
        ox1, dropY1, oz1,
      );
      if (side === 1) {
        shoulderIndices.push(sv, sv + 1, sv + 2, sv + 1, sv + 3, sv + 2);
      } else {
        shoulderIndices.push(sv, sv + 2, sv + 1, sv + 1, sv + 2, sv + 3);
      }
      sv += 4;
    }
  }
  const shGeo = new THREE.BufferGeometry();
  shGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPositions, 3));
  shGeo.setIndex(shoulderIndices);
  shGeo.computeVertexNormals();
  const shMat = new THREE.MeshStandardMaterial({
    color: 0xeac57c,
    roughness: 0.92,
    metalness: 0.0,
  });
  const shMesh = new THREE.Mesh(shGeo, shMat);
  shMesh.receiveShadow = receiveShadows;
  scene.add(shMesh);
  created.push(shMesh);

  // Wooden Plank Bridge deck
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bridgeMap,
    bumpMap: textures.bridgeBump,
    bumpScale: 0.2,
    roughness: 0.78,
    metalness: 0.05,
  });
  makeRibbon(TRACK_HALF_WIDTH + 0.6, 0.04, 'bridge', bridgeMat);

  // Wooden Bridge support pilings & rope railing posts
  const postGeo = new THREE.CylinderGeometry(0.28, 0.34, 8.2, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1f, roughness: 0.85 });
  const railGeo = new THREE.BoxGeometry(0.22, 0.24, 3.8);
  for (let i = 0; i < n; i += 2) {
    const s = samples[i];
    if (s.surface !== 'bridge') continue;
    const yaw = Math.atan2(s.tx, s.tz);
    for (const side of [-1, 1]) {
      const px = s.x + s.rx * side * (TRACK_HALF_WIDTH + 0.5);
      const pz = s.z + s.rz * side * (TRACK_HALF_WIDTH + 0.5);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, s.y - 2.6, pz);
      scene.add(post);
      created.push(post);

      const rail = new THREE.Mesh(railGeo, postMat);
      rail.position.set(px, s.y + 1.15, pz);
      rail.rotation.y = yaw;
      scene.add(rail);
      created.push(rail);
    }
  }

  return created;
}

// Grand Carved Tiki & Bamboo Start/Finish Arch (signature spawn landmark!)
function buildStartFinishArch(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  castShadows: boolean,
  tikiEyeLights: THREE.Mesh[],
): THREE.Group {
  const s = sampleTrack(0.0);
  const arch = new THREE.Group();
  arch.position.set(s.x, s.y, s.z);
  arch.rotation.y = Math.atan2(s.tx, s.tz);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x734222, roughness: 0.82 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xc99c52, roughness: 0.68 });
  const tikiMaskMat = new THREE.MeshStandardMaterial({ color: 0x5c2f16, roughness: 0.78 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xff8c00,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const pillarSpan = TRACK_HALF_WIDTH + 1.5;

  for (const side of [-1, 1]) {
    const x = side * pillarSpan;
    // Grounded stone tiki pedestal base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 1.2, 8), tikiMaskMat);
    base.position.set(x, 0.55, 0);
    arch.add(base);

    // Tall carved wooden main tower
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 11.5, 10), woodMat);
    pillar.position.set(x, 6.0, 0);
    pillar.castShadow = castShadows;
    arch.add(pillar);

    // Carved Tiki Head Crown on pillar
    const head = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.8, 2.0), tikiMaskMat);
    head.position.set(x, 8.8, 0);
    head.castShadow = castShadows;
    arch.add(head);

    // Glowing Tiki eyes facing approaching racers (-Z) and forward (+Z)
    for (const zFace of [-1.02, 1.02]) {
      for (const ex of [-0.46, 0.46]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), eyeMat);
        eye.position.set(x + ex, 9.1, zFace);
        arch.add(eye);
        tikiEyeLights.push(eye);
      }
      // Carved mouth grimace
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.12), bambooMat);
      mouth.position.set(x, 8.15, zFace);
      arch.add(mouth);
    }

    // Flaming Tiki Torch brazier atop each pillar
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.45, 0.6, 8), woodMat);
    bowl.position.set(x, 11.7, 0);
    arch.add(bowl);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.45, 7),
      new THREE.MeshBasicMaterial({ color: 0xffa62b }),
    );
    flame.position.set(x, 12.6, 0);
    arch.add(flame);
  }

  // Overhead double bamboo crossbar
  const beamGeo = new THREE.CylinderGeometry(0.32, 0.32, pillarSpan * 2 + 3.2, 10);
  beamGeo.rotateZ(Math.PI / 2);
  const topBeam = new THREE.Mesh(beamGeo, bambooMat);
  topBeam.position.set(0, 10.6, 0);
  arch.add(topBeam);
  const botBeam = new THREE.Mesh(beamGeo, bambooMat);
  botBeam.position.set(0, 7.6, 0);
  arch.add(botBeam);

  // Checkered Grand Prix Banner hanging between beams (facing approaching racers at -Z!)
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bannerMap,
    roughness: 0.55,
  });
  const bannerFront = new THREE.Mesh(new THREE.PlaneGeometry(pillarSpan * 1.85, 2.8), bannerMat);
  bannerFront.position.set(0, 9.1, -0.06);
  bannerFront.rotation.y = Math.PI;
  arch.add(bannerFront);

  const bannerBack = new THREE.Mesh(new THREE.PlaneGeometry(pillarSpan * 1.85, 2.8), bannerMat);
  bannerBack.position.set(0, 9.1, 0.06);
  arch.add(bannerBack);

  // Painted checkered start/finish strip flush on sand (offset +0.03 to prevent Z-fighting)
  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bannerMap,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const startStrip = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.95, 2.8), lineMat);
  startStrip.rotation.x = -Math.PI / 2;
  startStrip.position.y = 0.05;
  arch.add(startStrip);

  scene.add(arch);
  return arch;
}

// Composite leaning Coconut Palm Tree
function createPalmTree(
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  coconutMat: THREE.Material,
  scale: number,
  leanAngle: number,
  palmFrondGroups: THREE.Object3D[],
): THREE.Group {
  const tree = new THREE.Group();

  // 4-segment gracefully curved trunk
  let curY = 0;
  let curX = 0;
  const segH = 2.1 * scale;
  for (let i = 0; i < 4; i++) {
    const rTop = (0.34 - i * 0.05) * scale;
    const rBot = (0.42 - i * 0.05) * scale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 7), trunkMat);
    const tilt = leanAngle * (i + 0.5) * 0.14;
    seg.position.set(curX + Math.sin(tilt) * segH * 0.5, curY + Math.cos(tilt) * segH * 0.5, 0);
    seg.rotation.z = -tilt;
    tree.add(seg);
    curX += Math.sin(tilt) * segH * 0.94;
    curY += Math.cos(tilt) * segH * 0.94;
  }

  // Crown group for gentle breeze sway
  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);
  tree.add(crown);
  palmFrondGroups.push(crown);

  // 6 arching palm fronds (seamless child tips with zero detachment gaps)
  const frondGeo = new THREE.BoxGeometry(0.76 * scale, 0.09 * scale, 3.4 * scale);
  frondGeo.translate(0, 0, 1.7 * scale);
  const tipGeo = new THREE.ConeGeometry(0.42 * scale, 2.0 * scale, 4);
  tipGeo.rotateX(Math.PI / 2);
  tipGeo.translate(0, 0, 0.95 * scale);
  for (let f = 0; f < 6; f++) {
    const angle = (f / 6) * Math.PI * 2 + 0.2;
    const holder = new THREE.Group();
    holder.rotation.y = angle;
    const inner = new THREE.Mesh(frondGeo, frondMat);
    inner.rotation.x = 0.34;

    const tip = new THREE.Mesh(tipGeo, frondMat);
    tip.position.set(0, 0, 3.25 * scale);
    tip.rotation.x = 0.38;
    inner.add(tip);

    holder.add(inner);
    crown.add(holder);
  }

  // 3 Coconuts nested beneath crown
  const cocoGeo = new THREE.SphereGeometry(0.28 * scale, 7, 6);
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(cocoGeo, coconutMat);
    coco.position.set(Math.cos(a) * 0.38 * scale, -0.25 * scale, Math.sin(a) * 0.38 * scale);
    crown.add(coco);
  }

  return tree;
}

// Composite Giant Beach Crab hazard
function createCrabMesh(): THREE.Group {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xe63946,
    roughness: 0.35,
    metalness: 0.15,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0xff7b54,
    roughness: 0.4,
    metalness: 0.1,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), shellMat);
  shell.scale.set(1.25, 0.56, 0.95);
  shell.position.y = 0.65;
  g.add(shell);

  // Two snapping pincers
  for (const s of [-1, 1]) {
    const claw = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), clawMat);
    claw.scale.set(0.85, 0.7, 1.35);
    claw.position.set(s * 1.15, 0.82, 0.85);
    g.add(claw);

    // Stalk eyes
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.38, 6), shellMat);
    stalk.position.set(s * 0.35, 1.15, 0.55);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), eyeMat);
    eye.position.set(s * 0.35, 1.36, 0.6);
    g.add(stalk, eye);

    // 3 Legs per side
    for (let l = -1; l <= 1; l++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.85, 6), clawMat);
      leg.position.set(s * 1.25, 0.38, l * 0.45);
      leg.rotation.z = s * 0.85;
      g.add(leg);
    }
  }
  return g;
}

export function buildIslandWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  castShadows: boolean,
): IslandSceneHandles {
  const disposables: THREE.Object3D[] = [];
  const palmFrondGroups: THREE.Object3D[] = [];
  const tikiEyeLights: THREE.Mesh[] = [];

  // 1. Vibrant Tropical Sky Dome (zenith cobalt -> sunlit cyan -> golden mist horizon)
  const skyGeo = new THREE.SphereGeometry(420, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1b7fd4) },
      midColor: { value: new THREE.Color(0x63c7f2) },
      horizonColor: { value: new THREE.Color(0xd2f1fa) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.24, 0.82, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);
  disposables.push(skyDome);

  // Sun disc high in tropical sky
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff5cc, fog: false }),
  );
  sunDisc.position.set(160, 145, 220);
  scene.add(sunDisc);
  disposables.push(sunDisc);

  // 2. Sparkling Turquoise Ocean Plane
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.oceanMap,
    roughness: 0.2,
    metalness: 0.14,
  });
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.y = -0.35;
  scene.add(oceanMesh);
  disposables.push(oceanMesh);

  // 3. Central Sandy Island Landmass & Distant Volcanic Peak Landmark
  const islandBase = new THREE.Mesh(
    new THREE.CylinderGeometry(138, 165, 3.2, 32),
    new THREE.MeshStandardMaterial({ color: 0xedd08b, roughness: 0.94 }),
  );
  islandBase.position.set(16, -1.65, 16);
  islandBase.receiveShadow = castShadows;
  scene.add(islandBase);
  disposables.push(islandBase);

  // Lush multi-tiered tropical jungle peak tucked cleanly inside the eastern inner loop (clear of all track lanes!)
  const volcanoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rockMap,
    roughness: 0.9,
  });
  const jungleMat = new THREE.MeshStandardMaterial({ color: 0x2f8540, roughness: 0.86 });
  const jungleTopMat = new THREE.MeshStandardMaterial({ color: 0x45a34e, roughness: 0.82 });

  const innerPeakGroup = new THREE.Group();
  innerPeakGroup.position.set(62, 0.2, 30);
  const peakBase = new THREE.Mesh(new THREE.CylinderGeometry(19, 28, 12, 12), volcanoMat);
  peakBase.position.y = 5.5;
  const peakMid = new THREE.Mesh(new THREE.CylinderGeometry(11, 20, 11, 12), jungleMat);
  peakMid.position.y = 14.5;
  const peakCap = new THREE.Mesh(new THREE.ConeGeometry(12, 10, 12), jungleTopMat);
  peakCap.position.y = 24.5;
  innerPeakGroup.add(peakBase, peakMid, peakCap);
  scene.add(innerPeakGroup);
  disposables.push(innerPeakGroup);

  // Iconic Tropical Volcano silhouette beyond the northern bluff
  const volcano = new THREE.Mesh(new THREE.CylinderGeometry(16, 68, 72, 16), volcanoMat);
  volcano.position.set(145, 32, -135);
  scene.add(volcano);
  disposables.push(volcano);

  // Warm sunlit lava-crater glow rim atop distant volcano
  const volcanoRim = new THREE.Mesh(
    new THREE.CircleGeometry(14.5, 14),
    new THREE.MeshBasicMaterial({ color: 0xff6b2b }),
  );
  volcanoRim.rotation.x = -Math.PI / 2;
  volcanoRim.position.set(145, 68.1, -135);
  scene.add(volcanoRim);
  disposables.push(volcanoRim);

  // 4. Track Ribbons & Wooden Cove Bridge
  disposables.push(...buildTrackRibbons(scene, textures, castShadows));

  // 5. Grand Tiki Start/Finish Arch
  disposables.push(buildStartFinishArch(scene, textures, castShadows, tikiEyeLights));

  // 6. Glowing Boost Chevron Pads
  const boostMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.boostPadMap,
    emissive: 0xff8c1a,
    emissiveMap: textures.boostPadMap,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const boostGeo = new THREE.PlaneGeometry(4.4, 7.6);
  for (const pad of ISLAND_TRACK.boostPads) {
    const m = new THREE.Mesh(boostGeo, boostMat);
    m.rotation.order = 'YXZ';
    m.rotation.y = pad.yaw;
    m.rotation.x = -Math.PI / 2;
    m.position.set(pad.x, pad.y + 0.08, pad.z);
    scene.add(m);
    disposables.push(m);
  }

  // 7. Wooden Jump Ramps
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bridgeMap,
    roughness: 0.72,
  });
  const rampTrimMat = new THREE.MeshStandardMaterial({
    color: 0xff9f1c,
    roughness: 0.4,
  });
  for (const ramp of ISLAND_TRACK.jumpRamps) {
    const shape = new THREE.Shape();
    shape.moveTo(-ramp.length * 0.5, 0);
    shape.lineTo(ramp.length * 0.5, 0);
    shape.lineTo(ramp.length * 0.5, ramp.height);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: ramp.width, bevelEnabled: false });
    geo.translate(0, 0, -ramp.width * 0.5);
    geo.rotateY(-Math.PI / 2);

    const mesh = new THREE.Mesh(geo, rampMat);
    mesh.position.set(ramp.x, ramp.y, ramp.z);
    mesh.rotation.y = ramp.yaw;
    mesh.castShadow = castShadows;
    mesh.receiveShadow = castShadows;

    // Bright painted tip bar so player spots the ramp from far away
    const lip = new THREE.Mesh(new THREE.BoxGeometry(ramp.width + 0.12, 0.22, 0.42), rampTrimMat);
    lip.position.set(0, ramp.height - 0.08, ramp.length * 0.46);
    mesh.add(lip);

    scene.add(mesh);
    disposables.push(mesh);
  }

  // 8. Coconut Palm Trees & Coastal Rocks framing the island naturally
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.88 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2da44e, roughness: 0.65 });
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x5c3618, roughness: 0.85 });

  for (let i = 0; i < 42; i++) {
    const t = i / 42;
    const s = sampleTrack(t);
    if (s.surface === 'bridge') continue;
    const side = i % 2 === 0 ? 1 : -1;
    const dist = TRACK_HALF_WIDTH + 5.8 + (i % 4) * 3.4;
    const scale = 0.88 + ((i * 19) % 10) * 0.036;
    const palm = createPalmTree(trunkMat, frondMat, cocoMat, scale, side * 1.1, palmFrondGroups);
    palm.position.set(s.x + s.rx * side * dist, s.y - 0.3, s.z + s.rz * side * dist);
    palm.rotation.y = (i * 1.7) % (Math.PI * 2);
    scene.add(palm);
    disposables.push(palm);
  }

  // Instanced Coastal Basalt Rocks with ±15% scale & tint variation
  const rockGeo = new THREE.DodecahedronGeometry(2.6, 0);
  const rockInstMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.rockMap,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rockCount = 64;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockInstMat, rockCount);
  const dummy = new THREE.Object3D();
  const rockTint = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const t = (i + 0.35) / rockCount;
    const s = sampleTrack(t);
    const side = i % 2 === 0 ? -1 : 1;
    const dist = TRACK_HARD_LIMIT + 6.2 + (i % 3) * 4.2;
    const sc = 0.85 + ((i * 23) % 10) * 0.035;
    dummy.position.set(
      s.x + s.rx * side * dist,
      s.surface === 'bridge' ? -1.5 : s.y + 0.6,
      s.z + s.rz * side * dist,
    );
    dummy.rotation.set(i * 0.7, i * 1.3, i * 0.4);
    dummy.scale.set(sc * 1.35, sc * 0.85, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);

    const shade = 0.82 + ((i * 31) % 10) * 0.03;
    rockTint.setRGB(shade, shade * 0.95, shade * 0.9);
    rockInst.setColorAt(i, rockTint);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);
  disposables.push(rockInst);

  // Colorful Beach Umbrellas along the opening sunny beach straight!
  const umbrellaColors = [0xff5a2c, 0x0ea5e9, 0xffc83d, 0xec4899];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf4e4c1, roughness: 0.75 });
  for (let u = 0; u < 6; u++) {
    const t = 0.025 + u * 0.028;
    const s = sampleTrack(t);
    const side = u % 2 === 0 ? 1 : -1;
    const dist = TRACK_HALF_WIDTH + 6.5;
    const umb = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 6), poleMat);
    pole.position.y = 1.8;
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.4, 1.0, 8),
      new THREE.MeshStandardMaterial({
        color: umbrellaColors[u % umbrellaColors.length],
        roughness: 0.65,
      }),
    );
    canopy.position.y = 3.5;
    umb.add(pole, canopy);
    umb.position.set(s.x + s.rx * side * dist, s.y - 0.15, s.z + s.rz * side * dist);
    umb.rotation.z = side * 0.14;
    scene.add(umb);
    disposables.push(umb);
  }

  // Carved Tiki Statues along the volcanic bluff ridge
  const totemWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b381a, roughness: 0.82 });
  const totemEyeMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.3,
  });
  for (const t of [0.38, 0.46, 0.66, 0.75]) {
    const s = sampleTrack(t);
    const side = t < 0.5 ? 1 : -1;
    const totem = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 6.2, 8), totemWoodMat);
    body.position.y = 3.1;
    const brow = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 1.8), totemWoodMat);
    brow.position.set(0, 4.9, 0.35);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), totemEyeMat);
    eyeL.position.set(-0.48, 4.4, 1.05);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), totemEyeMat);
    eyeR.position.set(0.48, 4.4, 1.05);
    totem.add(body, brow, eyeL, eyeR);
    totem.position.set(
      s.x + s.rx * side * (TRACK_HALF_WIDTH + 4.8),
      s.y - 0.2,
      s.z + s.rz * side * (TRACK_HALF_WIDTH + 4.8),
    );
    totem.lookAt(s.x, s.y + 2, s.z);
    scene.add(totem);
    disposables.push(totem);
  }

  // 9. Mystery Power-Up Bubbles (Beach Buggy signature!)
  const itemBoxMeshes = new Map<number, THREE.Group>();
  const coreGeo = new THREE.OctahedronGeometry(0.75, 0);
  const ringGeo = new THREE.TorusGeometry(1.05, 0.1, 8, 18);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xff7b00,
    emissiveIntensity: 0.75,
    roughness: 0.15,
    metalness: 0.5,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  for (const box of ISLAND_TRACK.initialItemBoxes) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(coreGeo, coreMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    g.add(core, ring);
    g.position.set(box.x, box.y, box.z);
    scene.add(g);
    itemBoxMeshes.set(box.id, g);
    disposables.push(g);
  }

  // 10. Spinning Golden Tiki Coins
  const coinMeshes = new Map<number, THREE.Mesh>();
  const coinGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.16, 14);
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.85,
  });

  for (const coin of ISLAND_TRACK.initialCoins) {
    const m = new THREE.Mesh(coinGeo, coinMat);
    m.position.set(coin.x, coin.y, coin.z);
    scene.add(m);
    coinMeshes.set(coin.id, m);
    disposables.push(m);
  }

  // 11. Scuttling Giant Beach Crabs
  const crabMeshes = new Map<number, THREE.Group>();
  for (const crab of ISLAND_TRACK.initialCrabs) {
    const cm = createCrabMesh();
    cm.position.set(crab.x, crab.y, crab.z);
    scene.add(cm);
    crabMeshes.set(crab.id, cm);
    disposables.push(cm);
  }

  return {
    oceanMesh,
    itemBoxMeshes,
    coinMeshes,
    crabMeshes,
    palmFrondGroups,
    tikiEyeLights,
    dispose: () => {
      for (const obj of disposables) {
        scene.remove(obj);
      }
    },
  };
}
