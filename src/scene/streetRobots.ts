import * as THREE from 'three';
import type { InspectableRef } from '../core/types';
import type { MaterialLibrary } from '../materials/materialLibrary';
import {
  createRobot,
  DEFAULT_ROBOT_PARAMS,
  type EyeStyle,
  type RobotController,
  type RobotExpression,
  type RobotParams,
  type VisorThemeId,
} from './robot';

const STREET_Y = 0.025;

const VISOR_THEME_ORDER: readonly VisorThemeId[] = [
  'reference',
  'emerald',
  'sakura',
  'iridescent',
  'norry',
  'midnight',
];

const EYE_STYLE_ORDER: readonly EyeStyle[] = [
  'outlineThin',
  'outlineThick',
  'solid',
  'pupil',
  'highlight',
];

export interface StreetRobotInfo {
  id: string;
  name: string;
  district: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  activeExpression: RobotExpression;
  visorTheme: VisorThemeId;
  rainbowHead: boolean;
  eyeStyle: EyeStyle;
  helmetWorn: boolean;
  isPatrolling: boolean;
}

interface PatrolRobotUnit {
  id: string;
  name: string;
  district: string;
  controller: RobotController;
  params: RobotParams;
  patrolWrapper: THREE.Group;
  waypoints: THREE.Vector3[];
  waypointIndex: number;
  speed: number;
  pauseTimer: number;
  currentHeading: number;
  pingPong: boolean;
  pingDir: 1 | -1;
}

export interface StreetRobotsHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  getRobots: () => StreetRobotInfo[];
  getRobotById: (id: string) => StreetRobotInfo | undefined;
  getRobotObject: (id: string) => THREE.Object3D | undefined;
  getRobotWorldPos: (id: string) => [number, number, number] | undefined;
  setPointerNdc: (nx: number, ny: number) => void;
  setHoveredRobot: (id: string | null) => void;
  triggerWobble: (id: string) => void;
  randomizeExpression: (id: string) => RobotExpression | undefined;
  toggleHelmet: (id: string) => boolean | undefined;
  cycleTheme: (id: string) => { rainbowHead: boolean; visorTheme: VisorThemeId } | undefined;
  cycleEyeStyle: (id: string) => EyeStyle | undefined;
  update: (elapsed: number, rawDt: number, simDt: number, paused: boolean) => void;
  dispose: () => void;
}

