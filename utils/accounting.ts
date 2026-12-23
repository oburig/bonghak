import { AccountingSettings, AccountingTransaction, Member, MemberStatus } from '../types';

export const DEFAULT_ACCOUNTING_SETTINGS: AccountingSettings = {
  openingBalance: 0,
  defaultDuesAmount: 10000,
  clubName: '봉학축구회',
  defaultDrafter: '사무국장',
  defaultApprover: '회장',
  bankInfo: '',
  authorizedUsers: [],
};

export const getKSTDate = (): string => {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().split('T')[0];
};

export const getKSTYearMonth = (): string => getKSTDate().slice(0, 7);

export const normalizeMemberStatus = (raw: any): MemberStatus => {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'paused' || s === '준회원' || s === '휴식' || s === '휴식중' || s === '휴회') return 'paused';
  if (s === 'withdrawn' || s === '탈퇴' || s === '탈퇴회원' || s === '탈퇴함') return 'withdrawn';
  return 'active';
};

/**
 * 특정 월(YYYY-MM)의 회비 납부 의무 대상자 여부
 * - 정회원: 항상 회비 납부 의무 대상
 * - 준회원 / 탈퇴회원: 상태 전환일 이전 월까지만 대상, 전환월 이후(또는 변경일 미입력) 제외
 */
export const isMemberDuesTarget = (member: Member, targetMonth: string): boolean => {
  const status = normalizeMemberStatus(member.status);
  if (status === 'active') return true;
  if (member.statusDate && /^\d{4}-\d{2}/.test(member.statusDate)) {
    return targetMonth < member.statusDate.slice(0, 7);
  }
  return false;
};

export const formatKRW = (amount: number): string => {
  const num = Number(amount) || 0;
  return `${Math.round(num).toLocaleString('ko-KR')}원`;
};

export const formatNumber = (amount: number): string => {
  const num = Number(amount) || 0;
  return Math.round(num).toLocaleString('ko-KR');
};

export const formatKoreanYearMonth = (ym: string): string => {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-');
  return `${y}년 ${Number(m)}월`;
};

