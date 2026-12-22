import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit2,
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AccountingSettings,
  AccountingTransaction,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TransactionType,
} from '../../types';
import {
  buildCashLedger,
  downloadCSV,
  formatKRW,
  formatNumber,
  getAccountingYears,
  getMonthDateRange,
} from '../../utils/accounting';

interface LedgerViewProps {
  transactions: AccountingTransaction[];
  settings: AccountingSettings;
  onAddNew: (type: TransactionType) => void;
  onEdit: (tx: AccountingTransaction) => void;
  onDelete: (tx: AccountingTransaction) => void;
  onViewVoucher: (tx: AccountingTransaction) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  transactions,
  settings,
  onAddNew,
  onEdit,
  onDelete,
  onViewVoucher,
}) => {
  const years = useMemo(() => getAccountingYears(transactions), [transactions]);
  const [selectedYear, setSelectedYear] = useState<string>(years[0] || String(new Date().getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<AccountingTransaction | null>(null);

  const dateRange = useMemo(
    () => getMonthDateRange(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const ledger = useMemo(
    () =>
      buildCashLedger(
        transactions,
        settings.openingBalance,
        dateRange.start,
        dateRange.end
      ),
    [transactions, settings.openingBalance, dateRange]
  );

  const availableCategories = useMemo(() => {
    if (typeFilter === 'income') return [...INCOME_CATEGORIES];
    if (typeFilter === 'expense') return [...EXPENSE_CATEGORIES];
    return Array.from(new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]));
  }, [typeFilter]);

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return ledger.entries.filter((entry) => {
      if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        entry.description.toLowerCase().includes(q) ||
        entry.counterparty.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.voucherNo.toLowerCase().includes(q)
      );
    });
  }, [ledger.entries, typeFilter, categoryFilter, searchTerm]);

  const handleExportCSV = () => {
    const headers = [
      '일자',
      '결의번호',
      '구분',
      '계정과목',
      '적요',
      '거래처/납부자',
      '결제수단',
      '수입금액',
      '지출금액',
      '잔액',
      '결재상태',
      '비고',
    ];
    const rows: (string | number)[][] = [
      [
        dateRange.start,
        '-',
        '이월',
        '전기이월',
        '전기이월금',
        '-',
        '-',
        0,
        0,
        ledger.carryOver,
        '-',
        '',
      ],
      ...ledger.entries.map((e) => [
        e.date,
        e.voucherNo,
        e.type === 'income' ? '수입' : '지출',
        e.category,
        e.description,
        e.counterparty,
        e.paymentMethod,
        e.type === 'income' ? e.amount : 0,
        e.type === 'expense' ? e.amount : 0,
        e.balanceAfter,
        e.status === 'approved' ? '결재완료' : '작성중',
        e.memo || '',
      ]),
      [
        dateRange.end,
        '-',
        '합계',
        '차기이월',
        '기간 합계 및 현재 잔액',
        '-',
        '-',
        ledger.totalIncome,
        ledger.totalExpense,
        ledger.endingBalance,
        '-',
        '',
      ],
    ];
    const label =
      selectedMonth === 'all' ? `${selectedYear}년` : `${selectedYear}-${selectedMonth}`;
    downloadCSV(`봉학축구회_금전출납부_${label}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* 상단 액션 & 기간 필터 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="조회 연도"
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-[#073763] outline-none tabular-nums"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="조회 월"
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-800 outline-none tabular-nums"
            >
              <option value="all">전체 월</option>
              {Array.from({ length: 12 }).map((_, i) => {
                const mm = String(i + 1).padStart(2, '0');
                return (
                  <option key={mm} value={mm}>
                    {i + 1}월
                  </option>
                );
              })}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'all' | TransactionType);
                setCategoryFilter('all');
              }}
              aria-label="수입 지출 필터"
              className="min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 outline-none"
            >
              <option value="all">전체 구분</option>
              <option value="income">수입만</option>
              <option value="expense">지출만</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="계정과목 필터"
              className="min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 outline-none"
            >
              <option value="all">전체 계정과목</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onAddNew('income')}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>수입 등록</span>
            </button>
            <button
              onClick={() => onAddNew('expense')}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#073763] hover:bg-[#0a4a84] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>지출 등록</span>
            </button>
            <button
              onClick={handleExportCSV}
              className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>CSV</span>
            </button>
            <button
              onClick={() => window.print()}
              className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>인쇄</span>
            </button>
          </div>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="적요, 거래처, 결의번호 검색..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full min-h-[42px] pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-[#073763]/20"
          />
        </div>
      </div>

      {/* KPI 요약 바 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">전기이월금</div>
          <div className="text-xl sm:text-2xl font-bold text-slate-800 mt-1">
            {formatKRW(ledger.carryOver)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">기간 수입 합계</div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-700 mt-1">
            +{formatKRW(ledger.totalIncome)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500">기간 지출 합계</div>
          <div className="text-xl sm:text-2xl font-bold text-red-600 mt-1">
            -{formatKRW(ledger.totalExpense)}
          </div>
        </div>
        <div className="club-hero-surface text-white rounded-2xl p-4">
          <div className="text-xs font-semibold text-white/75">현재 잔액 (차기이월)</div>
          <div className="text-xl sm:text-2xl font-bold mt-1">
            {formatKRW(ledger.endingBalance)}
          </div>
        </div>
      </div>

      {/* 인쇄용 문서 헤더 */}
      <div className="print-sheet bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="hidden print:block p-6 border-b border-slate-300 text-center">
          <h2 className="text-2xl font-black text-slate-900">
            {settings.clubName} 금전출납부
          </h2>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">
            조회기간: {dateRange.start} ~ {dateRange.end}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm min-w-[820px] tabular-nums">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">일자</th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">결의번호</th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">계정과목</th>
                <th className="py-3 px-3 text-left font-bold">적요 (내용)</th>
                <th className="py-3 px-3 text-left font-bold whitespace-nowrap">거래처/납부자</th>
                <th className="py-3 px-3 text-center font-bold whitespace-nowrap">결제수단</th>
                <th className="py-3 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">수입 (원)</th>
                <th className="py-3 px-3 text-right font-bold text-red-600 whitespace-nowrap">지출 (원)</th>
                <th className="py-3 px-3 text-right font-bold text-[#073763] whitespace-nowrap">잔액 (원)</th>
                <th className="py-3 px-3 text-center font-bold whitespace-nowrap no-print">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* 전기이월 행 */}
              <tr className="bg-slate-50/70 font-bold text-slate-700">
                <td className="py-3 px-3 whitespace-nowrap">{dateRange.start}</td>
                <td className="py-3 px-3 text-slate-400">-</td>
                <td className="py-3 px-3 whitespace-nowrap">전기이월</td>
                <td className="py-3 px-3" colSpan={3}>
                  전기이월금 (이전 기간 누적 잔액)
                </td>
                <td className="py-3 px-3 text-right text-slate-300">-</td>
                <td className="py-3 px-3 text-right text-slate-300">-</td>
                <td className="py-3 px-3 text-right text-[#073763]">
                  {formatNumber(ledger.carryOver)}
                </td>
                <td className="py-3 px-3 no-print" />
              </tr>

              {filteredEntries.map((entry) => (
                <tr
                  key={entry.id}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                    {entry.date}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-slate-500 text-xs">
                    <button
                      onClick={() => onViewVoucher(entry)}
                      className="hover:text-[#073763] hover:underline font-medium"
                    >
                      {entry.voucherNo}
                    </button>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-800">
                    {entry.category}
                  </td>
                  <td className="py-3 px-3 text-slate-800">
                    <div className="font-semibold">{entry.description}</div>
                    {entry.memo && (
                      <div className="text-[11px] text-slate-400 mt-0.5">{entry.memo}</div>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                    {entry.counterparty}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-center text-slate-500 text-xs">
                    {entry.paymentMethod}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                    {entry.type === 'income' ? formatNumber(entry.amount) : '-'}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-red-600 whitespace-nowrap">
                    {entry.type === 'expense' ? formatNumber(entry.amount) : '-'}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                    {formatNumber(entry.balanceAfter)}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap no-print">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => onViewVoucher(entry)}
                        title="결의서 보기"
                        aria-label="결의서 보기"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-slate-200/70 text-slate-600"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onEdit(entry)}
                        title="수정"
                        aria-label="내역 수정"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-slate-200/70 text-slate-600"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(entry)}
                        title="삭제"
                        aria-label="내역 삭제"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-red-100 text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400 text-sm">
                    선택한 기간에 해당하는 수입·지출 내역이 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot className="bg-slate-100/80 border-t-2 border-slate-300 font-bold text-slate-900">
              <tr>
                <td className="py-3.5 px-3" colSpan={6}>
                  기간 합계 / 차기이월 잔액 ({ledger.entries.length}건)
                </td>
                <td className="py-3.5 px-3 text-right text-emerald-700 whitespace-nowrap">
                  {formatNumber(ledger.totalIncome)}
                </td>
                <td className="py-3.5 px-3 text-right text-red-600 whitespace-nowrap">
                  {formatNumber(ledger.totalExpense)}
                </td>
                <td className="py-3.5 px-3 text-right text-[#073763] whitespace-nowrap">
                  {formatNumber(ledger.endingBalance)}
                </td>
                <td className="py-3.5 px-3 no-print" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 삭제 확인 모달 */}
      {deleteTarget && (
        <div
          className="fixed inset-0 bg-black/60 z-[75] flex items-center justify-center p-4 backdrop-blur-sm no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">거래 내역 삭제</h3>
            <p className="text-sm text-slate-600 leading-relaxed tabular-nums">
              <strong className="text-slate-900">{deleteTarget.description}</strong> ({formatKRW(deleteTarget.amount)}) 항목을 삭제합니다.
              {deleteTarget.linkedMemberId
                ? ' 회비 납부와 연동된 항목이므로 해당 월 회비 납부 상태도 미납으로 되돌려집니다.'
                : ' 삭제한 내역은 복구할 수 없습니다.'}
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-[44px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
              >
                취소
              </button>
              <button
                onClick={() => {
                  const t = deleteTarget;
                  setDeleteTarget(null);
                  onDelete(t);
                }}
                className="flex-1 min-h-[44px] rounded-2xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
