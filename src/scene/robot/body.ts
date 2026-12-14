import * as THREE from 'three';
import { ROBOT_BALL_RADIUS } from './types';

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CeramicTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function createSpeckledCeramicTextures(speckleStrength: number): CeramicTexturePair {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');

  if (!colorCtx || !bumpCtx) {
    throw new Error('Gagal membuat konteks 2D untuk tekstur keramik.');
  }

  colorCtx.fillStyle = '#F8FAFC';
  colorCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = '#d4d4d4';
  bumpCtx.fillRect(0, 0, size, size);

  const clampedStrength = THREE.MathUtils.clamp(speckleStrength, 0, 1);
  if (clampedStrength > 0.01) {
    const rand = createMulberry32(20261201);
    const palette = ['#4B5563', '#64748B', '#374151', '#7C8594', '#94A3B8'];
    const totalSpeckles = Math.round(1800 + 3800 * clampedStrength);

    for (let i = 0; i < totalSpeckles; i++) {
      const u = rand();
      const v = 0.04 + rand() * 0.92;
      const x = u * size;
      const y = v * size;
      const isAccentSpeck = rand() < 0.2;
      const radius = isAccentSpeck ? 2.1 + rand() * 1.6 : 1.1 + rand() * 1.4;
      const poleStretch = 1 / Math.max(0.28, Math.sin(v * Math.PI));
      const rx = radius * poleStretch;
      const ry = radius;
      const alpha = Math.min(1, (0.48 + rand() * 0.48) * clampedStrength);

      colorCtx.save();
      colorCtx.globalAlpha = alpha;
      colorCtx.fillStyle = palette[Math.floor(rand() * palette.length)];
      colorCtx.beginPath();
      colorCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      colorCtx.fill();
      colorCtx.restore();

      bumpCtx.save();
      bumpCtx.globalAlpha = alpha * 0.85;
      bumpCtx.fillStyle = '#606060';
      bumpCtx.beginPath();
      bumpCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      bumpCtx.fill();
      bumpCtx.restore();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createBaseAoTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal membuat konteks 2D untuk bayangan dasar.');
  }

  const center = size / 2;
  const grad = ctx.createRadialGradient(center, center, 4, center, center, center * 0.95);
  grad.addColorStop(0, 'rgba(55, 65, 81, 0.45)');
  grad.addColorStop(0.42, 'rgba(75, 85, 99, 0.24)');
  grad.addColorStop(1, 'rgba(75, 85, 99, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export interface RobotBodyPart {
  ballPivot: THREE.Group;
  bodyMesh: THREE.Mesh;
  baseAoMesh: THREE.Mesh;
  setSpeckleStrength: (strength: number) => void;
  dispose: () => void;
}

/** Membuat bagian badan bola keramik robot yang berputar serta bayangan lantai di bawahnya. */
export function createRobotBody(initialSpeckleStrength: number): RobotBodyPart {
  const ballPivot = new THREE.Group();
  ballPivot.position.set(0, ROBOT_BALL_RADIUS, 0);

  const bodyGeometry = new THREE.SphereGeometry(ROBOT_BALL_RADIUS, 64, 48);
  let ceramicTextures = createSpeckledCeramicTextures(initialSpeckleStrength);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    map: ceramicTextures.map,
    bumpMap: ceramicTextures.bumpMap,
    bumpScale: 0.015,
    roughness: 0.72,
    metalness: 0.03,
  });

  const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  ballPivot.add(bodyMesh);

  const baseAoTexture = createBaseAoTexture();
  const baseAoGeometry = new THREE.PlaneGeometry(1.12, 1.12);
  const baseAoMaterial = new THREE.MeshBasicMaterial({
    map: baseAoTexture,
    transparent: true,
    depthWrite: false,
  });
  const baseAoMesh = new THREE.Mesh(baseAoGeometry, baseAoMaterial);
  baseAoMesh.rotation.x = -Math.PI / 2;
  baseAoMesh.position.y = 0.004;

  function setSpeckleStrength(strength: number): void {
    const nextTextures = createSpeckledCeramicTextures(strength);
    const prevTextures = ceramicTextures;
    ceramicTextures = nextTextures;

    bodyMaterial.map = nextTextures.map;
    bodyMaterial.bumpMap = nextTextures.bumpMap;
    bodyMaterial.needsUpdate = true;

    prevTextures.map.dispose();
    prevTextures.bumpMap.dispose();
  }

  function dispose(): void {
    bodyGeometry.dispose();
    bodyMaterial.dispose();
    ceramicTextures.map.dispose();
    ceramicTextures.bumpMap.dispose();
    baseAoGeometry.dispose();
    baseAoMaterial.dispose();
    baseAoTexture.dispose();
  }

  return {
    ballPivot,
    bodyMesh,
    baseAoMesh,
    setSpeckleStrength,
    dispose,
  };
}
