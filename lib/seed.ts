import type { Bill, Profile, Trip } from "./types";

export const SEED_PROFILE: Profile = {
  name: "ปุ๊",
  fullName: "Pu Chaidee",
  email: "pu.chaidee@gmail.com",
  country: "TH",
  currency: "THB",
};

/** Receipt defaults applied to equal-split expenses (mirrors saveExpense). */
const EQUAL_RECEIPT = {
  discountType: "percent" as const,
  foodDiscountPct: "",
  foodDiscount: "",
  discountSplit: "proportional" as const,
  serviceRate: "",
  vatRate: "",
};

export const SEED_TRIPS: Trip[] = [
  {
    id: "t1",
    name: "โตเกียว 2026",
    meta: "15–20 มี.ค. · 4 คน",
    currency: "JPY",
    currencies: ["JPY", "THB"],
    icon: "🗼",
    iconBg: "#e7eff0",
    payments: [],
    members: [
      { id: "m1", name: "ปุ๊ (คุณ)", initial: "ปุ๊", color: "#4c6138", role: "เจ้าของทริป", status: "joined" },
      { id: "m2", name: "แบงค์", initial: "B", color: "#c26b4f", role: "สมาชิก", status: "joined" },
      { id: "m3", name: "มิ้นท์", initial: "M", color: "#4f6d8c", role: "สมาชิก", status: "joined" },
      { id: "m4", name: "พลอย", initial: "พ", color: "#7d5c8c", role: "สมาชิก", status: "pending" },
    ],
    expenses: [
      {
        id: "e1", title: "โรงแรม Shinjuku", icon: "🏨", amount: 48000, currency: "JPY", date: "2026-03-15",
        paidBy: "m1", splitMode: "equal", participants: ["m1", "m2", "m3", "m4"], items: [],
        ...EQUAL_RECEIPT,
      },
      {
        id: "e2", title: "JR Pass 5 วัน", icon: "🚄", amount: 29000, currency: "JPY", date: "2026-03-16",
        paidBy: "m3", splitMode: "equal", participants: ["m1", "m2", "m3", "m4"], items: [],
        ...EQUAL_RECEIPT,
      },
      {
        id: "e3", title: "Izakaya มื้อเย็น", icon: "🍶", amount: 12800, currency: "JPY", date: "2026-03-17",
        paidBy: "m4", splitMode: "items", participants: ["m1", "m2", "m3", "m4"],
        discountType: "percent", foodDiscountPct: "", foodDiscount: "", discountSplit: "proportional", serviceRate: "10", vatRate: "",
        items: [
          { id: "i1", name: "Yakitori เซ็ต", price: 2800, claimedBy: ["m2", "m3"], alcohol: false },
          { id: "i2", name: "Sashimi รวม", price: 3200, claimedBy: ["m1", "m4"], alcohol: false },
          { id: "i3", name: "Gyoza", price: 1400, claimedBy: ["m1", "m2"], alcohol: false },
          { id: "i4", name: "เบียร์ x4", price: 2400, claimedBy: ["m1", "m2", "m3", "m4"], alcohol: true },
          { id: "i5", name: "สาเก", price: 2200, claimedBy: ["m1", "m4"], alcohol: true },
          { id: "i6", name: "ข้าวปั้น", price: 800, claimedBy: [], alcohol: false },
        ],
      },
      {
        id: "e4", title: "Uniqlo ช้อปปิ้ง", icon: "🛍️", amount: 8500, currency: "JPY", date: "2026-03-18",
        paidBy: "m2", splitMode: "equal", participants: ["m2"], items: [],
        ...EQUAL_RECEIPT,
      },
    ],
  },
  {
    id: "t2",
    name: "เชียงใหม่ Weekend",
    meta: "8–10 ก.พ. · 3 คน",
    currency: "THB",
    currencies: ["THB"],
    icon: "⛰️",
    iconBg: "#eef1e6",
    payments: [],
    members: [
      { id: "m1", name: "ปุ๊ (คุณ)", initial: "ปุ๊", color: "#4c6138", role: "เจ้าของทริป", status: "joined" },
      { id: "m2", name: "แบงค์", initial: "B", color: "#c26b4f", role: "สมาชิก", status: "joined" },
      { id: "m3", name: "มิ้นท์", initial: "M", color: "#4f6d8c", role: "สมาชิก", status: "joined" },
    ],
    expenses: [
      {
        id: "e1", title: "ที่พัก 2 คืน", icon: "🏡", amount: 3600, currency: "THB",
        paidBy: "m1", splitMode: "equal", participants: ["m1", "m2", "m3"], items: [],
        ...EQUAL_RECEIPT,
      },
      {
        id: "e2", title: "ข้าวซอยเจ๊", icon: "🍜", amount: 420, currency: "THB",
        paidBy: "m2", splitMode: "equal", participants: ["m1", "m2", "m3"], items: [],
        ...EQUAL_RECEIPT,
      },
    ],
  },
];

