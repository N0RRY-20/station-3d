import { SCENARIOS, TRAIN_CONFIGS } from '../core/config';
import { SeededRandom } from '../core/seededRandom';
import type {
  CrossingId,
  CrossingState,
  ScenarioConfig,
  ScenarioId,
  SignalAspect,
  SignalOverride,
  SignalState,
  SwitchId,
  SwitchState,
  TrainRuntimeState,
} from '../core/types';
import { TrackNetwork } from './trackNetwork';

export interface SimulationCallbacks {
  onHorn?: (trainId: string) => void;
  onSwitchThrow?: (switchId: SwitchId) => void;
  onCrossingBell?: (crossingId: CrossingId) => void;
  onToast?: (message: string, tone?: 'info' | 'warning' | 'success') => void;
}

export class SimulationEngine {
  readonly network: TrackNetwork;
  readonly trains = new Map<string, TrainRuntimeState>();
  readonly switches = new Map<SwitchId, SwitchState>();
  readonly signals = new Map<string, SignalState>();
  readonly crossings = new Map<CrossingId, CrossingState>();

  paused = false;
  timeScale = 1;
  scenarioId: ScenarioId = 'normal';
  private rng = new SeededRandom(4049);
  private crossingCycleCooldown = new Map<CrossingId, number>();
  private callbacks: SimulationCallbacks;

  constructor(network: TrackNetwork, callbacks: SimulationCallbacks = {}) {
    this.network = network;
    this.callbacks = callbacks;
    this.initSwitches();
    this.initSignals();
    this.initCrossings();
    this.initTrains();
  }

  getScenario(): ScenarioConfig {
    return SCENARIOS[this.scenarioId];
  }

  setScenario(id: ScenarioId): void {
    this.scenarioId = id;
  }

  setCallbacks(callbacks: SimulationCallbacks): void {
    this.callbacks = callbacks;
  }

  private initSwitches(): void {
    const sw1Pos = this.network.nodes.get('N_SW1')!.position;
    const sw2Pos = this.network.nodes.get('N_SW2')!.position;
    const sw3Pos = this.network.nodes.get('N_SW3')!.position;

    this.switches.set('SW-1', {
      id: 'SW-1',
      nodeId: 'N_SW1',
      label: 'Copper Junction Turnout',
      branch: 'main',
      locked: false,
      bladeProgress: 0,
      mainEdge: 'E_A_SOUTH_HERO',
      divergeEdge: 'E_B_DIV_APPROACH',
      position: sw1Pos,
    });
    this.switches.set('SW-2', {
      id: 'SW-2',
      nodeId: 'N_SW2',
      label: 'East Converging Switch',
      branch: 'main',
      locked: false,
      bladeProgress: 0,
      mainEdge: 'E_A_EAST_TUNNEL',
      divergeEdge: 'E_B_EAST_MERGE',
      position: sw2Pos,
    });
    this.switches.set('SW-3', {
      id: 'SW-3',
      nodeId: 'N_SW3',
      label: 'Maintenance Siding Turnout',
      branch: 'main',
      locked: false,
      bladeProgress: 0,
      mainEdge: 'E_A_SE_CURVE',
      divergeEdge: 'E_SIDING_MAIN',
      position: sw3Pos,
    });
  }

