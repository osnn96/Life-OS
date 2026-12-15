import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FinanceTransaction,
  RecurringExpense,
  FinanceSettings,
  FinanceCategory,
  TransactionType,
  RecurrenceInterval,
} from '../types';
import {
  financeTransactionService,
  recurringExpenseService,
  financeSettingsService,
} from '../services/db';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Modal, Input, Select, TextArea, Card } from './Shared';
import {
  Wallet,
  Plus,
  ArrowDownCircle,
  ArrowUpCircle,
  Repeat,
  Trash2,
  Edit2,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  AlertCircle,
} from 'lucide-react';

const EXPENSE_CATEGORIES: FinanceCategory[] = [
  FinanceCategory.FOOD,
  FinanceCategory.CLEANING,
  FinanceCategory.SHOPPING,
  FinanceCategory.RENT,
  FinanceCategory.BILLS,
  FinanceCategory.TRANSPORT,
  FinanceCategory.HEALTH,
  FinanceCategory.ENTERTAINMENT,
  FinanceCategory.OTHER_EXPENSE,
];

const INCOME_CATEGORIES: FinanceCategory[] = [
  FinanceCategory.SALARY,
  FinanceCategory.FREELANCE,
  FinanceCategory.OTHER_INCOME,
];

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const addInterval = (dateStr: string, interval: RecurrenceInterval): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  if (interval === 'weekly') {
    date.setDate(date.getDate() + 7);
  } else {
    date.setMonth(date.getMonth() + 1);
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
};

const formatMoney = (value: number) =>
  new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);

const firstCategoryFor = (type: TransactionType) =>
  type === TransactionType.EXPENSE ? FinanceCategory.FOOD : FinanceCategory.SALARY;

// Chart-friendly palette (matches the legend dots + donut segments)
const CATEGORY_COLORS: Record<FinanceCategory, string> = {
  [FinanceCategory.FOOD]: '#f97316',
  [FinanceCategory.CLEANING]: '#06b6d4',
  [FinanceCategory.SHOPPING]: '#a855f7',
  [FinanceCategory.RENT]: '#ef4444',
  [FinanceCategory.BILLS]: '#eab308',
  [FinanceCategory.TRANSPORT]: '#3b82f6',
  [FinanceCategory.HEALTH]: '#10b981',
  [FinanceCategory.ENTERTAINMENT]: '#ec4899',
  [FinanceCategory.OTHER_EXPENSE]: '#64748b',
  [FinanceCategory.SALARY]: '#10b981',
  [FinanceCategory.FREELANCE]: '#3b82f6',
  [FinanceCategory.OTHER_INCOME]: '#64748b',
};

interface TxForm {
  type: TransactionType;
  title: string;
  amount: string;
  category: FinanceCategory;
  date: string;
  notes: string;
}

interface RecurringForm {
  title: string;
  amount: string;
  category: FinanceCategory;
  interval: RecurrenceInterval;
  nextDueDate: string;
  notes: string;
  isActive: boolean;
}

const defaultTxForm = (type: TransactionType = TransactionType.EXPENSE): TxForm => ({
  type,
  title: '',
  amount: '',
  category: firstCategoryFor(type),
  date: todayISO(),
  notes: '',
});

const defaultRecurringForm = (): RecurringForm => ({
  title: '',
  amount: '',
  category: FinanceCategory.RENT,
  interval: 'monthly',
  nextDueDate: todayISO(),
  notes: '',
  isActive: true,
});

interface BreakdownSlice {
  category: FinanceCategory;
  amount: number;
  percent: number;
  color: string;
}

