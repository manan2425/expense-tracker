"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Category, Expense, Friend, SplitShare, SplitType } from "@/types/expense";

const CATEGORIES: Category[] = [
  "Food & Dining",
  "Travel & Transport",
  "Shopping",
  "Bills & Utilities",
  "Entertainment",
  "Health",
  "Rent & Housing",
  "Other",
];

interface AddExpenseModalProps {
  friends: Friend[];
  onClose: () => void;
  onSave: (expense: Expense) => Promise<void>;
}

export function AddExpenseModal({ friends, onClose, onSave }: AddExpenseModalProps) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [category, setCategory] = useState<Category>("Food & Dining");
  const [paidBy, setPaidBy] = useState("You");
  const [splitType, setSplitType] = useState<SplitType>("personal");
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const toggleFriend = (name: string) => {
    setSelectedFriends((prev) =>
      prev.includes(name) ? prev.filter((f) => f !== name) : [...prev, name]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (!title.trim() || isNaN(numAmount) || numAmount <= 0) return;

    let splits: SplitShare[] = [];
    if (splitType === "equal") {
      const participants = Array.from(new Set(["You", ...selectedFriends]));
      const share = Math.round((numAmount / participants.length) * 100) / 100;
      splits = participants.map((name) => ({ name, amount: share }));
    } else if (splitType === "exact") {
      const participants = Array.from(new Set(["You", ...selectedFriends]));
      splits = participants.map((name) => ({
        name,
        amount: parseFloat(exactAmounts[name] || "0") || 0,
      }));
    }

    setSaving(true);
    try {
      await onSave({
        id: `exp-${Date.now()}`,
        date,
        title: title.trim(),
        amount: numAmount,
        category,
        paidBy,
        splitType,
        splits,
        notes: notes.trim() || undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-900">Add Expense</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
            <input
              type="text"
              required
              placeholder="e.g., Dinner at Mainland China"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-emerald-500 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Paid By</label>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="You">You</option>
                {friends.map((f) => (
                  <option key={f.id} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Split Type</label>
            <div className="grid grid-cols-3 gap-2">
              {(["personal", "equal", "exact"] as SplitType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSplitType(type)}
                  className={`py-2 px-3 rounded-xl text-xs font-medium capitalize border transition ${
                    splitType === type
                      ? "bg-emerald-50 border-emerald-500 text-emerald-700"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {type === "personal" ? "Personal" : type === "equal" ? "Split Equally" : "Exact Amounts"}
                </button>
              ))}
            </div>
          </div>

          {splitType !== "personal" && (
            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200 space-y-2.5">
              <p className="text-xs font-medium text-slate-600">
                Select friends to split with (You are included):
              </p>
              {friends.length === 0 ? (
                <p className="text-xs text-slate-500">Add friends in the Friends panel first.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {friends.map((f) => {
                    const active = selectedFriends.includes(f.name);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => toggleFriend(f.name)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
                          active
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {splitType === "exact" && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  {["You", ...selectedFriends].map((name) => (
                    <div key={name} className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700">{name}</span>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={exactAmounts[name] || ""}
                        onChange={(e) =>
                          setExactAmounts((prev) => ({ ...prev, [name]: e.target.value }))
                        }
                        className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Notes (optional)</label>
            <input
              type="text"
              placeholder="Any extra details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
