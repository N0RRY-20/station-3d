import * as THREE from 'three';
import { WORLD } from '../core/config';
import type {
  CrossingId,
  StationDef,
  SwitchId,
  SwitchState,
  TrackEdge,
  TrackLevel,
  TrackNode,
} from '../core/types';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  normal: THREE.Vector3;
}

interface CompiledEdge {
  def: TrackEdge;
  curve: THREE.CatmullRomCurve3;
  length: number;
  samples: TrackSample[];
  sampleStep: number;
}

export class TrackNetwork {
  readonly nodes = new Map<string, TrackNode>();
  readonly edges = new Map<string, CompiledEdge>();
  readonly stations: StationDef[];

  constructor() {
    const rawNodes: TrackNode[] = [
      {
        id: 'N_SW1',
        position: [-2.85, WORLD.GROUND_Y, 2.85],
        level: 'ground',
        type: 'switch',
        connectedEdges: ['E_A_WEST_SOUTH', 'E_A_SOUTH_HERO', 'E_B_DIV_APPROACH'],
        label: 'Copper Junction Turnout',
      },
      {
        id: 'N_SW3',
        position: [2.25, WORLD.GROUND_Y, 2.85],
        level: 'ground',
        type: 'switch',
        connectedEdges: ['E_A_SOUTH_HERO', 'E_A_SE_CURVE', 'E_SIDING_MAIN'],
        label: 'Maintenance Siding Turnout',
      },
      {
        id: 'N_SW2',
        position: [5.95, WORLD.GROUND_Y, 0.45],
        level: 'ground',
        type: 'switch',
        connectedEdges: ['E_A_SE_CURVE', 'E_B_EAST_MERGE', 'E_A_EAST_TUNNEL'],
        label: 'East Converging Switch',
      },
      {
        id: 'N_EAST_TUNNEL',
        position: [7.45, WORLD.GROUND_Y, -1.65],
        level: 'ground',
        type: 'tunnel_portal',
        connectedEdges: ['E_A_EAST_TUNNEL', 'E_A_NE_CORRIDOR'],
        label: 'East Microchip Tunnel',
      },
      {
        id: 'N_MEM_GARDENS',
        position: [4.1, WORLD.GROUND_Y, -3.6],
        level: 'ground',
        type: 'station',
        connectedEdges: ['E_A_NE_CORRIDOR', 'E_A_NORTH_MAIN'],
        label: 'Memory Gardens Station',
      },
      {
        id: 'N_NW_CORNER',
        position: [-6.7, WORLD.GROUND_Y, -2.75],
        level: 'ground',
        type: 'waypoint',
        connectedEdges: ['E_A_NORTH_MAIN', 'E_A_WEST_NORTH'],
        label: 'North-West Heat Pipe Curve',
      },
      {
        id: 'N_PROC_SQ',
        position: [-7.3, WORLD.GROUND_Y, -0.55],
        level: 'ground',
        type: 'station',
        connectedEdges: ['E_A_WEST_NORTH', 'E_A_WEST_SOUTH'],
        label: 'Processor Square Station',
      },
      {
        id: 'N_CENTRAL_WEST',
        position: [-2.15, WORLD.GROUND_Y, -0.45],
        level: 'ground',
        type: 'waypoint',
        connectedEdges: ['E_B_DIV_APPROACH', 'E_B_CENTRAL_HALL'],
        label: 'Silicon Central West Throat',
      },
      {
        id: 'N_CENTRAL_EAST',
        position: [2.25, WORLD.GROUND_Y, -0.45],
        level: 'ground',
        type: 'station',
        connectedEdges: ['E_B_CENTRAL_HALL', 'E_B_EAST_MERGE'],
        label: 'Silicon Central East Throat',
      },
      {
        id: 'N_SIDING_END',
        position: [-1.55, WORLD.GROUND_Y, 4.05],
        level: 'siding',
        type: 'buffer_stop',
        connectedEdges: ['E_SIDING_MAIN'],
        label: 'Maintenance Spur Buffer Stop',
      },
      // Elevated Viaduct Loop C
      {
        id: 'N_EL_VIADUCT_W',
        position: [-3.65, WORLD.ELEVATED_Y, 1.32],
        level: 'elevated',
        type: 'waypoint',
        connectedEdges: ['E_C_WEST_ASCENT', 'E_C_GRAND_ARCH'],
        label: 'Grand Viaduct West Pier',
      },
      {
        id: 'N_EL_VIADUCT_E',
        position: [3.45, WORLD.ELEVATED_Y, 1.32],
        level: 'elevated',
        type: 'waypoint',
        connectedEdges: ['E_C_GRAND_ARCH', 'E_C_SE_SWEEP'],
        label: 'Grand Viaduct East Pier',
      },
      {
        id: 'N_EL_EAST_TUNNEL',
        position: [7.45, WORLD.ELEVATED_Y, -1.65],
        level: 'elevated',
        type: 'tunnel_portal',
        connectedEdges: ['E_C_SE_SWEEP', 'E_C_EAST_TUNNEL'],
        label: 'East Upper Tunnel Portal',
      },
      {
        id: 'N_EL_MEM_GARDENS',
        position: [4.1, WORLD.ELEVATED_Y, -4.25],
        level: 'elevated',
        type: 'station',
        connectedEdges: ['E_C_EAST_TUNNEL', 'E_C_NORTH_DECK'],
        label: 'Memory Gardens Upper Deck',
      },
      {
        id: 'N_EL_NORTH_W',
        position: [-4.8, WORLD.ELEVATED_Y, -4.18],
        level: 'elevated',
        type: 'waypoint',
        connectedEdges: ['E_C_NORTH_DECK', 'E_C_WEST_ASCENT'],
        label: 'North Upper Viaduct West',
      },
    ];

    for (const n of rawNodes) {
      this.nodes.set(n.id, n);
    }

    const rawEdges: Omit<TrackEdge, 'length'>[] = [
      // Loop A: Ground Outer Main
      {
        id: 'E_A_SOUTH_HERO',
        fromNode: 'N_SW1',
        toNode: 'N_SW3',
        level: 'ground',
        points: [
          [-2.85, WORLD.GROUND_Y, 2.85],
          [-1.55, WORLD.GROUND_Y, 2.85],
          [-0.25, WORLD.GROUND_Y, 2.85],
          [0.65, WORLD.GROUND_Y, 2.85],
          [1.55, WORLD.GROUND_Y, 2.85],
          [2.25, WORLD.GROUND_Y, 2.85],
        ],
        maxSpeed: 2.5,
        nextDefaultEdge: 'E_A_SE_CURVE',
        stationId: 'STN_COPPER_JUNCTION',
        stationStopDist: 1.3,
        crossingId: 'CR-1',
        crossingDist: 3.5,
        signalId: 'SIG_CR1_WEST',
      },
      {
        id: 'E_A_SE_CURVE',
        fromNode: 'N_SW3',
        toNode: 'N_SW2',
        level: 'ground',
        points: [
          [2.25, WORLD.GROUND_Y, 2.85],
          [3.65, WORLD.GROUND_Y, 2.85],
          [4.95, WORLD.GROUND_Y, 2.65],
          [5.68, WORLD.GROUND_Y, 1.92],
          [5.95, WORLD.GROUND_Y, 1.08],
          [5.95, WORLD.GROUND_Y, 0.45],
        ],
        maxSpeed: 2.3,
        nextDefaultEdge: 'E_A_EAST_TUNNEL',
        signalId: 'SIG_SW2_SOUTH',
      },
      {
        id: 'E_A_EAST_TUNNEL',
        fromNode: 'N_SW2',
        toNode: 'N_EAST_TUNNEL',
        level: 'ground',
        points: [
          [5.95, WORLD.GROUND_Y, 0.45],
          [6.15, WORLD.GROUND_Y, -0.18],
          [6.75, WORLD.GROUND_Y, -0.78],
          [7.25, WORLD.GROUND_Y, -1.2],
          [7.45, WORLD.GROUND_Y, -1.65],
        ],
        maxSpeed: 2.4,
        nextDefaultEdge: 'E_A_NE_CORRIDOR',
      },
      {
        id: 'E_A_NE_CORRIDOR',
        fromNode: 'N_EAST_TUNNEL',
        toNode: 'N_MEM_GARDENS',
        level: 'ground',
        points: [
          [7.45, WORLD.GROUND_Y, -1.65],
          [7.55, WORLD.GROUND_Y, -2.55],
          [7.05, WORLD.GROUND_Y, -3.28],
          [5.85, WORLD.GROUND_Y, -3.56],
          [4.1, WORLD.GROUND_Y, -3.6],
        ],
        maxSpeed: 2.4,
        nextDefaultEdge: 'E_A_NORTH_MAIN',
        stationId: 'STN_MEMORY_GARDENS',
        stationStopDist: 3.45,
        signalId: 'SIG_NE_MEM',
      },
      {
        id: 'E_A_NORTH_MAIN',
        fromNode: 'N_MEM_GARDENS',
        toNode: 'N_NW_CORNER',
        level: 'ground',
        points: [
          [4.1, WORLD.GROUND_Y, -3.6],
          [1.9, WORLD.GROUND_Y, -3.62],
          [-0.8, WORLD.GROUND_Y, -3.62],
          [-3.4, WORLD.GROUND_Y, -3.58],
          [-5.45, WORLD.GROUND_Y, -3.42],
          [-6.7, WORLD.GROUND_Y, -2.75],
        ],
        maxSpeed: 2.6,
        nextDefaultEdge: 'E_A_WEST_NORTH',
      },
      {
        id: 'E_A_WEST_NORTH',
        fromNode: 'N_NW_CORNER',
        toNode: 'N_PROC_SQ',
        level: 'ground',
        points: [
          [-6.7, WORLD.GROUND_Y, -2.75],
          [-7.18, WORLD.GROUND_Y, -2.1],
          [-7.32, WORLD.GROUND_Y, -1.3],
          [-7.3, WORLD.GROUND_Y, -0.55],
        ],
        maxSpeed: 2.2,
        nextDefaultEdge: 'E_A_WEST_SOUTH',
        stationId: 'STN_PROCESSOR_SQUARE',
        stationStopDist: 2.05,
      },
      {
        id: 'E_A_WEST_SOUTH',
        fromNode: 'N_PROC_SQ',
        toNode: 'N_SW1',
        level: 'ground',
        points: [
          [-7.3, WORLD.GROUND_Y, -0.55],
          [-7.28, WORLD.GROUND_Y, 0.55],
          [-7.05, WORLD.GROUND_Y, 1.65],
          [-6.25, WORLD.GROUND_Y, 2.48],
          [-4.75, WORLD.GROUND_Y, 2.82],
          [-3.55, WORLD.GROUND_Y, 2.85],
          [-2.85, WORLD.GROUND_Y, 2.85],
        ],
        maxSpeed: 2.25,
        nextDefaultEdge: 'E_A_SOUTH_HERO',
        crossingId: 'CR-3',
        crossingDist: 1.55,
        signalId: 'SIG_SW1_ENTRY',
      },
      // Loop B: Silicon Central Hall Branch
      {
        id: 'E_B_DIV_APPROACH',
        fromNode: 'N_SW1',
        toNode: 'N_CENTRAL_WEST',
        level: 'ground',
        points: [
          [-2.85, WORLD.GROUND_Y, 2.85],
          [-2.2, WORLD.GROUND_Y, 2.8],
          [-2.35, WORLD.GROUND_Y, 1.85],
          [-2.62, WORLD.GROUND_Y, 0.72],
          [-2.58, WORLD.GROUND_Y, -0.15],
          [-2.15, WORLD.GROUND_Y, -0.45],
        ],
        maxSpeed: 1.9,
        nextDefaultEdge: 'E_B_CENTRAL_HALL',
        signalId: 'SIG_CENTRAL_APPROACH',
      },
      {
        id: 'E_B_CENTRAL_HALL',
        fromNode: 'N_CENTRAL_WEST',
        toNode: 'N_CENTRAL_EAST',
        level: 'ground',
        points: [
          [-2.15, WORLD.GROUND_Y, -0.45],
          [-1.05, WORLD.GROUND_Y, -0.45],
          [0.05, WORLD.GROUND_Y, -0.45],
          [1.15, WORLD.GROUND_Y, -0.45],
          [2.25, WORLD.GROUND_Y, -0.45],
        ],
        maxSpeed: 1.85,
        nextDefaultEdge: 'E_B_EAST_MERGE',
        stationId: 'STN_SILICON_CENTRAL',
        stationStopDist: 2.35,
        crossingId: 'CR-2',
        crossingDist: 3.7,
        signalId: 'SIG_CENTRAL_EXIT',
      },
      {
        id: 'E_B_EAST_MERGE',
        fromNode: 'N_CENTRAL_EAST',
        toNode: 'N_SW2',
        level: 'ground',
        points: [
          [2.25, WORLD.GROUND_Y, -0.45],
          [3.55, WORLD.GROUND_Y, -0.45],
          [4.85, WORLD.GROUND_Y, -0.25],
          [5.62, WORLD.GROUND_Y, 0.08],
          [5.95, WORLD.GROUND_Y, 0.45],
        ],
        maxSpeed: 2.0,
        nextDefaultEdge: 'E_A_EAST_TUNNEL',
      },
      // Maintenance Siding Spur
      {
        id: 'E_SIDING_MAIN',
        fromNode: 'N_SW3',
        toNode: 'N_SIDING_END',
        level: 'siding',
        points: [
          [2.25, WORLD.GROUND_Y, 2.85],
          [1.65, WORLD.GROUND_Y, 2.98],
          [0.75, WORLD.GROUND_Y, 3.45],
          [-0.45, WORLD.GROUND_Y, 3.92],
          [-1.55, WORLD.GROUND_Y, 4.05],
        ],
        maxSpeed: 1.2,
        nextDefaultEdge: 'E_SIDING_MAIN',
      },
      // Loop C: Elevated Express Viaduct
      {
        id: 'E_C_GRAND_ARCH',
        fromNode: 'N_EL_VIADUCT_W',
        toNode: 'N_EL_VIADUCT_E',
        level: 'elevated',
        points: [
          [-3.65, WORLD.ELEVATED_Y, 1.32],
          [-1.8, WORLD.ELEVATED_Y, 1.32],
          [0.0, WORLD.ELEVATED_Y, 1.32],
          [1.8, WORLD.ELEVATED_Y, 1.32],
          [3.45, WORLD.ELEVATED_Y, 1.32],
        ],
        maxSpeed: 3.6,
        nextDefaultEdge: 'E_C_SE_SWEEP',
        signalId: 'SIG_EL_VIADUCT_E',
      },
      {
        id: 'E_C_SE_SWEEP',
        fromNode: 'N_EL_VIADUCT_E',
        toNode: 'N_EL_EAST_TUNNEL',
        level: 'elevated',
        points: [
          [3.45, WORLD.ELEVATED_Y, 1.32],
          [5.15, WORLD.ELEVATED_Y, 1.28],
          [6.45, WORLD.ELEVATED_Y, 0.65],
          [7.22, WORLD.ELEVATED_Y, -0.35],
          [7.45, WORLD.ELEVATED_Y, -1.65],
        ],
        maxSpeed: 3.3,
        nextDefaultEdge: 'E_C_EAST_TUNNEL',
      },
      {
        id: 'E_C_EAST_TUNNEL',
        fromNode: 'N_EL_EAST_TUNNEL',
        toNode: 'N_EL_MEM_GARDENS',
        level: 'elevated',
        points: [
          [7.45, WORLD.ELEVATED_Y, -1.65],
          [7.48, WORLD.ELEVATED_Y, -2.85],
          [6.85, WORLD.ELEVATED_Y, -3.78],
          [5.6, WORLD.ELEVATED_Y, -4.18],
          [4.1, WORLD.ELEVATED_Y, -4.25],
        ],
        maxSpeed: 3.2,
        nextDefaultEdge: 'E_C_NORTH_DECK',
        stationId: 'STN_MEMORY_GARDENS_UPPER',
        stationStopDist: 3.9,
      },
      {
        id: 'E_C_NORTH_DECK',
        fromNode: 'N_EL_MEM_GARDENS',
        toNode: 'N_EL_NORTH_W',
        level: 'elevated',
        points: [
          [4.1, WORLD.ELEVATED_Y, -4.25],
          [1.8, WORLD.ELEVATED_Y, -4.28],
          [-0.6, WORLD.ELEVATED_Y, -4.28],
          [-2.8, WORLD.ELEVATED_Y, -4.25],
          [-4.8, WORLD.ELEVATED_Y, -4.18],
        ],
        maxSpeed: 3.6,
        nextDefaultEdge: 'E_C_WEST_ASCENT',
        signalId: 'SIG_EL_NORTH',
      },
      {
        id: 'E_C_WEST_ASCENT',
        fromNode: 'N_EL_NORTH_W',
        toNode: 'N_EL_VIADUCT_W',
        level: 'elevated',
        points: [
          [-4.8, WORLD.ELEVATED_Y, -4.18],
          [-6.25, WORLD.ELEVATED_Y, -3.75],
          [-6.95, WORLD.ELEVATED_Y, -2.25],
          [-6.85, WORLD.ELEVATED_Y, -0.35],
          [-6.05, WORLD.ELEVATED_Y, 0.85],
          [-4.95, WORLD.ELEVATED_Y, 1.28],
          [-3.65, WORLD.ELEVATED_Y, 1.32],
        ],
        maxSpeed: 3.2,
        nextDefaultEdge: 'E_C_GRAND_ARCH',
      },
    ];

    for (const def of rawEdges) {
      const vecPoints = def.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(vecPoints, false, 'catmullrom', 0.35);
      const length = curve.getLength();
      const sampleCount = Math.max(40, Math.ceil(length * 24));
      const sampleStep = length / sampleCount;
      const samples: TrackSample[] = [];
      const up = new THREE.Vector3(0, 1, 0);

      for (let i = 0; i <= sampleCount; i++) {
        const u = Math.min(1, i / sampleCount);
        const position = curve.getPointAt(u);
        const tangent = curve.getTangentAt(u).normalize();
        const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
        const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();
        samples.push({ position, tangent, right, normal });
      }

      this.edges.set(def.id, {
        def: { ...def, length },
        curve,
        length,
        samples,
        sampleStep,
      });
    }

    this.stations = [
      {
        id: 'STN_COPPER_JUNCTION',
        name: 'Copper Junction',
        shortCode: 'CPJ',
        edgeId: 'E_A_SOUTH_HERO',
        stopFraction: 0.25,
        platformSide: 'left',
        platformLength: 2.35,
        platformWidth: 0.62,
        defaultDwellSeconds: 4.5,
        capacity: 55,
        level: 'ground',
        position: [-1.55, WORLD.GROUND_Y, 2.42],
      },
      {
        id: 'STN_SILICON_CENTRAL',
        name: 'Silicon Central Grand Station',
        shortCode: 'SLG',
        edgeId: 'E_B_CENTRAL_HALL',
        stopFraction: 0.54,
        platformSide: 'both',
        platformLength: 3.8,
        platformWidth: 0.85,
        defaultDwellSeconds: 5.2,
        capacity: 110,
        level: 'ground',
        position: [0.05, WORLD.GROUND_Y, -0.45],
      },
      {
        id: 'STN_MEMORY_GARDENS',
        name: 'Memory Gardens',
        shortCode: 'MGD',
        edgeId: 'E_A_NE_CORRIDOR',
        stopFraction: 0.86,
        platformSide: 'right',
        platformLength: 2.5,
        platformWidth: 0.62,
        defaultDwellSeconds: 4.5,
        capacity: 64,
        level: 'ground',
        position: [4.75, WORLD.GROUND_Y, -3.15],
      },
      {
        id: 'STN_MEMORY_GARDENS_UPPER',
        name: 'Memory Gardens Express Deck',
        shortCode: 'MGX',
        edgeId: 'E_C_EAST_TUNNEL',
        stopFraction: 0.9,
        platformSide: 'left',
        platformLength: 2.9,
        platformWidth: 0.58,
        defaultDwellSeconds: 4.0,
        capacity: 72,
        level: 'elevated',
        position: [4.4, WORLD.ELEVATED_Y, -4.68],
      },
      {
        id: 'STN_PROCESSOR_SQUARE',
        name: 'Processor Square',
        shortCode: 'PRQ',
        edgeId: 'E_A_WEST_NORTH',
        stopFraction: 0.88,
        platformSide: 'right',
        platformLength: 2.4,
        platformWidth: 0.64,
        defaultDwellSeconds: 4.5,
        capacity: 60,
        level: 'ground',
        position: [-6.82, WORLD.GROUND_Y, -0.95],
      },
    ];
  }

