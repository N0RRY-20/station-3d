import * as THREE from 'three';
import type { InspectableRef, TrainConfig } from '../core/types';
import type { MaterialLibrary } from '../materials/materialLibrary';
import type { SimulationEngine } from '../simulation/simulationEngine';

interface CarVisual {
  group: THREE.Group;
  offsetFromHead: number;
  bogieFront: THREE.Group;
  bogieRear: THREE.Group;
  headlightGlow?: THREE.Mesh;
}

interface TrainVisualAssembly {
  id: string;
  root: THREE.Group;
  cars: CarVisual[];
  leadGroup: THREE.Group;
}

export interface TrainVisualsHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  getTrainObject: (trainId: string) => THREE.Object3D | undefined;
  update: (sim: SimulationEngine) => void;
}

function buildBogie(mats: MaterialLibrary, width: number): THREE.Group {
  const bogie = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.85, 0.045, 0.24),
    mats.obsidianChassis,
  );
  frame.position.y = 0.045;
  bogie.add(frame);

  const wheelGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.024, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  for (const wz of [-0.075, 0.075]) {
    for (const wx of [-0.115, 0.115]) {
      const wheel = new THREE.Mesh(wheelGeo, mats.railHeadSteel);
      wheel.position.set(wx, 0.036, wz);
      bogie.add(wheel);
    }
  }
  return bogie;
}

function buildPassengerOrLeadCar(
  cfg: TrainConfig,
  carIndex: number,
  mats: MaterialLibrary,
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  roofMat: THREE.Material,
  windowMat: THREE.Material,
): CarVisual {
  const group = new THREE.Group();
  const isLead = carIndex === 0;
  const isTail = carIndex === cfg.carCount - 1;
  const w = cfg.carWidth;
  const h = cfg.carHeight;
  const len = cfg.carLength;

  // Chassis underframe
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.055, len * 0.95), mats.obsidianChassis);
  chassis.position.y = 0.085;
  chassis.castShadow = true;
  group.add(chassis);

  // Main car body
  const bodyLen = isLead || isTail ? len * 0.84 : len * 0.96;
  const bodyZOffset = isLead ? -len * 0.07 : isTail ? len * 0.07 : 0;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, bodyLen), bodyMat);
  body.position.set(0, 0.11 + h * 0.36, bodyZOffset);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Brass / copper livery belt stripe along sides
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, 0.034, bodyLen + 0.008), accentMat);
  stripe.position.set(0, 0.165, bodyZOffset);
  group.add(stripe);

  // Curved / bevel roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.055, bodyLen * 0.97), roofMat);
  roof.position.set(0, 0.11 + h * 0.74, bodyZOffset);
  roof.castShadow = true;
  group.add(roof);

  // Roof HVAC / cooling fan pods
  for (const rz of [-bodyLen * 0.25, bodyLen * 0.25]) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.03, 0.16), mats.brushedSteel);
    hvac.position.set(0, 0.11 + h * 0.79, bodyZOffset + rz);
    group.add(hvac);
  }

  // Warm glowing passenger window band
  const winCount = 4;
  for (let wi = 0; wi < winCount; wi++) {
    const wz = bodyZOffset - bodyLen * 0.34 + (wi / (winCount - 1)) * (bodyLen * 0.68);
    const winMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, 0.09, 0.14), windowMat);
    winMesh.position.set(0, 0.11 + h * 0.44, wz);
    group.add(winMesh);
  }

  // Inter-car accordion bellows on coupled ends
  if (!isTail) {
    const bellows = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.62, 0.09), mats.chassisInner);
    bellows.position.set(0, 0.11 + h * 0.36, -len / 2 - cfg.couplingGap / 2);
    group.add(bellows);
  }

  let headlightGlow: THREE.Mesh | undefined;

  // Aerodynamic nose + cab visor + headlights on lead / tail
  if (isLead || isTail) {
    const dir = isLead ? 1 : -1;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.62, len * 0.18), bodyMat);
    nose.position.set(0, 0.11 + h * 0.3, dir * (len * 0.42));
    nose.rotation.x = dir * 0.22;
    nose.castShadow = true;
    group.add(nose);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.84, h * 0.24, 0.06),
      new THREE.MeshStandardMaterial({ color: '#11151d', roughness: 0.12, metalness: 0.8 }),
    );
    visor.position.set(0, 0.11 + h * 0.52, dir * (len * 0.45));
    visor.rotation.x = dir * 0.32;
    group.add(visor);

    if (isLead) {
      const hlMat = new THREE.MeshBasicMaterial({ color: '#fff3cf' });
      for (const hx of [-w * 0.28, w * 0.28]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), hlMat);
        lamp.position.set(hx, 0.17, len * 0.51);
        group.add(lamp);
      }
      // Subtle headlight beam cone
      const beamGeo = new THREE.ConeGeometry(0.24, 0.85, 16, 1, true);
      beamGeo.rotateX(-Math.PI / 2);
      const beamMat = new THREE.MeshBasicMaterial({
        color: '#ffe5a3',
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      headlightGlow = new THREE.Mesh(beamGeo, beamMat);
      headlightGlow.position.set(0, 0.16, len * 0.92);
      group.add(headlightGlow);
    } else {
      const tailMat = new THREE.MeshBasicMaterial({ color: '#ff4f52' });
      for (const hx of [-w * 0.28, w * 0.28]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), tailMat);
        lamp.position.set(hx, 0.17, -len * 0.51);
        group.add(lamp);
      }
    }
  }

  const bogieFront = buildBogie(mats, w);
  bogieFront.position.set(0, 0, cfg.bogieSpacing / 2);
  const bogieRear = buildBogie(mats, w);
  bogieRear.position.set(0, 0, -cfg.bogieSpacing / 2);
  group.add(bogieFront, bogieRear);

  return {
    group,
    offsetFromHead: -carIndex * (len + cfg.couplingGap) - len * 0.5,
    bogieFront,
    bogieRear,
    headlightGlow,
  };
}

