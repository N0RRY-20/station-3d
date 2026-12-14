import * as THREE from 'three';
import { createRobotBody } from './body';
import { createRobotEars } from './ears';
import { createRobotExpressions } from './expressions';
import { createRobotHead } from './head';
import { createRobotHeartBubble } from './heartBubble';
import { createRobotHelmet } from './helmet';
import { createRobotNeck } from './neck';
import {
  DEFAULT_ROBOT_PARAMS,
  ROBOT_BALL_RADIUS,
  type EyeStyle,
  type RobotController,
  type RobotExpression,
  type RobotParams,
} from './types';

interface MoodHeadPose {
  pitch: number;
  yaw: number;
  roll: number;
  kickX: number;
  kickZ: number;
}

const MOOD_HEAD_POSES: Record<RobotExpression, MoodHeadPose> = {
  normal: { pitch: 0, yaw: 0, roll: 0, kickX: 0.14, kickZ: 0 },
  happy: { pitch: -0.055, yaw: 0, roll: 0.045, kickX: -0.22, kickZ: 0.14 },
  smile: { pitch: -0.03, yaw: 0, roll: -0.045, kickX: -0.16, kickZ: -0.12 },
  wink: { pitch: -0.025, yaw: 0.055, roll: -0.095, kickX: -0.14, kickZ: -0.22 },
  surprised: { pitch: -0.095, yaw: 0, roll: 0, kickX: -0.34, kickZ: 0 },
  focus: { pitch: 0.06, yaw: 0, roll: 0, kickX: 0.2, kickZ: 0 },
  confused: { pitch: -0.015, yaw: 0.035, roll: 0.125, kickX: -0.1, kickZ: 0.26 },
  sleepy: { pitch: 0.09, yaw: 0, roll: -0.05, kickX: 0.22, kickZ: -0.1 },
  blink: { pitch: 0.025, yaw: 0, roll: 0, kickX: 0.12, kickZ: 0 },
};

const EXPRESSIVE_MOODS: readonly RobotExpression[] = [
  'happy',
  'smile',
  'wink',
  'surprised',
  'focus',
  'confused',
  'sleepy',
];

const PLAYFUL_REACTIONS: readonly RobotExpression[] = ['happy', 'smile', 'wink', 'surprised'];

function pickFromPool(
  pool: readonly RobotExpression[],
  exclude: RobotExpression,
): RobotExpression {
  const candidates = pool.filter((item) => item !== exclude);
  const source = candidates.length > 0 ? candidates : pool;
  return source[Math.floor(Math.random() * source.length)];
}

export { DEFAULT_ROBOT_PARAMS, ROBOT_BALL_RADIUS, VISOR_THEMES } from './types';
export type {
  EyeStyle,
  RobotController,
  RobotExpression,
  RobotParams,
  RobotSceneParams,
  VisorTheme,
  VisorThemeId,
} from './types';

