export type SplitType = "personal" | "equal" | "exact";

export type Category =
  | "Food & Dining"
  | "Travel & Transport"
  | "Shopping"
  | "Bills & Utilities"
  | "Entertainment"
  | "Health"
  | "Rent & Housing"
  | "Other";

export interface SplitShare {
  name: string;
  amount: number;
}

export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  amount: number;
  category: Category;
  paidBy: string; // "You" or friend's name
  splitType: SplitType;
  splits: SplitShare[]; // empty for personal, otherwise who owes what share
  notes?: string;
}

export interface Friend {
  id: string;
  name: string;
  upiOrNote?: string;
}

export interface Settlement {
  id: string;
  date: string;
  from: string;
  to: string;
  amount: number;
  note?: string;
}

export interface FriendBalance {
  name: string;
  /** Positive = friend owes you; Negative = you owe friend */
  netBalance: number;
}
