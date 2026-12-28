import { Member } from '../types';

export interface TacticalArrow {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  color: string;
  style: 'solid' | 'dashed';
  curved: boolean;
}

export interface CanvasPlayerMarker {
  id: number;
  x: number;
  y: number;
  assignedMember?: Member;
  subNames?: string[];
}

export const ARROW_COLORS: { hex: string; label: string }[] = [
  { hex: '#facc15', label: '노랑' },
  { hex: '#ffffff', label: '흰색' },
  { hex: '#ef4444', label: '빨강' },
  { hex: '#38bdf8', label: '하늘' },
  { hex: '#fb923c', label: '주황' },
];

export const clampPercent = (v: number, min = 3, max = 97): number =>
  Math.max(min, Math.min(max, v));

/**
 * 출발~도착점을 기준으로 곡선용 제어점(cx, cy)을 자동 계산합니다.
 * 3:4 피치 비율을 보정해 가로·세로·대각선 어디서든 자연스러운 호가 나옵니다.
 */
export const computeAutoCurveControl = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  flip = false
): { cx: number; cy: number } => {
  const dx = (x2 - x1) * 3;
  const dy = (y2 - y1) * 4;
  const len = Math.hypot(dx, dy);
  if (len < 1) {
    return { cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 };
  }
  const sign = flip ? -1 : 1;
  const nx = (-dy / len) * sign;
  const ny = (dx / len) * sign;
  const offset = Math.min(len * 0.28, 44);
  return {
    cx: clampPercent((x1 + x2) / 2 + (nx * offset) / 3, 2, 98),
    cy: clampPercent((y1 + y2) / 2 + (ny * offset) / 4, 2, 98),
  };
};

/**
 * 이차 베지어 곡선 위 t=0.5 지점(사용자 조절 핸들 위치)을 구합니다.
 */
export const getArrowMidpointOnCurve = (arrow: Pick<TacticalArrow, 'x1' | 'y1' | 'x2' | 'y2' | 'cx' | 'cy'>) => ({
  x: 0.25 * arrow.x1 + 0.5 * arrow.cx + 0.25 * arrow.x2,
  y: 0.25 * arrow.y1 + 0.5 * arrow.cy + 0.25 * arrow.y2,
});

/**
 * 조절 핸들을 (hx, hy)로 끌었을 때 곡선이 정확히 핸들을 지나가도록 제어점을 역산합니다.
 */
export const controlFromMidpoint = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  hx: number,
  hy: number
): { cx: number; cy: number } => ({
  cx: clampPercent(2 * hx - 0.5 * (x1 + x2), -20, 120),
  cy: clampPercent(2 * hy - 0.5 * (y1 + y2), -20, 120),
});

/**
 * 시작점이나 끝점을 연장·이동할 때 기존 곡선의 휘어짐 비율을 자연스럽게 유지합니다.
 */
export const scaleCurveControlForEndpoints = (
  prev: Pick<TacticalArrow, 'x1' | 'y1' | 'x2' | 'y2' | 'cx' | 'cy' | 'curved'>,
  newX1: number,
  newY1: number,
  newX2: number,
  newY2: number
): { cx: number; cy: number } => {
  if (!prev.curved) {
    return { cx: (newX1 + newX2) / 2, cy: (newY1 + newY2) / 2 };
  }

  const oldDx = (prev.x2 - prev.x1) * 3;
  const oldDy = (prev.y2 - prev.y1) * 4;
  const oldLen = Math.hypot(oldDx, oldDy);

  const newDx = (newX2 - newX1) * 3;
  const newDy = (newY2 - newY1) * 4;
  const newLen = Math.hypot(newDx, newDy);

  if (oldLen < 1 || newLen < 1) {
    return { cx: (newX1 + newX2) / 2, cy: (newY1 + newY2) / 2 };
  }

  const oldNx = -oldDy / oldLen;
  const oldNy = oldDx / oldLen;
  const oldMidX = (prev.x1 + prev.x2) / 2;
  const oldMidY = (prev.y1 + prev.y2) / 2;
  const offX = (prev.cx - oldMidX) * 3;
  const offY = (prev.cy - oldMidY) * 4;

  // 기존 곡선의 방향성 있는 휘어짐 비율(signed bend ratio)
  const signedRatio = (offX * oldNx + offY * oldNy) / oldLen;
  const clampedRatio = Math.max(-1.2, Math.min(1.2, signedRatio));

  const newNx = -newDy / newLen;
  const newNy = newDx / newLen;
  const newOffset = clampedRatio * newLen;

  return {
    cx: clampPercent((newX1 + newX2) / 2 + (newNx * newOffset) / 3, -20, 120),
    cy: clampPercent((newY1 + newY2) / 2 + (newNy * newOffset) / 4, -20, 120),
  };
};

