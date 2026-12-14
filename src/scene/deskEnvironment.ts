import * as THREE from 'three';
import { WORLD } from '../core/config';
import type { MaterialLibrary } from '../materials/materialLibrary';

export interface DeskEnvironmentHandle {
  group: THREE.Group;
  deskLampLight: THREE.SpotLight;
  update: (dt: number, elapsed: number, lampMultiplier: number) => void;
}

export function buildDeskEnvironment(mats: MaterialLibrary): DeskEnvironmentHandle {
  const group = new THREE.Group();
  group.name = 'DeskEnvironment';

  const deskY = WORLD.DESK_Y;

  // 1. Studio backdrop wall behind the desk
  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 32),
    new THREE.MeshStandardMaterial({ color: '#090a0d', roughness: 0.95 }),
  );
  backWall.position.set(0, 8, -11.2);
  group.add(backWall);

  // 2. Walnut desk tabletop
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(36, 0.48, 22), mats.walnutDesk);
  deskTop.position.set(0, deskY - 0.24, 2.2);
  deskTop.receiveShadow = true;
  deskTop.name = 'WalnutDesk';
  group.add(deskTop);

  // Desk mat under keyboard & mouse
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.03, 4.4), mats.deskMat);
  matMesh.position.set(-1.6, deskY + 0.015, 9.1);
  matMesh.receiveShadow = true;
  group.add(matMesh);

  // 3. Mechanical Keyboard (foreground left-center)
  const kbGroup = new THREE.Group();
  kbGroup.name = 'MechanicalKeyboard';
  kbGroup.position.set(-3.2, deskY + 0.04, 8.95);
  kbGroup.rotation.y = 0.09;

  const kbBody = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.16, 1.75), mats.obsidianChassis);
  kbBody.position.y = 0.08;
  kbBody.castShadow = true;
  kbBody.receiveShadow = true;
  kbGroup.add(kbBody);

  const kbPlate = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.03, 1.54), mats.polishedBrass);
  kbPlate.position.y = 0.155;
  kbGroup.add(kbPlate);

  // Instanced keycaps + warm amber backlight glow
  const keyGeo = new THREE.BoxGeometry(0.24, 0.11, 0.24);
  const keyMat = new THREE.MeshStandardMaterial({
    color: '#1b1f27',
    roughness: 0.55,
    metalness: 0.15,
  });
  const cols = 15;
  const rows = 5;
  const keys = new THREE.InstancedMesh(keyGeo, keyMat, cols * rows);
  const dummy = new THREE.Object3D();
  let kIdx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      dummy.position.set(-2.1 + c * 0.3, 0.21, -0.58 + r * 0.29);
      dummy.scale.set(r === 4 && c >= 4 && c <= 9 ? 1.15 : 1, 1, 1);
      dummy.updateMatrix();
      keys.setMatrixAt(kIdx++, dummy.matrix);
    }
  }
  keys.castShadow = true;
  kbGroup.add(keys);

  const kbGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.78, 1.48),
    new THREE.MeshBasicMaterial({ color: '#e6a547', transparent: true, opacity: 0.28 }),
  );
  kbGlow.rotation.x = -Math.PI / 2;
  kbGlow.position.y = 0.172;
  kbGroup.add(kbGlow);
  group.add(kbGroup);

  // 4. Wireless Mouse
  const mouseGroup = new THREE.Group();
  mouseGroup.name = 'WirelessMouse';
  mouseGroup.position.set(1.65, deskY + 0.04, 9.05);
  mouseGroup.rotation.y = -0.14;
  const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 14), mats.obsidianChassis);
  mouseBody.scale.set(0.75, 0.42, 1.25);
  mouseBody.position.y = 0.14;
  mouseBody.castShadow = true;
  mouseGroup.add(mouseBody);
  const scrollWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), mats.polishedBrass);
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.3, -0.22);
  mouseGroup.add(scrollWheel);
  group.add(mouseGroup);

  // 5. Articulated Desk Lamp (left side)
  const lampGroup = new THREE.Group();
  lampGroup.name = 'ArticulatedDeskLamp';
  lampGroup.position.set(-12.1, deskY, 1.6);

  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.22, 24), mats.obsidianChassis);
  lampBase.position.y = 0.11;
  lampBase.castShadow = true;
  lampGroup.add(lampBase);

  const lampBrassCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.35, 16), mats.polishedBrass);
  lampBrassCollar.position.y = 0.35;
  lampGroup.add(lampBrassCollar);

  const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.4, 0.16), mats.obsidianChassis);
  lowerArm.position.set(-0.45, 2.4, -0.35);
  lowerArm.rotation.z = 0.22;
  lowerArm.rotation.x = 0.15;
  lowerArm.castShadow = true;
  lampGroup.add(lowerArm);

  const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 16), mats.polishedBrass);
  joint.rotation.x = Math.PI / 2;
  joint.position.set(-0.92, 4.45, -0.68);
  lampGroup.add(joint);

  const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.1, 0.14), mats.obsidianChassis);
  upperArm.position.set(0.45, 6.0, -0.15);
  upperArm.rotation.z = -0.68;
  upperArm.rotation.x = -0.25;
  upperArm.castShadow = true;
  lampGroup.add(upperArm);

  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(2.05, 7.25, 0.45);
  shadeGroup.rotation.z = -0.78;
  shadeGroup.rotation.x = 0.18;

  const shadeCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 1.55, 28, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#191c22',
      roughness: 0.32,
      metalness: 0.78,
      side: THREE.DoubleSide,
    }),
  );
  shadeCone.castShadow = true;
  shadeGroup.add(shadeCone);

  const shadeRim = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.04, 10, 28), mats.polishedBrass);
  shadeRim.rotation.x = Math.PI / 2;
  shadeRim.position.y = -0.77;
  shadeGroup.add(shadeRim);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), mats.warmLampBulb);
  bulb.position.y = -0.38;
  shadeGroup.add(bulb);

  lampGroup.add(shadeGroup);

  const deskLampLight = new THREE.SpotLight('#ffd28a', 42, 34, Math.PI * 0.36, 0.55, 1.35);
  deskLampLight.position.set(2.0, 6.95, 0.55);
  deskLampLight.target.position.set(-0.5, 1.2, 0.0);
  lampGroup.add(deskLampLight);
  lampGroup.add(deskLampLight.target);
  group.add(lampGroup);

  // 6. Left Desk Collectibles: Books & Rotating Brass Armillary Sphere
  const leftCollectibles = new THREE.Group();
  leftCollectibles.name = 'LeftDeskCollectibles';
  leftCollectibles.position.set(-11.4, deskY, 5.1);

  const bookColors = ['#3b241c', '#262d38'];
  bookColors.forEach((col, i) => {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(2.4 - i * 0.15, 0.32, 1.75 - i * 0.1),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.78 }),
    );
    book.position.set(0, 0.16 + i * 0.32, 0);
    book.rotation.y = i === 0 ? 0.14 : -0.08;
    book.castShadow = true;
    book.receiveShadow = true;
    leftCollectibles.add(book);
  });

  const armillaryGroup = new THREE.Group();
  armillaryGroup.position.set(0, 0.64, 0);
  const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 0.16, 20), mats.polishedBrass);
  armBase.position.y = 0.08;
  armillaryGroup.add(armBase);
  const armStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 12), mats.polishedBrass);
  armStem.position.y = 0.34;
  armillaryGroup.add(armStem);

  const ringsGroup = new THREE.Group();
  ringsGroup.position.y = 1.15;
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.025, 10, 40), mats.polishedBrass);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.022, 10, 36), mats.polishedBrass);
  ring2.rotation.y = Math.PI / 3;
  ring2.rotation.x = 0.45;
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.02, 10, 32), mats.weatheredCopper);
  ring3.rotation.x = Math.PI / 2.2;
  const coreGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 14), mats.weatheredCopper);
  ringsGroup.add(ring1, ring2, ring3, coreGlobe);
  armillaryGroup.add(ringsGroup);
  leftCollectibles.add(armillaryGroup);
  group.add(leftCollectibles);

  // 7. Right Desk Espresso Cup & Saucer + Animated Steam Wisps
  const cupGroup = new THREE.Group();
  cupGroup.name = 'EspressoCupAndSaucer';
  cupGroup.position.set(11.35, deskY, 4.95);

  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.56, 0.08, 28), mats.obsidianChassis);
  saucer.position.y = 0.04;
  saucer.castShadow = true;
  cupGroup.add(saucer);

  const saucerGoldRim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.018, 8, 32), mats.polishedBrass);
  saucerGoldRim.rotation.x = Math.PI / 2;
  saucerGoldRim.position.y = 0.08;
  cupGroup.add(saucerGoldRim);

  const cupWall = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 0.72, 24), mats.obsidianChassis);
  cupWall.position.y = 0.42;
  cupWall.castShadow = true;
  cupGroup.add(cupWall);

  const coffeeSurface = new THREE.Mesh(
    new THREE.CircleGeometry(0.51, 24),
    new THREE.MeshStandardMaterial({ color: '#3b2010', roughness: 0.18, metalness: 0.05 }),
  );
  coffeeSurface.rotation.x = -Math.PI / 2;
  coffeeSurface.position.y = 0.75;
  cupGroup.add(coffeeSurface);

  const cupHandle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 10, 20, Math.PI), mats.obsidianChassis);
  cupHandle.rotation.z = -Math.PI / 2;
  cupHandle.position.set(0.55, 0.44, 0);
  cupGroup.add(cupHandle);

  // Steam wisps
  const steamWisps: THREE.Mesh[] = [];
  const wispMat = new THREE.MeshBasicMaterial({
    color: '#e8dfd1',
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.14 + i * 0.03, 10, 8), wispMat.clone());
    wisp.position.set(Math.sin(i * 1.4) * 0.12, 0.95 + i * 0.25, Math.cos(i) * 0.08);
    cupGroup.add(wisp);
    steamWisps.push(wisp);
  }
  group.add(cupGroup);

  // 8. Night Window with Golden City Bokeh (left background)
  const windowGroup = new THREE.Group();
  windowGroup.position.set(-14.6, 5.2, -9.2);
  windowGroup.rotation.y = 0.26;

  const glassBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 11.5), mats.nightWindowBackdrop);
  windowGroup.add(glassBackdrop);

  const frameMat = mats.obsidianChassis;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.32, 0.28), frameMat);
  topBar.position.y = 5.75;
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.36, 0.34), frameMat);
  botBar.position.y = -5.75;
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 11.8, 0.28), frameMat);
  leftBar.position.x = -5.3;
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 11.8, 0.28), frameMat);
  rightBar.position.x = 5.3;
  windowGroup.add(topBar, botBar, leftBar, rightBar);

  // Window mullions
  for (const mx of [-1.75, 1.75]) {
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 11.5, 0.16), frameMat);
    mullionV.position.set(mx, 0, 0.08);
    windowGroup.add(mullionV);
  }
  for (const my of [-1.9, 1.9]) {
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.14, 0.16), frameMat);
    mullionH.position.set(0, my, 0.08);
    windowGroup.add(mullionH);
  }
  group.add(windowGroup);

  // 9. Studio Bookshelf silhouette on far background right
  const shelfGroup = new THREE.Group();
  shelfGroup.name = 'StudioBookshelf';
  shelfGroup.position.set(14.5, 3.8, -10.4);
  const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(6.2, 10.5, 1.2), mats.chassisInner);
  shelfGroup.add(shelfBack);
  group.add(shelfGroup);

  return {
    group,
    deskLampLight,
    update: (dt: number, elapsed: number, lampMultiplier: number) => {
      ringsGroup.rotation.y += dt * 0.22;
      ringsGroup.rotation.x = Math.sin(elapsed * 0.35) * 0.14;
      deskLampLight.intensity = 42 * lampMultiplier;

      steamWisps.forEach((wisp, idx) => {
        const cycle = ((elapsed * 0.32 + idx * 0.18) % 1);
        wisp.position.y = 0.88 + cycle * 1.45;
        wisp.position.x = Math.sin(elapsed * 1.1 + idx * 1.7) * (0.06 + cycle * 0.16);
        const s = 0.7 + cycle * 1.1;
        wisp.scale.set(s, s * 0.85, s);
        const m = wisp.material as THREE.MeshBasicMaterial;
        m.opacity = Math.sin(cycle * Math.PI) * 0.045;
      });
    },
  };
}
