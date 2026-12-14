import { CAMERA_PRESETS, QUALITY_PRESETS, SCENARIOS } from '../core/config';
import type {
  CameraPresetId,
  CinemaFrameMode,
  CrossingId,
  InspectableRef,
  PerfMetrics,
  QualityLevel,
  ScenarioId,
  SwitchId,
} from '../core/types';
import type { SoundEngine } from '../audio/soundEngine';
import type { CameraController } from '../camera/cameraController';
import type { StreetRobotsHandle } from '../scene/streetRobots';
import type { SimulationEngine } from '../simulation/simulationEngine';
import { RailwayMapPanel } from './railwayMap';

export interface HudCallbacks {
  onScenarioChange: (id: ScenarioId) => void;
  onQualityChange: (q: QualityLevel) => void;
  onToggleGlass: () => void;
  onReset: () => void;
  onCapturePng: () => void;
  onCinemaFrameChange: (mode: CinemaFrameMode) => void;
  onFocusRobot?: (robotId: string) => void;
}

export class HudController {
  private root: HTMLElement;
  private sim: SimulationEngine;
  private cam: CameraController;
  private sound: SoundEngine;
  private callbacks: HudCallbacks;
  private streetRobots?: StreetRobotsHandle;

  private hudLayer!: HTMLDivElement;
  private scenarioPill!: HTMLSpanElement;
  private skipIntroBtn!: HTMLButtonElement;
  private alertPill!: HTMLDivElement;
  private alertText!: HTMLSpanElement;
  private toastStack!: HTMLDivElement;

  private fpsBtn!: HTMLButtonElement;
  private perfDetails!: HTMLDivElement;
  private inspectorHost!: HTMLDivElement;
  private railwayMap: RailwayMapPanel;

  private playBtn!: HTMLButtonElement;
  private speedButtons = new Map<number, HTMLButtonElement>();
  private camButtons = new Map<CameraPresetId, HTMLButtonElement>();
  private scenarioSelect!: HTMLSelectElement;
  private qualitySelect!: HTMLSelectElement;
  private mapBtn!: HTMLButtonElement;
  private audioBtn!: HTMLButtonElement;
  private mixerPopover!: HTMLDivElement;
  private glassBtn!: HTMLButtonElement;
  private cinemaBtn!: HTMLButtonElement;
  private introBtn!: HTMLButtonElement;
  private macroBtn!: HTMLButtonElement;

  private presBar!: HTMLDivElement;
  private frameButtons = new Map<CinemaFrameMode, HTMLButtonElement>();
  private recBtn!: HTMLButtonElement;
  private recBadge!: HTMLSpanElement;
  private tooltipEl!: HTMLDivElement;

  selected: InspectableRef | null = null;
  mapOpen = false;
  cinemaMode = false;
  cinemaFrame: CinemaFrameMode = 'full';
  perfOpen = false;
  mixerOpen = false;
  glassOpen = false;

  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recStartMs = 0;
  private recInterval: number | null = null;

  constructor(
    root: HTMLElement,
    sim: SimulationEngine,
    cam: CameraController,
    sound: SoundEngine,
    callbacks: HudCallbacks,
    streetRobots?: StreetRobotsHandle,
  ) {
    this.root = root;
    this.sim = sim;
    this.cam = cam;
    this.sound = sound;
    this.callbacks = callbacks;
    this.streetRobots = streetRobots;

    this.railwayMap = new RailwayMapPanel(
      sim,
      (ref) => this.select(ref),
      () => this.setMapOpen(false),
      streetRobots,
    );

    this.buildDom();
    this.bindKeyboard();
  }

