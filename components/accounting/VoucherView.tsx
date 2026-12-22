import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  AccountingSettings,
  AccountingTransaction,
  TransactionType,
} from '../../types';
import {
  formatKRW,
  getAccountingYears,
  numberToKoreanCurrency,
} from '../../utils/accounting';

interface VoucherViewProps {
  transactions: AccountingTransaction[];
  settings: AccountingSettings;
  focusedVoucherId?: string | null;
  onClearFocusedVoucher?: () => void;
  onAddNew: (type: TransactionType) => void;
  onEdit: (tx: AccountingTransaction) => void;
  onDelete: (tx: AccountingTransaction) => void;
  onToggleApprove: (tx: AccountingTransaction) => void;
}

export const VoucherView: React.FC<VoucherViewProps> = ({
  transactions,
  settings,
  focusedVoucherId,
  onClearFocusedVoucher,
  onAddNew,
  onEdit,
  onDelete,
  onToggleApprove,
}) => {
  const years = useMemo(() => getAccountingYears(transactions), [transactions]);
  const [selectedYear, setSelectedYear] = useState<string>(
    years[0] || String(new Date().getFullYear())
  );
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'approved'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(focusedVoucherId || null);
  const [deleteTarget, setDeleteTarget] = useState<AccountingTransaction | null>(null);

  useEffect(() => {
    if (focusedVoucherId) {
      setSelectedId(focusedVoucherId);
      const found = transactions.find((t) => t.id === focusedVoucherId);
      if (found && found.date) {
        setSelectedYear(found.date.slice(0, 4));
      }
      onClearFocusedVoucher?.();
    }
  }, [focusedVoucherId, transactions, onClearFocusedVoucher]);

  const filteredList = useMemo(() => {
    return [...transactions]
      .filter((t) => {
        if (selectedYear !== 'all' && !t.date.startsWith(selectedYear)) return false;
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const d = (b.date || '').localeCompare(a.date || '');
        if (d !== 0) return d;
        return (b.voucherNo || '').localeCompare(a.voucherNo || '');
      });
  }, [transactions, selectedYear, typeFilter, statusFilter]);

  const activeVoucher = useMemo(() => {
    if (selectedId) {
      const found = transactions.find((t) => t.id === selectedId);
      if (found) return found;
    }
    return filteredList[0] || null;
  }, [selectedId, transactions, filteredList]);

  return (
    <div className="space-y-5">
      {/* 상단 필터 및 작성 바 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="연도 선택"
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-[#073763] outline-none tabular-nums"
          >
            <option value="all">전체 연도</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            aria-label="결의서 구분"
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 outline-none"
          >
            <option value="all">전체 구분</option>
            <option value="income">수입결의서</option>
            <option value="expense">지출결의서</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'draft' | 'approved')
            }
            aria-label="결재 상태"
            className="min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 outline-none"
          >
            <option value="all">전체 상태</option>
            <option value="approved">결재완료</option>
            <option value="draft">작성중</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onAddNew('income')}
            className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>수입결의서 작성</span>
          </button>
          <button
            onClick={() => onAddNew('expense')}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#073763] hover:bg-[#0a4a84] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>지출결의서 작성</span>
          </button>
        </div>
      </div>

      {/* 본문 2컬럼: 좌측 결의서 목록 + 우측 정식 결의서 양식 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* 좌측 목록 */}
        <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 overflow-hidden no-print">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 tabular-nums">
              결의서 목록 ({filteredList.length}건)
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {filteredList.map((tx) => {
              const isSelected = activeVoucher?.id === tx.id;
              return (
                <button
                  key={tx.id}
                  onClick={() => setSelectedId(tx.id)}
                  className={`w-full text-left p-3.5 transition-colors relative ${
                    isSelected
                      ? 'bg-[#073763]/[0.06] border-l-[3px] border-l-[#073763]'
                      : 'hover:bg-slate-50 border-l-[3px] border-l-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="font-bold text-slate-500">{tx.voucherNo}</span>
                    <span
                      className={`font-bold ${
                        tx.status === 'approved' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {tx.status === 'approved' ? '결재완료' : '작성중'}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-slate-900 mt-1 truncate">
                    {tx.description}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1 text-xs tabular-nums">
                    <span className="text-slate-500">
                      {tx.date} · {tx.category}
                    </span>
                    <span
                      className={`font-bold ${
                        tx.type === 'income' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatKRW(tx.amount)}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredList.length === 0 && (
              <div className="py-12 px-4 text-center text-xs text-slate-400">
                등록된 수입·지출 결의서가 없습니다.
              </div>
            )}
          </div>
        </div>

        {/* 우측 공식 수입·지출 결의서 양식 */}
        <div className="xl:col-span-8">
          {activeVoucher ? (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden print-sheet">
              {/* 상단 액션 바 (인쇄 시 숨김) */}
              <div className="px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
                <span className="text-xs font-bold text-slate-600 tabular-nums">
                  {activeVoucher.voucherNo} · {activeVoucher.status === 'approved' ? '결재완료' : '작성중'}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => onToggleApprove(activeVoucher)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 ${
                      activeVoucher.status === 'approved'
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {activeVoucher.status === 'approved' ? '결재 취소' : '결재 완료'}
                    </span>
                  </button>
                  <button
                    onClick={() => onEdit(activeVoucher)}
                    className="min-h-[38px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>수정</span>
                  </button>
                  <button
                    onClick={() => setDeleteTarget(activeVoucher)}
                    className="min-h-[38px] px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>삭제</span>
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#073763] hover:bg-[#0a4a84] text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>인쇄 / PDF</span>
                  </button>
                </div>
              </div>

              {/* 실제 인쇄 가능한 공식 결의서 문서 본문 */}
              <div className="p-5 sm:p-8 space-y-6">
                {/* 제목 + 결재란 */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
                  <div className="flex items-start gap-3">
                    <img
                      src="/crest.png"
                      alt="봉학축구회 엠블럼"
                      className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-500">
                        {settings.clubName} 회계문서
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-[0.18em] mt-1">
                        {activeVoucher.type === 'income' ? '수 입 결 의 서' : '지 출 결 의 서'}
                      </h2>
                      <div className="text-xs text-slate-600 mt-2 tabular-nums">
                        결의번호: {activeVoucher.voucherNo}
                      </div>
                    </div>
                  </div>

                  {/* 결재란 표 */}
                  <table className="border-collapse border border-slate-800 text-xs text-center shrink-0">
                    <tbody>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-800 px-2 py-1 font-bold w-6" rowSpan={2}>
                          결
                          <br />
                          재
                        </th>
                        <th className="border border-slate-800 px-3 py-1 font-bold w-20">
                          담당/기안
                        </th>
                        <th className="border border-slate-800 px-3 py-1 font-bold w-20">
                          감사
                        </th>
                        <th className="border border-slate-800 px-3 py-1 font-bold w-20">
                          회장
                        </th>
                      </tr>
                      <tr className="h-14">
                        <td className="border border-slate-800 align-middle px-1">
                          <span className="font-bold text-slate-800">
                            {activeVoucher.drafter}
                          </span>
                        </td>
                        <td className="border border-slate-800 align-middle px-1 text-slate-400">
                          {activeVoucher.status === 'approved' ? (
                            <span className="inline-block border border-red-600 text-red-600 rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                              확인
                            </span>
                          ) : (
                            '(인)'
                          )}
                        </td>
                        <td className="border border-slate-800 align-middle px-1">
                          {activeVoucher.status === 'approved' ? (
                            <span className="inline-block border border-red-600 text-red-600 rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                              {activeVoucher.approver} 승
                            </span>
                          ) : (
                            <span className="text-slate-400">(인)</span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 기본 사항 테이블 */}
                <table className="w-full border-collapse border border-slate-800 text-xs sm:text-sm tabular-nums">
                  <tbody>
                    <tr>
                      <th className="border border-slate-400 bg-slate-50 px-3 py-2.5 text-left font-bold w-28 sm:w-32">
                        발의 / 결의일자
                      </th>
                      <td className="border border-slate-400 px-3 py-2.5">
                        {activeVoucher.date}
                      </td>
                      <th className="border border-slate-400 bg-slate-50 px-3 py-2.5 text-left font-bold w-24 sm:w-28">
                        계정과목
                      </th>
                      <td className="border border-slate-400 px-3 py-2.5 font-bold">
                        {activeVoucher.category}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-50 px-3 py-2.5 text-left font-bold">
                        {activeVoucher.type === 'income' ? '납부자 / 입금처' : '거래처 / 지급처'}
                      </th>
                      <td className="border border-slate-400 px-3 py-2.5">
                        {activeVoucher.counterparty}
                      </td>
                      <th className="border border-slate-400 bg-slate-50 px-3 py-2.5 text-left font-bold">
                        결제방법
                      </th>
                      <td className="border border-slate-400 px-3 py-2.5">
                        {activeVoucher.paymentMethod}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-50 px-3 py-3 text-left font-bold">
                        결의 금액
                      </th>
                      <td className="border border-slate-400 px-3 py-3" colSpan={3}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            {numberToKoreanCurrency(activeVoucher.amount)}
                          </span>
                          <span
                            className={`text-lg font-black ${
                              activeVoucher.type === 'income'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            ₩ {activeVoucher.amount.toLocaleString('ko-KR')}
                          </span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-50 px-3 py-4 text-left font-bold align-top">
                        적요 (세부내역)
                      </th>
                      <td className="border border-slate-400 px-3 py-4 align-top min-h-[80px]" colSpan={3}>
                        <div className="font-semibold text-slate-900 whitespace-pre-wrap">
                          {activeVoucher.description}
                        </div>
                        {activeVoucher.linkedMonth && (
                          <div className="text-xs text-slate-500 mt-1">
                            회비 납부 연동 내역 (대상월: {activeVoucher.linkedMonth})
                          </div>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="border border-slate-400 bg-slate-50 px-3 py-3 text-left font-bold align-top">
                        비고
                      </th>
                      <td className="border border-slate-400 px-3 py-3 text-slate-700" colSpan={3}>
                        {activeVoucher.memo || '-'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* 증빙 / 영수증 첨부 영역 */}
                {activeVoucher.receiptPhoto && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-600">
                      증빙 서류 / 영수증 사본
                    </div>
                    <div className="border border-slate-300 rounded-xl p-2 bg-slate-50">
                      <img
                        src={activeVoucher.receiptPhoto}
                        alt="증빙 영수증"
                        referrerPolicy="no-referrer"
                        className="max-h-72 mx-auto object-contain"
                      />
                    </div>
                  </div>
                )}

                {/* 하단 확인 문구 */}
                <div className="pt-4 border-t border-slate-200 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-800">
                    {activeVoucher.type === 'income'
                      ? '위 금액을 정히 영수(수입)하였음을 결의합니다.'
                      : '위 금액을 정히 지급(지출)할 것을 결의합니다.'}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">{activeVoucher.date}</p>
                  <p className="text-base font-black text-slate-900 pt-1">
                    {settings.clubName}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 py-20 px-6 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-500">
                표시할 수입·지출 결의서가 없습니다.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => onAddNew('income')}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  첫 수입결의서 작성
                </button>
                <button
                  onClick={() => onAddNew('expense')}
                  className="min-h-[42px] px-4 rounded-xl bg-[#073763] text-white text-xs font-bold"
                >
                  첫 지출결의서 작성
                </button>
              </div>
            </div>
          )}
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
            <h3 className="text-lg font-bold text-slate-900">결의서 삭제</h3>
            <p className="text-sm text-slate-600 leading-relaxed tabular-nums">
              <strong className="text-slate-900">{deleteTarget.voucherNo}</strong> (
              {deleteTarget.description} · {formatKRW(deleteTarget.amount)}) 결의서를 삭제합니다.
              {deleteTarget.linkedMemberId
                ? ' 회비 납부와 연동된 결의서이므로 해당 회비 납부 상태도 함께 취소됩니다.'
                : ''}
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
                  setSelectedId(null);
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
