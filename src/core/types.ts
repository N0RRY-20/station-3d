import type * as THREE from 'three';

export type TrackLevel = 'ground' | 'elevated' | 'siding';

export type SwitchId = 'SW-1' | 'SW-2' | 'SW-3';
export type SwitchBranch = 'main' | 'diverge';

export type SignalAspect = 'green' | 'amber' | 'red';
export type SignalOverride = 'auto' | 'hold_red' | 'request_green';

export type CrossingId = 'CR-1' | 'CR-2' | 'CR-3';
export type CrossingPhase =
  | 'rail_permitted'
  | 'pedestrian_queued'
  | 'gates_opening'
  | 'pedestrians_crossing'
  | 'gates_closing';

export type TrainServiceType = 'express' | 'local' | 'freight';

export type ScenarioId =
  | 'normal'
  | 'rush_hour'
  | 'night'
  | 'workload'
  | 'quiet'
  | 'maintenance';

export type CameraPresetId =
  | 'exterior'
  | 'overview'
  | 'macro_junction'
  | 'signature_macro'
  | 'crossing'
  | 'central_station'
  | 'director';

export type QualityLevel = 'low' | 'medium' | 'high';
export type CinemaFrameMode = 'full' | '16x9' | '9x16';

export interface TrackNode {
  id: string;
  position: [number, number, number];
  level: TrackLevel;
  type: 'switch' | 'station' | 'waypoint' | 'tunnel_portal' | 'buffer_stop';
  connectedEdges: string[];
  label: string;
}

export interface TrackEdge {
  id: string;
  fromNode: string;
  toNode: string;
  level: TrackLevel;
  points: [number, number, number][];
  maxSpeed: number;
  length: number;
  nextDefaultEdge: string;
  stationId?: string;
  stationStopDist?: number;
  crossingId?: CrossingId;
  crossingDist?: number;
  signalId?: string;
}

export interface SwitchState {
  id: SwitchId;
  nodeId: string;
  label: string;
  branch: SwitchBranch;
  locked: boolean;
  bladeProgress: number; // 0 = main, 1 = diverge
  mainEdge: string;
  divergeEdge: string;
  position: [number, number, number];
}

export interface SignalState {
  id: string;
  label: string;
  edgeId: string;
  distanceOnEdge: number;
  protectedEdgeIds: string[];
  aspect: SignalAspect;
  override: SignalOverride;
  isDwarf?: boolean;
  position: [number, number, number];
  rotationY: number;
}

export interface CrossingState {
  id: CrossingId;
  label: string;
  edgeId: string;
  distanceOnEdge: number;
  phase: CrossingPhase;
  gateOpenProgress: number; // 0 = closed to peds (rail clear), 1 = open to peds (rail held)
  phaseTimer: number;
  pedestrianQueuedCount: number;
  requestPending: boolean;
  position: [number, number, number];
  rotationY: number;
}

export interface StationDef {
  id: string;
  name: string;
  shortCode: string;
  edgeId: string;
  stopFraction: number;
  platformSide: 'left' | 'right' | 'both';
  platformLength: number;
  platformWidth: number;
  defaultDwellSeconds: number;
  capacity: number;
  level: TrackLevel;
  position: [number, number, number];
}

export interface TrainConfig {
  id: string;
  name: string;
  shortCode: string;
  serviceType: TrainServiceType;
  carCount: number;
  carLength: number;
  carWidth: number;
  carHeight: number;
  bogieSpacing: number;
  couplingGap: number;
  maxSpeed: number;
  acceleration: number;
  deceleration: number;
  emergencyDeceleration: number;
  initialEdgeId: string;
  initialDistance: number;
  liveryPrimary: string;
  liveryAccent: string;
  liveryRoof: string;
  routePreference: 'loop_a' | 'loop_b' | 'loop_c';
  destinationLabel: string;
}

export interface TrainRuntimeState {
  config: TrainConfig;
  currentEdgeId: string;
  distanceOnEdge: number;
  edgeHistory: string[];
  speed: number;
  targetSpeed: number;
  status: string;
  dwellTimer: number;
  manualHold: boolean;
  emergencyStop: boolean;
  hornTimer: number;
  nextStationName: string;
  passengers: number;
  blockingSignalId: string | null;
  blockingCrossingId: CrossingId | null;
  worldPosition: [number, number, number];
  worldTangent: [number, number, number];
}

export interface ScenarioConfig {
  id: ScenarioId;
  label: string;
  description: string;
  trainSpeedMultiplier: number;
  dwellMultiplier: number;
  crowdDensity: number;
  fanRpmMultiplier: number;
  deskLampIntensity: number;
  interiorLightMultiplier: number;
  ramPulseSpeed: number;
  cpuHeatIntensity: number;
  ambientTint: string;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  shortcutKey: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  description: string;
}

export interface QualityConfig {
  id: QualityLevel;
  label: string;
  maxDpr: number;
  shadowMapSize: number;
  bloomEnabled: boolean;
  smaaEnabled: boolean;
  dustCount: number;
  crowdScale: number;
}

export type InspectableKind =
  | 'train'
  | 'signal'
  | 'switch'
  | 'crossing'
  | 'station'
  | 'landmark'
  | 'robot';

export interface InspectableRef {
  kind: InspectableKind;
  id: string;
  title: string;
  subtitle: string;
  object?: THREE.Object3D;
}

export interface PerfMetrics {
  fps: number;
  drawCalls: number;
  triangles: number;
  activeTrains: number;
  activeCitizens: number;
  quality: QualityLevel;
}
