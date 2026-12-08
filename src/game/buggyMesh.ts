import * as THREE from 'three';

export interface BuggyVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  driverGroup: THREE.Group;
  frontWheelPivots: [THREE.Group, THREE.Group];
  wheels: THREE.Mesh[];
  flameLeft: THREE.Mesh;
  flameRight: THREE.Mesh;
  shieldDome: THREE.Mesh;
  paintMaterial: THREE.MeshStandardMaterial;
  shadowPlane: THREE.Mesh;
  baseColor: THREE.Color;
}

// Shared static geometries created once for lossless performance
let sharedChassisGeo: THREE.ExtrudeGeometry | null = null;
let sharedHoodGeo: THREE.ExtrudeGeometry | null = null;
let sharedTireGeo: THREE.CylinderGeometry | null = null;
let sharedRimGeo: THREE.CylinderGeometry | null = null;
let sharedFlameGeo: THREE.ConeGeometry | null = null;
let sharedShieldGeo: THREE.SphereGeometry | null = null;

function ensureSharedBuggyGeos() {
  if (sharedChassisGeo) return;

  // Sculpted side-profile dune buggy hull extruded along X
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.55, 0.38);
  hullShape.lineTo(1.55, 0.38);
  hullShape.lineTo(1.75, 0.62);
  hullShape.lineTo(1.15, 0.92);
  hullShape.lineTo(0.45, 0.98);
  hullShape.lineTo(-0.35, 0.86);
  hullShape.lineTo(-1.15, 1.05);
  hullShape.lineTo(-1.62, 0.82);
  hullShape.closePath();

  sharedChassisGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.46,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  // Center extrusion width on X, orient nose toward +Z
  sharedChassisGeo.translate(0, 0, -0.73);
  sharedChassisGeo.rotateY(-Math.PI / 2);

  // Racing hood nose accent
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0.35, 0.95);
  hoodShape.lineTo(1.48, 0.72);
  hoodShape.lineTo(1.42, 0.64);
  hoodShape.lineTo(0.35, 0.85);
  hoodShape.closePath();
  sharedHoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.78,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  sharedHoodGeo.translate(0, 0, -0.39);
  sharedHoodGeo.rotateY(-Math.PI / 2);

  sharedTireGeo = new THREE.CylinderGeometry(0.54, 0.54, 0.44, 16);
  sharedTireGeo.rotateZ(Math.PI / 2);

  sharedRimGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.47, 10);
  sharedRimGeo.rotateZ(Math.PI / 2);

  sharedFlameGeo = new THREE.ConeGeometry(0.18, 1.05, 8);
  sharedFlameGeo.rotateX(-Math.PI / 2);

  sharedShieldGeo = new THREE.SphereGeometry(2.35, 20, 14);
}

