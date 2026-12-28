import React, { useState, useRef, useEffect } from 'react';
import { FORMATIONS } from '../constants';
import { FormationType, Member } from '../types';
import {
  RefreshCcw,
  X,
  Users,
  Share2,
  Download,
  Move,
  Pencil,
  Undo2,
  Trash2,
  Loader2,
  Check,
} from 'lucide-react';
import { MemberSelector } from './MemberSelector';
import { MemberAvatar } from './MemberAvatar';
import {
  ARROW_COLORS,
  TacticalArrow,
  clampPercent,
  computeAutoCurveControl,
  controlFromMidpoint,
  getArrowHeadGeometry,
  getArrowMidpointOnCurve,
  renderTacticsBoardToBlob,
  scaleCurveControlForEndpoints,
} from '../utils/tacticsCanvas';

interface Props {
  members: Member[];
}

interface PlayerPosition {
  id: number;
  x: number;
  y: number;
  assignedMemberId?: string;
  subMemberIds?: string[];
}

type BoardMode = 'move' | 'arrow';
type ArrowStyle = 'solid' | 'dashed';

const FORMATION_OPTIONS: FormationType[] = [
  FormationType.F442,
  FormationType.F433,
  FormationType.F352,
];

const SVG_W = 300;
const SVG_H = 400;

const parseFormationInput = (raw: string): { label: string; lines: number[] } | null => {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  let parts: string[];
  if (cleaned.includes('-')) {
    parts = cleaned.split('-').filter(Boolean);
  } else if (/^\d+$/.test(cleaned)) {
    parts = cleaned.split('');
  } else {
    return null;
  }

  const lines = parts.map((p) => Number(p));
  if (lines.some((n) => !Number.isInteger(n) || n < 1 || n > 7)) return null;
  if (lines.length < 2 || lines.length > 5) return null;

  const totalOutfield = lines.reduce((sum, n) => sum + n, 0);
  if (totalOutfield !== 10) return null;

  return { label: lines.join('-'), lines };
};

const getFormationCoords = (formationLabel: string): { x: number; y: number }[] => {
  if (formationLabel in FORMATIONS) {
    return FORMATIONS[formationLabel as keyof typeof FORMATIONS];
  }

  const parsed = parseFormationInput(formationLabel);
  if (!parsed) return FORMATIONS['3-5-2'];

  const { lines } = parsed;
  const coords: { x: number; y: number }[] = [{ x: 50, y: 90 }]; // GK

  const yMap: Record<number, number[]> = {
    2: [68, 22],
    3: [72, 44, 17],
    4: [74, 54, 34, 16],
    5: [76, 60, 44, 28, 14],
  };
  const yPositions = yMap[lines.length] || [72, 44, 17];

  lines.forEach((count, lineIdx) => {
    const baseY = yPositions[lineIdx];
    const isBackLine = lineIdx === 0;
    const isFrontLine = lineIdx === lines.length - 1;

    let xPositions: number[];
    if (count === 1) {
      xPositions = [50];
    } else if (count === 2) {
      xPositions = isFrontLine ? [38, 62] : [35, 65];
    } else if (count === 3) {
      xPositions = [22, 50, 78];
    } else if (count === 4) {
      xPositions = [18, 39, 61, 82];
    } else if (count === 5) {
      xPositions = [14, 32, 50, 68, 86];
    } else {
      xPositions = Array.from({ length: count }, (_, i) =>
        12 + (76 * i) / (count - 1)
      );
    }

    xPositions.forEach((x, idx) => {
      const isEdge = count >= 3 && (idx === 0 || idx === count - 1);
      let y = baseY;
      if (isEdge && isBackLine && count >= 4) {
        y = baseY - (count >= 5 ? 4 : 2);
      } else if (isEdge && isFrontLine && count === 3) {
        y = baseY + 3;
      }
      coords.push({ x, y });
    });
  });

  return coords;
};