  private buildDom(): void {
    const shell = document.createElement('div');
    shell.className = 'se-ui-shell';

    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'se-hud-layer';

    // 1. Top Left
    const topLeft = document.createElement('div');
    topLeft.className = 'se-topbar-left';

    const brandRow = document.createElement('div');
    brandRow.className = 'se-brand-row';

    const brandMark = document.createElement('div');
    brandMark.className = 'se-brand-mark';
    brandMark.innerHTML = `<span class="se-brand-emblem"></span><span class="se-brand-title">SILICON EXPRESS</span>`;

    this.scenarioPill = document.createElement('span');
    this.scenarioPill.className = 'se-brand-scenario';
    this.scenarioPill.textContent = SCENARIOS[this.sim.scenarioId].label;

    this.skipIntroBtn = document.createElement('button');
    this.skipIntroBtn.type = 'button';
    this.skipIntroBtn.className = 'se-pill-btn se-hidden';
    this.skipIntroBtn.textContent = 'Skip Intro →';
    this.skipIntroBtn.addEventListener('click', () => this.cam.skipIntro());

    brandRow.append(brandMark, this.scenarioPill, this.skipIntroBtn);

    this.alertPill = document.createElement('div');
    this.alertPill.className = 'se-alert-pill se-hidden';
    this.alertText = document.createElement('span');
    this.alertPill.innerHTML = `<span class="se-alert-dot"></span>`;
    this.alertPill.appendChild(this.alertText);

    this.toastStack = document.createElement('div');
    this.toastStack.className = 'se-toast-stack';

    topLeft.append(brandRow, this.alertPill, this.toastStack);

    // 2. Top Right (Perf + Inspector)
    const topRight = document.createElement('div');
    topRight.className = 'se-topbar-right';

    const perfWrap = document.createElement('div');
    perfWrap.className = 'se-perf-wrap';

    this.fpsBtn = document.createElement('button');
    this.fpsBtn.type = 'button';
    this.fpsBtn.className = 'se-perf-toggle';
    this.fpsBtn.title = 'Toggle detailed performance metrics';
    this.fpsBtn.textContent = '60 FPS';
    this.fpsBtn.dataset.tier = 'good';
    this.fpsBtn.addEventListener('click', () => {
      this.perfOpen = !this.perfOpen;
      this.perfDetails.classList.toggle('se-hidden', !this.perfOpen);
    });

    this.perfDetails = document.createElement('div');
    this.perfDetails.className = 'se-perf-details se-hidden';
    this.perfDetails.dataset.interactive = 'true';

    perfWrap.append(this.fpsBtn, this.perfDetails);

    this.inspectorHost = document.createElement('div');
    topRight.append(perfWrap, this.inspectorHost);

    // 3. Bottom-Left Map Slot
    const mapSlot = document.createElement('div');
    mapSlot.className = 'se-map-slot';
    mapSlot.appendChild(this.railwayMap.root);

    // 4. Bottom Dock
    const dockWrap = document.createElement('div');
    dockWrap.className = 'se-dock-wrap';

    const dock = document.createElement('div');
    dock.className = 'se-dock';
    dock.dataset.interactive = 'true';

    // Playback Group
    const playGroup = document.createElement('div');
    playGroup.className = 'se-dock-group';

    this.playBtn = document.createElement('button');
    this.playBtn.type = 'button';
    this.playBtn.className = 'se-dock-btn se-dock-primary';
    this.playBtn.textContent = '❚❚ Pause';
    this.playBtn.addEventListener('click', () => this.togglePause());
    playGroup.appendChild(this.playBtn);

    const seg = document.createElement('div');
    seg.className = 'se-seg-group';
    for (const mult of [0.5, 1, 2]) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'se-seg-btn' + (mult === 1 ? ' se-active' : '');
      sb.textContent = `${mult}×`;
      sb.addEventListener('click', () => this.setSpeed(mult));
      this.speedButtons.set(mult, sb);
      seg.appendChild(sb);
    }
    playGroup.appendChild(seg);
    dock.appendChild(playGroup);

    dock.appendChild(this.divider());

    // Camera Presets Group
    const camGroup = document.createElement('div');
    camGroup.className = 'se-dock-group se-camera-group';
    const order: CameraPresetId[] = [
      'exterior',
      'overview',
      'macro_junction',
      'signature_macro',
      'crossing',
      'central_station',
      'director',
    ];
    for (const id of order) {
      const preset = CAMERA_PRESETS[id];
      const cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'se-dock-btn' + (id === this.cam.activePreset ? ' se-active' : '');
      cb.title = `${preset.label} (Key ${preset.shortcutKey})`;
      cb.textContent = preset.shortLabel;
      cb.addEventListener('click', () => this.cam.goToPreset(id));
      this.camButtons.set(id, cb);
      camGroup.appendChild(cb);
    }
    dock.appendChild(camGroup);

    dock.appendChild(this.divider());

    // Scenario & Quality Selects
    const selGroup = document.createElement('div');
    selGroup.className = 'se-dock-group';

    this.scenarioSelect = document.createElement('select');
    this.scenarioSelect.className = 'se-dock-select';
    this.scenarioSelect.title = 'Operating Scenario';
    for (const sc of Object.values(SCENARIOS)) {
      const opt = document.createElement('option');
      opt.value = sc.id;
      opt.textContent = sc.label.replace(' Service', '').replace(' Window', '').replace('Heavy Compute ', '');
      this.scenarioSelect.appendChild(opt);
    }
    this.scenarioSelect.addEventListener('change', () => {
      const id = this.scenarioSelect.value as ScenarioId;
      this.callbacks.onScenarioChange(id);
      this.scenarioPill.textContent = SCENARIOS[id].label;
      this.pushToast(`${SCENARIOS[id].label} activated.`, 'info');
    });

    this.qualitySelect = document.createElement('select');
    this.qualitySelect.className = 'se-dock-select se-dock-select-compact';
    this.qualitySelect.title = 'Graphics Quality';
    for (const q of Object.values(QUALITY_PRESETS)) {
      const opt = document.createElement('option');
      opt.value = q.id;
      opt.textContent = q.label;
      if (q.id === 'medium') opt.selected = true;
      this.qualitySelect.appendChild(opt);
    }
    this.qualitySelect.addEventListener('change', () => {
      const q = this.qualitySelect.value as QualityLevel;
      this.callbacks.onQualityChange(q);
      this.pushToast(`Graphics quality set to ${QUALITY_PRESETS[q].label}.`, 'info');
    });