  private initSignals(): void {
    const defs: Array<{
      id: string;
      label: string;
      edgeId: string;
      fraction: number;
      protectedEdgeIds: string[];
      isDwarf?: boolean;
    }> = [
      {
        id: 'SIG_SW1_ENTRY',
        label: 'Copper Junction Entry Signal',
        edgeId: 'E_A_WEST_SOUTH',
        fraction: 0.85,
        protectedEdgeIds: ['E_A_SOUTH_HERO', 'E_B_DIV_APPROACH'],
      },
      {
        id: 'SIG_CR1_WEST',
        label: 'Hero Crossing West Signal',
        edgeId: 'E_A_SOUTH_HERO',
        fraction: 0.44,
        protectedEdgeIds: ['E_A_SOUTH_HERO'],
      },
      {
        id: 'SIG_CR1_DWARF',
        label: 'Hero Crossing Dwarf Indicator',
        edgeId: 'E_A_SOUTH_HERO',
        fraction: 0.72,
        protectedEdgeIds: ['E_A_SE_CURVE'],
        isDwarf: true,
      },
      {
        id: 'SIG_SW2_SOUTH',
        label: 'East Merge South Signal',
        edgeId: 'E_A_SE_CURVE',
        fraction: 0.82,
        protectedEdgeIds: ['E_A_EAST_TUNNEL'],
      },
      {
        id: 'SIG_NE_MEM',
        label: 'Memory Gardens Approach Signal',
        edgeId: 'E_A_NE_CORRIDOR',
        fraction: 0.5,
        protectedEdgeIds: ['E_A_NORTH_MAIN'],
      },
      {
        id: 'SIG_WEST_PROC',
        label: 'Processor Square South Signal',
        edgeId: 'E_A_WEST_NORTH',
        fraction: 0.65,
        protectedEdgeIds: ['E_A_WEST_SOUTH'],
      },
      {
        id: 'SIG_CENTRAL_APPROACH',
        label: 'Silicon Central Approach Signal',
        edgeId: 'E_B_DIV_APPROACH',
        fraction: 0.76,
        protectedEdgeIds: ['E_B_CENTRAL_HALL'],
      },
      {
        id: 'SIG_CENTRAL_EXIT',
        label: 'Silicon Central East Departure',
        edgeId: 'E_B_CENTRAL_HALL',
        fraction: 0.88,
        protectedEdgeIds: ['E_B_EAST_MERGE', 'E_A_EAST_TUNNEL'],
      },
      {
        id: 'SIG_EL_VIADUCT_E',
        label: 'Grand Viaduct East Signal',
        edgeId: 'E_C_GRAND_ARCH',
        fraction: 0.86,
        protectedEdgeIds: ['E_C_SE_SWEEP'],
      },
      {
        id: 'SIG_EL_NORTH',
        label: 'Memory Gardens Upper Signal',
        edgeId: 'E_C_NORTH_DECK',
        fraction: 0.85,
        protectedEdgeIds: ['E_C_WEST_ASCENT'],
      },
    ];

    for (const d of defs) {
      const len = this.network.getEdgeLength(d.edgeId);
      const dist = len * d.fraction;
      const sample = this.network.sampleAt(d.edgeId, dist);
      const sideOffset = d.isDwarf ? 0.3 : 0.36;
      const pos = sample.position.clone().addScaledVector(sample.right, sideOffset);
      const rotY = Math.atan2(sample.tangent.x, sample.tangent.z);

      this.signals.set(d.id, {
        id: d.id,
        label: d.label,
        edgeId: d.edgeId,
        distanceOnEdge: dist,
        protectedEdgeIds: d.protectedEdgeIds,
        aspect: 'green',
        override: 'auto',
        isDwarf: d.isDwarf,
        position: [pos.x, pos.y, pos.z],
        rotationY: rotY,
      });
    }
  }

  private initCrossings(): void {
    const defs: Array<{ id: CrossingId; label: string; initialCooldown: number }> = [
      { id: 'CR-1', label: 'Copper Junction Hero Crossing', initialCooldown: 9 },
      { id: 'CR-2', label: 'Silicon Central Plaza Crossing', initialCooldown: 14 },
      { id: 'CR-3', label: 'Processor Square Walkway Crossing', initialCooldown: 18 },
    ];

    for (const d of defs) {
      const info = this.network.getCrossingWorldInfo(d.id);
      this.crossings.set(d.id, {
        id: d.id,
        label: d.label,
        edgeId: info.edgeId,
        distanceOnEdge: info.dist,
        phase: 'rail_permitted',
        gateOpenProgress: 0,
        phaseTimer: 0,
        pedestrianQueuedCount: d.id === 'CR-1' ? 3 : 2,
        requestPending: false,
        position: info.position,
        rotationY: info.rotationY,
      });
      this.crossingCycleCooldown.set(d.id, d.initialCooldown);
    }
  }

