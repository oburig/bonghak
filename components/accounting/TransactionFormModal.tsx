import React, { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import {
  AccountingSettings,
  AccountingTransaction,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  PaymentMethod,
  TransactionType,
  VoucherStatus,
} from '../../types';
import {
  generateVoucherNo,
  getKSTDate,
  numberToKoreanCurrency,
} from '../../utils/accounting';

interface TransactionFormModalProps {
  isOpen: boolean;
  initialType?: TransactionType;
  editingTransaction?: AccountingTransaction | null;
  existingTransactions: AccountingTransaction[];
  settings: AccountingSettings;
  onClose: () => void;
  onSave: (tx: AccountingTransaction, isEdit: boolean) => void;
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  isOpen,
  initialType = 'expense',
  editingTransaction,
  existingTransactions,
  settings,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<TransactionType>(initialType);
  const [date, setDate] = useState<string>(getKSTDate());
  const [category, setCategory] = useState<string>(
    initialType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
  );
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [counterparty, setCounterparty] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('계좌이체');
  const [drafter, setDrafter] = useState<string>(settings.defaultDrafter || '사무국장');
  const [approver, setApprover] = useState<string>(settings.defaultApprover || '회장');
  const [status, setStatus] = useState<VoucherStatus>('approved');
  const [memo, setMemo] = useState<string>('');
  const [receiptPhoto, setReceiptPhoto] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setDate(editingTransaction.date || getKSTDate());
      setCategory(
        editingTransaction.category ||
          (editingTransaction.type === 'income'
            ? INCOME_CATEGORIES[0]
            : EXPENSE_CATEGORIES[0])
      );
      setAmount(String(editingTransaction.amount || ''));
      setDescription(editingTransaction.description || '');
      setCounterparty(editingTransaction.counterparty || '');
      setPaymentMethod(editingTransaction.paymentMethod || '계좌이체');
      setDrafter(editingTransaction.drafter || settings.defaultDrafter || '사무국장');
      setApprover(editingTransaction.approver || settings.defaultApprover || '회장');
      setStatus(editingTransaction.status || 'approved');
      setMemo(editingTransaction.memo || '');
      setReceiptPhoto(editingTransaction.receiptPhoto || '');
    } else {
      setType(initialType);
      setDate(getKSTDate());
      setCategory(
        initialType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
      );
      setAmount('');
      setDescription('');
      setCounterparty('');
      setPaymentMethod('계좌이체');
      setDrafter(settings.defaultDrafter || '사무국장');
      setApprover(settings.defaultApprover || '회장');
      setStatus('draft');
      setMemo('');
      setReceiptPhoto('');
    }
  }, [isOpen, editingTransaction, initialType, settings]);

  if (!isOpen) return null;

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextCats =
      nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!(nextCats as readonly string[]).includes(category)) {
      setCategory(nextCats[0]);
    }
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 720;
        const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setReceiptPhoto(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount.replace(/,/g, ''));
    if (!date) {
      setFormError('일자를 선택해주세요.');
      return;
    }
    if (!numAmount || numAmount <= 0) {
      setFormError('금액은 0원보다 큰 숫자로 입력해주세요.');
      return;
    }
    if (!description.trim()) {
      setFormError('적요(내용)를 입력해주세요.');
      return;
    }

    const isEdit = Boolean(editingTransaction);
    const nowIso = new Date().toISOString();
    const tx: AccountingTransaction = {
      id: editingTransaction?.id || `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      voucherNo:
        editingTransaction?.voucherNo ||
        generateVoucherNo(date, existingTransactions),
      date,
      type,
      category,
      description: description.trim(),
      amount: Math.round(numAmount),
      paymentMethod,
      counterparty: counterparty.trim() || '-',
      drafter: drafter.trim() || '사무국장',
      approver: approver.trim() || '회장',
      status,
      memo: memo.trim(),
      linkedMemberId: editingTransaction?.linkedMemberId,
      linkedMonth: editingTransaction?.linkedMonth,
      receiptPhoto,
      createdAt: editingTransaction?.createdAt || nowIso,
    };

    onSave(tx, isEdit);
  };

  const numericAmount = Number(amount.replace(/,/g, '')) || 0;

  return (
    <div
      className="fixed inset-0 bg-black/60 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-100">
          <div>
            <h3 className="text-lg font-bold text-[#073763]">
              {editingTransaction
                ? '수입·지출 결의서 수정'
                : type === 'income'
                ? '수입 결의서 작성'
                : '지출 결의서 작성'}
            </h3>
            {editingTransaction && (
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                결의번호 {editingTransaction.voucherNo}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* 구분 토글 */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => handleTypeChange('income')}
              disabled={Boolean(editingTransaction?.linkedMemberId)}
              className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors ${
                type === 'income'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              } disabled:opacity-60`}
            >
              수입 결의서
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              disabled={Boolean(editingTransaction?.linkedMemberId)}
              className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors ${
                type === 'expense'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              } disabled:opacity-60`}
            >
              지출 결의서
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">결의일자</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">계정과목</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">금액 (원)</label>
            <input
              type="number"
              min={1}
              step={100}
              placeholder="예: 50000"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setFormError(null);
              }}
              className="w-full min-h-[48px] px-4 bg-slate-50 border border-slate-200 rounded-xl text-lg font-bold text-slate-900 outline-none focus:ring-2 focus:ring-[#073763]/20 tabular-nums"
            />
            {numericAmount > 0 && (
              <p className="text-xs text-[#073763] font-semibold mt-1 ml-1">
                {numberToKoreanCurrency(numericAmount)} (₩{numericAmount.toLocaleString('ko-KR')})
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">적요 (세부 내역)</label>
            <input
              type="text"
              placeholder={
                type === 'income'
                  ? '예: 12월 찬조금 입금, 신입 가입비 등'
                  : '예: 대천초등 구장 대관료, 생수 및 이온음료 구매 등'
              }
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setFormError(null);
              }}
              className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#073763]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                {type === 'income' ? '납부자 / 입금처' : '거래처 / 지급처'}
              </label>
              <input
                type="text"
                placeholder={type === 'income' ? '예: 홍길동' : '예: 대천초등 / ○○마트'}
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">결제수단</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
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

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">기안자</label>
              <input
                type="text"
                value={drafter}
                onChange={(e) => setDrafter(e.target.value)}
                className="w-full min-h-[42px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">결재자</label>
              <input
                type="text"
                value={approver}
                onChange={(e) => setApprover(e.target.value)}
                className="w-full min-h-[42px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">결재상태</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VoucherStatus)}
                className="w-full min-h-[42px] px-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none"
              >
                <option value="draft">작성중</option>
                <option value="approved">결재완료</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">비고 (선택)</label>
            <textarea
              rows={2}
              placeholder="추가 참고 사항"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              영수증 / 증빙 사진 (선택)
            </label>
            {receiptPhoto ? (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={receiptPhoto}
                  alt="영수증 증빙"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-48 object-contain"
                />
                <button
                  type="button"
                  onClick={() => setReceiptPhoto('')}
                  aria-label="영수증 사진 삭제"
                  className="absolute top-2 right-2 min-w-[36px] min-h-[36px] rounded-full bg-red-600 text-white flex items-center justify-center shadow"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="w-full min-h-[64px] border border-dashed border-slate-300 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-500 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Camera className="w-4 h-4 text-[#073763]" />
                <span>영수증·이체확인증 첨부</span>
              </button>
            )}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleReceiptUpload}
            />
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {formError}
            </div>
          )}

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
            >
              취소
            </button>
            <button
              type="submit"
              className={`flex-[2] min-h-[48px] rounded-2xl text-white text-sm font-bold ${
                type === 'income'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#073763] hover:bg-[#0a4a84]'
              }`}
            >
              {editingTransaction ? '수정 내용 저장' : '결의서 저장 및 장부 반영'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
