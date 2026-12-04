import type { Expense, Friend, FriendBalance, Settlement } from "@/types/expense";

export function calculateFriendBalances(
  expenses: Expense[],
  friends: Friend[],
  settlements: Settlement[]
): FriendBalance[] {
  const map = new Map<string, number>();
  for (const f of friends) {
    map.set(f.name, 0);
  }

  for (const exp of expenses) {
    if (exp.splitType === "personal" || exp.splits.length === 0) continue;

    if (exp.paidBy === "You") {
      for (const share of exp.splits) {
        if (share.name !== "You") {
          map.set(share.name, (map.get(share.name) || 0) + share.amount);
        }
      }
    } else {
      // A friend paid; check "You"'s share
      const yourShare = exp.splits.find((s) => s.name === "You");
      if (yourShare) {
        map.set(exp.paidBy, (map.get(exp.paidBy) || 0) - yourShare.amount);
      }
    }
  }

  for (const s of settlements) {
    if (s.from === "You" && s.to !== "You") {
      // You paid friend -> reduces what you owe (increases netBalance)
      map.set(s.to, (map.get(s.to) || 0) + s.amount);
    } else if (s.to === "You" && s.from !== "You") {
      // Friend paid you -> reduces what friend owes you (decreases netBalance)
      map.set(s.from, (map.get(s.from) || 0) - s.amount);
    }
  }

  return Array.from(map.entries()).map(([name, netBalance]) => ({
    name,
    netBalance: Math.round(netBalance * 100) / 100,
  }));
}

export function getYourShareOfExpense(exp: Expense): number {
  if (exp.splitType === "personal" || exp.splits.length === 0) {
    return exp.paidBy === "You" ? exp.amount : 0;
  }
  const yourShare = exp.splits.find((s) => s.name === "You");
  return yourShare ? yourShare.amount : 0;
}

export const DEMO_FRIENDS: Friend[] = [
  { id: "f-1", name: "Aarav", upiOrNote: "aarav@upi" },
  { id: "f-2", name: "Priya", upiOrNote: "priya@upi" },
  { id: "f-3", name: "Rohan", upiOrNote: "rohan@upi" },
];

export const DEMO_EXPENSES: Expense[] = [
  {
    id: "e-1",
    date: "2026-12-04",
    title: "Dinner at Mainland China",
    amount: 2400,
    category: "Food & Dining",
    paidBy: "You",
    splitType: "equal",
    splits: [
      { name: "You", amount: 800 },
      { name: "Aarav", amount: 800 },
      { name: "Priya", amount: 800 },
    ],
    notes: "Team dinner",
  },
  {
    id: "e-2",
    date: "2026-12-03",
    title: "Uber to Airport",
    amount: 650,
    category: "Travel & Transport",
    paidBy: "Aarav",
    splitType: "equal",
    splits: [
      { name: "You", amount: 325 },
      { name: "Aarav", amount: 325 },
    ],
  },
  {
    id: "e-3",
    date: "2026-12-02",
    title: "Monthly Wi-Fi & Fiber",
    amount: 999,
    category: "Bills & Utilities",
    paidBy: "You",
    splitType: "personal",
    splits: [],
  },
  {
    id: "e-4",
    date: "2026-12-01",
    title: "Movie Tickets + Popcorn",
    amount: 1200,
    category: "Entertainment",
    paidBy: "You",
    splitType: "exact",
    splits: [
      { name: "You", amount: 500 },
      { name: "Rohan", amount: 700 },
    ],
  },
];

export const DEMO_SETTLEMENTS: Settlement[] = [];