/** Merangkai seluruh komponen robot 3D dan mengoordinasikan animasi, fisika, serta interaksi. */
export function createRobot(initialParams: Partial<RobotParams> = {}): RobotController {
  const resolvedInitial: RobotParams = { ...DEFAULT_ROBOT_PARAMS, ...initialParams };

  const root = new THREE.Group();
  root.position.set(0, -1.05, 0.28);

  let eyeOffsetX = -0.06;
  let eyeOffsetY = 0.01;

  // Part 1: Badan bola keramik berputar + bayangan dasar
  const body = createRobotBody(resolvedInitial.speckleStrength);
  root.add(body.ballPivot, body.baseAoMesh);

  // Carrier atas berpusat di titik tengah bola agar leher & kepala menempel mulus seperti BB-8
  const upperCarrier = new THREE.Group();
  upperCarrier.position.set(0, ROBOT_BALL_RADIUS, 0);
  root.add(upperCarrier);

  // Part 2: Leher bertingkat 3 lapis
  const neck = createRobotNeck();
  upperCarrier.add(neck.group);

  // Part 3: Kepala kubah inti, mata digital, helm kaca glossy, & telinga/antena
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.05, 0);
  upperCarrier.add(headPivot);

  const head = createRobotHead(resolvedInitial);
  headPivot.add(head.group);

  const expressions = createRobotExpressions(resolvedInitial, eyeOffsetX, eyeOffsetY);
  head.group.add(expressions.mesh);

  const helmet = createRobotHelmet(resolvedInitial);
  headPivot.add(helmet.group);

  const ears = createRobotEars(resolvedInitial.showEars);
  helmet.group.add(ears.group);

  // Balon reaksi hati 3D mengambang di atas kepala
  const heartBubble = createRobotHeartBubble();
  root.add(heartBubble.pivot);

  // State animasi & interaksi
  let targetPointerX = -0.25;
  let targetPointerY = 0.05;
  let smoothPointerX = -0.25;
  let smoothPointerY = 0.05;
  let isHovered = false;

  let headYaw = -0.12;
  let headPitch = 0.02;
  let bodyX = 0;
  let bodyZ = 0.28;
  let prevBodyX = 0;
  let prevBodyZ = 0.28;

  const rollAxis = new THREE.Vector3();
  const rollQuat = new THREE.Quaternion();

  let wobbleVelX = 0;
  let wobbleVelZ = 0;
  let wobblePosX = 0;
  let wobblePosZ = 0;
  let reactionTimer = 0;
  let clickFlash = 0;
  let reactionLove = 0;
  let glowBoost = 0;

  let prevActiveExpression: RobotExpression = resolvedInitial.expression;
  let prevEyeStyle: EyeStyle = resolvedInitial.eyeStyle;
  let autoExpression: RobotExpression = resolvedInitial.expression;
  let lastKnownManualExpression: RobotExpression = resolvedInitial.expression;
  let lastRandomEnabled = resolvedInitial.randomExpression;
  let nextExpressionIn = 1.2 + Math.random() * 0.8;
  let moodPitch = 0;
  let moodYaw = 0;
  let moodRoll = 0;
  let exprNodPos = 0;
  let exprNodVel = 0;

  function pickNextOrganicExpression(): void {
    if (autoExpression === 'normal') {
      autoExpression = pickFromPool(EXPRESSIVE_MOODS, 'normal');
      nextExpressionIn = 2.4 + Math.random() * 2.2;
    } else if (Math.random() < 0.3) {
      autoExpression = 'normal';
      nextExpressionIn = 1.4 + Math.random() * 1.2;
    } else {
      autoExpression = pickFromPool(EXPRESSIVE_MOODS, autoExpression);
      nextExpressionIn = 2.4 + Math.random() * 2.2;
    }
  }

  const headWorldCenter = new THREE.Vector3();

  function setPointerTarget(nx: number, ny: number): void {
    targetPointerX = THREE.MathUtils.clamp(nx, -1, 1);
    targetPointerY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  function setHoverState(hovered: boolean): void {
    isHovered = hovered;
  }

  function triggerWobble(): void {
    wobbleVelZ += (Math.random() > 0.5 ? 1 : -1) * 1.6;
    wobbleVelX += 1.05;
    reactionTimer = 2.4;
    clickFlash = 1.0;
    glowBoost = 1.0;
    if (lastRandomEnabled) {
      autoExpression = pickFromPool(PLAYFUL_REACTIONS, autoExpression);
      nextExpressionIn = 3.0 + Math.random() * 1.5;
    }
  }

  function setExpression(expression: RobotExpression): void {
    autoExpression = expression;
    lastKnownManualExpression = expression;
    nextExpressionIn =
      expression === 'normal'
        ? 1.2 + Math.random() * 0.8
        : 2.4 + Math.random() * 1.8;
  }

  function randomizeExpression(): RobotExpression {
    autoExpression = pickFromPool(EXPRESSIVE_MOODS, autoExpression);
    nextExpressionIn = 2.6 + Math.random() * 1.8;
    return autoExpression;
  }

  function getActiveExpression(): RobotExpression {
    return reactionTimer > 1.25 ? 'focus' : autoExpression;
  }

  function getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    head.group.getWorldPosition(headWorldCenter);
    return out.copy(headWorldCenter);
  }

  function getWorldX(): number {
    return root.position.x;
  }

  function getWorldZ(): number {
    return root.position.z;
  }

  function getHitTargets(): THREE.Object3D[] {
    return [body.bodyMesh, head.visorMesh, helmet.glassDomeMesh];
  }

  function update(elapsed: number, delta: number, params: RobotParams): void {
    const dt = Math.min(delta, 0.05);

    smoothPointerX += (targetPointerX - smoothPointerX) * Math.min(1, dt * 6);
    smoothPointerY += (targetPointerY - smoothPointerY) * Math.min(1, dt * 6);

    // Damped spring wobble
    const stiffness = 28;
    const damping = 4.6;
    const accX = -stiffness * wobblePosX - damping * wobbleVelX;
    const accZ = -stiffness * wobblePosZ - damping * wobbleVelZ;
    wobbleVelX += accX * dt;
    wobbleVelZ += accZ * dt;
    wobblePosX += wobbleVelX * dt;
    wobblePosZ += wobbleVelZ * dt;

    if (reactionTimer > 0) {
      reactionTimer = Math.max(0, reactionTimer - dt);
    }
    if (clickFlash > 0) {
      clickFlash = Math.max(0, clickFlash - dt * 1.45);
    }
    if (glowBoost > 0) {
      glowBoost = Math.max(0, glowBoost - dt * 1.5);
    }

    const wantLove = reactionTimer > 0 || isHovered ? 1 : 0;
    reactionLove += (wantLove - reactionLove) * Math.min(1, dt * 4.5);

    // Bola badan berguling secara fisik mengikuti pergerakan robot
    const idleWalkX = params.idleMotion ? Math.sin(elapsed * 0.95) * 0.06 : 0;
    const desiredBodyX = (params.trackCursor ? smoothPointerX * 0.72 : 0) + idleWalkX;
    const desiredBodyZ = 0.28 + (params.trackCursor ? -smoothPointerY * 0.22 : 0);

    prevBodyX = bodyX;
    prevBodyZ = bodyZ;
    const moveLerp = Math.min(1, dt * 4.5);
    bodyX += (desiredBodyX - bodyX) * moveLerp;
    bodyZ += (desiredBodyZ - bodyZ) * moveLerp;

    const dx = bodyX - prevBodyX;
    const dz = bodyZ - prevBodyZ;
    const stepDist = Math.hypot(dx, dz);
    if (stepDist > 1e-5) {
      rollAxis.set(dz, 0, -dx).normalize();
      rollQuat.setFromAxisAngle(rollAxis, stepDist / ROBOT_BALL_RADIUS);
      body.ballPivot.quaternion.premultiply(rollQuat);
    }

    root.position.x = bodyX;
    root.position.z = bodyZ;

    // Carrier atas condong alami di atas bola
    const velLeanZ = THREE.MathUtils.clamp(-(dx / Math.max(dt, 0.001)) * 0.08, -0.22, 0.22);
    const velLeanX = THREE.MathUtils.clamp((dz / Math.max(dt, 0.001)) * 0.08, -0.18, 0.18);
    const targetLeanZ = (params.trackCursor ? -smoothPointerX * 0.1 : 0.03) + velLeanZ;
    const targetLeanX = (params.trackCursor ? 0.08 - smoothPointerY * 0.14 : 0.02) + velLeanX;

    const idleRoll = params.idleMotion ? Math.sin(elapsed * 1.25) * 0.024 : 0;
    const idlePitch = params.idleMotion ? Math.sin(elapsed * 0.9) * 0.014 : 0;

    upperCarrier.rotation.x = wobblePosX + targetLeanX + idlePitch;
    upperCarrier.rotation.z = wobblePosZ + targetLeanZ + idleRoll;

    // Tracking kursor kepala & mata
    const desiredYaw = params.trackCursor ? smoothPointerX * 0.42 : -0.14;
    const desiredPitch = params.trackCursor ? -smoothPointerY * 0.24 + 0.05 : 0.02;
    const desiredEyeX = params.trackCursor ? smoothPointerX * 0.34 : -0.06;
    const desiredEyeY = params.trackCursor ? smoothPointerY * 0.22 : 0.0;

    const headLerp = Math.min(1, dt * 7);
    const eyeLerp = Math.min(1, dt * 11);
    headYaw += (desiredYaw - headYaw) * headLerp;
    headPitch += (desiredPitch - headPitch) * headLerp;
    eyeOffsetX += (desiredEyeX - eyeOffsetX) * eyeLerp;
    eyeOffsetY += (desiredEyeY - eyeOffsetY) * eyeLerp;

    // Ekspresi acak organik bawaan + sinkronisasi perubahan manual dari params
    if (params.randomExpression !== lastRandomEnabled) {
      lastRandomEnabled = params.randomExpression;
      if (params.randomExpression) {
        autoExpression = params.expression;
        lastKnownManualExpression = params.expression;
        nextExpressionIn =
          autoExpression === 'normal'
            ? 1.0 + Math.random() * 0.8
            : 2.4 + Math.random() * 1.8;
      } else {
        autoExpression = params.expression;
        lastKnownManualExpression = params.expression;
      }
    }

    if (params.expression !== lastKnownManualExpression) {
      lastKnownManualExpression = params.expression;
      autoExpression = params.expression;
      nextExpressionIn =
        autoExpression === 'normal'
          ? 1.2 + Math.random() * 0.8
          : 2.4 + Math.random() * 1.8;
    }

    if (params.randomExpression) {
      nextExpressionIn -= dt;
      if (nextExpressionIn <= 0) {
        pickNextOrganicExpression();
      }
    } else {
      autoExpression = params.expression;
    }

    const baseExpression: RobotExpression = params.randomExpression
      ? autoExpression
      : params.expression;

    // Micro head-gesture mengikuti perubahan ekspresi & gaya mata
    const activeExpression: RobotExpression =
      reactionTimer > 1.25 ? 'focus' : baseExpression;

    if (activeExpression !== prevActiveExpression) {
      const pose = MOOD_HEAD_POSES[activeExpression];
      exprNodVel += pose.kickX * 1.4;
      if (reactionTimer < 2.2) {
        wobbleVelZ += pose.kickZ;
      }
      prevActiveExpression = activeExpression;
    } else if (params.eyeStyle !== prevEyeStyle) {
      exprNodVel -= 0.18;
    }
    prevEyeStyle = params.eyeStyle;

    const nodAcc = -110 * exprNodPos - 12 * exprNodVel;
    exprNodVel += nodAcc * dt;
    exprNodPos += exprNodVel * dt;

    const targetMoodPose = MOOD_HEAD_POSES[activeExpression];
    const moodLerp = Math.min(1, dt * 6.5);
    moodPitch += (targetMoodPose.pitch - moodPitch) * moodLerp;
    moodYaw += (targetMoodPose.yaw - moodYaw) * moodLerp;
    moodRoll += (targetMoodPose.roll - moodRoll) * moodLerp;

    headPivot.rotation.y = headYaw + moodYaw;
    headPivot.rotation.x = headPitch + moodPitch + exprNodPos;
    headPivot.rotation.z = moodRoll;

    // Update setiap subsistem robot
    ears.update({
      showEars: params.showEars,
      wobblePosX,
      wobblePosZ,
      idleRoll,
    });

    helmet.update(dt, {
      elapsed,
      helmetWorn: params.helmetWorn,
      helmetGlow: params.helmetGlow,
      glowBoost,
    });

    heartBubble.update(dt, {
      elapsed,
      enabled: params.heartBubble,
      active: reactionTimer > 0 || isHovered,
      helmetLift: helmet.getLift(),
    });

    expressions.update(dt, {
      eyeOffsetX,
      eyeOffsetY,
      expression: baseExpression,
      eyeStyle: params.eyeStyle,
      autoBlink: params.autoBlink,
      reactionTimer,
    });

    head.update({
      elapsed,
      glowBoost,
      rainbowHead: params.rainbowHead,
      pointerX: smoothPointerX,
      pointerY: smoothPointerY,
      clickFlash,
      reactionLove,
    });
  }

  function dispose(): void {
    body.dispose();
    neck.dispose();
    head.dispose();
    expressions.dispose();
    helmet.dispose();
    ears.dispose();
    heartBubble.dispose();
  }

  return {
    root,
    setPointerTarget,
    setHoverState,
    setVisorTheme: head.setVisorTheme,
    setSpeckleStrength: body.setSpeckleStrength,
    setExpression,
    randomizeExpression,
    getActiveExpression,
    triggerWobble,
    getHeadWorldPosition,
    getWorldX,
    getWorldZ,
    getHitTargets,
    update,
    dispose,
  };
}
