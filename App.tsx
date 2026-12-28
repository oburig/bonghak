
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { LayoutDashboard, Users, Trophy, PlayCircle, Shield, MessageCircle, Phone, Plus, Camera, Send, Edit2, Trash2, X, User, Hash, Calendar, RefreshCw, Loader2, Briefcase, WifiOff, Cloud, MapPin, Tag, AlertCircle, Info, Swords, Medal, Search, Filter, ChevronRight, Target, Award, Footprints, Image as ImageIcon, Lock, LogOut, CheckCircle2, FileText, CircleDot, Wallet, ExternalLink } from 'lucide-react';
import { Member, MemberStatus, MEMBER_STATUS_LABELS, Match, MatchRecord, Position, ClubRole, PersonalStats, AccountingTransaction, DuesPayment, AccountingSettings, PaymentMethod } from './types';
import { INITIAL_MEMBERS } from './constants';
import { TacticsBoard } from './components/TacticsBoard';
import { MemberSelector } from './components/MemberSelector';
import { MemberAvatar } from './components/MemberAvatar';
import { PWAInstallButton, KakaoInAppBanner, PWAInstallModal, OfflineIndicator } from './components/PWAInstallUI';
import { PullToRefresh } from './components/PullToRefresh';
import { AccountingSection } from './components/AccountingSection';
import { AccountingAuthModal, ActiveAccountingUser } from './components/accounting/AccountingAuthModal';
import { DEFAULT_ACCOUNTING_SETTINGS, formatKRW, formatKoreanYearMonth, generateVoucherNo, normalizeMemberStatus } from './utils/accounting';

const getKSTDateString = () => {
  const now = new Date();
  const kstDate = new Date(now.getTime() + (9 * 60 * 60 * 1000));
  return kstDate.toISOString().split('T')[0];
};

const parseToKSTDate = (dateInput: any) => {
  if (!dateInput) return getKSTDateString();
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return String(dateInput).substring(0, 10);
    const kstDate = new Date(d.getTime() + (9 * 60 * 60 * 1000));
    return kstDate.toISOString().split('T')[0];
  } catch (e) {
    return String(dateInput || '').substring(0, 10) || getKSTDateString();
  }
};

const formatKoreanDate = (dateStr: string) => {
  if (!dateStr || typeof dateStr !== 'string') return '날짜 없음';
  try {
    const parts = dateStr.split('-');
    if (parts.length < 3) return dateStr;
    const [year, month, day] = parts.map(Number);
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    });
  } catch (e) {
    return dateStr;
  }
};

const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbweLgMusWlfUFJw5DrwOVb7Nxd2VQHV7Gzqja28FVjSNQSEeDi5WAnLqTrASEfNMnZw/exec';
const ADMIN_PASSWORD = '1716';

type SortType = 'points' | 'appearances' | 'goals' | 'assists' | 'mvp' | 'ownGoals' | 'winRate';

