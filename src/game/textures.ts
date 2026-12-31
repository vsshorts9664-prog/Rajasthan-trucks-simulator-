import * as THREE from 'three';

let maxAniso = 4;
const textureCache = new Map<string, THREE.CanvasTexture>();

export function configureTextureAnisotropy(renderer: THREE.WebGLRenderer): void {
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
}

function finalizeColorTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function getAsphaltRoadTexture(roadType: 'highway' | 'desert' | 'mountain' | 'rural'): THREE.CanvasTexture {
  const key = `road-${roadType}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const baseColor =
    roadType === 'desert' ? '#3d3732' : roadType === 'mountain' ? '#343638' : roadType === 'rural' ? '#4f463d' : '#2f3235';
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  // Aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 35 + Math.floor(Math.random() * 48);
    ctx.fillStyle = roadType === 'desert'
      ? `rgba(${v + 28}, ${v + 18}, ${v + 4}, 0.28)`
      : `rgba(${v}, ${v}, ${v}, 0.25)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle dusty shoulders
  const shoulderGradL = ctx.createLinearGradient(0, 0, 74, 0);
  shoulderGradL.addColorStop(0, roadType === 'mountain' ? 'rgba(130, 118, 96, 0.55)' : 'rgba(196, 152, 92, 0.65)');
  shoulderGradL.addColorStop(1, 'rgba(196, 152, 92, 0)');
  ctx.fillStyle = shoulderGradL;
  ctx.fillRect(0, 0, 74, 512);

  const shoulderGradR = ctx.createLinearGradient(512, 0, 438, 0);
  shoulderGradR.addColorStop(0, roadType === 'mountain' ? 'rgba(130, 118, 96, 0.55)' : 'rgba(196, 152, 92, 0.65)');
  shoulderGradR.addColorStop(1, 'rgba(196, 152, 92, 0)');
  ctx.fillStyle = shoulderGradR;
  ctx.fillRect(438, 0, 74, 512);

  // Subtle wheel tracks
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(118, 0, 48, 512);
  ctx.fillRect(346, 0, 48, 512);

  // Solid edge lines
  ctx.fillStyle = '#ede8dc';
  ctx.fillRect(38, 0, 9, 512);
  ctx.fillRect(465, 0, 9, 512);

  // Center dashed line (Indian NH amber-yellow or white)
  ctx.fillStyle = roadType === 'highway' ? '#f4b942' : '#e5dfd2';
  for (let y = 16; y < 512; y += 128) {
    ctx.fillRect(250, y, 12, 68);
  }

  const tex = finalizeColorTex(c, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}

export function getTerrainTexture(biome: string): THREE.CanvasTexture {
  const key = `terrain-${biome}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  if (biome === 'thar-desert') {
    ctx.fillStyle = '#d6a564';
    ctx.fillRect(0, 0, 512, 512);
    // Wind-blown sand ripples
    for (let y = 0; y < 512; y += 12) {
      ctx.strokeStyle = y % 24 === 0 ? 'rgba(248, 224, 178, 0.35)' : 'rgba(156, 102, 46, 0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const wy = y + Math.sin(x * 0.025 + y * 0.06) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  } else if (biome === 'aravalli-hills') {
    ctx.fillStyle = '#8b8356';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(104, 118, 66, 0.32)' : 'rgba(128, 104, 78, 0.28)';
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 512, 10 + Math.random() * 28, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (biome === 'eastern-plains' || biome === 'river-basin' || biome === 'hadoti-plateau') {
    ctx.fillStyle = '#7e9150';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(166, 148, 84, 0.25)' : 'rgba(72, 108, 48, 0.24)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 34 + Math.random() * 44, 18 + Math.random() * 32);
    }
  } else {
    // semi-arid
    ctx.fillStyle = '#c49f68';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(148, 132, 74, 0.24)' : 'rgba(176, 128, 72, 0.24)';
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 24, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fine grit
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.08)' : 'rgba(60,40,20,0.08)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const tex = finalizeColorTex(c, 16, 16);
  textureCache.set(key, tex);
  return tex;
}

export function getSandstoneTexture(tintHex: string): THREE.CanvasTexture {
  const key = `sandstone-${tintHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 256, 256);

  // Carved stone masonry blocks
  ctx.strokeStyle = 'rgba(42, 24, 14, 0.26)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    const offset = row % 2 === 0 ? 0 : 28;
    for (let x = offset; x < 256; x += 56) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,235,205,0.07)' : 'rgba(30,15,5,0.08)';
      ctx.fillRect(x, y, 56, 32);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 32);
      ctx.stroke();
    }
  }

  const tex = finalizeColorTex(c, 2, 2);
  textureCache.set(key, tex);
  return tex;
}

