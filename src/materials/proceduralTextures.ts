import * as THREE from 'three';
import { SeededRandom } from '../core/seededRandom';

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  return [canvas, ctx];
}

function makeTexture(
  canvas: HTMLCanvasElement,
  srgb = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createWalnutDeskTexture(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = createCanvas(1024, 512);
  const [rCanvas, rCtx] = createCanvas(1024, 512);
  const rng = new SeededRandom(9104);

  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, '#2a1810');
  grad.addColorStop(0.5, '#351f15');
  grad.addColorStop(1, '#25150e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  rCtx.fillStyle = '#9a9a9a';
  rCtx.fillRect(0, 0, 1024, 512);

  // Wood planks & rich walnut grain lines
  for (let i = 0; i < 420; i++) {
    const y = rng.range(0, 512);
    const h = rng.range(0.6, 3.2);
    const alpha = rng.range(0.06, 0.24);
    const dark = rng.next() > 0.35;
    ctx.strokeStyle = dark ? `rgba(14, 7, 4, ${alpha})` : `rgba(105, 62, 34, ${alpha * 0.7})`;
    ctx.lineWidth = h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    const wave = rng.range(4, 18);
    const freq = rng.range(0.004, 0.015);
    const phase = rng.range(0, Math.PI * 2);
    for (let x = 0; x <= 1024; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * freq + phase) * wave);
    }
    ctx.stroke();

    rCtx.strokeStyle = dark ? `rgba(190, 190, 190, ${alpha})` : `rgba(110, 110, 110, ${alpha})`;
    rCtx.lineWidth = h;
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 32) {
      rCtx.lineTo(x, y + Math.sin(x * freq + phase) * wave);
    }
    rCtx.stroke();
  }

  // Subtle plank seams
  ctx.strokeStyle = 'rgba(10, 5, 3, 0.45)';
  ctx.lineWidth = 1.5;
  for (let p = 1; p < 4; p++) {
    const py = (512 / 4) * p;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(1024, py);
    ctx.stroke();
  }

  return {
    map: makeTexture(canvas, true, 2, 1),
    roughnessMap: makeTexture(rCanvas, false, 2, 1),
  };
}

