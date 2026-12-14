import * as THREE from 'three';
import { SoundEngine } from './audio/soundEngine';
import { CameraController } from './camera/cameraController';
import { QUALITY_PRESETS } from './core/config';
import type { CinemaFrameMode, QualityLevel, ScenarioId } from './core/types';
import { InteractionManager } from './interaction/interactionManager';
import { createMaterialLibrary } from './materials/materialLibrary';
import { buildAtmosphereAndLighting } from './scene/atmosphereAndLighting';
import { buildCityAndStations } from './scene/cityAndStations';
import { buildComputerCase } from './scene/computerCase';
import { buildCrowdSystem } from './scene/crowdSystem';
import { buildDeskEnvironment } from './scene/deskEnvironment';
import { buildHardwareMonuments } from './scene/hardwareMonuments';
import { buildRailwayVisuals } from './scene/railwayBuilder';
import { buildStreetRobots } from './scene/streetRobots';
import { buildTrainVisuals } from './scene/trainVisuals';
import { SimulationEngine } from './simulation/simulationEngine';
import { TrackNetwork } from './simulation/trackNetwork';
import { HudController } from './ui/hudController';
import './styles/main.css';

function bootstrap(): void {
  const canvasHost = document.getElementById('canvas-host');
  const uiRoot = document.getElementById('ui-root');
  const bootOverlay = document.getElementById('boot-overlay');
  const bootStatus = document.getElementById('boot-status');
  const bootDismiss = document.getElementById('boot-dismiss');

  if (!canvasHost || !uiRoot) {
    throw new Error('Missing #canvas-host or #ui-root container');
  }

  let currentQuality: QualityLevel = 'medium';

  if (bootStatus) {
    bootStatus.textContent = 'Constructing procedural silicon diorama…';
  }

  // 1. Renderer & Scene
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.name = 'SiliconExpressWorldScene';

  const camera = new THREE.PerspectiveCamera(
    38,
    (canvasHost.clientWidth || window.innerWidth) /
      Math.max(1, canvasHost.clientHeight || window.innerHeight),
    0.15,
    120,
  );

  // 2. Core Simulation & Audio
  const network = new TrackNetwork();
  const sound = new SoundEngine();
  const sim = new SimulationEngine(network);
  const mats = createMaterialLibrary();

  // 3. Build 3D World
  const desk = buildDeskEnvironment(mats);
  const pcCase = buildComputerCase(mats);
  const hardware = buildHardwareMonuments(mats);
  const railway = buildRailwayVisuals(network, sim, mats);
  const city = buildCityAndStations(network, mats);
  const streetRobots = buildStreetRobots(mats);
  const trains = buildTrainVisuals(sim, mats);
  const crowd = buildCrowdSystem(sim);

  scene.add(
    desk.group,
    pcCase.group,
    hardware.group,
    railway.group,
    city.group,
    streetRobots.group,
    trains.group,
    crowd.group,
  );

  const atmosphere = buildAtmosphereAndLighting(
    scene,
    camera,
    renderer,
    currentQuality,
    city.streetLampMaterial,
  );

  // 4. Camera, Interaction & HUD
  const camCtrl = new CameraController(camera, renderer.domElement, sim);
  camCtrl.setImmediatePreset('overview');

  const interactables = [
    ...streetRobots.interactables,
    ...trains.interactables,
    ...railway.interactables,
    ...city.interactables,
    ...hardware.interactables,
  ];

  let hud!: HudController;

  const interaction = new InteractionManager(
    scene,
    camera,
    renderer.domElement,
    interactables,
    {
      onPointerNdc: (nx, ny) => streetRobots.setPointerNdc(nx, ny),
      onHover: (ref, x, y) => {
        streetRobots.setHoveredRobot(ref?.kind === 'robot' ? ref.id : null);
        hud.showTooltip(ref, x, y);
      },
      onSelect: (ref) => {
        hud.select(ref);
      },
    },
  );

  const focusOnRobot = (robotId: string, immediate = false): void => {
    const pos = streetRobots.getRobotWorldPos(robotId);
    if (!pos) return;
    const camPos: [number, number, number] = [pos[0] + 0.35, pos[1] + 0.56, pos[2] + 1.55];
    const target: [number, number, number] = [pos[0], pos[1] + 0.24, pos[2]];
    if (immediate) {
      camera.position.set(...camPos);
      camCtrl.controls.target.set(...target);
      camera.fov = 34;
      camera.updateProjectionMatrix();
      camCtrl.controls.update();
    } else {
      camCtrl.focusPoint(camPos, target, 34, 1.1);
    }
  };

  hud = new HudController(
    uiRoot,
    sim,
    camCtrl,
    sound,
    {
      onScenarioChange: (id: ScenarioId) => {
        sim.setScenario(id);
        atmosphere.applyScenario(sim.getScenario());
      },
      onQualityChange: (q: QualityLevel) => {
        currentQuality = q;
        const w = canvasHost.clientWidth || window.innerWidth;
        const h = canvasHost.clientHeight || window.innerHeight;
        atmosphere.applyQuality(q, w, h);
      },
      onToggleGlass: () => {
        pcCase.setGlassOpen(!pcCase.isGlassOpen);
      },
      onReset: () => {
        sim.resetSimulation();
        camCtrl.goToPreset('overview', 1.1);
        hud.select(null);
        interaction.setSelected(null);
      },
      onCapturePng: () => {
        try {
          atmosphere.render();
          const dataUrl = renderer.domElement.toDataURL('image/png');
          const link = document.createElement('a');
          link.download = `silicon-express-${Date.now()}.png`;
          link.href = dataUrl;
          link.click();
        } catch {
          hud.pushToast('Unable to export PNG from WebGL canvas.', 'warning');
        }
      },
      onCinemaFrameChange: (mode: CinemaFrameMode) => {
        canvasHost.classList.remove('se-frame-16x9', 'se-frame-9x16');
        if (mode === '16x9') canvasHost.classList.add('se-frame-16x9');
        if (mode === '9x16') canvasHost.classList.add('se-frame-9x16');
        requestAnimationFrame(() => handleResize());
      },
      onFocusRobot: (robotId: string) => focusOnRobot(robotId, false),
    },
    streetRobots,
  );

  // Wire cross-system callbacks
  sim.setCallbacks({
    onHorn: () => sound.playHorn(),
    onSwitchThrow: () => sound.playSwitchClack(),
    onCrossingBell: () => sound.playCrossingBell(),
    onToast: (msg, tone) => hud.pushToast(msg, tone),
  });

  camCtrl.controls.addEventListener('change', () => {
    hud.syncCameraPreset(camCtrl.activePreset);
  });

  // Patch camera callbacks cleanly
  const camOriginalGoTo = camCtrl.goToPreset.bind(camCtrl);
  camCtrl.goToPreset = (id, dur) => {
    camOriginalGoTo(id, dur);
    hud.syncCameraPreset(camCtrl.activePreset);
  };
  const camOrigStartIntro = camCtrl.startIntro.bind(camCtrl);
  camCtrl.startIntro = () => {
    camOrigStartIntro();
    hud.syncIntroState(true);
  };
  const camOrigSkipIntro = camCtrl.skipIntro.bind(camCtrl);
  camCtrl.skipIntro = () => {
    camOrigSkipIntro();
    hud.syncIntroState(false);
  };

  // Watch intro & showcase completion inside loop
  const handleResize = (): void => {
    const w = Math.max(1, canvasHost.clientWidth || window.innerWidth);
    const h = Math.max(1, canvasHost.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    atmosphere.applyQuality(currentQuality, w, h);
  };
  window.addEventListener('resize', handleResize);

  // Render initial frame & hide boot overlay
  sim.update(0.016);
  trains.update(sim);
  streetRobots.update(0, 0.016, 0.016, false);
  crowd.update(sim, 0.016, 0, QUALITY_PRESETS[currentQuality].crowdScale);
  atmosphere.applyScenario(sim.getScenario());

  const urlParams = new URLSearchParams(window.location.search);
  const focusRobotParam = urlParams.get('focusRobot');
  if (focusRobotParam) {
    const bot = streetRobots.getRobotById(focusRobotParam);
    if (bot) {
      hud.togglePause();
      focusOnRobot(bot.id, true);
      hud.select({
        kind: 'robot',
        id: bot.id,
        title: bot.name,
        subtitle: `${bot.district} • NORRY 3D Robot`,
        object: streetRobots.getRobotObject(bot.id),
      });
    }
  }

  window.addEventListener('beforeunload', () => {
    streetRobots.dispose();
    atmosphere.dispose();
    mats.dispose();
  });

  atmosphere.render();

  const hideBoot = (): void => {
    if (bootOverlay) bootOverlay.classList.add('is-hidden');
  };
  bootDismiss?.addEventListener('click', hideBoot);
  window.setTimeout(hideBoot, 450);

  // Main Animation Loop
  let lastTime = performance.now();
  let elapsed = 0;
  let frameCounter = 0;
  let fpsAccum = 0;
  let currentFps = 60;
  let telemetryTimer = 0;

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += rawDt;

    frameCounter++;
    fpsAccum += rawDt;
    if (fpsAccum >= 0.5) {
      currentFps = Math.round(frameCounter / fpsAccum);
      frameCounter = 0;
      fpsAccum = 0;
    }

    const sc = sim.getScenario();

    sim.update(rawDt);
    trains.update(sim);
    railway.update(sim, elapsed);
    streetRobots.update(elapsed, rawDt, sim.paused ? 0 : rawDt * sim.timeScale, sim.paused);
    crowd.update(
      sim,
      sim.paused ? 0 : rawDt * sim.timeScale,
      elapsed,
      QUALITY_PRESETS[currentQuality].crowdScale,
    );
    pcCase.update(rawDt, sc.fanRpmMultiplier);
    desk.update(rawDt, elapsed, sc.deskLampIntensity);
    hardware.update(elapsed, sc.ramPulseSpeed, sc.cpuHeatIntensity);
    atmosphere.update(rawDt, elapsed);
    camCtrl.update(rawDt);
    interaction.update(elapsed);

    // Sync sound dynamics
    let speedSum = 0;
    for (const t of sim.trains.values()) speedSum += t.speed;
    sound.update(speedSum / Math.max(1, sim.trains.size), sc.fanRpmMultiplier, sim.paused);

    hud.syncIntroState(camCtrl.introPlaying);
    hud.syncShowcaseState(camCtrl.showcasePlaying);
    hud.syncCameraPreset(camCtrl.activePreset);

    telemetryTimer += rawDt;
    if (telemetryTimer >= 0.25) {
      telemetryTimer = 0;
      hud.updateTelemetry({
        fps: currentFps,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        activeTrains: sim.trains.size,
        activeCitizens: crowd.getActiveCount(),
        quality: currentQuality,
      });
    }

    atmosphere.render();
  };

  requestAnimationFrame(animate);
}

window.addEventListener('DOMContentLoaded', bootstrap);
