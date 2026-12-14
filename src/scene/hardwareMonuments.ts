import * as THREE from 'three';
import { WORLD } from '../core/config';
import type { InspectableRef } from '../core/types';
import type { MaterialLibrary } from '../materials/materialLibrary';

export interface HardwareMonumentsHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  cpuGlowRing: THREE.Mesh;
  update: (elapsed: number, ramPulseSpeed: number, cpuHeatIntensity: number) => void;
}

function tagInteractable(obj: THREE.Object3D, info: Omit<InspectableRef, 'object'>): THREE.Object3D {
  obj.userData.inspectable = { ...info, object: obj };
  return obj;
}

export function buildHardwareMonuments(mats: MaterialLibrary): HardwareMonumentsHandle {
  const group = new THREE.Group();
  group.name = 'HardwareMonuments';
  const interactables: THREE.Object3D[] = [];

  const backZ = -5.42;

  // 1. Vertical Motherboard Backplane
  const backplane = new THREE.Mesh(new THREE.PlaneGeometry(18.1, 11.1), mats.pcbBackplane);
  backplane.position.set(0, 5.45, backZ);
  backplane.receiveShadow = true;
  group.add(backplane);

  // 2. Horizontal Motherboard Deck Floor (y = 0)
  const deckFloor = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.14, 10.6), mats.pcbDeckFloor);
  deckFloor.position.set(0, -0.07, -0.15);
  deckFloor.receiveShadow = true;
  group.add(deckFloor);

  // 3. CPU Monument Socket (center-back)
  const cpuGroup = new THREE.Group();
  cpuGroup.name = 'CpuMonumentSocket';
  cpuGroup.position.set(-0.35, 6.25, backZ + 0.18);

  const socketFrame = new THREE.Mesh(new THREE.BoxGeometry(3.15, 3.15, 0.24), mats.obsidianChassis);
  socketFrame.castShadow = true;
  cpuGroup.add(socketFrame);

  const retentionBracket = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.55, 0.28), mats.darkGranite);
  retentionBracket.position.z = 0.06;
  cpuGroup.add(retentionBracket);

  const cpuIhs = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.05, 0.34), mats.cpuIhs);
  cpuIhs.position.z = 0.11;
  cpuIhs.castShadow = true;
  cpuGroup.add(cpuIhs);

  // Glowing thermal perimeter frame (4 sleek edge bars around IHS)
  const cpuGlowMat = mats.cpuHeatGlow.clone();
  const cpuGlowRing = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.07, 0.08), cpuGlowMat);
  cpuGlowRing.position.set(0, 1.16, 0.2);
  const cpuGlowBot = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.07, 0.08), cpuGlowMat);
  cpuGlowBot.position.set(0, -1.16, 0.2);
  const cpuGlowL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.38, 0.08), cpuGlowMat);
  cpuGlowL.position.set(-1.16, 0, 0.2);
  const cpuGlowR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.38, 0.08), cpuGlowMat);
  cpuGlowR.position.set(1.16, 0, 0.2);
  cpuGroup.add(cpuGlowRing, cpuGlowBot, cpuGlowL, cpuGlowR);

  // Corner mounting screws
  for (const [sx, sy] of [
    [-1.32, 1.32],
    [1.32, 1.32],
    [-1.32, -1.32],
    [1.32, -1.32],
  ]) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 12), mats.brushedSteel);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(sx, sy, 0.08);
    cpuGroup.add(screw);
  }

  // CPU Inspection Gantry shelf beneath socket
  const gantryDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.85), mats.obsidianChassis);
  gantryDeck.position.set(0, -1.8, 0.42);
  cpuGroup.add(gantryDeck);
  const gantryRail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.06), mats.polishedBrass);
  gantryRail.position.set(0, -1.55, 0.82);
  cpuGroup.add(gantryRail);

  interactables.push(
    tagInteractable(cpuGroup, {
      kind: 'landmark',
      id: 'hw_cpu_socket',
      title: 'CPU Monument Socket SX-9900X',
      subtitle: 'Central compute monolith & inspection gantry',
    }),
  );
  group.add(cpuGroup);

  // 4. VRM Cooling Fin Array (left of CPU)
  const vrmGroup = new THREE.Group();
  vrmGroup.name = 'VrmHeatsink';
  vrmGroup.position.set(-3.15, 6.25, backZ + 0.48);

  const finGeo = new THREE.BoxGeometry(0.045, 2.85, 0.72);
  const finCount = 26;
  const fins = new THREE.InstancedMesh(finGeo, mats.brushedSteel, finCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < finCount; i++) {
    dummy.position.set(-0.95 + i * 0.076, 0, 0);
    dummy.updateMatrix();
    fins.setMatrixAt(i, dummy.matrix);
  }
  fins.castShadow = true;
  vrmGroup.add(fins);

  const vrmTopCap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.82), mats.obsidianChassis);
  vrmTopCap.position.y = 1.48;
  const vrmBotCap = vrmTopCap.clone();
  vrmBotCap.position.y = -1.48;
  vrmGroup.add(vrmTopCap, vrmBotCap);

  interactables.push(
    tagInteractable(vrmGroup, {
      kind: 'landmark',
      id: 'hw_vrm_heatsink',
      title: 'VRM Cooling Fin Array',
      subtitle: 'High-density brushed aluminum power radiator',
    }),
  );
  group.add(vrmGroup);

  // 5. Copper Thermal Heat Pipes (sweeping from floor to ceiling on the left)
  const pipeGroup = new THREE.Group();
  pipeGroup.name = 'CopperHeatPipes';
  const pipeXs = [-5.05, -4.78, -4.51, -4.24];
  for (let i = 0; i < pipeXs.length; i++) {
    const px = pipeXs[i];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 0.1, backZ + 0.45),
      new THREE.Vector3(px, 2.5, backZ + 0.45),
      new THREE.Vector3(px + 0.05, 5.8, backZ + 0.5),
      new THREE.Vector3(px - 0.12, 8.6, backZ + 0.72),
      new THREE.Vector3(px - 0.3, WORLD.CASE_MAX_Y - 0.45, backZ + 1.25),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.11, 14, false), mats.weatheredCopper);
    tube.castShadow = true;
    pipeGroup.add(tube);
  }
  // Brass pipe retention clamps
  for (const cy of [2.6, 5.9, 8.2]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, 0.34), mats.polishedBrass);
    clamp.position.set(-4.65, cy, backZ + 0.5);
    pipeGroup.add(clamp);
  }
  interactables.push(
    tagInteractable(pipeGroup, {
      kind: 'landmark',
      id: 'hw_copper_heatpipes',
      title: 'Copper Thermal Heat Pipes',
      subtitle: 'Four-channel vertical heat transport conduits',
    }),
  );
  group.add(pipeGroup);

  // 6. Golden RAM Skyscrapers (right of CPU)
  const ramGroup = new THREE.Group();
  ramGroup.name = 'GoldenRamSkyscrapers';
  const ramMaterials: THREE.MeshStandardMaterial[] = [];

  for (let i = 0; i < 4; i++) {
    const rx = 1.95 + i * 0.52;
    const mat = mats.ramBody.clone();
    ramMaterials.push(mat);

    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.85), mat);
    stick.position.set(rx, 5.85, backZ + 0.55);
    stick.castShadow = true;
    ramGroup.add(stick);

    const topSpine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.92), mats.polishedBrass);
    topSpine.position.set(rx, 9.0, backZ + 0.55);
    ramGroup.add(topSpine);
  }

  // RAM Service Mezzanine
  const mezzanine = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 0.95), mats.obsidianChassis);
  mezzanine.position.set(2.75, 2.6, backZ + 0.65);
  ramGroup.add(mezzanine);

  interactables.push(
    tagInteractable(ramGroup, {
      kind: 'landmark',
      id: 'hw_ram_towers',
      title: 'Golden RAM Skyscrapers',
      subtitle: 'High-rise memory district with live bus pulses',
    }),
  );
  group.add(ramGroup);

  // 7. 24-Pin Braided Power Cables & ATX Header (far right wall)
  const cableGroup = new THREE.Group();
  cableGroup.name = 'BraidedPowerCableBundle';
  const atxSocket = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.55, 0.42), mats.obsidianChassis);
  atxSocket.position.set(4.86, 4.7, backZ + 0.38);
  cableGroup.add(atxSocket);
  for (let i = 0; i < 8; i++) {
    const xOff = 4.65 + (i % 4) * 0.14;
    const zOff = backZ + 0.45 + Math.floor(i / 4) * 0.16;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(xOff, 4.9, zOff + 0.15),
      new THREE.Vector3(xOff + 0.35, 6.2, zOff + 0.45),
      new THREE.Vector3(xOff + 0.68, 8.1, zOff + 0.72),
      new THREE.Vector3(xOff + 1.05, 10.6, zOff + 1.15),
    ]);
    const cableMat = i % 2 === 0 ? mats.obsidianChassis : mats.weatheredCopper;
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.055, 8, false), cableMat);
    cableGroup.add(cable);
  }
  for (const combY of [5.8, 7.1, 8.6]) {
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.48), mats.brushedSteel);
    comb.position.set(5.15 + (combY - 5.8) * 0.18, combY, backZ + 0.85);
    cableGroup.add(comb);
  }
  group.add(cableGroup);

  // 8. Electrolytic Capacitor Bank (front-right deck outside Capacitor Curve)
  const capGroup = new THREE.Group();
  capGroup.name = 'ForegroundRightCapacitors';
  const capSpecs: Array<[number, number, number, number]> = [
    [6.65, 3.05, 0.48, 1.55],
    [7.62, 2.38, 0.52, 1.72],
    [7.55, 3.55, 0.44, 1.38],
  ];
  for (const [cx, cz, rad, h] of capSpecs) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 24), mats.capacitorBody);
    body.position.set(cx, h / 2, cz);
    body.castShadow = true;
    body.receiveShadow = true;
    capGroup.add(body);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, h * 0.86, 0.06),
      mats.polishedBrass,
    );
    stripe.position.set(cx, h / 2, cz + rad - 0.01);
    capGroup.add(stripe);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.94, rad * 0.94, 0.08, 24), mats.capacitorTop);
    topCap.position.set(cx, h + 0.02, cz);
    capGroup.add(topCap);
  }
  interactables.push(
    tagInteractable(capGroup, {
      kind: 'landmark',
      id: 'hw_capacitors',
      title: 'Electrolytic Capacitor Bank',
      subtitle: 'High-voltage traction power smoothing towers',
    }),
  );
  group.add(capGroup);

  // 9. Floor Surface IC Chips (Southbridge & Signal Interlocking DSP)
  const buildFloorIc = (
    id: string,
    title: string,
    subtitle: string,
    x: number,
    z: number,
    w: number,
    d: number,
    pinCols: number,
  ): void => {
    const ic = new THREE.Group();
    ic.position.set(x, 0, z);

    const chipBody = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), mats.icEpoxy);
    chipBody.position.y = 0.14;
    chipBody.castShadow = true;
    chipBody.receiveShadow = true;
    ic.add(chipBody);

    const heatCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.04, d * 0.72), mats.brushedSteel);
    heatCap.position.y = 0.26;
    ic.add(heatCap);

    // Silver gull-wing IC pins along front & back
    const pinGeo = new THREE.BoxGeometry(0.05, 0.1, 0.14);
    for (let i = 0; i < pinCols; i++) {
      const px = -w * 0.44 + (i / Math.max(1, pinCols - 1)) * (w * 0.88);
      const pinF = new THREE.Mesh(pinGeo, mats.railHeadSteel);
      pinF.position.set(px, 0.05, d / 2 + 0.04);
      const pinB = pinF.clone();
      pinB.position.z = -d / 2 - 0.04;
      ic.add(pinF, pinB);
    }

    // Status LED
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.04, 0.08),
      new THREE.MeshBasicMaterial({ color: '#45d483' }),
    );
    led.position.set(-w * 0.35, 0.26, d * 0.32);
    ic.add(led);

    interactables.push(tagInteractable(ic, { kind: 'landmark', id, title, subtitle }));
    group.add(ic);
  };

  buildFloorIc(
    'hw_chip_left',
    'Southbridge Controller IC',
    'SX82801-ICH peripheral telemetry controller',
    -4.65,
    3.42,
    1.7,
    0.94,
    12,
  );
  buildFloorIc(
    'hw_chip_center',
    'Signal Interlocking DSP Chip',
    'SX-DSP9400 real-time block safety processor',
    0.45,
    1.72,
    1.55,
    0.92,
    10,
  );

  // 10. Peripheral Microchip Towers (left & right skyline buildings)
  const towerPositions: Array<[number, number, number, number, number]> = [
    [-8.15, -3.95, 1.15, 3.2, 1.1],
    [-8.1, -2.35, 0.95, 2.55, 0.95],
    [-8.15, 1.55, 1.05, 2.35, 1.05],
    [7.85, -3.95, 1.15, 3.4, 1.15],
    [8.05, 0.85, 0.95, 2.45, 0.95],
  ];
  for (const [tx, tz, tw, th, td] of towerPositions) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), mats.ramBody);
    tower.position.set(tx, th / 2, tz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.08, 0.12, td + 0.08), mats.polishedBrass);
    roof.position.set(tx, th + 0.06, tz);
    group.add(roof);
  }

  return {
    group,
    interactables,
    cpuGlowRing,
    update: (elapsed: number, ramPulseSpeed: number, cpuHeatIntensity: number) => {
      const cpuMat = cpuGlowRing.material as THREE.MeshStandardMaterial;
      const heatWave = 0.85 + Math.sin(elapsed * 2.2) * 0.15;
      cpuMat.emissiveIntensity = (0.55 + cpuHeatIntensity * 2.1) * heatWave;
      cpuMat.emissive.setRGB(
        0.95,
        0.65 - cpuHeatIntensity * 0.25,
        0.22 - cpuHeatIntensity * 0.14,
      );

      ramMaterials.forEach((rm, idx) => {
        const pulse = 0.72 + Math.sin(elapsed * ramPulseSpeed * 1.4 + idx * 0.95) * 0.34;
        rm.emissiveIntensity = 0.8 + pulse * 0.7;
      });
    },
  };
}