export function createBuggyMesh(
  colors: {
    bodyColor: number;
    accentColor: number;
    rollCageColor: number;
    helmetColor: number;
  },
  shadowMap: THREE.Texture,
  castShadows: boolean,
): BuggyVisualRig {
  ensureSharedBuggyGeos();

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const baseColor = new THREE.Color(colors.bodyColor);

  // Distinct PBR materials with >= 0.25 roughness contrast across adjacent parts
  const paintMaterial = new THREE.MeshStandardMaterial({
    color: colors.bodyColor,
    roughness: 0.24,
    metalness: 0.32,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: colors.accentColor,
    roughness: 0.28,
    metalness: 0.2,
  });
  const cageMat = new THREE.MeshStandardMaterial({
    color: colors.rollCageColor,
    roughness: 0.24,
    metalness: 0.82,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x202226,
    roughness: 0.9,
    metalness: 0.05,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ec,
    roughness: 0.16,
    metalness: 0.92,
  });
  const engineMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.55,
    metalness: 0.72,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x261d19,
    roughness: 0.85,
    metalness: 0.04,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe08a,
    emissiveIntensity: 1.2,
    roughness: 0.15,
  });

  // 1. Primary sculpted chassis hull
  const chassis = new THREE.Mesh(sharedChassisGeo!, paintMaterial);
  chassis.castShadow = castShadows;
  chassis.receiveShadow = castShadows;
  bodyGroup.add(chassis);

  // 2. Contrast racing hood stripe & nose plate
  const hood = new THREE.Mesh(sharedHoodGeo!, accentMat);
  hood.position.y = 0.03;
  hood.castShadow = castShadows;
  bodyGroup.add(hood);

  // 3. Tubular steel roll-cage arches (TubeGeometry)
  const makeArch = (xOff: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xOff, 0.9, 0.45),
      new THREE.Vector3(xOff * 0.82, 1.72, 0.05),
      new THREE.Vector3(xOff * 0.82, 1.74, -0.78),
      new THREE.Vector3(xOff, 1.0, -1.25),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 14, 0.065, 7, false);
    const mesh = new THREE.Mesh(tubeGeo, cageMat);
    mesh.castShadow = castShadows;
    return mesh;
  };
  bodyGroup.add(makeArch(-0.62));
  bodyGroup.add(makeArch(0.62));

  // Crossbar roof rails
  const crossGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.05, 8);
  crossGeo.rotateZ(Math.PI / 2);
  const crossFront = new THREE.Mesh(crossGeo, cageMat);
  crossFront.position.set(0, 1.72, 0.05);
  bodyGroup.add(crossFront);
  const crossRear = new THREE.Mesh(crossGeo, cageMat);
  crossRear.position.set(0, 1.74, -0.78);
  bodyGroup.add(crossRear);

  // 4. Rear spoiler wing & twin struts
  const wingGeo = new THREE.BoxGeometry(1.78, 0.09, 0.42);
  const wing = new THREE.Mesh(wingGeo, accentMat);
  wing.position.set(0, 1.54, -1.52);
  wing.rotation.x = 0.16;
  wing.castShadow = castShadows;
  bodyGroup.add(wing);

  const strutGeo = new THREE.BoxGeometry(0.08, 0.56, 0.18);
  const strutL = new THREE.Mesh(strutGeo, engineMat);
  strutL.position.set(-0.56, 1.24, -1.44);
  const strutR = new THREE.Mesh(strutGeo, engineMat);
  strutR.position.set(0.56, 1.24, -1.44);
  bodyGroup.add(strutL, strutR);

  // 5. Exposed rear V-engine + twin chrome exhaust pipes
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.5, 0.62), engineMat);
  engineBlock.position.set(0, 0.94, -1.32);
  bodyGroup.add(engineBlock);

  const exhaustGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.58, 10);
  exhaustGeo.rotateX(Math.PI / 2 + 0.18);
  const exhaustL = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaustL.position.set(-0.34, 0.96, -1.66);
  const exhaustR = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaustR.position.set(0.34, 0.96, -1.66);
  bodyGroup.add(exhaustL, exhaustR);

  // Nitro boost flame cones
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffa62b,
    transparent: true,
    opacity: 0.92,
  });
  const flameLeft = new THREE.Mesh(sharedFlameGeo!, flameMat);
  flameLeft.position.set(-0.34, 0.92, -2.32);
  flameLeft.visible = false;
  const flameRight = new THREE.Mesh(sharedFlameGeo!, flameMat);
  flameRight.position.set(0.34, 0.92, -2.32);
  flameRight.visible = false;
  bodyGroup.add(flameLeft, flameRight);

  // 6. Front tubular bumper & twin round headlights
  const bumper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 1.56, 8).rotateZ(Math.PI / 2),
    chromeMat,
  );
  bumper.position.set(0, 0.54, 1.78);
  bodyGroup.add(bumper);

  const lampGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12).rotateX(Math.PI / 2);
  const lampL = new THREE.Mesh(lampGeo, headlightMat);
  lampL.position.set(-0.48, 0.78, 1.66);
  const lampR = new THREE.Mesh(lampGeo, headlightMat);
  lampR.position.set(0.48, 0.78, 1.66);
  bodyGroup.add(lampL, lampR);

  // 7. Bucket seat & stylized tropical driver (leans into turns!)
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.65, 0.16), seatMat);
  seatBack.position.set(0, 1.12, -0.58);
  seatBack.rotation.x = -0.18;
  bodyGroup.add(seatBack);

  const driverGroup = new THREE.Group();
  driverGroup.position.set(0, 0.95, -0.25);
  bodyGroup.add(driverGroup);

  const torsoMat = new THREE.MeshStandardMaterial({
    color: colors.accentColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.34), torsoMat);
  torso.position.set(0, 0.24, -0.05);
  driverGroup.add(torso);

  const helmetMat = new THREE.MeshStandardMaterial({
    color: colors.helmetColor,
    roughness: 0.18,
    metalness: 0.25,
  });
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), helmetMat);
  helmet.position.set(0, 0.66, -0.02);
  helmet.castShadow = castShadows;
  driverGroup.add(helmet);

  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.1,
    metalness: 0.85,
  });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.18), visorMat);
  visor.position.set(0, 0.66, 0.17);
  driverGroup.add(visor);

  // Steering wheel
  const steeringRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.035, 6, 12),
    seatMat,
  );
  steeringRing.position.set(0, 1.14, 0.36);
  steeringRing.rotation.x = 0.45;
  bodyGroup.add(steeringRing);

  // 8. Four oversized knobby beach wheels + suspension arms
  const wheels: THREE.Mesh[] = [];
  const makeWheelUnit = (x: number, z: number, isFront: boolean): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.54, z);

    const tire = new THREE.Mesh(sharedTireGeo!, rubberMat);
    tire.castShadow = castShadows;
    if (!isFront) {
      tire.scale.set(1.18, 1.12, 1.12); // beefy rear dune tires!
    }
    const rim = new THREE.Mesh(sharedRimGeo!, chromeMat);
    tire.add(rim);

    // Accent hubcap dot so wheel spin reads unmistakably
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.12, 0.36), accentMat);
    tire.add(lug);

    pivot.add(tire);
    wheels.push(tire);

    // Suspension wishbone arm connecting wheel to chassis
    const arm = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x) * 0.72, 0.09, 0.14), engineMat);
    arm.position.set(x * 0.52, 0.52, z);
    bodyGroup.add(arm);

    root.add(pivot);
    return pivot;
  };

  const frontLeft = makeWheelUnit(-1.08, 1.14, true);
  const frontRight = makeWheelUnit(1.08, 1.14, true);
  makeWheelUnit(-1.14, -1.06, false);
  makeWheelUnit(1.14, -1.06, false);

  // 9. Soft radial contact shadow plane anchored cleanly above road
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.7), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  // 10. Active Tiki Shield energy bubble
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.7,
    transparent: true,
    opacity: 0.32,
    roughness: 0.12,
    metalness: 0.1,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(sharedShieldGeo!, shieldMat);
  shieldDome.position.set(0, 1.0, 0);
  shieldDome.renderOrder = 6;
  shieldDome.visible = false;
  root.add(shieldDome);

  return {
    root,
    bodyGroup,
    driverGroup,
    frontWheelPivots: [frontLeft, frontRight],
    wheels,
    flameLeft,
    flameRight,
    shieldDome,
    paintMaterial,
    shadowPlane,
    baseColor,
  };
}