  private initTrains(): void {
    for (const cfg of TRAIN_CONFIGS) {
      const len = this.network.getEdgeLength(cfg.initialEdgeId);
      const dist = Math.min(len - 0.1, cfg.initialDistance);
      const sample = this.network.sampleAt(cfg.initialEdgeId, dist);
      const prevEdge = this.network.getPreviousDefaultEdge(cfg.initialEdgeId, cfg.routePreference);
      const prevPrevEdge = this.network.getPreviousDefaultEdge(prevEdge, cfg.routePreference);

      this.trains.set(cfg.id, {
        config: cfg,
        currentEdgeId: cfg.initialEdgeId,
        distanceOnEdge: dist,
        edgeHistory: [prevPrevEdge, prevEdge, cfg.initialEdgeId],
        speed: cfg.maxSpeed * 0.65,
        targetSpeed: cfg.maxSpeed,
        status: 'Cruising',
        dwellTimer: 0,
        manualHold: false,
        emergencyStop: false,
        hornTimer: 0,
        nextStationName: cfg.destinationLabel,
        passengers: cfg.serviceType === 'freight' ? 0 : this.rng.int(22, 68),
        blockingSignalId: null,
        blockingCrossingId: null,
        worldPosition: [sample.position.x, sample.position.y, sample.position.z],
        worldTangent: [sample.tangent.x, sample.tangent.y, sample.tangent.z],
      });
    }
  }

  resetSimulation(): void {
    this.trains.clear();
    this.switches.clear();
    this.signals.clear();
    this.crossings.clear();
    this.initSwitches();
    this.initSignals();
    this.initCrossings();
    this.initTrains();
    this.paused = false;
    this.timeScale = 1;
  }

  throwSwitch(id: SwitchId, forceBranch?: 'main' | 'diverge'): boolean {
    const sw = this.switches.get(id);
    if (!sw) return false;
    if (sw.locked) {
      this.callbacks.onToast?.(`${sw.id} is locked by interlocking.`, 'warning');
      return false;
    }
    sw.branch = forceBranch ?? (sw.branch === 'main' ? 'diverge' : 'main');
    this.callbacks.onSwitchThrow?.(id);
    this.callbacks.onToast?.(`${sw.id} thrown to ${sw.branch.toUpperCase()}.`, 'info');
    return true;
  }

  toggleSwitchLock(id: SwitchId): void {
    const sw = this.switches.get(id);
    if (!sw) return;
    sw.locked = !sw.locked;
    this.callbacks.onToast?.(
      `${sw.id} route ${sw.locked ? 'LOCKED' : 'UNLOCKED'}.`,
      sw.locked ? 'warning' : 'info',
    );
  }

  setSignalOverride(id: string, override: SignalOverride): void {
    const sig = this.signals.get(id);
    if (!sig) return;
    sig.override = override;
    if (override === 'hold_red') {
      sig.aspect = 'red';
      this.callbacks.onToast?.(`${sig.id} set to HOLD RED.`, 'warning');
    } else if (override === 'request_green') {
      this.callbacks.onToast?.(`${sig.id} green requested (interlock checked).`, 'info');
    } else {
      this.callbacks.onToast?.(`${sig.id} restored to AUTO interlocking.`, 'success');
    }
  }

  requestCrossing(id: CrossingId): void {
    const cr = this.crossings.get(id);
    if (!cr) return;
    if (cr.phase === 'rail_permitted') {
      cr.requestPending = true;
      cr.phase = 'pedestrian_queued';
      cr.phaseTimer = 0.6;
      cr.pedestrianQueuedCount = Math.max(cr.pedestrianQueuedCount, 4);
      this.callbacks.onCrossingBell?.(id);
      this.callbacks.onToast?.(`Pedestrian crossing requested at ${cr.id}.`, 'info');
    }
  }

  toggleTrainHold(id: string): void {
    const t = this.trains.get(id);
    if (!t) return;
    t.manualHold = !t.manualHold;
    if (!t.manualHold && t.emergencyStop) t.emergencyStop = false;
    this.callbacks.onToast?.(
      `${t.config.name} ${t.manualHold ? 'held by dispatch' : 'released to schedule'}.`,
      t.manualHold ? 'warning' : 'success',
    );
  }

