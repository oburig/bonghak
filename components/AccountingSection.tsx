import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Coins,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  LogOut,
  Plus,
  Settings,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AccountingSettings,
  AccountingTransaction,
  AuthorizedAccountingUser,
  DuesPayment,
  Member,
  PaymentMethod,
  TransactionType,
} from '../types';
import { DuesView } from './accounting/DuesView';
import { LedgerView } from './accounting/LedgerView';
import { VoucherView } from './accounting/VoucherView';
import { ReportView } from './accounting/ReportView';
import { TransactionFormModal } from './accounting/TransactionFormModal';
import { ActiveAccountingUser } from './accounting/AccountingAuthModal';
import { MemberAvatar } from './MemberAvatar';
import { formatKRW, getKSTYearMonth, isMemberDuesTarget } from '../utils/accounting';

interface AccountingSectionProps {
  members: Member[];
  transactions: AccountingTransaction[];
  duesPayments: DuesPayment[];
  settings: AccountingSettings;
  isAuthorized: boolean; // 총괄 관리자(1716) 여부
  currentUser: ActiveAccountingUser | null;
  onLockAccounting: () => void;
  onRequireAuth: (action: () => void) => void;
  onRequireAdminAuth: (action: () => void) => void;
  onRecordDues: (payload: {
    member: Member;
    months: string[];
    date: string;
    amountPerMonth: number;
    paymentMethod: PaymentMethod;
    memo?: string;
  }) => void;
  onBatchRecordDues?: (payload: {
    members: Member[];
    month: string;
    date: string;
    amount: number;
    paymentMethod: PaymentMethod;
  }) => void;
  onCancelDues: (payment: DuesPayment) => void;
  onSaveTransaction: (tx: AccountingTransaction, isEdit: boolean) => void;
  onDeleteTransaction: (tx: AccountingTransaction) => void;
  onToggleApproveTransaction: (tx: AccountingTransaction) => void;
  onSaveSettings: (nextSettings: AccountingSettings) => void;
}

type AccountingSubTab = 'dues' | 'ledger' | 'voucher' | 'report';

