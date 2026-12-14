import gsap from 'gsap';
import * as THREE from 'three';
import { WORLD } from '../core/config';
import type { MaterialLibrary } from '../materials/materialLibrary';

export interface ComputerCaseHandle {
  group: THREE.Group;
  glassPanel: THREE.Group;
  isGlassOpen: boolean;
  setGlassOpen: (open: boolean) => void;
  update: (dt: number, fanRpmMultiplier: number) => void;
}

function buildFanAssembly(
  name: string,
  radius: number,
  mats: MaterialLibrary,
): { assembly: THREE.Group; rotor: THREE.Group } {
  const assembly = new THREE.Group();
  assembly.name = name;

  const frameSize = radius * 2.24;
  const shroud = new THREE.Mesh(
    new THREE.BoxGeometry(frameSize, frameSize, 0.34),
    mats.chassisInner,
  );
  assembly.add(shroud);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.02, 0.045, 10, 32),
    mats.obsidianChassis,
  );
  ring.position.z = 0.17;
  assembly.add(ring);

  // Subtle warm accent ring inside fan shroud
  const accentRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.99, 0.016, 8, 32),
    new THREE.MeshBasicMaterial({ color: '#d9a44e', transparent: true, opacity: 0.45 }),
  );
  accentRing.position.z = 0.15;
  assembly.add(accentRing);

  const rotor = new THREE.Group();
  rotor.position.z = 0.2;

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, 0.22, 20), mats.brushedSteel);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);

  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, 0.24, 16), mats.polishedBrass);
  hubCap.rotation.x = Math.PI / 2;
  rotor.add(hubCap);

  const bladeCount = 9;
  const bladeGeo = new THREE.BoxGeometry(radius * 0.64, radius * 0.3, 0.055);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#d4dce6',
    roughness: 0.28,
    metalness: 0.65,
  });

  for (let i = 0; i < bladeCount; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = (i / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.x = radius * 0.56;
    blade.rotation.x = 0.26;
    pivot.add(blade);
    rotor.add(pivot);
  }

  assembly.add(rotor);
  return { assembly, rotor };
}

