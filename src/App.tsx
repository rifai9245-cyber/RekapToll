import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Cloud,
  CreditCard,
  FileCheck2,
  FileDown,
  History,
  LogOut,
  Menu,
  Nfc,
  Palette,
  QrCode,
  Receipt,
  RotateCcw,
  X,
} from 'lucide-react';
import { CardDashboard } from './components/CardDashboard';
import { CardFormModal } from './components/CardFormModal';
import { ClaimsApprovalView } from './components/ClaimsApprovalView';
import { ExportReportView } from './components/ExportReportView';
import { FinanceVerifyView } from './components/FinanceVerifyView';
import { OnlineReceiptView } from './components/OnlineReceiptView';
import {
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallButton';
import { ScanAndImportModal } from './components/ScanAndImportModal';
import { ThemePickerModal } from './components/ThemePickerModal';
import { TransactionEditDrawer } from './components/TransactionEditDrawer';
import { TransactionHistoryView } from './components/TransactionHistoryView';
import {
  mapNativeScanToTransactions,
  NativeEMoneyScanResult,
} from './plugins/emoneyNfcPlugin';
import { INITIAL_CARDS, INITIAL_TRANSACTIONS } from './data/seedData';
import { APP_THEMES } from './data/themes';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  createCloudReimburseReport,
  deleteCardAndTxInCloud,
  deleteTransactionInCloud,
  listCloudReports,
  loadUserWorkspaceFromCloud,
  syncWorkspaceToCloud,
  updateCloudReportStatus,
  upsertCardInCloud,
  upsertTransactionsBatchInCloud,
} from './services/firestoreService';
import {
  ActiveTab,
  AppThemeId,
  CardIssuer,
  ClaimStatus,
  CloudReimburseReport,
  EMoneyCard,
  ExportSettings,
  OfficialTollReceipt,
  TransactionItem,
} from './types/rekap';
import {
  downloadJsonBackup,
  hasMatchingDuplicate,
  parseJsonBackup,
  recalculateCardRunningBalances,
} from './utils/rekapIntegrity';

const STORAGE_KEYS = {
  cards: 'rekaptol_cards_v1',
  transactions: 'rekaptol_transactions_v1',
  theme: 'rekaptol_theme_v1',
  exportSettings: 'rekaptol_export_settings_v1',
};

const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  sourceFilter: 'Gabungan',
  dateMode: 'Rentang',
  dateFrom: '2026-11-01',
  dateTo: '2026-11-18',
  singleDate: '2026-11-14',
  categories: ['Jalan tol', 'Parkir', 'Isi ulang', 'Lainnya'],
  sortOrder: 'newest',
  includeQr: true,
  includeReceipts: true,
  includePhotos: true,
  includeSignatures: false,
  pdfStyle: 'resmi',
  employeeName: '',
  department: '',
  reimburseTitle: 'RIWAYAT TRANSAKSI',
  approverName: '',
  excludedIds: [],
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getInitialQrParamFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.has('rid') || params.has('verify')) {
    return window.location.search;
  }
  return null;
}