function createStreetAsphaltTexture(repeatX: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for street asphalt');
  }

  // Dark asphalt base
  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 0, 512, 128);

  // Subtle asphalt grain
  for (let i = 0; i < 1600; i++) {
    const x = (i * 197) % 512;
    const y = (i * 97 + (i % 7) * 19) % 128;
    const v = 22 + (i % 24);
    ctx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer shoulder lines
  ctx.fillStyle = 'rgba(235, 226, 210, 0.36)';
  ctx.fillRect(0, 8, 512, 3);
  ctx.fillRect(0, 117, 512, 3);

  // Warm dashed center divider line
  ctx.fillStyle = 'rgba(235, 186, 94, 0.78)';
  for (let x = 14; x < 512; x += 64) {
    ctx.fillRect(x, 62, 34, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.anisotropy = 8;
  return tex;
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function buildStreetRobots(mats: MaterialLibrary): StreetRobotsHandle {
  const group = new THREE.Group();
  group.name = 'CityStreetsAndRobots';
  const interactables: THREE.Object3D[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Helper to lay down an asphalt corridor with brass/stone side curbs
  const addRoadSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width: number,
    withBollards = false,
  ): void => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const yaw = Math.atan2(dx, dz);

    const roadGroup = new THREE.Group();
    roadGroup.position.set(midX, 0, midZ);
    roadGroup.rotation.y = Math.atan2(-dz, dx);
    void yaw;

    const tex = createStreetAsphaltTexture(Math.max(1, Math.round(len * 1.1)));
    disposableTextures.push(tex);
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.86,
        metalness: 0.08,
      }),
    );

    const asphalt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 0.03, width)), roadMat);
    asphalt.position.y = STREET_Y - 0.015;
    asphalt.receiveShadow = true;
    roadGroup.add(asphalt);

    // Sidewalk curbs
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(len + 0.04, 0.042, 0.07)),
        mats.darkGranite,
      );
      curb.position.set(0, STREET_Y - 0.008, side * (width * 0.5 + 0.035));
      curb.receiveShadow = true;
      roadGroup.add(curb);

      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(len + 0.04, 0.012, 0.018)),
        mats.polishedBrass,
      );
      trim.position.set(0, STREET_Y + 0.015, side * (width * 0.5 + 0.01));
      roadGroup.add(trim);
    }

    if (withBollards) {
      const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.019, 0.085, 8));
      const count = Math.floor(len / 1.6);
      for (let i = 1; i < count; i++) {
        const bx = -len * 0.5 + (i / count) * len;
        const bol = new THREE.Mesh(bollardGeo, mats.polishedBrass);
        bol.position.set(bx, STREET_Y + 0.045, -(width * 0.5 + 0.04));
        roadGroup.add(bol);
      }
    }

    group.add(roadGroup);
  };

  // Helper to lay down a zebra crosswalk on Silicon Grand Boulevard
  const addZebraCrosswalk = (x: number, z: number, width: number): void => {
    const zebraMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dfd5c3',
        roughness: 0.72,
      }),
    );
    for (let i = -2; i <= 2; i++) {
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.06, 0.004, width * 0.78)),
        zebraMat,
      );
      stripe.position.set(x + i * 0.11, STREET_Y + 0.002, z);
      group.add(stripe);
    }
  };

  // 1. Silicon Grand Boulevard (front main street)
  addRoadSegment(-6.8, 4.52, 5.6, 4.52, 0.78, true);
  addZebraCrosswalk(-2.1, 4.52, 0.78);
  addZebraCrosswalk(2.8, 4.52, 0.78);

  // 2. West Processor Avenue (rectangular plaza circuit between Copper Junction & Processor Sq)
  addRoadSegment(-5.55, 1.15, -3.35, 1.15, 0.42);
  addRoadSegment(-5.55, 1.82, -3.35, 1.82, 0.42);
  addRoadSegment(-5.35, 0.96, -5.35, 2.01, 0.42);
  addRoadSegment(-3.55, 0.96, -3.55, 2.01, 0.42);

  // Decorative plaza median inside West Processor Avenue
  const medianPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.26, 0.045, 0.24)),
    mats.darkGranite,
  );
  medianPad.position.set(-4.45, STREET_Y + 0.005, 1.485);
  medianPad.receiveShadow = true;
  group.add(medianPad);

  const medianLantern = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.045, 10, 8)),
    mats.warmWindowGlow,
  );
  medianLantern.position.set(-4.45, STREET_Y + 0.16, 1.485);
  group.add(medianLantern);

  // 3. East Promenade Avenue (connecting near Hero Crossing down to Silicon Grand Boulevard)
  addRoadSegment(2.65, 3.55, 5.08, 3.55, 0.48);
  addRoadSegment(4.85, 3.35, 4.85, 4.65, 0.48);

  // Build 3 autonomous & interactive NORRY robots
  const units: PatrolRobotUnit[] = [];

  const spawnRobotUnit = (cfg: {
    id: string;
    name: string;
    district: string;
    scale: number;
    speed: number;
    pingPong: boolean;
    waypoints: [number, number][];
    initialParams: Partial<RobotParams>;
  }): void => {
    const params: RobotParams = {
      ...DEFAULT_ROBOT_PARAMS,
      helmetGlow: 0.72,
      trackCursor: true,
      autoBlink: true,
      idleMotion: true,
      heartBubble: true,
      randomExpression: true,
      speckleStrength: 0.85,
      ...cfg.initialParams,
    };

    const controller = createRobot(params);

    const patrolWrapper = new THREE.Group();
    patrolWrapper.name = `StreetRobot_${cfg.id}`;
    const startPt = cfg.waypoints[0];
    patrolWrapper.position.set(startPt[0], STREET_Y, startPt[1]);
    patrolWrapper.scale.setScalar(cfg.scale);

    // Compensate robot.root default position (0, -1.05, 0.28) so ball rests flush on STREET_Y
    const offsetGroup = new THREE.Group();
    offsetGroup.position.set(0, 1.05, -0.28);
    offsetGroup.add(controller.root);
    patrolWrapper.add(offsetGroup);

    const ref: InspectableRef = {
      kind: 'robot',
      id: cfg.id,
      title: cfg.name,
      subtitle: `${cfg.district} • Click to wobble & inspect`,
      object: controller.root,
    };

    for (const target of controller.getHitTargets()) {
      target.userData.inspectable = ref;
      interactables.push(target);
    }

    // Generous invisible hitbox inside controller.root so clicking from Overview is effortless
    const hitbox = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 2.55, 12)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    hitbox.position.set(0, 1.25, 0);
    hitbox.userData.inspectable = ref;
    controller.root.add(hitbox);
    interactables.push(hitbox);

    group.add(patrolWrapper);

    units.push({
      id: cfg.id,
      name: cfg.name,
      district: cfg.district,
      controller,
      params,
      patrolWrapper,
      waypoints: cfg.waypoints.map(([wx, wz]) => new THREE.Vector3(wx, STREET_Y, wz)),
      waypointIndex: 1 % cfg.waypoints.length,
      speed: cfg.speed,
      pauseTimer: 1.0,
      currentHeading: 0,
      pingPong: cfg.pingPong,
      pingDir: 1,
    });
  };

  spawnRobotUnit({
    id: 'BOT-01',
    name: 'NORRY-01 Rainbow Courier',
    district: 'Silicon Grand Boulevard',
    scale: 0.22,
    speed: 0.62,
    pingPong: true,
    waypoints: [
      [-5.3, 4.52],
      [-2.1, 4.52],
      [0.9, 4.52],
      [4.85, 4.52],
    ],
    initialParams: {
      rainbowHead: true,
      visorTheme: 'reference',
      eyeStyle: 'outlineThin',
      expression: 'happy',
    },
  });

  spawnRobotUnit({
    id: 'BOT-02',
    name: 'NORRY-02 Emerald Patrol',
    district: 'West Processor Avenue',
    scale: 0.2,
    speed: 0.46,
    pingPong: false,
    waypoints: [
      [-5.35, 1.15],
      [-3.55, 1.15],
      [-3.55, 1.82],
      [-5.35, 1.82],
    ],
    initialParams: {
      rainbowHead: false,
      visorTheme: 'emerald',
      eyeStyle: 'highlight',
      expression: 'smile',
    },
  });

  spawnRobotUnit({
    id: 'BOT-03',
    name: 'NORRY-03 Sakura Concierge',
    district: 'East Promenade Avenue',
    scale: 0.2,
    speed: 0.48,
    pingPong: true,
    waypoints: [
      [2.8, 3.55],
      [4.85, 3.55],
      [4.85, 4.46],
    ],
    initialParams: {
      rainbowHead: false,
      visorTheme: 'sakura',
      eyeStyle: 'pupil',
      expression: 'wink',
    },
  });

  const tmpPos = new THREE.Vector3();

  const toInfo = (u: PatrolRobotUnit): StreetRobotInfo => {
    u.controller.getHeadWorldPosition(tmpPos);
    return {
      id: u.id,
      name: u.name,
      district: u.district,
      worldX: u.patrolWrapper.position.x,
      worldY: u.patrolWrapper.position.y,
      worldZ: u.patrolWrapper.position.z,
      activeExpression: u.controller.getActiveExpression(),
      visorTheme: u.params.visorTheme,
      rainbowHead: u.params.rainbowHead,
      eyeStyle: u.params.eyeStyle,
      helmetWorn: u.params.helmetWorn,
      isPatrolling: u.pauseTimer <= 0,
    };
  };

  return {
    group,
    interactables,
    getRobots: () => units.map(toInfo),
    getRobotById: (id: string) => {
      const u = units.find((item) => item.id === id);
      return u ? toInfo(u) : undefined;
    },
    getRobotObject: (id: string) => units.find((u) => u.id === id)?.controller.root,
    getRobotWorldPos: (id: string) => {
      const u = units.find((item) => item.id === id);
      if (!u) return undefined;
      u.controller.getHeadWorldPosition(tmpPos);
      return [tmpPos.x, u.patrolWrapper.position.y, tmpPos.z];
    },
    setPointerNdc: (nx: number, ny: number) => {
      for (const u of units) {
        u.controller.setPointerTarget(nx, ny);
      }
    },
    setHoveredRobot: (id: string | null) => {
      for (const u of units) {
        u.controller.setHoverState(u.id === id);
      }
    },
    triggerWobble: (id: string) => {
      units.find((u) => u.id === id)?.controller.triggerWobble();
    },
    randomizeExpression: (id: string) => {
      const u = units.find((u) => u.id === id);
      if (!u) return undefined;
      return u.controller.randomizeExpression();
    },
    toggleHelmet: (id: string) => {
      const u = units.find((u) => u.id === id);
      if (!u) return undefined;
      u.params.helmetWorn = !u.params.helmetWorn;
      return u.params.helmetWorn;
    },
    cycleTheme: (id: string) => {
      const u = units.find((u) => u.id === id);
      if (!u) return undefined;
      if (u.params.rainbowHead) {
        u.params.rainbowHead = false;
        u.params.visorTheme = VISOR_THEME_ORDER[0];
      } else {
        const nextIdx = VISOR_THEME_ORDER.indexOf(u.params.visorTheme) + 1;
        if (nextIdx >= VISOR_THEME_ORDER.length) {
          u.params.rainbowHead = true;
        } else {
          u.params.visorTheme = VISOR_THEME_ORDER[nextIdx];
        }
      }
      u.controller.setVisorTheme(u.params.visorTheme);
      return { rainbowHead: u.params.rainbowHead, visorTheme: u.params.visorTheme };
    },
    cycleEyeStyle: (id: string) => {
      const u = units.find((u) => u.id === id);
      if (!u) return undefined;
      const nextIdx = (EYE_STYLE_ORDER.indexOf(u.params.eyeStyle) + 1) % EYE_STYLE_ORDER.length;
      u.params.eyeStyle = EYE_STYLE_ORDER[nextIdx];
      return u.params.eyeStyle;
    },
    update: (elapsed: number, rawDt: number, simDt: number, paused: boolean) => {
      for (const u of units) {
        if (!paused && simDt > 0) {
          if (u.pauseTimer > 0) {
            u.pauseTimer = Math.max(0, u.pauseTimer - simDt);
            // Turn gently toward camera (+Z) when pausing at a boulevard waypoint
            const diff = normalizeAngleDiff(0, u.currentHeading);
            u.currentHeading += diff * Math.min(1, simDt * 3.2);
          } else {
            const target = u.waypoints[u.waypointIndex];
            const dx = target.x - u.patrolWrapper.position.x;
            const dz = target.z - u.patrolWrapper.position.z;
            const dist = Math.hypot(dx, dz);

            if (dist <= 0.03) {
              u.patrolWrapper.position.x = target.x;
              u.patrolWrapper.position.z = target.z;
              u.pauseTimer = 2.6;

              if (u.pingPong) {
                let nextIdx = u.waypointIndex + u.pingDir;
                if (nextIdx >= u.waypoints.length || nextIdx < 0) {
                  u.pingDir = (u.pingDir * -1) as 1 | -1;
                  nextIdx = u.waypointIndex + u.pingDir;
                }
                u.waypointIndex = nextIdx;
              } else {
                u.waypointIndex = (u.waypointIndex + 1) % u.waypoints.length;
              }
            } else {
              const step = Math.min(dist, u.speed * simDt);
              u.patrolWrapper.position.x += (dx / dist) * step;
              u.patrolWrapper.position.z += (dz / dist) * step;

              const desiredHeading = Math.atan2(dx, dz);
              const diff = normalizeAngleDiff(desiredHeading, u.currentHeading);
              u.currentHeading += diff * Math.min(1, simDt * 6.5);
            }
          }
        }

        u.patrolWrapper.rotation.y = u.currentHeading;
        u.controller.update(elapsed, rawDt, u.params);
      }
    },
    dispose: () => {
      for (const u of units) u.controller.dispose();
      for (const t of disposableTextures) t.dispose();
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}