export function buildComputerCase(mats: MaterialLibrary): ComputerCaseHandle {
  const group = new THREE.Group();
  group.name = 'ComputerCase';

  const minX = WORLD.CASE_MIN_X;
  const maxX = WORLD.CASE_MAX_X;
  const width = maxX - minX; // 18.4
  const height = WORLD.CASE_MAX_Y - WORLD.CASE_MIN_Y; // 11.55
  const depth = WORLD.CASE_MAX_Z - WORLD.CASE_MIN_Z; // 10.85
  const centerY = (WORLD.CASE_MAX_Y + WORLD.CASE_MIN_Y) / 2;
  const centerZ = (WORLD.CASE_MAX_Z + WORLD.CASE_MIN_Z) / 2;

  // 1. Chassis Feet resting on desk (y = -0.85 to -0.35)
  const footGeo = new THREE.CylinderGeometry(0.52, 0.62, 0.48, 20);
  const footPositions: [number, number][] = [
    [minX + 1.1, WORLD.CASE_MIN_Z + 1.1],
    [maxX - 1.1, WORLD.CASE_MIN_Z + 1.1],
    [minX + 1.1, WORLD.CASE_MAX_Z - 1.1],
    [maxX - 1.1, WORLD.CASE_MAX_Z - 1.1],
  ];
  for (const [fx, fz] of footPositions) {
    const foot = new THREE.Mesh(footGeo, mats.obsidianChassis);
    foot.position.set(fx, WORLD.DESK_Y + 0.24, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);

    const brassTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.06, 20), mats.polishedBrass);
    brassTrim.position.set(fx, WORLD.DESK_Y + 0.45, fz);
    group.add(brassTrim);
  }

  // 2. Outer Case Shell (Bottom, Top, Left, Right, Back)
  const wallT = 0.34;
  const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, wallT, depth + 0.4), mats.obsidianChassis);
  bottomPlate.position.set(0, WORLD.CASE_MIN_Y + wallT / 2, centerZ);
  bottomPlate.castShadow = true;
  bottomPlate.receiveShadow = true;
  group.add(bottomPlate);

  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.48, depth + 0.4), mats.obsidianChassis);
  topPlate.position.set(0, WORLD.CASE_MAX_Y - 0.12, centerZ);
  topPlate.castShadow = true;
  group.add(topPlate);

  // Subtle brass bevel accent line on front top edge
  const frontTopBevel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.52, 0.05, 0.08), mats.polishedBrass);
  frontTopBevel.position.set(0, WORLD.CASE_MAX_Y - 0.36, WORLD.CASE_MAX_Z + 0.22);
  group.add(frontTopBevel);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, height, depth + 0.4), mats.obsidianChassis);
  leftWall.position.set(minX - wallT / 2, centerY, centerZ);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, height, depth + 0.4), mats.obsidianChassis);
  rightWall.position.set(maxX + wallT / 2, centerY, centerZ);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, height, 0.36), mats.chassisInner);
  backWall.position.set(0, centerY, WORLD.CASE_MIN_Z - 0.18);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Front Structural Frame Bezel around the glass opening
  const bezelZ = WORLD.CASE_MAX_Z + 0.06;
  const bezelTop = new THREE.Mesh(new THREE.BoxGeometry(width + 0.68, 0.62, 0.3), mats.obsidianChassis);
  bezelTop.position.set(0, WORLD.CASE_MAX_Y - 0.28, bezelZ);
  const bezelBot = new THREE.Mesh(new THREE.BoxGeometry(width + 0.68, 0.54, 0.3), mats.obsidianChassis);
  bezelBot.position.set(0, WORLD.CASE_MIN_Y + 0.12, bezelZ);
  const bezelLeft = new THREE.Mesh(new THREE.BoxGeometry(0.62, height, 0.3), mats.obsidianChassis);
  bezelLeft.position.set(minX - 0.04, centerY, bezelZ);
  const bezelRight = new THREE.Mesh(new THREE.BoxGeometry(0.62, height, 0.3), mats.obsidianChassis);
  bezelRight.position.set(maxX + 0.04, centerY, bezelZ);
  group.add(bezelTop, bezelBot, bezelLeft, bezelRight);

  // 3. Tempered Front Glass Panel (hinged/removable toggle)
  const glassPanel = new THREE.Group();
  glassPanel.name = 'TemperedFrontGlass';
  glassPanel.position.set(0, centerY, WORLD.CASE_MAX_Z + 0.25);

  const glassMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.35, height - 0.65),
    mats.temperedCaseGlass,
  );
  glassMesh.renderOrder = 10;
  glassPanel.add(glassMesh);

  // Glass border trim + 4 corner thumbscrews
  const rimT = new THREE.Mesh(new THREE.BoxGeometry(width - 0.15, 0.12, 0.04), mats.obsidianChassis);
  rimT.position.y = (height - 0.6) / 2;
  const rimB = rimT.clone();
  rimB.position.y = -(height - 0.6) / 2;
  glassPanel.add(rimT, rimB);

  const screwGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.12, 12);
  const screwOffsets: [number, number][] = [
    [-width / 2 + 0.45, height / 2 - 0.55],
    [width / 2 - 0.45, height / 2 - 0.55],
    [-width / 2 + 0.45, -height / 2 + 0.55],
    [width / 2 - 0.45, -height / 2 + 0.55],
  ];
  for (const [sx, sy] of screwOffsets) {
    const screw = new THREE.Mesh(screwGeo, mats.brushedSteel);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(sx, sy, 0.05);
    glassPanel.add(screw);
  }
  group.add(glassPanel);

  // 4. Exhaust Fans: 1 Rear Exhaust (back-left) & 2 Top Ceiling Exhaust Fans
  const rearFan = buildFanAssembly('RearExhaustFan', 1.48, mats);
  rearFan.assembly.position.set(-7.15, 7.25, -5.28);
  group.add(rearFan.assembly);

  const topFanNW = buildFanAssembly('TopFanNorthWest', 1.55, mats);
  topFanNW.assembly.rotation.x = Math.PI / 2;
  topFanNW.assembly.position.set(-2.35, WORLD.CASE_MAX_Y - 0.36, -1.65);
  group.add(topFanNW.assembly);

  const topFanNE = buildFanAssembly('TopFanNorthEast', 1.55, mats);
  topFanNE.assembly.rotation.x = Math.PI / 2;
  topFanNE.assembly.position.set(1.85, WORLD.CASE_MAX_Y - 0.36, -1.65);
  group.add(topFanNE.assembly);

  let isGlassOpen = false;

  const setGlassOpen = (open: boolean): void => {
    isGlassOpen = open;
    const mat = mats.temperedCaseGlass;
    gsap.killTweensOf(glassPanel.position);
    gsap.killTweensOf(mat);
    if (open) {
      gsap.to(mat, { opacity: 0.0, duration: 0.45, ease: 'power2.out' });
      gsap.to(glassPanel.position, {
        z: WORLD.CASE_MAX_Z + 1.1,
        duration: 0.45,
        ease: 'power2.out',
        onComplete: () => {
          glassPanel.visible = false;
        },
      });
    } else {
      glassPanel.visible = true;
      gsap.to(mat, { opacity: 0.12, duration: 0.45, ease: 'power2.out' });
      gsap.to(glassPanel.position, {
        z: WORLD.CASE_MAX_Z + 0.25,
        duration: 0.45,
        ease: 'power2.out',
      });
    }
  };

  return {
    group,
    glassPanel,
    get isGlassOpen() {
      return isGlassOpen;
    },
    setGlassOpen,
    update: (dt: number, fanRpmMultiplier: number) => {
      const spin = dt * 3.8 * fanRpmMultiplier;
      rearFan.rotor.rotation.z -= spin;
      topFanNW.rotor.rotation.z += spin * 0.85;
      topFanNE.rotor.rotation.z += spin * 0.92;
    },
  };
}
