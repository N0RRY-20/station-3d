import * as THREE from 'three';
import type { RobotParams } from './types';

// Shader helm kaca glossy terpisah: Rim Light 3D, Pantulan Kaca atas, dan Highlight Kuat/Lembut
const glassHelmetVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const glassHelmetFragmentShader = /* glsl */ `
  uniform float uGlowBoost;
  uniform float uGlowIntensity;
  uniform float uTime;

  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    // 1. Rim Light (Head) & pendaran kaca 3D menyusuri lengkungan luar helm
    float upperArcWeight = smoothstep(-0.42, 0.65, N.y + 0.35);
    float rim = pow(1.0 - ndotv, 3.6);
    float rimStrength = rim * (0.58 + 0.42 * upperArcWeight);

    float rimTight = pow(1.0 - ndotv, 4.4) * (0.62 + 0.38 * upperArcWeight);
    float rimSoft = pow(1.0 - ndotv, 2.1) * (0.45 + 0.55 * upperArcWeight);
    float pulse = 0.94 + 0.06 * sin(uTime * 2.4);
    float glowFactor = (uGlowIntensity + uGlowBoost * 0.45) * pulse;

    // 2. Pantulan Kaca (Head): refleksi studio lembut pada lengkungan atas kubah kaca
    float topReflect = smoothstep(0.18, 0.88, N.y * 0.86 - N.x * 0.25);
    float reflectBand = pow(topReflect, 2.2) * (0.28 + 0.35 * (1.0 - ndotv));

    // 3. Highlight Lembut & Highlight Kuat (kanan-atas mengikuti key light)
    vec3 lightDir = normalize(vec3(0.45, 0.72, 0.52));
    vec3 halfVec = normalize(lightDir + V);
    float specSoft = pow(max(dot(N, halfVec), 0.0), 16.0);
    float specSharp = pow(max(dot(N, halfVec), 0.0), 140.0);

    // Pantulan sekunder halus di kiri-atas
    vec3 fillDir = normalize(vec3(-0.55, 0.55, 0.45));
    vec3 fillHalf = normalize(fillDir + V);
    float specSecondary = pow(max(dot(N, fillHalf), 0.0), 28.0);

    vec3 glassTint = vec3(0.95, 0.97, 1.0);
    vec3 luminousRim = vec3(0.92, 0.97, 1.0) * (rimSoft * 0.42 * glowFactor)
                     + vec3(1.0) * (rimTight * 0.95 * glowFactor);

    vec3 finalColor = glassTint * (0.08 + reflectBand * 0.9 + rimStrength + specSoft * 0.65 + specSecondary * 0.3)
                    + luminousRim
                    + vec3(1.0) * (specSharp * 1.15);

    float alpha = clamp(
      0.045 + rimStrength * 0.84 + rimTight * 0.34 * glowFactor + rimSoft * 0.16 * glowFactor + reflectBand * 0.26 + specSoft * 0.26 + specSharp * 0.86 + specSecondary * 0.14 + uGlowBoost * 0.1,
      0.0,
      0.96
    );

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

// Aura halo 3D mengelilingi siluet luar helm kaca (BackSide + Additive)
const helmetHaloVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const helmetHaloFragmentShader = /* glsl */ `
  uniform float uGlowIntensity;
  uniform float uGlowBoost;
  uniform float uTime;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);

    float facing = clamp(dot(-N, V), 0.0, 1.0);
    float haloFalloff = pow(clamp(facing / 0.56, 0.0, 1.0), 2.5);
    float bottomFade = smoothstep(-0.31, -0.06, vLocalPos.y);
    float pulse = 0.93 + 0.07 * sin(uTime * 2.4);

    float strength = haloFalloff * bottomFade * pulse * (uGlowIntensity * 0.68 + uGlowBoost * 0.25);
    gl_FragColor = vec4(vec3(0.86, 0.94, 1.0) * strength, strength);
  }