export function getIndianTruckBackArtTexture(): THREE.CanvasTexture {
  const key = 'truck-back-art-v2';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  // Rich marigold-ochre painted wood background
  const bg = ctx.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, '#f0a61f');
  bg.addColorStop(0.5, '#e28816');
  bg.addColorStop(1, '#c96f10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  // Subtle horizontal wood plank lines
  ctx.strokeStyle = 'rgba(72, 24, 6, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 48; y < 340; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Triple ornate Rajasthani border (maroon + emerald + gold)
  ctx.strokeStyle = '#6b0f1a';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 492, 364);
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 8;
  ctx.strokeRect(26, 26, 460, 332);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 440, 312);

  // Scalloped arch garlands across top
  for (let x = 58; x <= 454; x += 36) {
    ctx.fillStyle = (Math.floor(x / 36) % 2 === 0) ? '#dc2626' : '#0ea5e9';
    ctx.beginPath();
    ctx.arc(x, 42, 10, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(x, 44, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Painted floral marigold corner rosettes
  const corners = [
    [60, 66],
    [452, 66],
    [60, 290],
    [452, 290],
  ];
  for (const [cx, cy] of corners) {
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      ctx.fillStyle = p % 2 === 0 ? '#b91c1c' : '#1d4ed8';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // HORN [OK] PLEASE centerpiece
  ctx.textAlign = 'center';
  ctx.fillStyle = '#064e3b';
  ctx.font = 'bold 48px "Barlow Condensed", sans-serif';
  ctx.fillText('HORN', 124, 136);
  ctx.fillText('PLEASE', 388, 136);

  // Lotus OK medallion
  for (let p = 0; p < 12; p++) {
    const a = (p / 12) * Math.PI * 2;
    ctx.fillStyle = p % 2 === 0 ? '#dc2626' : '#0f766e';
    ctx.beginPath();
    ctx.ellipse(256 + Math.cos(a) * 44, 124 + Math.sin(a) * 44, 10, 6, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(256, 124, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#15803d';
  ctx.stroke();
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 46px "Barlow Condensed", sans-serif';
  ctx.fillText('OK', 256, 140);

  // Classic Hindi-English folk slogan banner
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(66, 178, 380, 40);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(66, 178, 380, 40);
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 26px "Barlow Condensed", sans-serif';
  ctx.fillText('WAIT FOR SIDE  ·  USE DIPPER AT NIGHT', 256, 206);

  // Bottom permit strip
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(46, 232, 420, 64);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(46, 232, 420, 64);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 31px "Barlow Condensed", sans-serif';
  ctx.fillText('ALL INDIA PERMIT · RAJASTHAN RJ-07', 256, 274);

  // Reflective red-white chevron hazard bar
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(36 + i * 31.4, 314, 32, 26);
  }

  const tex = finalizeColorTex(c, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

export function getRajasthaniSidePanelTexture(baseHex: string): THREE.CanvasTexture {
  const key = `truck-side-art-${baseHex}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Rich painted Rajasthani timber body panel
  ctx.fillStyle = '#8b1e1e';
  ctx.fillRect(0, 0, 1024, 256);

  // Upper marigold band & lower turquoise band
  ctx.fillStyle = '#ea8d14';
  ctx.fillRect(0, 14, 1024, 62);
  ctx.fillStyle = '#0d6e6e';
  ctx.fillRect(0, 180, 1024, 62);

  // Accent stripe using player's chosen paint color
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 76, 1024, 104);

  // Horizontal decorative gold & white trim lines
  ctx.fillStyle = '#fde047';
  ctx.fillRect(0, 12, 1024, 6);
  ctx.fillRect(0, 74, 1024, 5);
  ctx.fillRect(0, 177, 1024, 5);
  ctx.fillRect(0, 238, 1024, 6);

  // Vertical wooden ribs with painted diamond motifs
  for (let x = 0; x < 1024; x += 128) {
    ctx.fillStyle = 'rgba(36, 14, 6, 0.36)';
    ctx.fillRect(x, 0, 10, 256);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(x + 64, 192);
    ctx.lineTo(x + 82, 211);
    ctx.lineTo(x + 64, 230);
    ctx.lineTo(x + 46, 211);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(x + 64, 211, 6, 0, Math.PI * 2);
    ctx.fill();

    // Small marigold blossoms along upper strip
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(x + 64, 44, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(x + 64, 44, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Painted dark plaque for highway lettering
  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(212, 92, 600, 72);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 5;
  ctx.strokeRect(212, 92, 600, 72);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 46px "Barlow Condensed", sans-serif';
  ctx.fillText('RAJASTHAN EXPRESS · ALL INDIA', 512, 144);

  // Twin side lotus medallions
  for (const mx of [128, 896]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx, 128, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 24px "Barlow Condensed", sans-serif';
    ctx.fillText('RJ-07', mx, 136);
  }

  // Lower red-white hazard dashes
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(i * 32, 244, 32, 12);
  }

  const tex = finalizeColorTex(c, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

export function getRajasthaniSunVisorTexture(): THREE.CanvasTexture {
  const key = 'truck-sunvisor-art';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ea8d14';
  ctx.fillRect(0, 12, 512, 72);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 12, 496, 72);

  // Left & right emerald lotus medallions
  for (const cx of [48, 464]) {
    ctx.fillStyle = '#047857';
    ctx.beginPath();
    ctx.arc(cx, 48, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx, 48, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 34px "Barlow Condensed", sans-serif';
  ctx.fillText('SHUBH · ALL INDIA PERMIT · LABH', 256, 59);

  const tex = finalizeColorTex(c, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

export function getIndianNumberPlateTexture(plateText = 'RJ-07 GA-4821'): THREE.CanvasTexture {
  const key = `plate-${plateText}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 34, 64);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('IND', 17, 44);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 30px "Barlow Condensed", sans-serif';
  ctx.fillText(plateText, 146, 42);

  const tex = finalizeColorTex(c, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

export function getIndianMudflapTexture(): THREE.CanvasTexture {
  const key = 'truck-mudflap';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#171717';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 34px "Barlow Condensed", sans-serif';
  ctx.fillText('RJ-07', 64, 58);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(18, 82, 92, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px "Barlow Condensed", sans-serif';
  ctx.fillText('BIKANER', 64, 99);

  const tex = finalizeColorTex(c, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

export function getSignTexture(
  title: string,
  subtitle: string,
  bgColor = '#15803d',
  textColor = '#ffffff'
): THREE.CanvasTexture {
  const key = `sign-${title}-${subtitle}-${bgColor}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = textColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px "Barlow Condensed", sans-serif';
  ctx.fillText(title, 256, 86, 460);
  ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 142, 460);

  const tex = finalizeColorTex(c, 1, 1);
  textureCache.set(key, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact-shadow';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(10, 6, 4, 0.62)');
  grad.addColorStop(0.55, 'rgba(10, 6, 4, 0.28)');
  grad.addColorStop(1, 'rgba(10, 6, 4, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function disposeAllTextures(): void {
  textureCache.forEach((t) => t.dispose());
  textureCache.clear();
}
