import * as THREE from 'three';

export interface RobotNeckPart {
  group: THREE.Group;
  dispose: () => void;
}

/** Membuat leher bertingkat 3 lapis dengan normal analitik mulus bawaan LatheGeometry. */
export function createRobotNeck(): RobotNeckPart {
  const group = new THREE.Group();

  const whiteMatteMaterial = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.42,
    metalness: 0.03,
  });
  const seamMaterial = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.5,
    metalness: 0.15,
  });

  // 1. Dudukan leher bawah
  const neckMountPoints = [
    new THREE.Vector2(0.36, 0.57),
    new THREE.Vector2(0.456, 0.588),
    new THREE.Vector2(0.448, 0.628),
    new THREE.Vector2(0.412, 0.668),
    new THREE.Vector2(0.34, 0.668),
  ];
  const neckMountGeometry = new THREE.LatheGeometry(neckMountPoints, 64);
  const neckMountMesh = new THREE.Mesh(neckMountGeometry, whiteMatteMaterial);
  neckMountMesh.castShadow = true;
  neckMountMesh.receiveShadow = true;
  group.add(neckMountMesh);

  // 2. Cincin leher bawah
  const neckLowerRingPoints = [
    new THREE.Vector2(0.36, 0.672),
    new THREE.Vector2(0.456, 0.674),
    new THREE.Vector2(0.488, 0.692),
    new THREE.Vector2(0.49, 0.712),
    new THREE.Vector2(0.468, 0.726),
    new THREE.Vector2(0.38, 0.726),
  ];
  const neckLowerRingGeometry = new THREE.LatheGeometry(neckLowerRingPoints, 64);
  const neckLowerRingMesh = new THREE.Mesh(neckLowerRingGeometry, whiteMatteMaterial);
  neckLowerRingMesh.castShadow = true;
  neckLowerRingMesh.receiveShadow = true;
  group.add(neckLowerRingMesh);

  // 3. Cincin leher atas yang memeluk rapat pangkal helm
  const neckUpperRingPoints = [
    new THREE.Vector2(0.36, 0.729),
    new THREE.Vector2(0.468, 0.731),
    new THREE.Vector2(0.514, 0.752),
    new THREE.Vector2(0.522, 0.778),
    new THREE.Vector2(0.512, 0.799),
    new THREE.Vector2(0.494, 0.801),
    new THREE.Vector2(0.456, 0.786),
    new THREE.Vector2(0.36, 0.758),
    new THREE.Vector2(0.001, 0.754),
  ];
  const neckUpperRingGeometry = new THREE.LatheGeometry(neckUpperRingPoints, 64);
  const neckUpperRingMesh = new THREE.Mesh(neckUpperRingGeometry, whiteMatteMaterial);
  neckUpperRingMesh.castShadow = true;
  neckUpperRingMesh.receiveShadow = true;
  group.add(neckUpperRingMesh);

  // Garis pemisah antar cincin leher
  const seamLowerGeo = new THREE.TorusGeometry(0.452, 0.0045, 10, 64);
  const seamUpperGeo = new THREE.TorusGeometry(0.468, 0.0045, 10, 64);
  const seamLowerMesh = new THREE.Mesh(seamLowerGeo, seamMaterial);
  seamLowerMesh.rotation.x = Math.PI / 2;
  seamLowerMesh.position.y = 0.671;
  const seamUpperMesh = new THREE.Mesh(seamUpperGeo, seamMaterial);
  seamUpperMesh.rotation.x = Math.PI / 2;
  seamUpperMesh.position.y = 0.728;
  group.add(seamLowerMesh, seamUpperMesh);

  function dispose(): void {
    neckMountGeometry.dispose();
    neckLowerRingGeometry.dispose();
    neckUpperRingGeometry.dispose();
    seamLowerGeo.dispose();
    seamUpperGeo.dispose();
    whiteMatteMaterial.dispose();
    seamMaterial.dispose();
  }

  return { group, dispose };
}
