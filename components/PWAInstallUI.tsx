import React, { useState } from 'react';
import {
  Download,
  ExternalLink,
  Share,
  PlusSquare,
  MoreVertical,
  Copy,
  Check,
  X,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface InstallButtonProps {
  onOpenGuide: () => void;
}

export const PWAInstallButton: React.FC<InstallButtonProps> = ({ onOpenGuide }) => {
  const { isInstallable, isInstalled, isKakaoInApp, install } = usePWAInstall();

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isKakaoInApp) {
      onOpenGuide();
      return;
    }
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        onOpenGuide();
      }
      return;
    }
    onOpenGuide();
  };

  return (
    <button
      onClick={handleClick}
      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-white text-[#073763] hover:bg-blue-50 active:scale-95 text-xs font-bold shadow-sm transition-all whitespace-nowrap shrink-0"
      aria-label="앱 설치하기"
    >
      <Download className="w-4 h-4 shrink-0" />
      <span>앱 설치하기</span>
    </button>
  );
};

interface KakaoBannerProps {
  onOpenGuide: () => void;
}

export const KakaoInAppBanner: React.FC<KakaoBannerProps> = ({ onOpenGuide }) => {
  const { isKakaoInApp, isInstalled, isIOS, openExternalBrowserFromKakao } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!isKakaoInApp || isInstalled || dismissed) {
    return null;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked in restricted webview
    }
  };

  return (
    <div
      role="region"
      aria-label="카카오톡 인앱 브라우저 안내"
      className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 shadow-sm mb-4 sm:mb-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm font-bold text-slate-900">
              카카오톡 브라우저에서는 앱 설치가 제한됩니다
            </h3>
            <p className="text-xs text-slate-700 leading-relaxed">
              {isIOS
                ? '우측 상단 ⋮ (또는 하단 공유) → Safari로 열기 후 홈 화면에 추가해 주세요.'
                : '우측 상단 ⋮ → 다른 브라우저(크롬/사파리)로 열기 후 설치해 주세요.'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-amber-100/70 transition-colors shrink-0"
          aria-label="안내 닫기"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={openExternalBrowserFromKakao}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#073763] text-white text-xs font-bold hover:bg-[#0a4a84] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          <span>{isIOS ? 'Safari로 열기' : '외부 브라우저로 열기'}</span>
        </button>
        <button
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-amber-200 text-slate-800 text-xs font-semibold hover:bg-amber-100/40 transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? '주소 복사됨' : '링크 복사'}</span>
        </button>
        <button
          onClick={onOpenGuide}
          className="inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-amber-900 hover:underline whitespace-nowrap shrink-0"
        >
          자세히 보기
        </button>
      </div>
    </div>
  );
};

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ isOpen, onClose }) => {
  const {
    isInstallable,
    isIOS,
    isKakaoInApp,
    install,
    openExternalBrowserFromKakao,
  } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore if clipboard API is unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
        <div className="bg-[#073763] p-5 sm:p-6 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="BongHak Manager 앱 아이콘"
              className="w-12 h-12 rounded-2xl border border-white/20 shadow-sm shrink-0"
            />
            <div>
              <h3 id="pwa-guide-title" className="text-lg font-bold leading-snug">
                봉학매니저 앱 설치하기
              </h3>
              <p className="text-xs text-white/75 mt-0.5">
                스토어 없이 홈 화면에서 전체화면 앱처럼 사용
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {isKakaoInApp ? (
            <>
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2">
                <div className="text-sm font-bold text-amber-950">
                  카카오톡 인앱 브라우저로 접속하셨습니다
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  카카오톡 내부 브라우저에서는 보안 정책상 홈 화면 앱 설치 버튼이 동작하지 않습니다.
                  외부 브라우저로 연 뒤 설치해 주세요.
                </p>
              </div>

              <ol className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#073763] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    아래 <strong className="text-slate-900">외부 브라우저로 열기</strong> 버튼을 누르거나,
                    우측 상단 <MoreVertical className="w-4 h-4 inline text-slate-600" /> 메뉴에서{' '}
                    <strong className="text-slate-900">
                      {isIOS ? 'Safari로 열기' : '다른 브라우저로 열기'}
                    </strong>
                    를 선택하세요.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#073763] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    크롬 또는 사파리가 열리면 상단의 <strong className="text-slate-900">앱 설치하기</strong> 버튼을 눌러 바탕화면에 추가하세요.
                  </span>
                </li>
              </ol>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  onClick={openExternalBrowserFromKakao}
                  className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#073763] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0a4a84] active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{isIOS ? 'Safari로 열기' : '크롬/기본 브라우저로 열기'}</span>
                </button>
                <button
                  onClick={handleCopy}
                  className="min-h-[48px] px-4 py-3 rounded-2xl bg-slate-100 text-slate-800 text-sm font-bold flex items-center justify-center gap-2 hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? '복사 완료' : '링크 복사'}</span>
                </button>
              </div>
            </>
          ) : isIOS ? (
            <>
              <p className="text-sm text-slate-600 leading-relaxed">
                아이폰/아이패드(Safari)에서는 아래 순서로 홈 화면에 앱 아이콘을 바로 추가할 수 있습니다.
              </p>
              <ol className="space-y-3 text-sm text-slate-700 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#073763] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Safari 하단(또는 상단)의 <strong className="text-slate-900">공유</strong>{' '}
                    <Share className="w-4 h-4 inline text-[#073763]" /> 버튼을 누르세요.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#073763] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    메뉴를 아래로 내려 <strong className="text-slate-900">홈 화면에 추가</strong>{' '}
                    <PlusSquare className="w-4 h-4 inline text-[#073763]" /> 를 탭하세요.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#073763] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    우측 상단 <strong className="text-slate-900">추가</strong>를 누르면 바탕화면에 앱이 생성됩니다.
                  </span>
                </li>
              </ol>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-600 leading-relaxed">
                스마트폰이나 PC 바탕화면에 앱 아이콘을 추가하면 주소창 없이 전체화면 앱으로 실행됩니다.
              </p>
              {isInstallable ? (
                <button
                  onClick={async () => {
                    const ok = await install();
                    if (ok) onClose();
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#073763] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0a4a84] active:scale-[0.98] transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>지금 바로 앱 설치하기</span>
                </button>
              ) : (
                <ol className="space-y-3 text-sm text-slate-700 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#073763] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      브라우저 우측 상단 <MoreVertical className="w-4 h-4 inline text-slate-600" /> 메뉴
                      (또는 주소창 우측 설치 아이콘)를 누르세요.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#073763] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      <strong className="text-slate-900">홈 화면에 추가</strong> 또는{' '}
                      <strong className="text-slate-900">앱 설치</strong>를 선택하면 바탕화면에 설치됩니다.
                    </span>
                  </li>
                </ol>
              )}
            </>
          )}

          <button
            onClick={onClose}
            className="w-full min-h-[44px] py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition-colors"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-6 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>오프라인 모드 — 저장된 데이터를 표시합니다</span>
    </div>
  );
};
