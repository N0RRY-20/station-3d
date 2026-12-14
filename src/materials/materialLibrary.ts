import * as THREE from 'three';
import {
  createBallastTexture,
  createCpuIhsTexture,
  createMotherboardBackplaneTextures,
  createMotherboardDeckTextures,
  createNightWindowBokehTexture,
  createRamSkyscraperEmissiveTexture,
  createStripeHazardTexture,
  createWalnutDeskTexture,
} from './proceduralTextures';

export interface MaterialLibrary {
  walnutDesk: THREE.MeshStandardMaterial;
  deskMat: THREE.MeshStandardMaterial;
  obsidianChassis: THREE.MeshStandardMaterial;
  chassisInner: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  polishedBrass: THREE.MeshStandardMaterial;
  weatheredCopper: THREE.MeshStandardMaterial;
  railHeadSteel: THREE.MeshStandardMaterial;
  railWebDark: THREE.MeshStandardMaterial;
  sleeperWood: THREE.MeshStandardMaterial;
  ballastBed: THREE.MeshStandardMaterial;
  limestone: THREE.MeshStandardMaterial;
  darkGranite: THREE.MeshStandardMaterial;
  vaultWarmGlass: THREE.MeshPhysicalMaterial;
  temperedCaseGlass: THREE.MeshPhysicalMaterial;
  pcbBackplane: THREE.MeshStandardMaterial;
  pcbDeckFloor: THREE.MeshStandardMaterial;
  icEpoxy: THREE.MeshStandardMaterial;
  capacitorBody: THREE.MeshStandardMaterial;
  capacitorTop: THREE.MeshStandardMaterial;
  ramBody: THREE.MeshStandardMaterial;
  cpuIhs: THREE.MeshStandardMaterial;
  cpuHeatGlow: THREE.MeshStandardMaterial;
  warmWindowGlow: THREE.MeshStandardMaterial;
  warmLampBulb: THREE.MeshStandardMaterial;
  nightWindowBackdrop: THREE.MeshBasicMaterial;
  hazardStripe: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(): MaterialLibrary {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const walnut = createWalnutDeskTexture();
  trackTex(walnut.map);
  trackTex(walnut.roughnessMap);

  const backplane = createMotherboardBackplaneTextures();
  trackTex(backplane.map);
  trackTex(backplane.emissiveMap);

  const deck = createMotherboardDeckTextures();
  trackTex(deck.map);
  trackTex(deck.emissiveMap);

  const ramEmissive = trackTex(createRamSkyscraperEmissiveTexture());
  const cpuIhsTex = trackTex(createCpuIhsTexture());
  const nightBokehTex = trackTex(createNightWindowBokehTexture());
  const ballastTex = trackTex(createBallastTexture());
  const hazardTex = trackTex(createStripeHazardTexture());

  const walnutDesk = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnut.map,
      roughnessMap: walnut.roughnessMap,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );

  const deskMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#181b21',
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  const obsidianChassis = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#15181e',
      roughness: 0.44,
      metalness: 0.68,
    }),
  );

  const chassisInner = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#0e1116',
      roughness: 0.68,
      metalness: 0.35,
    }),
  );

  const brushedSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8f98a4',
      roughness: 0.34,
      metalness: 0.84,
    }),
  );

  const polishedBrass = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d9a44e',
      roughness: 0.26,
      metalness: 0.88,
    }),
  );

  const weatheredCopper = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c87344',
      roughness: 0.28,
      metalness: 0.86,
    }),
  );

  const railHeadSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d8dee6',
      roughness: 0.18,
      metalness: 0.94,
    }),
  );

  const railWebDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#4c433b',
      roughness: 0.56,
      metalness: 0.62,
    }),
  );

  const sleeperWood = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#3a291e',
      roughness: 0.86,
      metalness: 0.08,
    }),
  );

  const ballastBed = trackMat(
    new THREE.MeshStandardMaterial({
      map: ballastTex,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );

  const limestone = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8a7e6e',
      roughness: 0.82,
      metalness: 0.06,
    }),
  );

  const darkGranite = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2c3037',
      roughness: 0.72,
      metalness: 0.2,
    }),
  );

  const vaultWarmGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f8dca0',
      emissive: '#d69745',
      emissiveIntensity: 0.36,
      roughness: 0.2,
      metalness: 0.08,
      transmission: 0.35,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
    }),
  );

  const temperedCaseGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#b8c8dc',
      roughness: 0.06,
      metalness: 0.08,
      reflectivity: 0.9,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const pcbBackplane = trackMat(
    new THREE.MeshStandardMaterial({
      map: backplane.map,
      emissiveMap: backplane.emissiveMap,
      emissive: new THREE.Color('#ffbe68'),
      emissiveIntensity: 0.75,
      roughness: 0.48,
      metalness: 0.35,
    }),
  );

  const pcbDeckFloor = trackMat(
    new THREE.MeshStandardMaterial({
      map: deck.map,
      emissiveMap: deck.emissiveMap,
      emissive: new THREE.Color('#e8ab54'),
      emissiveIntensity: 0.45,
      roughness: 0.52,
      metalness: 0.25,
    }),
  );

  const icEpoxy = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1e25',
      roughness: 0.46,
      metalness: 0.24,
    }),
  );

  const capacitorBody = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#222831',
      roughness: 0.32,
      metalness: 0.65,
    }),
  );

  const capacitorTop = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a8b0ba',
      roughness: 0.25,
      metalness: 0.88,
    }),
  );

  const ramBody = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#17191f',
      emissiveMap: ramEmissive,
      emissive: new THREE.Color('#ffca6e'),
      emissiveIntensity: 1.15,
      roughness: 0.36,
      metalness: 0.68,
    }),
  );

  const cpuIhs = trackMat(
    new THREE.MeshStandardMaterial({
      map: cpuIhsTex,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );

  const cpuHeatGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f5b856',
      emissive: '#f5a536',
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.2,
    }),
  );

  const warmWindowGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffe29c',
      emissive: '#f4b857',
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.05,
    }),
  );

  const warmLampBulb = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fff1c9',
      emissive: '#ffcf73',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );

  const nightWindowBackdrop = trackMat(
    new THREE.MeshBasicMaterial({
      map: nightBokehTex,
    }),
  );

  const hazardStripe = trackMat(
    new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.45,
      metalness: 0.1,
    }),
  );

  return {
    walnutDesk,
    deskMat,
    obsidianChassis,
    chassisInner,
    brushedSteel,
    polishedBrass,
    weatheredCopper,
    railHeadSteel,
    railWebDark,
    sleeperWood,
    ballastBed,
    limestone,
    darkGranite,
    vaultWarmGlass,
    temperedCaseGlass,
    pcbBackplane,
    pcbDeckFloor,
    icEpoxy,
    capacitorBody,
    capacitorTop,
    ramBody,
    cpuIhs,
    cpuHeatGlow,
    warmWindowGlow,
    warmLampBulb,
    nightWindowBackdrop,
    hazardStripe,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