    selGroup.append(this.scenarioSelect, this.qualitySelect);
    dock.appendChild(selGroup);

    dock.appendChild(this.divider());

    // Tools & Views Group
    const toolsGroup = document.createElement('div');
    toolsGroup.className = 'se-dock-group';

    this.mapBtn = this.makeDockBtn('Map', 'Live Schematic Railway Map (M)', () =>
      this.setMapOpen(!this.mapOpen),
    );

    // Audio + Mixer Popover
    const audioWrap = document.createElement('div');
    audioWrap.className = 'se-audio-wrap';

    this.audioBtn = document.createElement('button');
    this.audioBtn.type = 'button';
    this.audioBtn.className = 'se-dock-btn se-dock-icon-btn';
    this.audioBtn.textContent = '🔇';
    this.audioBtn.title = 'Toggle procedural audio';
    this.audioBtn.addEventListener('click', () => {
      const unmuted = this.sound.toggleMute();
      this.audioBtn.textContent = unmuted ? '🔊' : '🔇';
      this.audioBtn.classList.toggle('se-active', unmuted);
      if (unmuted) {
        this.pushToast('Procedural soundscape enabled.', 'success');
      }
    });

    const mixerToggle = document.createElement('button');
    mixerToggle.type = 'button';
    mixerToggle.className = 'se-dock-btn';
    mixerToggle.textContent = '▾';
    mixerToggle.title = 'Audio volume mixer';
    mixerToggle.addEventListener('click', () => {
      this.mixerOpen = !this.mixerOpen;
      this.mixerPopover.classList.toggle('se-hidden', !this.mixerOpen);
    });

    this.mixerPopover = document.createElement('div');
    this.mixerPopover.className = 'se-mixer-popover se-hidden';
    this.mixerPopover.dataset.interactive = 'true';
    this.buildMixerPopover();

    audioWrap.append(this.audioBtn, mixerToggle, this.mixerPopover);

    this.glassBtn = this.makeDockBtn('Glass', 'Toggle tempered glass side panel (G)', () => {
      this.glassOpen = !this.glassOpen;
      this.glassBtn.classList.toggle('se-active', !this.glassOpen);
      this.callbacks.onToggleGlass();
    });
    this.glassBtn.classList.add('se-active');

    this.cinemaBtn = this.makeDockBtn('Cinema', 'Presentation & capture mode (C)', () =>
      this.setCinemaMode(!this.cinemaMode),
    );

    this.introBtn = this.makeDockBtn('Intro', 'Replay cinematic arrival glide', () =>
      this.cam.startIntro(),
    );

    this.macroBtn = this.makeDockBtn('Macro Film', 'Run deterministic cinematic showcase', () => {
      if (this.cam.showcasePlaying) {
        this.cam.stopShowcase();
      } else {
        this.cam.startShowcase();
      }
    });

    const resetBtn = this.makeDockBtn('Reset', 'Reset railway simulation (R)', () => {
      this.callbacks.onReset();
      this.pushToast('Silicon Express simulation reset to default schedule.', 'info');
    });

    toolsGroup.append(
      this.mapBtn,
      audioWrap,
      this.glassBtn,
      this.cinemaBtn,
      this.introBtn,
      this.macroBtn,
      resetBtn,
    );
    dock.appendChild(toolsGroup);

    dockWrap.appendChild(dock);

    this.hudLayer.append(topLeft, topRight, mapSlot, dockWrap);

    // 5. Cinema Presentation Bar
    this.presBar = document.createElement('div');
    this.presBar.className = 'se-presentation-bar se-hidden';
    this.presBar.dataset.interactive = 'true';
    this.buildPresentationBar();

    // 6. Hover Tooltip
    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'se-hover-tooltip se-hidden';

