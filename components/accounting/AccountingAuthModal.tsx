import React, { useEffect, useMemo, useState } from 'react';
import { Lock, ShieldCheck, UserCheck, X } from 'lucide-react';
import { AuthorizedAccountingUser, Member } from '../../types';
import { MemberAvatar } from '../MemberAvatar';

export interface ActiveAccountingUser {
  memberId: string;
  name: string;
  label?: string;
  isAdmin: boolean;
}

interface AccountingAuthModalProps {
  isOpen: boolean;
  targetLabel?: string;
  members: Member[];
  authorizedUsers: AuthorizedAccountingUser[];
  adminPassword: string;
  onClose: () => void;
  onSuccess: (user: ActiveAccountingUser) => void;
}

export const AccountingAuthModal: React.FC<AccountingAuthModalProps> = ({
  isOpen,
  targetLabel = '회계 메뉴',
  members,
  authorizedUsers,
  adminPassword,
  onClose,
  onSuccess,
}) => {
  const designatedList = useMemo(() => {
    return authorizedUsers
      .map((au) => {
        const member = members.find((m) => m.id === au.memberId);
        return member ? { ...au, member } : null;
      })
      .filter((item): item is AuthorizedAccountingUser & { member: Member } => item !== null);
  }, [authorizedUsers, members]);

  const [mode, setMode] = useState<'member' | 'admin'>(
    designatedList.length > 0 ? 'member' : 'admin'
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    designatedList[0]?.memberId || ''
  );
  const [pinInput, setPinInput] = useState<string>('');
  const [adminInput, setAdminInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPinInput('');
    setAdminInput('');
    setErrorMsg(null);
    if (designatedList.length > 0) {
      setMode('member');
      setSelectedMemberId((prev) =>
        designatedList.some((d) => d.memberId === prev) ? prev : designatedList[0].memberId
      );
    } else {
      setMode('admin');
      setSelectedMemberId('');
    }
  }, [isOpen, designatedList]);

  if (!isOpen) return null;

  const selectedEntry = designatedList.find((d) => d.memberId === selectedMemberId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'member') {
      if (!selectedEntry) {
        setErrorMsg('회계 담당 회원을 선택해주세요.');
        return;
      }
      if (!pinInput.trim()) {
        setErrorMsg('개인 PIN 번호를 입력해주세요.');
        return;
      }
      if (pinInput.trim() === selectedEntry.pin) {
        onSuccess({
          memberId: selectedEntry.member.id,
          name: selectedEntry.member.name,
          label: selectedEntry.label || selectedEntry.member.clubRole,
          isAdmin: false,
        });
      } else {
        setErrorMsg('개인 PIN 번호가 올바르지 않습니다.');
      }
    } else {
      if (adminInput === adminPassword) {
        onSuccess({
          memberId: 'admin',
          name: '총괄 관리자',
          label: '관리자',
          isAdmin: true,
        });
      } else {
        setErrorMsg('관리자 비밀번호가 올바르지 않습니다.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center p-4 backdrop-blur-md no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accounting-auth-title"
    >
      <div className="bg-white w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl">
        <div className="bg-[#073763] p-6 text-white relative">
          <button
            onClick={onClose}
            aria-label="닫기"
            className="absolute top-4 right-4 min-w-[36px] min-h-[36px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center border border-white/20">
              <Lock className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 id="accounting-auth-title" className="text-lg font-bold">
                {targetLabel} 접근 인증
              </h3>
              <p className="text-xs text-white/75 mt-0.5">
                관리자 및 권한 허용 회원만 열람·관리할 수 있습니다
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          {/* 인증 방식 탭 */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('member');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'member'
                  ? 'bg-white text-[#073763] shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>지정 회원</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setErrorMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'admin'
                  ? 'bg-white text-[#073763] shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>총괄 관리자</span>
            </button>
          </div>

          {mode === 'member' ? (
            designatedList.length > 0 ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    담당 회원 선택
                  </label>
                  <select
                    value={selectedMemberId}
                    onChange={(e) => {
                      setSelectedMemberId(e.target.value);
                      setPinInput('');
                      setErrorMsg(null);
                    }}
                    className="w-full min-h-[46px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-[#073763]/20"
                  >
                    {designatedList.map((item) => (
                      <option key={item.memberId} value={item.memberId}>
                        {item.member.name}
                        {item.label ? ` (${item.label})` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedEntry && (
                    <div className="mt-2.5 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                      <MemberAvatar
                        src={selectedEntry.member.photo}
                        name={selectedEntry.member.name}
                        className="w-8 h-8 rounded-full shrink-0"
                        iconClassName="w-4 h-4"
                      />
                      <div className="text-xs min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {selectedEntry.member.name}
                        </div>
                        <div className="text-slate-500 truncate">
                          {selectedEntry.label || selectedEntry.member.clubRole || '지정 회원'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    개인 PIN 번호
                  </label>
                  <input
                    autoFocus
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    placeholder="••••"
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      setErrorMsg(null);
                    }}
                    className={`w-full min-h-[48px] px-4 bg-slate-50 border rounded-xl text-center text-2xl font-bold tracking-[0.4em] outline-none focus:ring-2 focus:ring-[#073763]/20 tabular-nums ${
                      errorMsg ? 'border-red-300 ring-2 ring-red-100' : 'border-slate-200'
                    }`}
                  />
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  아직 지정된 회계 담당 회원이 없습니다.
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  <strong>총괄 관리자</strong> 탭에서 비밀번호로 입장한 뒤,
                  회계 설정 → 접근 허용 회원 메뉴에서 담당 회원을 등록해 주세요.
                </p>
                <button
                  type="button"
                  onClick={() => setMode('admin')}
                  className="mt-1 min-h-[38px] px-4 rounded-xl bg-[#073763] text-white text-xs font-bold"
                >
                  총괄 관리자로 입장
                </button>
              </div>
            )
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-600">
                총괄 관리자 비밀번호
              </label>
              <input
                autoFocus
                type="password"
                inputMode="numeric"
                placeholder="••••"
                value={adminInput}
                onChange={(e) => {
                  setAdminInput(e.target.value);
                  setErrorMsg(null);
                }}
                className={`w-full min-h-[48px] px-4 bg-slate-50 border rounded-xl text-center text-2xl font-bold tracking-[0.4em] outline-none focus:ring-2 focus:ring-[#073763]/20 tabular-nums ${
                  errorMsg ? 'border-red-300 ring-2 ring-red-100' : 'border-slate-200'
                }`}
              />
              <p className="text-[11px] text-slate-400 text-center">
                총괄 관리자는 회계 접근 허용 회원 지정 및 PIN 변경이 가능합니다.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold text-center">
              {errorMsg}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
            >
              취소
            </button>
            {(mode === 'admin' || designatedList.length > 0) && (
              <button
                type="submit"
                className="flex-[2] min-h-[46px] rounded-2xl bg-[#073763] hover:bg-[#0a4a84] text-white text-sm font-bold"
              >
                {targetLabel} 입장
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