`;

export interface RobotHelmetUpdateParams {
  elapsed: number;
  helmetWorn: boolean;
  helmetGlow: number;
  glowBoost: number;
}

export interface RobotHelmetPart {
  group: THREE.Group;
  glassDomeMesh: THREE.Mesh;
  getLift: () => number;
  update: (dt: number, params: RobotHelmetUpdateParams) => void;
  dispose: () => void;
}

/** Membuat helm kaca glossy konsentris beserta aura halo 3D, lampu lokal, dan animasi lepas/pasang. */
export function createRobotHelmet(
  initialParams: Pick<RobotParams, 'helmetWorn' | 'helmetGlow'>,
): RobotHelmetPart {
  const group = new THREE.Group();
  group.position.set(0, 0, 0);
  group.scale.set(1.02, 0.96, 1.02);

  const glassDomeGeometry = new THREE.SphereGeometry(
    0.558,
    64,
    48,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.76,
  );
  const glassDomeMaterial = new THREE.ShaderMaterial({
    vertexShader: glassHelmetVertexShader,
    fragmentShader: glassHelmetFragmentShader,
    uniforms: {
      uGlowBoost: { value: 0 },
      uGlowIntensity: { value: initialParams.helmetGlow },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
  });
  const glassDomeMesh = new THREE.Mesh(glassDomeGeometry, glassDomeMaterial);
  glassDomeMesh.renderOrder = 4;
  group.add(glassDomeMesh);

  const helmetHaloGeometry = new THREE.SphereGeometry(
    0.635,
    64,
    48,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.68,
  );
  const helmetHaloMaterial = new THREE.ShaderMaterial({
    vertexShader: helmetHaloVertexShader,
    fragmentShader: helmetHaloFragmentShader,
    uniforms: {
      uGlowIntensity: { value: initialParams.helmetGlow },
      uGlowBoost: { value: 0 },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
  const helmetHaloMesh = new THREE.Mesh(helmetHaloGeometry, helmetHaloMaterial);
  helmetHaloMesh.renderOrder = 3;
  group.add(helmetHaloMesh);

  const helmetLight = new THREE.PointLight(0xeaf4ff, initialParams.helmetGlow * 0.85, 2.4, 2.0);
  helmetLight.position.set(0, 0.12, 0.18);
  group.add(helmetLight);

  let helmetLift = initialParams.helmetWorn ? 0 : 1;

  function getLift(): number {
    return helmetLift;
  }

  function update(dt: number, params: RobotHelmetUpdateParams): void {
    const targetLift = params.helmetWorn ? 0 : 1;
    helmetLift += (targetLift - helmetLift) * Math.min(1, dt * 7);
    group.position.y = helmetLift * 1.12;
    group.rotation.x = -helmetLift * 0.12;

    glassDomeMaterial.uniforms.uGlowBoost.value = params.glowBoost;
    glassDomeMaterial.uniforms.uGlowIntensity.value = params.helmetGlow;
    glassDomeMaterial.uniforms.uTime.value = params.elapsed;

    helmetHaloMaterial.uniforms.uGlowIntensity.value = params.helmetGlow;
    helmetHaloMaterial.uniforms.uGlowBoost.value = params.glowBoost;
    helmetHaloMaterial.uniforms.uTime.value = params.elapsed;
    helmetHaloMesh.visible = params.helmetGlow > 0.005 || params.glowBoost > 0.01;

    helmetLight.intensity =
      (params.helmetGlow * 0.85 + params.glowBoost * 0.35) *
      (0.94 + 0.06 * Math.sin(params.elapsed * 2.4));
  }

  function dispose(): void {
    glassDomeGeometry.dispose();
    glassDomeMaterial.dispose();
    helmetHaloGeometry.dispose();
    helmetHaloMaterial.dispose();
    helmetLight.dispose();
  }

  return {
    group,
    glassDomeMesh,
    getLift,
    update,
    dispose,
  };
}
