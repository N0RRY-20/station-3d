import * as THREE from 'three';
import { SeededRandom } from '../core/seededRandom';
import type { CrossingId } from '../core/types';
import type { SimulationEngine } from '../simulation/simulationEngine';

interface StrollingCitizen {
  mesh: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  center: THREE.Vector3;
  axis: THREE.Vector3;
  span: number;
  phase: number;
  speed: number;
  idleRatio: number;
}

interface CrossingPedestrian {
  mesh: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  crossingId: CrossingId;
  side: 1 | -1;
  lateralOffset: number;
  queueDist: number;
  progress: number; // -1..1 across track
  speed: number;
  phase: number;
}

export interface CrowdSystemHandle {
  group: THREE.Group;
  getActiveCount: () => number;
  update: (sim: SimulationEngine, dt: number, elapsed: number, crowdScale: number) => void;
}

const COAT_COLORS = ['#c4a373', '#425263', '#8c4b3c', '#3c4d44', '#b8834d', '#585263', '#d4c8b4'];

function buildCitizenMesh(rng: SeededRandom, withSuitcase: boolean): {
  mesh: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({
    color: rng.pick(COAT_COLORS),
    roughness: 0.78,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#d8b496', roughness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.85 });

  const legGeo = new THREE.BoxGeometry(0.018, 0.042, 0.018);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.011, 0.021, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.011, 0.021, 0);
  g.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.062, 0.028), coatMat);
  torso.position.y = 0.072;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), skinMat);
  head.position.y = 0.118;
  g.add(head);

  if (withSuitcase) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.032, 0.026),
      new THREE.MeshStandardMaterial({ color: '#8a5a36', roughness: 0.6 }),
    );
    bag.position.set(0.028, 0.025, 0);
    g.add(bag);
  }

  return { mesh: g, leftLeg, rightLeg };
}

