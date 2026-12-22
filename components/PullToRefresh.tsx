import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  isRefreshing: boolean;
}

const TRIGGER_THRESHOLD = 64;
const MAX_PULL = 96;

const hasScrollableParentScrolled = (el: EventTarget | null): boolean => {
  let node = el instanceof HTMLElement ? el : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const isScrollable =
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1;
    if (isScrollable && node.scrollTop > 0) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
};

const shouldIgnoreTouchTarget = (el: EventTarget | null): boolean => {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest('[role="dialog"]')) return true;
  if (el.closest('.soccer-field')) return true;
  if (el.closest('input, textarea, select, [contenteditable="true"]')) return true;
  if (el.closest('.fixed.inset-0')) return true;
  return false;
};

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  isRefreshing,
}) => {
  const [pullDistance, setPullDistance] = useState(0);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const refreshingRef = useRef(isRefreshing);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    refreshingRef.current = isRefreshing;
  }, [isRefreshing]);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    const getScrollTop = () =>
      window.scrollY ||
      document.documentElement.scrollTop ||
      document.body.scrollTop ||
      0;

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current) return;
      if (e.touches.length !== 1) return;
      if (getScrollTop() > 2) return;
      if (shouldIgnoreTouchTarget(e.target)) return;
      if (hasScrollableParentScrolled(e.target)) return;

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      pullingRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (refreshingRef.current || startYRef.current === null || startXRef.current === null) {
        return;
      }

      const currentY = e.touches[0].clientY;
      const currentX = e.touches[0].clientX;
      const deltaY = currentY - startYRef.current;
      const deltaX = Math.abs(currentX - startXRef.current);

      if (deltaY <= 0 || getScrollTop() > 2) {
        if (pullingRef.current) {
          pullingRef.current = false;
          pullDistanceRef.current = 0;
          setPullDistance(0);
        }
        return;
      }

      // 가로 스와이프(테이블·탭 스크롤) 시 무시
      if (!pullingRef.current && deltaX > deltaY * 0.8) {
        startYRef.current = null;
        startXRef.current = null;
        return;
      }

      if (deltaY > 8) {
        pullingRef.current = true;
        // 탄성 감쇠 적용
        const damped = Math.min(MAX_PULL, (deltaY - 8) * 0.48);
        pullDistanceRef.current = damped;
        setPullDistance(damped);
        if (e.cancelable) {
          e.preventDefault();
        }
      }
    };

    const handleTouchEnd = () => {
      if (startYRef.current === null) return;
      const releasedDistance = pullDistanceRef.current;
      const wasPulling = pullingRef.current;

      startYRef.current = null;
      startXRef.current = null;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);

      if (wasPulling && releasedDistance >= TRIGGER_THRESHOLD && !refreshingRef.current) {
        void onRefreshRef.current();
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, []);

  const visibleHeight = isRefreshing ? 48 : pullDistance;
  if (visibleHeight <= 0) return null;

  const isReady = pullDistance >= TRIGGER_THRESHOLD;
  const progress = Math.min(1, pullDistance / TRIGGER_THRESHOLD);

  return (
    <div
      aria-live="polite"
      className="flex items-center justify-center overflow-hidden bg-[#f4f6f9] transition-[height] duration-150 ease-out no-print"
      style={{ height: `${visibleHeight}px` }}
    >
      <div
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 shadow-sm text-xs font-bold text-[#073763]"
        style={{ opacity: isRefreshing ? 1 : Math.max(0.35, progress) }}
      >
        {isRefreshing ? (
          <>
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#073763]" />
            <span>최신 버전·데이터 확인 중...</span>
          </>
        ) : (
          <>
            <ArrowDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                isReady ? 'rotate-180 text-[#059669]' : 'text-[#073763]'
              }`}
            />
            <span className={isReady ? 'text-[#059669]' : 'text-[#073763]'}>
              {isReady ? '놓으면 최신화합니다' : '당겨서 새로고침'}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