const DonutChart = ({
  slices,
  total,
}: {
  slices: BreakdownSlice[];
  total: number;
}) => {
  const size = 180;
  const stroke = 26;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1e293b"
          strokeWidth={stroke}
        />
        {slices.map((slice) => {
          if (slice.percent <= 0) return null;
          const dash = (slice.percent / 100) * circumference;
          const gap = circumference - dash;
          const circle = (
            <circle
              key={slice.category}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${gap}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          );
          offset += dash;
          return circle;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">
          Total
        </span>
        <span className="text-lg font-bold text-white leading-tight">
          {formatMoney(total)}
        </span>
      </div>
    </div>
  );
};

const FinanceTracker = () => {
  const { currentUser } = useAuth();

  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [recurring, setRecurring] = useState<RecurringExpense[]>([]);
  const [settings, setSettings] = useState<FinanceSettings | null>(null);

  const [tab, setTab] = useState<'EXPENSES' | 'RECURRING' | 'LEDGER'>('EXPENSES');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | FinanceCategory>('ALL');

  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txForm, setTxForm] = useState<TxForm>(defaultTxForm());

  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [editingRecurringId, setEditingRecurringId] = useState<string | null>(null);
  const [recurringForm, setRecurringForm] = useState<RecurringForm>(defaultRecurringForm());

  const [isSaving, setIsSaving] = useState(false);
  const [openingInput, setOpeningInput] = useState('0');

  const settingsInitialized = useRef(false);

  useEffect(() => {
    if (!currentUser) return;
    const unsubTx = financeTransactionService.subscribe(currentUser.uid, setTransactions);
    const unsubRecurring = recurringExpenseService.subscribe(currentUser.uid, setRecurring);
    const unsubSettings = financeSettingsService.subscribe(currentUser.uid, (items) => {
      if (items.length > 0) {
        setSettings(items[0]);
        settingsInitialized.current = true;
      } else if (!settingsInitialized.current) {
        settingsInitialized.current = true;
        const now = new Date().toISOString();
        financeSettingsService.add(
          {
            userId: currentUser.uid,
            openingBalance: 0,
            currency: 'TRY',
            createdAt: now,
            updatedAt: now,
          },
          currentUser.uid
        );
      }
    });

    return () => {
      unsubTx();
      unsubRecurring();
      unsubSettings();
    };
  }, [currentUser]);

  useEffect(() => {
    if (settings) setOpeningInput(String(settings.openingBalance ?? 0));
  }, [settings?.id, settings?.openingBalance]);

  // --- Derived values ---
  const openingBalance = settings?.openingBalance ?? 0;
  const totalIncome = transactions
    .filter((t) => t.type === TransactionType.INCOME)
    .reduce((sum, t) => sum + (t.amount || 0), 0);
  const totalExpense = transactions
    .filter((t) => t.type === TransactionType.EXPENSE)
    .reduce((sum, t) => sum + (t.amount || 0), 0);
  const balance = openingBalance + totalIncome - totalExpense;

  const currentMonth = todayISO().slice(0, 7);
  const monthIncome = transactions
    .filter((t) => t.type === TransactionType.INCOME && t.date?.startsWith(currentMonth))
    .reduce((sum, t) => sum + (t.amount || 0), 0);
  const monthExpense = transactions
    .filter((t) => t.type === TransactionType.EXPENSE && t.date?.startsWith(currentMonth))
    .reduce((sum, t) => sum + (t.amount || 0), 0);

  const sortByDateDesc = (a: FinanceTransaction, b: FinanceTransaction) =>
    (b.date || '').localeCompare(a.date || '') ||
    (b.createdAt || '').localeCompare(a.createdAt || '');

  const expenseTransactions = transactions
    .filter((t) => t.type === TransactionType.EXPENSE)
    .sort(sortByDateDesc);
  const filteredExpenses =
    categoryFilter === 'ALL'
      ? expenseTransactions
      : expenseTransactions.filter((t) => t.category === categoryFilter);
  const ledger = [...transactions].sort(sortByDateDesc);
  const sortedRecurring = [...recurring].sort(
    (a, b) => Number(b.isActive) - Number(a.isActive) || a.nextDueDate.localeCompare(b.nextDueDate)
  );

  // Expense breakdown for the donut chart
  const expenseBreakdown = useMemo(() => {
    const byCategory = new Map<FinanceCategory, number>();
    for (const t of transactions) {
      if (t.type !== TransactionType.EXPENSE) continue;
      byCategory.set(t.category, (byCategory.get(t.category) || 0) + (t.amount || 0));
    }
    const total = Array.from(byCategory.values()).reduce((s, v) => s + v, 0);
    return Array.from(byCategory.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percent: total > 0 ? (amount / total) * 100 : 0,
        color: CATEGORY_COLORS[category] || '#64748b',
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [transactions]);

  const categoryOptions = (type: TransactionType) =>
    (type === TransactionType.EXPENSE ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => ({
      value: c,
      label: c,
    }));

  // --- Opening balance ---
  const commitOpeningBalance = async () => {
    if (!settings) return;
    const value = parseFloat(openingInput);
    if (!Number.isFinite(value)) {
      setOpeningInput(String(settings.openingBalance ?? 0));
      return;
    }
    if (value === settings.openingBalance) return;
    try {
      await financeSettingsService.update(settings.id, { openingBalance: value });
    } catch (err) {
      console.error('Failed to update opening balance:', err);
      alert('Could not update opening balance.');
      setOpeningInput(String(settings.openingBalance ?? 0));
    }
  };

  // --- Transaction modal ---
  const openNewTransaction = (type: TransactionType) => {
    setEditingTxId(null);
    setTxForm(defaultTxForm(type));
    setIsTxModalOpen(true);
  };

  const openEditTransaction = (tx: FinanceTransaction) => {
    setEditingTxId(tx.id);
    setTxForm({
      type: tx.type,
      title: tx.title,
      amount: String(tx.amount ?? ''),
      category: tx.category,
      date: tx.date || todayISO(),
      notes: tx.notes || '',
    });
    setIsTxModalOpen(true);
  };

  const closeTxModal = () => {
    setIsTxModalOpen(false);
    setEditingTxId(null);
  };

  const handleSaveTransaction = async () => {
    if (!currentUser) return;
    const amount = parseFloat(txForm.amount);
    if (!txForm.title.trim()) {
      alert('Please enter a title.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      alert('Please enter a valid amount greater than 0.');
      return;
    }

    setIsSaving(true);
    try {
      const existing = editingTxId ? transactions.find((t) => t.id === editingTxId) : undefined;
      const now = new Date().toISOString();
      const base: Omit<FinanceTransaction, 'id'> = {
        userId: currentUser.uid,
        type: txForm.type,
        title: txForm.title.trim(),
        amount,
        category: txForm.category,
        date: txForm.date || todayISO(),
        notes: txForm.notes.trim() || undefined,
        recurringId: existing?.recurringId,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (editingTxId) {
        await financeTransactionService.update(editingTxId, base);
      } else {
        await financeTransactionService.add(base, currentUser.uid);
      }
      closeTxModal();
    } catch (err) {
      console.error('Error saving transaction:', err);
      alert(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteTransaction = async (tx: FinanceTransaction) => {
    if (!confirm('Delete this transaction?')) return;
    try {
      await financeTransactionService.delete(tx.id);
    } catch (err) {
      console.error('Error deleting transaction:', err);
      alert('Failed to delete transaction.');
    }
  };

  // --- Recurring modal ---
  const openNewRecurring = () => {
    setEditingRecurringId(null);
    setRecurringForm(defaultRecurringForm());
    setIsRecurringModalOpen(true);
  };

  const openEditRecurring = (r: RecurringExpense) => {
    setEditingRecurringId(r.id);
    setRecurringForm({
      title: r.title,
      amount: String(r.amount ?? ''),
      category: r.category,
      interval: r.interval,
      nextDueDate: r.nextDueDate || todayISO(),
      notes: r.notes || '',
      isActive: r.isActive,
    });
    setIsRecurringModalOpen(true);
  };

  const closeRecurringModal = () => {
    setIsRecurringModalOpen(false);
    setEditingRecurringId(null);
  };

  const handleSaveRecurring = async () => {
    if (!currentUser) return;
    const amount = parseFloat(recurringForm.amount);
    if (!recurringForm.title.trim()) {
      alert('Please enter a title.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      alert('Please enter a valid amount greater than 0.');
      return;
    }

    setIsSaving(true);
    try {
      const existing = editingRecurringId
        ? recurring.find((r) => r.id === editingRecurringId)
        : undefined;
      const now = new Date().toISOString();
      const base: Omit<RecurringExpense, 'id'> = {
        userId: currentUser.uid,
        title: recurringForm.title.trim(),
        amount,
        category: recurringForm.category,
        interval: recurringForm.interval,
        nextDueDate: recurringForm.nextDueDate || todayISO(),
        lastPaidDate: existing?.lastPaidDate,
        notes: recurringForm.notes.trim() || undefined,
        isActive: recurringForm.isActive,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (editingRecurringId) {
        await recurringExpenseService.update(editingRecurringId, base);
      } else {
        await recurringExpenseService.add(base, currentUser.uid);
      }
      closeRecurringModal();
    } catch (err) {
      console.error('Error saving recurring expense:', err);
      alert('Failed to save recurring expense.');
    } finally {
      setIsSaving(false);
    }
  };

  const payRecurring = async (r: RecurringExpense) => {
    if (!currentUser) return;
    if (
      !confirm(
        `Mark "${r.title}" as paid? This adds an expense of ${formatMoney(r.amount)} on ${r.nextDueDate}.`
      )
    ) {
      return;
    }
    try {
      const now = new Date().toISOString();
      await financeTransactionService.add(
        {
          userId: currentUser.uid,
          type: TransactionType.EXPENSE,
          title: r.title,
          amount: r.amount,
          category: r.category,
          date: r.nextDueDate,
          notes: r.notes,
          recurringId: r.id,
          createdAt: now,
          updatedAt: now,
        },
        currentUser.uid
      );
      await recurringExpenseService.update(r.id, {
        nextDueDate: addInterval(r.nextDueDate, r.interval),
        lastPaidDate: r.nextDueDate,
      });
    } catch (err) {
      console.error('Error paying recurring expense:', err);
      alert('Failed to record payment.');
    }
  };

  const deleteRecurring = async (r: RecurringExpense) => {
    if (!confirm(`Delete recurring expense "${r.title}"? Past transactions are kept.`)) return;
    try {
      await recurringExpenseService.delete(r.id);
    } catch (err) {
      console.error('Error deleting recurring expense:', err);
      alert('Failed to delete recurring expense.');
    }
  };

  // --- Shared UI helpers ---
  const tabButton = (key: typeof tab, label: string) => (
    <button
      key={key}
      onClick={() => setTab(key)}
      className={`flex-1 min-w-[88px] px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-all ${
        tab === key ? 'bg-surface text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'
      }`}
    >
      {label}
    </button>
  );

  const categoryBadge = (category: FinanceCategory) => (
    <span className="inline-flex items-center text-[11px] sm:text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
      {category}
    </span>
  );

  // --- Render ---
  return (
    <div className="p-4 md:p-8 animate-in fade-in">
      <PageHeader
        title="Finance"
        icon={Wallet}
        action={
          <button
            onClick={() => openNewTransaction(TransactionType.EXPENSE)}
            className="bg-primary hover:bg-blue-600 text-white px-3 py-2 rounded-lg text-sm flex items-center justify-center gap-2"
          >
            <Plus size={16} /> Add Transaction
          </button>
        }
      />

      {/* Balance hero */}
      <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-slate-700 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-slate-400 text-xs sm:text-sm font-semibold uppercase tracking-wide">
              <Wallet size={16} /> Cash Balance
            </div>
            <div
              className={`text-4xl sm:text-5xl font-extrabold mt-2 ${
                balance < 0 ? 'text-red-400' : 'text-white'
              }`}
            >
              {formatMoney(balance)}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-3 text-sm">
              <span className="text-slate-400">Opening balance:</span>
              <input
                type="number"
                step="0.01"
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                onBlur={commitOpeningBalance}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                className="w-28 bg-slate-900/80 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-slate-500 text-xs">Press Enter / tap away to save</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full lg:w-auto">
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 sm:p-4 min-w-[120px]">
              <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold uppercase">
                <TrendingUp size={14} /> Income
              </div>
              <div className="text-lg sm:text-xl font-bold text-emerald-300 mt-1">
                {formatMoney(monthIncome)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">this month</div>
            </div>
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 sm:p-4 min-w-[120px]">
              <div className="flex items-center gap-1.5 text-red-400 text-xs font-semibold uppercase">
                <TrendingDown size={14} /> Expenses
              </div>
              <div className="text-lg sm:text-xl font-bold text-red-300 mt-1">
                {formatMoney(monthExpense)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">this month</div>
            </div>
          </div>
        </div>
      </Card>

      {/* Expense breakdown donut */}
      <Card className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <TrendingDown size={18} className="text-red-400" /> Spending Breakdown
          </h2>
        </div>
        {expenseBreakdown.length === 0 ? (
          <div className="text-center py-6 text-slate-500 text-sm">
            Add an expense to see how your spending is split by category.
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <DonutChart slices={expenseBreakdown} total={totalExpense} />
            <div className="flex-1 w-full space-y-2">
              {expenseBreakdown.map((slice) => (
                <div
                  key={slice.category}
                  className="flex items-center gap-3 text-sm py-1"
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="flex-1 text-slate-300 truncate">{slice.category}</span>
                  <span className="text-slate-500 text-xs tabular-nums w-12 text-right">
                    {slice.percent.toFixed(1)}%
                  </span>
                  <span className="text-slate-300 text-xs font-medium tabular-nums w-24 text-right">
                    {formatMoney(slice.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <button
          onClick={() => openNewTransaction(TransactionType.EXPENSE)}
          className="flex items-center gap-3 p-3 sm:p-4 bg-slate-800 border border-slate-700 rounded-xl hover:border-red-500/50 transition-colors text-left"
        >
          <ArrowDownCircle className="text-red-400 shrink-0" size={22} />
          <div>
            <div className="font-semibold text-slate-200 text-sm sm:text-base">Add Expense</div>
            <div className="text-xs text-slate-500">Market, rent, bills...</div>
          </div>
        </button>
        <button
          onClick={() => openNewTransaction(TransactionType.INCOME)}
          className="flex items-center gap-3 p-3 sm:p-4 bg-slate-800 border border-slate-700 rounded-xl hover:border-emerald-500/50 transition-colors text-left"
        >
          <ArrowUpCircle className="text-emerald-400 shrink-0" size={22} />
          <div>
            <div className="font-semibold text-slate-200 text-sm sm:text-base">Add Cash</div>
            <div className="text-xs text-slate-500">Salary, freelance, other</div>
          </div>
        </button>
        <button
          onClick={openNewRecurring}
          className="flex items-center gap-3 p-3 sm:p-4 bg-slate-800 border border-slate-700 rounded-xl hover:border-blue-500/50 transition-colors text-left"
        >
          <Repeat className="text-blue-400 shrink-0" size={22} />
          <div>
            <div className="font-semibold text-slate-200 text-sm sm:text-base">Add Recurring</div>
            <div className="text-xs text-slate-500">Rent, subscriptions...</div>
          </div>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex p-1 bg-slate-900 rounded-lg mb-6 w-full max-w-md border border-slate-800 overflow-x-auto">
        {tabButton('EXPENSES', 'Expenses')}
        {tabButton('RECURRING', 'Recurring')}
        {tabButton('LEDGER', 'All Transactions')}
      </div>

      {/* Expenses */}
      {tab === 'EXPENSES' && (
        <div>
          <div className="flex flex-wrap gap-2 mb-4">
            <button
              onClick={() => setCategoryFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                categoryFilter === 'ALL'
                  ? 'bg-primary text-white'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              All
            </button>
            {EXPENSE_CATEGORIES.map((category) => (
              <button
                key={category}
                onClick={() => setCategoryFilter(category)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  categoryFilter === category
                    ? 'bg-primary text-white'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredExpenses.length === 0 && (
              <div className="text-center py-10 text-slate-500">
                No expenses yet. Add your first expense to get started.
              </div>
            )}
            {filteredExpenses.map((tx) => (
              <Card key={tx.id} className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                  <ArrowDownCircle className="text-red-400" size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-white text-[15px] sm:text-base break-words">
                        {tx.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-slate-400">
                        {categoryBadge(tx.category)}
                        <span className="text-[11px] sm:text-xs">{tx.date}</span>
                        {tx.recurringId && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-blue-300">
                            <Repeat size={11} /> Recurring
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-red-400 whitespace-nowrap">
                        -{formatMoney(tx.amount)}
                      </div>
                    </div>
                  </div>
                  {tx.notes && (
                    <p className="text-xs sm:text-sm text-slate-500 mt-2 line-clamp-2">
                      {tx.notes}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEditTransaction(tx)}
                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50"
                    aria-label="Edit expense"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => deleteTransaction(tx)}
                    className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    aria-label="Delete expense"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Recurring */}
      {tab === 'RECURRING' && (
        <div className="space-y-3">
          {sortedRecurring.length === 0 && (
            <div className="text-center py-10 text-slate-500">
              No recurring expenses yet. Add rent or a subscription to automate it.
            </div>
          )}
          {sortedRecurring.map((r) => {
            const overdue = r.isActive && r.nextDueDate < todayISO();
            return (
              <Card key={r.id} className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-white text-[15px] sm:text-base break-words">
                          {r.title}
                        </p>
                        {!r.isActive && (
                          <span className="text-[10px] uppercase font-bold text-slate-500 border border-slate-700 px-1.5 py-0.5 rounded">
                            Paused
                          </span>
                        )}
                        {overdue && (
                          <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold text-orange-300 bg-orange-500/15 border border-orange-500/40 px-1.5 py-0.5 rounded">
                            <AlertCircle size={10} /> Overdue
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        {categoryBadge(r.category)}
                        <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-slate-400">
                          <Repeat size={12} /> {r.interval === 'weekly' ? 'Weekly' : 'Monthly'}
                        </span>
                        <span className="text-[11px] sm:text-xs text-slate-400">
                          Next: <span className={overdue ? 'text-orange-300' : 'text-slate-300'}>{r.nextDueDate}</span>
                        </span>
                      </div>
                      {r.lastPaidDate && (
                        <div className="text-[11px] text-slate-500 mt-1">Last paid: {r.lastPaidDate}</div>
                      )}
                      {r.notes && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{r.notes}</p>}
                    </div>
                    <div className="font-bold text-slate-200 whitespace-nowrap">
                      {formatMoney(r.amount)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => payRecurring(r)}
                    disabled={!r.isActive}
                    className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium px-3 py-2 rounded-lg transition"
                  >
                    <CheckCircle2 size={16} /> Paid
                  </button>
                  <button
                    onClick={() => openEditRecurring(r)}
                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50"
                    aria-label="Edit recurring expense"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => deleteRecurring(r)}
                    className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    aria-label="Delete recurring expense"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Ledger */}
      {tab === 'LEDGER' && (
        <div className="space-y-3">
          {ledger.length === 0 && (
            <div className="text-center py-10 text-slate-500">No transactions yet.</div>
          )}
          {ledger.map((tx) => {
            const isIncome = tx.type === TransactionType.INCOME;
            return (
              <Card key={tx.id} className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                    isIncome
                      ? 'bg-emerald-500/10 border-emerald-500/20'
                      : 'bg-red-500/10 border-red-500/20'
                  }`}
                >
                  {isIncome ? (
                    <ArrowUpCircle className="text-emerald-400" size={20} />
                  ) : (
                    <ArrowDownCircle className="text-red-400" size={20} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-white text-[15px] sm:text-base break-words">
                        {tx.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-slate-400">
                        {categoryBadge(tx.category)}
                        <span className="text-[11px] sm:text-xs">{tx.date}</span>
                      </div>
                    </div>
                    <div
                      className={`font-bold whitespace-nowrap ${
                        isIncome ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {formatMoney(tx.amount)}
                    </div>
                  </div>
                  {tx.notes && (
                    <p className="text-xs sm:text-sm text-slate-500 mt-2 line-clamp-2">{tx.notes}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEditTransaction(tx)}
                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50"
                    aria-label="Edit transaction"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => deleteTransaction(tx)}
                    className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    aria-label="Delete transaction"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Transaction Modal */}
      <Modal
        isOpen={isTxModalOpen}
        onClose={closeTxModal}
        title={
          editingTxId
            ? txForm.type === TransactionType.INCOME
              ? 'Edit Cash Entry'
              : 'Edit Expense'
            : txForm.type === TransactionType.INCOME
            ? 'Add Cash'
            : 'Add Expense'
        }
      >
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() =>
              setTxForm((f) => ({
                ...f,
                type: TransactionType.EXPENSE,
                category: firstCategoryFor(TransactionType.EXPENSE),
              }))
            }
            className={`py-2 rounded-lg text-sm font-medium transition-colors ${
              txForm.type === TransactionType.EXPENSE
                ? 'bg-red-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() =>
              setTxForm((f) => ({
                ...f,
                type: TransactionType.INCOME,
                category: firstCategoryFor(TransactionType.INCOME),
              }))
            }
            className={`py-2 rounded-lg text-sm font-medium transition-colors ${
              txForm.type === TransactionType.INCOME
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Cash In
          </button>
        </div>

        <Input
          label="Title"
          value={txForm.title}
          onChange={(e) => setTxForm((f) => ({ ...f, title: e.target.value }))}
          placeholder={txForm.type === TransactionType.EXPENSE ? 'e.g. Weekly groceries' : 'e.g. Salary'}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Input
            label="Amount (₺)"
            type="number"
            step="0.01"
            min="0"
            value={txForm.amount}
            onChange={(e) => setTxForm((f) => ({ ...f, amount: e.target.value }))}
            placeholder="0.00"
          />
          <Input
            label="Date"
            type="date"
            value={txForm.date}
            onChange={(e) => setTxForm((f) => ({ ...f, date: e.target.value }))}
          />
        </div>

        <Select
          label="Category"
          value={txForm.category}
          onChange={(e) =>
            setTxForm((f) => ({ ...f, category: e.target.value as FinanceCategory }))
          }
          options={categoryOptions(txForm.type)}
        />

        <TextArea
          label="Notes (Optional)"
          value={txForm.notes}
          onChange={(e) => setTxForm((f) => ({ ...f, notes: e.target.value }))}
          placeholder="What was this for?"
        />

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={closeTxModal}
            className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg font-medium"
            disabled={isSaving}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveTransaction}
            className="bg-primary hover:bg-blue-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </Modal>

      {/* Recurring Modal */}
      <Modal
        isOpen={isRecurringModalOpen}
        onClose={closeRecurringModal}
        title={editingRecurringId ? 'Edit Recurring Expense' : 'Add Recurring Expense'}
      >
        <Input
          label="Title"
          value={recurringForm.title}
          onChange={(e) => setRecurringForm((f) => ({ ...f, title: e.target.value }))}
          placeholder="e.g. Rent"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Input
            label="Amount (₺)"
            type="number"
            step="0.01"
            min="0"
            value={recurringForm.amount}
            onChange={(e) => setRecurringForm((f) => ({ ...f, amount: e.target.value }))}
            placeholder="0.00"
          />
          <Input
            label="Next Due Date"
            type="date"
            value={recurringForm.nextDueDate}
            onChange={(e) => setRecurringForm((f) => ({ ...f, nextDueDate: e.target.value }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Select
            label="Category"
            value={recurringForm.category}
            onChange={(e) =>
              setRecurringForm((f) => ({ ...f, category: e.target.value as FinanceCategory }))
            }
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c }))}
          />
          <Select
            label="Repeats"
            value={recurringForm.interval}
            onChange={(e) =>
              setRecurringForm((f) => ({
                ...f,
                interval: e.target.value as RecurrenceInterval,
              }))
            }
            options={[
              { value: 'monthly', label: 'Monthly' },
              { value: 'weekly', label: 'Weekly' },
            ]}
          />
        </div>

        <TextArea
          label="Notes (Optional)"
          value={recurringForm.notes}
          onChange={(e) => setRecurringForm((f) => ({ ...f, notes: e.target.value }))}
          placeholder="Details..."
        />

        <label className="flex items-center gap-2 text-sm text-slate-300 mb-4">
          <input
            type="checkbox"
            checked={recurringForm.isActive}
            onChange={(e) => setRecurringForm((f) => ({ ...f, isActive: e.target.checked }))}
            className="rounded"
          />
          Active
        </label>

        <div className="mt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={closeRecurringModal}
            className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg font-medium"
            disabled={isSaving}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveRecurring}
            className="bg-primary hover:bg-blue-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default FinanceTracker;