export function createMotherboardBackplaneTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = createCanvas(1024, 512);
  const [eCanvas, eCtx] = createCanvas(1024, 512);
  const rng = new SeededRandom(4207);

  ctx.fillStyle = '#0d1014';
  ctx.fillRect(0, 0, 1024, 512);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 1024, 512);

  // Faint substrate grid
  ctx.strokeStyle = 'rgba(217, 164, 78, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1024; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Copper/gold PCB bus traces radiating outward like a stylized ATX motherboard
  for (let i = 0; i < 160; i++) {
    const startX = rng.range(40, 980);
    const startY = rng.range(30, 480);
    const horizFirst = rng.next() > 0.45;
    const len1 = rng.range(40, 220) * (rng.next() > 0.5 ? 1 : -1);
    const diag = rng.range(24, 90) * (rng.next() > 0.5 ? 1 : -1);
    const len2 = rng.range(30, 150) * (rng.next() > 0.5 ? 1 : -1);

    const midX = horizFirst ? startX + len1 : startX;
    const midY = horizFirst ? startY : startY + len1;
    const diagX = midX + diag;
    const diagY = midY + (horizFirst ? Math.abs(diag) * 0.7 : diag * 0.7);
    const endX = horizFirst ? diagX + len2 : diagX;
    const endY = horizFirst ? diagY : diagY + len2;

    const isBright = rng.next() > 0.42;
    const lw = rng.range(1.2, 2.8);

    ctx.strokeStyle = isBright ? 'rgba(214, 154, 72, 0.65)' : 'rgba(135, 92, 46, 0.42)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(midX, midY);
    ctx.lineTo(diagX, diagY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    if (isBright) {
      eCtx.strokeStyle = rng.next() > 0.35 ? 'rgba(218, 152, 68, 0.55)' : 'rgba(245, 195, 108, 0.75)';
      eCtx.lineWidth = lw * 0.85;
      eCtx.beginPath();
      eCtx.moveTo(startX, startY);
      eCtx.lineTo(midX, midY);
      eCtx.lineTo(diagX, diagY);
      eCtx.lineTo(endX, endY);
      eCtx.stroke();
    }

    // Via pads at ends
    ctx.fillStyle = '#d9a44e';
    ctx.beginPath();
    ctx.arc(startX, startY, 2.2, 0, Math.PI * 2);
    ctx.arc(endX, endY, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // SMD pads and silkscreen markings
  for (let i = 0; i < 65; i++) {
    const sx = rng.range(40, 960);
    const sy = rng.range(40, 470);
    const w = rng.range(10, 32);
    const h = rng.range(8, 22);
    ctx.fillStyle = '#151920';
    ctx.strokeStyle = 'rgba(235, 208, 140, 0.32)';
    ctx.lineWidth = 1;
    ctx.fillRect(sx, sy, w, h);
    ctx.strokeRect(sx, sy, w, h);
  }

  ctx.fillStyle = 'rgba(235, 208, 140, 0.6)';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('MAINBOARD BACKPLANE // ATX-S4', 36, 486);
  ctx.fillText('BUS TRANSCEIVER  REV 4.2', 750, 486);

  return {
    map: makeTexture(canvas, true, 1, 1),
    emissiveMap: makeTexture(eCanvas, true, 1, 1),
  };
}

export function createMotherboardDeckTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = createCanvas(1024, 640);
  const [eCanvas, eCtx] = createCanvas(1024, 640);
  const rng = new SeededRandom(7331);

  ctx.fillStyle = '#101815';
  ctx.fillRect(0, 0, 1024, 640);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 1024, 640);

  // Subtle circuit tile grid
  ctx.strokeStyle = 'rgba(92, 138, 112, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1024; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 640);
    ctx.stroke();
  }
  for (let y = 0; y < 640; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Fine copper & gold traces across the motherboard deck
  for (let i = 0; i < 180; i++) {
    const x0 = rng.range(30, 994);
    const y0 = rng.range(30, 610);
    const seg1 = rng.range(35, 160) * (rng.next() > 0.5 ? 1 : -1);
    const seg2 = rng.range(25, 110) * (rng.next() > 0.5 ? 1 : -1);
    const glow = rng.next() > 0.55;

    ctx.strokeStyle = glow ? 'rgba(217, 164, 78, 0.48)' : 'rgba(128, 166, 140, 0.24)';
    ctx.lineWidth = rng.range(1.0, 2.2);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + seg1, y0);
    ctx.lineTo(x0 + seg1 + Math.abs(seg2) * 0.4, y0 + seg2);
    ctx.stroke();

    if (glow) {
      eCtx.strokeStyle = 'rgba(222, 165, 76, 0.35)';
      eCtx.lineWidth = 1.4;
      eCtx.beginPath();
      eCtx.moveTo(x0, y0);
      eCtx.lineTo(x0 + seg1, y0);
      eCtx.lineTo(x0 + seg1 + Math.abs(seg2) * 0.4, y0 + seg2);
      eCtx.stroke();
    }
  }

  // Gold solder pads and labels
  for (let i = 0; i < 90; i++) {
    const px = rng.range(32, 990);
    const py = rng.range(32, 608);
    ctx.fillStyle = '#cf9e4a';
    ctx.beginPath();
    ctx.arc(px, py, rng.range(1.6, 3.2), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(235, 208, 140, 0.58)';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('SILICON EXPRESS // DECK REV 4.2', 28, 612);
  ctx.fillText('TIMING BUFFER U34', 760, 612);

  return {
    map: makeTexture(canvas, true, 1, 1),
    emissiveMap: makeTexture(eCanvas, true, 1, 1),
  };
}

export function createRamSkyscraperEmissiveTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 512);
  const rng = new SeededRandom(5512);

  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, 128, 512);

  // Skyscraper window grid
  const cols = 6;
  const rows = 36;
  const cellW = 128 / cols;
  const cellH = 512 / rows;

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = rng.next() > 0.28;
      if (!lit) continue;
      const warmth = rng.next();
      ctx.fillStyle =
        warmth > 0.65
          ? 'rgba(255, 226, 152, 0.96)'
          : warmth > 0.25
          ? 'rgba(235, 184, 88, 0.85)'
          : 'rgba(196, 124, 58, 0.7)';
      ctx.fillRect(c * cellW + 4, r * cellH + 3, cellW - 8, cellH - 6);
    }
  }

  return makeTexture(canvas, true, 1, 1);
}