    shell.append(this.hudLayer, this.presBar, this.tooltipEl);
    this.root.appendChild(shell);
  }

  private buildMixerPopover(): void {
    const sliders: Array<{ label: string; value: number; onInput: (v: number) => void }> = [
      {
        label: 'Master',
        value: this.sound.masterVolume,
        onInput: (v) => this.sound.setVolumes(v, this.sound.trainsVolume, this.sound.ambienceVolume),
      },
      {
        label: 'Trains',
        value: this.sound.trainsVolume,
        onInput: (v) => this.sound.setVolumes(this.sound.masterVolume, v, this.sound.ambienceVolume),
      },
      {
        label: 'Ambience',
        value: this.sound.ambienceVolume,
        onInput: (v) => this.sound.setVolumes(this.sound.masterVolume, this.sound.trainsVolume, v),
      },
    ];

    for (const s of sliders) {
      const row = document.createElement('label');
      row.className = 'se-slider-row';
      const span = document.createElement('span');
      span.textContent = s.label;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '1';
      input.step = '0.05';
      input.value = String(s.value);
      input.addEventListener('input', () => s.onInput(Number(input.value)));
      row.append(span, input);
      this.mixerPopover.appendChild(row);
    }
  }

  private buildPresentationBar(): void {
    const frameGroup = document.createElement('div');
    frameGroup.className = 'se-pres-group';
    const modes: Array<{ id: CinemaFrameMode; label: string }> = [
      { id: 'full', label: 'Full' },
      { id: '16x9', label: '16:9' },
      { id: '9x16', label: '9:16' },
    ];
    for (const m of modes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'se-dock-btn' + (m.id === 'full' ? ' se-active' : '');
      btn.textContent = m.label;
      btn.addEventListener('click', () => {
        this.cinemaFrame = m.id;
        for (const [k, b] of this.frameButtons.entries()) {
          b.classList.toggle('se-active', k === m.id);
        }
        this.callbacks.onCinemaFrameChange(m.id);
      });
      this.frameButtons.set(m.id, btn);
      frameGroup.appendChild(btn);
    }

    const captureGroup = document.createElement('div');
    captureGroup.className = 'se-pres-group';

    const pngBtn = this.makeDockBtn('PNG', 'Download PNG screenshot', () => {
      this.callbacks.onCapturePng();
      this.pushToast('Screenshot saved as PNG.', 'success');
    });

    this.recBtn = this.makeDockBtn('Rec WebM', 'Record 30fps WebM video', () =>
      this.toggleRecording(),
    );

    this.recBadge = document.createElement('span');
    this.recBadge.className = 'se-rec-badge se-hidden';
    this.recBadge.textContent = 'REC 00:00';

    const exitBtn = this.makeDockBtn('Exit', 'Exit Cinema Mode (Esc)', () =>
      this.setCinemaMode(false),
    );

    captureGroup.append(pngBtn, this.recBtn, this.recBadge, exitBtn);
    this.presBar.append(frameGroup, this.divider(), captureGroup);
  }

  private makeDockBtn(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'se-dock-btn';
    btn.textContent = label;
    btn.title = title;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private divider(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'se-dock-divider';
    return div;
  }

  togglePause(): void {
    this.sim.paused = !this.sim.paused;
    this.playBtn.textContent = this.sim.paused ? '▶ Play' : '❚❚ Pause';
    this.playBtn.classList.toggle('se-active', this.sim.paused);
  }

  setSpeed(mult: number): void {
    this.sim.timeScale = mult;
    for (const [m, b] of this.speedButtons.entries()) {
      b.classList.toggle('se-active', m === mult);
    }
  }

  setMapOpen(open: boolean): void {
    this.mapOpen = open;
    this.railwayMap.setVisible(open);
    this.mapBtn.classList.toggle('se-active', open);
  }

  setCinemaMode(active: boolean): void {
    this.cinemaMode = active;
    this.hudLayer.classList.toggle('se-hud-hidden', active);
    this.presBar.classList.toggle('se-hidden', !active);
    this.cinemaBtn.classList.toggle('se-active', active);
    if (!active && this.cinemaFrame !== 'full') {
      this.cinemaFrame = 'full';
      for (const [k, b] of this.frameButtons.entries()) {
        b.classList.toggle('se-active', k === 'full');
      }
      this.callbacks.onCinemaFrameChange('full');
    }
  }

  syncCameraPreset(preset: CameraPresetId): void {
    for (const [id, b] of this.camButtons.entries()) {
      b.classList.toggle('se-active', id === preset);
    }
  }

  syncIntroState(playing: boolean): void {
    this.skipIntroBtn.classList.toggle('se-hidden', !playing);
    this.introBtn.classList.toggle('se-active', playing);
  }

  syncShowcaseState(playing: boolean): void {
    this.macroBtn.classList.toggle('se-active', playing);
  }

  select(ref: InspectableRef | null): void {
    this.selected = ref;
    if (ref?.kind === 'robot') {
      this.streetRobots?.triggerWobble(ref.id);
    }
    this.renderInspector();
  }

  showTooltip(ref: InspectableRef | null, clientX: number, clientY: number): void {
    if (!ref || this.cinemaMode) {
      this.tooltipEl.classList.add('se-hidden');
      return;
    }
    this.tooltipEl.classList.remove('se-hidden');
    this.tooltipEl.innerHTML = `
      <div class="se-tooltip-eyebrow">${ref.kind.toUpperCase()} // ${ref.id}</div>
      <div class="se-tooltip-title">${ref.title}</div>
      <div class="se-tooltip-meta">${ref.subtitle}</div>
    `;
    const x = Math.min(window.innerWidth - 250, clientX + 14);
    const y = Math.min(window.innerHeight - 90, clientY + 14);
    this.tooltipEl.style.transform = `translate(${x}px, ${y}px)`;
  }

  pushToast(message: string, tone: 'info' | 'warning' | 'success' = 'info'): void {
    const toast = document.createElement('div');
    toast.className = 'se-toast';
    toast.dataset.tone = tone;
    toast.textContent = message;
    this.toastStack.appendChild(toast);

    while (this.toastStack.children.length > 3) {
      this.toastStack.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  private toggleRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
      return;
    }

    const canvas = document.querySelector('#canvas-host canvas') as HTMLCanvasElement | null;
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      this.pushToast('WebM canvas recording is unavailable in this browser.', 'warning');
      return;
    }

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      this.recordedChunks = [];
      this.mediaRecorder = new MediaRecorder(stream, { mimeType });

      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) this.recordedChunks.push(ev.data);
      };
      this.mediaRecorder.onstop = () => {
        if (this.recInterval !== null) {
          window.clearInterval(this.recInterval);
          this.recInterval = null;
        }
        this.recBtn.textContent = 'Rec WebM';
        this.recBadge.classList.add('se-hidden');
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `silicon-express-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        this.pushToast('WebM recording downloaded.', 'success');
      };

      this.mediaRecorder.start(200);
      this.recStartMs = performance.now();
      this.recBtn.textContent = 'Stop Rec';
      this.recBadge.classList.remove('se-hidden');
      this.recInterval = window.setInterval(() => {
        const secs = Math.floor((performance.now() - this.recStartMs) / 1000);
        const mm = String(Math.floor(secs / 60)).padStart(2, '0');
        const ss = String(secs % 60).padStart(2, '0');
        this.recBadge.textContent = `REC ${mm}:${ss}`;
      }, 250);
    } catch {
      this.pushToast('Failed to start WebM recording.', 'warning');
    }
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      switch (e.key) {
        case '1':
          this.cam.goToPreset('exterior');
          break;
        case '2':
          this.cam.goToPreset('overview');
          break;
        case '3':
          this.cam.goToPreset('macro_junction');
          break;
        case '4':
          this.cam.goToPreset('crossing');
          break;
        case '5':
          this.cam.goToPreset('central_station');
          break;
        case '6':
          this.cam.goToPreset('director');
          break;
        case '0':
          this.cam.goToPreset('signature_macro');
          break;
        case ' ':
          e.preventDefault();
          this.togglePause();
          break;
        case 'm':
        case 'M':
          this.setMapOpen(!this.mapOpen);
          break;
        case 'g':
        case 'G':
          this.glassBtn.click();
          break;
        case 'c':
        case 'C':
          this.setCinemaMode(!this.cinemaMode);
          break;
        case 'r':
        case 'R':
          this.callbacks.onReset();
          this.pushToast('Simulation reset to nominal timetable.', 'info');
          break;
        case 'Escape':
          if (this.cinemaMode) {
            this.setCinemaMode(false);
          } else if (this.selected) {
            this.select(null);
            this.cam.stopFollow();
          }
          break;
      }
    });
  }

  private renderInspector(): void {
    if (!this.selected) {
      this.inspectorHost.innerHTML = '';
      return;
    }

    const panel = document.createElement('div');
    panel.className = 'se-panel';
    panel.dataset.interactive = 'true';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'se-icon-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      this.select(null);
      this.cam.stopFollow();
    });

    if (this.selected.kind === 'train') {
      const train = this.sim.trains.get(this.selected.id);
      if (!train) return;
      const pct = Math.min(100, Math.round((train.speed / train.config.maxSpeed) * 100));
      panel.innerHTML = `
        <div class="se-panel-header">
          <div class="se-panel-title-wrap">
            <div class="se-panel-eyebrow">TRAIN TELEMETRY // ${train.config.shortCode}</div>
            <h3 class="se-panel-title">${train.config.name}</h3>
          </div>
          <div class="se-panel-header-right">
            <span class="se-pill-inline" data-state="${train.emergencyStop || train.manualHold ? 'warning' : 'ok'}">${train.status}</span>
          </div>
        </div>
        <div class="se-panel-section">
          <div class="se-meta-grid">
            <div class="se-meta-row"><span class="se-meta-key">Service</span><span class="se-meta-val">${train.config.serviceType.toUpperCase()}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Passengers</span><span class="se-meta-val se-tabular-val">${train.config.serviceType === 'freight' ? 'Cargo' : train.passengers}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Current Block</span><span class="se-meta-val se-tabular-val">${train.currentEdgeId}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Next Station</span><span class="se-meta-val">${train.nextStationName}</span></div>
          </div>
          <div class="se-speed-meter">
            <div class="se-subsection-row">
              <span class="se-meta-key">Velocity</span>
              <span class="se-subsection-meta se-tabular-val">${train.speed.toFixed(2)} u/s</span>
            </div>
            <div class="se-progress-track"><div class="se-progress-fill" style="width:${pct}%"></div></div>
          </div>
        </div>
      `;
      panel.querySelector('.se-panel-header-right')?.appendChild(closeBtn);

      const sec = document.createElement('div');
      sec.className = 'se-panel-section se-panel-divider';
      const grid = document.createElement('div');
      grid.className = 'se-btn-grid';

      const followBtn = document.createElement('button');
      followBtn.type = 'button';
      followBtn.className = `se-btn se-btn-brass ${this.cam.mode === 'follow' && this.cam.followTrainId === train.config.id ? 'se-active' : ''}`;
      followBtn.textContent = 'Follow Train';
      followBtn.addEventListener('click', () => {
        if (this.cam.mode === 'follow' && this.cam.followTrainId === train.config.id) {
          this.cam.stopFollow();
        } else {
          this.cam.setFollowTrain(train.config.id, 'follow');
        }
        this.renderInspector();
      });

      const cabBtn = document.createElement('button');
      cabBtn.type = 'button';
      cabBtn.className = `se-btn se-btn-brass ${this.cam.mode === 'driver' && this.cam.followTrainId === train.config.id ? 'se-active' : ''}`;
      cabBtn.textContent = 'Driver Cab';
      cabBtn.addEventListener('click', () => {
        if (this.cam.mode === 'driver' && this.cam.followTrainId === train.config.id) {
          this.cam.stopFollow();
        } else {
          this.cam.setFollowTrain(train.config.id, 'driver');
        }
        this.renderInspector();
      });

      const holdBtn = document.createElement('button');
      holdBtn.type = 'button';
      holdBtn.className = `se-btn se-btn-amber ${train.manualHold ? 'se-active' : ''}`;
      holdBtn.textContent = train.manualHold ? 'Release Hold' : 'Hold Train';
      holdBtn.addEventListener('click', () => {
        this.sim.toggleTrainHold(train.config.id);
        this.renderInspector();
      });

      const hornBtn = document.createElement('button');
      hornBtn.type = 'button';
      hornBtn.className = 'se-btn';
      hornBtn.textContent = 'Sound Horn';
      hornBtn.addEventListener('click', () => this.sim.soundTrainHorn(train.config.id));

      const estopBtn = document.createElement('button');
      estopBtn.type = 'button';
      estopBtn.className = `se-btn se-btn-danger se-btn-full ${train.emergencyStop ? 'se-active' : ''}`;
      estopBtn.textContent = train.emergencyStop ? 'Clear Emergency Stop' : 'Emergency Stop';
      estopBtn.style.gridColumn = '1 / -1';
      estopBtn.addEventListener('click', () => {
        this.sim.triggerEmergencyStop(train.config.id);
        this.renderInspector();
      });

      grid.append(followBtn, cabBtn, holdBtn, hornBtn, estopBtn);
      sec.appendChild(grid);
      panel.appendChild(sec);
    } else if (this.selected.kind === 'signal') {
      const sig = this.sim.signals.get(this.selected.id);
      if (!sig) return;
      const occupied = this.sim.getOccupiedEdges();
      const blkOccupied = sig.protectedEdgeIds.some((e) => occupied.has(e));

      panel.innerHTML = `
        <div class="se-panel-header">
          <div class="se-panel-title-wrap">
            <div class="se-panel-eyebrow">SIGNAL INTERLOCK // ${sig.id}</div>
            <h3 class="se-panel-title">${sig.label}</h3>
          </div>
          <div class="se-panel-header-right">
            <span class="se-aspect-badge" data-aspect="${sig.aspect}">
              <span class="se-aspect-dot"></span>${sig.aspect.toUpperCase()}
            </span>
          </div>
        </div>
        <div class="se-panel-section">
          <div class="se-meta-grid">
            <div class="se-meta-row"><span class="se-meta-key">Mode</span><span class="se-meta-val">${sig.override.toUpperCase()}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Protected Block</span><span class="se-meta-val" data-state="${blkOccupied ? 'occupied' : 'clear'}">${blkOccupied ? 'Occupied' : 'Block clear'}</span></div>
            <div class="se-meta-row se-meta-row-wide"><span class="se-meta-key">Guarded Edges</span><span class="se-meta-val se-tabular-val">${sig.protectedEdgeIds.join(', ')}</span></div>
          </div>
        </div>
      `;
      panel.querySelector('.se-panel-header-right')?.appendChild(closeBtn);

      const sec = document.createElement('div');
      sec.className = 'se-panel-section se-panel-divider';
      const grid = document.createElement('div');
      grid.className = 'se-btn-grid';

      const redBtn = document.createElement('button');
      redBtn.type = 'button';
      redBtn.className = `se-btn se-btn-danger ${sig.override === 'hold_red' ? 'se-active' : ''}`;
      redBtn.textContent = 'Hold Red';
      redBtn.addEventListener('click', () => {
        this.sim.setSignalOverride(sig.id, 'hold_red');
        this.renderInspector();
      });

      const greenBtn = document.createElement('button');
      greenBtn.type = 'button';
      greenBtn.className = `se-btn se-btn-success ${sig.override === 'request_green' ? 'se-active' : ''}`;
      greenBtn.textContent = 'Request Green';
      greenBtn.addEventListener('click', () => {
        this.sim.setSignalOverride(sig.id, 'request_green');
        this.renderInspector();
      });

      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = `se-btn se-btn-brass se-btn-full ${sig.override === 'auto' ? 'se-active' : ''}`;
      autoBtn.style.gridColumn = '1 / -1';
      autoBtn.textContent = 'Restore Auto';
      autoBtn.addEventListener('click', () => {
        this.sim.setSignalOverride(sig.id, 'auto');
        this.renderInspector();
      });

      grid.append(redBtn, greenBtn, autoBtn);
      sec.appendChild(grid);
      panel.appendChild(sec);
    } else if (this.selected.kind === 'switch') {
      const sw = this.sim.switches.get(this.selected.id as SwitchId);
      if (!sw) return;

      panel.innerHTML = `
        <div class="se-panel-header">
          <div class="se-panel-title-wrap">
            <div class="se-panel-eyebrow">TURNOUT CONTROL // ${sw.id}</div>
            <h3 class="se-panel-title">${sw.label}</h3>
          </div>
          <div class="se-panel-header-right">
            <span class="se-pill-inline">${sw.branch.toUpperCase()}</span>
          </div>
        </div>
        <div class="se-panel-section">
          <div class="se-meta-grid">
            <div class="se-meta-row"><span class="se-meta-key">Main Route</span><span class="se-meta-val se-tabular-val">${sw.mainEdge}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Diverge Route</span><span class="se-meta-val se-tabular-val">${sw.divergeEdge}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Interlock</span><span class="se-meta-val">${sw.locked ? 'Route Locked' : 'Unlocked'}</span></div>
          </div>
        </div>
      `;
      panel.querySelector('.se-panel-header-right')?.appendChild(closeBtn);

      const sec = document.createElement('div');
      sec.className = 'se-panel-section se-panel-divider';
      const grid = document.createElement('div');
      grid.className = 'se-btn-grid';

      const throwBtn = document.createElement('button');
      throwBtn.type = 'button';
      throwBtn.className = 'se-btn se-btn-brass';
      throwBtn.textContent = 'Throw Switch';
      throwBtn.disabled = sw.locked;
      throwBtn.addEventListener('click', () => {
        this.sim.throwSwitch(sw.id);
        this.renderInspector();
      });

      const lockBtn = document.createElement('button');
      lockBtn.type = 'button';
      lockBtn.className = `se-btn se-btn-amber ${sw.locked ? 'se-active' : ''}`;
      lockBtn.textContent = sw.locked ? 'Unlock Route' : 'Lock Route';
      lockBtn.addEventListener('click', () => {
        this.sim.toggleSwitchLock(sw.id);
        this.renderInspector();
      });

      grid.append(throwBtn, lockBtn);
      sec.appendChild(grid);
      panel.appendChild(sec);
    } else if (this.selected.kind === 'crossing') {
      const cr = this.sim.crossings.get(this.selected.id as CrossingId);
      if (!cr) return;

      panel.innerHTML = `
        <div class="se-panel-header">
          <div class="se-panel-title-wrap">
            <div class="se-panel-eyebrow">PEDESTRIAN CROSSING // ${cr.id}</div>
            <h3 class="se-panel-title">${cr.label}</h3>
          </div>
          <div class="se-panel-header-right">
            <span class="se-pill-inline" data-state="${cr.phase !== 'rail_permitted' ? 'warning' : 'ok'}">${cr.phase.replaceAll('_', ' ').toUpperCase()}</span>
          </div>
        </div>
        <div class="se-panel-section">
          <div class="se-meta-grid">
            <div class="se-meta-row"><span class="se-meta-key">Queued Citizens</span><span class="se-meta-val se-tabular-val">${cr.pedestrianQueuedCount}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Protected Edge</span><span class="se-meta-val se-tabular-val">${cr.edgeId}</span></div>
          </div>
        </div>
      `;
      panel.querySelector('.se-panel-header-right')?.appendChild(closeBtn);

      const sec = document.createElement('div');
      sec.className = 'se-panel-section se-panel-divider';
      const reqBtn = document.createElement('button');
      reqBtn.type = 'button';
      reqBtn.className = 'se-btn se-btn-brass se-btn-full';
      reqBtn.textContent = 'Request Crossing';
      reqBtn.disabled = cr.phase !== 'rail_permitted';
      reqBtn.addEventListener('click', () => {
        this.sim.requestCrossing(cr.id);
        this.renderInspector();
      });
      sec.appendChild(reqBtn);
      panel.appendChild(sec);
    } else if (this.selected.kind === 'robot' && this.streetRobots) {
      const bot = this.streetRobots.getRobotById(this.selected.id);
      if (!bot) return;
      const themeLabel = bot.rainbowHead ? 'RAINBOW' : bot.visorTheme.toUpperCase();

      panel.innerHTML = `
        <div class="se-panel-header">
          <div class="se-panel-title-wrap">
            <div class="se-panel-eyebrow">NORRY 3D ROBOT // ${bot.id}</div>
            <h3 class="se-panel-title">${bot.name}</h3>
          </div>
          <div class="se-panel-header-right">
            <span class="se-pill-inline">${bot.activeExpression.toUpperCase()}</span>
          </div>
        </div>
        <div class="se-panel-section">
          <div class="se-meta-grid">
            <div class="se-meta-row"><span class="se-meta-key">District</span><span class="se-meta-val">${bot.district}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Status</span><span class="se-meta-val">${bot.isPatrolling ? 'Patrolling' : 'Greeting'}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Visor Mode</span><span class="se-meta-val se-tabular-val">${themeLabel}</span></div>
            <div class="se-meta-row"><span class="se-meta-key">Eye Style</span><span class="se-meta-val">${bot.eyeStyle}</span></div>
          </div>
        </div>
      `;
      panel.querySelector('.se-panel-header-right')?.appendChild(closeBtn);

      const sec = document.createElement('div');
      sec.className = 'se-panel-section se-panel-divider';
      const grid = document.createElement('div');
      grid.className = 'se-btn-grid';

      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'se-btn se-btn-brass';
      focusBtn.textContent = 'Focus Robot';
      focusBtn.addEventListener('click', () => this.callbacks.onFocusRobot?.(bot.id));

      const wobbleBtn = document.createElement('button');
      wobbleBtn.type = 'button';
      wobbleBtn.className = 'se-btn se-btn-success';
      wobbleBtn.textContent = 'Wobble & Wave';
      wobbleBtn.addEventListener('click', () => {
        this.streetRobots?.triggerWobble(bot.id);
        this.renderInspector();
      });

      const moodBtn = document.createElement('button');
      moodBtn.type = 'button';
      moodBtn.className = 'se-btn';
      moodBtn.textContent = 'Random Mood';
      moodBtn.addEventListener('click', () => {
        this.streetRobots?.randomizeExpression(bot.id);
        this.renderInspector();
      });

      const helmetBtn = document.createElement('button');
      helmetBtn.type = 'button';
      helmetBtn.className = `se-btn se-btn-amber ${bot.helmetWorn ? 'se-active' : ''}`;
      helmetBtn.textContent = bot.helmetWorn ? 'Helmet Off' : 'Helmet On';
      helmetBtn.addEventListener('click', () => {
        this.streetRobots?.toggleHelmet(bot.id);
        this.renderInspector();
      });

      const themeBtn = document.createElement('button');
      themeBtn.type = 'button';
      themeBtn.className = 'se-btn';
      themeBtn.textContent = 'Cycle Theme';
      themeBtn.addEventListener('click', () => {
        this.streetRobots?.cycleTheme(bot.id);
        this.renderInspector();
      });

      const eyesBtn = document.createElement('button');
      eyesBtn.type = 'button';
      eyesBtn.className = 'se-btn';
      eyesBtn.textContent = 'Cycle Eyes';
      eyesBtn.addEventListener('click', () => {
        this.streetRobots?.cycleEyeStyle(bot.id);
        this.renderInspector();
      });

      grid.append(focusBtn, wobbleBtn, moodBtn, helmetBtn, themeBtn, eyesBtn);
      sec.appendChild(grid);
      panel.appendChild(sec);
    } else {
      panel.innerHTML = `
        <div class="se-panel-header">
          <div class="se-panel-title-wrap">
            <div class="se-panel-eyebrow">${this.selected.kind.toUpperCase()} // ${this.selected.id}</div>
            <h3 class="se-panel-title">${this.selected.title}</h3>
          </div>
          <div class="se-panel-header-right"></div>
        </div>
        <div class="se-panel-section">
          <div class="se-subsection-meta">${this.selected.subtitle}</div>
        </div>
      `;
      panel.querySelector('.se-panel-header-right')?.appendChild(closeBtn);
    }

    this.inspectorHost.innerHTML = '';
    this.inspectorHost.appendChild(panel);
  }

  updateTelemetry(metrics: PerfMetrics): void {
    const tier = metrics.fps >= 45 ? 'good' : metrics.fps >= 26 ? 'mid' : 'low';
    this.fpsBtn.textContent = `${metrics.fps} FPS`;
    this.fpsBtn.dataset.tier = tier;

    if (this.perfOpen) {
      this.perfDetails.innerHTML = `
        <div class="se-perf-row"><span>Draw Calls</span><strong class="se-tabular-val">${metrics.drawCalls}</strong></div>
        <div class="se-perf-row"><span>Triangles</span><strong class="se-tabular-val">${(metrics.triangles / 1000).toFixed(1)}k</strong></div>
        <div class="se-perf-row"><span>Trains</span><strong class="se-tabular-val">${metrics.activeTrains}</strong></div>
        <div class="se-perf-row"><span>Citizens</span><strong class="se-tabular-val">${metrics.activeCitizens}</strong></div>
        <div class="se-perf-row"><span>Quality</span><strong>${QUALITY_PRESETS[metrics.quality].label}</strong></div>
      `;
    }

    const alerts = this.sim.getActiveAlertsCount();
    this.alertPill.classList.toggle('se-hidden', alerts === 0);
    if (alerts > 0) {
      this.alertText.textContent = `${alerts} manual interlock hold${alerts > 1 ? 's' : ''}`;
    }

    if (this.selected) {
      this.renderInspector();
    }

    this.railwayMap.update(this.selected);
  }
}