export const shiftYearMonth = (ym: string, delta: number): string => {
  const [yStr, mStr] = (ym || getKSTYearMonth()).split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

/**
 * 숫자를 한글 금액 표기("일금 일만원정")로 변환
 */
export const numberToKoreanCurrency = (num: number): string => {
  const value = Math.floor(Math.abs(Number(num) || 0));
  if (value === 0) return '일금 영원정';

  const units = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  const smallUnits = ['', '십', '백', '천'];
  const bigUnits = ['', '만', '억', '조'];

  const parts: string[] = [];
  let remaining = value;
  let bigIndex = 0;

  while (remaining > 0) {
    const chunk = remaining % 10000;
    if (chunk > 0) {
      let chunkStr = '';
      let temp = chunk;
      let smallIndex = 0;
      while (temp > 0) {
        const digit = temp % 10;
        if (digit > 0) {
          chunkStr = units[digit] + smallUnits[smallIndex] + chunkStr;
        }
        temp = Math.floor(temp / 10);
        smallIndex++;
      }
      parts.unshift(chunkStr + bigUnits[bigIndex]);
    }
    remaining = Math.floor(remaining / 10000);
    bigIndex++;
  }

  return `일금 ${parts.join('')}원정`;
};

/**
 * 해당 연월 기준 다음 결의번호 생성 (예: 2026-12-001)
 */
export const generateVoucherNo = (
  date: string,
  existing: AccountingTransaction[]
): string => {
  const ym = (date || getKSTDate()).slice(0, 7);
  const prefix = `${ym}-`;
  let maxSeq = 0;
  existing.forEach((tx) => {
    if (tx.voucherNo && tx.voucherNo.startsWith(prefix)) {
      const seq = parseInt(tx.voucherNo.slice(prefix.length), 10);
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  });
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
};

export interface LedgerEntry extends AccountingTransaction {
  balanceAfter: number;
}

/**
 * 날짜/결의번호 순 정렬된 금전출납부 생성
 */
export const buildCashLedger = (
  allTransactions: AccountingTransaction[],
  openingBalance: number,
  periodStart?: string,
  periodEnd?: string
): {
  carryOver: number;
  entries: LedgerEntry[];
  totalIncome: number;
  totalExpense: number;
  endingBalance: number;
} => {
  const sorted = [...allTransactions].sort((a, b) => {
    const dateCmp = (a.date || '').localeCompare(b.date || '');
    if (dateCmp !== 0) return dateCmp;
    const vCmp = (a.voucherNo || '').localeCompare(b.voucherNo || '');
    if (vCmp !== 0) return vCmp;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  let carryOver = Number(openingBalance) || 0;
  const periodTx: AccountingTransaction[] = [];

  for (const tx of sorted) {
    const amt = Number(tx.amount) || 0;
    if (periodStart && tx.date < periodStart) {
      carryOver += tx.type === 'income' ? amt : -amt;
    } else if (periodEnd && tx.date > periodEnd) {
      continue;
    } else {
      periodTx.push(tx);
    }
  }

  let running = carryOver;
  let totalIncome = 0;
  let totalExpense = 0;

  const entries: LedgerEntry[] = periodTx.map((tx) => {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income') {
      totalIncome += amt;
      running += amt;
    } else {
      totalExpense += amt;
      running -= amt;
    }
    return { ...tx, balanceAfter: running };
  });

  return {
    carryOver,
    entries,
    totalIncome,
    totalExpense,
    endingBalance: running,
  };
};

export interface CategorySummaryRow {
  category: string;
  count: number;
  amount: number;
  ratio: number;
}

export const aggregateByCategory = (
  transactions: AccountingTransaction[],
  type: 'income' | 'expense'
): CategorySummaryRow[] => {
  const filtered = transactions.filter((t) => t.type === type);
  const total = filtered.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const map: Record<string, { count: number; amount: number }> = {};

  filtered.forEach((t) => {
    const cat = t.category || (type === 'income' ? '기타수입' : '기타지출');
    if (!map[cat]) map[cat] = { count: 0, amount: 0 };
    map[cat].count += 1;
    map[cat].amount += Number(t.amount) || 0;
  });

  return Object.entries(map)
    .map(([category, info]) => ({
      category,
      count: info.count,
      amount: info.amount,
      ratio: total > 0 ? (info.amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
};

/**
 * CSV 다운로드 (Excel 한글 호환 UTF-8 BOM 포함)
 */
export const downloadCSV = (
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void => {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
      '\r\n'
    );

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * 사용 가능한 회계 연도 목록 생성
 */
export const getAccountingYears = (transactions: AccountingTransaction[]): string[] => {
  const currentYear = getKSTDate().slice(0, 4);
  const years = new Set<string>([currentYear]);
  transactions.forEach((t) => {
    if (t.date && t.date.length >= 4) {
      years.add(t.date.slice(0, 4));
    }
  });
  return Array.from(years).sort((a, b) => b.localeCompare(a));
};

/**
 * 해당 연도/월의 마지막 날짜 반환
 */
export const getMonthDateRange = (
  year: string,
  month?: string
): { start: string; end: string } => {
  if (!month || month === 'all') {
    return { start: `${year}-01-01`, end: `${year}-12-31` };
  }
  const m = Number(month);
  const lastDay = new Date(Number(year), m, 0).getDate();
  return {
    start: `${year}-${String(m).padStart(2, '0')}-01`,
    end: `${year}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
};

export const getQuarterDateRange = (
  year: string,
  quarter: '1' | '2' | '3' | '4'
): { start: string; end: string; label: string } => {
  const q = Number(quarter);
  const startMonth = (q - 1) * 3 + 1;
  const endMonth = q * 3;
  const lastDay = new Date(Number(year), endMonth, 0).getDate();
  return {
    start: `${year}-${String(startMonth).padStart(2, '0')}-01`,
    end: `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    label: `${year}년 ${quarter}분기 (${startMonth}~${endMonth}월)`,
  };
};