export function buildCrowdSystem(sim: SimulationEngine): CrowdSystemHandle {
  const group = new THREE.Group();
  group.name = 'SiliconExpressCrowdSystem';
  const rng = new SeededRandom(7788);

  const strollers: StrollingCitizen[] = [];
  const crossers: CrossingPedestrian[] = [];

  // 1. Platform commuters at stations
  const platformZones: Array<{ center: [number, number, number]; axis: [number, number, number]; span: number; count: number }> = [
    { center: [0.05, 0.12, 0.18], axis: [1, 0, 0], span: 1.7, count: 18 },
    { center: [0.05, 0.12, -1.08], axis: [1, 0, 0], span: 1.7, count: 14 },
    { center: [-1.45, 0.08, 2.38], axis: [1, 0, 0], span: 0.82, count: 10 },
    { center: [4.35, 0.08, -3.12], axis: [1, 0, 0], span: 0.9, count: 9 },
    { center: [4.1, 1.66, -4.74], axis: [1, 0, 0], span: 0.95, count: 8 },
    { center: [-6.78, 0.08, -0.85], axis: [0, 0, 1], span: 0.85, count: 9 },
  ];

  for (const zone of platformZones) {
    for (let i = 0; i < zone.count; i++) {
      const { mesh, leftLeg, rightLeg } = buildCitizenMesh(rng, rng.next() > 0.68);
      const zJitter = rng.range(-0.14, 0.14);
      const c = new THREE.Vector3(
        zone.center[0] + (zone.axis[0] === 0 ? zJitter : 0),
        zone.center[1],
        zone.center[2] + (zone.axis[2] === 0 ? zJitter : 0),
      );
      mesh.position.copy(c);
      group.add(mesh);
      strollers.push({
        mesh,
        leftLeg,
        rightLeg,
        center: c,
        axis: new THREE.Vector3(...zone.axis).normalize(),
        span: zone.span,
        phase: rng.range(0, Math.PI * 2),
        speed: rng.range(0.35, 0.68),
        idleRatio: rng.range(0.25, 0.55),
      });
    }
  }

  // 2. Pedestrian Crossing Groups at CR-1, CR-2, CR-3
  for (const cr of sim.crossings.values()) {
    const count = cr.id === 'CR-1' ? 10 : 6;
    for (let i = 0; i < count; i++) {
      const side: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const { mesh, leftLeg, rightLeg } = buildCitizenMesh(rng, rng.next() > 0.72);
      group.add(mesh);
      crossers.push({
        mesh,
        leftLeg,
        rightLeg,
        crossingId: cr.id,
        side,
        lateralOffset: rng.range(-0.2, 0.2),
        queueDist: rng.range(0.48, 0.75),
        progress: side,
        speed: rng.range(0.6, 0.95),
        phase: rng.range(0, Math.PI * 2),
      });
    }
  }

  let activeCount = strollers.length + crossers.length;

  return {
    group,
    getActiveCount: () => activeCount,
    update: (engine: SimulationEngine, dt: number, elapsed: number, crowdScale: number) => {
      const scenario = engine.getScenario();
      const targetRatio = Math.min(1, Math.max(0.15, scenario.crowdDensity * crowdScale));
      let visibleTotal = 0;

      // Update strolling platform commuters
      const visibleStrollers = Math.round(strollers.length * targetRatio);
      for (let i = 0; i < strollers.length; i++) {
        const s = strollers[i];
        const show = i < visibleStrollers;
        s.mesh.visible = show;
        if (!show) continue;
        visibleTotal++;

        const wave = Math.sin(elapsed * s.speed + s.phase);
        const dir = Math.cos(elapsed * s.speed + s.phase);
        const isWaiting = Math.abs(wave) > 1 - s.idleRatio * 0.4;

        s.mesh.position
          .copy(s.center)
          .addScaledVector(s.axis, wave * s.span * 0.8);

        if (!isWaiting) {
          const swing = Math.sin(elapsed * 9.5 + s.phase) * 0.38;
          s.leftLeg.rotation.x = swing;
          s.rightLeg.rotation.x = -swing;
          const lookDir = dir >= 0 ? s.axis : s.axis.clone().negate();
          s.mesh.rotation.y = Math.atan2(lookDir.x, lookDir.z);
        } else {
          s.leftLeg.rotation.x = 0;
          s.rightLeg.rotation.x = 0;
        }
      }

      // Update crossing pedestrians synced to crossing state machine
      const visibleCrossers = Math.round(crossers.length * targetRatio);
      for (let i = 0; i < crossers.length; i++) {
        const p = crossers[i];
        const show = i < visibleCrossers;
        p.mesh.visible = show;
        if (!show) continue;
        visibleTotal++;

        const cr = engine.crossings.get(p.crossingId);
        if (!cr) continue;

        const isCrossingOpen = cr.phase === 'pedestrians_crossing';
        const cosR = Math.cos(cr.rotationY);
        const sinR = Math.sin(cr.rotationY);
        // Crossing perpendicular direction (track right vector)
        const rightX = cosR;
        const rightZ = -sinR;
        const fwdX = sinR;
        const fwdZ = cosR;

        if (isCrossingOpen) {
          // Walk across from p.side to -p.side
          const targetSide = -p.side;
          const step = dt * p.speed * 1.45;
          if (Math.abs(targetSide - p.progress) > 0.04) {
            p.progress += Math.sign(targetSide - p.progress) * step;
            const swing = Math.sin(elapsed * 11 + p.phase) * 0.45;
            p.leftLeg.rotation.x = swing;
            p.rightLeg.rotation.x = -swing;
          } else {
            // Reached opposite side -> flip target for next cycle
            p.side = targetSide as 1 | -1;
            p.leftLeg.rotation.x = 0;
            p.rightLeg.rotation.x = 0;
          }
          const worldDist = p.progress * p.queueDist;
          p.mesh.position.set(
            cr.position[0] + rightX * worldDist + fwdX * p.lateralOffset,
            cr.position[1] - 0.01,
            cr.position[2] + rightZ * worldDist + fwdZ * p.lateralOffset,
          );
          const walkSign = -p.side;
          p.mesh.rotation.y = Math.atan2(rightX * walkSign, rightZ * walkSign);
        } else {
          // Queue safely behind the gates
          p.progress += (p.side - p.progress) * Math.min(1, dt * 4);
          const worldDist = p.progress * p.queueDist;
          p.mesh.position.set(
            cr.position[0] + rightX * worldDist + fwdX * p.lateralOffset,
            cr.position[1] - 0.01,
            cr.position[2] + rightZ * worldDist + fwdZ * p.lateralOffset,
          );
          p.leftLeg.rotation.x = 0;
          p.rightLeg.rotation.x = 0;
          p.mesh.rotation.y = Math.atan2(-rightX * p.side, -rightZ * p.side);
        }
      }

      activeCount = visibleTotal;
    },
  };
}
