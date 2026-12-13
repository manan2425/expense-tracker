"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Users,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Trash2,
  Search,
  ExternalLink,
  RefreshCw,
  UserPlus,
  Download,
} from "lucide-react";
import type { Expense, Friend, Settlement } from "@/types/expense";
import {
  calculateFriendBalances,
  getYourShareOfExpense,
  DEMO_EXPENSES,
  DEMO_FRIENDS,
  DEMO_SETTLEMENTS,
} from "@/lib/balances";
import { AddExpenseModal } from "@/components/AddExpenseModal";

const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1kP-sfgEu94ahEoyYKYsBytGNNBfHsu915ffO1CI6Iu8/edit?gid=0#gid=0";

export default function HomePage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [mode, setMode] = useState<"demo" | "sheets">("demo");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "personal" | "shared">("all");
  const [newFriendName, setNewFriendName] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [expRes, frRes, setRes] = await Promise.all([
        fetch("/api/expenses").then((r) => r.json()),
        fetch("/api/friends").then((r) => r.json()),
        fetch("/api/settlements").then((r) => r.json()),
      ]);

      if (expRes.mode === "sheets") {
        setMode("sheets");
        setExpenses(expRes.expenses || []);
        setFriends(frRes.friends || []);
        setSettlements(setRes.settlements || []);
      } else {
        setMode("demo");
        setExpenses(DEMO_EXPENSES);
        setFriends(DEMO_FRIENDS);
        setSettlements(DEMO_SETTLEMENTS);
      }
    } catch (err) {
      console.error("Failed to load data:", err);
      setMode("demo");
      setExpenses(DEMO_EXPENSES);
      setFriends(DEMO_FRIENDS);
      setSettlements(DEMO_SETTLEMENTS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddExpense = async (expense: Expense) => {
    setExpenses((prev) => [expense, ...prev]);
    await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(expense),
    });
  };

  const handleDeleteExpense = async (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    await fetch(`/api/expenses?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFriendName.trim()) return;
    const friend: Friend = {
      id: `f-${Date.now()}`,
      name: newFriendName.trim(),
    };
    setFriends((prev) => [...prev, friend]);
    setNewFriendName("");
    await fetch("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(friend),
    });
  };

  const handleSettleUp = async (friendName: string, netBalance: number) => {
    if (netBalance === 0) return;
    const settlement: Settlement = {
      id: `set-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      from: netBalance < 0 ? "You" : friendName,
      to: netBalance < 0 ? friendName : "You",
      amount: Math.abs(netBalance),
      note: "Settled via Expense Tracker",
    };
    setSettlements((prev) => [...prev, settlement]);
    await fetch("/api/settlements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settlement),
    });
  };

  const friendBalances = useMemo(
    () => calculateFriendBalances(expenses, friends, settlements),
    [expenses, friends, settlements]
  );

  const totalYouAreOwed = useMemo(
    () => friendBalances.filter((b) => b.netBalance > 0).reduce((s, b) => s + b.netBalance, 0),
    [friendBalances]
  );

  const totalYouOwe = useMemo(
    () =>
      friendBalances
        .filter((b) => b.netBalance < 0)
        .reduce((s, b) => s + Math.abs(b.netBalance), 0),
    [friendBalances]
  );

  const totalYourSpend = useMemo(
    () => expenses.reduce((sum, exp) => sum + getYourShareOfExpense(exp), 0),
    [expenses]
  );

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of expenses) {
      const share = getYourShareOfExpense(exp);
      if (share > 0) {
        map.set(exp.category, (map.get(exp.category) || 0) + share);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const matchesSearch =
        exp.title.toLowerCase().includes(search.toLowerCase()) ||
        exp.category.toLowerCase().includes(search.toLowerCase()) ||
        exp.paidBy.toLowerCase().includes(search.toLowerCase());
      const matchesType =
        filterType === "all" ||
        (filterType === "personal" && exp.splitType === "personal") ||
        (filterType === "shared" && exp.splitType !== "personal");
      return matchesSearch && matchesType;
    });
  }, [expenses, search, filterType]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, { date: string; total: number; items: Expense[] }>();
    const sorted = [...filteredExpenses]
      .reverse()
      .sort((a, b) => b.date.localeCompare(a.date));
    for (const exp of sorted) {
      const existing = groups.get(exp.date) || { date: exp.date, total: 0, items: [] };
      existing.total += getYourShareOfExpense(exp);
      existing.items.push(exp);
      groups.set(exp.date, existing);
    }
    return Array.from(groups.values());
  }, [filteredExpenses]);

  const [todayLocal, setTodayLocal] = useState("");
  const [monthlyBudget, setMonthlyBudget] = useState<number>(15000);
  const [editingBudget, setEditingBudget] = useState(false);
  const [startingBalance, setStartingBalance] = useState<number>(0);
  const [editingBalance, setEditingBalance] = useState(false);
  const [totalCredits, setTotalCredits] = useState<number>(0);
  const [creditInput, setCreditInput] = useState("");
  const [showCreditBox, setShowCreditBox] = useState(false);

  useEffect(() => {
    setTodayLocal(new Date().toLocaleDateString("en-CA"));
    const saved = localStorage.getItem("expense_tracker_budget");
    if (saved && !isNaN(Number(saved))) {
      setMonthlyBudget(Number(saved));
    }
    const savedBal = localStorage.getItem("expense_tracker_starting_balance");
    if (savedBal && !isNaN(Number(savedBal))) {
      setStartingBalance(Number(savedBal));
    }
    const savedCredits = localStorage.getItem("expense_tracker_credits");
    if (savedCredits && !isNaN(Number(savedCredits))) {
      setTotalCredits(Number(savedCredits));
    }
  }, []);

  const handleSaveStartingBalance = (val: number) => {
    setStartingBalance(val);
    localStorage.setItem("expense_tracker_starting_balance", String(val));
    setEditingBalance(false);
  };

  const handleAddCredit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(creditInput);
    if (isNaN(amt) || amt <= 0) return;
    const next = totalCredits + amt;
    setTotalCredits(next);
    localStorage.setItem("expense_tracker_credits", String(next));
    setCreditInput("");
    setShowCreditBox(false);
  };

  const handleSaveBudget = (val: number) => {
    const clean = Math.max(0, val);
    setMonthlyBudget(clean);
    localStorage.setItem("expense_tracker_budget", String(clean));
    setEditingBudget(false);
  };

  const handleExportCSV = () => {
    const headers = ["Date", "Title", "Category", "Paid By", "Split Type", "Total Amount", "Your Share"];
    const rows = filteredExpenses.map((e) => [
      e.date,
      `"${e.title.replace(/"/g, '""')}"`,
      e.category,
      e.paidBy,
      e.splitType,
      e.amount,
      getYourShareOfExpense(e),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `expenses-${todayLocal || "export"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const todaySpend = useMemo(
    () =>
      todayLocal
        ? expenses
            .filter((exp) => exp.date === todayLocal)
            .reduce((sum, exp) => sum + getYourShareOfExpense(exp), 0)
        : 0,
    [expenses, todayLocal]
  );

  const formatDDMMYYYY = (dateStr: string) => {
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const formatDayLabel = (dateStr: string) => {
    const formatted = formatDDMMYYYY(dateStr);
    if (todayLocal && dateStr === todayLocal) return `Today (${formatted})`;
    if (todayLocal) {
      const yesterday = new Date(Date.now() - 86400000).toLocaleDateString("en-CA");
      if (dateStr === yesterday) return `Yesterday (${formatted})`;
    }
    return formatted;
  };

  const currentBalance = startingBalance + totalCredits - totalYourSpend;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
                Expense Tracker
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block">
                Personal &amp; Splitwise Dashboard • Google Sheets
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                mode === "sheets"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  mode === "sheets" ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {mode === "sheets" ? "Live: Google Sheets" : "Demo Mode (Local)"}
            </span>

            <a
              href={SHEET_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50"
            >
              Open Sheet
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              onClick={loadData}
              title="Refresh from Google Sheets"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 border border-slate-200 bg-white"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6 pb-20 sm:pb-6">
        {/* Current Balance Banner */}
        <div className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-slate-500">Current Balance</p>
              <button
                onClick={() => setEditingBalance((v) => !v)}
                className="text-[11px] font-medium text-emerald-600 hover:text-emerald-700"
              >
                {editingBalance ? "Cancel" : "Set Opening"}
              </button>
            </div>
            {editingBalance ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = (e.currentTarget.elements.namedItem("opening") as HTMLInputElement).value;
                  handleSaveStartingBalance(Number(val) || 0);
                }}
                className="flex items-center gap-2 mt-1.5"
              >
                <input
                  name="opening"
                  type="number"
                  step="0.01"
                  defaultValue={startingBalance}
                  className="w-36 rounded-xl border border-slate-200 px-3 py-1.5 text-sm text-slate-900"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-600 text-white"
                >
                  Save
                </button>
              </form>
            ) : (
              <p
                className={`mt-1 text-2xl sm:text-3xl font-bold ${
                  currentBalance >= 0 ? "text-slate-900" : "text-rose-600"
                }`}
              >
                ₹{currentBalance.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </p>
            )}
            <p className="mt-0.5 text-[11px] text-slate-400">
              Opening: ₹{startingBalance.toLocaleString("en-IN")} + Credits: ₹
              {totalCredits.toLocaleString("en-IN")} − Debits: ₹
              {totalYourSpend.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {showCreditBox ? (
              <form onSubmit={handleAddCredit} className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="Credit ₹..."
                  value={creditInput}
                  onChange={(e) => setCreditInput(e.target.value)}
                  className="w-28 rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreditBox(false)}
                  className="px-2 py-1.5 rounded-xl text-xs text-slate-500 hover:bg-slate-100"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                onClick={() => setShowCreditBox(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
              >
                + Credit
              </button>
            )}
            <button
              onClick={() => setShowAddModal(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
            >
              − Debit
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-white p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">Today&apos;s Spend</p>
            <p className="mt-1 text-lg sm:text-2xl font-bold text-slate-900">
              ₹{todaySpend.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Total: ₹{totalYourSpend.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500">You Are Owed</p>
              <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-lg sm:text-2xl font-bold text-emerald-600">
              ₹{totalYouAreOwed.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 hidden sm:block">From friends</p>
          </div>

          <div className="rounded-2xl bg-white p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500">You Owe</p>
              <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-600" />
            </div>
            <p className="mt-1 text-lg sm:text-2xl font-bold text-rose-600">
              ₹{totalYouOwe.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 hidden sm:block">To friends</p>
          </div>

          <div className="rounded-2xl bg-white p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500">Net Split Balance</p>
            <p
              className={`mt-1 text-lg sm:text-2xl font-bold ${
                totalYouAreOwed - totalYouOwe >= 0 ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {totalYouAreOwed - totalYouOwe >= 0 ? "+" : "-"}₹
              {Math.abs(totalYouAreOwed - totalYouOwe).toLocaleString("en-IN", {
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 hidden sm:block">Overall with friends</p>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Expenses List */}
          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">Recent Expenses</h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportCSV}
                  title="Export CSV"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">CSV</span>
                </button>
                <div className="relative flex-1 sm:w-52">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search expenses..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as "all" | "personal" | "shared")}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 bg-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="all">All</option>
                  <option value="personal">Personal</option>
                  <option value="shared">Shared</option>
                </select>
              </div>
            </div>

            <div>
              {groupedByDay.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No expenses found. Click &ldquo;Add Expense&rdquo; to log one!
                </div>
              ) : (
                groupedByDay.map((group) => (
                  <div key={group.date}>
                    <div className="px-4 sm:px-5 py-2 bg-slate-50 border-y border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">
                        {formatDayLabel(group.date)}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        Day total: ₹{group.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {group.items.map((exp) => (
                        <div
                          key={exp.id}
                          className="p-3.5 sm:px-5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-slate-900 truncate">{exp.title}</p>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  exp.splitType === "personal"
                                    ? "bg-slate-100 text-slate-600"
                                    : "bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                {exp.splitType === "personal" ? "Personal" : `Split (${exp.splitType})`}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {exp.category} • Paid by{" "}
                              <span className="font-medium text-slate-700">{exp.paidBy}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right">
                              <p className="text-sm font-semibold text-slate-900">
                                ₹{(exp.amount ?? 0).toLocaleString("en-IN")}
                              </p>
                              {exp.splitType !== "personal" && (
                                <p className="text-[11px] text-slate-400">
                                  Your share: ₹{getYourShareOfExpense(exp).toLocaleString("en-IN")}
                                </p>
                              )}
                            </div>
                            <button
                              onClick={() => handleDeleteExpense(exp.id)}
                              title="Delete expense"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Splitwise Friends + Category Breakdown */}
          <div className="space-y-6">
            {/* Friends & Balances */}
            <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600" />
                  <h2 className="text-base font-semibold text-slate-900">Friends &amp; Splits</h2>
                </div>
              </div>

              <div className="space-y-2.5">
                {friendBalances.length === 0 ? (
                  <p className="text-xs text-slate-500">No friends added yet.</p>
                ) : (
                  friendBalances.map((fb) => (
                    <div
                      key={fb.name}
                      className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900">{fb.name}</p>
                        <p
                          className={`text-xs font-medium ${
                            fb.netBalance > 0
                              ? "text-emerald-600"
                              : fb.netBalance < 0
                              ? "text-rose-600"
                              : "text-slate-400"
                          }`}
                        >
                          {fb.netBalance > 0
                            ? `Owes you ₹${fb.netBalance.toLocaleString("en-IN")}`
                            : fb.netBalance < 0
                            ? `You owe ₹${Math.abs(fb.netBalance).toLocaleString("en-IN")}`
                            : "Settled up"}
                        </p>
                      </div>
                      {fb.netBalance !== 0 ? (
                        <button
                          onClick={() => handleSettleUp(fb.name, fb.netBalance)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200"
                        >
                          Settle Up
                        </button>
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      )}
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddFriend} className="flex gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="Add friend name..."
                  value={newFriendName}
                  onChange={(e) => setNewFriendName(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-900 text-white hover:bg-slate-800"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>
            </div>

            {/* Monthly Budget */}
            <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Monthly Budget</h2>
                <button
                  onClick={() => setEditingBudget((v) => !v)}
                  className="text-xs font-medium text-emerald-600 hover:text-emerald-700"
                >
                  {editingBudget ? "Cancel" : "Edit"}
                </button>
              </div>
              {editingBudget ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const input = (e.currentTarget.elements.namedItem("budget") as HTMLInputElement).value;
                    handleSaveBudget(Number(input) || 0);
                  }}
                  className="flex gap-2"
                >
                  <input
                    name="budget"
                    type="number"
                    defaultValue={monthlyBudget}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-600 text-white"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">
                      Spent: ₹{totalYourSpend.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                    </span>
                    <span className="font-medium text-slate-900">
                      Limit: ₹{monthlyBudget.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        totalYourSpend > monthlyBudget ? "bg-rose-500" : "bg-emerald-500"
                      }`}
                      style={{
                        width: `${Math.min(100, monthlyBudget > 0 ? Math.round((totalYourSpend / monthlyBudget) * 100) : 0)}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {monthlyBudget >= totalYourSpend
                      ? `₹${(monthlyBudget - totalYourSpend).toLocaleString("en-IN", { maximumFractionDigits: 0 })} remaining`
                      : `Over budget by ₹${(totalYourSpend - monthlyBudget).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`}
                  </p>
                </>
              )}
            </div>

            {/* Category Breakdown */}
            <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">Spend by Category</h2>
              {categoryTotals.length === 0 ? (
                <p className="text-xs text-slate-500">No spending data yet.</p>
              ) : (
                <div className="space-y-3">
                  {categoryTotals.map(([cat, amt]) => {
                    const pct = totalYourSpend > 0 ? Math.round((amt / totalYourSpend) * 100) : 0;
                    const currentBalance = startingBalance + totalCredits - totalYourSpend;

  return (
                      <div key={cat} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-700">{cat}</span>
                          <span className="text-slate-500">
                            ₹{amt.toLocaleString("en-IN")} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Floating Add Button */}
      <button
        onClick={() => setShowAddModal(true)}
        className="sm:hidden fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-emerald-600 text-white shadow-lg flex items-center justify-center hover:bg-emerald-700 active:scale-95 transition"
        aria-label="Add Expense"
      >
        <Plus className="w-6 h-6" />
      </button>

      {showAddModal && (
        <AddExpenseModal
          friends={friends}
          onClose={() => setShowAddModal(false)}
          onSave={handleAddExpense}
        />
      )}
    </div>
  );
}