function buildFreightFlatbedCar(
  cfg: TrainConfig,
  carIndex: number,
  mats: MaterialLibrary,
): CarVisual {
  const group = new THREE.Group();
  const w = cfg.carWidth;
  const len = cfg.carLength;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.06, len * 0.94), mats.obsidianChassis);
  deck.position.y = 0.095;
  deck.castShadow = true;
  group.add(deck);

  const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.028, len * 0.94), mats.weatheredCopper);
  sideTrim.position.y = 0.115;
  group.add(sideTrim);

  if (carIndex === 1) {
    // Copper wire spools cargo
    for (const sz of [-0.22, 0.22]) {
      const spool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.18, 14),
        mats.weatheredCopper,
      );
      spool.rotation.z = Math.PI / 2;
      spool.position.set(0, 0.22, sz);
      spool.castShadow = true;
      group.add(spool);
    }
  } else {
    // Microchip freight crates
    const crate = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.16, len * 0.62), mats.darkGranite);
    crate.position.y = 0.2;
    crate.castShadow = true;
    group.add(crate);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.17, 0.05), mats.polishedBrass);
    strap.position.y = 0.2;
    group.add(strap);
  }

  const bogieFront = buildBogie(mats, w);
  bogieFront.position.set(0, 0, cfg.bogieSpacing / 2);
  const bogieRear = buildBogie(mats, w);
  bogieRear.position.set(0, 0, -cfg.bogieSpacing / 2);
  group.add(bogieFront, bogieRear);

  return {
    group,
    offsetFromHead: -carIndex * (len + cfg.couplingGap) - len * 0.5,
    bogieFront,
    bogieRear,
  };
}

export function buildTrainVisuals(
  sim: SimulationEngine,
  mats: MaterialLibrary,
): TrainVisualsHandle {
  const group = new THREE.Group();
  group.name = 'TrainDynamicInstances';
  const interactables: THREE.Object3D[] = [];
  const trainAssemblies = new Map<string, TrainVisualAssembly>();

  for (const train of sim.trains.values()) {
    const cfg = train.config;
    const root = new THREE.Group();
    root.name = `Train_${cfg.id}`;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: cfg.liveryPrimary,
      roughness: 0.34,
      metalness: 0.45,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: cfg.liveryAccent,
      roughness: 0.25,
      metalness: 0.82,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: cfg.liveryRoof,
      roughness: 0.46,
      metalness: 0.5,
    });

    const cars: CarVisual[] = [];
    for (let i = 0; i < cfg.carCount; i++) {
      const car =
        cfg.serviceType === 'freight' && i > 0
          ? buildFreightFlatbedCar(cfg, i, mats)
          : buildPassengerOrLeadCar(cfg, i, mats, bodyMat, accentMat, roofMat, mats.warmWindowGlow);

      const ref: InspectableRef = {
        kind: 'train',
        id: cfg.id,
        title: cfg.name,
        subtitle: `${cfg.shortCode} • Click to inspect & follow`,
        object: car.group,
      };
      car.group.traverse((child) => {
        child.userData.inspectable = ref;
      });
      interactables.push(car.group);
      root.add(car.group);
      cars.push(car);
    }

    group.add(root);
    trainAssemblies.set(cfg.id, {
      id: cfg.id,
      root,
      cars,
      leadGroup: cars[0].group,
    });
  }

  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();
  const midPos = new THREE.Vector3();

  return {
    group,
    interactables,
    getTrainObject: (trainId: string) => trainAssemblies.get(trainId)?.leadGroup,
    update: (engine: SimulationEngine) => {
      for (const train of engine.trains.values()) {
        const asm = trainAssemblies.get(train.config.id);
        if (!asm) continue;

        const halfBogie = train.config.bogieSpacing * 0.5;
        for (const car of asm.cars) {
          const frontSample = engine.network.sampleWithOffset(
            train.currentEdgeId,
            train.distanceOnEdge,
            car.offsetFromHead + halfBogie,
            train.edgeHistory,
            engine.switches,
            train.config.routePreference,
          );
          const rearSample = engine.network.sampleWithOffset(
            train.currentEdgeId,
            train.distanceOnEdge,
            car.offsetFromHead - halfBogie,
            train.edgeHistory,
            engine.switches,
            train.config.routePreference,
          );

          midPos.copy(frontSample.position).add(rearSample.position).multiplyScalar(0.5);
          dirVec.copy(frontSample.position).sub(rearSample.position);
          if (dirVec.lengthSq() < 1e-6) {
            dirVec.copy(frontSample.tangent);
          } else {
            dirVec.normalize();
          }

          car.group.position.copy(midPos);
          car.group.up.copy(upVec);
          car.group.lookAt(
            midPos.x + dirVec.x,
            midPos.y + dirVec.y,
            midPos.z + dirVec.z,
          );
        }
      }
    },
  };
}
