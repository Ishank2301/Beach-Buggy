import * as THREE from 'three';

export interface ProceduralTextureSet {
  sandMap: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  bridgeMap: THREE.CanvasTexture;
  bridgeBump: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  oceanMap: THREE.CanvasTexture;
  boostPadMap: THREE.CanvasTexture;
  bannerMap: THREE.CanvasTexture;
  shadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextureSet {
  // 1. Sunlit Beach Sand Road Texture (packed center track + subtle tire grooves + warm outer sand)
  const [sandC, sctx] = makeCanvas(512, 512);
  const grad = sctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#f2cf88');
  grad.addColorStop(0.12, '#e6ba6e');
  grad.addColorStop(0.28, '#d9a459');
  grad.addColorStop(0.5, '#e2b267');
  grad.addColorStop(0.72, '#d9a459');
  grad.addColorStop(0.88, '#e6ba6e');
  grad.addColorStop(1, '#f2cf88');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 512, 512);

  // Subtle dashed center-side racing border marks & pebble speckle
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + (i % 13) * 11) % 512;
    const bright = i % 3 === 0;
    sctx.fillStyle = bright ? 'rgba(255, 244, 214, 0.25)' : 'rgba(148, 92, 38, 0.16)';
    sctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
  }
  // Tire track ruts along road length (Y axis)
  sctx.fillStyle = 'rgba(155, 98, 42, 0.12)';
  sctx.fillRect(140, 0, 32, 512);
  sctx.fillRect(340, 0, 32, 512);

  // Subtle painted edge stripes (coral / cream)
  for (let y = 0; y < 512; y += 64) {
    sctx.fillStyle = (y / 64) % 2 === 0 ? 'rgba(235, 92, 52, 0.55)' : 'rgba(255, 245, 220, 0.55)';
    sctx.fillRect(14, y, 16, 48);
    sctx.fillRect(482, y, 16, 48);
  }
  const sandMap = finalizeTexture(sandC, true, maxAniso, 1, 1);

  // Sand bump map
  const [sandBC, sbctx] = makeCanvas(256, 256);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    sbctx.fillStyle = y % 16 === 0 ? '#929292' : '#707070';
    sbctx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 1800; i++) {
    const x = (i * 59) % 256;
    const y = (i * 131) % 256;
    sbctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#5c5c5c';
    sbctx.fillRect(x, y, 2, 2);
  }
  const sandBump = finalizeTexture(sandBC, false, maxAniso, 1, 1);

  // 2. Tropical Wooden Plank Bridge Texture
  const [brC, bctx] = makeCanvas(512, 512);
  bctx.fillStyle = '#8d5b34';
  bctx.fillRect(0, 0, 512, 512);
  const plankCount = 10;
  const plankH = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y = p * plankH;
    const shade = (p % 3) * 10 - 10;
    bctx.fillStyle = `rgb(${150 + shade}, ${98 + Math.round(shade * 0.7)}, ${56 + Math.round(shade * 0.4)})`;
    bctx.fillRect(0, y + 3, 512, plankH - 5);
    // Dark seam between planks
    bctx.fillStyle = '#3b2110';
    bctx.fillRect(0, y, 512, 3);
    // Wood grain streaks
    bctx.fillStyle = 'rgba(58, 30, 12, 0.18)';
    for (let g = 0; g < 6; g++) {
      bctx.fillRect(0, y + 6 + g * 7, 512, 2);
    }
    // Iron bolt heads
    bctx.fillStyle = '#3d332c';
    bctx.beginPath();
    bctx.arc(28, y + plankH * 0.5, 5, 0, Math.PI * 2);
    bctx.arc(484, y + plankH * 0.5, 5, 0, Math.PI * 2);
    bctx.fill();
  }
  const bridgeMap = finalizeTexture(brC, true, maxAniso, 1, 1);

  const [brBC, bbctx] = makeCanvas(256, 256);
  bbctx.fillStyle = '#9a9a9a';
  bbctx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < plankCount; p++) {
    bbctx.fillStyle = '#242424';
    bbctx.fillRect(0, (p * 256) / plankCount, 256, 3);
  }
  const bridgeBump = finalizeTexture(brBC, false, maxAniso, 1, 1);

  // 3. Volcanic Coastal Rock Texture
  const [rockC, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#6f655c';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = (i * 83) % 256;
    const y = (i * 149) % 256;
    const sz = 6 + (i % 18);
    rctx.fillStyle =
      i % 3 === 0
        ? 'rgba(130, 118, 104, 0.4)'
        : i % 3 === 1
          ? 'rgba(72, 62, 56, 0.45)'
          : 'rgba(116, 134, 86, 0.25)';
    rctx.fillRect(x, y, sz, sz * 0.7);
  }
  const rockMap = finalizeTexture(rockC, true, maxAniso, 2, 2);

  // 4. Shimmering Turquoise Tropical Ocean Texture
  const [ocC, octx] = makeCanvas(512, 512);
  octx.fillStyle = '#0ea5c6';
  octx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {
    const x = (i * 97) % 512;
    const y = (i * 151) % 512;
    const w = 28 + (i % 48);
    const h = 6 + (i % 10);
    octx.fillStyle =
      i % 4 === 0
        ? 'rgba(186, 248, 255, 0.34)'
        : i % 2 === 0
          ? 'rgba(56, 211, 232, 0.35)'
          : 'rgba(7, 116, 152, 0.3)';
    octx.beginPath();
    octx.ellipse(x, y, w, h, 0.15, 0, Math.PI * 2);
    octx.fill();
  }
  const oceanMap = finalizeTexture(ocC, true, maxAniso, 16, 16);

  // 5. Glowing Turbo Boost Pad Chevron Texture
  const [bpC, bpctx] = makeCanvas(256, 512);
  bpctx.fillStyle = '#1b1e28';
  bpctx.fillRect(0, 0, 256, 512);
  // Warm metallic frame
  bpctx.strokeStyle = '#ff9f1c';
  bpctx.lineWidth = 14;
  bpctx.strokeRect(10, 10, 236, 492);
  // 3 bright glowing chevrons pointing toward -Y/+V forward
  for (let i = 0; i < 3; i++) {
    const cy = 95 + i * 155;
    bpctx.fillStyle = i === 0 ? '#fff3a0' : i === 1 ? '#ffc300' : '#ff5a2c';
    bpctx.beginPath();
    bpctx.moveTo(128, cy - 55);
    bpctx.lineTo(216, cy + 15);
    bpctx.lineTo(216, cy + 55);
    bpctx.lineTo(128, cy - 12);
    bpctx.lineTo(40, cy + 55);
    bpctx.lineTo(40, cy + 15);
    bpctx.closePath();
    bpctx.fill();
  }
  const boostPadMap = finalizeTexture(bpC, true, maxAniso, 1, 1);

  // 6. Start/Finish Checkered Tropical Banner Texture
  const [bnC, bnctx] = makeCanvas(512, 128);
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      const dark = ((x / sq) + (y / sq)) % 2 === 0;
      bnctx.fillStyle = dark ? '#1f120b' : '#fff8e7';
      bnctx.fillRect(x, y, sq, sq);
    }
  }
  // Coral & Gold center band
  bnctx.fillStyle = '#ff5a2c';
  bnctx.fillRect(0, 38, 512, 52);
  bnctx.fillStyle = '#ffd166';
  bnctx.fillRect(0, 34, 512, 6);
  bnctx.fillRect(0, 88, 512, 6);
  bnctx.fillStyle = '#fff8eb';
  bnctx.font = '900 32px Outfit, sans-serif';
  bnctx.textAlign = 'center';
  bnctx.textBaseline = 'middle';
  bnctx.fillText('TIKI BEACH GRAND PRIX', 256, 65);
  const bannerMap = finalizeTexture(bnC, true, maxAniso, 1, 1);

  // 7. Soft Radial Contact Shadow Texture
  const [shC, shctx] = makeCanvas(128, 128);
  const shGrad = shctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(18, 10, 4, 0.72)');
  shGrad.addColorStop(0.55, 'rgba(18, 10, 4, 0.36)');
  shGrad.addColorStop(1, 'rgba(18, 10, 4, 0.0)');
  shctx.fillStyle = shGrad;
  shctx.fillRect(0, 0, 128, 128);
  const shadowMap = finalizeTexture(shC, true, maxAniso, 1, 1);
  shadowMap.wrapS = THREE.ClampToEdgeWrapping;
  shadowMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    sandMap,
    sandBump,
    bridgeMap,
    bridgeBump,
    rockMap,
    oceanMap,
    boostPadMap,
    bannerMap,
    shadowMap,
    dispose: () => {
      sandMap.dispose();
      sandBump.dispose();
      bridgeMap.dispose();
      bridgeBump.dispose();
      rockMap.dispose();
      oceanMap.dispose();
      boostPadMap.dispose();
      bannerMap.dispose();
      shadowMap.dispose();
    },
  };
}
