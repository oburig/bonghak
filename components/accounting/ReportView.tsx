import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  AccountingSettings,
  AccountingTransaction,
  DuesPayment,
  Member,
} from '../../types';
import {
  aggregateByCategory,
  buildCashLedger,
  downloadCSV,
  formatKRW,
  formatNumber,
  getAccountingYears,
  getMonthDateRange,
  getQuarterDateRange,
  isMemberDuesTarget,
} from '../../utils/accounting';

interface ReportViewProps {
  transactions: AccountingTransaction[];
  duesPayments: DuesPayment[];
  members: Member[];
  settings: AccountingSettings;
}

type ReportPeriodType = 'year' | 'quarter' | 'month';

export const ReportView: React.FC<ReportViewProps> = ({
  transactions,
  duesPayments,
  members,
  settings,
}) => {
  const years = useMemo(() => getAccountingYears(transactions), [transactions]);
  const [periodType, setPeriodType] = useState<ReportPeriodType>('year');
  const [selectedYear, setSelectedYear] = useState<string>(
    years[0] || String(new Date().getFullYear())
  );
  const [selectedQuarter, setSelectedQuarter] = useState<'1' | '2' | '3' | '4'>('1');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    String(new Date().getMonth() + 1).padStart(2, '0')
  );

  const period = useMemo(() => {
    if (periodType === 'year') {
      const range = getMonthDateRange(selectedYear, 'all');
      return { ...range, label: `${selectedYear}년 연간 결산보고서` };
    }
    if (periodType === 'quarter') {
      return {
        ...getQuarterDateRange(selectedYear, selectedQuarter),
        label: `${selectedYear}년 ${selectedQuarter}분기 결산보고서`,
      };
    }
    const range = getMonthDateRange(selectedYear, selectedMonth);
    return {
      ...range,
      label: `${selectedYear}년 ${Number(selectedMonth)}월 월간 결산보고서`,
    };
  }, [periodType, selectedYear, selectedQuarter, selectedMonth]);

  const ledger = useMemo(
    () =>
      buildCashLedger(
        transactions,
        settings.openingBalance,
        period.start,
        period.end
      ),
    [transactions, settings.openingBalance, period]
  );

  const incomeCategories = useMemo(
    () => aggregateByCategory(ledger.entries, 'income'),
    [ledger.entries]
  );
  const expenseCategories = useMemo(
    () => aggregateByCategory(ledger.entries, 'expense'),
    [ledger.entries]
  );

  const netChange = ledger.totalIncome - ledger.totalExpense;

  // 연간 월별 추이 데이터
  const monthlyBreakdown = useMemo(() => {
    const startLedger = buildCashLedger(
      transactions,
      settings.openingBalance,
      `${selectedYear}-01-01`,
      `${selectedYear}-12-31`
    );
    let running = startLedger.carryOver;
    return Array.from({ length: 12 }).map((_, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      const ym = `${selectedYear}-${mm}`;
      const monthTx = startLedger.entries.filter((e) => e.date.startsWith(ym));
      const income = monthTx
        .filter((e) => e.type === 'income')
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const expense = monthTx
        .filter((e) => e.type === 'expense')
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      running += income - expense;
      return { month: idx + 1, ym, income, expense, net: income - expense, ending: running };
    });
  }, [transactions, settings.openingBalance, selectedYear]);

  const maxMonthlyValue = useMemo(() => {
    let max = 0;
    monthlyBreakdown.forEach((m) => {
      if (m.income > max) max = m.income;
      if (m.expense > max) max = m.expense;
    });
    return max > 0 ? max : 100000;
  }, [monthlyBreakdown]);

  // 해당 기간 회비 수납 현황
  const duesSummary = useMemo(() => {
    const startYM = period.start.slice(0, 7);
    const endYM = period.end.slice(0, 7);
    const inPeriod = duesPayments.filter(
      (d) => d.month >= startYM && d.month <= endYM
    );
    const totalAmount = inPeriod.reduce((s, d) => s + (Number(d.amount) || 0), 0);
    const paidMemberIds = new Set(inPeriod.map((d) => d.memberId));
    const uniqueMembers = paidMemberIds.size;
    const targetMemberCount = members.filter(
      (m) => isMemberDuesTarget(m, endYM) || paidMemberIds.has(m.id)
    ).length;
    return { count: inPeriod.length, totalAmount, uniqueMembers, targetMemberCount };
  }, [duesPayments, members, period]);

  const handleExportCSV = () => {
    const headers = ['구분', '계정과목', '건수', '금액(원)', '구성비(%)'];
    const rows: (string | number)[][] = [
      ['총괄', '전기이월금', '-', ledger.carryOver, '-'],
      ...incomeCategories.map((c) => ['수입', c.category, c.count, c.amount, c.ratio.toFixed(1)]),
      ['수입소계', '당기 총수입', ledger.entries.filter((e) => e.type === 'income').length, ledger.totalIncome, '100.0'],
      ...expenseCategories.map((c) => ['지출', c.category, c.count, c.amount, c.ratio.toFixed(1)]),
      ['지출소계', '당기 총지출', ledger.entries.filter((e) => e.type === 'expense').length, ledger.totalExpense, '100.0'],
      ['총괄', '당기 수지차액', '-', netChange, '-'],
      ['총괄', '차기이월금(잔액)', '-', ledger.endingBalance, '-'],
    ];
    downloadCSV(`봉학축구회_${period.label.replace(/\s+/g, '_')}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* 기간 선택 & 내보내기 바 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {[
              { id: 'year', label: '연간' },
              { id: 'quarter', label: '분기' },
              { id: 'month', label: '월간' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setPeriodType(item.id as ReportPeriodType)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors ${
                  periodType === item.id
                    ? 'bg-white text-[#073763] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="결산 연도"
            className="min-h-[40px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-[#073763] outline-none tabular-nums"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </select>

          {periodType === 'quarter' && (
            <select
              value={selectedQuarter}
              onChange={(e) => setSelectedQuarter(e.target.value as '1' | '2' | '3' | '4')}
              aria-label="결산 분기"
              className="min-h-[40px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-700 outline-none"
            >
              <option value="1">1분기 (1~3월)</option>
              <option value="2">2분기 (4~6월)</option>
              <option value="3">3분기 (7~9월)</option>
              <option value="4">4분기 (10~12월)</option>
            </select>
          )}

          {periodType === 'month' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="결산 월"
              className="min-h-[40px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-700 outline-none tabular-nums"
            >
              {Array.from({ length: 12 }).map((_, i) => {
                const mm = String(i + 1).padStart(2, '0');
                return (
                  <option key={mm} value={mm}>
                    {i + 1}월
                  </option>
                );
              })}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>CSV 다운로드</span>
          </button>
          <button
            onClick={() => window.print()}
            className="min-h-[40px] px-4 rounded-xl bg-[#073763] hover:bg-[#0a4a84] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>인쇄 / PDF 저장</span>
          </button>
        </div>
      </div>

      {/* 공식 결산보고서 문서 */}
      <div className="print-sheet bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 space-y-8">
        {/* 보고서 헤더 */}
        <div className="border-b-2 border-slate-900 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex items-start gap-3">
            <img
              src="/crest.png"
              alt="봉학축구회 엠블럼"
              className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
            />
            <div>
              <div className="text-xs font-bold text-slate-500">{settings.clubName} 재정 보고</div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                {period.label}
              </h2>
              <p className="text-xs text-slate-600 mt-1.5 tabular-nums">
                보고기간: {period.start} ~ {period.end} · 회비 납부 {duesSummary.count}건 ({duesSummary.uniqueMembers}/{duesSummary.targetMemberCount}명 참여)
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-500 tabular-nums sm:text-right">
            <div>작성: {settings.defaultDrafter}</div>
            <div>승인: {settings.defaultApprover}</div>
          </div>
        </div>

        {/* 1. 총괄 결산 요약표 */}
        <section className="space-y-3">
          <h3 className="text-sm sm:text-base font-bold text-[#073763]">1. 총괄 수지 결산 요약</h3>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-semibold">전기이월금</div>
              <div className="text-lg font-bold text-slate-900 mt-1">{formatKRW(ledger.carryOver)}</div>
            </div>
            <div className="bg-emerald-50/60 rounded-xl border border-emerald-200/70 p-4">
              <div className="text-xs text-emerald-700 font-semibold">당기 총수입</div>
              <div className="text-lg font-bold text-emerald-800 mt-1">+{formatKRW(ledger.totalIncome)}</div>
            </div>
            <div className="bg-red-50/60 rounded-xl border border-red-200/70 p-4">
              <div className="text-xs text-red-700 font-semibold">당기 총지출</div>
              <div className="text-lg font-bold text-red-700 mt-1">-{formatKRW(ledger.totalExpense)}</div>
            </div>
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-semibold">당기 수지차액</div>
              <div
                className={`text-lg font-bold mt-1 ${
                  netChange >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {netChange >= 0 ? '+' : ''}
                {formatKRW(netChange)}
              </div>
            </div>
            <div className="col-span-2 lg:col-span-1 club-hero-surface text-white rounded-xl p-4 print:bg-[#073763]">
              <div className="text-xs text-white/75 font-semibold">차기이월금 (잔액)</div>
              <div className="text-lg font-bold mt-1">{formatKRW(ledger.endingBalance)}</div>
            </div>
          </div>
        </section>

        {/* 2. 수입 / 지출 계정과목별 결산 명세 */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 수입 명세 */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm sm:text-base font-bold text-emerald-800">2. 수입 결산 명세</h3>
              <span className="text-xs font-bold text-emerald-700 tabular-nums">
                합계 {formatKRW(ledger.totalIncome)}
              </span>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs sm:text-sm tabular-nums">
                <thead className="bg-emerald-50/70 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-bold">계정과목</th>
                    <th className="py-2.5 px-3 text-center font-bold">건수</th>
                    <th className="py-2.5 px-3 text-right font-bold">금액 (원)</th>
                    <th className="py-2.5 px-3 text-right font-bold w-24">비중</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {incomeCategories.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {row.category}
                        <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{ width: `${Math.min(100, row.ratio)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-500">{row.count}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                        {formatNumber(row.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500">
                        {row.ratio.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                  {incomeCategories.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        해당 기간 수입 내역이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 지출 명세 */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm sm:text-base font-bold text-red-700">3. 지출 결산 명세</h3>
              <span className="text-xs font-bold text-red-600 tabular-nums">
                합계 {formatKRW(ledger.totalExpense)}
              </span>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs sm:text-sm tabular-nums">
                <thead className="bg-red-50/70 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-bold">계정과목</th>
                    <th className="py-2.5 px-3 text-center font-bold">건수</th>
                    <th className="py-2.5 px-3 text-right font-bold">금액 (원)</th>
                    <th className="py-2.5 px-3 text-right font-bold w-24">비중</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenseCategories.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {row.category}
                        <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className="h-full bg-red-500 rounded-full"
                            style={{ width: `${Math.min(100, row.ratio)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-500">{row.count}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-red-600">
                        {formatNumber(row.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500">
                        {row.ratio.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                  {expenseCategories.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-400">
                        해당 기간 지출 내역이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 4. 월별 수입·지출 추이 차트 및 표 */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-[#073763]">
              4. {selectedYear}년 월별 수입·지출 추이
            </h3>
            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                수입
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-red-500 inline-block" />
                지출
              </span>
            </div>
          </div>

          {/* 깔끔한 인라인 SVG 막대 차트 */}
          <div className="overflow-x-auto pb-1">
            <svg
              viewBox="0 0 720 200"
              className="w-full min-w-[520px] h-48"
              role="img"
              aria-label={`${selectedYear}년 월별 수입 지출 막대 그래프`}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 165 - ratio * 140;
                return (
                  <line
                    key={ratio}
                    x1={24}
                    y1={y}
                    x2={706}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth={1}
                  />
                );
              })}
              {monthlyBreakdown.map((item, idx) => {
                const groupX = 34 + idx * 56;
                const incH = Math.max(
                  item.income > 0 ? 3 : 0,
                  (item.income / maxMonthlyValue) * 140
                );
                const expH = Math.max(
                  item.expense > 0 ? 3 : 0,
                  (item.expense / maxMonthlyValue) * 140
                );
                return (
                  <g key={item.ym}>
                    <rect
                      x={groupX}
                      y={165 - incH}
                      width={16}
                      height={incH}
                      rx={3}
                      fill="#059669"
                    />
                    <rect
                      x={groupX + 19}
                      y={165 - expH}
                      width={16}
                      height={expH}
                      rx={3}
                      fill="#ef4444"
                    />
                    <text
                      x={groupX + 17.5}
                      y={184}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#475569"
                    >
                      {item.month}월
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs sm:text-sm min-w-[600px] tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 text-left font-bold">월</th>
                  <th className="py-2.5 px-3 text-right font-bold text-emerald-700">수입 (원)</th>
                  <th className="py-2.5 px-3 text-right font-bold text-red-600">지출 (원)</th>
                  <th className="py-2.5 px-3 text-right font-bold">수지차액 (원)</th>
                  <th className="py-2.5 px-3 text-right font-bold text-[#073763]">월말 잔액 (원)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyBreakdown.map((m) => (
                  <tr key={m.ym} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-semibold text-slate-800">{m.month}월</td>
                    <td className="py-2 px-3 text-right text-emerald-700 font-semibold">
                      {m.income > 0 ? formatNumber(m.income) : '-'}
                    </td>
                    <td className="py-2 px-3 text-right text-red-600 font-semibold">
                      {m.expense > 0 ? formatNumber(m.expense) : '-'}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-semibold ${
                        m.net > 0
                          ? 'text-emerald-700'
                          : m.net < 0
                          ? 'text-red-600'
                          : 'text-slate-400'
                      }`}
                    >
                      {m.net !== 0 ? `${m.net > 0 ? '+' : ''}${formatNumber(m.net)}` : '-'}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-slate-900">
                      {formatNumber(m.ending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 하단 감사 / 확인 서명란 */}
        <section className="pt-6 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            위와 같이 <strong className="text-slate-900">{period.label}</strong>를 보고하며,
            수입·지출 증빙 및 잔액에 이상이 없음을 확인합니다.
          </div>
          <div className="grid grid-cols-3 border border-slate-700 text-xs text-center shrink-0 min-w-[240px]">
            <div className="border-r border-slate-700">
              <div className="bg-slate-100 py-1 font-bold border-b border-slate-700">
                {settings.defaultDrafter}
              </div>
              <div className="py-4 text-slate-400">(인)</div>
            </div>
            <div className="border-r border-slate-700">
              <div className="bg-slate-100 py-1 font-bold border-b border-slate-700">감사</div>
              <div className="py-4 text-slate-400">(인)</div>
            </div>
            <div>
              <div className="bg-slate-100 py-1 font-bold border-b border-slate-700">
                {settings.defaultApprover}
              </div>
              <div className="py-4 text-slate-400">(인)</div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
