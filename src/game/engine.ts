import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BUGGY_SPECS,
  BuggyId,
  GamePhase,
  InputState,
  RaceHudSnapshot,
  SimEvent,
} from './types';
import {
  RaceSimulationState,
  buildHudSnapshot,
  createRaceSimulation,
  getPlayerRacer,
  stepRaceSimulation,
} from './simulation';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { BuggyVisualRig, createBuggyMesh } from './buggyMesh';
import { buildIslandWorld, IslandSceneHandles } from './islandWorld';
import { PooledParticleSystem } from './particles';
import { TropicalAudioEngine } from './audio';

// Reusable scratch objects outside the render loop (Zero GC)
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _currentLook = new THREE.Vector3();
const _flashWhite = new THREE.Color(0xffffff);

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: RaceHudSnapshot) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onRaceSaved: (bestTime: number | null, totalCoins: number, won: boolean) => void;
}

export class BeachBuggyEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private world: IslandSceneHandles;
  private particles: PooledParticleSystem;
  private audio: TropicalAudioEngine;

  private sim: RaceSimulationState;
  private buggyRigs = new Map<string, BuggyVisualRig>();
  private projectileMeshes = new Map<number, THREE.Group>();
  private hazardMeshes = new Map<number, THREE.Group>();
  private sharedCoconutGeo = new THREE.SphereGeometry(0.65, 10, 8);
  private sharedCoconutMat = new THREE.MeshStandardMaterial({
    color: 0x5a2d0c,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.9,
    roughness: 0.45,
  });
  private sharedTrapMat = new THREE.MeshStandardMaterial({
    color: 0xd90429,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });

  private keysHeld = new Set<string>();
  private touchControls = {
    left: false,
    right: false,
    forward: false,
    backward: false,
    drift: false,
  };
  private useItemBufferTimer = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private cameraTrauma = 0;
  private camInitialized = false;
  private sandEmitAccum = 0;
  private lastSavedPhase: GamePhase = 'title';

  constructor(
    container: HTMLElement,
    initialBuggy: BuggyId,
    bestTime: number | null,
    totalBankCoins: number,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    // 1. Modern WebGLRenderer with Software-WebGL guard & ACES Filmic tone mapping
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon-matched Fog, and Mandatory Studio Environment Reflections
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bdcf5);
    this.scene.fog = new THREE.Fog(0x9bdcf5, 95, 295);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Camera
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.4, 520);

    // 4. Warm/Cool Tropical Sunlight Rig
    const hemi = new THREE.HemisphereLight(0x88d8ff, 0xdda15e, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1cc, 2.35);
    sun.position.set(85, 115, 75);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 340;
      const d = 145;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x74c7ec, 0.55);
    rim.position.set(-90, 40, -110);
    this.scene.add(rim);

    // 5. Procedural Textures, Island World, Particles, Audio
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildIslandWorld(this.scene, this.textures, !this.isSoftwareGl);
    this.particles = new PooledParticleSystem(260);
    this.scene.add(this.particles.mesh);
    this.audio = new TropicalAudioEngine();

    // 6. Initialize Race Simulation & Buggy Rigs
    this.sim = createRaceSimulation(initialBuggy, bestTime, totalBankCoins);
    this.rebuildBuggyRigs();
    this.syncVisuals(0.016);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Paint the opening Title Screen frame immediately so the 3D tropical beach is live at t = 0
    this.renderer.render(this.scene, this.camera);

    // 7. Listeners (Resize, Keyboard, Focus-Loss Hygiene, WebGL Context Loss)
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.emitHud();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private rebuildBuggyRigs(): void {
    for (const rig of this.buggyRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.buggyRigs.clear();

    for (const racer of this.sim.racers) {
      const rig = createBuggyMesh(
        {
          bodyColor: racer.bodyColor,
          accentColor: racer.accentColor,
          rollCageColor: racer.rollCageColor,
          helmetColor: racer.helmetColor,
        },
        this.textures.shadowMap,
        !this.isSoftwareGl,
      );
      this.scene.add(rig.root);
      this.buggyRigs.set(racer.id, rig);
    }
  }

  public selectBuggy(buggyId: BuggyId): void {
    if (this.sim.selectedBuggy === buggyId && this.sim.phase === 'title') return;
    this.sim = createRaceSimulation(
      buggyId,
      this.sim.bestTime,
      this.sim.totalBankCoins,
    );
    this.sim.phase = 'title';
    this.rebuildBuggyRigs();
    this.syncVisuals(0.016);
    this.emitHud();
  }

  public startRace(fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.keysHeld.clear();
    this.useItemBufferTimer = 0;

    this.sim = createRaceSimulation(
      this.sim.selectedBuggy,
      this.sim.bestTime,
      this.sim.totalBankCoins,
      Date.now() & 0xffff,
    );
    this.sim.phase = 'playing';
    this.lastSavedPhase = 'playing';
    this.camInitialized = false;
    this.cameraTrauma = 0;
    this.clearDynamicMeshes();
    this.rebuildBuggyRigs();
    this.audio.setActive(true);
    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  public pauseRace(): void {
    if (this.sim.phase !== 'playing') return;
    this.sim.phase = 'paused';
    this.keysHeld.clear();
    this.audio.setActive(false);
    this.callbacks.onPhaseChange('paused');
    this.emitHud();
  }

  public resumeRace(): void {
    if (this.sim.phase !== 'paused') return;
    this.audio.unlock();
    this.keysHeld.clear();
    this.sim.phase = 'playing';
    this.lastTimestamp = performance.now();
    this.audio.setActive(true);
    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  public returnToTitle(): void {
    this.keysHeld.clear();
    this.audio.setActive(false);
    this.sim = createRaceSimulation(
      this.sim.selectedBuggy,
      this.sim.bestTime,
      this.sim.totalBankCoins,
    );
    this.sim.phase = 'title';
    this.lastSavedPhase = 'title';
    this.clearDynamicMeshes();
    this.rebuildBuggyRigs();
    this.callbacks.onPhaseChange('title');
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public setTouchControl(
    control: 'left' | 'right' | 'forward' | 'backward' | 'drift',
    active: boolean,
  ): void {
    this.audio.unlock();
    this.touchControls[control] = active;
  }

  public triggerPowerUp(): void {
    this.audio.unlock();
    this.useItemBufferTimer = 0.14;
  }

  private clearDynamicMeshes(): void {
    for (const m of this.projectileMeshes.values()) this.scene.remove(m);
    this.projectileMeshes.clear();
    for (const m of this.hazardMeshes.values()) this.scene.remove(m);
    this.hazardMeshes.clear();
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    // Prevent browser scrolling on game keys
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    // Title screen start handshake on Enter / Space
    if (this.sim.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      if (!e.repeat) {
        (document.activeElement as HTMLElement | null)?.blur?.();
        this.startRace();
      }
      return;
    }

    // Pause toggle on Escape or P
    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.sim.phase === 'playing') {
        this.pauseRace();
      } else if (this.sim.phase === 'paused') {
        this.resumeRace();
      }
      return;
    }

    // Quick Restart on R during play or pause
    if (code === 'KeyR' && !e.repeat && (this.sim.phase === 'playing' || this.sim.phase === 'paused')) {
      this.startRace();
      return;
    }

    // Power-up edge trigger (with 0.14s input buffer)
    if ((code === 'Space' || code === 'KeyE') && !e.repeat && this.sim.phase === 'playing') {
      this.audio.unlock();
      this.useItemBufferTimer = 0.14;
    }

    if (this.sim.phase === 'playing') {
      this.audio.unlock();
    }
    this.keysHeld.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keysHeld.clear();
    this.touchControls.left = false;
    this.touchControls.right = false;
    this.touchControls.forward = false;
    this.touchControls.backward = false;
    this.touchControls.drift = false;
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.handleBlur();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private readPlayerInput(dt: number): InputState {
    const useItemJustPressed = this.useItemBufferTimer > 0;
    this.useItemBufferTimer = Math.max(0, this.useItemBufferTimer - dt);

    return {
      forward:
        this.keysHeld.has('KeyW') ||
        this.keysHeld.has('ArrowUp') ||
        this.touchControls.forward,
      backward:
        this.keysHeld.has('KeyS') ||
        this.keysHeld.has('ArrowDown') ||
        this.touchControls.backward,
      left:
        this.keysHeld.has('KeyA') ||
        this.keysHeld.has('ArrowLeft') ||
        this.touchControls.left,
      right:
        this.keysHeld.has('KeyD') ||
        this.keysHeld.has('ArrowRight') ||
        this.touchControls.right,
      drift:
        this.keysHeld.has('ShiftLeft') ||
        this.keysHeld.has('ShiftRight') ||
        this.touchControls.drift,
      useItemJustPressed,
    };
  }

  private handleSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      this.audio.handleEvent(ev);

      switch (ev.type) {
        case 'coin':
          this.particles.burst(ev.x, ev.y + 0.4, ev.z, 8, 0xffd166, 6, 0.7, 0.4);
          break;
        case 'item_pickup':
          this.particles.burst(ev.x, ev.y + 0.4, ev.z, 14, 0x38e8ff, 8, 0.85, 0.5);
          break;
        case 'nitro':
        case 'boost_pad':
        case 'drift_boost':
          this.particles.burst(ev.x, ev.y + 0.5, ev.z, 12, 0xff7b00, 9, 0.9, 0.45);
          if (ev.isPlayer) this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.28);
          break;
        case 'hit_impact':
          this.particles.burst(ev.x, ev.y + 0.8, ev.z, 22, 0xff5a2c, 12, 1.15, 0.65);
          if (ev.isPlayer) this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.68);
          break;
        case 'shield_block':
          this.particles.burst(ev.x, ev.y + 0.8, ev.z, 16, 0x38e8ff, 10, 0.95, 0.5);
          if (ev.isPlayer) this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.3);
          break;
        case 'land':
          this.particles.burst(ev.x, ev.y + 0.2, ev.z, 10, 0xf2cf88, 7, 0.85, 0.4);
          if (ev.isPlayer) this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.22);
          break;
      }
    }
  }

  private syncVisuals(dt: number): void {
    // Animate ocean wave drift & palm frond breeze
    const oceanMat = this.world.oceanMesh.material as THREE.MeshStandardMaterial;
    if (oceanMat.map) {
      oceanMat.map.offset.x = (this.elapsed * 0.03) % 1;
      oceanMat.map.offset.y = (this.elapsed * 0.022) % 1;
    }
    for (let i = 0; i < this.world.palmFrondGroups.length; i++) {
      const crown = this.world.palmFrondGroups[i];
      crown.rotation.z = Math.sin(this.elapsed * 1.45 + i * 0.9) * 0.055;
      crown.rotation.x = Math.cos(this.elapsed * 1.15 + i * 0.6) * 0.04;
    }

    // Sync Mystery Item Bubbles
    for (const box of this.sim.itemBoxes) {
      const m = this.world.itemBoxMeshes.get(box.id);
      if (!m) continue;
      m.visible = box.respawnTimer <= 0;
      if (m.visible) {
        m.position.y = box.y + Math.sin(this.elapsed * 3.2 + box.id) * 0.28;
        m.rotation.y = this.elapsed * 2.1 + box.id;
        m.children[1].rotation.x = this.elapsed * 2.8;
      }
    }

    // Sync Coins
    for (const coin of this.sim.coins) {
      const m = this.world.coinMeshes.get(coin.id);
      if (!m) continue;
      m.visible = coin.respawnTimer <= 0;
      if (m.visible) {
        m.rotation.y = this.elapsed * 3.4 + coin.id * 0.5;
        m.position.y = coin.y + Math.sin(this.elapsed * 4 + coin.id) * 0.16;
      }
    }

    // Sync Giant Patrolling Beach Crabs
    for (const crab of this.sim.crabs) {
      const m = this.world.crabMeshes.get(crab.id);
      if (!m) continue;
      m.position.set(crab.x, crab.y, crab.z);
      m.rotation.y = crab.yaw;
      m.rotation.z = Math.sin(this.elapsed * 12 + crab.id) * 0.08;
    }

    // Sync Active Coconut Projectiles
    const activeProjIds = new Set<number>();
    for (const p of this.sim.projectiles) {
      activeProjIds.add(p.id);
      let g = this.projectileMeshes.get(p.id);
      if (!g) {
        g = new THREE.Group();
        const ball = new THREE.Mesh(this.sharedCoconutGeo, this.sharedCoconutMat);
        const halo = new THREE.Mesh(
          new THREE.ConeGeometry(0.45, 1.3, 6).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0xffa62b }),
        );
        halo.position.z = -0.8;
        g.add(ball, halo);
        this.scene.add(g);
        this.projectileMeshes.set(p.id, g);
      }
      g.position.set(p.x, p.y, p.z);
      g.rotation.x += dt * 14;
    }
    for (const [id, m] of this.projectileMeshes.entries()) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(m);
        this.projectileMeshes.delete(id);
      }
    }

    // Sync Dropped Crab Traps
    const activeHazIds = new Set<number>();
    for (const h of this.sim.hazards) {
      activeHazIds.add(h.id);
      let g = this.hazardMeshes.get(h.id);
      if (!g) {
        g = new THREE.Group();
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(1.15, 1.25, 0.32, 10),
          this.sharedTrapMat,
        );
        disc.position.y = 0.2;
        const spike = new THREE.Mesh(
          new THREE.ConeGeometry(0.32, 0.8, 6),
          new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3 }),
        );
        spike.position.y = 0.7;
        g.add(disc, spike);
        this.scene.add(g);
        this.hazardMeshes.set(h.id, g);
      }
      g.position.set(h.x, h.y, h.z);
      g.rotation.y = this.elapsed * 3.0;
    }
    for (const [id, m] of this.hazardMeshes.entries()) {
      if (!activeHazIds.has(id)) {
        this.scene.remove(m);
        this.hazardMeshes.delete(id);
      }
    }

    // Sync Buggy Rigs + Sand Rooster-Tail Particles
    this.sandEmitAccum += dt;
    const emitSand = this.sandEmitAccum >= 0.045;
    if (emitSand) this.sandEmitAccum = 0;

    for (const racer of this.sim.racers) {
      const rig = this.buggyRigs.get(racer.id);
      if (!rig) continue;

      rig.root.position.set(racer.x, racer.y, racer.z);
      const spinExtra = racer.spinoutTimer > 0 ? racer.spinoutTimer * Math.PI * 6 : 0;
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.y = racer.yaw + spinExtra;
      rig.root.rotation.x = racer.pitch;
      rig.root.rotation.z = racer.roll;

      // Squash & stretch on body group
      const invSqrt = 1 / Math.sqrt(Math.max(0.5, racer.squashY));
      rig.bodyGroup.scale.set(invSqrt, racer.squashY, invSqrt);

      // Driver leans into turns
      rig.driverGroup.rotation.z = -racer.steerAngle * 0.45;

      // Steering front wheels & spinning all 4 wheels
      rig.frontWheelPivots[0].rotation.y = racer.steerAngle;
      rig.frontWheelPivots[1].rotation.y = racer.steerAngle;
      for (const w of rig.wheels) {
        w.rotation.x = racer.wheelSpin;
      }

      // Boost exhaust flames
      const boosting = racer.boostTimer > 0;
      rig.flameLeft.visible = boosting;
      rig.flameRight.visible = boosting;
      if (boosting) {
        const flicker = 0.85 + Math.sin(this.elapsed * 42) * 0.28;
        rig.flameLeft.scale.set(1, 1, flicker);
        rig.flameRight.scale.set(1, 1, flicker);
      }

      // Shield bubble
      rig.shieldDome.visible = racer.shieldTimer > 0;
      if (rig.shieldDome.visible) {
        rig.shieldDome.rotation.y = this.elapsed * 2.5;
      }

      // Hit white flash
      if (racer.hitFlashTimer > 0) {
        rig.paintMaterial.color.copy(_flashWhite);
        rig.paintMaterial.emissive.setHex(0xffc83d);
        rig.paintMaterial.emissiveIntensity = 0.8;
      } else {
        rig.paintMaterial.color.copy(rig.baseColor);
        rig.paintMaterial.emissive.setHex(0x000000);
        rig.paintMaterial.emissiveIntensity = 0;
      }

      // Sand rooster-tail & drift spark particles
      if (emitSand && this.sim.phase === 'playing' && racer.grounded && racer.speed > 14) {
        const bx = racer.x - Math.sin(racer.yaw) * 1.5;
        const bz = racer.z - Math.cos(racer.yaw) * 1.5;
        const rx = Math.cos(racer.yaw);
        const rz = -Math.sin(racer.yaw);
        const pColor = racer.drifting
          ? racer.driftCharge > 0.75
            ? 0xff5a2c
            : 0xffd166
          : boosting
            ? 0xff8c1a
            : 0xe6c07b;
        const side = Math.random() > 0.5 ? 0.95 : -0.95;
        this.particles.spawn(
          bx + rx * side,
          racer.y + 0.3,
          bz + rz * side,
          (Math.random() - 0.5) * 2.4,
          2.2 + Math.random() * 2.0,
          (Math.random() - 0.5) * 2.4,
          pColor,
          racer.drifting ? 0.72 : 0.55,
          0.36,
          10,
        );
      }
    }

    // Update Camera Choreography
    const player = getPlayerRacer(this.sim);
    if (this.sim.phase === 'title') {
      // Heroic Front-3/4 Showcase of the player's dune buggy parked on the sunlit beach!
      // Positioned in front-right of the player's buggy, looking slightly left so the buggy sits
      // prominently on the right 60% while the left 40% is clean sky/beach for the Title Lockup.
      const orbitAngle = Math.sin(this.elapsed * 0.35) * 0.24 - 0.52;
      const dist = 6.9;
      _camGoal.set(
        player.x + Math.sin(player.yaw + orbitAngle) * dist,
        player.y + 2.55 + Math.sin(this.elapsed * 0.6) * 0.16,
        player.z + Math.cos(player.yaw + orbitAngle) * dist,
      );
      _lookGoal.set(player.x + 2.2, player.y + 1.1, player.z - 0.8);
      if (!this.camInitialized) {
        this.camera.position.copy(_camGoal);
        _currentLook.copy(_lookGoal);
        this.camInitialized = true;
      } else {
        const a = 1 - Math.exp(-4 * dt);
        this.camera.position.lerp(_camGoal, a);
        _currentLook.lerp(_lookGoal, a);
      }
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 52, 5, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_currentLook);
    } else {
      // Smooth Damped Third-Person Arcade Chase Cam with Speed FOV Kick & Trauma Shake
      const distBehind = 8.4 + (player.boostTimer > 0 ? 1.15 : 0);
      const heightUp = 3.9;
      _camGoal.set(
        player.x - Math.sin(player.yaw) * distBehind,
        player.y + heightUp,
        player.z - Math.cos(player.yaw) * distBehind,
      );
      _lookGoal.set(
        player.x + Math.sin(player.yaw) * 8.5,
        player.y + 1.45,
        player.z + Math.cos(player.yaw) * 8.5,
      );

      if (!this.camInitialized) {
        this.camera.position.copy(_camGoal);
        _currentLook.copy(_lookGoal);
        this.camInitialized = true;
      } else {
        const posAlpha = 1 - Math.exp(-8.5 * dt);
        const lookAlpha = 1 - Math.exp(-12 * dt);
        this.camera.position.lerp(_camGoal, posAlpha);
        _currentLook.lerp(_lookGoal, lookAlpha);
      }

      // Speed-linked FOV widening
      const speedNorm = Math.min(1, Math.abs(player.speed) / BUGGY_SPECS[player.buggyId].topSpeed);
      const targetFov = 62 + speedNorm * 9 + (player.boostTimer > 0 ? 7.5 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();

      // Decaying trauma*trauma camera shake
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
      const shake = this.cameraTrauma * this.cameraTrauma * 0.42;
      this.camera.lookAt(_currentLook);
      if (shake > 0.001) {
        this.camera.rotation.z += (Math.random() - 0.5) * shake * 0.22;
        this.camera.position.x += (Math.random() - 0.5) * shake;
        this.camera.position.y += (Math.random() - 0.5) * shake;
      }
    }
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(buildHudSnapshot(this.sim));
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    // On software WebGL, allow catching up real elapsed time in safe <=0.05s physics substeps
    const totalStep = this.isSoftwareGl ? Math.min(rawDt, 0.35) : Math.min(rawDt, 0.05);
    this.elapsed += totalStep;

    if (this.sim.phase === 'playing') {
      let rem = totalStep;
      while (rem > 0.0001 && this.sim.phase === 'playing') {
        const subDt = Math.min(rem, 0.05);
        rem -= subDt;
        const input = this.readPlayerInput(subDt);
        const events = stepRaceSimulation(this.sim, input, subDt);
        if (events.length > 0) {
          this.handleSimEvents(events);
        }
      }

      const player = getPlayerRacer(this.sim);
      this.audio.updateEngine(player.speed, player.boostTimer > 0, player.drifting);

      const phaseAfter = this.sim.phase as GamePhase;
      if (phaseAfter === 'gameover' && this.lastSavedPhase !== 'gameover') {
        this.lastSavedPhase = 'gameover';
        this.audio.setActive(false);
        const snap = buildHudSnapshot(this.sim);
        this.callbacks.onPhaseChange('gameover');
        this.callbacks.onRaceSaved(
          this.sim.bestTime,
          this.sim.totalBankCoins,
          snap.position === 1,
        );
        this.callbacks.onHudUpdate(snap);
      }
    }

    this.particles.update(Math.min(totalStep, 0.05));
    this.syncVisuals(Math.min(totalStep, 0.1));
    this.renderer.render(this.scene, this.camera);

    // Throttled HUD updates (~12Hz) so React never reconciles at 60Hz
    this.hudEmitAccum += totalStep;
    if (this.hudEmitAccum >= 0.08 && this.sim.phase === 'playing') {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.audio.dispose();
    this.particles.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.sharedCoconutGeo.dispose();
    this.sharedCoconutMat.dispose();
    this.sharedTrapMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
