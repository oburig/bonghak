import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Check,
  Calendar,
  History,
  Undo2,
  X,
  Download,
  CheckSquare,
  Square,
} from 'lucide-react';
import {
  AccountingSettings,
  DuesPayment,
  Member,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../../types';
import { MemberAvatar } from '../MemberAvatar';
import {
  downloadCSV,
  formatKRW,
  formatKoreanYearMonth,
  getKSTDate,
  getKSTYearMonth,
  shiftYearMonth,
} from '../../utils/accounting';

interface DuesViewProps {
  members: Member[];
  duesPayments: DuesPayment[];
  settings: AccountingSettings;
  isAuthorized: boolean;
  onRequireAuth: (action: () => void) => void;
  onRecordDues: (payload: {
    member: Member;
    months: string[];
    date: string;
    amountPerMonth: number;
    paymentMethod: PaymentMethod;
    memo?: string;
  }) => void;
  onBatchRecordDues: (payload: {
    members: Member[];
    month: string;
    date: string;
    amount: number;
    paymentMethod: PaymentMethod;
  }) => void;
  onCancelDues: (payment: DuesPayment) => void;
}

type DuesFilter = 'all' | 'paid' | 'unpaid';

export const DuesView: React.FC<DuesViewProps> = ({
  members,
  duesPayments,
  settings,
  onRequireAuth,
  onRecordDues,
  onBatchRecordDues,
  onCancelDues,
}) => {
  const [targetMonth, setTargetMonth] = useState<string>(getKSTYearMonth());
  const [defaultDate, setDefaultDate] = useState<string>(getKSTDate());
  const [defaultAmount, setDefaultAmount] = useState<number>(
    settings.defaultDuesAmount || 10000
  );
  useEffect(() => {
    setDefaultAmount(settings.defaultDuesAmount || 10000);
  }, [settings.defaultDuesAmount]);
  const [defaultMethod, setDefaultMethod] = useState<PaymentMethod>('계좌이체');
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<DuesFilter>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // 상세 납부 모달 상태
  const [detailTargetMember, setDetailTargetMember] = useState<Member | null>(null);
  const [detailDate, setDetailDate] = useState<string>(getKSTDate());
  const [detailAmount, setDetailAmount] = useState<number>(
    settings.defaultDuesAmount || 10000
  );
  const [detailMethod, setDetailMethod] = useState<PaymentMethod>('계좌이체');
  const [detailMonthsCount, setDetailMonthsCount] = useState<number>(1);
  const [detailMemo, setDetailMemo] = useState<string>('');
  const [detailError, setDetailError] = useState<string | null>(null);

  // 회원별 12개월 납부이력 모달 상태
  const [historyMember, setHistoryMember] = useState<Member | null>(null);
  const [historyYear, setHistoryYear] = useState<string>(targetMonth.slice(0, 4));

  // 납부 취소 확인 모달 상태
  const [cancelTarget, setCancelTarget] = useState<DuesPayment | null>(null);

  // 해당 월의 회원별 납부 맵
  const paymentByMember = useMemo(() => {
    const map: Record<string, DuesPayment[]> = {};
    duesPayments.forEach((p) => {
      if (p.month === targetMonth) {
        if (!map[p.memberId]) map[p.memberId] = [];
        map[p.memberId].push(p);
      }
    });
    return map;
  }, [duesPayments, targetMonth]);

  const summary = useMemo(() => {
    const totalMembers = members.length;
    let paidCount = 0;
    let totalCollected = 0;

    members.forEach((m) => {
      const list = paymentByMember[m.id] || [];
      if (list.length > 0) {
        paidCount += 1;
        totalCollected += list.reduce((s, p) => s + (Number(p.amount) || 0), 0);
      }
    });

    const unpaidCount = Math.max(0, totalMembers - paidCount);
    const rate = totalMembers > 0 ? (paidCount / totalMembers) * 100 : 0;
    return { totalMembers, paidCount, unpaidCount, totalCollected, rate };
  }, [members, paymentByMember]);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return members.filter((m) => {
      const isPaid = (paymentByMember[m.id] || []).length > 0;
      if (filter === 'paid' && !isPaid) return false;
      if (filter === 'unpaid' && isPaid) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.phone || '').includes(q) ||
        (m.clubRole || '').toLowerCase().includes(q)
      );
    });
  }, [members, paymentByMember, filter, searchTerm]);

  const unpaidVisibleIds = useMemo(
    () =>
      filteredMembers
        .filter((m) => (paymentByMember[m.id] || []).length === 0)
        .map((m) => m.id),
    [filteredMembers, paymentByMember]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllUnpaid = () => {
    const allSelected =
      unpaidVisibleIds.length > 0 &&
      unpaidVisibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !unpaidVisibleIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...unpaidVisibleIds])));
    }
  };

  const handleOpenDetailPay = (member: Member) => {
    setDetailTargetMember(member);
    setDetailDate(defaultDate || getKSTDate());
    setDetailAmount(Number(defaultAmount) || 10000);
    setDetailMethod(defaultMethod);
    setDetailMonthsCount(1);
    setDetailMemo('');
    setDetailError(null);
  };

  const handleConfirmDetailPay = () => {
    if (!detailTargetMember) return;
    if (!detailDate) {
      setDetailError('납부일자를 선택해주세요.');
      return;
    }
    const amt = Number(detailAmount);
    if (!amt || amt <= 0) {
      setDetailError('납부금액은 0원보다 커야 합니다.');
      return;
    }
    const months: string[] = [];
    for (let i = 0; i < detailMonthsCount; i++) {
      months.push(shiftYearMonth(targetMonth, i));
    }

    onRequireAuth(() => {
      onRecordDues({
        member: detailTargetMember,
        months,
        date: detailDate,
        amountPerMonth: amt,
        paymentMethod: detailMethod,
        memo: detailMemo.trim(),
      });
      setDetailTargetMember(null);
    });
  };

  const handleBatchPay = () => {
    const targets = members.filter(
      (m) =>
        selectedIds.includes(m.id) && (paymentByMember[m.id] || []).length === 0
    );
    if (targets.length === 0) return;
    onRequireAuth(() => {
      onBatchRecordDues({
        members: targets,
        month: targetMonth,
        date: defaultDate || getKSTDate(),
        amount: Number(defaultAmount) || 10000,
        paymentMethod: defaultMethod,
      });
      setSelectedIds([]);
    });
  };

  const handleExportCSV = () => {
    const headers = ['대상월', '이름', '직책', '연락처', '납부상태', '납부일자', '납부금액', '결제수단', '비고'];
    const rows = members.map((m) => {
      const list = paymentByMember[m.id] || [];
      if (list.length === 0) {
        return [targetMonth, m.name, m.clubRole || '회원', m.phone, '미납', '', 0, '', ''];
      }
      const total = list.reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const latest = list[list.length - 1];
      return [
        targetMonth,
        m.name,
        m.clubRole || '회원',
        m.phone,
        '납부완료',
        latest.date,
        total,
        latest.paymentMethod,
        latest.memo || '',
      ];
    });
    downloadCSV(`봉학축구회_회비납부_${targetMonth}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* 상단: 대상월 선택 + 기본 납부일/금액(10,000원) 빠른 설정 바 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setTargetMonth(shiftYearMonth(targetMonth, -1));
                setSelectedIds([]);
              }}
              aria-label="이전 달"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 px-3 min-h-[40px] rounded-xl bg-[#073763]/5 border border-[#073763]/10">
              <Calendar className="w-4 h-4 text-[#073763]" />
              <input
                type="month"
                value={targetMonth}
                onChange={(e) => {
                  if (e.target.value) {
                    setTargetMonth(e.target.value);
                    setSelectedIds([]);
                  }
                }}
                aria-label="납부 대상 월 선택"
                className="bg-transparent text-sm sm:text-base font-bold text-[#073763] outline-none tabular-nums"
              />
            </div>
            <button
              onClick={() => {
                setTargetMonth(shiftYearMonth(targetMonth, 1));
                setSelectedIds([]);
              }}
              aria-label="다음 달"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                setTargetMonth(getKSTYearMonth());
                setSelectedIds([]);
              }}
              className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              이번달
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 min-h-[42px]">
              <span className="font-bold text-slate-500 whitespace-nowrap">납부일자</span>
              <input
                type="date"
                value={defaultDate}
                onChange={(e) => setDefaultDate(e.target.value)}
                className="bg-transparent font-bold text-slate-800 outline-none tabular-nums"
              />
            </label>
            <label className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 min-h-[42px]">
              <span className="font-bold text-slate-500 whitespace-nowrap">기본금액</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={defaultAmount}
                onChange={(e) => setDefaultAmount(Number(e.target.value) || 0)}
                className="w-24 bg-transparent font-bold text-[#073763] text-right outline-none tabular-nums"
              />
              <span className="font-bold text-slate-500">원</span>
            </label>
            <select
              value={defaultMethod}
              onChange={(e) => setDefaultMethod(e.target.value as PaymentMethod)}
              aria-label="기본 결제수단"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 min-h-[42px] font-bold text-slate-700 outline-none"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          회원별 <span className="font-bold text-slate-700">납부</span> 버튼을 누르면 납부일자와 금액(기본 {formatKRW(defaultAmount)})을 확인·수정한 뒤 저장할 수 있으며, 저장 시 <span className="font-bold text-[#073763]">수입결의서 · 금전출납부 · 결산보고서</span>에 수입(월회비)으로 자동 연동됩니다.
        </p>
      </div>

      {/* KPI 요약 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">대상 회원</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{summary.totalMembers}명</div>
          <div className="text-xs text-slate-400 mt-1">{formatKoreanYearMonth(targetMonth)}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">납부 완료</span>
            <span className="text-xs font-bold text-[#059669]">{summary.rate.toFixed(1)}%</span>
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{summary.paidCount}명</div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 mt-2 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#059669] transition-all duration-500"
              style={{ width: `${Math.min(100, summary.rate)}%` }}
            />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">미납 인원</div>
          <div className="text-2xl font-bold text-red-600 mt-1">{summary.unpaidCount}명</div>
          <div className="text-xs text-slate-400 mt-1">
            예상 미수금 {formatKRW(summary.unpaidCount * (Number(defaultAmount) || 10000))}
          </div>
        </div>
        <div className="club-hero-surface text-white rounded-2xl p-4">
          <div className="text-xs font-semibold text-white/75">당월 수납 총액</div>
          <div className="text-2xl font-bold mt-1">{formatKRW(summary.totalCollected)}</div>
          <div className="text-xs text-white/70 mt-1">회계장부 자동 반영</div>
        </div>
      </div>

      {/* 검색 + 필터 + 일괄 납부 바 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          {[
            { id: 'all', label: `전체 ${summary.totalMembers}` },
            { id: 'paid', label: `납부완료 ${summary.paidCount}` },
            { id: 'unpaid', label: `미납 ${summary.unpaidCount}` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as DuesFilter)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                filter === tab.id
                  ? 'bg-white text-[#073763] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] sm:flex-none sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="이름·연락처 검색..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[42px] pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-[#073763]/20"
            />
          </div>
          {unpaidVisibleIds.length > 0 && (
            <button
              onClick={toggleSelectAllUnpaid}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {unpaidVisibleIds.every((id) => selectedIds.includes(id)) ? (
                <CheckSquare className="w-4 h-4 text-[#073763]" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              <span>미납 전체선택</span>
            </button>
          )}
          <button
            onClick={handleExportCSV}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* 일괄 납부 실행 바 */}
      {selectedIds.length > 0 && (
        <div className="bg-[#073763] text-white rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold tabular-nums">
            선택된 미납 회원 {selectedIds.length}명 · 총 {formatKRW(selectedIds.length * (Number(defaultAmount) || 10000))} ({defaultDate})
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedIds([])}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              선택 해제
            </button>
            <button
              onClick={handleBatchPay}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>선택 회원 일괄 납부</span>
            </button>
          </div>
        </div>
      )}

      {/* 회원별 회비 납부 리스트 */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        {filteredMembers.map((member) => {
          const memberPayments = paymentByMember[member.id] || [];
          const isPaid = memberPayments.length > 0;
          const totalPaid = memberPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
          const latestPayment = memberPayments[memberPayments.length - 1];
          const isSelected = selectedIds.includes(member.id);

          return (
            <div
              key={member.id}
              className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                isPaid ? 'bg-emerald-50/25' : 'hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {!isPaid ? (
                  <button
                    onClick={() => toggleSelect(member.id)}
                    aria-label={`${member.name} 선택`}
                    className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#073763] shrink-0"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-5 h-5 text-[#073763]" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>
                ) : (
                  <div className="w-8 h-8 flex items-center justify-center shrink-0 text-emerald-600">
                    <Check className="w-5 h-5 stroke-[2.5px]" />
                  </div>
                )}

                <MemberAvatar
                  src={member.photo}
                  name={member.name}
                  className="w-10 h-10 rounded-full shrink-0"
                  iconClassName="w-5 h-5"
                />

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 truncate">{member.name}</span>
                    <span className="text-xs text-slate-400 whitespace-nowrap">
                      {member.clubRole || '회원'} · {member.position}
                    </span>
                  </div>
                  <div className="text-xs mt-0.5 tabular-nums">
                    {isPaid ? (
                      <span className="text-emerald-700 font-semibold">
                        납부완료 · {latestPayment.date} · {formatKRW(totalPaid)} · {latestPayment.paymentMethod}
                        {latestPayment.memo ? ` · ${latestPayment.memo}` : ''}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        미납 · {member.phone}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 pl-11 sm:pl-0 shrink-0">
                <button
                  onClick={() => {
                    setHistoryMember(member);
                    setHistoryYear(targetMonth.slice(0, 4));
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>이력</span>
                </button>

                {isPaid ? (
                  <>
                    <button
                      onClick={() => handleOpenDetailPay(member)}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold whitespace-nowrap"
                    >
                      추가납부
                    </button>
                    <button
                      onClick={() => setCancelTarget(latestPayment)}
                      className="min-h-[40px] px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>취소</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => handleOpenDetailPay(member)}
                    aria-label={`${member.name} 회비 납부`}
                    className="min-h-[40px] px-4 rounded-xl bg-[#073763] hover:bg-[#0a4a84] active:scale-[0.98] text-white text-xs font-bold whitespace-nowrap transition-all"
                  >
                    납부
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {filteredMembers.length === 0 && (
          <div className="py-16 text-center text-sm text-slate-400">
            해당 조건에 맞는 회원이 없습니다.
          </div>
        )}
      </div>

      {/* 상세 / 다개월 납부 모달 */}
      {detailTargetMember && (
        <div
          className="fixed inset-0 bg-black/60 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 sm:hidden" />
            <div className="p-5 flex items-center justify-between border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-[#073763]">회비 납부 등록</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {detailTargetMember.name} · 기준월 {formatKoreanYearMonth(targetMonth)}
                </p>
              </div>
              <button
                onClick={() => setDetailTargetMember(null)}
                aria-label="닫기"
                className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-[#073763] leading-relaxed">
                저장하면 <strong>수입결의서</strong>와 <strong>금전출납부</strong>(월회비 수입) 및 <strong>결산보고서</strong>에 자동 연동됩니다.
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">납부일자</label>
                <input
                  type="date"
                  value={detailDate}
                  onChange={(e) => setDetailDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20 tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">월 납부금액 (원)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={detailAmount}
                    onChange={(e) => setDetailAmount(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">결제수단</label>
                  <select
                    value={detailMethod}
                    onChange={(e) => setDetailMethod(e.target.value as PaymentMethod)}
                    className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  납부 개월 수 (선납 지원)
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 6, 12].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setDetailMonthsCount(cnt)}
                      className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
                        detailMonthsCount === cnt
                          ? 'bg-[#073763] text-white border-[#073763]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cnt}개월
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                  {detailMonthsCount > 1
                    ? `${formatKoreanYearMonth(targetMonth)} ~ ${formatKoreanYearMonth(shiftYearMonth(targetMonth, detailMonthsCount - 1))} · 총 ${formatKRW(detailAmount * detailMonthsCount)}`
                    : `총 수납액: ${formatKRW(detailAmount)}`}
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">메모 (선택)</label>
                <input
                  type="text"
                  placeholder="예: 카카오뱅크 입금, 선납분 등"
                  value={detailMemo}
                  onChange={(e) => setDetailMemo(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#073763]/20"
                />
              </div>
              {detailError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                  {detailError}
                </div>
              )}
            </div>
            <div className="p-5 border-t border-slate-100 flex gap-2">
              <button
                onClick={() => setDetailTargetMember(null)}
                className="flex-1 min-h-[46px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
              >
                취소
              </button>
              <button
                onClick={handleConfirmDetailPay}
                className="flex-[2] min-h-[46px] rounded-2xl bg-[#073763] hover:bg-[#0a4a84] text-white text-sm font-bold"
              >
                {formatKRW(detailAmount * detailMonthsCount)} 저장 및 연동
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 회원별 연간 납부 이력 모달 */}
      {historyMember && (
        <div
          className="fixed inset-0 bg-black/60 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 sm:hidden" />
            <div className="p-5 flex items-center justify-between border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-[#073763]">
                  {historyMember.name} 회비 납부 이력
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {historyYear}년 월별 수납 현황
                </p>
              </div>
              <button
                onClick={() => setHistoryMember(null)}
                aria-label="닫기"
                className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={() => setHistoryYear(String(Number(historyYear) - 1))}
                  className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {historyYear}년
                </span>
                <button
                  onClick={() => setHistoryYear(String(Number(historyYear) + 1))}
                  className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 tabular-nums">
                {Array.from({ length: 12 }).map((_, idx) => {
                  const mm = String(idx + 1).padStart(2, '0');
                  const ym = `${historyYear}-${mm}`;
                  const list = duesPayments.filter(
                    (p) => p.memberId === historyMember.id && p.month === ym
                  );
                  const sum = list.reduce((s, p) => s + (Number(p.amount) || 0), 0);
                  const paid = list.length > 0;
                  return (
                    <div
                      key={ym}
                      className={`p-3 rounded-xl border text-center ${
                        paid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <div className="text-xs font-bold">{idx + 1}월</div>
                      <div className="text-xs font-bold mt-1">
                        {paid ? formatKRW(sum) : '미납'}
                      </div>
                      {paid && (
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          {list[list.length - 1].date.slice(5)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-between items-center text-sm tabular-nums">
                <span className="font-semibold text-slate-600">{historyYear}년 총 납부액</span>
                <span className="font-bold text-[#073763]">
                  {formatKRW(
                    duesPayments
                      .filter(
                        (p) =>
                          p.memberId === historyMember.id &&
                          p.month.startsWith(historyYear)
                      )
                      .reduce((s, p) => s + (Number(p.amount) || 0), 0)
                  )}
                </span>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100">
              <button
                onClick={() => setHistoryMember(null)}
                className="w-full min-h-[44px] rounded-2xl bg-[#073763] text-white text-sm font-bold"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 납부 취소 확인 모달 */}
      {cancelTarget && (
        <div
          className="fixed inset-0 bg-black/60 z-[75] flex items-center justify-center p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">회비 납부 취소</h3>
            <p className="text-sm text-slate-600 leading-relaxed tabular-nums">
              <strong className="text-slate-900">{cancelTarget.memberName}</strong>님의{' '}
              {formatKoreanYearMonth(cancelTarget.month)} 회비 납부 내역({formatKRW(cancelTarget.amount)})을 취소합니다.
              연동된 회계장부의 수입 전표도 함께 삭제됩니다.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setCancelTarget(null)}
                className="flex-1 min-h-[44px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
              >
                유지
              </button>
              <button
                onClick={() => {
                  const target = cancelTarget;
                  setCancelTarget(null);
                  onRequireAuth(() => onCancelDues(target));
                }}
                className="flex-1 min-h-[44px] rounded-2xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
              >
                납부 취소
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
