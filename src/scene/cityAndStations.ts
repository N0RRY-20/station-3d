import * as THREE from 'three';
import { WORLD } from '../core/config';
import { SeededRandom } from '../core/seededRandom';
import type { InspectableRef } from '../core/types';
import type { MaterialLibrary } from '../materials/materialLibrary';
import { createStationSignTexture } from '../materials/proceduralTextures';
import type { TrackNetwork } from '../simulation/trackNetwork';

export interface CityAndStationsHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  streetLampMaterial: THREE.MeshStandardMaterial;
}

function addSignBoard(
  parent: THREE.Group,
  title: string,
  subtitle: string | undefined,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
): THREE.Texture {
  const tex = createStationSignTexture(title, subtitle);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  board.position.set(x, y, z);
  board.rotation.y = rotY;
  parent.add(board);
  return tex;
}

export function buildCityAndStations(
  network: TrackNetwork,
  mats: MaterialLibrary,
): CityAndStationsHandle {
  const group = new THREE.Group();
  group.name = 'CityArchitectureAndProps';
  const interactables: THREE.Object3D[] = [];
  const rng = new SeededRandom(9001);

  // 1. Silicon Central Grand Station (Vaulted Glass Arch Dome!)
  const central = new THREE.Group();
  central.name = 'SiliconCentralGrandStation';
  central.position.set(0.05, 0, -0.45);

  const hallLen = 3.9;
  const hallRadius = 1.48;

  // Stone foundation platforms on both sides of central track
  for (const side of [-1, 1]) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(hallLen + 0.3, 0.14, 0.72), mats.limestone);
    plat.position.set(0, 0.05, side * 0.62);
    plat.receiveShadow = true;
    plat.castShadow = true;
    central.add(plat);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(hallLen + 0.32, 0.03, 0.05), mats.polishedBrass);
    trim.position.set(0, 0.125, side * 0.27);
    central.add(trim);
  }

  // Curved glass barrel vault roof (half cylinder along X axis)
  const vaultGeo = new THREE.CylinderGeometry(
    hallRadius,
    hallRadius,
    hallLen,
    32,
    1,
    true,
    0,
    Math.PI,
  );
  vaultGeo.rotateZ(Math.PI / 2);
  const vaultGlass = new THREE.Mesh(vaultGeo, mats.vaultWarmGlass);
  vaultGlass.position.y = 0.45;
  central.add(vaultGlass);

  // Radial steel/brass arch ribs
  const ribCount = 7;
  for (let i = 0; i < ribCount; i++) {
    const rx = -hallLen / 2 + (i / (ribCount - 1)) * hallLen;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(hallRadius + 0.02, 0.036, 8, 28, Math.PI),
      i === 0 || i === ribCount - 1 ? mats.polishedBrass : mats.obsidianChassis,
    );
    rib.rotation.y = Math.PI / 2;
    rib.position.set(rx, 0.45, 0);
    rib.castShadow = true;
    central.add(rib);
  }

  // Longitudinal brass purlin bars along vault
  for (const angle of [0.35, 0.85, Math.PI / 2, Math.PI - 0.85, Math.PI - 0.35]) {
    const py = 0.45 + Math.sin(angle) * (hallRadius + 0.025);
    const pz = Math.cos(angle) * (hallRadius + 0.025);
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(hallLen, 0.028, 0.028), mats.polishedBrass);
    purlin.position.set(0, py, pz);
    central.add(purlin);
  }

  // Central station brass clock cupola / finial at apex
  const cupolaBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.24, 16), mats.obsidianChassis);
  cupolaBase.position.set(0, 0.45 + hallRadius + 0.12, 0);
  central.add(cupolaBase);
  const clockLantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), mats.warmWindowGlow);
  clockLantern.position.set(0, 0.45 + hallRadius + 0.34, 0);
  central.add(clockLantern);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 12), mats.polishedBrass);
  spire.position.set(0, 0.45 + hallRadius + 0.56, 0);
  central.add(spire);

  // Station signs facing camera (+Z) and platforms
  addSignBoard(central, 'SILICON CENTRAL GRAND', 'PLATFORM 1', 1.45, 0.32, 0, 0.56, hallRadius + 0.04);

  // Silicon Central Station Café kiosk on left-front corner of grand hall
  const cafe = new THREE.Group();
  cafe.name = 'SiliconCentralStationCafe';
  cafe.position.set(-2.35, 0, 0.72);
  const cafeBody = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.48, 0.55), mats.darkGranite);
  cafeBody.position.y = 0.24;
  cafeBody.castShadow = true;
  cafe.add(cafeBody);
  const cafeWindow = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.57), mats.warmWindowGlow);
  cafeWindow.position.y = 0.28;
  cafe.add(cafeWindow);
  const cafeAwning = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.65), mats.weatheredCopper);
  cafeAwning.position.set(0, 0.52, 0.05);
  cafeAwning.rotation.x = 0.18;
  cafe.add(cafeAwning);
  addSignBoard(cafe, 'SILICON CAFÉ', 'CAFÉ MENU', 0.62, 0.16, 0, 0.64, 0.28);
  central.add(cafe);

  // Ornate benches & luggage trolleys on platform
  for (const bx of [-1.2, 0, 1.25]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.11), mats.polishedBrass);
    bench.position.set(bx, 0.16, 0.72);
    central.add(bench);
  }

  const centralHit = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 2.2, 3.0),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  centralHit.position.y = 1.1;
  const centralRef: InspectableRef = {
    kind: 'station',
    id: 'STN_SILICON_CENTRAL',
    title: 'Silicon Central Grand Station',
    subtitle: 'Main interchange beneath the vaulted glass arch',
    object: central,
  };
  centralHit.userData.inspectable = centralRef;
  central.add(centralHit);
  interactables.push(centralHit);
  group.add(central);

  // 2. East Microchip Tunnel Portal (Dual-tier portal on East side)
  const tunnel = new THREE.Group();
  tunnel.name = 'EastMicrochipTunnelPortal';
  tunnel.position.set(7.45, 0, -1.65);

  const portalBlock = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.75, 1.55), mats.obsidianChassis);
  portalBlock.position.y = 1.375;
  portalBlock.castShadow = true;
  portalBlock.receiveShadow = true;
  tunnel.add(portalBlock);

  const portalTrim = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.16, 1.65), mats.polishedBrass);
  portalTrim.position.y = 2.76;
  tunnel.add(portalTrim);

  // Dark portal tunnel mouths + arched brass frames for ground & elevated levels
  for (const ty of [0.36, WORLD.ELEVATED_Y + 0.34]) {
    const archCavity = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 1.6), mats.chassisInner);
    archCavity.position.y = ty;
    tunnel.add(archCavity);

    const archFrame = new THREE.Mesh(
      new THREE.TorusGeometry(0.43, 0.04, 8, 18, Math.PI),
      mats.polishedBrass,
    );
    archFrame.position.set(0, ty + 0.12, 0.8);
    tunnel.add(archFrame);

    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 1.61), mats.warmWindowGlow);
    glowStrip.position.y = ty + 0.36;
    tunnel.add(glowStrip);
  }

  interactables.push(
    (() => {
      const ref: InspectableRef = {
        kind: 'landmark',
        id: 'hw_east_tunnel',
        title: 'East Microchip Tunnel Portal',
        subtitle: 'Dual-deck IC portal linking Express & Local corridors',
        object: tunnel,
      };
      portalBlock.userData.inspectable = ref;
      return portalBlock;
    })(),
  );
  group.add(tunnel);

  // 3. Secondary Stations: Copper Junction, Memory Gardens, Processor Square
  const buildSecondaryStation = (
    id: string,
    title: string,
    shortLabel: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    length: number,
  ): void => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = rotY;

    const plat = new THREE.Mesh(new THREE.BoxGeometry(length, 0.11, 0.56), mats.limestone);
    plat.position.y = 0.03;
    plat.receiveShadow = true;
    plat.castShadow = true;
    sg.add(plat);

    const edgeStrip = new THREE.Mesh(new THREE.BoxGeometry(length, 0.025, 0.05), mats.polishedBrass);
    edgeStrip.position.set(0, 0.09, 0.26);
    sg.add(edgeStrip);

    // Canopy pillars & translucent warm roof
    for (const px of [-length * 0.36, 0, length * 0.36]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.48, 8), mats.obsidianChassis);
      col.position.set(px, 0.3, -0.05);
      sg.add(col);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(length * 0.88, 0.035, 0.58), mats.vaultWarmGlass);
    canopy.position.set(0, 0.54, 0.02);
    sg.add(canopy);

    addSignBoard(sg, shortLabel, undefined, 0.86, 0.2, 0, 0.68, 0.14);

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.8, 0.75),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.y = 0.35;
    const ref: InspectableRef = {
      kind: 'station',
      id,
      title,
      subtitle: 'Miniature commuter station platform',
      object: sg,
    };
    hit.userData.inspectable = ref;
    sg.add(hit);
    interactables.push(hit);
    group.add(sg);
  };

  buildSecondaryStation('STN_COPPER_JUNCTION', 'Copper Junction Platform', 'COPPER JUNCTION', -1.45, 0, 2.38, 0, 2.0);
  buildSecondaryStation('STN_MEMORY_GARDENS', 'Memory Gardens Station', 'MEMORY GARDENS', 4.35, 0, -3.12, 0, 2.2);
  buildSecondaryStation(
    'STN_MEMORY_GARDENS_UPPER',
    'Memory Gardens Express Deck',
    'MEMORY EXPRESS',
    4.1,
    WORLD.ELEVATED_Y - 0.04,
    -4.74,
    0,
    2.45,
  );
  buildSecondaryStation(
    'STN_PROCESSOR_SQUARE',
    'Processor Square Station',
    'PROCESSOR SQ',
    -6.78,
    0,
    -0.85,
    Math.PI / 2,
    2.0,
  );

  // 4. Maintenance Yard & Freight Deck at end of E_SIDING_MAIN
  const maintGroup = new THREE.Group();
  maintGroup.name = 'MaintenanceWorkshopAndDeliveryZone';
  maintGroup.position.set(-1.55, WORLD.GROUND_Y, 4.05);

  const bufferStop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.34), mats.hazardStripe);
  bufferStop.position.set(-0.08, 0.1, 0);
  maintGroup.add(bufferStop);

  // Freight crates & copper wire spools nearby
  const yardProps = new THREE.Group();
  yardProps.position.set(-0.42, -WORLD.GROUND_Y, -0.45);
  for (let i = 0; i < 4; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), mats.weatheredCopper);
    crate.position.set(i * 0.32, 0.1, (i % 2) * 0.2);
    crate.castShadow = true;
    yardProps.add(crate);
  }
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 16), mats.weatheredCopper);
  spool.rotation.z = Math.PI / 2;
  spool.position.set(1.55, 0.18, -0.05);
  spool.castShadow = true;
  yardProps.add(spool);
  maintGroup.add(yardProps);
  group.add(maintGroup);

  // 5. Miniature Brass Street Lamps & District Courtyard Buildings
  const streetLampMaterial = mats.warmWindowGlow.clone();
  const lampPostPositions: Array<[number, number]> = [
    [-2.1, 2.38],
    [-0.5, 2.38],
    [0.2, 2.52],
    [1.1, 2.52],
    [3.2, 2.42],
    [5.1, 2.15],
    [5.35, 0.9],
    [-1.4, 0.32],
    [1.4, 0.32],
    [3.2, -3.15],
    [5.3, -3.15],
    [-3.8, -3.15],
    [-6.65, -2.0],
    [-6.65, 0.4],
    [-4.8, 2.38],
  ];

  for (const [lx, lz] of lampPostPositions) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.38, 8), mats.obsidianChassis);
    post.position.set(lx, 0.19, lz);
    group.add(post);

    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), streetLampMaterial);
    lantern.position.set(lx, 0.4, lz);
    group.add(lantern);
  }

  // City miniature illuminated district blocks tucked inside track quadrants
  const cityBlocks: Array<[number, number, number, number, number]> = [
    [-4.35, -1.75, 1.05, 0.95, 0.85],
    [-4.15, -0.25, 0.88, 1.25, 0.88],
    [-5.35, -1.5, 0.72, 0.78, 0.95],
    [3.8, 1.75, 0.85, 0.75, 0.7],
    [4.45, -1.85, 1.15, 0.92, 0.9],
    [2.6, -2.15, 0.95, 1.15, 0.78],
    [-1.1, -2.4, 1.25, 1.05, 0.82],
  ];
  for (const [bx, bz, bw, bh, bd] of cityBlocks) {
    // Check safe distance from ground track before placing
    if (network.getMinGroundDistanceXZ(bx, bz) < 0.65) continue;

    const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats.ramBody);
    bldg.position.set(bx, bh / 2, bz);
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    group.add(bldg);

    // Subtle cornice trim
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.04, 0.035, bd + 0.04), mats.darkGranite);
    cornice.position.set(bx, bh * 0.55, bz);
    group.add(cornice);
    void rng;

    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.06, 0.06, bd + 0.06), mats.polishedBrass);
    roof.position.set(bx, bh + 0.03, bz);
    group.add(roof);
  }

  // Trackside equipment relay cabinets
  const cabinets: Array<[number, number, number]> = [
    [-3.15, 2.38, 0.2],
    [2.65, 3.22, -0.15],
    [5.48, 0.12, 0.5],
  ];
  for (const [cx, cz, ry] of cabinets) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.18), mats.darkGranite);
    cab.position.set(cx, 0.14, cz);
    cab.rotation.y = ry;
    cab.castShadow = true;
    group.add(cab);
  }

  return {
    group,
    interactables,
    streetLampMaterial,
  };
}