  triggerEmergencyStop(id: string): void {
    const t = this.trains.get(id);
    if (!t) return;
    t.emergencyStop = !t.emergencyStop;
    if (t.emergencyStop) {
      t.manualHold = true;
      this.callbacks.onToast?.(`EMERGENCY STOP engaged on ${t.config.shortCode}!`, 'warning');
    } else {
      t.manualHold = false;
      this.callbacks.onToast?.(`${t.config.shortCode} cleared from emergency stop.`, 'success');
    }
  }

  soundTrainHorn(id: string): void {
    const t = this.trains.get(id);
    if (!t) return;
    t.hornTimer = 1.1;
    this.callbacks.onHorn?.(id);
  }

  getOccupiedEdges(): Set<string> {
    const occupied = new Set<string>();
    for (const train of this.trains.values()) {
      occupied.add(train.currentEdgeId);
      const totalTrainLen =
        train.config.carCount * train.config.carLength +
        (train.config.carCount - 1) * train.config.couplingGap;
      if (train.distanceOnEdge < totalTrainLen + 0.4 && train.edgeHistory.length >= 2) {
        occupied.add(train.edgeHistory[train.edgeHistory.length - 2]);
      }
    }
    return occupied;
  }

  getReservedEdges(): Set<string> {
    const reserved = new Set<string>();
    for (const train of this.trains.values()) {
      if (train.speed > 0.15) {
        reserved.add(this.network.getNextEdge(train.currentEdgeId, this.switches));
      }
    }
    return reserved;
  }

  getActiveAlertsCount(): number {
    let alerts = 0;
    for (const t of this.trains.values()) {
      if (t.emergencyStop || t.manualHold) alerts++;
    }
    for (const s of this.signals.values()) {
      if (s.override === 'hold_red') alerts++;
    }
    return alerts;
  }

  update(rawDt: number): void {
    if (this.paused) return;
    const dt = rawDt * this.timeScale;
    const scenario = this.getScenario();

    this.updateAutoSwitchRouting();
    this.updateSwitches(dt);
    this.updateCrossings(dt, scenario.crowdDensity);
    this.updateSignals();
    this.updateTrains(dt, scenario);
  }

  private updateAutoSwitchRouting(): void {
    const sw1 = this.switches.get('SW-1');
    if (!sw1 || sw1.locked) return;

    // Look for ground train approaching N_SW1 on E_A_WEST_SOUTH
    let nearestApproach: TrainRuntimeState | null = null;
    let bestRem = Infinity;
    const edgeLen = this.network.getEdgeLength('E_A_WEST_SOUTH');

    for (const t of this.trains.values()) {
      if (t.currentEdgeId === 'E_A_WEST_SOUTH') {
        const rem = edgeLen - t.distanceOnEdge;
        if (rem < bestRem && rem > 0.25) {
          bestRem = rem;
          nearestApproach = t;
        }
      }
    }

    if (nearestApproach && bestRem < 3.6) {
      const desired = nearestApproach.config.routePreference === 'loop_b' ? 'diverge' : 'main';
      if (sw1.branch !== desired) {
        // Only auto-throw if no train is already traversing the switch blades
        const occupied = this.getOccupiedEdges();
        if (!occupied.has('E_B_DIV_APPROACH') || desired === 'diverge') {
          sw1.branch = desired;
        }
      }
    }
  }

  private updateSwitches(dt: number): void {
    for (const sw of this.switches.values()) {
      const target = sw.branch === 'diverge' ? 1 : 0;
      const diff = target - sw.bladeProgress;
      const step = Math.min(Math.abs(diff), dt * 3.4);
      sw.bladeProgress += Math.sign(diff) * step;
    }
  }