export default function App() {
  const [cards, setCards] = useState<EMoneyCard[]>(() =>
    loadFromStorage(STORAGE_KEYS.cards, INITIAL_CARDS)
  );
  const [transactions, setTransactions] = useState<TransactionItem[]>(() => {
    const stored = loadFromStorage<TransactionItem[]>(
      STORAGE_KEYS.transactions,
      INITIAL_TRANSACTIONS
    );
    const seedReceiptById = new Map(
      INITIAL_TRANSACTIONS.filter((t) => t.officialReceipt).map((t) => [
        t.id,
        { officialReceipt: t.officialReceipt, operator: t.operator },
      ])
    );
    return stored.map((tx) => {
      if (!tx.officialReceipt && seedReceiptById.has(tx.id)) {
        const seed = seedReceiptById.get(tx.id)!;
        return {
          ...tx,
          operator: tx.operator || seed.operator,
          officialReceipt: seed.officialReceipt,
        };
      }
      return tx;
    });
  });
  const [themeId, setThemeId] = useState<AppThemeId>(() =>
    loadFromStorage<AppThemeId>(STORAGE_KEYS.theme, 'clean-light')
  );
  const [exportSettings, setExportSettings] = useState<ExportSettings>(() => ({
    ...DEFAULT_EXPORT_SETTINGS,
    ...loadFromStorage(STORAGE_KEYS.exportSettings, DEFAULT_EXPORT_SETTINGS),
  }));

  const [activeCardId, setActiveCardId] = useState<string>(
    () => cards[0]?.id ?? INITIAL_CARDS[0].id
  );
  const [verifyTokenFromUrl, setVerifyTokenFromUrl] = useState<string | null>(
    () => getInitialQrParamFromUrl()
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    getInitialQrParamFromUrl() ? 'verifikasi' : 'beranda'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth & Cloud State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudReports, setCloudReports] = useState<CloudReimburseReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const loadedUidRef = useRef<string | null>(null);
  const transactionsRef = useRef<TransactionItem[]>(transactions);
  transactionsRef.current = transactions;

  const isFinanceAdmin = useMemo(
    () =>
      Boolean(
        user?.emailVerified &&
          user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
      ),
    [user]
  );

  // Modals & Drawers
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<EMoneyCard | null>(null);
  const [scanModalState, setScanModalState] = useState<{
    open: boolean;
    mode: 'nfc' | 'manual' | 'csv';
  }>({ open: false, mode: 'nfc' });
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeThemeDef = useMemo(
    () => APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0],
    [themeId]
  );

  const activeCard = useMemo(
    () => cards.find((c) => c.id === activeCardId) ?? cards[0],
    [cards, activeCardId]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        loadedUidRef.current = null;
        setCloudReports([]);
      }
    });
    return () => unsub();
  }, []);

  const refreshCloudReports = useCallback(
    async (targetUser: User, adminFlag: boolean) => {
      setLoadingReports(true);
      try {
        const list = await listCloudReports(targetUser.uid, adminFlag);
        setCloudReports(list);
      } catch {
        showToast('Gagal memuat daftar klaim dari Firestore.');
      } finally {
        setLoadingReports(false);
      }
    },
    [showToast]
  );

  // Load cloud workspace & reports once after sign-in
  useEffect(() => {
    if (!authReady || !user) return;
    if (loadedUidRef.current === user.uid) return;
    loadedUidRef.current = user.uid;

    const adminFlag = Boolean(
      user.emailVerified &&
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    );

    refreshCloudReports(user, adminFlag);

    loadUserWorkspaceFromCloud(user.uid, transactionsRef.current)
      .then((workspace) => {
        if (workspace && workspace.cards.length > 0) {
          setCards(workspace.cards);
          setTransactions(workspace.transactions);
          setActiveCardId((prev) =>
            workspace.cards.some((c) => c.id === prev)
              ? prev
              : workspace.cards[0].id
          );
          showToast('Data kartu & riwayat berhasil dimuat dari Cloud.');
        }
      })
      .catch(() => {
        // Keep local data if cloud read fails
      });
  }, [authReady, user, refreshCloudReports, showToast]);

  // Sync theme to document root & localStorage
  useEffect(() => {
    document.documentElement.dataset.theme = themeId;
    if (activeThemeDef.isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(themeId));
    } catch {
      // ignore storage quota
    }
  }, [themeId, activeThemeDef.isDark]);

  // Persist cards, transactions, exportSettings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.cards, JSON.stringify(cards));
    } catch {
      // ignore storage quota
    }
  }, [cards]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.transactions,
        JSON.stringify(transactions)
      );
    } catch {
      // ignore storage quota
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.exportSettings,
        JSON.stringify(exportSettings)
      );
    } catch {
      // ignore storage quota
    }
  }, [exportSettings]);

  const handleSignIn = async () => {
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn.displayName && !exportSettings.employeeName.trim()) {
        setExportSettings((prev) => ({
          ...prev,
          employeeName: signedIn.displayName || prev.employeeName,
        }));
      }
      showToast(`Masuk sebagai ${signedIn.displayName || signedIn.email}.`);
    } catch {
      showToast('Proses masuk Google dibatalkan atau gagal.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      showToast('Berhasil keluar dari akun Google.');
    } catch {
      showToast('Gagal keluar dari akun.');
    }
  };

  const handleSyncWorkspaceToCloud = async () => {
    if (!user) return;
    setSyncingCloud(true);
    try {
      await syncWorkspaceToCloud(user.uid, cards, transactions);
      showToast('Seluruh kartu & transaksi berhasil disinkronkan ke Cloud.');
    } catch {
      showToast('Gagal menyinkronkan data ke Cloud.');
    } finally {
      setSyncingCloud(false);
    }
  };

  // Auto-adjust export date range when switching cards so preview isn't empty
  const handleSelectCard = (cardId: string) => {
    setActiveCardId(cardId);
    const txs = transactions.filter((t) => t.cardId === cardId);
    if (txs.length > 0) {
      const dates = txs.map((t) => t.timestamp.slice(0, 10)).sort();
      setExportSettings((prev) => ({
        ...prev,
        dateFrom: dates[0],
        dateTo: dates[dates.length - 1],
        singleDate: dates[dates.length - 1],
        excludedIds: [],
      }));
    }
  };

  const handleSaveCard = (data: {
    id?: string;
    label: string;
    issuer: CardIssuer;
    cardNumber: string;
    balance: number;
    chipInfo: string;
  }) => {
    const nowIso = new Date().toISOString().slice(0, 19);
    if (data.id) {
      const updatedCard: EMoneyCard = {
        id: data.id,
        label: data.label,
        issuer: data.issuer,
        cardNumber: data.cardNumber,
        balance: data.balance,
        chipInfo: data.chipInfo,
        lastScannedAt: nowIso,
      };
      setCards((prev) =>
        prev.map((c) => (c.id === data.id ? updatedCard : c))
      );
      if (user) {
        upsertCardInCloud(user.uid, updatedCard, false).catch(() => {});
      }
      showToast('Detail kartu berhasil diperbarui.');
    } else {
      const newCard: EMoneyCard = {
        id: `card-${Date.now()}`,
        label: data.label,
        issuer: data.issuer,
        cardNumber: data.cardNumber,
        balance: data.balance,
        chipInfo: data.chipInfo,
        lastScannedAt: nowIso,
      };
      setCards((prev) => [...prev, newCard]);
      setActiveCardId(newCard.id);
      if (user) {
        upsertCardInCloud(user.uid, newCard, true).catch(() => {});
      }
      showToast(`Kartu ${newCard.label} ditambahkan.`);
    }
  };

  const handleDeleteCard = (cardId: string) => {
    if (cards.length <= 1) return;
    const cardTxIds = transactions
      .filter((t) => t.cardId === cardId)
      .map((t) => t.id);
    const remaining = cards.filter((c) => c.id !== cardId);
    setCards(remaining);
    setTransactions((prev) => prev.filter((t) => t.cardId !== cardId));
    if (activeCardId === cardId && remaining[0]) {
      handleSelectCard(remaining[0].id);
    }
    if (user) {
      deleteCardAndTxInCloud(user.uid, cardId, cardTxIds).catch(() => {});
    }
    showToast('Kartu dan riwayatnya telah dihapus.');
  };

  const handleAddTransactions = (
    items: Omit<TransactionItem, 'id' | 'cardId'>[]
  ) => {
    if (!activeCard || items.length === 0) return;

    const existingForCard = transactions.filter(
      (t) => t.cardId === activeCard.id
    );
    let duplicateCount = 0;

    const created: TransactionItem[] = items.map((item, idx) => {
      const candidate: TransactionItem = {
        ...item,
        id: `tx-${Date.now()}-${idx}`,
        cardId: activeCard.id,
      };
      if (hasMatchingDuplicate(existingForCard, candidate)) {
        duplicateCount += 1;
      }
      return candidate;
    });

    const latestBalance = created[created.length - 1].balanceAfter;
    const nowIso = new Date().toISOString().slice(0, 19);
    const updatedCard: EMoneyCard = {
      ...activeCard,
      balance: latestBalance,
      lastScannedAt: nowIso,
    };

    const combined = [...created, ...transactions];
    const recalculated = recalculateCardRunningBalances(
      combined,
      activeCard.id,
      latestBalance
    );

    setTransactions(recalculated);
    setCards((prev) =>
      prev.map((c) => (c.id === activeCard.id ? updatedCard : c))
    );

    if (user) {
      const cardTxs = recalculated.filter((t) => t.cardId === activeCard.id);
      upsertTransactionsBatchInCloud(user.uid, updatedCard, cardTxs).catch(
        () => {}
      );
    }

    // Expand export range so newly added transactions show up right away
    const allDates = [
      ...existingForCard.map((t) => t.timestamp.slice(0, 10)),
      ...created.map((t) => t.timestamp.slice(0, 10)),
    ].sort();
    if (allDates.length > 0) {
      setExportSettings((prev) => ({
        ...prev,
        dateFrom:
          prev.dateFrom && prev.dateFrom < allDates[0]
            ? prev.dateFrom
            : allDates[0],
        dateTo:
          prev.dateTo && prev.dateTo > allDates[allDates.length - 1]
            ? prev.dateTo
            : allDates[allDates.length - 1],
      }));
    }

    if (duplicateCount > 0) {
      showToast(
        `${created.length} transaksi ditambahkan (${duplicateCount} terdeteksi berpotensi duplikat — periksa di Riwayat).`
      );
    } else {
      showToast(
        `${created.length} transaksi ditambahkan & saldo berjalan disinkronkan.`
      );
    }
  };

  const handleNativeCardScanned = (scan: NativeEMoneyScanResult) => {
    if (!activeCard) return;
    const nowIso = new Date().toISOString().slice(0, 19);
    const updatedCard: EMoneyCard = {
      ...activeCard,
      issuer: scan.issuer,
      cardNumber: scan.cardNumber,
      balance: scan.balance,
      chipInfo: scan.chipInfo,
      lastScannedAt: nowIso,
    };

    setCards((prev) =>
      prev.map((c) => (c.id === activeCard.id ? updatedCard : c))
    );

    const mappedTxs = mapNativeScanToTransactions(scan);
    if (mappedTxs.length > 0) {
      handleAddTransactions(mappedTxs);
    } else {
      const recalculated = recalculateCardRunningBalances(
        transactions,
        activeCard.id,
        scan.balance
      );
      setTransactions(recalculated);
      if (user) {
        upsertCardInCloud(user.uid, updatedCard, false).catch(() => {});
      }
      showToast(
        `Chip ${scan.issuer} (${scan.cardNumber}) terbaca · Saldo Rp ${scan.balance.toLocaleString('id-ID')}.`
      );
    }
  };

  const handleUpdateTransaction = (updated: TransactionItem) => {
    const targetCard = cards.find((c) => c.id === updated.cardId) ?? activeCard;
    const replaced = transactions.map((t) =>
      t.id === updated.id ? updated : t
    );
    const recalculated = targetCard
      ? recalculateCardRunningBalances(
          replaced,
          targetCard.id,
          targetCard.balance
        )
      : replaced;

    setTransactions(recalculated);

    if (user && targetCard) {
      const cardTxs = recalculated.filter((t) => t.cardId === targetCard.id);
      upsertTransactionsBatchInCloud(user.uid, targetCard, cardTxs).catch(
        () => {}
      );
    }

    showToast('Perubahan transaksi disimpan & saldo berjalan dihitung ulang.');
  };

  const handleDeleteTransaction = (id: string) => {
    const targetTx = transactions.find((t) => t.id === id);
    const remaining = transactions.filter((t) => t.id !== id);
    const targetCard = targetTx
      ? cards.find((c) => c.id === targetTx.cardId)
      : activeCard;

    const recalculated = targetCard
      ? recalculateCardRunningBalances(
          remaining,
          targetCard.id,
          targetCard.balance
        )
      : remaining;

    setTransactions(recalculated);

    if (user) {
      deleteTransactionInCloud(user.uid, id).catch(() => {});
      if (targetCard) {
        const cardTxs = recalculated.filter((t) => t.cardId === targetCard.id);
        upsertTransactionsBatchInCloud(user.uid, targetCard, cardTxs).catch(
          () => {}
        );
      }
    }

    showToast('Transaksi dihapus & saldo berjalan disesuaikan.');
  };

  const handleRecalculateBalances = () => {
    if (!activeCard) return;
    const recalculated = recalculateCardRunningBalances(
      transactions,
      activeCard.id,
      activeCard.balance
    );
    setTransactions(recalculated);
    if (user) {
      const cardTxs = recalculated.filter((t) => t.cardId === activeCard.id);
      upsertTransactionsBatchInCloud(user.uid, activeCard, cardTxs).catch(
        () => {}
      );
    }
    showToast(
      `Saldo berjalan seluruh transaksi ${activeCard.label} berhasil dihitung ulang.`
    );
  };

  const handleAttachReceiptToTransaction = (
    txId: string,
    receipt: OfficialTollReceipt
  ) => {
    const updatedList = transactions.map((t) =>
      t.id === txId
        ? {
            ...t,
            operator: receipt.operatorBrand,
            officialReceipt: receipt,
          }
        : t
    );
    setTransactions(updatedList);
    setExportSettings((prev) => ({ ...prev, includeReceipts: true }));
    if (user && activeCard) {
      const targetTx = updatedList.find((t) => t.id === txId);
      if (targetTx) {
        upsertTransactionsBatchInCloud(user.uid, activeCard, [targetTx]).catch(
          () => {}
        );
      }
    }
    showToast(
      'Struk asli operator tol berhasil dilampirkan ke transaksi & laporan.'
    );
  };

  const handlePublishCloudReport = async (
    rows: TransactionItem[]
  ): Promise<CloudReimburseReport | null> => {
    if (!user || !activeCard) {
      showToast('Masuk dengan Google terlebih dahulu untuk menerbitkan ke Cloud.');
      return null;
    }
    const created = await createCloudReimburseReport(
      user.uid,
      activeCard,
      rows,
      exportSettings,
      'Diajukan'
    );
    setCloudReports((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateReportStatus = async (
    reportId: string,
    nextStatus: ClaimStatus,
    note?: string
  ) => {
    if (!user) return;
    await updateCloudReportStatus(reportId, nextStatus, {
      approverName: isFinanceAdmin
        ? user.displayName || user.email || 'Finance'
        : undefined,
      approverNote: note,
    });
    setCloudReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: nextStatus,
              approverName: isFinanceAdmin
                ? user.displayName || user.email || 'Finance'
                : r.approverName,
              approverNote: note || r.approverNote,
            }
          : r
      )
    );
    showToast(`Status laporan ${reportId} diperbarui menjadi ${nextStatus}.`);
  };

  const handleDownloadBackup = () => {
    downloadJsonBackup(cards, transactions, exportSettings);
    showToast('File backup JSON lengkap berhasil diunduh.');
  };

  const handleRestoreBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const bundle = parseJsonBackup(String(reader.result ?? ''));
        setCards(bundle.cards);
        setTransactions(bundle.transactions);
        setActiveCardId(bundle.cards[0].id);
        if (bundle.exportSettings) {
          setExportSettings((prev) => ({ ...prev, ...bundle.exportSettings }));
        }
        showToast(
          `Backup dipulihkan: ${bundle.cards.length} kartu & ${bundle.transactions.length} transaksi.`
        );
      } catch {
        showToast('File JSON backup tidak valid atau rusak.');
      }
    };
    reader.readAsText(file);
  };

  const handleOpenReportWithReceipts = () => {
    setExportSettings((prev) => ({ ...prev, includeReceipts: true }));
    setActiveTab('ekspor');
  };

  const handleResetDemo = () => {
    setCards(INITIAL_CARDS);
    setTransactions(INITIAL_TRANSACTIONS);
    setActiveCardId(INITIAL_CARDS[0].id);
    setExportSettings(DEFAULT_EXPORT_SETTINGS);
    showToast('Data contoh berhasil dipulihkan.');
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof CreditCard;
  }> = [
    { id: 'beranda', label: 'Kartu Saya', icon: CreditCard },
    { id: 'riwayat', label: 'Riwayat Transaksi', icon: History },
    { id: 'online', label: 'Struk Operator', icon: Receipt },
    { id: 'ekspor', label: 'Ekspor PDF', icon: FileDown },
    { id: 'klaim', label: 'Klaim & Cloud', icon: FileCheck2 },
    { id: 'verifikasi', label: 'Verifikasi QR', icon: QrCode },
  ];

  const pageMeta: Record<ActiveTab, { title: string; subtitle: string }> = {
    beranda: {
      title: 'Kartu e-Money',
      subtitle: 'Ringkasan saldo, pindai kartu, dan total siap reimburse',
    },
    riwayat: {
      title: 'Riwayat Transaksi',
      subtitle:
        'Filter tol, parkir, isi ulang, deteksi duplikat, serta foto kegiatan',
    },
    online: {
      title: 'Cari Struk Asli',
      subtitle: 'Tarik dan simpan bukti gerbang tol dari operator resmi',
    },
    ekspor: {
      title: 'Laporan PDF Reimburse',
      subtitle:
        'Pratinjau A4 langsung dengan QR pendek Cloud, struk asli, dan foto kegiatan',
    },
    klaim: {
      title: 'Klaim & Sinkronisasi Cloud',
      subtitle:
        'Alur persetujuan Finance, sinkronisasi Firestore, serta backup JSON',
    },
    verifikasi: {
      title: 'Verifikasi QR Finance',
      subtitle:
        'Pindai QR Cloud atau offline SHA-256 untuk pencocokan baris & persetujuan',
    },
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* DESKTOP SIDEBAR (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] no-print">
        <div className="flex h-16 items-center gap-2.5 px-6 border-b border-[var(--border-subtle)]">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--cta-primary)] text-[var(--cta-primary-fg)]">
            <Nfc className="h-4 w-4" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
            RekapTol
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Cloud Account + Theme Quick Switcher + Reset */}
        <div className="border-t border-[var(--border-subtle)] p-4 space-y-3.5">
          {/* Cloud Auth */}
          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {user.displayName || user.email}
                </div>
                <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                  {isFinanceAdmin ? 'Finance & Karyawan' : 'Cloud Aktif'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Keluar akun Google"
                aria-label="Keluar akun Google"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--danger)] transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
            >
              <Cloud className="h-3.5 w-3.5 text-[var(--accent)]" />
              Masuk Google Cloud
            </button>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Tema Tampilan
              </span>
              <button
                type="button"
                onClick={() => setThemeModalOpen(true)}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Semua
              </button>
            </div>
            <div className="flex items-center gap-2">
              {APP_THEMES.map((t) => {
                const selected = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={t.name}
                    aria-label={`Pilih tema ${t.name}`}
                    onClick={() => {
                      setThemeId(t.id);
                      showToast(`Tema diubah ke ${t.name}.`);
                    }}
                    className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform ${
                      selected
                        ? 'scale-110 ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                        : 'border-[var(--border-strong)] hover:scale-105'
                    }`}
                    style={{ backgroundColor: t.swatches.canvas }}
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: t.swatches.accent }}
                    />
                  </button>
                );
              })}
            </div>
            <div className="mt-2 text-[11px] text-[var(--text-muted)]">
              Aktif: {activeThemeDef.name}
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDemo}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Pulihkan Data Contoh
          </button>
        </div>
      </aside>

      {/* MOBILE NAV DRAWER */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/45 no-print"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="flex w-72 max-w-[82vw] flex-col bg-[var(--bg-surface)] h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between px-5 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--cta-primary)] text-[var(--cta-primary-fg)]">
                  <Nfc className="h-4 w-4" />
                </div>
                <span className="text-base font-extrabold tracking-tight">
                  RekapTol
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-semibold ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[var(--border-subtle)] p-4 space-y-2.5">
              {user ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">
                      {user.displayName || user.email}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {isFinanceAdmin ? 'Finance & Karyawan' : 'Cloud Aktif'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleSignOut();
                      setMobileMenuOpen(false);
                    }}
                    className="text-xs font-semibold text-[var(--danger)]"
                  >
                    Keluar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignIn();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 py-2.5 text-xs font-semibold text-[var(--accent-fg)]"
                >
                  <Cloud className="h-4 w-4" />
                  Masuk Google Cloud
                </button>
              )}

              <PWAInstallButton
                variant="sidebar"
                onInstalled={() => {
                  setMobileMenuOpen(false);
                  showToast('RekapTol berhasil dipasang di perangkat Anda.');
                }}
              />

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setThemeModalOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <span className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[var(--accent)]" />
                  Tema: {activeThemeDef.name}
                </span>
                <span className="text-[var(--accent)]">Ubah</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleResetDemo();
                  setMobileMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-[var(--text-muted)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Pulihkan Data Contoh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT VIEWPORT */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-8 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="flex lg:hidden h-10 w-10 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)] truncate">
                <span>{pageMeta[activeTab].title}</span>
                <span className="hidden sm:inline font-normal text-[var(--text-muted)]">
                  / {activeCard.label}
                </span>
              </div>
              <p className="hidden md:block text-xs text-[var(--text-muted)] truncate">
                {pageMeta[activeTab].subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton
              variant="header"
              onInstalled={() =>
                showToast('RekapTol berhasil dipasang di perangkat Anda.')
              }
            />

            <button
              type="button"
              onClick={() => setThemeModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="hidden sm:inline">{activeThemeDef.name}</span>
              <span className="sm:hidden">Tema</span>
            </button>

            {activeTab !== 'ekspor' ? (
              <button
                type="button"
                onClick={() => setActiveTab('ekspor')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--cta-primary)] px-4 py-2 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setScanModalState({ open: true, mode: 'manual' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--cta-primary)] px-4 py-2 text-xs font-semibold text-[var(--cta-primary-fg)] hover:bg-[var(--cta-primary-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                <Nfc className="h-3.5 w-3.5" />
                Tambah Data
              </button>
            )}
          </div>
        </header>

        {/* Main Scroll Area */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-8 py-6">
          {activeTab === 'beranda' && activeCard && (
            <CardDashboard
              cards={cards}
              activeCard={activeCard}
              transactions={transactions}
              onSelectCard={handleSelectCard}
              onAddCard={() => {
                setEditingCard(null);
                setCardModalOpen(true);
              }}
              onEditCard={(card) => {
                setEditingCard(card);
                setCardModalOpen(true);
              }}
              onDeleteCard={handleDeleteCard}
              onOpenScan={(mode = 'nfc') =>
                setScanModalState({ open: true, mode })
              }
              onSelectTransaction={(tx) => setEditingTx(tx)}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'riwayat' && activeCard && (
            <TransactionHistoryView
              activeCard={activeCard}
              transactions={transactions}
              onSelectTransaction={(tx) => setEditingTx(tx)}
              onOpenAdd={() =>
                setScanModalState({ open: true, mode: 'manual' })
              }
              onRecalculateBalances={handleRecalculateBalances}
              onGoToExport={() => setActiveTab('ekspor')}
            />
          )}

          {activeTab === 'online' && activeCard && (
            <OnlineReceiptView
              activeCard={activeCard}
              transactions={transactions}
              onImportOnlineReceipts={handleAddTransactions}
              onAttachReceiptToTransaction={handleAttachReceiptToTransaction}
              onSelectTransaction={(tx) => setEditingTx(tx)}
              onOpenReportWithReceipts={handleOpenReportWithReceipts}
            />
          )}

          {activeTab === 'ekspor' && activeCard && (
            <ExportReportView
              user={user}
              activeCard={activeCard}
              transactions={transactions}
              settings={exportSettings}
              themeAccentHex={activeThemeDef.swatches.accent}
              onUpdateSettings={(patch) =>
                setExportSettings((prev) => ({ ...prev, ...patch }))
              }
              onSelectTransaction={(tx) => setEditingTx(tx)}
              onTestVerifyQr={(verifyUrl) => {
                setVerifyTokenFromUrl(verifyUrl);
                setActiveTab('verifikasi');
              }}
              onPublishCloudReport={handlePublishCloudReport}
              onRequestSignIn={handleSignIn}
              onNotify={showToast}
            />
          )}

          {activeTab === 'klaim' && (
            <ClaimsApprovalView
              user={user}
              isFinanceAdmin={isFinanceAdmin}
              reports={cloudReports}
              loadingReports={loadingReports}
              syncingCloud={syncingCloud}
              onSignIn={handleSignIn}
              onRefreshReports={() => {
                if (user) refreshCloudReports(user, isFinanceAdmin);
              }}
              onSyncWorkspace={handleSyncWorkspaceToCloud}
              onUpdateStatus={handleUpdateReportStatus}
              onOpenVerifyReport={(reportId) => {
                setVerifyTokenFromUrl(reportId);
                setActiveTab('verifikasi');
              }}
              onDownloadBackup={handleDownloadBackup}
              onRestoreBackup={handleRestoreBackup}
            />
          )}

          {activeTab === 'verifikasi' && activeCard && (
            <FinanceVerifyView
              initialToken={verifyTokenFromUrl}
              user={user}
              isFinanceAdmin={isFinanceAdmin}
              activeCard={activeCard}
              activeCardTransactions={transactions.filter(
                (t) => t.cardId === activeCard.id
              )}
              exportSettings={exportSettings}
              onUpdateReportStatus={handleUpdateReportStatus}
              onClearUrlToken={() => {
                setVerifyTokenFromUrl(null);
                if (typeof window !== 'undefined' && window.location.search) {
                  window.history.replaceState({}, '', window.location.pathname);
                }
              }}
            />
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <ThemePickerModal
        isOpen={themeModalOpen}
        activeTheme={themeId}
        onSelectTheme={(id) => {
          setThemeId(id);
          const found = APP_THEMES.find((t) => t.id === id);
          if (found) showToast(`Tema diubah ke ${found.name}.`);
        }}
        onClose={() => setThemeModalOpen(false)}
      />

      <CardFormModal
        isOpen={cardModalOpen}
        editingCard={editingCard}
        onSave={handleSaveCard}
        onClose={() => setCardModalOpen(false)}
      />

      {activeCard && (
        <ScanAndImportModal
          isOpen={scanModalState.open}
          initialMode={scanModalState.mode}
          card={activeCard}
          onAddTransactions={handleAddTransactions}
          onNativeCardScanned={handleNativeCardScanned}
          onClose={() => setScanModalState((prev) => ({ ...prev, open: false }))}
        />
      )}

      {activeCard && (
        <TransactionEditDrawer
          transaction={editingTx}
          activeCard={activeCard}
          onSave={handleUpdateTransaction}
          onDelete={handleDeleteTransaction}
          onClose={() => setEditingTx(null)}
        />
      )}

      <OfflineIndicator />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)] shadow-lg no-print"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
