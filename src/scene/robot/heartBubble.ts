import * as THREE from 'three';

function createSquircleShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createHeartShape(scale: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.36 * scale);
  shape.bezierCurveTo(
    0.45 * scale,
    -0.06 * scale,
    0.58 * scale,
    0.34 * scale,
    0.26 * scale,
    0.46 * scale,
  );
  shape.bezierCurveTo(0.09 * scale, 0.52 * scale, 0, 0.36 * scale, 0, 0.24 * scale);
  shape.bezierCurveTo(0, 0.36 * scale, -0.09 * scale, 0.52 * scale, -0.26 * scale, 0.46 * scale);
  shape.bezierCurveTo(-0.58 * scale, 0.34 * scale, -0.45 * scale, -0.06 * scale, 0, -0.36 * scale);
  return shape;
}

export interface RobotHeartBubbleUpdateParams {
  elapsed: number;
  enabled: boolean;
  active: boolean;
  helmetLift: number;
}

export interface RobotHeartBubblePart {
  pivot: THREE.Group;
  update: (dt: number, params: RobotHeartBubbleUpdateParams) => void;
  dispose: () => void;
}

/** Membuat balon reaksi hati 3D mengambang di atas kepala robot saat di-hover atau diklik. */
export function createRobotHeartBubble(): RobotHeartBubblePart {
  const pivot = new THREE.Group();
  pivot.position.set(0, 2.91, -0.35);
  pivot.scale.setScalar(0.001);
  pivot.visible = false;

  const bubbleShape = createSquircleShape(0.84, 0.72, 0.29);
  const bubbleGeometry = new THREE.ExtrudeGeometry(bubbleShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 4,
    curveSegments: 24,
  });
  bubbleGeometry.translate(0, 0, -0.035);

  const bubbleMaterial = new THREE.MeshStandardMaterial({
    color: 0xeeeced,
    roughness: 0.42,
    metalness: 0.02,
  });
  const bubbleMesh = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
  bubbleMesh.castShadow = true;
  pivot.add(bubbleMesh);

  const bubbleRimPoints = bubbleShape
    .getPoints(36)
    .map((pt) => new THREE.Vector3(pt.x, pt.y, 0.068));
  const bubbleRimGeometry = new THREE.BufferGeometry().setFromPoints(bubbleRimPoints);
  const bubbleRimMaterial = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.75,
  });
  const bubbleRim = new THREE.LineLoop(bubbleRimGeometry, bubbleRimMaterial);
  pivot.add(bubbleRim);

  const heartShape = createHeartShape(0.46);
  const heartGeometry = new THREE.ExtrudeGeometry(heartShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 3,
    curveSegments: 20,
  });
  const heartMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xd9182b,
    emissive: 0x6e0812,
    emissiveIntensity: 0.14,
    roughness: 0.52,
    metalness: 0.02,
    clearcoat: 0.08,
  });
  const heartMesh = new THREE.Mesh(heartGeometry, heartMaterial);
  heartMesh.position.set(0, -0.03, 0.072);
  pivot.add(heartMesh);

  let bubbleScale = 0;
  let bubbleVel = 0;

  function update(dt: number, params: RobotHeartBubbleUpdateParams): void {
    const targetBubble = params.enabled && params.active ? 1 : 0;
    const bAcc = 120 * (targetBubble - bubbleScale) - 13 * bubbleVel;
    bubbleVel += bAcc * dt;
    bubbleScale = Math.max(0, bubbleScale + bubbleVel * dt);

    if (bubbleScale > 0.01) {
      pivot.visible = true;
      pivot.scale.setScalar(bubbleScale);
      pivot.position.y =
        2.91 + params.helmetLift * 0.92 + Math.sin(params.elapsed * 3.0) * 0.045;
      pivot.rotation.z = Math.sin(params.elapsed * 2.2) * 0.035;
      const heartPulse = 1 + Math.sin(params.elapsed * 5.0) * 0.06;
      heartMesh.scale.setScalar(heartPulse);
    } else {
      pivot.visible = false;
    }
  }

  function dispose(): void {
    bubbleGeometry.dispose();
    bubbleMaterial.dispose();
    bubbleRimGeometry.dispose();
    bubbleRimMaterial.dispose();
    heartGeometry.dispose();
    heartMaterial.dispose();
  }

  return {
    pivot,
    update,
    dispose,
  };
}
