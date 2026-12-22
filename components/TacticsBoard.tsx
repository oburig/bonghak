import React, { useState, useRef, useEffect } from 'react';
import { FORMATIONS } from '../constants';
import { FormationType, Member } from '../types';
import { RefreshCcw, X, Users } from 'lucide-react';
import { MemberSelector } from './MemberSelector';
import { MemberAvatar } from './MemberAvatar';

interface Props {
  members: Member[];
}

interface PlayerPosition {
  id: number;
  x: number;
  y: number;
  assignedMemberId?: string;
}

const FORMATION_OPTIONS: FormationType[] = [
  FormationType.F442,
  FormationType.F433,
  FormationType.F352,
];

export const TacticsBoard: React.FC<Props> = ({ members }) => {
  const [formation, setFormation] = useState<FormationType>(FormationType.F352);
  const [playerPositions, setPlayerPositions] = useState<PlayerPosition[]>([]);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [showMemberPicker, setShowMemberPicker] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartPos = useRef({ x: 0, y: 0, time: 0 });

  useEffect(() => {
    const base = FORMATIONS[formation as keyof typeof FORMATIONS] || FORMATIONS['3-5-2'];
    setPlayerPositions((prev) =>
      base.map((pos, idx) => ({
        id: idx,
        x: pos.x,
        y: pos.y,
        assignedMemberId: prev[idx]?.assignedMemberId,
      }))
    );
  }, [formation]);

  const handlePointerDown = (e: React.PointerEvent, id: number) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragStartPos.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    setDraggingId(id);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (draggingId === null || !containerRef.current) return;
    const container = containerRef.current.getBoundingClientRect();
    const dist = Math.hypot(
      e.clientX - dragStartPos.current.x,
      e.clientY - dragStartPos.current.y
    );

    if (dist > 5) {
      let x = ((e.clientX - container.left) / container.width) * 100;
      let y = ((e.clientY - container.top) / container.height) * 100;
      x = Math.max(7, Math.min(93, x));
      y = Math.max(7, Math.min(93, y));
      setPlayerPositions((prev) =>
        prev.map((p) => (p.id === draggingId ? { ...p, x, y } : p))
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent, id: number) => {
    if (draggingId === null) return;
    const duration = Date.now() - dragStartPos.current.time;
    const dist = Math.hypot(
      e.clientX - dragStartPos.current.x,
      e.clientY - dragStartPos.current.y
    );
    if (dist < 10 && duration < 300) {
      setShowMemberPicker(id);
    }
    setDraggingId(null);
  };

  const handleReset = () => {
    const base = FORMATIONS[formation as keyof typeof FORMATIONS] || FORMATIONS['3-5-2'];
    setPlayerPositions(
      base.map((pos, idx) => ({
        id: idx,
        x: pos.x,
        y: pos.y,
        assignedMemberId: undefined,
      }))
    );
  };

  const assignMember = (memberId: string) => {
    if (showMemberPicker === null) return;
    setPlayerPositions((prev) =>
      prev.map((p) =>
        p.id === showMemberPicker ? { ...p, assignedMemberId: memberId } : p
      )
    );
    setShowMemberPicker(null);
  };

  const assignedCount = playerPositions.filter((p) => p.assignedMemberId).length;

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-[#073763] tracking-tight">
            전술 보드
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            친선경기용 · {assignedCount}/11명 배정 · 탭 배정 / 드래그 이동
          </p>
        </div>
        <button
          onClick={handleReset}
          aria-label="포메이션 초기화"
          title="배정 및 위치 초기화"
          className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 active:scale-95 transition-all flex items-center justify-center shrink-0"
        >
          <RefreshCcw className="w-4 h-4" />
        </button>
      </div>

      {/* 포메이션 빠른 선택 탭 */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl tabular-nums">
        {FORMATION_OPTIONS.map((opt) => (
          <button
            key={opt}
            onClick={() => setFormation(opt)}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              formation === opt
                ? 'bg-[#073763] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      {/* 실제 잔디 스트라이프 피치 */}
      <div
        ref={containerRef}
        className="relative w-full max-w-[440px] mx-auto aspect-[3/4] soccer-field rounded-2xl border-2 border-[#166035] overflow-hidden touch-none select-none"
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

        {/* 선수 마커 */}
        {playerPositions.map((p) => {
          const assignedMember = members.find((m) => m.id === p.assignedMemberId);
          const isGK = p.id === 0;
          const displayLabel = isGK ? 'GK' : p.id;

          return (
            <div
              key={p.id}
              onPointerDown={(e) => handlePointerDown(e, p.id)}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => handlePointerUp(e, p.id)}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10 ${
                draggingId === p.id ? 'scale-115 z-20' : 'hover:scale-105'
              } transition-transform duration-150 cursor-pointer select-none`}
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
            </div>
          );
        })}
      </div>

      {showMemberPicker !== null && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md h-[82vh] sm:h-[75vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />
            <div className="p-4 sm:p-5 flex justify-between items-center border-b border-slate-100">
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
            <div className="flex-1 overflow-hidden">
              <MemberSelector
                members={members}
                selectedIds={
                  playerPositions.find((p) => p.id === showMemberPicker)
                    ?.assignedMemberId
                    ? [
                        playerPositions.find((p) => p.id === showMemberPicker)!
                          .assignedMemberId!,
                      ]
                    : []
                }
                onToggle={(id) => assignMember(id)}
              />
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-2">
              <button
                onClick={() => {
                  setPlayerPositions((prev) =>
                    prev.map((p) =>
                      p.id === showMemberPicker
                        ? { ...p, assignedMemberId: undefined }
                        : p
                    )
                  );
                  setShowMemberPicker(null);
                }}
                className="flex-1 min-h-[44px] py-2.5 bg-white text-red-600 border border-red-200 rounded-xl font-bold text-sm hover:bg-red-50 transition-colors"
              >
                배정 해제
              </button>
              <button
                onClick={() => setShowMemberPicker(null)}
                className="flex-1 min-h-[44px] py-2.5 bg-[#073763] text-white rounded-xl font-bold text-sm hover:bg-[#0a4a84] transition-colors"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
