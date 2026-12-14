import * as THREE from 'three';

export interface RobotEarsUpdateParams {
  showEars: boolean;
  wobblePosX: number;
  wobblePosZ: number;
  idleRoll: number;
}

export interface RobotEarsPart {
  group: THREE.Group;
  update: (params: RobotEarsUpdateParams) => void;
  dispose: () => void;
}

/** Membuat modul telinga/sensor kiri & kanan serta antena berpegas yang menempel pada helm. */
export function createRobotEars(initialShowEars: boolean): RobotEarsPart {
  const group = new THREE.Group();
  group.visible = initialShowEars;

  const earMaterial = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.42,
    metalness: 0.03,
  });

  const earDiscPoints = [
    new THREE.Vector2(0.0, -0.048),
    new THREE.Vector2(0.098, -0.048),
    new THREE.Vector2(0.125, -0.032),
    new THREE.Vector2(0.125, 0.032),
    new THREE.Vector2(0.098, 0.048),
    new THREE.Vector2(0.0, 0.048),
  ];
  const earDiscGeometry = new THREE.LatheGeometry(earDiscPoints, 36);

  const antennaStemGeometry = new THREE.CylinderGeometry(0.012, 0.02, 0.25, 16);
  const antennaTipGeometry = new THREE.SphereGeometry(0.014, 14, 12);

  function createEarSensor(side: -1 | 1): { container: THREE.Group; antennaPivot: THREE.Group } {
    const container = new THREE.Group();
    container.position.set(side * 0.556, -0.02, 0);

    const disc = new THREE.Mesh(earDiscGeometry, earMaterial);
    disc.rotation.z = (side * Math.PI) / 2;
    disc.castShadow = true;
    disc.receiveShadow = true;
    container.add(disc);

    const antennaPivot = new THREE.Group();
    antennaPivot.position.set(side * 0.008, 0.1, 0);
    antennaPivot.rotation.z = -side * 0.03;

    const stem = new THREE.Mesh(antennaStemGeometry, earMaterial);
    stem.position.y = 0.125;
    stem.castShadow = true;

    const tip = new THREE.Mesh(antennaTipGeometry, earMaterial);
    tip.position.y = 0.25;
    tip.castShadow = true;

    antennaPivot.add(stem, tip);
    container.add(antennaPivot);
    group.add(container);

    return { container, antennaPivot };
  }

  const leftSensor = createEarSensor(-1);
  const rightSensor = createEarSensor(1);

  function update(params: RobotEarsUpdateParams): void {
    group.visible = params.showEars;

    // Antena ikut berpegas mengikuti goyangan badan
    leftSensor.antennaPivot.rotation.z = 0.03 - params.wobblePosZ * 0.9 - params.idleRoll * 1.3;
    leftSensor.antennaPivot.rotation.x = -params.wobblePosX * 0.9;
    rightSensor.antennaPivot.rotation.z = -0.03 - params.wobblePosZ * 0.9 - params.idleRoll * 1.3;
    rightSensor.antennaPivot.rotation.x = -params.wobblePosX * 0.9;
  }

  function dispose(): void {
    earDiscGeometry.dispose();
    antennaStemGeometry.dispose();
    antennaTipGeometry.dispose();
    earMaterial.dispose();
  }

  return {
    group,
    update,
    dispose,
  };
}