  getEdge(edgeId: string): CompiledEdge {
    const edge = this.edges.get(edgeId);
    if (!edge) {
      throw new Error(`Unknown track edge: ${edgeId}`);
    }
    return edge;
  }

  getEdgesByLevel(level: TrackLevel): CompiledEdge[] {
    return Array.from(this.edges.values()).filter((e) => e.def.level === level);
  }

  getEdgeLength(edgeId: string): number {
    return this.getEdge(edgeId).length;
  }

  /** Fast O(1) interpolated sample along a track edge by arc distance. */
  sampleAt(edgeId: string, dist: number): TrackSample {
    const edge = this.getEdge(edgeId);
    const clamped = Math.max(0, Math.min(edge.length, dist));
    const exactIdx = clamped / edge.sampleStep;
    const i0 = Math.min(edge.samples.length - 1, Math.floor(exactIdx));
    const i1 = Math.min(edge.samples.length - 1, i0 + 1);
    const alpha = exactIdx - i0;

    if (i0 === i1 || alpha <= 0.0001) {
      const s = edge.samples[i0];
      return {
        position: s.position.clone(),
        tangent: s.tangent.clone(),
        right: s.right.clone(),
        normal: s.normal.clone(),
      };
    }

    const s0 = edge.samples[i0];
    const s1 = edge.samples[i1];
    const position = s0.position.clone().lerp(s1.position, alpha);
    const tangent = s0.tangent.clone().lerp(s1.tangent, alpha).normalize();
    const right = s0.right.clone().lerp(s1.right, alpha).normalize();
    const normal = s0.normal.clone().lerp(s1.normal, alpha).normalize();
    return { position, tangent, right, normal };
  }