  private isTrainNearCrossing(cr: CrossingState, radius = 2.8): boolean {
    for (const t of this.trains.values()) {
      if (t.currentEdgeId === cr.edgeId) {
        const delta = cr.distanceOnEdge - t.distanceOnEdge;
        if (delta > -1.35 && delta < radius) return true;
      }
      const nextEdge = this.network.getNextEdge(t.currentEdgeId, this.switches);
      if (nextEdge === cr.edgeId) {
        const rem = this.network.getEdgeLength(t.currentEdgeId) - t.distanceOnEdge;
        if (rem + cr.distanceOnEdge < radius) return true;
      }
    }
    return false;
  }

  private updateCrossings(dt: number, crowdDensity: number): void {
    for (const cr of this.crossings.values()) {
      const trainNear = this.isTrainNearCrossing(cr, 2.75);
      const cooldown = (this.crossingCycleCooldown.get(cr.id) ?? 12) - dt;
      this.crossingCycleCooldown.set(cr.id, cooldown);

      switch (cr.phase) {
        case 'rail_permitted': {
          cr.gateOpenProgress = Math.max(0, cr.gateOpenProgress - dt * 1.4);
          if (cooldown <= 0 && !trainNear && crowdDensity > 0.2) {
            cr.phase = 'pedestrian_queued';
            cr.phaseTimer = 1.2;
            cr.pedestrianQueuedCount = Math.max(2, Math.round(6 * crowdDensity));
            this.callbacks.onCrossingBell?.(cr.id);
          }
          break;
        }
        case 'pedestrian_queued': {
          cr.phaseTimer -= dt;
          if (cr.phaseTimer <= 0 && (!trainNear || cr.requestPending)) {
            cr.requestPending = false;
            cr.phase = 'gates_opening';
            cr.phaseTimer = 0.85;
          }
          break;
        }
        case 'gates_opening': {
          cr.gateOpenProgress = Math.min(1, cr.gateOpenProgress + dt * 1.4);
          cr.phaseTimer -= dt;
          if (cr.gateOpenProgress >= 0.98 && cr.phaseTimer <= 0) {
            cr.gateOpenProgress = 1;
            cr.phase = 'pedestrians_crossing';
            cr.phaseTimer = 4.2;
          }
          break;
        }
        case 'pedestrians_crossing': {
          cr.phaseTimer -= dt;
          if (cr.phaseTimer <= 0) {
            cr.phase = 'gates_closing';
            cr.phaseTimer = 1.0;
          }
          break;
        }
        case 'gates_closing': {
          cr.gateOpenProgress = Math.max(0, cr.gateOpenProgress - dt * 1.3);
          cr.phaseTimer -= dt;
          if (cr.gateOpenProgress <= 0.02 && cr.phaseTimer <= 0) {
            cr.gateOpenProgress = 0;
            cr.phase = 'rail_permitted';
            cr.pedestrianQueuedCount = Math.max(1, Math.round(3 * crowdDensity));
            this.crossingCycleCooldown.set(cr.id, this.rng.range(13, 21) / Math.max(0.4, crowdDensity));
          }
          break;
        }
      }
    }
  }

  private updateSignals(): void {
    const occupied = this.getOccupiedEdges();

    for (const sig of this.signals.values()) {
      if (sig.override === 'hold_red') {
        sig.aspect = 'red';
        continue;
      }

      // Check if any protected edge is occupied OR crossing on that edge is active
      let blocked = false;
      for (const pe of sig.protectedEdgeIds) {
        if (occupied.has(pe)) {
          blocked = true;
          break;
        }
      }

      // Hero crossing protection
      if (sig.id === 'SIG_CR1_WEST') {
        const cr1 = this.crossings.get('CR-1');
        if (cr1 && cr1.phase !== 'rail_permitted') blocked = true;
      }
      if (sig.id === 'SIG_CENTRAL_APPROACH') {
        const cr2 = this.crossings.get('CR-2');
        if (cr2 && cr2.phase !== 'rail_permitted') blocked = true;
      }

      let nextAspect: SignalAspect = blocked ? 'red' : 'green';
      if (!blocked) {
        // Check 1 edge further ahead for amber caution aspect
        const nextOfProtected = sig.protectedEdgeIds.map((pe) =>
          this.network.getNextEdge(pe, this.switches),
        );
        if (nextOfProtected.some((e) => occupied.has(e))) {
          nextAspect = 'amber';
        }
      }

      if (sig.override === 'request_green' && !blocked) {
        nextAspect = 'green';
      }
      sig.aspect = nextAspect;
    }
  }