export const SEED_EAT_BILLS: Bill[] = [
  {
    id: "b1", name: "ส้มตำแซ่บ", icon: "🍗", currency: "THB", paidBy: "p1", owner: "p1",
    foodDiscount: 77, foodDiscountPct: "10", discountType: "percent", discountSplit: "proportional", serviceRate: 10, vatRate: 7,
    members: [
      { id: "p1", name: "คุณ", initial: "ค", color: "#4c6138", status: "joined" },
      { id: "p2", name: "บอส", initial: "บ", color: "#c26b4f", status: "joined" },
      { id: "p3", name: "เก่ง", initial: "ก", color: "#4f6d8c", status: "joined" },
      { id: "p4", name: "ไอซ์", initial: "อ", color: "#7d5c8c", status: "pending" },
    ],
    items: [
      { id: "x1", name: "ส้มตำปูปลาร้า", price: 120, claimedBy: ["p1", "p2"], alcohol: false },
      { id: "x2", name: "ไก่ย่าง", price: 180, claimedBy: ["p1", "p2", "p3", "p4"], alcohol: false },
      { id: "x3", name: "คอหมูย่าง", price: 150, claimedBy: ["p3", "p4"], alcohol: false },
      { id: "x4", name: "ข้าวเหนียว x4", price: 40, claimedBy: ["p1", "p2", "p3", "p4"], alcohol: false },
      { id: "x5", name: "ต้มแซ่บกระดูกอ่อน", price: 220, claimedBy: ["p2", "p3"], alcohol: false },
      { id: "x6", name: "น้ำเปล่า x4", price: 60, claimedBy: [], alcohol: false },
      { id: "x7", name: "เบียร์ช้าง x3", price: 210, claimedBy: ["p1", "p2", "p3"], alcohol: true },
    ],
  },
  {
    id: "b2", name: "Shabu บุฟเฟต์", icon: "🍲", currency: "THB", paidBy: "p2", owner: "p1",
    foodDiscount: 0, foodDiscountPct: "", discountType: "amount", discountSplit: "proportional", serviceRate: 0, vatRate: 7,
    members: [
      { id: "p1", name: "คุณ", initial: "ค", color: "#4c6138", status: "joined" },
      { id: "p2", name: "บอส", initial: "บ", color: "#c26b4f", status: "joined" },
      { id: "p3", name: "เก่ง", initial: "ก", color: "#4f6d8c", status: "joined" },
    ],
    items: [
      { id: "y1", name: "บุฟเฟต์ 499 x3", price: 1497, claimedBy: ["p1", "p2", "p3"], alcohol: false },
      { id: "y2", name: "ชานมไข่มุก", price: 180, claimedBy: ["p1", "p3"], alcohol: false },
      { id: "y3", name: "Topping เพิ่ม", price: 120, claimedBy: ["p2"], alcohol: false },
      { id: "y4", name: "เบียร์สิงห์ x2", price: 140, claimedBy: ["p2"], alcohol: true },
    ],
  },
];