const renderSvgArrow = (arrow: TacticalArrow, key: string, isDraft = false) => {
  const x1 = (arrow.x1 / 100) * SVG_W;
  const y1 = (arrow.y1 / 100) * SVG_H;
  const cx = (arrow.cx / 100) * SVG_W;
  const cy = (arrow.cy / 100) * SVG_H;
  const x2 = (arrow.x2 / 100) * SVG_W;
  const y2 = (arrow.y2 / 100) * SVG_H;

  const head = getArrowHeadGeometry(x1, y1, cx, cy, x2, y2, 10.5, 8.2);
  const pathD = `M ${x1} ${y1} Q ${cx} ${cy} ${head.lineEndX} ${head.lineEndY}`;
  const shadowPathD = `M ${x1} ${y1 + 1} Q ${cx} ${cy + 1} ${head.lineEndX} ${head.lineEndY + 1}`;
  const headPoints = `${head.tipX},${head.tipY} ${head.leftX},${head.leftY} ${head.rightX},${head.rightY}`;

  return (
    <g key={key} opacity={isDraft ? 0.9 : 1}>
      <path
        d={shadowPathD}
        fill="none"
        stroke="rgba(0,0,0,0.28)"
        strokeWidth={3.6}
        strokeLinecap="round"
        strokeDasharray={arrow.style === 'dashed' ? '6.5 5' : undefined}
      />
      <path
        d={pathD}
        fill="none"
        stroke={arrow.color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeDasharray={arrow.style === 'dashed' ? '6.5 5' : undefined}
      />
      <polygon points={headPoints} fill={arrow.color} />
      <circle cx={x1} cy={y1} r={2.2} fill={arrow.color} />
    </g>
  );
};

export const TacticsBoard: React.FC<Props> = ({ members }) => {
  const [formation, setFormation] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('bh_tactics_formation');
      if (saved && (saved in FORMATIONS || parseFormationInput(saved))) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return FormationType.F352;
  });
  const [customInput, setCustomInput] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('bh_tactics_formation');
      if (saved && !(saved in FORMATIONS) && parseFormationInput(saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return '';
  });
  const [customError, setCustomError] = useState<string | null>(null);
  const [playerPositions, setPlayerPositions] = useState<PlayerPosition[]>([]);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [showMemberPicker, setShowMemberPicker] = useState<number | null>(null);
  const [pickerTab, setPickerTab] = useState<'starter' | 'sub'>('starter');

  // 전술 모드 및 화살표 상태
  const [mode, setMode] = useState<BoardMode>('move');
  const [arrows, setArrows] = useState<TacticalArrow[]>([]);
  const [arrowColor, setArrowColor] = useState<string>(ARROW_COLORS[0].hex);
  const [arrowStyle, setArrowStyle] = useState<ArrowStyle>('solid');
  const [arrowCurved, setArrowCurved] = useState<boolean>(true);
  const [draftArrow, setDraftArrow] = useState<TacticalArrow | null>(null);
  const [editingArrow, setEditingArrow] = useState<{
    id: string;
    part: 'start' | 'mid' | 'end';
  } | null>(null);

  // 이미지 공유/저장 상태
  const [isExporting, setIsExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartPos = useRef({ x: 0, y: 0, time: 0 });
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const base = getFormationCoords(formation);
    setPlayerPositions((prev) =>
      base.map((pos, idx) => ({
        id: idx,
        x: pos.x,
        y: pos.y,
        assignedMemberId: prev[idx]?.assignedMemberId,
        subMemberIds: prev[idx]?.subMemberIds,
      }))
    );
    try {
      localStorage.setItem('bh_tactics_formation', formation);
    } catch {
      // ignore storage errors
    }
  }, [formation]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const showFeedback = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setFeedback({ text, tone });
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 2600);
  };

  const getPointerPercent = (clientX: number, clientY: number) => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: clampPercent(((clientX - rect.left) / rect.width) * 100, 3, 97),
      y: clampPercent(((clientY - rect.top) / rect.height) * 100, 3, 97),
    };
  };

  const handleApplyCustomFormation = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = parseFormationInput(customInput);
    if (!parsed) {
      setCustomError('필드 10명 기준으로 입력해 주세요 (예: 4231, 3-4-2-1)');
      return;
    }
    setCustomError(null);
    setFormation(parsed.label);
    setCustomInput(parsed.label);
  };

  // 선수 이동 핸들러
  const handlePlayerPointerDown = (e: React.PointerEvent, id: number) => {
    if (mode !== 'move') return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartPos.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    setDraggingId(id);
  };

  const handlePlayerPointerMove = (e: React.PointerEvent) => {
    if (mode !== 'move' || draggingId === null || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dist = Math.hypot(
      e.clientX - dragStartPos.current.x,
      e.clientY - dragStartPos.current.y
    );

    if (dist > 5) {
      const x = clampPercent(((e.clientX - rect.left) / rect.width) * 100, 7, 93);
      const y = clampPercent(((e.clientY - rect.top) / rect.height) * 100, 7, 93);
      setPlayerPositions((prev) =>
        prev.map((p) => (p.id === draggingId ? { ...p, x, y } : p))
      );
    }
  };

  const handlePlayerPointerUp = (e: React.PointerEvent, id: number) => {
    if (mode !== 'move' || draggingId === null) return;
    const duration = Date.now() - dragStartPos.current.time;
    const dist = Math.hypot(
      e.clientX - dragStartPos.current.x,
      e.clientY - dragStartPos.current.y
    );
    if (dist < 10 && duration < 300) {
      setPickerTab('starter');
      setShowMemberPicker(id);
    }
    setDraggingId(null);
  };

  // 화살표 그리기 & 곡선 핸들 드래그 핸들러
  const handlePitchPointerDown = (e: React.PointerEvent) => {
    if (mode !== 'arrow') return;
    const pt = getPointerPercent(e.clientX, e.clientY);
    if (!pt) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDraftArrow({
      id: `arrow_${Date.now()}`,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      cx: pt.x,
      cy: pt.y,
      color: arrowColor,
      style: arrowStyle,
      curved: arrowCurved,
    });
  };

  const handleHandlePointerDown = (
    e: React.PointerEvent,
    arrowId: string,
    part: 'start' | 'mid' | 'end'
  ) => {
    if (mode !== 'arrow') return;
    e.stopPropagation();
    containerRef.current?.setPointerCapture(e.pointerId);
    setEditingArrow({ id: arrowId, part });
  };

  const handlePitchPointerMove = (e: React.PointerEvent) => {
    if (mode !== 'arrow') return;
    const pt = getPointerPercent(e.clientX, e.clientY);
    if (!pt) return;

    if (editingArrow) {
      setArrows((prev) =>
        prev.map((a) => {
          if (a.id !== editingArrow.id) return a;
          if (editingArrow.part === 'mid') {
            const nextCtrl = controlFromMidpoint(a.x1, a.y1, a.x2, a.y2, pt.x, pt.y);
            return { ...a, cx: nextCtrl.cx, cy: nextCtrl.cy, curved: true };
          }
          if (editingArrow.part === 'start') {
            const dist = Math.hypot((a.x2 - pt.x) * 3, (a.y2 - pt.y) * 4);
            if (dist < 10) return a;
            const nextCtrl = scaleCurveControlForEndpoints(a, pt.x, pt.y, a.x2, a.y2);
            return { ...a, x1: pt.x, y1: pt.y, cx: nextCtrl.cx, cy: nextCtrl.cy };
          }
          // editingArrow.part === 'end'
          const dist = Math.hypot((pt.x - a.x1) * 3, (pt.y - a.y1) * 4);
          if (dist < 10) return a;
          const nextCtrl = scaleCurveControlForEndpoints(a, a.x1, a.y1, pt.x, pt.y);
          return { ...a, x2: pt.x, y2: pt.y, cx: nextCtrl.cx, cy: nextCtrl.cy };
        })
      );
      return;
    }

    if (draftArrow) {
      const nextCtrl = draftArrow.curved
        ? computeAutoCurveControl(draftArrow.x1, draftArrow.y1, pt.x, pt.y)
        : { cx: (draftArrow.x1 + pt.x) / 2, cy: (draftArrow.y1 + pt.y) / 2 };
      setDraftArrow((prev) =>
        prev ? { ...prev, x2: pt.x, y2: pt.y, cx: nextCtrl.cx, cy: nextCtrl.cy } : null
      );
    }
  };

  const handlePitchPointerUp = () => {
    if (mode !== 'arrow') return;
    if (editingArrow) {
      setEditingArrow(null);
      return;
    }
    if (draftArrow) {
      const dx = (draftArrow.x2 - draftArrow.x1) * 3;
      const dy = (draftArrow.y2 - draftArrow.y1) * 4;
      if (Math.hypot(dx, dy) >= 14) {
        setArrows((prev) => [...prev, draftArrow]);
      }
      setDraftArrow(null);
    }
  };

  const handleReset = () => {
    const base = getFormationCoords(formation);
    setPlayerPositions(
      base.map((pos, idx) => ({
        id: idx,
        x: pos.x,
        y: pos.y,
        assignedMemberId: undefined,
        subMemberIds: undefined,
      }))
    );
    setArrows([]);
    setDraftArrow(null);
    setEditingArrow(null);
    showFeedback('포메이션과 화살표를 초기화했습니다.');
  };

  const assignMember = (memberId: string) => {
    if (showMemberPicker === null) return;
    setPlayerPositions((prev) =>
      prev.map((p) => {
        if (p.id !== showMemberPicker) return p;
        return {
          ...p,
          assignedMemberId: memberId,
          subMemberIds: (p.subMemberIds || []).filter((id) => id !== memberId),
        };
      })
    );
    setShowMemberPicker(null);
  };

  const toggleSubMember = (memberId: string) => {
    if (showMemberPicker === null) return;
    setPlayerPositions((prev) =>
      prev.map((p) => {
        if (p.id !== showMemberPicker) return p;
        if (p.assignedMemberId === memberId) return p;
        const current = p.subMemberIds || [];
        const next = current.includes(memberId)
          ? current.filter((id) => id !== memberId)
          : [...current, memberId];
        return { ...p, subMemberIds: next };
      })
    );
  };

  const buildImageFile = async (): Promise<{ blob: Blob; file: File; filename: string }> => {
    const blob = await renderTacticsBoardToBlob({
      formation,
      players: playerPositions.map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        assignedMember: members.find((m) => m.id === p.assignedMemberId),
        subNames: (p.subMemberIds || [])
          .map((id) => members.find((m) => m.id === id)?.name)
          .filter((name): name is string => Boolean(name)),
      })),
      arrows,
    });
    const safeFormation = formation.replace(/[^0-9-]/g, '') || 'tactics';
    const filename = `bonghak_tactics_${safeFormation}.png`;
    const file = new File([blob], filename, { type: 'image/png' });
    return { blob, file, filename };
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleShareImage = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { blob, file, filename } = await buildImageFile();
      const canShareFiles =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] });

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: `F.C BongHak 전술 보드 (${formation})`,
        });
        showFeedback('전술 보드 이미지를 공유했습니다.');
      } else {
        triggerDownload(blob, filename);
        showFeedback('이미지로 저장했습니다. 카톡 등에서 첨부해 공유하세요.');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      showFeedback('이미지 생성에 실패했습니다. 다시 시도해 주세요.', 'err');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadImage = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { blob, filename } = await buildImageFile();
      triggerDownload(blob, filename);
      showFeedback('전술 보드 이미지를 저장했습니다.');
    } catch {
      showFeedback('이미지 저장에 실패했습니다. 다시 시도해 주세요.', 'err');
    } finally {
      setIsExporting(false);
    }
  };

  const assignedCount = playerPositions.filter((p) => p.assignedMemberId).length;
  const isCustomActive = !FORMATION_OPTIONS.includes(formation as FormationType);

  return (
    <div className="flex flex-col gap-3 p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 h-full">
      {/* 상단 제목 & 공유/저장/초기화 버튼 */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-[#073763] tracking-tight">
            전술 보드
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            <span className="font-bold text-[#073763]">{formation}</span> · {assignedCount}/11명
            {arrows.length > 0 ? ` · 화살표 ${arrows.length}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleShareImage}
            disabled={isExporting}
            aria-label="전술 보드 이미지 공유"
            title="경기장 영역 이미지 공유"
            className="min-h-[36px] px-2.5 sm:px-3 rounded-xl bg-[#073763] hover:bg-[#0a4a84] disabled:opacity-60 text-white text-xs font-bold active:scale-95 transition-all flex items-center gap-1 whitespace-nowrap"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Share2 className="w-3.5 h-3.5" />
            )}
            <span>공유</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadImage}
            disabled={isExporting}
            aria-label="전술 보드 이미지 저장"
            title="PNG 이미지로 저장"
            className="min-w-[36px] min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-slate-600 active:scale-95 transition-all flex items-center justify-center"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="포메이션 초기화"
            title="배정·위치·화살표 초기화"
            className="min-w-[36px] min-h-[36px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 active:scale-95 transition-all flex items-center justify-center"
          >
            <RefreshCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
            feedback.tone === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {feedback.tone === 'ok' && <Check className="w-3.5 h-3.5 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 포메이션 빠른 선택 탭 + 직접 입력 */}
      <div className="space-y-2">
        <div className={`grid gap-1 p-1 bg-slate-100 rounded-xl tabular-nums ${isCustomActive ? 'grid-cols-4' : 'grid-cols-3'}`}>
          {FORMATION_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setFormation(opt);
                setCustomError(null);
              }}
              className={`min-h-[36px] rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                formation === opt
                  ? 'bg-[#073763] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt}
            </button>
          ))}
          {isCustomActive && (
            <button
              type="button"
              onClick={() => setCustomError(null)}
              className="min-h-[36px] rounded-lg text-xs font-bold bg-[#073763] text-white shadow-sm whitespace-nowrap"
            >
              {formation}
            </button>
          )}
        </div>

        <form onSubmit={handleApplyCustomFormation} className="flex items-center gap-2">
          <input
            type="text"
            inputMode="tel"
            maxLength={9}
            value={customInput}
            onChange={(e) => {
              const filtered = e.target.value.replace(/[^0-9-]/g, '');
              setCustomInput(filtered);
              if (customError) setCustomError(null);
            }}
            placeholder="직접 입력 (예: 4231, 3-4-2-1)"
            aria-label="전술 대형 직접 입력"
            className="flex-1 min-w-0 min-h-[36px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 placeholder:text-slate-400 placeholder:font-medium outline-none focus:ring-2 focus:ring-[#073763]/20 focus:border-[#073763] tabular-nums"
          />
          <button
            type="submit"
            className="min-h-[36px] px-4 rounded-xl bg-[#073763] hover:bg-[#0a4a84] active:scale-[0.98] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-all"
          >
            적용
          </button>
        </form>
        {customError && (
          <p className="text-[11px] font-semibold text-red-600 px-1">{customError}</p>
        )}
      </div>

      {/* 모드 전환 & 화살표 도구 바 */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setMode('move')}
            className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'move'
                ? 'bg-white text-[#073763] shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Move className="w-3.5 h-3.5" />
            <span>선수 이동 · 배정</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('arrow')}
            className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'arrow'
                ? 'bg-white text-[#073763] shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>화살표 그리기</span>
          </button>
        </div>

        {mode === 'arrow' && (
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* 실선/점선 */}
              <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setArrowStyle('solid')}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-bold transition-colors ${
                    arrowStyle === 'solid'
                      ? 'bg-[#073763] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  실선
                </button>
                <button
                  type="button"
                  onClick={() => setArrowStyle('dashed')}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-bold transition-colors ${
                    arrowStyle === 'dashed'
                      ? 'bg-[#073763] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  점선
                </button>
              </div>

              {/* 직선/곡선 */}
              <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setArrowCurved(false)}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-bold transition-colors ${
                    !arrowCurved
                      ? 'bg-[#073763] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  직선
                </button>
                <button
                  type="button"
                  onClick={() => setArrowCurved(true)}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-bold transition-colors ${
                    arrowCurved
                      ? 'bg-[#073763] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  곡선
                </button>
              </div>

              {/* 되돌리기 / 전체 지우기 */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setArrows((prev) => prev.slice(0, -1))}
                  disabled={arrows.length === 0}
                  aria-label="마지막 화살표 되돌리기"
                  title="되돌리기"
                  className="min-w-[30px] min-h-[30px] px-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setArrows([])}
                  disabled={arrows.length === 0}
                  aria-label="화살표 전체 삭제"
                  title="화살표 전체 지우기"
                  className="min-w-[30px] min-h-[30px] px-2 rounded-lg bg-white border border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-40 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 색상 선택 & 조작 안내 */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {ARROW_COLORS.map((c) => {
                  const selected = arrowColor === c.hex;
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setArrowColor(c.hex)}
                      aria-label={`${c.label} 화살표`}
                      title={c.label}
                      className={`w-6 h-6 rounded-full border transition-transform ${
                        c.hex === '#ffffff' ? 'border-slate-300' : 'border-black/15'
                      } ${selected ? 'ring-2 ring-[#073763] ring-offset-1 scale-110' : 'hover:scale-105'}`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
              <span className="text-[10.5px] sm:text-[11px] text-slate-500 whitespace-nowrap">
                양끝 끌어 연장 · 가운데 휘기
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 실제 잔디 스트라이프 피치 */}
      <div
        ref={containerRef}
        onPointerDown={handlePitchPointerDown}
        onPointerMove={handlePitchPointerMove}
        onPointerUp={handlePitchPointerUp}
        onPointerCancel={handlePitchPointerUp}
        className={`relative w-full max-w-[440px] mx-auto aspect-[3/4] soccer-field rounded-2xl border-2 border-[#166035] overflow-hidden touch-none select-none ${
          mode === 'arrow' ? 'cursor-crosshair' : ''
        }`}
      >
        {/* 터치라인 외곽 여백선 */}
        <div className="absolute inset-2.5 border border-white/55 pointer-events-none rounded-sm" />

        {/* 하프라인 & 센터 서클 */}
        <div className="absolute top-1/2 left-2.5 right-2.5 h-[1.5px] bg-white/55 -translate-y-1/2 pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[26%] aspect-square border-[1.5px] border-white/55 rounded-full pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-white/80 rounded-full pointer-events-none" />

        {/* 상단 페널티 박스 & 골에어리어 */}
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-[54%] h-[16%] border-b-[1.5px] border-x-[1.5px] border-white/55 pointer-events-none" />
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-[24%] h-[6.5%] border-b-[1.5px] border-x-[1.5px] border-white/55 pointer-events-none" />
        <div className="absolute top-[11.5%] left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white/75 rounded-full pointer-events-none" />

        {/* 하단 페널티 박스 & 골에어리어 */}
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-[54%] h-[16%] border-t-[1.5px] border-x-[1.5px] border-white/55 pointer-events-none" />
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-[24%] h-[6.5%] border-t-[1.5px] border-x-[1.5px] border-white/55 pointer-events-none" />
        <div className="absolute bottom-[11.5%] left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white/75 rounded-full pointer-events-none" />

        {/* 화살표 SVG 레이어 (선수 마커 아래) */}
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
        >
          {arrows.map((arrow) => renderSvgArrow(arrow, arrow.id))}
          {draftArrow && renderSvgArrow(draftArrow, 'draft', true)}
        </svg>

        {/* 선수 마커 */}
        {playerPositions.map((p) => {
          const assignedMember = members.find((m) => m.id === p.assignedMemberId);
          const subNames = (p.subMemberIds || [])
            .map((id) => members.find((m) => m.id === id)?.name)
            .filter((name): name is string => Boolean(name));
          const isGK = p.id === 0;
          const displayLabel = isGK ? 'GK' : p.id;

          return (
            <div
              key={p.id}
              onPointerDown={(e) => handlePlayerPointerDown(e, p.id)}
              onPointerMove={handlePlayerPointerMove}
              onPointerUp={(e) => handlePlayerPointerUp(e, p.id)}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10 ${
                mode === 'arrow'
                  ? 'pointer-events-none'
                  : draggingId === p.id
                  ? 'scale-115 z-20 cursor-grabbing'
                  : 'hover:scale-105 cursor-pointer'
              } transition-transform duration-150 select-none`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, touchAction: 'none' }}
            >
              <div
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 flex items-center justify-center shadow-md overflow-hidden transition-colors ${
                  assignedMember
                    ? 'border-white bg-white ring-2 ring-[#073763]/40'
                    : isGK
                    ? 'border-white bg-amber-500 hover:bg-amber-600'
                    : 'border-white bg-[#073763] hover:bg-[#0a4a84]'
                }`}
              >
                {assignedMember ? (
                  <MemberAvatar
                    src={assignedMember.photo}
                    name={assignedMember.name}
                    className="w-full h-full rounded-full pointer-events-none border-0"
                  />
                ) : (
                  <span className="text-white text-xs font-bold tabular-nums">
                    {displayLabel}
                  </span>
                )}
              </div>
              <div
                className={`mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold leading-none whitespace-nowrap shadow-sm ${
                  assignedMember
                    ? 'bg-[#041e38]/92 text-white'
                    : 'bg-black/45 text-white/95'
                }`}
              >
                {assignedMember ? assignedMember.name : isGK ? '골키퍼' : '선택'}
              </div>
              {subNames.length > 0 && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-[2px] px-1.5 py-[2.5px] rounded bg-slate-900/75 border border-white/25 text-amber-200 text-[9.5px] font-bold leading-none whitespace-nowrap shadow-sm max-w-[104px] truncate pointer-events-none">
                  {subNames.join(' · ')}
                </div>
              )}
            </div>
          );
        })}

        {/* 화살표 조절 핸들 레이어 (양끝 연장 + 가운데 곡률, 화살표 모드에서만 표시) */}
        {mode === 'arrow' && arrows.length > 0 && (
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="absolute inset-0 w-full h-full pointer-events-none z-[25]"
          >
            {arrows.map((arrow) => {
              const strokeColor = arrow.color === '#ffffff' ? '#073763' : arrow.color;
              const mid = getArrowMidpointOnCurve(arrow);
              const sX = (arrow.x1 / 100) * SVG_W;
              const sY = (arrow.y1 / 100) * SVG_H;
              const mX = (mid.x / 100) * SVG_W;
              const mY = (mid.y / 100) * SVG_H;
              const eX = (arrow.x2 / 100) * SVG_W;
              const eY = (arrow.y2 / 100) * SVG_H;
              const isEditingStart = editingArrow?.id === arrow.id && editingArrow.part === 'start';
              const isEditingMid = editingArrow?.id === arrow.id && editingArrow.part === 'mid';
              const isEditingEnd = editingArrow?.id === arrow.id && editingArrow.part === 'end';

              return (
                <g key={`handles_${arrow.id}`}>
                  {/* 시작점 연장 핸들 */}
                  <g
                    className="pointer-events-auto cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => handleHandlePointerDown(e, arrow.id, 'start')}
                  >
                    <circle cx={sX} cy={sY} r={11} fill="transparent" />
                    <circle
                      cx={sX}
                      cy={sY}
                      r={isEditingStart ? 5.6 : 4}
                      fill="#ffffff"
                      stroke={strokeColor}
                      strokeWidth={2}
                      opacity={isEditingStart ? 1 : 0.85}
                    />
                  </g>

                  {/* 끝점(화살촉) 연장 핸들 */}
                  <g
                    className="pointer-events-auto cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => handleHandlePointerDown(e, arrow.id, 'end')}
                  >
                    <circle cx={eX} cy={eY} r={11} fill="transparent" />
                    <circle
                      cx={eX}
                      cy={eY}
                      r={isEditingEnd ? 5.6 : 4}
                      fill="#ffffff"
                      stroke={strokeColor}
                      strokeWidth={2}
                      opacity={isEditingEnd ? 1 : 0.85}
                    />
                  </g>

                  {/* 가운데 곡률 조절 핸들 */}
                  <g
                    className="pointer-events-auto cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => handleHandlePointerDown(e, arrow.id, 'mid')}
                  >
                    <circle cx={mX} cy={mY} r={12} fill="transparent" />
                    <circle
                      cx={mX}
                      cy={mY}
                      r={isEditingMid ? 6.5 : 5}
                      fill="#ffffff"
                      stroke={strokeColor}
                      strokeWidth={2.2}
                      opacity={isEditingMid ? 1 : 0.92}
                    />
                  </g>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {showMemberPicker !== null && (() => {
        const activePos = playerPositions.find((p) => p.id === showMemberPicker);
        const currentSubIds = activePos?.subMemberIds || [];
        const currentSubMembers = currentSubIds
          .map((id) => members.find((m) => m.id === id))
          .filter((m): m is Member => Boolean(m));
        const availableMembersForPicker =
          pickerTab === 'sub'
            ? members.filter((m) => m.id !== activePos?.assignedMemberId)
            : members;

        return (
          <div className="fixed inset-0 bg-black/60 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
            <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md h-[82vh] sm:h-[75vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />
              <div className="p-4 sm:p-5 pb-3 flex justify-between items-center border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#073763]" />
                  <h3 className="text-base sm:text-lg font-bold text-[#073763]">
                    {showMemberPicker === 0 ? '골키퍼' : `${showMemberPicker}번 포지션`} 선수 배정
                  </h3>
                </div>
                <button
                  onClick={() => setShowMemberPicker(null)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-slate-100 rounded-full text-slate-500 hover:bg-slate-200 transition-colors"
                  aria-label="닫기"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 선발 / 교체 예정 탭 */}
              <div className="px-4 pt-3 pb-2 space-y-2 border-b border-slate-100 bg-slate-50/60">
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPickerTab('starter')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-all ${
                      pickerTab === 'starter'
                        ? 'bg-white text-[#073763] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    선발 선수
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerTab('sub')}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-all tabular-nums ${
                      pickerTab === 'sub'
                        ? 'bg-white text-[#073763] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    교체 예정{currentSubMembers.length > 0 ? ` (${currentSubMembers.length})` : ''}
                  </button>
                </div>

                {pickerTab === 'sub' && (
                  <div className="flex flex-wrap items-center gap-1.5 min-h-[26px]">
                    {currentSubMembers.length > 0 ? (
                      currentSubMembers.map((sm) => (
                        <button
                          key={sm.id}
                          type="button"
                          onClick={() => toggleSubMember(sm.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#073763] text-white text-[11px] font-bold hover:bg-[#0a4a84]"
                        >
                          <span>{sm.name}</span>
                          <X className="w-3 h-3" />
                        </button>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        아래에서 교체 예정 선수를 선택하세요 (복수 선택 가능 · 이름만 표시)
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-hidden">
                <MemberSelector
                  members={availableMembersForPicker}
                  selectedIds={
                    pickerTab === 'starter'
                      ? activePos?.assignedMemberId
                        ? [activePos.assignedMemberId]
                        : []
                      : currentSubIds
                  }
                  onToggle={(id) =>
                    pickerTab === 'starter' ? assignMember(id) : toggleSubMember(id)
                  }
                />
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-2">
                <button
                  onClick={() => {
                    if (pickerTab === 'starter') {
                      setPlayerPositions((prev) =>
                        prev.map((p) =>
                          p.id === showMemberPicker
                            ? { ...p, assignedMemberId: undefined }
                            : p
                        )
                      );
                      setShowMemberPicker(null);
                    } else {
                      setPlayerPositions((prev) =>
                        prev.map((p) =>
                          p.id === showMemberPicker ? { ...p, subMemberIds: [] } : p
                        )
                      );
                    }
                  }}
                  className="flex-1 min-h-[44px] py-2.5 bg-white text-red-600 border border-red-200 rounded-xl font-bold text-sm hover:bg-red-50 transition-colors"
                >
                  {pickerTab === 'starter' ? '선발 해제' : '교체 해제'}
                </button>
                <button
                  onClick={() => setShowMemberPicker(null)}
                  className="flex-1 min-h-[44px] py-2.5 bg-[#073763] text-white rounded-xl font-bold text-sm hover:bg-[#0a4a84] transition-colors"
                >
                  {pickerTab === 'starter' ? '닫기' : '완료'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