/**
 * SVG/Canvas 공통: 화살촉 좌표와 선 끝점을 계산합니다.
 */
export const getArrowHeadGeometry = (
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  headLen: number,
  headWidth: number
) => {
  let tx = x2 - cx;
  let ty = y2 - cy;
  let tlen = Math.hypot(tx, ty);
  if (tlen < 0.001) {
    tx = x2 - x1;
    ty = y2 - y1;
    tlen = Math.hypot(tx, ty) || 1;
  }
  const ux = tx / tlen;
  const uy = ty / tlen;
  const px = -uy;
  const py = ux;

  const baseX = x2 - ux * headLen;
  const baseY = y2 - uy * headLen;
  const leftX = baseX + px * (headWidth / 2);
  const leftY = baseY + py * (headWidth / 2);
  const rightX = baseX - px * (headWidth / 2);
  const rightY = baseY - py * (headWidth / 2);

  // 선 끝점이 화살촉 안쪽에서 멈추도록 살짝 당겨줌
  const lineEndX = x2 - ux * (headLen * 0.62);
  const lineEndY = y2 - uy * (headLen * 0.62);

  return {
    tipX: x2,
    tipY: y2,
    leftX,
    leftY,
    rightX,
    rightY,
    lineEndX,
    lineEndY,
  };
};

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

const loadSafeImage = (src: string, timeoutMs = 2200): Promise<HTMLImageElement | null> => {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    const isDataOrSameOrigin =
      src.startsWith('data:') ||
      src.startsWith('/') ||
      src.startsWith(window.location.origin);

    if (!isDataOrSameOrigin) {
      img.crossOrigin = 'anonymous';
    }

    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
};

const FONT_STACK =
  "'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

/**
 * 전술 보드(경기장 영역 + 헤더 스트립 + 화살표 + 선수)를 고화질 PNG Blob으로 렌더링합니다.
 */
