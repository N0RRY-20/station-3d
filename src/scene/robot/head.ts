import * as THREE from 'three';
import { VISOR_THEMES, type RobotParams, type VisorThemeId } from './types';

const visorVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const visorFragmentShader = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uMidColor;
  uniform vec3 uGlowTopColor;
  uniform vec3 uRimCyanColor;
  uniform float uDynamicMode;
  uniform float uRainbowMode;
  uniform vec2 uCursorPos;
  uniform float uClickFlash;
  uniform float uReactionLove;
  uniform float uTime;
  uniform float uGlowBoost;

  varying vec3 vNormalView;
  varying vec3 vViewDir;

  vec3 rainbowPalette(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  }

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.25);

    vec3 baseCol = uBaseColor;
    vec3 midCol = uMidColor;
    vec3 topGlowCol = uGlowTopColor;
    vec3 rimCol = uRimCyanColor;

    if (uDynamicMode > 0.5) {
      float rightShift = smoothstep(-0.35, 0.75, uCursorPos.x + uCursorPos.y * 0.35);

      vec3 violetCenter = vec3(0.28, 0.21, 0.88);
      vec3 violetMid = vec3(0.20, 0.14, 0.72);
      vec3 violetTop = vec3(0.84, 0.78, 1.00);
      vec3 violetRim = vec3(0.14, 0.86, 0.96);

      vec3 limeCenter = vec3(0.16, 0.62, 0.44);
      vec3 limeMid = vec3(0.24, 0.72, 0.38);
      vec3 limeTop = vec3(0.95, 0.98, 0.44);
      vec3 limeRim = vec3(0.86, 0.95, 0.18);

      baseCol = mix(violetCenter, limeCenter, rightShift);
      midCol = mix(violetMid, limeMid, rightShift);
      topGlowCol = mix(violetTop, limeTop, rightShift);
      rimCol = mix(violetRim, limeRim, rightShift);

      vec3 loveCenter = vec3(0.86, 0.25, 0.46);
      vec3 loveMid = vec3(0.52, 0.22, 0.85);
      vec3 loveTop = vec3(1.00, 0.76, 0.86);
      vec3 loveRim = vec3(0.96, 0.64, 0.84);

      baseCol = mix(baseCol, loveCenter, uReactionLove * 0.88);
      midCol = mix(midCol, loveMid, uReactionLove * 0.88);
      topGlowCol = mix(topGlowCol, loveTop, uReactionLove * 0.85);
      rimCol = mix(rimCol, loveRim, uReactionLove * 0.85);

      vec3 flashCenter = vec3(0.08, 0.84, 0.76);
      vec3 flashRim = vec3(0.94, 0.95, 0.34);
      baseCol = mix(baseCol, flashCenter, uClickFlash * 0.92);
      midCol = mix(midCol, flashCenter * 0.85, uClickFlash * 0.92);
      rimCol = mix(rimCol, flashRim, uClickFlash * 0.92);
    }

    if (uRainbowMode > 0.5) {
      float cycle = uTime * 0.28 + N.x * 0.14 + N.y * 0.10;
      vec3 cBase = rainbowPalette(cycle);
      vec3 cMid = rainbowPalette(cycle + 0.18);
      vec3 cTop = rainbowPalette(cycle - 0.12);
      vec3 cRim = rainbowPalette(cycle + 0.34);

      baseCol = mix(vec3(0.08, 0.06, 0.14), cBase, 0.82);
      float lumBase = dot(baseCol, vec3(0.299, 0.587, 0.114));
      baseCol *= mix(1.0, 0.58 / max(lumBase, 0.001), step(0.58, lumBase));

      midCol = mix(vec3(0.04, 0.03, 0.10), cMid, 0.76) * 0.76;
      topGlowCol = mix(cTop, vec3(1.0), 0.38);
      rimCol = mix(cRim, vec3(0.95, 0.98, 1.0), 0.22);

      vec3 flashAccent = rainbowPalette(cycle + 0.5);
      baseCol = mix(baseCol, mix(flashAccent, vec3(0.2, 0.85, 0.95), 0.35), uClickFlash * 0.45);
      rimCol = mix(rimCol, vec3(1.0, 0.98, 0.72), uClickFlash * 0.6);
    }

    float baseGrad = smoothstep(-0.7, 0.72, N.y * 0.65 + N.x * 0.25);
    vec3 color = mix(midCol, baseCol, baseGrad);

    // Highlight lavender lembut di bagian atas kubah (#C4B5FD)
    float topGlow = smoothstep(0.12, 0.94, N.y * 0.85 + N.x * 0.28);
    color = mix(color, topGlowCol, pow(topGlow, 1.8) * 0.62);

    // Fresnel tepi kubah
    float rimWeight = smoothstep(-0.5, 0.85, N.y * 0.45 + 0.55);
    color = mix(color, rimCol, clamp(fresnel * (0.35 + 0.5 * rimWeight), 0.0, 0.82));

    float breathe = 0.018 * sin(uTime * 2.0);
    color += (rimCol * 0.2 + topGlowCol * 0.16) * (uGlowBoost * 0.4 + breathe);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface RobotHeadUpdateParams {
  elapsed: number;
  glowBoost: number;
  rainbowHead: boolean;
  pointerX: number;
  pointerY: number;
  clickFlash: number;
  reactionLove: number;
}

