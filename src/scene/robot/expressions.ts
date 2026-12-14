import * as THREE from 'three';
import type { EyeStyle, RobotExpression, RobotParams } from './types';

const CLOSE_DURATION = 0.11;
const OPEN_DURATION = 0.21;
const ACCESSORY_DELAY = 0.07;
const ACCESSORY_POP_DURATION = 0.19;

interface EyeTransitionRenderState {
  scaleX: number;
  scaleY: number;
  alpha: number;
  accessoryScale: number;
  accessoryAlpha: number;
  elapsed: number;
}

function easeInQuad(t: number): number {
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  return clamped * clamped;
}

function easeOutBack(t: number, overshoot = 1.85): number {
  const u = THREE.MathUtils.clamp(t, 0, 1) - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
}

function drawSplitStadiumStroke(
  ctx: CanvasRenderingContext2D,
  rx: number,
  straightHalf: number,
  gapHalf: number,
): void {
  const effectiveCap = Math.min(gapHalf, straightHalf - 1);
  ctx.beginPath();
  ctx.moveTo(-rx, -effectiveCap);
  ctx.lineTo(-rx, -straightHalf);
  ctx.arc(0, -straightHalf, rx, Math.PI, 0, false);
  ctx.lineTo(rx, -effectiveCap);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(rx, effectiveCap);
  ctx.lineTo(rx, straightHalf);
  ctx.arc(0, straightHalf, rx, 0, Math.PI, false);
  ctx.lineTo(-rx, effectiveCap);
  ctx.stroke();
}

function drawClosedStadiumPath(
  ctx: CanvasRenderingContext2D,
  rx: number,
  straightHalf: number,
): void {
  ctx.beginPath();
  ctx.moveTo(-rx, -straightHalf);
  ctx.arc(0, -straightHalf, rx, Math.PI, 0, false);
  ctx.lineTo(rx, straightHalf);
  ctx.arc(0, straightHalf, rx, 0, Math.PI, false);
  ctx.closePath();
}

function drawStyledOvalEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  straightHalf: number,
  eyeStyle: EyeStyle,
  blinkAmount: number,
  gazeX: number,
  gazeY: number,
): void {
  const yScale = Math.max(0.08, 1 - blinkAmount * 0.92);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, yScale);

  if (blinkAmount > 0.72) {
    ctx.lineCap = 'round';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(-rx * 1.02, 0);
    ctx.lineTo(rx * 1.02, 0);
    ctx.stroke();
    ctx.restore();
    return;
  }

  switch (eyeStyle) {
    case 'solid':
      drawClosedStadiumPath(ctx, rx, straightHalf);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      break;

    case 'pupil': {
      drawClosedStadiumPath(ctx, rx, straightHalf);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.save();
      ctx.shadowBlur = 0;
      const px = THREE.MathUtils.clamp(gazeX * 14, -rx * 0.36, rx * 0.36);
      const py = THREE.MathUtils.clamp(-gazeY * 14, -straightHalf * 0.65, straightHalf * 0.65);
      ctx.fillStyle = '#24184a';
      ctx.beginPath();
      ctx.ellipse(px, py, rx * 0.44, (rx + straightHalf) * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px + rx * 0.16, py - rx * 0.18, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'highlight': {
      ctx.lineWidth = 5.8;
      ctx.lineCap = 'round';
      drawClosedStadiumPath(ctx, rx, straightHalf);
      ctx.stroke();

      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.42, -straightHalf * 0.35, 3.6, straightHalf * 0.85, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'outlineThick':
      ctx.lineWidth = 10.6;
      ctx.lineCap = 'butt';
      drawSplitStadiumStroke(ctx, rx, straightHalf, 4.8);
      break;

    case 'outlineThin':
    default:
      ctx.lineWidth = 5.8;
      ctx.lineCap = 'butt';
      drawSplitStadiumStroke(ctx, rx, straightHalf, 4.6);
      break;
  }

  ctx.restore();
}

function drawEyesCanvas(
  ctx: CanvasRenderingContext2D,
  size: number,
  offsetX: number,
  offsetY: number,
  blinkAmount: number,
  expression: RobotExpression,
  eyeStyle: EyeStyle,
  transition: EyeTransitionRenderState,
): void {
  ctx.clearRect(0, 0, size, size);

  const centerX = size * 0.5 + offsetX * 68;
  const centerY = size * 0.52 - offsetY * 50;
  const eyeGap = 110;
  const leftX = centerX - eyeGap * 0.5;
  const rightX = centerX + eyeGap * 0.5;

  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 6.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(235, 245, 255, 0.96)';
  ctx.shadowBlur = 12;

  // 1. Lapisan bentuk mata (menggunakan Squash-Blink + Spring Pop)
  ctx.save();
  ctx.globalAlpha = transition.alpha;
  ctx.translate(centerX, centerY);
  ctx.scale(transition.scaleX, expression === 'blink' ? 1 : transition.scaleY);
  ctx.translate(-centerX, -centerY);

  if (expression !== 'blink' && transition.scaleY < 0.22) {
    // Jembatan kedip halus di titik terendah squash agar stroke tidak bertumpuk
    ctx.lineWidth = 8.0;
    for (const ex of [leftX, rightX]) {
      ctx.beginPath();
      ctx.moveTo(ex - 27, centerY);
      ctx.lineTo(ex + 27, centerY);
      ctx.stroke();
    }
  } else {
    switch (expression) {
      case 'happy':
        // Senang: dua lengkungan tinggi ceria (∩ ∩)
        for (const ex of [leftX, rightX]) {
          ctx.beginPath();
          ctx.arc(ex, centerY + 12, 26, Math.PI * 1.12, Math.PI * 1.88, false);
          ctx.stroke();
        }
        break;

      case 'blink':
        // Tertutup (Blink): dua garis horizontal menyala (— —)
        ctx.lineWidth = 8.0;
        for (const ex of [leftX, rightX]) {
          ctx.beginPath();
          ctx.moveTo(ex - 27, centerY);
          ctx.lineTo(ex + 27, centerY);
          ctx.stroke();
        }
        break;

      case 'smile':
        // Senyum: busur senyum lembut lebar (︵ ︵)
        for (const ex of [leftX, rightX]) {
          ctx.beginPath();
          ctx.moveTo(ex - 29, centerY + 8);
          ctx.quadraticCurveTo(ex, centerY - 22, ex + 29, centerY + 8);
          ctx.stroke();
        }
        break;

      case 'surprised':
        // Kaget: mata oval lebih besar (garis kilat digambar di lapisan aksesori)
        drawStyledOvalEye(ctx, leftX, centerY, 31, 19, eyeStyle, blinkAmount * 0.35, offsetX, offsetY);
        drawStyledOvalEye(ctx, rightX, centerY, 31, 19, eyeStyle, blinkAmount * 0.35, offsetX, offsetY);
        break;

      case 'focus':
        // Fokus: setengah lingkaran bagian bawah dengan atap datar (ᗜ ᗜ)
        ctx.lineWidth = 7.0;
        for (const ex of [leftX, rightX]) {
          ctx.beginPath();
          ctx.moveTo(ex - 30, centerY - 12);
          ctx.lineTo(ex + 30, centerY - 12);
          ctx.lineTo(ex + 30, centerY + 4);
          ctx.arc(ex, centerY + 4, 30, 0, Math.PI, false);
          ctx.closePath();
          ctx.stroke();
        }
        break;

      case 'confused':
        // Bingung: mata sedikit asimetris (tanda ? digambar di lapisan aksesori)
        drawStyledOvalEye(ctx, leftX, centerY, 29, 17, eyeStyle, blinkAmount, offsetX, offsetY);
        drawStyledOvalEye(ctx, rightX, centerY + 2, 24, 12, eyeStyle, blinkAmount, offsetX, offsetY);
        break;

      case 'wink':
        // Wink: kiri oval, kanan sudut siku (<)
        drawStyledOvalEye(ctx, leftX, centerY, 28, 16, eyeStyle, blinkAmount, offsetX, offsetY);
        ctx.lineWidth = 7.4;
        ctx.beginPath();
        ctx.moveTo(rightX + 24, centerY - 22);
        ctx.lineTo(rightX - 18, centerY);
        ctx.lineTo(rightX + 24, centerY + 22);
        ctx.stroke();
        break;

      case 'sleepy':
        // Tidur: dua busur U ke bawah (zZ digambar di lapisan aksesori)
        ctx.lineWidth = 7.2;
        for (const ex of [leftX, rightX]) {
          ctx.beginPath();
          ctx.arc(ex, centerY - 8, 25, Math.PI * 0.12, Math.PI * 0.88, false);
          ctx.stroke();
        }
        break;

      case 'normal':
      default:
        drawStyledOvalEye(ctx, leftX, centerY, 28, 16, eyeStyle, blinkAmount, offsetX, offsetY);
        drawStyledOvalEye(ctx, rightX, centerY, 28, 16, eyeStyle, blinkAmount, offsetX, offsetY);
        break;
    }
  }
  ctx.restore();

  // 2. Lapisan aksesori ekspresi (?, zZ, kilat) dengan pop & gerak lembut terpisah
  if (transition.accessoryAlpha > 0.01 && transition.accessoryScale > 0.01) {
    if (expression === 'surprised') {
      const pulse = 0.94 + 0.06 * Math.sin(transition.elapsed * 7.5);
      const sparkScale = transition.accessoryScale * pulse;
      ctx.save();
      ctx.globalAlpha = transition.accessoryAlpha;
      ctx.lineWidth = 5.2;

      ctx.save();
      ctx.translate(leftX - 32, centerY - 28);
      ctx.scale(sparkScale, sparkScale);
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(-16, -24);
      ctx.moveTo(8, -17);
      ctx.lineTo(5, -34);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(rightX + 32, centerY - 28);
      ctx.scale(sparkScale, sparkScale);
      ctx.beginPath();
      ctx.moveTo(6, -8);
      ctx.lineTo(16, -24);
      ctx.moveTo(-8, -17);
      ctx.lineTo(-5, -34);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    } else if (expression === 'confused') {
      const sway = Math.sin(transition.elapsed * 3.0) * 0.08;
      const bobY = Math.sin(transition.elapsed * 3.0) * 2.5;
      ctx.save();
      ctx.globalAlpha = transition.accessoryAlpha;
      ctx.translate(rightX + 44, centerY - 46 + bobY);
      ctx.rotate(sway);
      ctx.scale(transition.accessoryScale, transition.accessoryScale);
      ctx.font = '700 44px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 0);
      ctx.restore();
    } else if (expression === 'sleepy') {
      const breath = 0.78 + 0.22 * Math.sin(transition.elapsed * 2.6);
      const bob1 = Math.sin(transition.elapsed * 2.6) * 4;
      const bob2 = Math.sin(transition.elapsed * 2.6 - 0.8) * 5;
      const secondScale = THREE.MathUtils.clamp((transition.accessoryScale - 0.14) / 0.86, 0, 1.15);
      const secondAlpha =
        transition.accessoryAlpha * THREE.MathUtils.clamp(secondScale * 1.4, 0, 1);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.save();
      ctx.globalAlpha = transition.accessoryAlpha * breath;
      ctx.translate(rightX + 34, centerY - 32 + bob1);
      ctx.scale(transition.accessoryScale, transition.accessoryScale);
      ctx.font = '700 28px Inter, system-ui, sans-serif';
      ctx.fillText('z', 0, 0);
      ctx.restore();

      if (secondScale > 0.01 && secondAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = secondAlpha * breath;
        ctx.translate(rightX + 52, centerY - 52 + bob2);
        ctx.scale(secondScale, secondScale);
        ctx.font = '700 36px Inter, system-ui, sans-serif';
        ctx.fillText('z', 0, 0);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  ctx.restore();
}

export interface RobotExpressionsUpdateParams {
  eyeOffsetX: number;
  eyeOffsetY: number;
  expression: RobotExpression;
  eyeStyle: EyeStyle;
  autoBlink: boolean;
  reactionTimer: number;
}

export interface RobotExpressionsPart {
  mesh: THREE.Mesh;
  update: (dt: number, params: RobotExpressionsUpdateParams) => void;
  dispose: () => void;
}

/** Membuat lapisan kanvas mata digital prosedural dengan 9 ekspresi, 5 gaya mata, dan kedip otomatis. */
export function createRobotExpressions(
  initialParams: Pick<RobotParams, 'expression' | 'eyeStyle'>,
  initialEyeOffsetX: number,
  initialEyeOffsetY: number,
): RobotExpressionsPart {
  const eyesCanvasSize = 512;
  const eyesCanvas = document.createElement('canvas');
  eyesCanvas.width = eyesCanvasSize;
  eyesCanvas.height = eyesCanvasSize;
  const rawEyesCtx = eyesCanvas.getContext('2d');
  if (!rawEyesCtx) {
    throw new Error('Gagal membuat konteks 2D untuk mata robot.');
  }
  const eyesCtx: CanvasRenderingContext2D = rawEyesCtx;

  const eyesTexture = new THREE.CanvasTexture(eyesCanvas);
  eyesTexture.colorSpace = THREE.SRGBColorSpace;
  eyesTexture.anisotropy = 4;

  const eyesGeometry = new THREE.SphereGeometry(
    0.531,
    40,
    32,
    Math.PI * 0.5 - 0.68,
    1.36,
    Math.PI * 0.5 - 0.56,
    1.12,
  );
  const eyesMaterial = new THREE.MeshBasicMaterial({
    map: eyesTexture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(eyesGeometry, eyesMaterial);
  mesh.renderOrder = 2;

  let nextBlinkIn = 2.8;
  let blinkElapsed = -1;
  const blinkDuration = 0.19;
  let lastDrawnKey = '';

  let displayedExpression: RobotExpression = initialParams.expression;
  let displayedEyeStyle: EyeStyle = initialParams.eyeStyle;
  let pendingExpression: RobotExpression = initialParams.expression;
  let pendingEyeStyle: EyeStyle = initialParams.eyeStyle;
  let transitionPhase: 'idle' | 'closing' | 'opening' = 'idle';
  let transitionElapsed = 0;
  let currentScaleX = 1;
  let currentScaleY = 1;
  let closeStartScaleX = 1;
  let closeStartScaleY = 1;
  let accessoryTimer = ACCESSORY_DELAY + ACCESSORY_POP_DURATION;
  let elapsed = 0;

  drawEyesCanvas(
    eyesCtx,
    eyesCanvasSize,
    initialEyeOffsetX,
    initialEyeOffsetY,
    0,
    initialParams.expression,
    initialParams.eyeStyle,
    {
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      accessoryScale: 1,
      accessoryAlpha: 1,
      elapsed: 0,
    },
  );
  eyesTexture.needsUpdate = true;

  function update(dt: number, params: RobotExpressionsUpdateParams): void {
    elapsed += dt;

    const desiredExpression: RobotExpression =
      params.reactionTimer > 1.25 ? 'focus' : params.expression;
    const desiredEyeStyle = params.eyeStyle;

    // Deteksi perubahan ekspresi / gaya mata dan mulai atau alihkan transisi halus
    if (desiredExpression !== pendingExpression || desiredEyeStyle !== pendingEyeStyle) {
      pendingExpression = desiredExpression;
      pendingEyeStyle = desiredEyeStyle;
      blinkElapsed = -1;

      if (transitionPhase === 'idle') {
        if (displayedExpression === 'blink' && desiredExpression !== 'blink') {
          displayedExpression = pendingExpression;
          displayedEyeStyle = pendingEyeStyle;
          accessoryTimer = 0;
          transitionPhase = 'opening';
          transitionElapsed = 0;
          currentScaleY = 0.06;
          currentScaleX = 1.12;
        } else {
          closeStartScaleX = 1;
          closeStartScaleY = 1;
          transitionPhase = 'closing';
          transitionElapsed = 0;
        }
      } else if (transitionPhase === 'opening') {
        closeStartScaleX = currentScaleX;
        closeStartScaleY = currentScaleY;
        transitionPhase = 'closing';
        transitionElapsed = 0;
      }
    }

    let eyeAlpha = 1;
    let accessoryScale = 1;
    let accessoryAlpha = 1;

    if (transitionPhase === 'closing') {
      transitionElapsed += dt;
      const p = THREE.MathUtils.clamp(transitionElapsed / CLOSE_DURATION, 0, 1);
      const e = easeInQuad(p);
      currentScaleY = THREE.MathUtils.lerp(closeStartScaleY, 0.06, e);
      currentScaleX = THREE.MathUtils.lerp(closeStartScaleX, 1.12, e);
      eyeAlpha = THREE.MathUtils.lerp(1, 0.85, e);
      accessoryScale = Math.max(0, 1 - e * 1.5);
      accessoryAlpha = accessoryScale;

      if (transitionElapsed >= CLOSE_DURATION) {
        displayedExpression = pendingExpression;
        displayedEyeStyle = pendingEyeStyle;
        accessoryTimer = 0;

        if (displayedExpression === 'blink') {
          transitionPhase = 'idle';
          transitionElapsed = 0;
          currentScaleX = 1;
          currentScaleY = 1;
          eyeAlpha = 1;
          nextBlinkIn = Math.max(nextBlinkIn, 2.2);
        } else {
          transitionPhase = 'opening';
          transitionElapsed = 0;
          currentScaleY = 0.06;
          currentScaleX = 1.12;
          accessoryScale = 0;
          accessoryAlpha = 0;
        }
      }
    } else if (transitionPhase === 'opening') {
      transitionElapsed += dt;
      accessoryTimer = Math.min(ACCESSORY_DELAY + ACCESSORY_POP_DURATION, accessoryTimer + dt);

      const p = THREE.MathUtils.clamp(transitionElapsed / OPEN_DURATION, 0, 1);
      const spring = easeOutBack(p, 1.85);
      currentScaleY = Math.max(0.06, spring);
      currentScaleX = 1 + (1 - spring) * 0.12;
      eyeAlpha = THREE.MathUtils.lerp(0.85, 1, Math.min(1, p * 2.5));

      const accT = THREE.MathUtils.clamp(
        (accessoryTimer - ACCESSORY_DELAY) / ACCESSORY_POP_DURATION,
        0,
        1,
      );
      accessoryScale = accT <= 0 ? 0 : easeOutBack(accT, 2.1);
      accessoryAlpha = Math.min(1, accT * 1.6);

      if (transitionElapsed >= OPEN_DURATION) {
        transitionPhase = 'idle';
        transitionElapsed = 0;
        currentScaleX = 1;
        currentScaleY = 1;
        eyeAlpha = 1;
        // Tunda auto-blink agar tidak terjadi kedipan ganda setelah transisi ekspresi
        nextBlinkIn = Math.max(nextBlinkIn, 2.0 + Math.random() * 1.5);
      }
    } else {
      currentScaleX = 1;
      currentScaleY = 1;
      eyeAlpha = 1;
      accessoryTimer = Math.min(ACCESSORY_DELAY + ACCESSORY_POP_DURATION, accessoryTimer + dt);

      const accT = THREE.MathUtils.clamp(
        (accessoryTimer - ACCESSORY_DELAY) / ACCESSORY_POP_DURATION,
        0,
        1,
      );
      accessoryScale = accT <= 0 ? 0 : easeOutBack(accT, 2.1);
      accessoryAlpha = Math.min(1, accT * 1.6);
    }

    let blinkAmount = 0;
    if (transitionPhase === 'idle' && params.autoBlink) {
      if (blinkElapsed >= 0) {
        blinkElapsed += dt;
        const progress = blinkElapsed / blinkDuration;
        if (progress >= 1) {
          blinkElapsed = -1;
          nextBlinkIn = 3.2 + Math.random() * 1.8;
        } else {
          blinkAmount = Math.sin(progress * Math.PI);
        }
      } else {
        nextBlinkIn -= dt;
        if (nextBlinkIn <= 0) {
          blinkElapsed = 0;
        }
      }
    } else {
      blinkElapsed = -1;
    }

    const hasAnimatedAccessory =
      displayedExpression === 'confused' ||
      displayedExpression === 'sleepy' ||
      displayedExpression === 'surprised';

    const quantizedKey = [
      Math.round(params.eyeOffsetX * 300),
      Math.round(params.eyeOffsetY * 300),
      Math.round(blinkAmount * 100),
      displayedExpression,
      displayedEyeStyle,
      Math.round(currentScaleX * 200),
      Math.round(currentScaleY * 200),
      Math.round(eyeAlpha * 100),
      Math.round(accessoryScale * 200),
      Math.round(accessoryAlpha * 100),
      hasAnimatedAccessory ? Math.round(elapsed * 24) : 0,
    ].join(':');

    if (quantizedKey !== lastDrawnKey) {
      lastDrawnKey = quantizedKey;
      drawEyesCanvas(
        eyesCtx,
        eyesCanvasSize,
        params.eyeOffsetX,
        params.eyeOffsetY,
        blinkAmount,
        displayedExpression,
        displayedEyeStyle,
        {
          scaleX: currentScaleX,
          scaleY: currentScaleY,
          alpha: eyeAlpha,
          accessoryScale,
          accessoryAlpha,
          elapsed,
        },
      );
      eyesTexture.needsUpdate = true;
    }
  }

  function dispose(): void {
    eyesGeometry.dispose();
    eyesMaterial.dispose();
    eyesTexture.dispose();
  }

  return {
    mesh,
    update,
    dispose,
  };
}