export const renderTacticsBoardToBlob = async (opts: {
  formation: string;
  players: CanvasPlayerMarker[];
  arrows: TacticalArrow[];
}): Promise<Blob> => {
  const { formation, players, arrows } = opts;

  const PITCH_W = 900;
  const PITCH_H = 1200;
  const HEADER_H = 72;
  const PAD = 24;
  const CANVAS_W = PITCH_W + PAD * 2;
  const CANVAS_H = HEADER_H + PITCH_H + PAD * 2;

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('캔버스를 생성할 수 없습니다.');
  }

  // 전체 외곽 배경 (깔끔한 네이비 프레임)
  ctx.fillStyle = '#073763';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 상단 엠블럼 & 포메이션 헤더
  const crestImg = await loadSafeImage('/crest.png', 1500);
  let titleStartX = PAD + 4;
  if (crestImg) {
    try {
      ctx.drawImage(crestImg, PAD + 2, 14, 48, 48);
      titleStartX = PAD + 62;
    } catch {
      // ignore if drawing fails
    }
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 26px ${FONT_STACK}`;
  ctx.fillText('F.C BongHak', titleStartX, 39);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText(`전술 보드 · ${formation}`, CANVAS_W - PAD - 4, 39);

  // 피치 영역 클리핑
  const px = PAD;
  const py = HEADER_H + PAD / 2;

  ctx.save();
  drawRoundedRect(ctx, px, py, PITCH_W, PITCH_H, 28);
  ctx.clip();

  // 잔디 기본색
  ctx.fillStyle = '#1e7e45';
  ctx.fillRect(px, py, PITCH_W, PITCH_H);

  // 잔디 스트라이프 (기존 .soccer-field와 동일한 명암 비율)
  const stripeH = 60;
  for (let y = 0; y < PITCH_H; y += stripeH) {
    const isLight = Math.floor(y / stripeH) % 2 === 0;
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.055)' : 'rgba(0, 0, 0, 0.065)';
    ctx.fillRect(px, py + y, PITCH_W, stripeH);
  }

  // 미세한 비네팅 효과
  const vignette = ctx.createRadialGradient(
    px + PITCH_W / 2,
    py + PITCH_H / 2,
    PITCH_W * 0.25,
    px + PITCH_W / 2,
    py + PITCH_H / 2,
    PITCH_H * 0.65
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vignette;
  ctx.fillRect(px, py, PITCH_W, PITCH_H);

  // 피치 라인
  const inset = 22;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 3;

  // 외곽 터치라인
  ctx.strokeRect(px + inset, py + inset, PITCH_W - inset * 2, PITCH_H - inset * 2);

  // 하프라인
  ctx.beginPath();
  ctx.moveTo(px + inset, py + PITCH_H / 2);
  ctx.lineTo(px + PITCH_W - inset, py + PITCH_H / 2);
  ctx.stroke();

  // 센터 서클 & 스팟
  const centerR = PITCH_W * 0.13;
  ctx.beginPath();
  ctx.arc(px + PITCH_W / 2, py + PITCH_H / 2, centerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(px + PITCH_W / 2, py + PITCH_H / 2, 6, 0, Math.PI * 2);
  ctx.fill();

  // 상단 페널티 박스 & 골에어리어
  const penW = PITCH_W * 0.54;
  const penH = PITCH_H * 0.16;
  const goalW = PITCH_W * 0.24;
  const goalH = PITCH_H * 0.065;
  ctx.strokeRect(px + (PITCH_W - penW) / 2, py + inset, penW, penH);
  ctx.strokeRect(px + (PITCH_W - goalW) / 2, py + inset, goalW, goalH);
  ctx.beginPath();
  ctx.arc(px + PITCH_W / 2, py + PITCH_H * 0.115, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // 하단 페널티 박스 & 골에어리어
  ctx.strokeRect(px + (PITCH_W - penW) / 2, py + PITCH_H - inset - penH, penW, penH);
  ctx.strokeRect(px + (PITCH_W - goalW) / 2, py + PITCH_H - inset - goalH, goalW, goalH);
  ctx.beginPath();
  ctx.arc(px + PITCH_W / 2, py + PITCH_H - PITCH_H * 0.115, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // 전술 화살표 렌더링 (선수 마커 아래에 배치해 가독성 향상)
  arrows.forEach((arrow) => {
    const x1 = px + (arrow.x1 / 100) * PITCH_W;
    const y1 = py + (arrow.y1 / 100) * PITCH_H;
    const cx = px + (arrow.cx / 100) * PITCH_W;
    const cy = py + (arrow.cy / 100) * PITCH_H;
    const x2 = px + (arrow.x2 / 100) * PITCH_W;
    const y2 = py + (arrow.y2 / 100) * PITCH_H;

    const head = getArrowHeadGeometry(x1, y1, cx, cy, x2, y2, 30, 24);

    // 그림자(가독성)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 10;
    if (arrow.style === 'dashed') ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 2);
    ctx.quadraticCurveTo(cx, cy + 2, head.lineEndX, head.lineEndY + 2);
    ctx.stroke();
    ctx.restore();

    // 본체 선
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = arrow.color;
    ctx.lineWidth = 7;
    if (arrow.style === 'dashed') ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, head.lineEndX, head.lineEndY);
    ctx.stroke();
    ctx.restore();

    // 화살촉
    ctx.save();
    ctx.fillStyle = arrow.color;
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(head.tipX, head.tipY);
    ctx.lineTo(head.leftX, head.leftY);
    ctx.lineTo(head.rightX, head.rightY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 출발점 작은 도트
    ctx.save();
    ctx.fillStyle = arrow.color;
    ctx.beginPath();
    ctx.arc(x1, y1, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // 회원 사진 병렬 로딩 (CORS 허용된 경우만 사용, 실패 시 안전하게 이니셜/등번호 대체)
  const photoMap = new Map<number, HTMLImageElement | null>();
  await Promise.all(
    players.map(async (p) => {
      if (p.assignedMember?.photo) {
        const img = await loadSafeImage(p.assignedMember.photo);
        photoMap.set(p.id, img);
      }
    })
  );

  // 선수 마커 렌더링
  const markerR = 44;
  players.forEach((p) => {
    const mx = px + (p.x / 100) * PITCH_W;
    const my = py + (p.y / 100) * PITCH_H;
    const isGK = p.id === 0;
    const assigned = p.assignedMember;
    const photo = photoMap.get(p.id) || null;

    // 그림자
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath();
    ctx.arc(mx, my + 4, markerR + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 원 배경
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, markerR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = assigned ? '#073763' : isGK ? '#f59e0b' : '#073763';
    ctx.fill();

    if (assigned && photo) {
      ctx.save();
      ctx.clip();
      const aspect = photo.width / (photo.height || 1);
      let drawW = markerR * 2;
      let drawH = markerR * 2;
      let drawX = mx - markerR;
      let drawY = my - markerR;
      if (aspect > 1) {
        drawW = drawH * aspect;
        drawX = mx - drawW / 2;
      } else {
        drawH = drawW / aspect;
        drawY = my - drawH / 2;
      }
      ctx.drawImage(photo, drawX, drawY, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = assigned ? `800 28px ${FONT_STACK}` : `800 26px ${FONT_STACK}`;
      const centerText = assigned
        ? assigned.name.slice(0, 1)
        : isGK
        ? 'GK'
        : String(p.id);
      ctx.fillText(centerText, mx, my + 1);
    }

    // 흰색 테두리
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    // 하단 이름 배지
    const labelText = assigned ? assigned.name : isGK ? '골키퍼' : '선택';
    ctx.save();
    ctx.font = `700 20px ${FONT_STACK}`;
    const textW = ctx.measureText(labelText).width;
    const pillW = Math.max(textW + 22, 66);
    const pillH = 30;
    const pillX = mx - pillW / 2;
    const pillY = my + markerR + 8;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.fillStyle = assigned ? 'rgba(4, 30, 56, 0.92)' : 'rgba(0, 0, 0, 0.5)';
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, mx, pillY + pillH / 2 + 1);
    ctx.restore();

    // 교체 예정 선수 이름 배지 (이름만 간결하게 표시)
    if (p.subNames && p.subNames.length > 0) {
      const subText = p.subNames.join(' · ');
      ctx.save();
      ctx.font = `700 17px ${FONT_STACK}`;
      const subTextW = ctx.measureText(subText).width;
      const subPillW = Math.min(Math.max(subTextW + 18, 56), 220);
      const subPillH = 24;
      const subPillX = mx - subPillW / 2;
      const subPillY = Math.min(pillY + pillH + 5, py + PITCH_H - subPillH - 6);

      drawRoundedRect(ctx, subPillX, subPillY, subPillW, subPillH, 6);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(subText, mx, subPillY + subPillH / 2 + 0.5, subPillW - 10);
      ctx.restore();
    }
  });

  // 피치 클립 해제 & 테두리
  ctx.restore();
  ctx.save();
  drawRoundedRect(ctx, px, py, PITCH_W, PITCH_H, 28);
  ctx.strokeStyle = '#166035';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  // PNG Blob 반환 (혹시라도 외부 이미지로 인해 보안 오류가 나면 예외 전파)
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('이미지 변환에 실패했습니다.'));
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });
};
