import gsap from 'gsap';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CAMERA_PRESETS } from '../core/config';
import type { CameraPresetId } from '../core/types';
import type { SimulationEngine } from '../simulation/simulationEngine';

export type CameraMode = 'free' | 'follow' | 'driver';

export interface CameraControllerCallbacks {
  onPresetChange?: (preset: CameraPresetId) => void;
  onModeChange?: (mode: CameraMode, followTrainId: string | null) => void;
  onIntroStateChange?: (playing: boolean) => void;
  onShowcaseStateChange?: (playing: boolean) => void;
  onToast?: (message: string, tone?: 'info' | 'warning' | 'success') => void;
}

export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private sim: SimulationEngine;
  private callbacks: CameraControllerCallbacks;

  activePreset: CameraPresetId = 'overview';
  mode: CameraMode = 'free';
  followTrainId: string | null = null;
  introPlaying = false;
  directorPlaying = false;
  showcasePlaying = false;

  private directorTimer = 0;
  private directorIndex = 0;
  private showcaseTimeouts: number[] = [];
  private activeTween: gsap.core.Tween | null = null;
  private tmpPos = new THREE.Vector3();
  private tmpFwd = new THREE.Vector3();
  private tmpDesiredPos = new THREE.Vector3();
  private tmpDesiredTarget = new THREE.Vector3();

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    sim: SimulationEngine,
    callbacks: CameraControllerCallbacks = {},
  ) {
    this.camera = camera;
    this.sim = sim;
    this.callbacks = callbacks;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.1;
    this.controls.maxDistance = 28;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = 1.48;
    this.controls.target.set(...CAMERA_PRESETS.overview.target);

    this.controls.addEventListener('start', () => {
      if (this.introPlaying) this.skipIntro();
      if (this.directorPlaying) this.stopDirector();
      if (this.showcasePlaying) this.stopShowcase();
      if (this.mode !== 'free') {
        this.mode = 'free';
        this.followTrainId = null;
        this.callbacks.onModeChange?.('free', null);
      }
    });
  }

  setImmediatePreset(id: CameraPresetId): void {
    const p = CAMERA_PRESETS[id];
    this.camera.position.set(...p.position);
    this.controls.target.set(...p.target);
    this.camera.fov = p.fov;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.activePreset = id;
    this.callbacks.onPresetChange?.(id);
  }

  goToPreset(id: CameraPresetId, duration = 1.35): void {
    if (id === 'director') {
      this.startDirector();
      return;
    }
    this.stopDirector();
    this.stopFollow();
    this.activePreset = id;
    this.callbacks.onPresetChange?.(id);
    this.tweenTo(CAMERA_PRESETS[id].position, CAMERA_PRESETS[id].target, CAMERA_PRESETS[id].fov, duration);
  }

  focusPoint(position: [number, number, number], target: [number, number, number], fov = 36, duration = 1.1): void {
    this.stopDirector();
    this.stopFollow();
    this.tweenTo(position, target, fov, duration);
  }

  private tweenTo(
    pos: [number, number, number],
    target: [number, number, number],
    fov: number,
    duration: number,
  ): void {
    this.activeTween?.kill();
    const state = {
      px: this.camera.position.x,
      py: this.camera.position.y,
      pz: this.camera.position.z,
      tx: this.controls.target.x,
      ty: this.controls.target.y,
      tz: this.controls.target.z,
      fov: this.camera.fov,
    };

    this.activeTween = gsap.to(state, {
      px: pos[0],
      py: pos[1],
      pz: pos[2],
      tx: target[0],
      ty: target[1],
      tz: target[2],
      fov,
      duration,
      ease: 'power2.inOut',
      onUpdate: () => {
        this.camera.position.set(state.px, state.py, state.pz);
        this.controls.target.set(state.tx, state.ty, state.tz);
        if (Math.abs(this.camera.fov - state.fov) > 0.01) {
          this.camera.fov = state.fov;
          this.camera.updateProjectionMatrix();
        }
      },
    });
  }

  startIntro(): void {
    this.stopDirector();
    this.stopShowcase();
    this.stopFollow();
    this.introPlaying = true;
    this.callbacks.onIntroStateChange?.(true);
    this.setImmediatePreset('exterior');
    this.activePreset = 'overview';
    this.callbacks.onPresetChange?.('overview');

    this.activeTween?.kill();
    const ext = CAMERA_PRESETS.exterior;
    const ov = CAMERA_PRESETS.overview;
    const state = {
      px: ext.position[0],
      py: ext.position[1],
      pz: ext.position[2],
      tx: ext.target[0],
      ty: ext.target[1],
      tz: ext.target[2],
      fov: ext.fov,
    };

    this.activeTween = gsap.to(state, {
      px: ov.position[0],
      py: ov.position[1],
      pz: ov.position[2],
      tx: ov.target[0],
      ty: ov.target[1],
      tz: ov.target[2],
      fov: ov.fov,
      duration: 6.2,
      ease: 'power2.inOut',
      onUpdate: () => {
        this.camera.position.set(state.px, state.py, state.pz);
        this.controls.target.set(state.tx, state.ty, state.tz);
        this.camera.fov = state.fov;
        this.camera.updateProjectionMatrix();
      },
      onComplete: () => {
        this.introPlaying = false;
        this.callbacks.onIntroStateChange?.(false);
      },
    });
  }

  skipIntro(): void {
    if (!this.introPlaying) return;
    this.introPlaying = false;
    this.activeTween?.kill();
    this.goToPreset('overview', 0.85);
    this.callbacks.onIntroStateChange?.(false);
  }

  startDirector(): void {
    this.stopShowcase();
    this.stopFollow();
    this.directorPlaying = true;
    this.directorTimer = 0;
    this.directorIndex = 0;
    this.activePreset = 'director';
    this.callbacks.onPresetChange?.('director');
    const sequence: CameraPresetId[] = [
      'overview',
      'signature_macro',
      'macro_junction',
      'crossing',
      'central_station',
      'exterior',
    ];
    const first = CAMERA_PRESETS[sequence[0]];
    this.tweenTo(first.position, first.target, first.fov, 1.4);
  }

  stopDirector(): void {
    this.directorPlaying = false;
  }

  setFollowTrain(trainId: string, mode: 'follow' | 'driver'): void {
    this.stopDirector();
    this.activeTween?.kill();
    this.mode = mode;
    this.followTrainId = trainId;
    this.callbacks.onModeChange?.(mode, trainId);
  }

  stopFollow(): void {
    if (this.mode !== 'free') {
      this.mode = 'free';
      this.followTrainId = null;
      this.callbacks.onModeChange?.('free', null);
    }
  }

  startShowcase(): void {
    this.stopShowcase();
    this.stopDirector();
    this.stopFollow();
    this.showcasePlaying = true;
    this.callbacks.onShowcaseStateChange?.(true);
    this.callbacks.onToast?.('Deterministic showcase sequence started.', 'info');

    const schedule = (ms: number, fn: () => void): void => {
      const id = window.setTimeout(() => {
        if (this.showcasePlaying) fn();
      }, ms);
      this.showcaseTimeouts.push(id);
    };

    // Beat 1: Chassis Exterior
    this.goToPreset('exterior', 1.2);
    this.callbacks.onToast?.('Showcase 1/8 — Desktop Chassis Exterior', 'info');

    schedule(3800, () => {
      this.goToPreset('macro_junction', 1.4);
      this.sim.throwSwitch('SW-1', 'diverge');
      this.callbacks.onToast?.('Showcase 2/8 — Copper Junction Turnout', 'info');
    });

    schedule(7600, () => {
      this.goToPreset('crossing', 1.2);
      this.sim.setSignalOverride('SIG_CR1_WEST', 'hold_red');
      this.callbacks.onToast?.('Showcase 3/8 — Holding Signal SIG_CR1_WEST Red', 'warning');
    });

    schedule(10600, () => {
      this.callbacks.onToast?.('Showcase 4/8 — Train Halting Before Hero Crossing', 'info');
    });

    schedule(13400, () => {
      this.sim.requestCrossing('CR-1');
      this.callbacks.onToast?.('Showcase 5/8 — Opening Pedestrian Crossing CR-1', 'info');
    });

    schedule(16600, () => {
      this.callbacks.onToast?.('Showcase 6/8 — Miniature Citizens Crossing Safely', 'success');
    });

    schedule(20400, () => {
      this.sim.setSignalOverride('SIG_CR1_WEST', 'auto');
      this.sim.throwSwitch('SW-1', 'main');
      this.setFollowTrain('TRN-02', 'follow');
      this.callbacks.onToast?.('Showcase 7/8 — Restoring Auto Signals & Train Chase', 'info');
    });

    schedule(25600, () => {
      this.stopFollow();
      this.goToPreset('overview', 1.5);
      this.callbacks.onToast?.('Showcase 8/8 — Silicon Express Grand Overview', 'success');
    });

    schedule(28500, () => {
      this.stopShowcase();
    });
  }

  stopShowcase(): void {
    for (const id of this.showcaseTimeouts) {
      window.clearTimeout(id);
    }
    this.showcaseTimeouts = [];
    if (this.showcasePlaying) {
      this.showcasePlaying = false;
      this.callbacks.onShowcaseStateChange?.(false);
    }
  }

  update(dt: number): void {
    if (this.directorPlaying) {
      this.directorTimer += dt;
      if (this.directorTimer >= 7.2) {
        this.directorTimer = 0;
        const seq: CameraPresetId[] = [
          'overview',
          'signature_macro',
          'macro_junction',
          'crossing',
          'central_station',
          'exterior',
        ];
        this.directorIndex = (this.directorIndex + 1) % seq.length;
        const p = CAMERA_PRESETS[seq[this.directorIndex]];
        this.tweenTo(p.position, p.target, p.fov, 1.8);
      }
    }

    if ((this.mode === 'follow' || this.mode === 'driver') && this.followTrainId) {
      const train = this.sim.trains.get(this.followTrainId);
      if (train) {
        this.tmpPos.set(...train.worldPosition);
        this.tmpFwd.set(...train.worldTangent).normalize();
        const alpha = Math.min(1, dt * 4.5);

        if (this.mode === 'driver') {
          this.tmpDesiredPos.copy(this.tmpPos).addScaledVector(this.tmpFwd, 0.42);
          this.tmpDesiredPos.y += 0.34;
          this.tmpDesiredTarget.copy(this.tmpPos).addScaledVector(this.tmpFwd, 3.2);
          this.tmpDesiredTarget.y += 0.25;
        } else {
          // Chase behind & slightly to the outside/top
          this.tmpDesiredPos.copy(this.tmpPos).addScaledVector(this.tmpFwd, -2.5);
          this.tmpDesiredPos.y += 1.35;
          this.tmpDesiredPos.z += 1.15;
          this.tmpDesiredTarget.copy(this.tmpPos).addScaledVector(this.tmpFwd, 0.45);
          this.tmpDesiredTarget.y += 0.2;
        }

        this.camera.position.lerp(this.tmpDesiredPos, alpha);
        this.controls.target.lerp(this.tmpDesiredTarget, alpha);
      }
    }

    this.controls.update();
  }
}