  private updateTrains(dt: number, scenario: ScenarioConfig): void {
    const trainList = Array.from(this.trains.values());

    for (const train of trainList) {
      if (train.hornTimer > 0) {
        train.hornTimer = Math.max(0, train.hornTimer - dt);
      }

      const curEdge = this.network.getEdge(train.currentEdgeId);

      // Dwell at station
      if (train.dwellTimer > 0) {
        train.dwellTimer = Math.max(0, train.dwellTimer - dt);
        train.speed = Math.max(0, train.speed - train.config.deceleration * dt);
        train.status = train.dwellTimer > 0.6 ? 'Boarding Passengers' : 'Departing';
        this.syncTrainWorldSample(train);
        continue;
      }

      // Manual / emergency hold
      if (train.emergencyStop || train.manualHold) {
        const decel = train.emergencyStop
          ? train.config.emergencyDeceleration
          : train.config.deceleration;
        train.speed = Math.max(0, train.speed - decel * dt);
        train.targetSpeed = 0;
        train.status = train.emergencyStop ? 'Emergency Stop' : 'Manual train hold';
        this.advanceTrainDistance(train, train.speed * dt);
        this.syncTrainWorldSample(train);
        continue;
      }

      // Determine stopping obstacles ahead (lead train, red signal, open crossing, station stop)
      let speedCap = Math.min(curEdge.def.maxSpeed, train.config.maxSpeed) * scenario.trainSpeedMultiplier;
      let statusLabel = train.speed < speedCap * 0.65 ? 'Accelerating' : 'Cruising';
      train.blockingSignalId = null;
      train.blockingCrossingId = null;

      // 1. Check train ahead on same or next edge
      const headwayDist = this.distanceToTrainAhead(train, trainList);
      const trainLength =
        train.config.carCount * train.config.carLength +
        (train.config.carCount - 1) * train.config.couplingGap;
      const safeGap = trainLength * 0.55 + 1.05;
      if (headwayDist < safeGap + 2.4) {
        if (headwayDist <= safeGap) {
          speedCap = 0;
          statusLabel = 'Held at Signal';
        } else {
          const factor = (headwayDist - safeGap) / 2.4;
          speedCap = Math.min(speedCap, Math.max(0.25, speedCap * factor));
          statusLabel = 'Approaching Signal';
        }
      }

      // 2. Check signals ahead on current edge
      for (const sig of this.signals.values()) {
        if (sig.edgeId !== train.currentEdgeId) continue;
        const distToSig = sig.distanceOnEdge - train.distanceOnEdge;
        if (distToSig > 0.05 && distToSig < 2.2) {
          if (sig.aspect === 'red') {
            train.blockingSignalId = sig.id;
            if (distToSig < 0.72) {
              speedCap = 0;
              statusLabel = 'Held at Signal';
            } else {
              speedCap = Math.min(speedCap, Math.max(0.18, (distToSig - 0.5) * 1.1));
              statusLabel = 'Approaching Signal';
            }
          } else if (sig.aspect === 'amber') {
            speedCap = Math.min(speedCap, train.config.maxSpeed * 0.55);
          }
        }
      }

      // 3. Check pedestrian crossing ahead on current edge
      if (curEdge.def.crossingId && curEdge.def.crossingDist !== undefined) {
        const cr = this.crossings.get(curEdge.def.crossingId);
        if (cr && cr.phase !== 'rail_permitted') {
          const distToCr = curEdge.def.crossingDist - train.distanceOnEdge;
          if (distToCr > 0.05 && distToCr < 2.6) {
            train.blockingCrossingId = cr.id;
            if (distToCr < 0.85) {
              speedCap = 0;
              statusLabel = 'Held for Crossing';
            } else {
              speedCap = Math.min(speedCap, Math.max(0.16, (distToCr - 0.65) * 0.95));
              statusLabel = 'Approaching Crossing';
            }
          }
        }
      }

      // 4. Check station stop ahead (express skips non-express stations, freight skips passenger stations except occasional pass)
      if (curEdge.def.stationId && curEdge.def.stationStopDist !== undefined) {
        const stn = this.network.stations.find((s) => s.id === curEdge.def.stationId);
        const shouldStop =
          stn &&
          ((train.config.serviceType === 'local' && stn.level === 'ground') ||
            (train.config.serviceType === 'express' && stn.id === 'STN_MEMORY_GARDENS_UPPER'));

        if (shouldStop && stn) {
          train.nextStationName = stn.name;
          const distToStn = curEdge.def.stationStopDist - train.distanceOnEdge;
          if (distToStn > -0.08 && distToStn < 2.15) {
            if (distToStn <= 0.14 && train.speed < 0.55) {
              train.speed = 0;
              train.dwellTimer = stn.defaultDwellSeconds * scenario.dwellMultiplier;
              train.status = 'Boarding Passengers';
              if (train.config.serviceType !== 'freight') {
                train.passengers = Math.max(
                  12,
                  Math.min(stn.capacity, train.passengers + this.rng.int(-14, 18)),
                );
              }
              this.syncTrainWorldSample(train);
              continue;
            }
            speedCap = Math.min(speedCap, Math.max(0.28, distToStn * 1.15));
            statusLabel = 'Approaching Station';
          }
        }
      }

      train.targetSpeed = speedCap;
      if (train.speed < train.targetSpeed) {
        train.speed = Math.min(train.targetSpeed, train.speed + train.config.acceleration * dt);
      } else {
        train.speed = Math.max(train.targetSpeed, train.speed - train.config.deceleration * dt);
      }

      train.status = train.speed < 0.02 && speedCap === 0 ? statusLabel : statusLabel;
      this.advanceTrainDistance(train, train.speed * dt);
      this.syncTrainWorldSample(train);
    }
  }