const App: React.FC = () => {
  const [members, setMembers] = useState<Member[]>(() => {
    try {
      const saved = localStorage.getItem('bh_members');
      return saved ? JSON.parse(saved) : INITIAL_MEMBERS;
    } catch (e) { return INITIAL_MEMBERS; }
  });
  const [matches, setMatches] = useState<Match[]>(() => {
    try {
      const saved = localStorage.getItem('bh_matches');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });
  const [transactions, setTransactions] = useState<AccountingTransaction[]>(() => {
    try {
      const saved = localStorage.getItem('bh_transactions');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });
  const [duesPayments, setDuesPayments] = useState<DuesPayment[]>(() => {
    try {
      const saved = localStorage.getItem('bh_dues');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });
  const [accountingSettings, setAccountingSettings] = useState<AccountingSettings>(() => {
    try {
      const saved = localStorage.getItem('bh_accounting_settings');
      return saved ? { ...DEFAULT_ACCOUNTING_SETTINGS, ...JSON.parse(saved) } : DEFAULT_ACCOUNTING_SETTINGS;
    } catch (e) { return DEFAULT_ACCOUNTING_SETTINGS; }
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const loadingRef = useRef(false);
  const lastWriteAtRef = useRef(0);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showMatchForm, setShowMatchForm] = useState(false);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [selectedMatchDetail, setSelectedMatchDetail] = useState<Match | null>(null);
  const [statsSearch, setSearchTerm] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | MemberStatus>('active');
  const [memberPositionFilter, setMemberPositionFilter] = useState<'all' | Position>('all');
  const [statsSort, setStatsSort] = useState<SortType>('points');
  const [statsYear, setStatsYear] = useState<string>('all');
  const [editingMember, setEditingMember] = useState<Partial<Member> | null>(null);
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [matchFormError, setMatchFormError] = useState<string | null>(null);
  const [memberFormError, setMemberFormError] = useState<string | null>(null);
  const [showPWAGuideModal, setShowPWAGuideModal] = useState(false);
  
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [accountingUser, setAccountingUser] = useState<ActiveAccountingUser | null>(null);
  const [showAccountingAuthModal, setShowAccountingAuthModal] = useState(false);
  const [authTargetTab, setAuthTargetTab] = useState<'members' | 'accounting'>('accounting');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ type: 'tab' | 'action' | 'callback', value: string, callback?: () => void } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const memberPhotoInputRef = useRef<HTMLInputElement>(null);

  const [newMatch, setNewMatch] = useState<Partial<Match>>({
    date: getKSTDateString(),
    category: '매일매일',
    venue: '대천초등',
    teamA: [],
    teamB: [],
    scoreA: 0,
    scoreB: 0,
    records: [],
    photo: '',
    memo: ''
  });

  useEffect(() => {
    if (showMatchForm) {
      const calculatedScoreA = (newMatch.records || [])
        .filter(r => (newMatch.teamA || []).includes(r.memberId))
        .reduce((sum, r) => sum + (Number(r.goals) || 0), 0) +
        (newMatch.records || [])
        .filter(r => (newMatch.teamB || []).includes(r.memberId))
        .reduce((sum, r) => sum + (Number(r.ownGoals) || 0), 0);
      const calculatedScoreB = (newMatch.records || [])
        .filter(r => (newMatch.teamB || []).includes(r.memberId))
        .reduce((sum, r) => sum + (Number(r.goals) || 0), 0) +
        (newMatch.records || [])
        .filter(r => (newMatch.teamA || []).includes(r.memberId))
        .reduce((sum, r) => sum + (Number(r.ownGoals) || 0), 0);
      if (calculatedScoreA !== newMatch.scoreA || calculatedScoreB !== newMatch.scoreB) {
        setNewMatch(prev => ({ ...prev, scoreA: calculatedScoreA, scoreB: calculatedScoreB }));
      }
    }
  }, [newMatch.records, newMatch.teamA, newMatch.teamB, showMatchForm]);

  useEffect(() => { localStorage.setItem('bh_members', JSON.stringify(members)); }, [members]);
  useEffect(() => { localStorage.setItem('bh_matches', JSON.stringify(matches)); }, [matches]);
  useEffect(() => { localStorage.setItem('bh_transactions', JSON.stringify(transactions)); }, [transactions]);
  useEffect(() => { localStorage.setItem('bh_dues', JSON.stringify(duesPayments)); }, [duesPayments]);
  useEffect(() => { localStorage.setItem('bh_accounting_settings', JSON.stringify(accountingSettings)); }, [accountingSettings]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const safeJsonParse = (data: any): any[] => {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    try {
      const parsed = typeof data === 'string' ? JSON.parse(data) : data;
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  };

  const fetchData = useCallback(async (silent = false): Promise<boolean> => {
    if (loadingRef.current) return false;
    loadingRef.current = true;
    const fetchStartedAt = Date.now();
    if (!silent) setLoading(true);
    setSyncStatus('idle');
    try {
      const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'GET', cache: 'no-store', mode: 'cors' });
      if (!response.ok) throw new Error("Fetch failed");
      
      const text = await response.text();
      let data;
      try { data = JSON.parse(text); } catch (e) { throw new Error("Invalid JSON"); }

      if (lastWriteAtRef.current > fetchStartedAt) {
        return false;
      }
      
      if (data && data.members && Array.isArray(data.members)) {
        const validatedRaw = data.members.filter((m: any) => m && (m.id || m.name));
        if (validatedRaw.length > 0) {
          setMembers((prev) => {
            const prevById = new Map(prev.map((p) => [String(p.id), p]));
            return validatedRaw.map((m: any) => {
              const id = String(m.id || Date.now() + Math.random());
              const hasRemoteStatus = Object.prototype.hasOwnProperty.call(m, 'status');
              const existing = prevById.get(id);
              const resolvedStatus: MemberStatus =
                hasRemoteStatus && String(m.status ?? '').trim() !== ''
                  ? normalizeMemberStatus(m.status)
                  : hasRemoteStatus
                  ? 'active'
                  : existing?.status || 'active';
              const resolvedStatusDate = Object.prototype.hasOwnProperty.call(m, 'statusDate')
                ? m.statusDate
                  ? parseToKSTDate(m.statusDate)
                  : ''
                : existing?.statusDate || '';
              const resolvedStatusMemo = Object.prototype.hasOwnProperty.call(m, 'statusMemo')
                ? String(m.statusMemo || '')
                : existing?.statusMemo || '';
              return {
                ...m,
                id,
                status: resolvedStatus,
                statusDate: resolvedStatus === 'active' ? '' : resolvedStatusDate,
                statusMemo: resolvedStatus === 'active' ? '' : resolvedStatusMemo,
              };
            });
          });
        }
      }
      
      if (data && data.matches && Array.isArray(data.matches)) {
        setMatches(data.matches.map((m: any) => ({
          ...m,
          id: String(m.id),
          teamA: safeJsonParse(m.teamA).map((id: any) => String(id)),
          teamB: safeJsonParse(m.teamB).map((id: any) => String(id)),
          records: safeJsonParse(m.records).map((r: any) => ({ ...r, memberId: String(r.memberId || '') })),
          scoreA: Number(m.scoreA || 0),
          scoreB: Number(m.scoreB || 0),
          category: m.category || '매일매일',
          venue: m.venue || '대천초등',
          date: parseToKSTDate(m.date),
          photo: m.photo || '',
          memo: m.memo || '',
        })));
      }

      if (data && Array.isArray(data.transactions)) {
        const validTx = data.transactions.filter((t: any) => t && String(t.id ?? '').trim() !== '');
        setTransactions(validTx.map((t: any) => ({
          id: String(t.id),
          voucherNo: String(t.voucherNo || ''),
          date: parseToKSTDate(t.date),
          type: t.type === 'income' ? 'income' : 'expense',
          category: String(t.category || ''),
          description: String(t.description || ''),
          amount: Number(t.amount || 0),
          paymentMethod: (t.paymentMethod || '계좌이체') as PaymentMethod,
          counterparty: String(t.counterparty || '-'),
          drafter: String(t.drafter || '사무국장'),
          approver: String(t.approver || '회장'),
          status: t.status === 'draft' ? 'draft' : 'approved',
          memo: String(t.memo || ''),
          linkedMemberId: t.linkedMemberId ? String(t.linkedMemberId) : undefined,
          linkedMonth: t.linkedMonth ? String(t.linkedMonth) : undefined,
          receiptPhoto: String(t.receiptPhoto || ''),
          createdAt: String(t.createdAt || new Date().toISOString()),
        })));
      }

      if (data && Array.isArray(data.dues)) {
        const validDues = data.dues.filter((d: any) => d && String(d.id ?? '').trim() !== '');
        setDuesPayments(validDues.map((d: any) => ({
          id: String(d.id),
          memberId: String(d.memberId),
          memberName: String(d.memberName || ''),
          month: String(d.month || ''),
          date: parseToKSTDate(d.date),
          amount: Number(d.amount || 10000),
          paymentMethod: (d.paymentMethod || '계좌이체') as PaymentMethod,
          transactionId: String(d.transactionId || ''),
          memo: String(d.memo || ''),
          createdAt: String(d.createdAt || new Date().toISOString()),
        })));
      }

      if (data && data.accountingSettings && typeof data.accountingSettings === 'object' && Object.keys(data.accountingSettings).length > 0) {
        const remote = data.accountingSettings;
        const rawAuthCandidate =
          remote.authorizedUsers !== undefined && remote.authorizedUsers !== ''
            ? remote.authorizedUsers
            : remote[''] !== undefined && remote[''] !== ''
            ? remote['']
            : null;
        const parsedRaw = rawAuthCandidate !== null ? safeJsonParse(rawAuthCandidate) : null;
        const normalizedAuthorizedUsers =
          parsedRaw !== null
            ? parsedRaw
                .filter((u: any) => u && (u.memberId || u.memberid) && (u.pin !== undefined && u.pin !== ''))
                .map((u: any) => ({
                  memberId: String(u.memberId ?? u.memberid),
                  pin: String(u.pin ?? ''),
                  label: String(u.label ?? ''),
                  addedAt: String(u.addedAt ?? ''),
                }))
            : null;

        setAccountingSettings((prev) => ({
          ...prev,
          openingBalance: Number(remote.openingBalance ?? prev.openingBalance),
          defaultDuesAmount: Number(remote.defaultDuesAmount ?? prev.defaultDuesAmount),
          clubName: String(remote.clubName || prev.clubName),
          defaultDrafter: String(remote.defaultDrafter || prev.defaultDrafter),
          defaultApprover: String(remote.defaultApprover || prev.defaultApprover),
          bankInfo: String(remote.bankInfo ?? prev.bankInfo),
          updatedAt: String(remote.updatedAt || prev.updatedAt || ''),
          authorizedUsers:
            normalizedAuthorizedUsers !== null
              ? normalizedAuthorizedUsers
              : prev.authorizedUsers || [],
        }));
      }

      setSyncStatus('success');
      return true;
    } catch (error: any) {
      setSyncStatus('error');
      return false;
    } finally {
      loadingRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  const handleAppRefresh = useCallback(async (fromPull = false) => {
    if (fromPull) {
      setIsPullRefreshing(true);
    }
    try {
      let updatedSW = false;
      if ('serviceWorker' in navigator) {
        try {
          const registrations = await navigator.serviceWorker.getRegistrations();
          for (const reg of registrations) {
            await reg.update();
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              updatedSW = true;
            }
          }
        } catch {
          // ignore SW update check errors in restricted contexts
        }
      }

      if (updatedSW) {
        showToast('새 버전이 확인되어 업데이트합니다...');
        setTimeout(() => {
          window.location.reload();
        }, 500);
        return;
      }

      const ok = await fetchData(fromPull);
      if (ok) {
        showToast(fromPull ? '최신 버전 및 데이터를 확인했습니다.' : '최신 데이터로 새로고침했습니다.');
      } else {
        showToast('네트워크 상태를 확인해 주세요.');
      }
    } finally {
      if (fromPull) {
        setIsPullRefreshing(false);
      }
    }
  }, [fetchData, showToast]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    if (activeTab === 'accounting' && Date.now() - lastWriteAtRef.current > 5000) {
      fetchData(true);
    }
  }, [activeTab, fetchData]);

  useEffect(() => {
    const refreshIfIdle = () => {
      if (Date.now() - lastWriteAtRef.current > 5000) {
        fetchData(true);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshIfIdle();
      }
    };
    window.addEventListener('focus', refreshIfIdle);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', refreshIfIdle);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchData]);

  const syncToSheet = async (payload: any, refetchAfter = true) => {
    lastWriteAtRef.current = Date.now();
    setLoading(true);
    setSyncStatus('idle');
    try {
      await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(payload) });
      lastWriteAtRef.current = Date.now();
      setSyncStatus('success');
      if (refetchAfter) setTimeout(() => fetchData(), 2000);
    } catch (error) { setSyncStatus('error'); }
    finally { setLoading(false); }
  };

  const syncAccountingSilent = async (payload: any) => {
    lastWriteAtRef.current = Date.now();
    try {
      await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload),
      });
      lastWriteAtRef.current = Date.now();
    } catch {
      // Offline or older GAS deployment — localStorage keeps data safely
    }
  };

  const transactionToRow = (tx: AccountingTransaction) => [
    tx.id,
    tx.voucherNo,
    tx.date,
    tx.type,
    tx.category,
    tx.description,
    tx.amount,
    tx.paymentMethod,
    tx.counterparty,
    tx.drafter,
    tx.approver,
    tx.status,
    tx.memo || '',
    tx.linkedMemberId || '',
    tx.linkedMonth || '',
    tx.receiptPhoto || '',
    tx.createdAt,
  ];

  const duesToRow = (d: DuesPayment) => [
    d.id,
    d.memberId,
    d.memberName,
    d.month,
    d.date,
    d.amount,
    d.paymentMethod,
    d.transactionId,
    d.memo || '',
    d.createdAt,
  ];

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    matches.forEach(m => {
      if (m.date) {
        const year = m.date.substring(0, 4);
        if (year) years.add(year);
      }
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [matches]);

  const stats = useMemo(() => {
    const sMap: Record<string, PersonalStats> = {};
    members.forEach(m => {
      if (m && m.id) sMap[m.id] = { 
        memberId: m.id, name: m.name, goals: 0, assists: 0, ownGoals: 0, mvpCount: 0, 
        wins: 0, draws: 0, losses: 0, 
        winsA: 0, drawsA: 0, lossesA: 0, 
        winsB: 0, drawsB: 0, lossesB: 0, 
        points: 0, appearances: 0, winRate: 0 
      };
    });

    const filteredMatches = statsYear === 'all' 
      ? matches 
      : matches.filter(m => m.date && m.date.substring(0, 4) === statsYear);

    filteredMatches.forEach(m => {
      if (!m) return;
      const sA = Number(m.scoreA || 0);
      const sB = Number(m.scoreB || 0);
      const isDraw = sA === sB;
      const teamAWon = sA > sB;
      (m.teamA || []).forEach(id => {
        const strId = String(id);
        if (!sMap[strId]) return;
        sMap[strId].appearances++;
        if (isDraw) { 
          sMap[strId].draws++; 
          sMap[strId].drawsA++;
          sMap[strId].points += 1; 
        }
        else if (teamAWon) { 
          sMap[strId].wins++; 
          sMap[strId].winsA++;
          sMap[strId].points += 3; 
        }
        else { 
          sMap[strId].losses++; 
          sMap[strId].lossesA++;
        }
      });
      (m.teamB || []).forEach(id => {
        const strId = String(id);
        if (!sMap[strId]) return;
        sMap[strId].appearances++;
        if (isDraw) { 
          sMap[strId].draws++; 
          sMap[strId].drawsB++;
          sMap[strId].points += 1; 
        }
        else if (!teamAWon) { 
          sMap[strId].wins++; 
          sMap[strId].winsB++;
          sMap[strId].points += 3; 
        }
        else { 
          sMap[strId].losses++; 
          sMap[strId].lossesB++;
        }
      });
      (m.records || []).forEach(rec => {
        if (!rec) return;
        const targetId = String(rec.memberId || '');
        const finalId = sMap[targetId] ? targetId : members.find(mem => mem.name === rec.name)?.id;
        if (finalId && sMap[finalId]) {
          sMap[finalId].goals += Number(rec.goals || 0);
          sMap[finalId].assists += Number(rec.assists || 0);
          sMap[finalId].ownGoals += Number(rec.ownGoals || 0);
          if (rec.isMvp) sMap[finalId].mvpCount++;
          // 자책골 1개당 승점 1점 차감 (마이너스골 제안 반영)
          sMap[finalId].points -= Number(rec.ownGoals || 0);
        }
      });
    });
    Object.values(sMap).forEach(s => {
      if (s.appearances > 0) {
        // 승률 계산 시 무승부를 0.5승으로 계산하여 포함 (승 + 무*0.5) / 출전수
        s.winRate = ((s.wins + s.draws * 0.5) / s.appearances) * 100;
      }
    });
    let result = Object.values(sMap).filter((s) => {
      const m = members.find((mem) => mem.id === s.memberId);
      return normalizeMemberStatus(m?.status) !== 'withdrawn';
    });
    if (statsSearch.trim()) result = result.filter(s => s.name.includes(statsSearch.trim()));
    return result.sort((a, b) => {
      if (statsSort === 'points') return b.points - a.points || b.goals - a.goals;
      if (statsSort === 'appearances') return b.appearances - a.appearances || b.points - a.points;
      if (statsSort === 'goals') return b.goals - a.goals || b.assists - a.assists;
      if (statsSort === 'assists') return b.assists - a.assists || b.goals - a.goals;
      if (statsSort === 'mvp') return b.mvpCount - a.mvpCount || b.points - a.points;
      if (statsSort === 'ownGoals') return b.ownGoals - a.ownGoals || b.points - a.points;
      if (statsSort === 'winRate') return b.winRate - a.winRate || b.points - a.points;
      return 0;
    });
  }, [matches, members, statsSearch, statsSort, statsYear]);

  const teamTotalStats = useMemo(() => {
    let winsA = 0, winsB = 0, draws = 0;
    matches.forEach(m => {
      if (!m) return;
      const sA = Number(m.scoreA || 0);
      const sB = Number(m.scoreB || 0);
      if (sA > sB) winsA++; else if (sB > sA) winsB++; else draws++;
    });
    const total = matches.length;
    const pctA = total > 0 ? Math.round((winsA / total) * 100) : 0;
    const pctB = total > 0 ? Math.round((winsB / total) * 100) : 0;
    const pctD = total > 0 ? Math.max(0, 100 - pctA - pctB) : 0;
    return { winsA, winsB, draws, total, pctA, pctB, pctD };
  }, [matches]);

  const clubLeaders = useMemo(() => {
    const totals: Record<string, { name: string; goals: number; mvp: number }> = {};
    members.forEach(m => {
      if (m && m.id) totals[m.id] = { name: m.name, goals: 0, mvp: 0 };
    });
    matches.forEach(m => {
      if (!m) return;
      (m.records || []).forEach(rec => {
        if (!rec) return;
        const targetId = String(rec.memberId || '');
        const finalId = totals[targetId] ? targetId : members.find(mem => mem.name === rec.name)?.id;
        if (finalId && totals[finalId]) {
          totals[finalId].goals += Number(rec.goals || 0);
          if (rec.isMvp) totals[finalId].mvp += 1;
        }
      });
    });
    const list = Object.values(totals);
    const topScorer = [...list].sort((a, b) => b.goals - a.goals || b.mvp - a.mvp)[0];
    const topMvp = [...list].sort((a, b) => b.mvp - a.mvp || b.goals - a.goals)[0];
    return {
      topScorer: topScorer && topScorer.goals > 0 ? topScorer : null,
      topMvp: topMvp && topMvp.mvp > 0 ? topMvp : null,
    };
  }, [matches, members]);

  const getStatsSortDisplay = (s: PersonalStats) => {
    switch (statsSort) {
      case 'winRate': return { value: `${s.winRate.toFixed(1)}%`, label: '승률' };
      case 'appearances': return { value: `${s.appearances}`, label: '출전' };
      case 'goals': return { value: `${s.goals}`, label: '득점' };
      case 'assists': return { value: `${s.assists}`, label: '도움' };
      case 'ownGoals': return { value: `${s.ownGoals}`, label: '자책골' };
      case 'mvp': return { value: `${s.mvpCount}`, label: 'MVP' };
      case 'points':
      default: return { value: `${s.points}`, label: 'PTS' };
    }
  };

  const sortedMatches = useMemo(() => {
    return [...matches].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [matches]);

  const checkAuth = (type: 'tab' | 'action', value: string) => {
    if (isAuthorized) {
      if (type === 'tab') setActiveTab(value);
      return true;
    }
    setPendingAction({ type, value });
    setShowPasswordModal(true);
    return false;
  };

  const requireAdminAuthCallback = (callback: () => void) => {
    if (isAuthorized) {
      callback();
      return;
    }
    setPendingAction({ type: 'callback', value: 'admin', callback });
    setShowPasswordModal(true);
  };

  const requireAuthCallback = (callback: () => void) => {
    if (isAuthorized || accountingUser) {
      callback();
      return;
    }
    setShowAccountingAuthModal(true);
  };

  const handlePasswordSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (passwordInput === ADMIN_PASSWORD) {
      setIsAuthorized(true);
      setShowPasswordModal(false);
      setPasswordInput('');
      setPasswordError(false);
      
      if (pendingAction) {
        if (pendingAction.type === 'tab') setActiveTab(pendingAction.value);
        else if (pendingAction.type === 'callback' && pendingAction.callback) pendingAction.callback();
        setPendingAction(null);
      }
    } else {
      setPasswordError(true);
    }
  };

  const handleRecordDues = ({
    member,
    months,
    date,
    amountPerMonth,
    paymentMethod,
    memo,
  }: {
    member: Member;
    months: string[];
    date: string;
    amountPerMonth: number;
    paymentMethod: PaymentMethod;
    memo?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const newTxList: AccountingTransaction[] = [];
    const newDuesList: DuesPayment[] = [];
    let workingTx = [...transactions];

    months.forEach((ym, idx) => {
      const txId = `tx-dues-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
      const duesId = `dues-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
      const voucherNo = generateVoucherNo(date, workingTx);

      const tx: AccountingTransaction = {
        id: txId,
        voucherNo,
        date,
        type: 'income',
        category: '월회비',
        description: `${member.name} ${formatKoreanYearMonth(ym)} 회비 납부`,
        amount: Math.round(Number(amountPerMonth) || 10000),
        paymentMethod,
        counterparty: member.name,
        drafter: accountingUser && !accountingUser.isAdmin ? accountingUser.name : (accountingSettings.defaultDrafter || '사무국장'),
        approver: accountingSettings.defaultApprover || '회장',
        status: 'approved',
        memo: memo || '',
        linkedMemberId: member.id,
        linkedMonth: ym,
        createdAt: nowIso,
      };
      const dues: DuesPayment = {
        id: duesId,
        memberId: member.id,
        memberName: member.name,
        month: ym,
        date,
        amount: Math.round(Number(amountPerMonth) || 10000),
        paymentMethod,
        transactionId: txId,
        memo: memo || '',
        createdAt: nowIso,
      };

      workingTx.push(tx);
      newTxList.push(tx);
      newDuesList.push(dues);
    });

    setTransactions((prev) => [...prev, ...newTxList]);
    setDuesPayments((prev) => [...prev, ...newDuesList]);

    newTxList.forEach((tx) =>
      syncAccountingSilent({ type: 'Transactions', action: 'add', id: tx.id, row: transactionToRow(tx) })
    );
    newDuesList.forEach((d) =>
      syncAccountingSilent({ type: 'Dues', action: 'add', id: d.id, row: duesToRow(d) })
    );

    const totalAmt = newDuesList.reduce((s, d) => s + d.amount, 0);
    showToast(
      months.length > 1
        ? `${member.name}님 ${months.length}개월 회비(${formatKRW(totalAmt)}) 저장 · 수입결의서/금전출납부 연동 완료`
        : `${member.name}님 ${formatKoreanYearMonth(months[0])} 회비(${formatKRW(totalAmt)}) 저장 · 수입결의서/금전출납부 연동 완료`
    );
  };

  const handleBatchRecordDues = ({
    members: targetMembers,
    month,
    date,
    amount,
    paymentMethod,
  }: {
    members: Member[];
    month: string;
    date: string;
    amount: number;
    paymentMethod: PaymentMethod;
  }) => {
    const nowIso = new Date().toISOString();
    const newTxList: AccountingTransaction[] = [];
    const newDuesList: DuesPayment[] = [];
    let workingTx = [...transactions];

    targetMembers.forEach((member, idx) => {
      const txId = `tx-dues-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
      const duesId = `dues-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
      const voucherNo = generateVoucherNo(date, workingTx);
      const tx: AccountingTransaction = {
        id: txId,
        voucherNo,
        date,
        type: 'income',
        category: '월회비',
        description: `${member.name} ${formatKoreanYearMonth(month)} 회비 납부`,
        amount: Math.round(Number(amount) || 10000),
        paymentMethod,
        counterparty: member.name,
        drafter: accountingUser && !accountingUser.isAdmin ? accountingUser.name : (accountingSettings.defaultDrafter || '사무국장'),
        approver: accountingSettings.defaultApprover || '회장',
        status: 'approved',
        linkedMemberId: member.id,
        linkedMonth: month,
        createdAt: nowIso,
      };
      const dues: DuesPayment = {
        id: duesId,
        memberId: member.id,
        memberName: member.name,
        month,
        date,
        amount: Math.round(Number(amount) || 10000),
        paymentMethod,
        transactionId: txId,
        createdAt: nowIso,
      };
      workingTx.push(tx);
      newTxList.push(tx);
      newDuesList.push(dues);
    });

    setTransactions((prev) => [...prev, ...newTxList]);
    setDuesPayments((prev) => [...prev, ...newDuesList]);

    newTxList.forEach((tx) =>
      syncAccountingSilent({ type: 'Transactions', action: 'add', id: tx.id, row: transactionToRow(tx) })
    );
    newDuesList.forEach((d) =>
      syncAccountingSilent({ type: 'Dues', action: 'add', id: d.id, row: duesToRow(d) })
    );

    showToast(
      `${targetMembers.length}명 ${formatKoreanYearMonth(month)} 회비 일괄 납부(${formatKRW(
        targetMembers.length * amount
      )}) 및 회계장부 연동 완료`
    );
  };

  const handleCancelDues = (payment: DuesPayment) => {
    setDuesPayments((prev) => prev.filter((p) => p.id !== payment.id));
    if (payment.transactionId) {
      setTransactions((prev) => prev.filter((t) => t.id !== payment.transactionId));
      syncAccountingSilent({ type: 'Transactions', action: 'delete', id: payment.transactionId, row: [] });
    }
    syncAccountingSilent({ type: 'Dues', action: 'delete', id: payment.id, row: [] });
    showToast(`${payment.memberName}님 ${formatKoreanYearMonth(payment.month)} 회비 납부 취소 완료`);
  };

  const handleSaveTransaction = (tx: AccountingTransaction, isEdit: boolean) => {
    setTransactions((prev) =>
      isEdit ? prev.map((item) => (item.id === tx.id ? tx : item)) : [...prev, tx]
    );
    if (isEdit && tx.linkedMemberId) {
      setDuesPayments((prev) =>
        prev.map((d) =>
          d.transactionId === tx.id
            ? { ...d, date: tx.date, amount: tx.amount, paymentMethod: tx.paymentMethod, memo: tx.memo }
            : d
        )
      );
    }
    syncAccountingSilent({
      type: 'Transactions',
      action: isEdit ? 'update' : 'add',
      id: tx.id,
      row: transactionToRow(tx),
    });
    showToast(isEdit ? `결의서(${tx.voucherNo}) 수정 완료` : `결의서(${tx.voucherNo}) 등록 및 장부 반영 완료`);
  };

  const handleDeleteTransaction = (tx: AccountingTransaction) => {
    setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
    syncAccountingSilent({ type: 'Transactions', action: 'delete', id: tx.id, row: [] });
    if (tx.linkedMemberId) {
      const linked = duesPayments.filter((d) => d.transactionId === tx.id);
      setDuesPayments((prev) => prev.filter((d) => d.transactionId !== tx.id));
      linked.forEach((d) =>
        syncAccountingSilent({ type: 'Dues', action: 'delete', id: d.id, row: [] })
      );
    }
    showToast(`결의서(${tx.voucherNo}) 삭제 완료`);
  };

  const handleToggleApproveTransaction = (tx: AccountingTransaction) => {
    const nextStatus = tx.status === 'approved' ? 'draft' : 'approved';
    const updated: AccountingTransaction = { ...tx, status: nextStatus };
    setTransactions((prev) => prev.map((item) => (item.id === tx.id ? updated : item)));
    syncAccountingSilent({
      type: 'Transactions',
      action: 'update',
      id: updated.id,
      row: transactionToRow(updated),
    });
    showToast(nextStatus === 'approved' ? `결의서(${tx.voucherNo}) 결재 완료` : `결의서(${tx.voucherNo}) 결재 취소`);
  };

  const handleSaveAccountingSettings = (nextSettings: AccountingSettings) => {
    setAccountingSettings(nextSettings);
    syncAccountingSilent({
      type: 'AccountingSettings',
      action: 'update',
      id: 'default',
      row: [
        'default',
        nextSettings.openingBalance,
        nextSettings.defaultDuesAmount,
        nextSettings.clubName,
        nextSettings.defaultDrafter,
        nextSettings.defaultApprover,
        nextSettings.bankInfo,
        nextSettings.updatedAt || new Date().toISOString(),
        JSON.stringify(nextSettings.authorizedUsers || []),
      ],
    });
    showToast('회계 설정이 저장되었습니다.');
  };

  const memberStatusCounts = useMemo(() => {
    const counts = { active: 0, paused: 0, withdrawn: 0, all: members.length };
    members.forEach((m) => {
      const st = normalizeMemberStatus(m.status);
      counts[st] += 1;
    });
    return counts;
  }, [members]);

  const statusFilteredMembers = useMemo(() => {
    if (memberStatusFilter === 'all') return members;
    return members.filter((m) => normalizeMemberStatus(m.status) === memberStatusFilter);
  }, [members, memberStatusFilter]);

  const positionCounts = useMemo(() => {
    const counts = { all: statusFilteredMembers.length, [Position.FW]: 0, [Position.MF]: 0, [Position.DF]: 0, [Position.GK]: 0 };
    statusFilteredMembers.forEach(m => {
      if (m.position && m.position in counts) {
        counts[m.position as Position] += 1;
      }
    });
    return counts;
  }, [statusFilteredMembers]);

  const filteredMembers = useMemo(() => {
    let result = statusFilteredMembers;
    if (memberPositionFilter !== 'all') {
      result = result.filter(m => m.position === memberPositionFilter);
    }
    if (!memberSearch.trim()) return result;
    const q = memberSearch.trim().toLowerCase();
    return result.filter(m => m.name.toLowerCase().includes(q) || m.phone.includes(q));
  }, [statusFilteredMembers, memberSearch, memberPositionFilter]);

  const activeTacticsMembers = useMemo(
    () => members.filter((m) => normalizeMemberStatus(m.status) !== 'withdrawn'),
    [members]
  );

  const handleSaveMatch = () => {
    if (!newMatch.teamA?.length || !newMatch.teamB?.length) {
      setMatchFormError('두 팀 모두 선수를 최소 1명 이상 선택해주세요.');
      return;
    }
    setMatchFormError(null);
    const isEdit = !!editingMatchId;
    const matchId = editingMatchId || Date.now().toString();
    const teamAIds = newMatch.teamA || [];
    const teamBIds = newMatch.teamB || [];
    const recordsWithIds = (newMatch.records || []).map(r => ({
      memberId: String(r.memberId),
      name: members.find(m => m.id === r.memberId)?.name || '',
      goals: r.goals, assists: r.assists, ownGoals: r.ownGoals || 0, isMvp: r.isMvp
    }));
    
    const photoData = String(newMatch.photo || '');

    const payload = {
      type: 'Matches', 
      action: isEdit ? 'update' : 'add', 
      id: matchId,
      row: [
        matchId, 
        newMatch.date, 
        JSON.stringify(teamAIds), 
        JSON.stringify(teamBIds), 
        newMatch.scoreA, 
        newMatch.scoreB, 
        JSON.stringify(recordsWithIds), 
        photoData, 
        newMatch.category, 
        newMatch.venue, 
        newMatch.memo || ''
      ]
    };
    
    syncToSheet(payload);
    setShowMatchForm(false); 
    setEditingMatchId(null);
    setNewMatch({ 
      date: getKSTDateString(), 
      category: '매일매일', 
      venue: '대천초등', 
      teamA: [], 
      teamB: [], 
      scoreA: 0, 
      scoreB: 0, 
      records: [], 
      photo: '', 
      memo: '' 
    });
  };

  const handleSaveMember = () => {
    if (!editingMember?.name?.trim() || !editingMember?.phone?.trim()) {
      setMemberFormError('이름과 전화번호를 입력해주세요.');
      return;
    }
    setMemberFormError(null);
    const isNew = !editingMember.id;
    const memberId = editingMember.id || `mem-${Date.now()}`;
    const status = normalizeMemberStatus(editingMember.status);
    const statusDate =
      status === 'active'
        ? ''
        : (editingMember.statusDate || getKSTDateString());
    const statusMemo =
      status === 'active' ? '' : (editingMember.statusMemo || '').trim();

    const updatedMember: Member = {
      id: memberId,
      name: editingMember.name.trim(),
      phone: editingMember.phone.trim(),
      position: editingMember.position || Position.MF,
      photo: editingMember.photo || '',
      clubRole: editingMember.clubRole || ClubRole.MEMBER,
      status,
      statusDate,
      statusMemo,
    };

    // 즉시 화면 상태 반영
    setMembers((prev) =>
      isNew
        ? [...prev, updatedMember]
        : prev.map((m) => (m.id === memberId ? updatedMember : m))
    );

    const row = [
      updatedMember.id,
      updatedMember.name,
      updatedMember.phone,
      updatedMember.position,
      updatedMember.photo || '',
      updatedMember.clubRole,
      updatedMember.status || 'active',
      updatedMember.statusDate || '',
      updatedMember.statusMemo || '',
    ];
    syncToSheet({ type: 'Members', action: isNew ? 'add' : 'update', id: memberId, row });

    // 탈퇴회원 처리 시 회계 접근 권한이 있던 회원이면 자동 해제
    if (status === 'withdrawn') {
      const currentAuthUsers = accountingSettings.authorizedUsers || [];
      if (currentAuthUsers.some((au) => au.memberId === memberId)) {
        const nextSettings: AccountingSettings = {
          ...accountingSettings,
          authorizedUsers: currentAuthUsers.filter((au) => au.memberId !== memberId),
          updatedAt: new Date().toISOString(),
        };
        handleSaveAccountingSettings(nextSettings);
        if (accountingUser && accountingUser.memberId === memberId) {
          setAccountingUser(null);
          if (activeTab === 'accounting' || activeTab === 'members') {
            setActiveTab('dashboard');
          }
        }
        showToast(`${updatedMember.name}님이 탈퇴회원으로 처리되어 회계 접근 권한이 자동 해제되었습니다.`);
      } else {
        showToast(`${updatedMember.name}님이 탈퇴회원으로 처리되었습니다. 과거 기록은 유지됩니다.`);
      }
    } else if (status === 'paused') {
      showToast(`${updatedMember.name}님이 준회원으로 변경되었습니다. (회비 납부 의무 제외)`);
    } else {
      showToast(isNew ? `${updatedMember.name}님이 정회원으로 등록되었습니다.` : `${updatedMember.name}님 정보가 저장되었습니다.`);
    }

    setShowMemberForm(false);
    setEditingMember(null);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 600; 
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;

        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        const base64String = canvas.toDataURL('image/jpeg', 0.6);
        setNewMatch(prev => ({ ...prev, photo: base64String }));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleMemberPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const SIZE = 400;
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, SIZE, SIZE);
        
        const base64String = canvas.toDataURL('image/jpeg', 0.8);
        setEditingMember(prev => ({ ...prev, photo: base64String }));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const renderPlayerRecordInput = (id: string, teamColor: 'blue' | 'red') => {
    const m = members.find(member => member.id === id);
    if (!m) return null;
    const record = newMatch.records?.find(r => r.memberId === id) || { memberId: id, goals: 0, assists: 0, ownGoals: 0, isMvp: false };
    const bgColor = teamColor === 'blue' ? 'bg-blue-50/50' : 'bg-red-50/50';
    const borderColor = teamColor === 'blue' ? 'border-blue-100' : 'border-red-100';
    const textColor = teamColor === 'blue' ? 'text-blue-900' : 'text-red-900';
    return (
      <div key={id} className={`flex items-center gap-2 p-3 rounded-xl border ${bgColor} ${borderColor} shadow-sm transition-all`}>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <MemberAvatar src={m.photo} name={m.name} className="w-7 h-7 rounded-full border border-white/50" />
          <span className={`text-xs font-bold truncate ${textColor}`}>{m.name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="relative">
            <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[7px] font-black text-gray-400">G</span>
            <input type="number" className="w-12 p-1.5 bg-white border border-gray-100 rounded-lg text-center text-xs font-bold outline-none" value={record.goals} onChange={(e) => {
              const other = (newMatch.records || []).filter(r => r.memberId !== id);
              setNewMatch({ ...newMatch, records: [...other, { ...record, goals: parseInt(e.target.value) || 0 }] });
            }} />
          </div>
          <div className="relative">
            <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[7px] font-black text-gray-400">A</span>
            <input type="number" className="w-12 p-1.5 bg-white border border-gray-100 rounded-lg text-center text-xs font-bold outline-none" value={record.assists} onChange={(e) => {
              const other = (newMatch.records || []).filter(r => r.memberId !== id);
              setNewMatch({ ...newMatch, records: [...other, { ...record, assists: parseInt(e.target.value) || 0 }] });
            }} />
          </div>
          <div className="relative">
            <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[7px] font-black text-red-400">OG</span>
            <input type="number" className="w-12 p-1.5 bg-white border border-red-100 rounded-lg text-center text-xs font-bold outline-none text-red-600" value={record.ownGoals || 0} onChange={(e) => {
              const other = (newMatch.records || []).filter(r => r.memberId !== id);
              setNewMatch({ ...newMatch, records: [...other, { ...record, ownGoals: parseInt(e.target.value) || 0 }] });
            }} />
          </div>
          <button onClick={() => {
            const other = (newMatch.records || []).map(r => ({ ...r, isMvp: false }));
            setNewMatch({ ...newMatch, records: [...other.filter(r => r.memberId !== id), { ...record, isMvp: !record.isMvp }] });
          }} className={`p-1.5 px-2.5 rounded-lg text-[9px] font-black transition-all ${record.isMvp ? 'bg-yellow-400 text-white' : 'bg-white text-gray-300'}`}>MVP</button>
        </div>
      </div>
    );
  };

  const MatchDetailModal = ({ match, onClose }: { match: Match, onClose: () => void }) => {
    const mvp = match.records.find(r => r.isMvp);
    const mvpMember = mvp ? members.find(m => m.id === mvp.memberId) : null;

    const teamAScorers = match.records.filter(r => match.teamA.includes(r.memberId) && r.goals > 0).sort((a,b) => b.goals - a.goals);
    const teamAAssists = match.records.filter(r => match.teamA.includes(r.memberId) && r.assists > 0).sort((a,b) => b.assists - a.assists);
    const teamAOwnGoals = match.records.filter(r => match.teamA.includes(r.memberId) && r.ownGoals > 0).sort((a,b) => b.ownGoals - a.ownGoals);
    const teamBScorers = match.records.filter(r => match.teamB.includes(r.memberId) && r.goals > 0).sort((a,b) => b.goals - a.goals);
    const teamBAssists = match.records.filter(r => match.teamB.includes(r.memberId) && r.assists > 0).sort((a,b) => b.assists - a.assists);
    const teamBOwnGoals = match.records.filter(r => match.teamB.includes(r.memberId) && r.ownGoals > 0).sort((a,b) => b.ownGoals - a.ownGoals);

    const outcomeText = match.scoreA > match.scoreB ? '봉팀 승' : match.scoreB > match.scoreA ? '학팀 승' : '무승부';

    return (
      <div className="fixed inset-0 bg-black/60 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-6 backdrop-blur-sm">
        <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
          <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 sm:hidden" />
          <div className="p-4 sm:p-5 flex justify-between items-center border-b border-slate-100">
            <div className="flex items-center gap-2"><Trophy className="w-5 h-5 text-amber-500" /><h3 className="text-lg font-bold text-[#073763]">경기 상세 리포트</h3></div>
            <button onClick={onClose} className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 transition-colors" aria-label="닫기"><X className="w-5 h-5"/></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="club-hero-surface rounded-2xl p-6 text-white text-center relative overflow-hidden">
              <div className="text-xs font-semibold text-white/75 mb-3 tabular-nums">
                {formatKoreanDate(match.date)} · {match.category} · {match.venue}
              </div>
              <div className="flex justify-around items-center">
                <div className="text-center min-w-[72px]">
                  <div className="text-4xl sm:text-5xl font-black text-blue-300 tabular-nums leading-none">{match.scoreA}</div>
                  <div className="text-xs font-bold mt-2 text-white/85">봉팀</div>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-xs font-bold text-white/40 tracking-widest">VS</span>
                  <span className="text-[11px] font-bold text-white/80 bg-white/10 border border-white/15 rounded-lg px-2.5 py-0.5">{outcomeText}</span>
                </div>
                <div className="text-center min-w-[72px]">
                  <div className="text-4xl sm:text-5xl font-black text-red-300 tabular-nums leading-none">{match.scoreB}</div>
                  <div className="text-xs font-bold mt-2 text-white/85">학팀</div>
                </div>
              </div>
            </div>

            {match.photo && (
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100">
                <img src={match.photo} alt="경기 사진" referrerPolicy="no-referrer" className="w-full max-h-80 object-cover" />
              </div>
            )}

            {match.memo && (
              <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100">
                <h4 className="text-[11px] font-black text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                  <FileText className="w-3 h-3" /> 경기 메모
                </h4>
                <p className="text-xs font-medium text-gray-700 leading-relaxed whitespace-pre-wrap">{match.memo}</p>
              </div>
            )}

            <div className="bg-gray-50 rounded-2xl p-5 border border-gray-100 space-y-4">
               <h4 className="text-[11px] font-black text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                 <Swords className="w-3 h-3" /> 주요 경기 기록
               </h4>
               
               <div className="grid grid-cols-2 gap-6">
                 <div className="space-y-3">
                   <div className="text-[10px] font-black text-blue-600">BONG HIGHLIGHTS</div>
                   <div className="space-y-2">
                     {teamAScorers.map(r => (
                       <div key={r.memberId} className="flex items-center gap-2">
                         <Target className="w-3 h-3 text-blue-500" />
                         <span className="text-xs font-bold">{members.find(m => m.id === r.memberId)?.name}</span>
                         <span className="text-[10px] font-black text-blue-700 bg-blue-100 px-1.5 rounded-md">{r.goals}골</span>
                       </div>
                     ))}
                     {teamAAssists.map(r => (
                       <div key={r.memberId} className="flex items-center gap-2">
                         <Footprints className="w-3 h-3 text-emerald-500" />
                         <span className="text-xs font-medium text-gray-600">{members.find(m => m.id === r.memberId)?.name}</span>
                         <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-1.5 rounded-md">{r.assists}도움</span>
                       </div>
                     ))}
                     {teamAOwnGoals.map(r => (
                       <div key={r.memberId} className="flex items-center gap-2">
                         <AlertCircle className="w-3 h-3 text-red-500" />
                         <span className="text-xs font-medium text-gray-600">{members.find(m => m.id === r.memberId)?.name}</span>
                         <span className="text-[10px] font-black text-red-700 bg-red-100 px-1.5 rounded-md">{r.ownGoals}자책골</span>
                       </div>
                     ))}
                     {teamAScorers.length === 0 && teamAAssists.length === 0 && teamAOwnGoals.length === 0 && <div className="text-[10px] text-gray-400 italic">기록 없음</div>}
                   </div>
                 </div>

                 <div className="space-y-3">
                   <div className="text-[10px] font-black text-red-600">HAK HIGHLIGHTS</div>
                   <div className="space-y-2">
                     {teamBScorers.map(r => (
                       <div key={r.memberId} className="flex items-center gap-2">
                         <Target className="w-3 h-3 text-red-500" />
                         <span className="text-xs font-bold">{members.find(m => m.id === r.memberId)?.name}</span>
                         <span className="text-[10px] font-black text-red-700 bg-red-100 px-1.5 rounded-md">{r.goals}골</span>
                       </div>
                     ))}
                     {teamBAssists.map(r => (
                       <div key={r.memberId} className="flex items-center gap-2">
                         <Footprints className="w-3 h-3 text-emerald-500" />
                         <span className="text-xs font-medium text-gray-600">{members.find(m => m.id === r.memberId)?.name}</span>
                         <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-1.5 rounded-md">{r.assists}도움</span>
                       </div>
                     ))}
                     {teamBOwnGoals.map(r => (
                       <div key={r.memberId} className="flex items-center gap-2">
                         <AlertCircle className="w-3 h-3 text-red-500" />
                         <span className="text-xs font-medium text-gray-600">{members.find(m => m.id === r.memberId)?.name}</span>
                         <span className="text-[10px] font-black text-red-700 bg-red-100 px-1.5 rounded-md">{r.ownGoals}자책골</span>
                       </div>
                     ))}
                     {teamBScorers.length === 0 && teamBAssists.length === 0 && teamBOwnGoals.length === 0 && <div className="text-[10px] text-gray-400 italic">기록 없음</div>}
                   </div>
                 </div>
               </div>
            </div>

            {mvpMember && (
              <div className="bg-yellow-50 border border-yellow-100 rounded-2xl p-4 flex items-center gap-4">
                <div className="bg-yellow-400 p-2 rounded-xl text-white"><Award className="w-8 h-8" /></div>
                <div><div className="text-[10px] font-black text-yellow-600 uppercase">Match MVP</div><div className="text-lg font-black text-yellow-900">{mvpMember.name}</div></div>
              </div>
            )}
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-3">
                <div className="text-xs font-black text-blue-600 px-1 border-b pb-2 flex justify-between">
                  <span>BONG TEAM</span>
                  <span className="text-[10px] opacity-60">{match.teamA.length}명</span>
                </div>
                {match.teamA.map(id => {
                  const m = members.find(mem => mem.id === id);
                  const record = match.records.find(r => r.memberId === id);
                  return m ? (
                    <div key={id} className="flex items-center justify-between p-2.5 bg-blue-50/50 rounded-xl border border-blue-100 text-xs font-bold">
                      <div className="flex items-center gap-2 min-w-0">
                        <MemberAvatar src={m.photo} name={m.name} className="w-6 h-6 rounded-full" />
                        <span className="truncate">{m.name}</span>
                      </div>
                      <div className="flex gap-1.5 flex-shrink-0 tabular-nums">
                        {record?.goals ? <span className="text-blue-600">{record.goals}G</span> : null}
                        {record?.assists ? <span className="text-emerald-600">{record.assists}A</span> : null}
                      </div>
                    </div>
                  ) : null;
                })}
              </div>
              <div className="space-y-3">
                <div className="text-xs font-black text-red-600 px-1 border-b pb-2 flex justify-between">
                  <span>HAK TEAM</span>
                  <span className="text-[11px] opacity-70 tabular-nums">{match.teamB.length}명</span>
                </div>
                {match.teamB.map(id => {
                  const m = members.find(mem => mem.id === id);
                  const record = match.records.find(r => r.memberId === id);
                  return m ? (
                    <div key={id} className="flex items-center justify-between p-2.5 bg-red-50/50 rounded-xl border border-red-100 text-xs font-bold">
                      <div className="flex items-center gap-2 min-w-0">
                        <MemberAvatar src={m.photo} name={m.name} className="w-6 h-6 rounded-full" />
                        <span className="truncate">{m.name}</span>
                      </div>
                      <div className="flex gap-1.5 flex-shrink-0 tabular-nums">
                        {record?.goals ? <span className="text-red-600">{record.goals}G</span> : null}
                        {record?.assists ? <span className="text-emerald-600">{record.assists}A</span> : null}
                      </div>
                    </div>
                  ) : null;
                })}
              </div>
            </div>
          </div>
          <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50"><button onClick={onClose} className="w-full min-h-[48px] bg-[#073763] text-white py-3 rounded-2xl font-bold hover:bg-[#0a4a84] transition-colors">닫기</button></div>
        </div>
      </div>
    );
  };

  const navTabs = [
    { id: 'dashboard', icon: LayoutDashboard, label: '홈' },
    { id: 'matches_list', icon: PlayCircle, label: '경기' },
    { id: 'stats', icon: Trophy, label: '기록' },
    { id: 'members', icon: Users, label: '회원' },
    { id: 'accounting', icon: Wallet, label: '회계' },
  ];

  const handleTabSelect = (tabId: string) => {
    if (tabId === 'accounting' || tabId === 'members') {
      if (isAuthorized || accountingUser) {
        setActiveTab(tabId);
      } else {
        setAuthTargetTab(tabId);
        setShowAccountingAuthModal(true);
      }
    } else {
      setActiveTab(tabId);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#f4f6f9] relative pb-24 md:pb-10">
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-24 md:bottom-6 right-4 left-4 md:left-auto z-[95] bg-[#041e38] border border-white/10 text-white px-4 py-3 rounded-2xl shadow-xl text-xs sm:text-sm font-bold flex items-center gap-2 max-w-md ml-auto no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {loading && (
        <div className="fixed inset-0 bg-white/60 backdrop-blur-[1px] z-[100] flex items-center justify-center no-print">
          <div className="bg-white p-4 rounded-2xl shadow-xl flex items-center gap-3 border border-slate-200">
            <Loader2 className="w-5 h-5 animate-spin text-[#073763]" />
            <span className="font-bold text-sm text-[#073763]">데이터 동기화 중...</span>
          </div>
        </div>
      )}

      <header className="bg-[#073763] text-white sticky top-0 z-40 border-b border-white/10 safe-pt safe-px no-print">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 focus:outline-none group min-w-0"
          >
            <img
              src="/crest.png"
              alt="봉학축구회 F.C BongHak 엠블럼"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain drop-shadow-sm shrink-0 group-hover:scale-105 transition-transform"
            />
            <span className="flex flex-col items-start leading-none min-w-0">
              <span className="text-sm sm:text-base font-extrabold tracking-tight text-white">F.C BongHak</span>
              <span className="hidden sm:block text-[10px] font-medium text-white/75 mt-0.5 tracking-wide">봉학축구회</span>
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1 h-full">
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabSelect(tab.id)}
                  className={`relative h-full px-4 text-sm font-bold whitespace-nowrap shrink-0 transition-colors flex items-center ${
                    isActive
                      ? 'text-white'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {isActive && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2.5px] bg-white rounded-t-full" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton onOpenGuide={() => setShowPWAGuideModal(true)} />
            {(isAuthorized || accountingUser) && (
              <button
                onClick={() => {
                  setAccountingUser(null);
                  setIsAuthorized(false);
                  if (activeTab === 'accounting' || activeTab === 'members') {
                    setActiveTab('dashboard');
                  }
                  showToast('로그아웃(잠금)되었습니다.');
                }}
                aria-label="로그아웃"
                title="로그아웃 / 잠금"
                className="min-w-[38px] min-h-[38px] px-2 sm:px-2.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl transition-colors flex items-center justify-center gap-1 shrink-0 text-white"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">잠금</span>
              </button>
            )}
            <button
              onClick={() => void handleAppRefresh(false)}
              aria-label="새로고침"
              title="최신 데이터·버전 확인"
              className="min-w-[38px] min-h-[38px] p-2 hover:bg-white/15 rounded-xl transition-colors flex items-center justify-center shrink-0 text-white"
            >
              <RefreshCw className={`w-4 h-4 sm:w-5 sm:h-5 ${loading || isPullRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <PullToRefresh onRefresh={() => handleAppRefresh(true)} isRefreshing={isPullRefreshing} />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 safe-px">
        <KakaoInAppBanner onOpenGuide={() => setShowPWAGuideModal(true)} />

        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            <div className="lg:col-span-7 flex flex-col gap-5 sm:gap-6">
              {/* 라이벌전 히어로 스코어보드 */}
              <div className="club-hero-surface rounded-2xl sm:rounded-3xl p-5 sm:p-7 text-white relative overflow-hidden border border-[#0a4a84]/40">
                <div className="absolute -bottom-6 -right-4 opacity-[0.14] pointer-events-none select-none">
                  <img src="/crest.png" alt="" aria-hidden="true" className="w-40 h-40 sm:w-48 sm:h-48 object-contain" />
                </div>

                <div className="relative z-10 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-white/60 tracking-wide">봉팀 vs 학팀 라이벌전</div>
                      <h2 className="text-lg sm:text-2xl font-extrabold mt-0.5 tracking-tight">봉팀 vs 학팀 통산 전적</h2>
                    </div>
                    <span className="text-xs font-bold text-white/90 bg-white/10 border border-white/15 rounded-lg px-2.5 py-1 whitespace-nowrap shrink-0">
                      {teamTotalStats.winsA > teamTotalStats.winsB
                        ? '봉팀 우세'
                        : teamTotalStats.winsB > teamTotalStats.winsA
                        ? '학팀 우세'
                        : '팽팽한 균형'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center px-2 sm:px-8 py-1">
                    <div className="flex flex-col items-center">
                      <div className="text-[11px] font-bold text-blue-300 mb-1">봉팀</div>
                      <div className="text-4xl sm:text-6xl font-black text-white tabular-nums leading-none">{teamTotalStats.winsA}</div>
                      <div className="text-[11px] font-medium text-white/60 mt-1.5 tabular-nums">승 · {teamTotalStats.pctA}%</div>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <div className="text-[11px] font-semibold text-white/45 tracking-widest">VS</div>
                      <div className="px-3.5 py-1.5 bg-white/10 rounded-xl border border-white/15">
                        <span className="text-xs sm:text-sm font-bold tabular-nums">{teamTotalStats.draws} 무승부</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      <div className="text-[11px] font-bold text-red-300 mb-1">학팀</div>
                      <div className="text-4xl sm:text-6xl font-black text-white tabular-nums leading-none">{teamTotalStats.winsB}</div>
                      <div className="text-[11px] font-medium text-white/60 mt-1.5 tabular-nums">승 · {teamTotalStats.pctB}%</div>
                    </div>
                  </div>

                  {/* 통산 승률 비율 바 */}
                  <div className="space-y-2 pt-1">
                    <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden flex">
                      {teamTotalStats.total > 0 ? (
                        <>
                          <div
                            className="h-full bg-[#3b82f6] transition-all duration-500"
                            style={{ width: `${teamTotalStats.pctA}%` }}
                          />
                          <div
                            className="h-full bg-white/35 transition-all duration-500"
                            style={{ width: `${teamTotalStats.pctD}%` }}
                          />
                          <div
                            className="h-full bg-[#ef4444] transition-all duration-500"
                            style={{ width: `${teamTotalStats.pctB}%` }}
                          />
                        </>
                      ) : (
                        <div className="h-full w-full bg-white/10" />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-white/65 tabular-nums">
                      <span>봉팀 {teamTotalStats.pctA}%</span>
                      <span>총 {teamTotalStats.total}경기 (무 {teamTotalStats.pctD}%)</span>
                      <span>학팀 {teamTotalStats.pctB}%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 클럽 핵심 요약 4단 스트립 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">총 경기 수</div>
                  <div className="text-xl font-black text-[#073763] mt-1 leading-tight">{teamTotalStats.total}<span className="text-xs font-bold text-slate-400 ml-0.5">경기</span></div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3.5">
                  <div className="text-[11px] font-semibold text-slate-500">정회원</div>
                  <div className="text-xl font-black text-[#073763] mt-1 leading-tight">{memberStatusCounts.active}<span className="text-xs font-bold text-slate-400 ml-0.5">명</span></div>
                </div>
                <button
                  type="button"
                  onClick={() => { setStatsSort('goals'); setStatsYear('all'); setActiveTab('stats'); }}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-blue-300 px-4 py-3.5 text-left transition-colors"
                >
                  <div className="text-[11px] font-semibold text-slate-500">득점 1위</div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1 truncate">
                    {clubLeaders.topScorer ? clubLeaders.topScorer.name : '-'}
                  </div>
                  <div className="text-[11px] font-bold text-blue-600 mt-0.5">
                    {clubLeaders.topScorer ? `${clubLeaders.topScorer.goals}골` : '기록 없음'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => { setStatsSort('mvp'); setStatsYear('all'); setActiveTab('stats'); }}
                  className="bg-white rounded-2xl border border-slate-200 hover:border-amber-300 px-4 py-3.5 text-left transition-colors"
                >
                  <div className="text-[11px] font-semibold text-slate-500">MVP 1위</div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1 truncate">
                    {clubLeaders.topMvp ? clubLeaders.topMvp.name : '-'}
                  </div>
                  <div className="text-[11px] font-bold text-amber-600 mt-0.5">
                    {clubLeaders.topMvp ? `${clubLeaders.topMvp.mvp}회` : '기록 없음'}
                  </div>
                </button>
              </div>

              {/* 최근 경기 결과 */}
              <div className="flex-1 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 text-[#073763]">
                    <PlayCircle className="w-5 h-5" /> 최근 경기 결과
                  </h2>
                  {sortedMatches.length > 0 && (
                    <button
                      onClick={() => setActiveTab('matches_list')}
                      className="text-xs font-bold text-slate-500 hover:text-[#073763] min-h-[36px] px-2 flex items-center gap-0.5 transition-colors"
                    >
                      전체 보기 <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 flex-1">
                  {sortedMatches.slice(0, 2).map(m => {
                    const outcome = m.scoreA > m.scoreB ? '봉팀 승' : m.scoreB > m.scoreA ? '학팀 승' : '무승부';
                    const outcomeColor = m.scoreA > m.scoreB ? 'text-[#2563eb]' : m.scoreB > m.scoreA ? 'text-[#dc2626]' : 'text-slate-500';
                    return (
                      <div key={m.id} className="p-4 rounded-2xl bg-[#f8fafc] border border-slate-200 hover:border-[#073763]/30 flex flex-col justify-between gap-3.5 transition-colors">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 font-semibold">
                          <span className="tabular-nums truncate">{formatKoreanDate(m.date)}</span>
                          <span className={`font-bold whitespace-nowrap shrink-0 ${outcomeColor}`}>{outcome}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 -mt-2 truncate">{m.category} · {m.venue}</div>
                        <div className="flex justify-around items-center py-1">
                          <div className="text-center min-w-[52px]">
                            <div className="text-[11px] font-bold text-[#2563eb] mb-0.5">봉팀</div>
                            <div className="text-3xl font-black text-slate-900 tabular-nums leading-none">{m.scoreA}</div>
                          </div>
                          <div className="font-bold text-slate-300 text-xs tracking-widest">VS</div>
                          <div className="text-center min-w-[52px]">
                            <div className="text-[11px] font-bold text-[#dc2626] mb-0.5">학팀</div>
                            <div className="text-3xl font-black text-slate-900 tabular-nums leading-none">{m.scoreB}</div>
                          </div>
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => setSelectedMatchDetail(m)}
                            className="flex-1 min-h-[38px] py-1.5 bg-white border border-slate-200 text-xs font-bold rounded-xl text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors"
                          >
                            상세보기
                          </button>
                          <button
                            onClick={() => {
                              if (checkAuth('action', 'edit_match')) {
                                setMatchFormError(null);
                                setNewMatch({ ...m });
                                setEditingMatchId(m.id);
                                setShowMatchForm(true);
                              }
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 bg-white border border-slate-200 text-[#073763] text-xs font-bold rounded-xl hover:bg-[#073763]/5 hover:border-[#073763]/30 transition-colors"
                          >
                            수정
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {sortedMatches.length === 0 && (
                    <div className="sm:col-span-2 text-center py-10 text-slate-400 text-sm font-medium">
                      기록된 경기가 없습니다.
                    </div>
                  )}
                </div>

                <button
                  onClick={() => {
                    setMatchFormError(null);
                    setNewMatch({ date: getKSTDateString(), category: '매일매일', venue: '대천초등', teamA: [], teamB: [], scoreA: 0, scoreB: 0, records: [], photo: '', memo: '' });
                    setEditingMatchId(null);
                    setShowMatchForm(true);
                  }}
                  className="w-full mt-4 min-h-[48px] bg-[#dc2626] hover:bg-[#b91c1c] active:scale-[0.99] text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all"
                >
                  <Plus className="w-4 h-4 stroke-[2.5px]" />
                  <span>새 경기 기록하기</span>
                </button>
              </div>

              {/* 클럽 공식 채널 바로가기 (네이버 밴드 · 유튜브) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href="https://www.band.us/band/2383933/post"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group bg-white rounded-2xl border border-slate-200 hover:border-[#00C73C]/55 hover:bg-[#00C73C]/[0.03] px-4 py-3.5 flex items-center gap-3.5 transition-all active:scale-[0.99]"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#00C73C] text-white flex items-center justify-center shrink-0 shadow-sm">
                    <span className="text-[22px] font-black leading-none -mt-0.5 select-none" aria-hidden="true">
                      b
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#00992d] transition-colors truncate">
                      네이버 밴드
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                      공지 · 모임 · 사진첩 바로가기
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-[#00992d] transition-colors shrink-0" />
                </a>

                <a
                  href="https://www.youtube.com/@하루를리드하는남자들"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group bg-white rounded-2xl border border-slate-200 hover:border-[#FF0000]/45 hover:bg-[#FF0000]/[0.03] px-4 py-3.5 flex items-center gap-3.5 transition-all active:scale-[0.99]"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#FF0000] text-white flex items-center justify-center shrink-0 shadow-sm">
                    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true" fill="currentColor">
                      <path d="M9.5 7.2l8 4.8-8 4.8V7.2z" />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-slate-900 group-hover:text-[#cc0000] transition-colors truncate">
                      유튜브 채널
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                      하루를리드하는남자들
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-[#cc0000] transition-colors shrink-0" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <TacticsBoard members={activeTacticsMembers} />
            </div>
          </div>
        )}

        {activeTab === 'matches_list' && (
          <div className="space-y-4 sm:space-y-5">
            <div className="flex justify-between items-end gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#073763] tracking-tight">모든 경기</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">총 {sortedMatches.length}경기 · 봉팀 {teamTotalStats.winsA}승 {teamTotalStats.draws}무 {teamTotalStats.winsB}패</p>
              </div>
              <button
                onClick={() => {
                  setMatchFormError(null);
                  setNewMatch({ date: getKSTDateString(), category: '매일매일', venue: '대천초등', teamA: [], teamB: [], scoreA: 0, scoreB: 0, records: [], photo: '', memo: '' });
                  setEditingMatchId(null);
                  setShowMatchForm(true);
                }}
                className="min-h-[42px] px-4 py-2 bg-[#073763] hover:bg-[#0a4a84] text-white rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>경기 추가</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {sortedMatches.map(m => {
                const outcome = m.scoreA > m.scoreB ? '봉팀 승' : m.scoreB > m.scoreA ? '학팀 승' : '무승부';
                const outcomeColor = m.scoreA > m.scoreB ? 'text-[#2563eb]' : m.scoreB > m.scoreA ? 'text-[#dc2626]' : 'text-slate-500';
                return (
                  <div key={m.id} className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 hover:border-[#073763]/35 transition-colors flex flex-col justify-between gap-4">
                    <div onClick={() => setSelectedMatchDetail(m)} className="flex items-center gap-3.5 cursor-pointer group">
                      <div className="flex-shrink-0 w-14 py-2 bg-[#073763]/[0.05] border border-[#073763]/10 rounded-xl flex flex-col items-center justify-center tabular-nums">
                        <span className="text-[11px] font-bold text-[#073763]/80 leading-none mb-1">{m.date.split('-')[1]}월</span>
                        <span className="text-lg font-black text-[#073763] leading-none">{m.date.split('-')[2]}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                          <span className="font-medium text-slate-500 truncate">{m.date.split('-')[0]} · {m.category} · {m.venue}</span>
                          <span className={`font-bold shrink-0 ${outcomeColor}`}>{outcome}</span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="text-base font-extrabold text-slate-900"><span className="text-xs font-bold text-[#2563eb] mr-1">봉팀</span>{m.scoreA}</span>
                          <span className="text-xs font-bold text-slate-300">VS</span>
                          <span className="text-base font-extrabold text-slate-900"><span className="text-xs font-bold text-[#dc2626] mr-1">학팀</span>{m.scoreB}</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#073763] transition-colors shrink-0" />
                    </div>
                    <div className="flex gap-2 pt-3 border-t border-slate-100">
                      <button 
                        onClick={() => {
                          if (checkAuth('action', 'edit_match')) {
                            setMatchFormError(null);
                            setNewMatch({ ...m });
                            setEditingMatchId(m.id);
                            setShowMatchForm(true); 
                          }
                        }}
                        className="flex-1 min-h-[38px] py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold rounded-xl text-slate-600 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> 수정
                      </button>
                      <button 
                        onClick={() => setSelectedMatchDetail(m)}
                        className="flex-1 min-h-[38px] py-1.5 bg-[#073763]/[0.06] hover:bg-[#073763]/12 text-xs font-bold rounded-xl text-[#073763] transition-colors"
                      >
                        상세보기
                      </button>
                    </div>
                  </div>
                );
              })}
              {sortedMatches.length === 0 && (
                <div className="md:col-span-2 xl:col-span-3 text-center py-20 text-slate-400 text-sm font-medium bg-white rounded-2xl border border-slate-200">
                  기록된 경기가 없습니다.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'members' && (isAuthorized || accountingUser) && (
          <div className="space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#073763] tracking-tight tabular-nums">
                  회원 명단 ({statusFilteredMembers.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  정회원 {memberStatusCounts.active} · 준회원 {memberStatusCounts.paused} · 탈퇴회원 {memberStatusCounts.withdrawn}
                </p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="이름 또는 전화번호 검색..."
                    className="w-full min-h-[42px] pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#073763]/20 focus:border-[#073763]"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => {
                    setMemberFormError(null);
                    setEditingMember({ position: Position.MF, clubRole: ClubRole.MEMBER, status: 'active' });
                    setShowMemberForm(true);
                  }}
                  className="min-h-[42px] px-4 py-2 bg-[#073763] hover:bg-[#0a4a84] text-white rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>회원 추가</span>
                </button>
              </div>
            </div>

            {/* 회원 구분 필터 + 포지션 필터 */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#073763]/10 rounded-xl w-fit max-w-full overflow-x-auto no-scrollbar tabular-nums">
                {([
                  { id: 'active', label: `정회원 ${memberStatusCounts.active}` },
                  { id: 'paused', label: `준회원 ${memberStatusCounts.paused}` },
                  { id: 'withdrawn', label: `탈퇴회원 ${memberStatusCounts.withdrawn}` },
                  { id: 'all', label: `전체 ${memberStatusCounts.all}` },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMemberStatusFilter(item.id)}
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                      memberStatusFilter === item.id
                        ? 'bg-[#073763] text-white shadow-sm'
                        : 'text-[#073763]/75 hover:text-[#073763]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit max-w-full overflow-x-auto no-scrollbar tabular-nums">
                {[
                  { id: 'all', label: `전체 ${positionCounts.all}` },
                  { id: Position.FW, label: `FW ${positionCounts[Position.FW]}` },
                  { id: Position.MF, label: `MF ${positionCounts[Position.MF]}` },
                  { id: Position.DF, label: `DF ${positionCounts[Position.DF]}` },
                  { id: Position.GK, label: `GK ${positionCounts[Position.GK]}` },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMemberPositionFilter(item.id as 'all' | Position)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                      memberPositionFilter === item.id
                        ? 'bg-white text-[#073763] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
              {filteredMembers.map(m => {
                const st = normalizeMemberStatus(m.status);
                return (
                <div
                  key={m.id}
                  className={`bg-white p-4 rounded-2xl border flex items-center gap-3.5 transition-colors ${
                    st === 'withdrawn'
                      ? 'border-slate-200 opacity-75'
                      : st === 'paused'
                      ? 'border-amber-200 bg-amber-50/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <MemberAvatar src={m.photo} name={m.name} className="w-12 h-12 sm:w-13 sm:h-13 rounded-full shrink-0" iconClassName="w-5 h-5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-slate-900 truncate">{m.name}</span>
                      {st === 'paused' && (
                        <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-md whitespace-nowrap shrink-0">
                          준회원
                        </span>
                      )}
                      {st === 'withdrawn' && (
                        <span className="text-[11px] font-bold text-slate-600 bg-slate-200 px-1.5 py-0.5 rounded-md whitespace-nowrap shrink-0">
                          탈퇴회원
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                      {m.clubRole && m.clubRole !== ClubRole.MEMBER ? `${m.clubRole} · ` : ''}{m.position} · {m.phone}
                    </div>
                    {st !== 'active' && (m.statusDate || m.statusMemo) && (
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                        {m.statusDate ? `${m.statusDate} ` : ''}{m.statusMemo || ''}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    {(isAuthorized || accountingUser) && (
                      <button
                        onClick={() => {
                          setMemberFormError(null);
                          setEditingMember(m);
                          setShowMemberForm(true);
                        }}
                        aria-label={`${m.name} 정보 수정`}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => window.location.href = `sms:${m.phone.replace(/[^\d+-]/g, '')}`}
                      aria-label={`${m.name} 문자 보내기`}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-slate-200 hover:bg-blue-50 hover:border-blue-200 text-[#2563eb] rounded-xl transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => window.location.href = `tel:${m.phone.replace(/[^\d+-]/g, '')}`}
                      aria-label={`${m.name} 전화 걸기`}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-slate-200 hover:bg-[#073763]/5 hover:border-[#073763]/30 text-[#073763] rounded-xl transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                );
              })}
              {filteredMembers.length === 0 && (
                <div className="md:col-span-2 xl:col-span-3 text-center py-16 text-slate-400 text-sm font-medium bg-white rounded-2xl border border-slate-200">
                  검색된 회원이 없습니다.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="space-y-4 sm:space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#073763] tracking-tight">개인 기록 랭킹</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {statsYear === 'all' ? '전체 시즌 누적' : `${statsYear}년 시즌`} · 승률은 무승부 0.5승 기준
                </p>
              </div>
              <div className="relative w-full md:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="이름으로 검색..." 
                  className="w-full min-h-[42px] pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-[#073763]/20 focus:border-[#073763]"
                  value={statsSearch}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto no-scrollbar w-fit max-w-full">
                <button
                  onClick={() => setStatsYear('all')}
                  className={`whitespace-nowrap shrink-0 min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition-all ${
                    statsYear === 'all' 
                      ? 'bg-white text-[#073763] shadow-sm' 
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  전체
                </button>
                {availableYears.map(year => (
                  <button
                    key={year}
                    onClick={() => setStatsYear(year)}
                    className={`whitespace-nowrap shrink-0 min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition-all tabular-nums ${
                      statsYear === year 
                        ? 'bg-white text-[#073763] shadow-sm' 
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {year}년
                  </button>
                ))}
              </div>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {[
                  { id: 'points', label: 'PTS순' },
                  { id: 'winRate', label: '승률순' },
                  { id: 'appearances', label: '출전순' },
                  { id: 'goals', label: '득점순' },
                  { id: 'assists', label: '도움순' },
                  { id: 'ownGoals', label: '자책골순' },
                  { id: 'mvp', label: 'MVP순' }
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setStatsSort(item.id as SortType)}
                    className={`whitespace-nowrap shrink-0 min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-all border ${
                      statsSort === item.id 
                        ? 'bg-[#073763] text-white border-[#073763]' 
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* TOP 3 리더 카드 */}
            {stats.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                {stats.slice(0, 3).map((leader, idx) => {
                  const memberObj = members.find(m => m.id === leader.memberId);
                  const metric = getStatsSortDisplay(leader);
                  const rankBar = idx === 0 ? 'bg-amber-400' : idx === 1 ? 'bg-slate-400' : 'bg-orange-400';
                  const rankText = idx === 0 ? 'text-amber-600' : idx === 1 ? 'text-slate-500' : 'text-orange-600';
                  return (
                    <div
                      key={leader.memberId}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 relative overflow-hidden"
                    >
                      <span className={`absolute top-0 bottom-0 left-0 w-1 ${rankBar}`} />
                      <div className={`text-lg font-black w-5 text-center shrink-0 ${rankText}`}>{idx + 1}</div>
                      <MemberAvatar
                        src={memberObj?.photo}
                        name={leader.name}
                        className="w-11 h-11 rounded-full shrink-0"
                        iconClassName="w-5 h-5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-900 truncate">{leader.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          출전 {leader.appearances} · 승률 {leader.winRate.toFixed(0)}%
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xl font-black text-[#073763] leading-none">{metric.value}</div>
                        <div className="text-[10px] font-bold text-slate-400 mt-1">{metric.label}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="bg-white rounded-2xl overflow-auto max-h-[68vh] border border-slate-200">
              <table className="w-full text-sm min-w-[680px] tabular-nums border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    <th className="p-3 sm:p-3.5 text-left font-bold text-slate-500 whitespace-nowrap w-14">순위</th>
                    <th className="p-3 sm:p-3.5 text-left font-bold text-slate-600 whitespace-nowrap sticky left-0 bg-slate-50 z-20">이름</th>
                    <th className={`p-3 sm:p-3.5 text-center font-bold whitespace-nowrap ${statsSort === 'appearances' ? 'text-[#073763] bg-[#073763]/[0.06]' : 'text-slate-500'}`}>출전</th>
                    <th className={`p-3 sm:p-3.5 text-center font-bold whitespace-nowrap ${statsSort === 'winRate' ? 'text-[#073763] bg-[#073763]/[0.06]' : 'text-slate-500'}`}>승률</th>
                    <th className="p-3 sm:p-3.5 text-center font-bold text-[#2563eb] whitespace-nowrap">봉팀출전</th>
                    <th className="p-3 sm:p-3.5 text-center font-bold text-[#dc2626] whitespace-nowrap">학팀출전</th>
                    <th className={`p-3 sm:p-3.5 text-center font-bold whitespace-nowrap ${statsSort === 'goals' ? 'text-[#073763] bg-[#073763]/[0.06]' : 'text-slate-500'}`}>득점</th>
                    <th className={`p-3 sm:p-3.5 text-center font-bold whitespace-nowrap ${statsSort === 'assists' ? 'text-[#073763] bg-[#073763]/[0.06]' : 'text-slate-500'}`}>도움</th>
                    <th className={`p-3 sm:p-3.5 text-center font-bold whitespace-nowrap ${statsSort === 'ownGoals' ? 'text-[#073763] bg-[#073763]/[0.06]' : 'text-red-500'}`}>자책</th>
                    <th className={`p-3 sm:p-3.5 text-right font-bold whitespace-nowrap ${statsSort === 'mvp' ? 'text-[#073763] bg-[#073763]/[0.06]' : 'text-slate-500'}`}>MVP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.map((s, idx) => (
                    <tr key={s.memberId} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 sm:p-3.5">
                        <span className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-bold ${idx === 0 ? 'bg-amber-400 text-white' : idx === 1 ? 'bg-slate-300 text-slate-800' : idx === 2 ? 'bg-orange-300 text-white' : 'text-slate-400'}`}>
                          {idx + 1}
                        </span>
                      </td>
                      <td className="p-3 sm:p-3.5 font-bold text-slate-900 whitespace-nowrap sticky left-0 bg-white group-hover:bg-slate-50/80 transition-colors">
                        <span>{s.name}</span>
                        {normalizeMemberStatus(members.find((m) => m.id === s.memberId)?.status) === 'paused' && (
                          <span className="ml-1.5 text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">준회원</span>
                        )}
                      </td>
                      <td className={`p-3 sm:p-3.5 text-center ${statsSort === 'appearances' ? 'font-black text-[#073763] bg-[#073763]/[0.03]' : 'text-slate-700'}`}>{s.appearances}</td>
                      <td className={`p-3 sm:p-3.5 text-center ${statsSort === 'winRate' ? 'font-black text-[#073763] bg-[#073763]/[0.03]' : 'text-slate-700'}`}>{s.winRate.toFixed(1)}%</td>
                      <td className="p-3 sm:p-3.5 text-center text-[#2563eb] text-xs font-bold whitespace-nowrap">{s.winsA}승 {s.drawsA}무 {s.lossesA}패</td>
                      <td className="p-3 sm:p-3.5 text-center text-[#dc2626] text-xs font-bold whitespace-nowrap">{s.winsB}승 {s.drawsB}무 {s.lossesB}패</td>
                      <td className={`p-3 sm:p-3.5 text-center ${statsSort === 'goals' ? 'font-black text-[#073763] bg-[#073763]/[0.03]' : 'text-slate-700'}`}>{s.goals}</td>
                      <td className={`p-3 sm:p-3.5 text-center ${statsSort === 'assists' ? 'font-black text-[#073763] bg-[#073763]/[0.03]' : 'text-slate-700'}`}>{s.assists}</td>
                      <td className={`p-3 sm:p-3.5 text-center text-red-500 font-bold ${statsSort === 'ownGoals' ? 'bg-[#073763]/[0.03]' : ''}`}>{s.ownGoals}</td>
                      <td className={`p-3 sm:p-3.5 text-right font-black ${statsSort === 'mvp' ? 'text-[#073763] bg-[#073763]/[0.03]' : 'text-slate-400'}`}>{s.mvpCount}</td>
                    </tr>
                  ))}
                  {stats.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-sm text-slate-400">
                        검색 결과가 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'accounting' && (isAuthorized || accountingUser) && (
          <AccountingSection
            members={members}
            transactions={transactions}
            duesPayments={duesPayments}
            settings={accountingSettings}
            isAuthorized={isAuthorized}
            currentUser={
              accountingUser ||
              (isAuthorized
                ? { memberId: 'admin', name: '총괄 관리자', label: '관리자', isAdmin: true }
                : null)
            }
            onLockAccounting={() => {
              setAccountingUser(null);
              setIsAuthorized(false);
              setActiveTab('dashboard');
              showToast('회계 메뉴가 잠금 처리되었습니다.');
            }}
            onRequireAuth={requireAuthCallback}
            onRequireAdminAuth={requireAdminAuthCallback}
            onRecordDues={handleRecordDues}
            onBatchRecordDues={handleBatchRecordDues}
            onCancelDues={handleCancelDues}
            onSaveTransaction={handleSaveTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onToggleApproveTransaction={handleToggleApproveTransaction}
            onSaveSettings={handleSaveAccountingSettings}
          />
        )}
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 safe-pb safe-px z-40 no-print">
        <div className="flex justify-around items-stretch h-[60px]">
          {navTabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button 
                key={tab.id} 
                onClick={() => handleTabSelect(tab.id)} 
                className={`relative flex flex-col items-center justify-center gap-0.5 flex-1 h-full min-h-[48px] transition-colors ${isActive ? 'text-[#073763]' : 'text-slate-500'}`}
              >
                {isActive && (
                  <span className="absolute top-0 left-3.5 right-3.5 h-[2px] rounded-b-full bg-[#073763]" />
                )}
                <tab.icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5px]' : 'stroke-2'}`} />
                <span className={`text-[11px] font-bold ${isActive ? 'opacity-100' : 'opacity-80'}`}>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/70 z-[100] flex items-center justify-center p-6 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-xs rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="bg-[#073763] p-8 text-white text-center flex flex-col items-center gap-4">
              <div className="w-16 h-16 bg-white/10 rounded-3xl flex items-center justify-center backdrop-blur-sm border border-white/20">
                <Lock className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-black mb-1">관리자 인증</h3>
                <p className="text-[10px] font-bold opacity-60 uppercase tracking-widest">Admin Authorization Required</p>
              </div>
            </div>
            <form onSubmit={handlePasswordSubmit} className="p-8 space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 ml-1 uppercase tracking-tighter">Enter Password</label>
                <input 
                  autoFocus
                  type="password"
                  inputMode="numeric"
                  placeholder="••••"
                  className={`w-full p-4 bg-gray-50 border ${passwordError ? 'border-red-300 ring-2 ring-red-100' : 'border-gray-100'} rounded-2xl text-center text-2xl font-black tracking-[0.5em] outline-none focus:ring-2 focus:ring-[#073763]/10 transition-all`}
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setPasswordError(false);
                  }}
                />
                {passwordError && (
                  <p className="text-[10px] text-red-500 font-bold text-center animate-bounce">비밀번호가 올바르지 않습니다.</p>
                )}
              </div>
              <div className="flex gap-2">
                <button 
                  type="button"
                  onClick={() => {
                    setShowPasswordModal(false);
                    setPasswordInput('');
                    setPendingAction(null);
                  }}
                  className="flex-1 py-4 bg-gray-100 text-gray-500 font-black rounded-2xl active:scale-95 transition-all"
                >
                  취소
                </button>
                <button 
                  type="submit"
                  className="flex-[2] py-4 bg-[#073763] text-white font-black rounded-2xl shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  확인 <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMemberForm && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 sm:hidden" />
            <div className="p-4 sm:p-5 flex justify-between items-center border-b border-slate-100">
              <h3 className="text-xl font-bold text-[#073763]">회원 관리</h3>
              <button onClick={() => { setShowMemberForm(false); setEditingMember(null); setMemberFormError(null); }} className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-slate-100 rounded-full text-slate-500" aria-label="닫기"><X className="w-6 h-6"/></button>
            </div>
            <div className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto">
              <div className="flex flex-col items-center gap-3">
                <div className="relative group">
                  <div className="w-24 h-24 rounded-full border-2 border-slate-100 overflow-hidden bg-slate-50 shadow-sm">
                    {editingMember?.photo ? (
                      <img src={editingMember.photo} alt="회원 사진" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-300">
                        <User className="w-12 h-12" />
                      </div>
                    )}
                  </div>
                  <button 
                    onClick={() => memberPhotoInputRef.current?.click()}
                    aria-label="회원 사진 업로드"
                    className="absolute bottom-0 right-0 min-w-[36px] min-h-[36px] p-2 bg-[#073763] text-white rounded-full shadow-lg active:scale-90 transition-transform flex items-center justify-center"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <input type="file" ref={memberPhotoInputRef} className="hidden" accept="image/*" onChange={handleMemberPhotoUpload} />
                </div>
                <span className="text-xs font-semibold text-slate-400">프로필 사진</span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block ml-1">이름</label>
                  <input className="w-full min-h-[44px] p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20 transition-all" placeholder="이름 입력" value={editingMember?.name || ''} onChange={(e) => { setEditingMember({...editingMember, name: e.target.value}); setMemberFormError(null); }} />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block ml-1">전화번호</label>
                  <input className="w-full min-h-[44px] p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20 transition-all" placeholder="010-0000-0000" type="tel" value={editingMember?.phone || ''} onChange={(e) => { setEditingMember({...editingMember, phone: e.target.value}); setMemberFormError(null); }} />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block ml-1">주 포지션</label>
                  <select className="w-full min-h-[44px] p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20 transition-all appearance-none" value={editingMember?.position || Position.MF} onChange={(e) => setEditingMember({...editingMember, position: e.target.value as Position})}>
                    <option value={Position.FW}>공격수 (FW)</option>
                    <option value={Position.MF}>미드필더 (MF)</option>
                    <option value={Position.DF}>수비수 (DF)</option>
                    <option value={Position.GK}>골키퍼 (GK)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1.5 block ml-1">회원 구분</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['active', 'paused', 'withdrawn'] as MemberStatus[]).map((st) => {
                      const current = normalizeMemberStatus(editingMember?.status);
                      const isActive = current === st;
                      const activeStyle =
                        st === 'active'
                          ? 'bg-[#073763] text-white border-[#073763]'
                          : st === 'paused'
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-slate-600 text-white border-slate-600';
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            setEditingMember({
                              ...editingMember,
                              status: st,
                              statusDate:
                                st === 'active'
                                  ? ''
                                  : editingMember?.statusDate || getKSTDateString(),
                            })
                          }
                          className={`min-h-[42px] rounded-xl text-xs font-bold border transition-colors ${
                            isActive
                              ? activeStyle
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {MEMBER_STATUS_LABELS[st]}
                        </button>
                      );
                    })}
                  </div>
                  {normalizeMemberStatus(editingMember?.status) !== 'active' && (
                    <div className="mt-3 space-y-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-[11px] font-medium text-slate-600 leading-relaxed">
                        {normalizeMemberStatus(editingMember?.status) === 'withdrawn'
                          ? '탈퇴회원은 회비 납부·통계·신규 경기/전술 선택에서 제외되며, 과거 경기 기록과 회계 내역은 그대로 유지됩니다.'
                          : '준회원은 회비 납부 의무 대상에서 제외되며, 기존 경기 기록과 참여는 그대로 유지됩니다.'}
                      </p>
                      <div>
                        <label className="text-[11px] font-bold text-slate-500 mb-1 block">
                          {normalizeMemberStatus(editingMember?.status) === 'withdrawn' ? '탈퇴일' : '준회원 전환일'}
                        </label>
                        <input
                          type="date"
                          value={editingMember?.statusDate || getKSTDateString()}
                          onChange={(e) => setEditingMember({ ...editingMember, statusDate: e.target.value })}
                          className="w-full min-h-[40px] px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-500 mb-1 block">사유/메모 (선택)</label>
                        <input
                          type="text"
                          placeholder={
                            normalizeMemberStatus(editingMember?.status) === 'withdrawn'
                              ? '예: 타지역 이사 탈퇴'
                              : '예: 부상 또는 개인 사정으로 준회원 전환'
                          }
                          value={editingMember?.statusMemo || ''}
                          onChange={(e) => setEditingMember({ ...editingMember, statusMemo: e.target.value })}
                          className="w-full min-h-[40px] px-3 bg-white border border-slate-200 rounded-xl text-xs outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {memberFormError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                  {memberFormError}
                </div>
              )}
            </div>
            <div className="p-5 sm:p-6 border-t border-slate-100"><button onClick={handleSaveMember} className="w-full min-h-[48px] bg-[#073763] text-white py-3.5 rounded-2xl font-bold shadow-lg active:scale-[0.99] transition-all">회원 정보 저장</button></div>
          </div>
        </div>
      )}
      {showMatchForm && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 sm:hidden" />
            <div className="p-4 sm:p-5 flex justify-between items-center border-b border-slate-100">
              <h3 className="text-xl font-bold text-[#073763]">경기 기록</h3>
              <button onClick={() => { setShowMatchForm(false); setEditingMatchId(null); setMatchFormError(null); }} className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-slate-100 rounded-full text-slate-500" aria-label="닫기"><X className="w-6 h-6"/></button>
            </div>
            <div className="flex-1 p-4 sm:p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block ml-1">경기 날짜</label>
                  <input type="date" className="w-full min-h-[44px] p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20 transition-all" value={newMatch.date} onChange={(e) => setNewMatch({...newMatch, date: e.target.value})} />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block ml-1">경기 구분</label>
                  <select className="w-full min-h-[44px] p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20" value={newMatch.category} onChange={(e) => setNewMatch({...newMatch, category: e.target.value})}>
                    <option value="매일매일">매일매일</option>
                    <option value="토요더비">토요더비</option>
                    <option value="친선경기">친선경기</option>
                    <option value="기타">기타</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block ml-1">경기 장소</label>
                  <select className="w-full min-h-[44px] p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#073763]/20" value={newMatch.venue} onChange={(e) => setNewMatch({...newMatch, venue: e.target.value})}>
                    <option value="대천초등">대천초등</option>
                    <option value="시설공단">시설공단</option>
                    <option value="박지성센터">박지성센터</option>
                    <option value="기타">기타(직접입력)</option>
                  </select>
                </div>
              </div>
              
              {newMatch.venue === '기타' && (
                <input type="text" placeholder="장소 직접 입력" className="w-full min-h-[44px] p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none" onChange={(e) => setNewMatch({...newMatch, venue: e.target.value})} />
              )}

              <div className="grid grid-cols-2 gap-4 pt-1 tabular-nums">
                <div className="bg-blue-50 p-4 rounded-2xl text-center">
                  <div className="text-xs font-bold text-blue-600 mb-1">봉팀 (BONG)</div>
                  <div className="font-black text-blue-900 text-3xl">{newMatch.scoreA}</div>
                </div>
                <div className="bg-red-50 p-4 rounded-2xl text-center">
                  <div className="text-xs font-bold text-red-600 mb-1">학팀 (HAK)</div>
                  <div className="font-black text-red-900 text-3xl">{newMatch.scoreB}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center px-1">
                    <label className="text-xs font-bold text-blue-600">봉팀 명단 선택</label>
                    <span className="text-xs font-bold text-blue-600 tabular-nums">{(newMatch.teamA?.length || 0)}명 선택</span>
                  </div>
                  <div className="h-64 border-2 border-blue-100 rounded-2xl overflow-hidden shadow-inner bg-white">
                    <MemberSelector
                      members={members.filter(
                        (m) => normalizeMemberStatus(m.status) !== 'withdrawn' || (newMatch.teamA || []).includes(m.id)
                      )}
                      selectedIds={newMatch.teamA || []}
                      onToggle={(id) => { setMatchFormError(null); setNewMatch({ ...newMatch, teamA: newMatch.teamA?.includes(id) ? newMatch.teamA.filter(i => i !== id) : [...(newMatch.teamA || []), id] }); }}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between items-center px-1">
                    <label className="text-xs font-bold text-red-600">학팀 명단 선택</label>
                    <span className="text-xs font-bold text-red-600 tabular-nums">{(newMatch.teamB?.length || 0)}명 선택</span>
                  </div>
                  <div className="h-64 border-2 border-red-100 rounded-2xl overflow-hidden shadow-inner bg-white">
                    <MemberSelector
                      members={members.filter(
                        (m) => normalizeMemberStatus(m.status) !== 'withdrawn' || (newMatch.teamB || []).includes(m.id)
                      )}
                      selectedIds={newMatch.teamB || []}
                      onToggle={(id) => { setMatchFormError(null); setNewMatch({ ...newMatch, teamB: newMatch.teamB?.includes(id) ? newMatch.teamB.filter(i => i !== id) : [...(newMatch.teamB || []), id] }); }}
                    />
                  </div>
                </div>
              </div>

              {(newMatch.teamA?.length || 0) + (newMatch.teamB?.length || 0) > 0 && (
                <div className="space-y-6 pt-2">
                   <div>
                     <label className="text-xs font-bold text-slate-500 ml-1 mb-2 block">개인 기록 입력 (골 / 도움 / 자책골)</label>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                       {newMatch.teamA?.map(id => renderPlayerRecordInput(id, 'blue'))}
                       {newMatch.teamB?.map(id => renderPlayerRecordInput(id, 'red'))}
                     </div>
                   </div>

                   <div className="space-y-2">
                     <label className="text-xs font-bold text-slate-500 ml-1 block">경기 사진</label>
                     <div className="relative group">
                        {newMatch.photo ? (
                          <div className="relative rounded-3xl overflow-hidden border border-slate-200 aspect-video shadow-md">
                            <img src={newMatch.photo} alt="경기 사진 미리보기" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />
                            <button 
                              onClick={() => setNewMatch(prev => ({ ...prev, photo: '' }))}
                              aria-label="사진 삭제"
                              className="absolute top-3 right-3 min-w-[40px] min-h-[40px] p-2 bg-red-500/90 text-white rounded-full shadow-lg active:scale-90 transition-transform backdrop-blur-sm flex items-center justify-center"
                            >
                              <X className="w-4 h-4" />
                            </button>
                            <div className="absolute bottom-3 left-4 flex items-center gap-2 text-white/90">
                              <ImageIcon className="w-4 h-4" />
                              <span className="text-xs font-bold">경기 사진 첨부됨</span>
                            </div>
                          </div>
                        ) : (
                          <button 
                            onClick={() => fileInputRef.current?.click()}
                            className="relative w-full py-12 bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center gap-3 text-slate-400 hover:bg-slate-100/70 transition-all active:scale-[0.99] overflow-hidden"
                          >
                            <div className="relative z-10 w-16 h-16 bg-white rounded-2xl flex items-center justify-center shadow-sm border border-slate-100">
                              <Camera className="w-8 h-8 text-[#073763]" />
                            </div>
                            <div className="relative z-10 flex flex-col items-center">
                              <span className="text-xs font-bold text-[#073763]">오늘의 경기 사진 기록</span>
                              <span className="text-xs font-medium text-slate-400 mt-1">촬영하거나 갤러리에서 선택</span>
                            </div>
                          </button>
                        )}
                        <input 
                          type="file" 
                          ref={fileInputRef} 
                          className="hidden" 
                          accept="image/*" 
                          onChange={handlePhotoUpload}
                        />
                     </div>
                   </div>

                   <div className="space-y-2">
                     <label className="text-xs font-bold text-slate-500 ml-1 block">경기 메모</label>
                     <textarea 
                       placeholder="경기 특이사항이나 메모를 입력하세요..." 
                       className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl font-medium text-sm outline-none focus:ring-2 focus:ring-[#073763]/20 transition-all min-h-[100px] resize-none"
                       value={newMatch.memo}
                       onChange={(e) => setNewMatch({...newMatch, memo: e.target.value})}
                     />
                   </div>
                </div>
              )}

              {matchFormError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                  {matchFormError}
                </div>
              )}
            </div>
            <div className="p-4 sm:p-6 border-t border-slate-100"><button onClick={handleSaveMatch} className="w-full min-h-[48px] bg-[#073763] text-white py-3.5 rounded-2xl font-bold shadow-lg active:scale-[0.99] transition-all">기록 저장하기</button></div>
          </div>
        </div>
      )}
      {selectedMatchDetail && <MatchDetailModal match={selectedMatchDetail} onClose={() => setSelectedMatchDetail(null)} />}
      <AccountingAuthModal
        isOpen={showAccountingAuthModal}
        targetLabel={authTargetTab === 'members' ? '회원 메뉴' : '회계 메뉴'}
        members={members}
        authorizedUsers={accountingSettings.authorizedUsers || []}
        adminPassword={ADMIN_PASSWORD}
        onClose={() => setShowAccountingAuthModal(false)}
        onSuccess={(user) => {
          setAccountingUser(user);
          if (user.isAdmin) setIsAuthorized(true);
          setShowAccountingAuthModal(false);
          setActiveTab(authTargetTab);
          showToast(`${user.name}님으로 ${authTargetTab === 'members' ? '회원' : '회계'} 메뉴에 입장했습니다.`);
        }}
      />
      <PWAInstallModal isOpen={showPWAGuideModal} onClose={() => setShowPWAGuideModal(false)} />
      <OfflineIndicator />
    </div>
  );
};

export default App;