export function createCpuIhsTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  const rng = new SeededRandom(8844);

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#626973');
  grad.addColorStop(0.5, '#7c848f');
  grad.addColorStop(1, '#585f68');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Brushed metal horizontal lines
  for (let i = 0; i < 650; i++) {
    const y = rng.range(0, 512);
    ctx.strokeStyle = rng.next() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 226, 160, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.fillStyle = 'rgba(25, 28, 34, 0.78)';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('SILICON CORE', 256, 190);
  ctx.font = 'bold 46px monospace';
  ctx.fillText('SX-9900X', 256, 256);
  ctx.font = '600 22px monospace';
  ctx.fillText('CORE   2629B', 256, 315);
  ctx.font = '500 18px monospace';
  ctx.fillText('SOCKET LGA-1700', 256, 365);

  return makeTexture(canvas, true, 1, 1);
}

export function createNightWindowBokehTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  const rng = new SeededRandom(1209);

  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#070b14');
  sky.addColorStop(0.6, '#0d1320');
  sky.addColorStop(1, '#181412');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle stars
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(220, 230, 255, ${rng.range(0.15, 0.55)})`;
    ctx.beginPath();
    ctx.arc(rng.range(0, 512), rng.range(0, 260), rng.range(0.6, 1.4), 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant dark city skyline silhouettes
  ctx.fillStyle = '#07090e';
  let x = 0;
  while (x < 512) {
    const bw = rng.range(26, 58);
    const bh = rng.range(70, 195);
    ctx.fillRect(x, 512 - bh, bw + 2, bh);
    x += bw;
  }

  // Warm golden city bokeh lights
  for (let i = 0; i < 42; i++) {
    const bx = rng.range(18, 494);
    const by = rng.range(240, 490);
    const br = rng.range(10, 34);
    const rad = ctx.createRadialGradient(bx, by, 1, bx, by, br);
    const hue = rng.next() > 0.3 ? '248, 185, 88' : '255, 224, 150';
    rad.addColorStop(0, `rgba(${hue}, ${rng.range(0.35, 0.72)})`);
    rad.addColorStop(0.55, `rgba(${hue}, 0.18)`);
    rad.addColorStop(1, `rgba(${hue}, 0)`);
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  return makeTexture(canvas, true, 1, 1);
}

export function createStationSignTexture(title: string, subtitle?: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 128);

  ctx.fillStyle = '#11141a';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#d9a44e';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.strokeStyle = 'rgba(235, 208, 140, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 480, 96);

  ctx.fillStyle = '#f5d996';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = subtitle ? 'bold 34px Georgia, serif' : 'bold 38px Georgia, serif';
  ctx.fillText(title, 256, subtitle ? 52 : 64);

  if (subtitle) {
    ctx.fillStyle = 'rgba(235, 208, 140, 0.78)';
    ctx.font = '600 18px monospace';
    ctx.fillText(subtitle, 256, 92);
  }

  return makeTexture(canvas, true, 1, 1);
}

export function createBallastTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  const rng = new SeededRandom(3141);

  ctx.fillStyle = '#1d1c1b';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
    const x = rng.range(0, 256);
    const y = rng.range(0, 256);
    const r = rng.range(1.0, 2.8);
    const v = rng.int(22, 68);
    ctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 2})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return makeTexture(canvas, true, 8, 1);
}

export function createStripeHazardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 64);
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#d43d3d';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x - 16, 64);
    ctx.lineTo(x - 40, 64);
    ctx.closePath();
    ctx.fill();
  }
  return makeTexture(canvas, true, 2, 1);
}