  /**
   * Resolves a distance offset (positive or negative) relative to the train's
   * current edge and edgeHistory so articulated bogies track across switch joints cleanly.
   */
  sampleWithOffset(
    currentEdgeId: string,
    currentDist: number,
    offset: number,
    edgeHistory: string[],
    switchStates: Map<SwitchId, SwitchState>,
    routePref: 'loop_a' | 'loop_b' | 'loop_c',
  ): TrackSample {
    let edgeId = currentEdgeId;
    let dist = currentDist + offset;

    let guard = 0;
    while (dist < 0 && guard < 6) {
      guard++;
      const curIdx = edgeHistory.lastIndexOf(edgeId);
      const prevEdgeId = curIdx > 0 ? edgeHistory[curIdx - 1] : this.getPreviousDefaultEdge(edgeId, routePref);
      const prevLen = this.getEdgeLength(prevEdgeId);
      edgeId = prevEdgeId;
      dist += prevLen;
    }

    guard = 0;
    while (dist > this.getEdgeLength(edgeId) && guard < 6) {
      guard++;
      dist -= this.getEdgeLength(edgeId);
      edgeId = this.getNextEdge(edgeId, switchStates);
    }

    return this.sampleAt(edgeId, dist);
  }

  getNextEdge(edgeId: string, switchStates: Map<SwitchId, SwitchState>): string {
    if (edgeId === 'E_A_WEST_SOUTH') {
      const sw1 = switchStates.get('SW-1');
      if (sw1?.branch === 'diverge') return 'E_B_DIV_APPROACH';
      return 'E_A_SOUTH_HERO';
    }
    if (edgeId === 'E_A_SOUTH_HERO') {
      const sw3 = switchStates.get('SW-3');
      if (sw3?.branch === 'diverge') return 'E_SIDING_MAIN';
      return 'E_A_SE_CURVE';
    }
    return this.getEdge(edgeId).def.nextDefaultEdge;
  }