export interface RobotHeadPart {
  group: THREE.Group;
  visorMesh: THREE.Mesh;
  setVisorTheme: (themeId: VisorThemeId) => void;
  update: (params: RobotHeadUpdateParams) => void;
  dispose: () => void;
}

/** Membuat kubah kepala inti robot lengkap dengan shader gradien dan mode warna-warni dinamis. */
export function createRobotHead(
  initialParams: Pick<RobotParams, 'visorTheme' | 'rainbowHead'>,
): RobotHeadPart {
  const group = new THREE.Group();
  group.position.set(0, 0, 0);
  group.scale.set(1.02, 0.96, 1.02);

  const initialTheme = VISOR_THEMES[initialParams.visorTheme];
  const visorGeometry = new THREE.SphereGeometry(0.525, 64, 48);
  const visorMaterial = new THREE.ShaderMaterial({
    vertexShader: visorVertexShader,
    fragmentShader: visorFragmentShader,
    uniforms: {
      uBaseColor: { value: new THREE.Color(initialTheme.baseColor) },
      uMidColor: { value: new THREE.Color(initialTheme.midColor) },
      uGlowTopColor: { value: new THREE.Color(initialTheme.glowTopColor) },
      uRimCyanColor: { value: new THREE.Color(initialTheme.rimCyanColor) },
      uDynamicMode: { value: initialParams.visorTheme === 'iridescent' ? 1 : 0 },
      uRainbowMode: { value: initialParams.rainbowHead ? 1 : 0 },
      uCursorPos: { value: new THREE.Vector2(-0.35, 0.05) },
      uClickFlash: { value: 0 },
      uReactionLove: { value: 0 },
      uTime: { value: 0 },
      uGlowBoost: { value: 0 },
    },
  });

  const visorMesh = new THREE.Mesh(visorGeometry, visorMaterial);
  visorMesh.castShadow = true;
  visorMesh.receiveShadow = true;
  group.add(visorMesh);

  function setVisorTheme(themeId: VisorThemeId): void {
    const theme = VISOR_THEMES[themeId];
    visorMaterial.uniforms.uBaseColor.value.set(theme.baseColor);
    visorMaterial.uniforms.uMidColor.value.set(theme.midColor);
    visorMaterial.uniforms.uGlowTopColor.value.set(theme.glowTopColor);
    visorMaterial.uniforms.uRimCyanColor.value.set(theme.rimCyanColor);
    visorMaterial.uniforms.uDynamicMode.value = themeId === 'iridescent' ? 1 : 0;
  }

  function update(params: RobotHeadUpdateParams): void {
    visorMaterial.uniforms.uTime.value = params.elapsed;
    visorMaterial.uniforms.uGlowBoost.value = params.glowBoost;
    visorMaterial.uniforms.uRainbowMode.value = params.rainbowHead ? 1 : 0;
    visorMaterial.uniforms.uCursorPos.value.set(params.pointerX, params.pointerY);
    visorMaterial.uniforms.uClickFlash.value = params.clickFlash;
    visorMaterial.uniforms.uReactionLove.value = params.reactionLove;
  }

  function dispose(): void {
    visorGeometry.dispose();
    visorMaterial.dispose();
  }

  return {
    group,
    visorMesh,
    setVisorTheme,
    update,
    dispose,
  };
}