export const AccountingSection: React.FC<AccountingSectionProps> = ({
  members,
  transactions,
  duesPayments,
  settings,
  isAuthorized,
  currentUser,
  onLockAccounting,
  onRequireAuth,
  onRequireAdminAuth,
  onRecordDues,
  onCancelDues,
  onSaveTransaction,
  onDeleteTransaction,
  onToggleApproveTransaction,
  onSaveSettings,
}) => {
  const [subTab, setSubTab] = useState<AccountingSubTab>('dues');
  const [showTxModal, setShowTxModal] = useState(false);
  const [txModalType, setTxModalType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<AccountingTransaction | null>(null);
  const [focusedVoucherId, setFocusedVoucherId] = useState<string | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'access'>('general');

  // 설정 모달 임시 상태
  const [draftSettings, setDraftSettings] = useState<AccountingSettings>(settings);
  const [newAuthMemberId, setNewAuthMemberId] = useState<string>('');
  const [newAuthPin, setNewAuthPin] = useState<string>('');
  const [newAuthLabel, setNewAuthLabel] = useState<string>('');
  const [accessFormError, setAccessFormError] = useState<string | null>(null);
  const [visiblePins, setVisiblePins] = useState<Record<string, boolean>>({});
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editingPinValue, setEditingPinValue] = useState<string>('');

  const currentBalance = useMemo(() => {
    const net = transactions.reduce(
      (sum, t) =>
        sum + (t.type === 'income' ? Number(t.amount) || 0 : -(Number(t.amount) || 0)),
      0
    );
    return (Number(settings.openingBalance) || 0) + net;
  }, [transactions, settings.openingBalance]);

  const currentMonthDues = useMemo(() => {
    const ym = getKSTYearMonth();
    const paidIds = new Set(
      duesPayments.filter((d) => d.month === ym).map((d) => d.memberId)
    );
    const targetList = members.filter(
      (m) => isMemberDuesTarget(m, ym) || paidIds.has(m.id)
    );
    const total = targetList.length;
    const paid = targetList.filter((m) => paidIds.has(m.id)).length;
    const rate = total > 0 ? Math.round((paid / total) * 100) : 0;
    return { ym, paid, total, rate };
  }, [duesPayments, members]);

  const openAddTx = (type: TransactionType) => {
    onRequireAuth(() => {
      setEditingTx(null);
      setTxModalType(type);
      setShowTxModal(true);
    });
  };

  const openEditTx = (tx: AccountingTransaction) => {
    onRequireAuth(() => {
      setEditingTx(tx);
      setTxModalType(tx.type);
      setShowTxModal(true);
    });
  };

  const handleDeleteTx = (tx: AccountingTransaction) => {
    onRequireAuth(() => onDeleteTransaction(tx));
  };

  const handleToggleApprove = (tx: AccountingTransaction) => {
    onRequireAuth(() => onToggleApproveTransaction(tx));
  };

  const handleViewVoucher = (tx: AccountingTransaction) => {
    setFocusedVoucherId(tx.id);
    setSubTab('voucher');
  };

  const openSettings = (initialTab: 'general' | 'access' = 'general') => {
    onRequireAdminAuth(() => {
      setDraftSettings({
        ...settings,
        authorizedUsers: settings.authorizedUsers || [],
      });
      setSettingsTab(initialTab);
      setAccessFormError(null);
      setNewAuthPin('');
      setNewAuthLabel('');
      setEditingPinId(null);
      const firstUnassigned = members.find(
        (m) => !(settings.authorizedUsers || []).some((au) => au.memberId === m.id)
      );
      setNewAuthMemberId(firstUnassigned?.id || '');
      setShowSettingsModal(true);
    });
  };

  const handleAddAuthorizedUser = () => {
    setAccessFormError(null);
    if (!newAuthMemberId) {
      setAccessFormError('허용할 회원을 선택해주세요.');
      return;
    }
    const cleanPin = newAuthPin.trim();
    if (!/^\d{4,8}$/.test(cleanPin)) {
      setAccessFormError('PIN 번호는 숫자 4~8자리로 입력해주세요.');
      return;
    }
    const current = draftSettings.authorizedUsers || [];
    if (current.some((au) => au.memberId === newAuthMemberId)) {
      setAccessFormError('이미 지정된 회원입니다.');
      return;
    }
    const entry: AuthorizedAccountingUser = {
      memberId: newAuthMemberId,
      pin: cleanPin,
      label: newAuthLabel.trim(),
      addedAt: new Date().toISOString(),
    };
    const nextList = [...current, entry];
    const nextSettings: AccountingSettings = {
      ...draftSettings,
      authorizedUsers: nextList,
      updatedAt: new Date().toISOString(),
    };
    setDraftSettings(nextSettings);
    onSaveSettings(nextSettings);
    setNewAuthPin('');
    setNewAuthLabel('');
    const nextCandidate = members.find(
      (m) => !nextList.some((au) => au.memberId === m.id)
    );
    setNewAuthMemberId(nextCandidate?.id || '');
  };

  const handleRemoveAuthorizedUser = (memberId: string) => {
    const nextList = (draftSettings.authorizedUsers || []).filter(
      (au) => au.memberId !== memberId
    );
    const nextSettings: AccountingSettings = {
      ...draftSettings,
      authorizedUsers: nextList,
      updatedAt: new Date().toISOString(),
    };
    setDraftSettings(nextSettings);
    onSaveSettings(nextSettings);
  };

  const handleUpdatePin = (memberId: string) => {
    const cleanPin = editingPinValue.trim();
    if (!/^\d{4,8}$/.test(cleanPin)) {
      setAccessFormError('PIN 번호는 숫자 4~8자리로 입력해주세요.');
      return;
    }
    setAccessFormError(null);
    const nextList = (draftSettings.authorizedUsers || []).map((au) =>
      au.memberId === memberId ? { ...au, pin: cleanPin } : au
    );
    const nextSettings: AccountingSettings = {
      ...draftSettings,
      authorizedUsers: nextList,
      updatedAt: new Date().toISOString(),
    };
    setDraftSettings(nextSettings);
    onSaveSettings(nextSettings);
    setEditingPinId(null);
    setEditingPinValue('');
  };

  const subTabs: { id: AccountingSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dues', label: '회비 납부', icon: Coins },
    { id: 'ledger', label: '금전출납부', icon: BookOpen },
    { id: 'voucher', label: '수입·지출결의서', icon: FileText },
    { id: 'report', label: '결산보고서', icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-5">
      {/* 상단 회계 헤더 + 총 잔액 + 당월 수납률 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/crest.png"
              alt="봉학축구회 엠블럼"
              className="w-10 h-10 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#073763] tracking-tight truncate">
                {settings.clubName} 회계시스템
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                현재 총 잔액 <strong className="text-[#073763] font-black">{formatKRW(currentBalance)}</strong>
                {settings.bankInfo ? ` · ${settings.bankInfo}` : ''}
              </p>
            </div>
          </div>

          <div className="hidden sm:block w-px h-9 bg-slate-200 shrink-0" />

          <div className="min-w-[160px] max-w-[220px] tabular-nums">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1">
              <span>{Number(currentMonthDues.ym.slice(5))}월 회비 수납률</span>
              <span className="text-[#059669]">{currentMonthDues.paid}/{currentMonthDues.total}명 ({currentMonthDues.rate}%)</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#059669] transition-all duration-500"
                style={{ width: `${Math.min(100, currentMonthDues.rate)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currentUser && (
            <div className="min-h-[38px] px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap">
              <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                {currentUser.name}
                {currentUser.label && !currentUser.isAdmin ? ` · ${currentUser.label}` : ''}
              </span>
            </div>
          )}
          <button
            onClick={() => openSettings('access')}
            className="min-h-[38px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span>권한·설정</span>
          </button>
          <button
            onClick={onLockAccounting}
            className="min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>잠금</span>
          </button>
        </div>
      </div>

      {/* 하위 탭 네비게이션 */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 border-b border-slate-200 no-print">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] px-4 py-2 text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'border-[#073763] text-[#073763]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 선택된 서브 뷰 */}
      {subTab === 'dues' && (
        <DuesView
          members={members}
          duesPayments={duesPayments}
          settings={settings}
          isAuthorized={isAuthorized}
          onRequireAuth={onRequireAuth}
          onRecordDues={onRecordDues}
          onCancelDues={onCancelDues}
        />
      )}

      {subTab === 'ledger' && (
        <LedgerView
          transactions={transactions}
          settings={settings}
          onAddNew={openAddTx}
          onEdit={openEditTx}
          onDelete={handleDeleteTx}
          onViewVoucher={handleViewVoucher}
        />
      )}

      {subTab === 'voucher' && (
        <VoucherView
          transactions={transactions}
          settings={settings}
          focusedVoucherId={focusedVoucherId}
          onClearFocusedVoucher={() => setFocusedVoucherId(null)}
          onAddNew={openAddTx}
          onEdit={openEditTx}
          onDelete={handleDeleteTx}
          onToggleApprove={handleToggleApprove}
        />
      )}

      {subTab === 'report' && (
        <ReportView
          transactions={transactions}
          duesPayments={duesPayments}
          members={members}
          settings={settings}
        />
      )}

      {/* 수입/지출 결의서 등록/수정 모달 */}
      <TransactionFormModal
        isOpen={showTxModal}
        initialType={txModalType}
        editingTransaction={editingTx}
        existingTransactions={transactions}
        settings={
          currentUser && !currentUser.isAdmin
            ? { ...settings, defaultDrafter: currentUser.name }
            : settings
        }
        onClose={() => {
          setShowTxModal(false);
          setEditingTx(null);
        }}
        onSave={(tx, isEdit) => {
          onSaveTransaction(tx, isEdit);
          setShowTxModal(false);
          setEditingTx(null);
        }}
      />

      {/* 회계 기본 설정 & 접근 허용 회원 관리 모달 */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 bg-black/60 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 flex items-center justify-between border-b border-slate-100">
              <h3 className="text-lg font-bold text-[#073763]">회계 설정 및 접근 권한</h3>
              <button
                onClick={() => setShowSettingsModal(false)}
                aria-label="닫기"
                className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 pt-3">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSettingsTab('access')}
                  className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                    settingsTab === 'access'
                      ? 'bg-white text-[#073763] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  접근 허용 회원 ({(draftSettings.authorizedUsers || []).length})
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab('general')}
                  className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                    settingsTab === 'general'
                      ? 'bg-white text-[#073763] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  기본 회계 설정
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {settingsTab === 'access' ? (
                <>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    아래에서 지정한 회원만 개인 PIN 번호로 <strong>회계</strong> 메뉴에 입장할 수 있습니다.
                    임원이 교체되면 기존 회원을 해제하고 새 회원을 추가하세요.
                  </p>

                  {/* 허용 회원 추가 폼 */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-bold text-[#073763]">새 담당 회원 지정</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={newAuthMemberId}
                        onChange={(e) => {
                          setNewAuthMemberId(e.target.value);
                          setAccessFormError(null);
                        }}
                        aria-label="지정할 회원 선택"
                        className="min-h-[42px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none"
                      >
                        <option value="">회원 선택...</option>
                        {members
                          .filter(
                            (m) =>
                              !(draftSettings.authorizedUsers || []).some(
                                (au) => au.memberId === m.id
                              )
                          )
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.clubRole || m.position})
                            </option>
                          ))}
                      </select>
                      <input
                        type="text"
                        placeholder="역할 메모 (예: 총무, 감사)"
                        value={newAuthLabel}
                        onChange={(e) => setNewAuthLabel(e.target.value)}
                        className="min-h-[42px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium outline-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        placeholder="개인 PIN (숫자 4~8자리)"
                        value={newAuthPin}
                        onChange={(e) => {
                          setNewAuthPin(e.target.value.replace(/\D/g, ''));
                          setAccessFormError(null);
                        }}
                        className="flex-1 min-h-[42px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleAddAuthorizedUser}
                        className="min-h-[42px] px-4 rounded-xl bg-[#073763] hover:bg-[#0a4a84] text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>추가</span>
                      </button>
                    </div>
                    {accessFormError && (
                      <div className="text-xs font-bold text-red-600">{accessFormError}</div>
                    )}
                  </div>

                  {/* 지정된 회원 목록 */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-600">
                      현재 허용된 회원 목록
                    </div>
                    {(draftSettings.authorizedUsers || []).length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                        아직 지정된 회원이 없습니다. 위에서 담당 회원을 추가해 주세요.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                        {(draftSettings.authorizedUsers || []).map((au) => {
                          const member = members.find((m) => m.id === au.memberId);
                          const isVisible = Boolean(visiblePins[au.memberId]);
                          const isEditingPin = editingPinId === au.memberId;
                          return (
                            <div
                              key={au.memberId}
                              className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <MemberAvatar
                                  src={member?.photo}
                                  name={member?.name || '?'}
                                  className="w-9 h-9 rounded-full shrink-0"
                                  iconClassName="w-4 h-4"
                                />
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-slate-900 truncate">
                                    {member?.name || '삭제된 회원'}
                                    {au.label ? (
                                      <span className="text-xs font-normal text-slate-500 ml-1.5">
                                        {au.label}
                                      </span>
                                    ) : null}
                                  </div>
                                  {isEditingPin ? (
                                    <div className="flex items-center gap-1.5 mt-1">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={8}
                                        value={editingPinValue}
                                        onChange={(e) =>
                                          setEditingPinValue(
                                            e.target.value.replace(/\D/g, '')
                                          )
                                        }
                                        placeholder="새 PIN"
                                        className="w-24 min-h-[32px] px-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold tabular-nums outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleUpdatePin(au.memberId)}
                                        className="min-h-[32px] px-2.5 rounded-lg bg-[#073763] text-white text-[11px] font-bold"
                                      >
                                        저장
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingPinId(null)}
                                        className="min-h-[32px] px-2 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold"
                                      >
                                        취소
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums mt-0.5">
                                      <span>PIN: {isVisible ? au.pin : '••••'}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setVisiblePins((prev) => ({
                                            ...prev,
                                            [au.memberId]: !prev[au.memberId],
                                          }))
                                        }
                                        aria-label={isVisible ? 'PIN 숨기기' : 'PIN 보기'}
                                        className="text-slate-400 hover:text-slate-700 p-0.5"
                                      >
                                        {isVisible ? (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 pl-11 sm:pl-0 shrink-0">
                                {!isEditingPin && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPinId(au.memberId);
                                      setEditingPinValue(au.pin);
                                      setAccessFormError(null);
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold whitespace-nowrap"
                                  >
                                    PIN 변경
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAuthorizedUser(au.memberId)}
                                  aria-label={`${member?.name || '회원'} 권한 해제`}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>해제</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      단체명 (보고서·결의서 표기)
                    </label>
                    <input
                      type="text"
                      value={draftSettings.clubName}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, clubName: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        기초 이월금 (원)
                      </label>
                      <input
                        type="number"
                        step={1000}
                        value={draftSettings.openingBalance}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            openingBalance: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        기본 월 회비 (원)
                      </label>
                      <input
                        type="number"
                        step={1000}
                        value={draftSettings.defaultDuesAmount}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            defaultDuesAmount: Number(e.target.value) || 10000,
                          })
                        }
                        className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        기본 기안자 직책
                      </label>
                      <input
                        type="text"
                        value={draftSettings.defaultDrafter}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            defaultDrafter: e.target.value,
                          })
                        }
                        className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        기본 결재자 직책
                      </label>
                      <input
                        type="text"
                        value={draftSettings.defaultApprover}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            defaultApprover: e.target.value,
                          })
                        }
                        className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      회비 입금 계좌 안내 (선택)
                    </label>
                    <input
                      type="text"
                      placeholder="예: 농협 302-0000-0000-00 (봉학축구회)"
                      value={draftSettings.bankInfo}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, bankInfo: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="p-5 border-t border-slate-100 flex gap-2">
              {settingsTab === 'general' ? (
                <>
                  <button
                    onClick={() => setShowSettingsModal(false)}
                    className="flex-1 min-h-[46px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
                  >
                    취소
                  </button>
                  <button
                    onClick={() => {
                      onSaveSettings({
                        ...draftSettings,
                        updatedAt: new Date().toISOString(),
                      });
                      setShowSettingsModal(false);
                    }}
                    className="flex-[2] min-h-[46px] rounded-2xl bg-[#073763] hover:bg-[#0a4a84] text-white text-sm font-bold"
                  >
                    기본 설정 저장
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setShowSettingsModal(false)}
                  className="w-full min-h-[46px] rounded-2xl bg-[#073763] hover:bg-[#0a4a84] text-white text-sm font-bold"
                >
                  완료
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
