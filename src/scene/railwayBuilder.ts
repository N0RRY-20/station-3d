import * as THREE from 'three';
import { WORLD } from '../core/config';
import type { CrossingId, InspectableRef, SwitchId } from '../core/types';
import type { MaterialLibrary } from '../materials/materialLibrary';
import type { SimulationEngine } from '../simulation/simulationEngine';
import type { TrackNetwork } from '../simulation/trackNetwork';

export interface RailwayVisualsHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  update: (sim: SimulationEngine, elapsed: number) => void;
}

function buildRibbonMesh(
  points: THREE.Vector3[],
  tangents: THREE.Vector3[],
  rights: THREE.Vector3[],
  halfWidth: number,
  yOffset: number,
  thickness: number,
  material: THREE.Material,
): THREE.Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const n = points.length;
  let distAcc = 0;

  for (let i = 0; i < n; i++) {
    if (i > 0) {
      distAcc += points[i].distanceTo(points[i - 1]);
    }
    const p = points[i];
    const r = rights[i];
    const topY = p.y + yOffset;
    const botY = topY - thickness;

    // 4 vertices per cross-section: top-left, top-right, bot-left, bot-right
    positions.push(
      p.x - r.x * halfWidth,
      topY,
      p.z - r.z * halfWidth,
      p.x + r.x * halfWidth,
      topY,
      p.z + r.z * halfWidth,
      p.x - r.x * halfWidth * 1.18,
      botY,
      p.z - r.z * halfWidth * 1.18,
      p.x + r.x * halfWidth * 1.18,
      botY,
      p.z + r.z * halfWidth * 1.18,
    );

    normals.push(0, 1, 0, 0, 1, 0, -r.x, 0.2, -r.z, r.x, 0.2, r.z);
    uvs.push(0, distAcc, 1, distAcc, 0, distAcc, 1, distAcc);
  }

  // Note: ignore unused tangents lint warning by referencing if needed
  void tangents;

  for (let i = 0; i < n - 1; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Top face
    indices.push(a, a + 1, b + 1, a, b + 1, b);
    // Left slope
    indices.push(a + 2, a, b, a + 2, b, b + 2);
    // Right slope
    indices.push(a + 1, a + 3, b + 3, a + 1, b + 3, b + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = thickness > 0.07;
  return mesh;
}

function buildRailStripMesh(
  points: THREE.Vector3[],
  rights: THREE.Vector3[],
  lateralOffset: number,
  halfWidth: number,
  yTop: number,
  height: number,
  material: THREE.Material,
): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const n = points.length;

  for (let i = 0; i < n; i++) {
    const p = points[i];
    const r = rights[i];
    const cx = p.x + r.x * lateralOffset;
    const cz = p.z + r.z * lateralOffset;
    const y0 = p.y + yTop - height;
    const y1 = p.y + yTop;

    positions.push(
      cx - r.x * halfWidth,
      y1,
      cz - r.z * halfWidth,
      cx + r.x * halfWidth,
      y1,
      cz + r.z * halfWidth,
      cx - r.x * halfWidth,
      y0,
      cz - r.z * halfWidth,
      cx + r.x * halfWidth,
      y0,
      cz + r.z * halfWidth,
    );
  }

  for (let i = 0; i < n - 1; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    indices.push(a, a + 1, b + 1, a, b + 1, b);
    indices.push(a + 2, a, b, a + 2, b, b + 2);
    indices.push(a + 1, a + 3, b + 3, a + 1, b + 3, b + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

export function buildRailwayVisuals(
  network: TrackNetwork,
  sim: SimulationEngine,
  mats: MaterialLibrary,
): RailwayVisualsHandle {
  const group = new THREE.Group();
  group.name = 'RailwayVisualsRoot';
  const interactables: THREE.Object3D[] = [];

  const sleeperTransforms: THREE.Matrix4[] = [];
  const clipTransforms: THREE.Matrix4[] = [];
  const pierPositions: Array<{ x: number; z: number; rotY: number }> = [];
  const dummy = new THREE.Object3D();

  const halfGauge = WORLD.TRACK_GAUGE / 2;

  for (const edge of network.edges.values()) {
    const step = 0.22;
    const pts: THREE.Vector3[] = [];
    const tans: THREE.Vector3[] = [];
    const rts: THREE.Vector3[] = [];

    const count = Math.max(12, Math.ceil(edge.length / step));
    for (let i = 0; i <= count; i++) {
      const dist = (i / count) * edge.length;
      const s = network.sampleAt(edge.def.id, dist);
      pts.push(s.position);
      tans.push(s.tangent);
      rts.push(s.right);
    }

    // Ballast or Viaduct Deck
    if (edge.def.level === 'elevated') {
      group.add(buildRibbonMesh(pts, tans, rts, 0.34, -0.05, 0.14, mats.obsidianChassis));
      // Brass side trim rails along viaduct
      group.add(buildRailStripMesh(pts, rts, -0.34, 0.02, 0.08, 0.14, mats.polishedBrass));
      group.add(buildRailStripMesh(pts, rts, 0.34, 0.02, 0.08, 0.14, mats.polishedBrass));

      // Place viaduct support piers carefully avoiding ground tracks
      const pierSpacing = edge.def.id === 'E_C_GRAND_ARCH' ? 3.45 : 2.35;
      const pierCount = Math.max(2, Math.floor(edge.length / pierSpacing));
      for (let pi = 0; pi <= pierCount; pi++) {
        if (edge.def.id === 'E_C_GRAND_ARCH' && pi > 0 && pi < pierCount) {
          // Clear grand central arch span without mid-pillars
          continue;
        }
        const d = (pi / pierCount) * edge.length;
        const s = network.sampleAt(edge.def.id, d);
        if (network.getMinGroundDistanceXZ(s.position.x, s.position.z) >= 0.78) {
          pierPositions.push({
            x: s.position.x,
            z: s.position.z,
            rotY: Math.atan2(s.tangent.x, s.tangent.z),
          });
        }
      }
    } else {
      group.add(buildRibbonMesh(pts, tans, rts, 0.28, -0.035, 0.05, mats.ballastBed));
    }

    // Rail webs + polished steel rail heads
    group.add(buildRailStripMesh(pts, rts, -halfGauge, 0.017, -0.005, 0.03, mats.railWebDark));
    group.add(buildRailStripMesh(pts, rts, halfGauge, 0.017, -0.005, 0.03, mats.railWebDark));
    group.add(buildRailStripMesh(pts, rts, -halfGauge, 0.015, 0.01, 0.016, mats.railHeadSteel));
    group.add(buildRailStripMesh(pts, rts, halfGauge, 0.015, 0.01, 0.016, mats.railHeadSteel));

    // Sleepers & Rail Clips
    const sleeperStep = 0.24;
    const sCount = Math.floor(edge.length / sleeperStep);
    for (let i = 1; i < sCount; i++) {
      const s = network.sampleAt(edge.def.id, i * sleeperStep);
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      dummy.position.set(s.position.x, s.position.y - 0.035, s.position.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleeperTransforms.push(dummy.matrix.clone());

      for (const side of [-1, 1]) {
        dummy.position.set(
          s.position.x + s.right.x * halfGauge * side,
          s.position.y - 0.016,
          s.position.z + s.right.z * halfGauge * side,
        );
        dummy.updateMatrix();
        clipTransforms.push(dummy.matrix.clone());
      }
    }
  }

  // Instanced Sleepers
  const sleeperMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.4, 0.025, 0.075),
    mats.sleeperWood,
    sleeperTransforms.length,
  );
  sleeperTransforms.forEach((m, idx) => sleeperMesh.setMatrixAt(idx, m));
  sleeperMesh.receiveShadow = true;
  group.add(sleeperMesh);

  // Instanced Brass Rail Clips
  const clipMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.045, 0.02, 0.045),
    mats.polishedBrass,
    clipTransforms.length,
  );
  clipTransforms.forEach((m, idx) => clipMesh.setMatrixAt(idx, m));
  group.add(clipMesh);

  // Build Viaduct Piers & Grand Viaduct Central Arch Girder
  const pierGroup = new THREE.Group();
  pierGroup.name = 'ViaductPiersAndArches';
  for (const p of pierPositions) {
    const col = new THREE.Group();
    col.position.set(p.x, 0, p.z);
    col.rotation.y = p.rotY;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.42), mats.limestone);
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    col.add(plinth);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.48, WORLD.ELEVATED_Y - 0.3, 0.28), mats.darkGranite);
    shaft.position.y = (WORLD.ELEVATED_Y - 0.1) / 2 + 0.1;
    shaft.castShadow = true;
    col.add(shaft);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.38), mats.polishedBrass);
    cap.position.y = WORLD.ELEVATED_Y - 0.14;
    col.add(cap);

    pierGroup.add(col);
  }

  // Ornamental steel under-truss arch under E_C_GRAND_ARCH
  const archSpan = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.065, 10, 36, Math.PI * 0.36),
    mats.obsidianChassis,
  );
  archSpan.position.set(-0.1, -2.78, 1.32);
  archSpan.rotation.z = Math.PI * 0.32;
  pierGroup.add(archSpan);
  group.add(pierGroup);

  // Interactive Switches
  const switchVisuals = new Map<
    SwitchId,
    { blade: THREE.Mesh; indicatorMat: THREE.MeshBasicMaterial }
  >();
  for (const sw of sim.switches.values()) {
    const swGroup = new THREE.Group();
    swGroup.position.set(sw.position[0], sw.position[1], sw.position[2]);

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), mats.obsidianChassis);
    box.position.set(0, 0.05, 0.34);
    box.castShadow = true;
    swGroup.add(box);

    const brassCap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.26), mats.polishedBrass);
    brassCap.position.set(0, 0.12, 0.34);
    swGroup.add(brassCap);

    const indicatorMat = new THREE.MeshBasicMaterial({ color: '#45d483' });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), indicatorMat);
    beacon.position.set(0, 0.2, 0.34);
    swGroup.add(beacon);

    // Moving brass turnout blade
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.025, 0.045), mats.polishedBrass);
    blade.position.set(0.1, 0.015, 0);
    swGroup.add(blade);

    // Invisible click target box
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.5, 0.7),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.y = 0.2;
    const ref: InspectableRef = {
      kind: 'switch',
      id: sw.id,
      title: `${sw.id} — ${sw.label}`,
      subtitle: 'Click to inspect & throw turnout',
      object: swGroup,
    };
    hitbox.userData.inspectable = ref;
    swGroup.userData.inspectable = ref;
    swGroup.add(hitbox);
    interactables.push(hitbox);
    group.add(swGroup);

    switchVisuals.set(sw.id, { blade, indicatorMat });
  }

  // Interactive Signals
  const signalVisuals = new Map<
    string,
    {
      greenMat: THREE.MeshBasicMaterial;
      amberMat: THREE.MeshBasicMaterial;
      redMat: THREE.MeshBasicMaterial;
    }
  >();

  for (const sig of sim.signals.values()) {
    const sg = new THREE.Group();
    sg.position.set(sig.position[0], sig.position[1], sig.position[2]);
    sg.rotation.y = sig.rotationY;

    const mastH = sig.isDwarf ? 0.22 : 0.62;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 12), mats.obsidianChassis);
    base.position.y = 0.03;
    sg.add(base);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, mastH, 10), mats.brushedSteel);
    pole.position.y = mastH / 2 + 0.04;
    sg.add(pole);

    const headY = mastH + 0.08;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.25, 0.09), mats.obsidianChassis);
    head.position.y = headY;
    head.castShadow = true;
    sg.add(head);

    const greenMat = new THREE.MeshBasicMaterial({ color: '#1b3a29' });
    const amberMat = new THREE.MeshBasicMaterial({ color: '#3b2e14' });
    const redMat = new THREE.MeshBasicMaterial({ color: '#3d1516' });

    const lensGeo = new THREE.SphereGeometry(0.028, 10, 8);
    const lensR = new THREE.Mesh(lensGeo, redMat);
    lensR.position.set(0, headY + 0.07, -0.045);
    const lensA = new THREE.Mesh(lensGeo, amberMat);
    lensA.position.set(0, headY, -0.045);
    const lensG = new THREE.Mesh(lensGeo, greenMat);
    lensG.position.set(0, headY - 0.07, -0.045);
    sg.add(lensR, lensA, lensG);

    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, mastH + 0.45, 0.36),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.y = (mastH + 0.3) / 2;
    const ref: InspectableRef = {
      kind: 'signal',
      id: sig.id,
      title: sig.label,
      subtitle: 'Click to open signal control',
      object: sg,
    };
    hitbox.userData.inspectable = ref;
    sg.userData.inspectable = ref;
    sg.add(hitbox);
    interactables.push(hitbox);
    group.add(sg);

    signalVisuals.set(sig.id, { greenMat, amberMat, redMat });
  }

  // Interactive Pedestrian Crossings
  const crossingVisuals = new Map<
    CrossingId,
    {
      armLeft: THREE.Group;
      armRight: THREE.Group;
      beaconMatA: THREE.MeshBasicMaterial;
      beaconMatB: THREE.MeshBasicMaterial;
    }
  >();

  for (const cr of sim.crossings.values()) {
    const cg = new THREE.Group();
    cg.position.set(cr.position[0], cr.position[1], cr.position[2]);
    cg.rotation.y = cr.rotationY;

    // Crossing timber walkway deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.04, 0.62), mats.sleeperWood);
    deck.position.y = 0.005;
    deck.receiveShadow = true;
    cg.add(deck);

    // Waiting plaza paving tiles on both sides of track
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.72), mats.limestone);
      pad.position.set(side * 0.6, -0.02, 0);
      pad.receiveShadow = true;
      cg.add(pad);
    }

    const buildGatePost = (side: number): THREE.Group => {
      const post = new THREE.Group();
      post.position.set(side * 0.42, 0, -0.34 * side);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.34, 10), mats.obsidianChassis);
      pillar.position.y = 0.17;
      post.add(pillar);

      const armPivot = new THREE.Group();
      armPivot.position.set(0, 0.24, 0);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.66), mats.hazardStripe);
      arm.position.z = 0.33 * side;
      armPivot.add(arm);

      post.add(armPivot);
      cg.add(post);
      return armPivot;
    };

    const armLeft = buildGatePost(-1);
    const armRight = buildGatePost(1);

    const beaconMatA = new THREE.MeshBasicMaterial({ color: '#401414' });
    const beaconMatB = new THREE.MeshBasicMaterial({ color: '#401414' });
    const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.48, 8), mats.polishedBrass);
    beaconPost.position.set(0.44, 0.24, 0.34);
    cg.add(beaconPost);

    const lampA = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), beaconMatA);
    lampA.position.set(0.4, 0.48, 0.34);
    const lampB = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), beaconMatB);
    lampB.position.set(0.48, 0.48, 0.34);
    cg.add(lampA, lampB);

    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.65, 1.0),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.y = 0.25;
    const ref: InspectableRef = {
      kind: 'crossing',
      id: cr.id,
      title: cr.label,
      subtitle: 'Click to inspect & request crossing',
      object: cg,
    };
    hitbox.userData.inspectable = ref;
    cg.userData.inspectable = ref;
    cg.add(hitbox);
    interactables.push(hitbox);
    group.add(cg);

    crossingVisuals.set(cr.id, { armLeft, armRight, beaconMatA, beaconMatB });
  }

  return {
    group,
    interactables,
    update: (engine: SimulationEngine, elapsed: number) => {
      // Update switches
      for (const sw of engine.switches.values()) {
        const vis = switchVisuals.get(sw.id);
        if (!vis) continue;
        vis.blade.rotation.y = sw.bladeProgress * 0.24;
        vis.indicatorMat.color.set(sw.branch === 'diverge' ? '#f4b740' : '#45d483');
      }

      // Update signals
      for (const sig of engine.signals.values()) {
        const vis = signalVisuals.get(sig.id);
        if (!vis) continue;
        vis.greenMat.color.set(sig.aspect === 'green' ? '#45ff98' : '#11261a');
        vis.amberMat.color.set(sig.aspect === 'amber' ? '#ffcc4d' : '#261e0c');
        vis.redMat.color.set(sig.aspect === 'red' ? '#ff5454' : '#290f10');
      }

      // Update crossings
      const blink = Math.sin(elapsed * 9.0) > 0;
      for (const cr of engine.crossings.values()) {
        const vis = crossingVisuals.get(cr.id);
        if (!vis) continue;
        // Raised when pedestrians cross (gateOpenProgress = 1), lowered otherwise
        const liftAngle = cr.gateOpenProgress * 1.32;
        vis.armLeft.rotation.x = -liftAngle;
        vis.armRight.rotation.x = liftAngle;

        const isActive = cr.phase !== 'rail_permitted';
        if (isActive) {
          vis.beaconMatA.color.set(blink ? '#ff5d5e' : '#3a1010');
          vis.beaconMatB.color.set(!blink ? '#ff5d5e' : '#3a1010');
        } else {
          vis.beaconMatA.color.set('#331212');
          vis.beaconMatB.color.set('#331212');
        }
      }
    },
  };
}
