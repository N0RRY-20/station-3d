import type * as THREE from 'three';

export const ROBOT_BALL_RADIUS = 0.74;

export type RobotExpression =
  | 'normal'
  | 'happy'
  | 'blink'
  | 'smile'
  | 'surprised'
  | 'focus'
  | 'confused'
  | 'wink'
  | 'sleepy';

export type EyeStyle =
  | 'outlineThin'
  | 'outlineThick'
  | 'solid'
  | 'pupil'
  | 'highlight';

export type VisorThemeId =
  | 'reference'
  | 'iridescent'
  | 'norry'
  | 'sakura'
  | 'emerald'
  | 'midnight';

export interface VisorTheme {
  baseColor: string;
  midColor: string;
  glowTopColor: string;
  rimCyanColor: string;
}

export const VISOR_THEMES: Record<VisorThemeId, VisorTheme> = {
  reference: {
    baseColor: '#8B5CF6',
    midColor: '#6D42E6',
    glowTopColor: '#C4B5FD',
    rimCyanColor: '#A78BFA',
  },
  iridescent: {
    baseColor: '#6b55ee',
    midColor: '#5240d4',
    glowTopColor: '#e4deff',
    rimCyanColor: '#36e8f2',
  },
  norry: {
    baseColor: '#6650e8',
    midColor: '#5442d6',
    glowTopColor: '#dcd6ff',
    rimCyanColor: '#36e8f2',
  },
  sakura: {
    baseColor: '#c060c8',
    midColor: '#8f48c4',
    glowTopColor: '#ffd9f0',
    rimCyanColor: '#ff9a76',
  },
  emerald: {
    baseColor: '#0d9488',
    midColor: '#0f766e',
    glowTopColor: '#ccfbf1',
    rimCyanColor: '#4ade80',
  },
  midnight: {
    baseColor: '#1e3a8a',
    midColor: '#172554',
    glowTopColor: '#93c5fd',
    rimCyanColor: '#22d3ee',
  },
};

export interface RobotParams {
  expression: RobotExpression;
  eyeStyle: EyeStyle;
  visorTheme: VisorThemeId;
  helmetWorn: boolean;
  helmetGlow: number;
  rainbowHead: boolean;
  showEars: boolean;
  trackCursor: boolean;
  autoBlink: boolean;
  idleMotion: boolean;
  heartBubble: boolean;
  randomExpression: boolean;
  speckleStrength: number;
}

/** Alias kompatibilitas dengan nama tipe pada repo asal (robot-three-js). */
export type RobotSceneParams = RobotParams;

export const DEFAULT_ROBOT_PARAMS: RobotParams = {
  expression: 'normal',
  eyeStyle: 'outlineThin',
  visorTheme: 'reference',
  helmetWorn: true,
  helmetGlow: 0.85,
  rainbowHead: true,
  showEars: true,
  trackCursor: true,
  autoBlink: true,
  idleMotion: true,
  heartBubble: true,
  randomExpression: true,
  speckleStrength: 0.85,
};

export interface RobotController {
  root: THREE.Group;
  setPointerTarget: (nx: number, ny: number) => void;
  setHoverState: (hovered: boolean) => void;
  setVisorTheme: (themeId: VisorThemeId) => void;
  setSpeckleStrength: (strength: number) => void;
  setExpression: (expression: RobotExpression) => void;
  randomizeExpression: () => RobotExpression;
  getActiveExpression: () => RobotExpression;
  triggerWobble: () => void;
  getHeadWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  getWorldX: () => number;
  getWorldZ: () => number;
  getHitTargets: () => THREE.Object3D[];
  update: (elapsed: number, delta: number, params: RobotParams) => void;
  dispose: () => void;
}
