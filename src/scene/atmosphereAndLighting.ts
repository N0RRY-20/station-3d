import gsap from 'gsap';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { QUALITY_PRESETS, WORLD } from '../core/config';
import { SeededRandom } from '../core/seededRandom';
import type { QualityLevel, ScenarioConfig } from '../core/types';

export interface AtmosphereHandle {
  composer: EffectComposer;
  applyScenario: (scenario: ScenarioConfig) => void;
  applyQuality: (quality: QualityLevel, width: number, height: number) => void;
  resize: (width: number, height: number) => void;
  update: (dt: number, elapsed: number) => void;
  render: () => void;
  dispose: () => void;
}

export function buildAtmosphereAndLighting(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
  initialQuality: QualityLevel,
  streetLampMaterial: THREE.MeshStandardMaterial,
): AtmosphereHandle {
  // Background & subtle depth fog
  scene.background = new THREE.Color('#090b0f');
  scene.fog = new THREE.FogExp2('#0c0e13', 0.015);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.14;
  pmrem.dispose();

  // 1. Studio Hemisphere Light
  const hemi = new THREE.HemisphereLight('#ffe5bd', '#1a202c', 0.72);
  hemi.name = 'StudioHemisphereLight';
  scene.add(hemi);

  // 2. Warm Key Directional Light (desk lamp & studio key)
  const keyLight = new THREE.DirectionalLight('#ffd79a', 1.85);
  keyLight.name = 'WarmKeyDirectionalLight';
  keyLight.position.set(-10.5, 13.5, 11.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 38;
  keyLight.shadow.camera.left = -13;
  keyLight.shadow.camera.right = 13;
  keyLight.shadow.camera.top = 13;
  keyLight.shadow.camera.bottom = -9;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  // 3. Dusk Window Rim Light (subtle cool moonlight rim from back-left window)
  const rimLight = new THREE.DirectionalLight('#7ea2d6', 0.55);
  rimLight.name = 'DuskWindowRimLight';
  rimLight.position.set(-14, 8, -8);
  scene.add(rimLight);

  // 4. Practical Warm Interior Lights inside PC Case
  const centralLight = new THREE.PointLight('#ffca78', 5.8, 12, 1.5);
  centralLight.name = 'SiliconCentralPracticalLight';
  centralLight.position.set(0.05, 1.75, -0.45);
  scene.add(centralLight);

  const junctionLight = new THREE.PointLight('#f5b462', 3.4, 8.5, 1.5);
  junctionLight.name = 'CopperJunctionPracticalLight';
  junctionLight.position.set(-1.6, 1.25, 2.55);
  scene.add(junctionLight);

  const memLight = new THREE.PointLight('#f5c06b', 3.2, 8.5, 1.5);
  memLight.name = 'MemoryGardensPracticalLight';
  memLight.position.set(4.1, 2.45, -3.55);
  scene.add(memLight);

  const cpuPoint = new THREE.PointLight('#f29e44', 3.5, 9.5, 1.4);
  cpuPoint.position.set(-0.35, 6.2, -3.6);
  scene.add(cpuPoint);

  // 5. Floating Golden Dust Motes inside PC Case
  const maxDust = 280;
  const rng = new SeededRandom(6161);
  const dustGeo = new THREE.BufferGeometry();
  const dustPositions = new Float32Array(maxDust * 3);
  const dustSeeds = new Float32Array(maxDust);

  for (let i = 0; i < maxDust; i++) {
    dustPositions[i * 3] = rng.range(WORLD.CASE_MIN_X + 0.5, WORLD.CASE_MAX_X - 0.5);
    dustPositions[i * 3 + 1] = rng.range(0.3, WORLD.CASE_MAX_Y - 0.8);
    dustPositions[i * 3 + 2] = rng.range(WORLD.CASE_MIN_Z + 0.6, WORLD.CASE_MAX_Z - 0.5);
    dustSeeds[i] = rng.range(0, Math.PI * 2);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));

  const dustMat = new THREE.PointsMaterial({
    color: '#f5cc7d',
    size: 0.055,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'InteriorGoldenDustMotes';
  scene.add(dustPoints);

  // 6. Post-processing Composer
  const width = renderer.domElement.clientWidth || window.innerWidth;
  const height = renderer.domElement.clientHeight || window.innerHeight;
  const composer = new EffectComposer(renderer);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.32, 0.5, 0.95);
  composer.addPass(bloomPass);

  const smaaPass = new SMAAPass(width, height);
  composer.addPass(smaaPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let currentInteriorMult = 1.0;

  const applyQuality = (quality: QualityLevel, w: number, h: number): void => {
    const cfg = QUALITY_PRESETS[quality];
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);

    bloomPass.enabled = cfg.bloomEnabled;
    smaaPass.enabled = cfg.smaaEnabled;
    dustGeo.setDrawRange(0, cfg.dustCount);
  };

  const applyScenario = (sc: ScenarioConfig): void => {
    currentInteriorMult = sc.interiorLightMultiplier;
    gsap.to(centralLight, { intensity: 5.8 * currentInteriorMult, duration: 0.9 });
    gsap.to(junctionLight, { intensity: 3.4 * currentInteriorMult, duration: 0.9 });
    gsap.to(memLight, { intensity: 3.2 * currentInteriorMult, duration: 0.9 });
    gsap.to(cpuPoint, {
      intensity: (2.0 + sc.cpuHeatIntensity * 5.2) * currentInteriorMult,
      duration: 0.9,
    });
    gsap.to(keyLight, { intensity: 1.85 * sc.deskLampIntensity, duration: 0.9 });
    gsap.to(hemi, {
      intensity: sc.id === 'night' ? 0.45 : sc.id === 'workload' ? 0.82 : 0.72,
      duration: 0.9,
    });
    gsap.to(streetLampMaterial, {
      emissiveIntensity: 1.15 * currentInteriorMult,
      duration: 0.9,
    });
  };

  applyQuality(initialQuality, width, height);

  return {
    composer,
    applyScenario,
    applyQuality,
    resize: (w: number, h: number) => {
      composer.setSize(w, h);
    },
    update: (dt: number, elapsed: number) => {
      const posAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < maxDust; i++) {
        let y = posAttr.getY(i) + dt * 0.085;
        let x = posAttr.getX(i) + Math.sin(elapsed * 0.4 + dustSeeds[i]) * dt * 0.04;
        if (y > WORLD.CASE_MAX_Y - 0.8) y = 0.35;
        if (x < WORLD.CASE_MIN_X + 0.4) x = WORLD.CASE_MAX_X - 0.6;
        if (x > WORLD.CASE_MAX_X - 0.4) x = WORLD.CASE_MIN_X + 0.6;
        posAttr.setXY(i, x, y);
      }
      posAttr.needsUpdate = true;
    },
    render: () => {
      composer.render();
    },
    dispose: () => {
      dustGeo.dispose();
      dustMat.dispose();
      envTarget.dispose();
      composer.dispose();
    },
  };
}