  private distanceToTrainAhead(self: TrainRuntimeState, allTrains: TrainRuntimeState[]): number {
    let minGap = Infinity;
    const curLen = this.network.getEdgeLength(self.currentEdgeId);
    const nextEdge = this.network.getNextEdge(self.currentEdgeId, this.switches);

    for (const other of allTrains) {
      if (other.config.id === self.config.id) continue;
      if (other.currentEdgeId === self.currentEdgeId) {
        const diff = other.distanceOnEdge - self.distanceOnEdge;
        if (diff > 0 && diff < minGap) {
          minGap = diff;
        }
      } else if (other.currentEdgeId === nextEdge) {
        const diff = curLen - self.distanceOnEdge + other.distanceOnEdge;
        if (diff > 0 && diff < minGap) {
          minGap = diff;
        }
      }
    }
    return minGap;
  }

  private advanceTrainDistance(train: TrainRuntimeState, deltaDist: number): void {
    if (deltaDist <= 0) return;
    train.distanceOnEdge += deltaDist;
    let edgeLen = this.network.getEdgeLength(train.currentEdgeId);

    let guard = 0;
    while (train.distanceOnEdge >= edgeLen && guard < 4) {
      guard++;
      train.distanceOnEdge -= edgeLen;
      const next = this.network.getNextEdge(train.currentEdgeId, this.switches);
      if (next === 'E_SIDING_MAIN' && train.currentEdgeId === 'E_SIDING_MAIN') {
        train.distanceOnEdge = edgeLen - 0.5;
        train.speed = 0;
        break;
      }
      train.currentEdgeId = next;
      train.edgeHistory.push(next);
      if (train.edgeHistory.length > 8) {
        train.edgeHistory.shift();
      }
      edgeLen = this.network.getEdgeLength(train.currentEdgeId);
    }
  }

  private syncTrainWorldSample(train: TrainRuntimeState): void {
    const sample = this.network.sampleAt(train.currentEdgeId, train.distanceOnEdge);
    train.worldPosition = [sample.position.x, sample.position.y, sample.position.z];
    train.worldTangent = [sample.tangent.x, sample.tangent.y, sample.tangent.z];
  }
}