  getPreviousDefaultEdge(edgeId: string, routePref: 'loop_a' | 'loop_b' | 'loop_c'): string {
    switch (edgeId) {
      case 'E_A_SOUTH_HERO':
        return 'E_A_WEST_SOUTH';
      case 'E_B_DIV_APPROACH':
        return 'E_A_WEST_SOUTH';
      case 'E_A_EAST_TUNNEL':
        return routePref === 'loop_b' ? 'E_B_EAST_MERGE' : 'E_A_SE_CURVE';
      default: {
        for (const edge of this.edges.values()) {
          if (edge.def.nextDefaultEdge === edgeId) {
            return edge.def.id;
          }
        }
        return edgeId;
      }
    }
  }

  /** Minimum horizontal clearance from any ground/siding spline sample (used to avoid pillar collisions). */
  getMinGroundDistanceXZ(x: number, z: number): number {
    let minD2 = Infinity;
    for (const edge of this.edges.values()) {
      if (edge.def.level === 'elevated') continue;
      for (const s of edge.samples) {
        const dx = s.position.x - x;
        const dz = s.position.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) minD2 = d2;
      }
    }
    return Math.sqrt(minD2);
  }

  /** Maps world (x, z) into SVG map coordinates (viewBox 0 0 380 215). */
  projectToSvg(x: number, z: number): [number, number] {
    const minX = -8.6;
    const maxX = 8.6;
    const minZ = -5.1;
    const maxZ = 4.7;
    const u = (x - minX) / (maxX - minX);
    const v = (z - minZ) / (maxZ - minZ);
    return [Number((24 + u * 332).toFixed(1)), Number((18 + v * 179).toFixed(1))];
  }

  buildSvgPath(edgeId: string): string {
    const edge = this.getEdge(edgeId);
    const step = Math.max(1, Math.floor(edge.samples.length / 26));
    const cmds: string[] = [];
    for (let i = 0; i < edge.samples.length; i += step) {
      const [sx, sy] = this.projectToSvg(edge.samples[i].position.x, edge.samples[i].position.z);
      cmds.push(`${i === 0 ? 'M' : 'L'}${sx} ${sy}`);
    }
    const last = edge.samples[edge.samples.length - 1];
    const [lx, ly] = this.projectToSvg(last.position.x, last.position.z);
    cmds.push(`L${lx} ${ly}`);
    return cmds.join(' ');
  }

  getCrossingWorldInfo(id: CrossingId): {
    edgeId: string;
    dist: number;
    position: [number, number, number];
    rotationY: number;
  } {
    for (const edge of this.edges.values()) {
      if (edge.def.crossingId === id && edge.def.crossingDist !== undefined) {
        const sample = this.sampleAt(edge.def.id, edge.def.crossingDist);
        const rotY = Math.atan2(sample.tangent.x, sample.tangent.z);
        return {
          edgeId: edge.def.id,
          dist: edge.def.crossingDist,
          position: [sample.position.x, sample.position.y, sample.position.z],
          rotationY: rotY,
        };
      }
    }
    throw new Error(`Missing crossing geometry for ${id}`);
  }
}
