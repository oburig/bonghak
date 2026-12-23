
export enum Position {
  FW = 'FW',
  MF = 'MF',
  DF = 'DF',
  GK = 'GK'
}

export enum ClubRole {
  CHAIRMAN = '회장',
  MANAGER = '감독',
  COACH = '코치',
  SECRETARY_GENERAL = '사무국장',
  ASSISTANT_SECRETARY = '사무차장',
  MEMBER = '회원'
}

export enum FormationType {
  F442 = '4-4-2',
  F433 = '4-3-3',
  F352 = '3-5-2',
  F343 = '3-4-3'
}

export type MemberStatus = 'active' | 'paused' | 'withdrawn';

export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  active: '정회원',
  paused: '준회원',
  withdrawn: '탈퇴회원',
};

export interface Member {
  id: string;
  name: string;
  phone: string;
  position: Position;
  clubRole: ClubRole;
  photo?: string;
  status?: MemberStatus;
  statusDate?: string; // YYYY-MM-DD (준회원/탈퇴 전환일)
  statusMemo?: string; // 사유/메모
}

export interface MatchRecord {
  memberId: string;
  name?: string;
  goals: number;
  assists: number;
  ownGoals: number;
  isMvp: boolean;
}

export interface Match {
  id: string;
  date: string;
  category: string;
  venue: string;
  teamA: string[]; // member IDs
  teamB: string[]; // member IDs
  scoreA: number;
  scoreB: number;
  records: MatchRecord[];
  photo?: string;
  memo?: string; // 경기 메모 필드 추가
}

export interface PersonalStats {
  memberId: string;
  name: string;
  goals: number;
  assists: number;
  ownGoals: number;
  mvpCount: number;
  wins: number;
  draws: number;
  losses: number;
  winsA: number;
  drawsA: number;
  lossesA: number;
  winsB: number;
  drawsB: number;
  lossesB: number;
  points: number; // 3 for win, 1 for draw
  appearances: number; // 출전수 추가
  winRate: number; // 승률 추가
}

export type TransactionType = 'income' | 'expense';
export type PaymentMethod = '계좌이체' | '현금' | '카드';
export type VoucherStatus = 'draft' | 'approved';

export const INCOME_CATEGORIES = [
  '월회비',
  '가입비',
  '찬조금',
  '대회상금',
  '이월금',
  '이자수입',
  '기타수입'
] as const;

export const EXPENSE_CATEGORIES = [
  '구장대관료',
  '간식/음료',
  '유니폼/용품',
  '회식/식대',
  '대회참가비',
  '경조사비',
  '운영비',
  '기타지출'
] as const;

export const PAYMENT_METHODS: PaymentMethod[] = ['계좌이체', '현금', '카드'];

export interface AccountingTransaction {
  id: string;
  voucherNo: string; // 결의번호 (예: 2026-12-001)
  date: string; // YYYY-MM-DD
  type: TransactionType;
  category: string;
  description: string; // 적요
  amount: number; // 양수 금액 (원)
  paymentMethod: PaymentMethod;
  counterparty: string; // 거래처 / 납부자
  drafter: string; // 기안자
  approver: string; // 결재자
  status: VoucherStatus;
  memo?: string;
  linkedMemberId?: string;
  linkedMonth?: string; // YYYY-MM
  receiptPhoto?: string;
  createdAt: string;
}

export interface DuesPayment {
  id: string;
  memberId: string;
  memberName: string;
  month: string; // YYYY-MM
  date: string; // 납부일자 YYYY-MM-DD
  amount: number; // 납부금액 (기본 10,000원)
  paymentMethod: PaymentMethod;
  transactionId: string; // 연동된 회계 거래 ID
  memo?: string;
  createdAt: string;
}

export interface AuthorizedAccountingUser {
  memberId: string;
  pin: string; // 개인 PIN 비밀번호 (4~8자리)
  label?: string; // 역할 메모 (예: 총무, 감사, 부회장)
  addedAt: string;
}

export interface AccountingSettings {
  openingBalance: number; // 기초 이월금 (최초 시작 잔액)
  defaultDuesAmount: number; // 기본 회비 금액 (10,000원)
  clubName: string;
  defaultDrafter: string; // 기본 기안자 (사무국장)
  defaultApprover: string; // 기본 결재자 (회장)
  bankInfo: string; // 회비 입금 계좌 안내
  authorizedUsers?: AuthorizedAccountingUser[]; // 회계 메뉴 접근 허용 회원 목록
  updatedAt?: string;
}

