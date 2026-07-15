# Handoff: TripSplit — Trip Expense & Bill-Splitting App

## Overview
TripSplit is a mobile-first, responsive web app (Thai/English mixed UI) for two jobs:
1. **หารบิล (Quick Split / Eat)** — one-off restaurant bill splitting where each friend picks only the items they ate; supports discounts, VAT, service charge, and per-item "no discount" flags (alcohol/cigarettes/etc.).
2. **ทริป (Trips)** — a shared trip ledger: log expenses in multiple currencies, split equally or item-by-item, and settle up with a minimal set of transfers ("who owes whom").

It has Google login, a user profile with default country/currency, and a distinct desktop layout (sidebar) above 1180px.

## About the Design Files
The files in this bundle (`TripSplit.dc.html`, `support.js`) are a **design reference created in HTML** — a working prototype demonstrating intended look, copy, and behavior. **They are not production code to ship directly.** `support.js` is a bespoke runtime for the prototyping environment and must NOT be carried into production.

The task is to **recreate these designs in the target codebase's environment** (React, Vue, SwiftUI, native, etc.) using its established patterns, component library, routing, and state tooling. If no environment exists yet, choose the most appropriate framework and implement there. All application logic (split math, balance netting, transfer minimization, currency conversion) is documented below so it can be reimplemented cleanly.

## Fidelity
**High-fidelity.** Final colors, typography, spacing, copy, and interactions are all specified. Recreate the UI faithfully using the codebase's existing primitives. Exact hex values and measurements are given in the Design Tokens section.

---

## Global Layout & Responsive Behavior

- **Mobile (< 1180px):** single centered app column, `max-width: 452px`, on a warm-gray canvas. A fixed **bottom tab bar** (หารบิล / ทริป) switches between the two sections. Screen entrance animation is an opacity fade (`fadeIn .28s ease`).
- **Desktop (≥ 1180px):** the bottom tab bar is hidden and replaced by a **fixed left sidebar** (width `300px`): brand, nav (หารบิล / ทริป / โปรไฟล์) with active highlight, and an account chip at the bottom. The content region sits to the right of the sidebar (`padding-left: 300px` on the outer wrapper). Browse screens (Eat home, Trips dashboard, Trip detail) widen to `max-width: 1080px` and render card lists as a **2-column grid**. Form/flow screens (login, create, add, split, profile, settings, invite) stay in a centered `max-width: 640px` column.
- **Floating action buttons and bottom bars** are `position: fixed`, horizontally centered within the content region. IMPORTANT IMPLEMENTATION NOTE: do not place a `transform` on the animated screen-root that contains a `position: fixed` child — a transformed ancestor becomes the containing block and breaks viewport-centering. (The prototype uses opacity-only entrance animations for this reason.)

---

## Design Tokens

### Colors
- Canvas / app background (behind panel): `#e9e6df`
- App panel / screen background: `#f4f2ec`
- Card surface: `#ffffff`
- Input / inset surface: `#faf9f5`
- Card border: `#e7e4dc`; hairline dividers: `#f2efe8` and `#f0ede6`; dashed borders: `#d6d2c8`
- Ink / primary text: `#1d1c19`
- Secondary text: `#57544c`
- Muted text: `#97938a`
- **Primary (Trips) green:** `#4c6138`; dark green (hover/emphasis): `#3a4b2b`; green tint bg: `#eef1e6`
- **Accent (Eat/Quick Split) terracotta:** `#c26b4f`; on-accent text: `#fdf6f1`
- Danger text: `#c0442e`; danger tint bg: `#fbeeea`; "pending" amber tint: `#faf0e9` with text `#c26b4f`
- "No discount / alcohol" tag: bg `#efe4d6`, text `#a5713f`
- Member avatar palette (assign in order): `#4c6138`, `#c26b4f`, `#4f6d8c`, `#7d5c8c`
- Google button surface: white; brand mark uses standard Google 4-color logo

### Typography
- Font families: **`IBM Plex Sans Thai`** and **`IBM Plex Sans`** (weights 400/500/600/700), system-ui fallback. Load from Google Fonts.
- Scale (px): screen title 19; hero title 26–34; card title 15–16; section label 12.5–13 (weight 600, muted); body 13–14.5; meta/caption 11–12; big amount 22–26 (weight 700).
- `-webkit-font-smoothing: antialiased`, `text-rendering: optimizeLegibility`.

### Spacing / Radius / Shadow
- Screen horizontal padding: 16px (mobile), 28px (desktop `.ts-pad`).
- Card padding: 14–18px. Card gap in lists: 10–14px.
- Radius: cards/sheets 16–22px; buttons 12–16px; pills/chips/avatars 999px; small controls/tags 8–12px.
- Panel shadow: `0 0 60px rgba(40,36,28,.14)` (mobile only; removed on desktop).
- FAB shadow: `0 8px 24px rgba(29,28,25,.28)`; accent FAB uses terracotta.
- Avatar sizes: list stack 28px (with 2px white border, `-8px` overlap); row 34–38px; header 44px.

### Breakpoint
- Desktop at `min-width: 1180px`. Sidebar width `300px`.

### Animations (keyframes)
- `fadeIn`: opacity 0→1.
- `popIn`: opacity 0→1 + translateY(8px)→0 (used on small in-place reveals only, never on a root containing a fixed child).
- `slideUp`: opacity + translateY(16px)→0 (bottom sheets / modals only).
- Entrance on full screens: `fadeIn .28s ease`.

---

## Currencies & Countries

Base currency for conversion is **THB**. Rates are approximate demo values — replace with a live FX source in production.

`RATE` (units of THB per 1 foreign, i.e. multiply foreign × rate ÷ tripBaseRate):
`THB 1, JPY 0.24, USD 36, EUR 39, KRW 0.027, SGD 27, GBP 46, CHF 40, MYR 7.6, VND 0.0014, CNY 5, HKD 4.6, TWD 1.1, AUD 24, IDR 0.0022`

Symbols: `THB ฿, JPY ¥, USD $, EUR €, KRW ₩, SGD S$, GBP £, CHF Fr, MYR RM, VND ₫, CNY CN¥, HKD HK$, TWD NT$, AUD A$, IDR Rp`.
Formatting: `symbol + Math.round(value).toLocaleString('en-US')` (no decimals).

Country list (18): code, Thai name, English search aliases, flag emoji, default currency, decorative icon, tint bg. Examples: JP ญี่ปุ่น 🇯🇵 JPY; KR เกาหลีใต้ 🇰🇷 KRW; US สหรัฐอเมริกา 🇺🇸 USD; GB สหราชอาณาจักร 🇬🇧 GBP; FR/IT/DE/ES → EUR; CH สวิตเซอร์แลนด์ CHF; SG SGD; MY MYR; VN VND; CN CNY; HK HKD; TW TWD; AU AUD; ID IDR; TH ไทย 🇹🇭 THB. (Full data with icons/bg colors is in the HTML `COUNTRIES` array.)

---

## Screens / Views

### 1. Login (`login`)
- **Purpose:** authenticate with Google.
- **Layout:** full-bleed green (`#4c6138`) screen. Top: rounded logo tile (64px, `₿`), hero title "หารเงินทริป / ไม่ต้องปวดหัว" (34px/700), subtitle (max-width 300). Bottom: white **"เข้าสู่ระบบด้วย Google"** button (full width, Google logo + label) with legal caption below.
- **Behavior:** clicking the button sets `loggedIn = true` and lands on Eat home. (Wire to real Google OAuth.)

### 2. Eat Home — หารบิล (`eatHome`)
- **Purpose:** list recent one-off bills; entry to create a bill.
- **Layout:** terracotta header (`#c26b4f`, on-text `#fdf6f1`): eyebrow "QUICK SPLIT · หารบิล", title "หารค่าอาหาร" (26/700), avatar button (opens profile), one-line description. Below: "บิลล่าสุด" section label + list of **bill cards** (2-col grid on desktop).
- **Bill card:** icon tile, name, meta (`{n} คน · {payer} จ่าย`), right-aligned total + "ยอดบิล"; footer row with overlapping member avatars and a status pill (e.g. "เลือกครบแล้ว").
- **FAB:** terracotta pill "＋ หารบิลใหม่".

### 3. Eat Create — บิลใหม่ (`eatCreate`)
- **Purpose:** build a bill: name, members, items (name + price + optional 🚫 no-discount flag), then discount / VAT / service charge.
- **Layout (cards):**
  - Bill name input.
  - **Members:** chips; add-member inline input (Enter to add). First member is the creator.
  - **Items:** rows of `name` + `price` + a 🍺 toggle (marks item excluded from percentage discount). "+ เพิ่มเมนู" dashed button.
  - **Adjustments:** discount as **% or fixed amount** (fixed amount is distributed proportionally across discountable items only), VAT (%), service charge (%) — each user-editable with its own value.
- **Save:** "สร้างบิล แล้วแชร์ให้เพื่อน" (fixed bottom button; enabled when name + ≥1 valid item). Goes to the Split screen.

### 4. Bill Split — item select (`split`, shared by Eat and Trip)
- **Purpose:** each person selects the items they consumed; price of each item is divided among only those who claimed it.
- **Layout:** dark header (`#1d1c19`) with title + meta (total · payer). "เลือกดูในนามของ" chips to switch the acting person (`meId`). Instruction line: "แตะ{รายการ/เมนู}ที่ {name} {รับ/กิน}".
- **Item row:** left check box (filled green `#4c6138` when the acting person claimed it), item name (+ "🚫 ไม่รวมส่วนลด" / "ไม่รวมส่วนลด" tag when flagged), claimers' avatar stack + text ("{n} คน · คนละ {amount}" or "ยังไม่มีคนเลือก" in danger color when unclaimed). **The claimers row reserves `min-height: 28px` so toggling does not shift layout.** Right: item price, and "คุณจ่าย {share}" when claimed by acting person.
- **Modes:** item-split (above) vs equal-split (`equalRows` list of per-person equal shares). Item split also shows a **breakdown** card: รายการปกติ (subtotal), 🚫 ไม่รวมส่วนลด line, ส่วนลด, ยอดสุทธิ.
- **Fixed footer:** "ยอดของ {name}" + that person's running total; warns if any item is still unclaimed.

### 5. Eat Summary — สรุปบิล (`eatSummary`)
- Per-person totals for the whole bill, share link/copy, and overall bill breakdown (subtotal, discount, VAT, service, grand total).

### 6. Trips Dashboard — ทริป (`dashboard`)
- **Purpose:** list all trips; entry to create a trip.
- **Layout:** green header: eyebrow "TRIPS · ทริป", title "ทริปของคุณ", avatar (profile), stat row (trip count | "คุณต้องได้คืน" aggregate). Below: **trip cards** (2-col grid on desktop).
- **Trip card:** icon tile, name, meta (`{flag} {country} · {n} คน` or dates), right total + "รวมทั้งหมด"; footer with member avatar stack + status pill ("{n} คนพร้อม" green, or "{n} คนยังไม่เข้าร่วม" amber).
- **FAB:** dark pill "＋ สร้างทริปใหม่".

### 7. Trip Create (`tripCreate`)
- **Purpose:** name a trip, pick destination country (searchable), pick trip currencies.
- **Layout:**
  - Trip name input.
  - **"ไปประเทศไหน":** search box; results list filtered by Thai name / English aliases. **The user's home country (from profile) is sorted to the top and tagged "ที่อยู่ของคุณ".** Each row: flag, name, currency code. On select → shows a selected-country pill with "เปลี่ยน" to reset.
  - **"สกุลเงินที่จะใช้ในทริป"** (appears after a country is chosen): multi-select chips. The country's currency is the locked **"หลัก" (primary)** chip; others can be toggled on/off. Note explains extras can be added/removed later.
- **Save:** "สร้างทริป" (fixed; disabled until a country is chosen). Primary currency = country currency; `currencies` = [primary, ...selected].

### 8. Trip Detail (`trip`)
- **Purpose:** the trip ledger with three tabs.
- **Header:** green; back button, share button, **⚙ settings button**, and **🗑 delete button** (delete also lives in settings — the header trash may be redundant; keep one). Title + meta. Two stat cards: "ยอดรวม" (trip total in primary currency) and "คุณต้องได้คืน/คุณต้องจ่าย" (signed, current user's net).
- **Tabs (sticky):** ค่าใช้จ่าย / สรุปยอด / สมาชิก. Active tab = dark fill; inactive = white with border.
  - **ค่าใช้จ่าย (expenses):** list of expense cards (2-col grid on desktop). Card: icon, title, meta (`{payer} จ่าย · {แยกรายการ|หารเท่ากัน}`), amount (+ "≈ {converted}" when expense currency ≠ trip primary). Empty state when none. FAB "＋ เพิ่มค่าใช้จ่าย".
  - **สรุปยอด (balances):** "ยอดสุทธิของแต่ละคน" list (avatar, name, signed amount colored green/terracotta/neutral). Then "โอนใครเท่าไหร่ให้จบ" — minimal transfer list (from-avatar → to-avatar, amount, "{from} → {to}", and a "จบ"/✓ settle toggle). "เคลียร์ครบแล้ว 🎉" state when settled/empty.
  - **สมาชิก (members):** member rows (avatar, name, role, joined/pending badge) + "เชิญเพื่อนเข้าทริป" button.

### 9. Add Expense (`add`)
- **Purpose:** add a trip expense.
- **Layout (cards):**
  - Title input; amount input (26px/700) with a **currency card**: chips show only the trip's currencies + a dashed "＋" that expands the full currency list (adding one also adds it to the trip). "≈ {converted}" helper when non-primary.
  - **ใครจ่าย:** payer chips (member avatar + name).
  - **วิธีหาร:** two mode buttons — "หารเท่ากัน" and "แยกรายการ" (แต่ละคนเลือกของตัวเอง).
    - Equal: participant chips (toggle who's included) + live "คนละ {perHead} · {n} คน" preview.
    - Items: rows of name + price + 🚫 no-discount toggle; "+ เพิ่มรายการ"; note that friends pick their own items after saving.
- **Save:** "บันทึกค่าใช้จ่าย" (fixed; enabled with title + amount/valid items). Item-mode expenses open the Split screen after save.

### 10. Trip Settings (`tripSettings`)
- **Purpose:** manage trip currencies and delete the trip.
- **Layout:** "สกุลเงินที่ใช้ในทริป" card — currency chips (primary tagged "หลัก"; each removable via ✕ down to a minimum of 1) + dashed "＋ เพิ่ม" that expands the addable-currency list. Below: red "ลบทริปนี้" button → confirmation bottom sheet ("ลบทริปนี้?" with ยกเลิก / ลบทริป).

### 11. Invite / Share (`invite`)
- **Purpose:** invite friends to a trip.
- **Layout:** green promo card with the share link + copy button (copies `tripsplit.app/j/{tripId}-x9k2`, label flips to "คัดลอกแล้ว ✓" for ~1.8s). Row of actions (คัดลอกลิงก์ / ส่งข้อความ / QR โค้ด). Members list with joined/pending badges. Message: friends join via link and fill in data / pick their items without signing up.

### 12. Profile (`profile`)
- **Purpose:** account + personal defaults.
- **Layout:** account card (avatar, full name, Google email). "ค่าเริ่มต้นของคุณ": **ประเทศที่อยู่** (searchable country list, current pre-filled, ✓ on selected) — this country is offered first in Trip Create. **สกุลเงินหลัก** chips. Red "ออกจากระบบ" button (returns to Login).

---

## Interactions & Behavior
- **Navigation:** section switch via bottom tab bar (mobile) / sidebar (desktop); back buttons on all sub-screens; avatar in headers opens Profile.
- **Copy link:** writes to clipboard; button label confirms for ~1800ms then reverts.
- **Settle toggle:** marks a transfer done (strikethrough + muted); "เคลียร์ครบแล้ว" when all done.
- **Item claim toggle:** adds/removes current user from an item's `claimedBy`; recomputes per-person share live; layout height reserved to avoid shift.
- **Currency add:** from Add Expense's "＋" or Settings — adds currency to the trip's set.
- **Delete trip:** confirmation sheet before removal.
- **Validation:** Save buttons disabled until required fields valid (title/name present, amount > 0 or ≥1 valid item, country chosen for trips).

## State Management
Top-level state (reimplement with the codebase's store/router):
- `screen` (current view), `section` (`eat` | `trip` | `profile`), `loggedIn`.
- `profile`: `{ name, fullName, email, country, currency }`; plus `profileCountryQuery` for search.
- `trips[]`: `{ id, name, meta, currency (primary), currencies[], icon, iconBg, members[], expenses[] }`.
  - `members[]`: `{ id, name, initial, color, role, status: 'joined'|'pending' }`.
  - `expenses[]`: `{ id, title, icon, amount, currency, paidBy, splitMode: 'equal'|'items', participants[], items[] }`.
  - `items[]`: `{ id, name, price, claimedBy[], alcohol?/noDiscount? }`.
- Eat bills: analogous structure with `discount {mode:'percent'|'amount', value}`, `vat`, `serviceCharge`.
- Transient UI: `tripId`, `expenseId`, `tab`, `meId` (acting person in split), `copied`, `settled{}`, `form` (in-progress add/create), `tripForm`, `curExpand`/`curMgmtExpand`.

## Core Logic (reimplement precisely)
- **`toBase(v, cur, base)`** = `v * RATE[cur] / RATE[base]`.
- **`shares(trip, expense)`** → per-member owed amount in trip base:
  - items mode: for each item, divide its base price among `claimedBy` (fallback to `participants` if none claimed); sum per member.
  - equal mode: `expenseBase / participants.length` to each participant.
- **`balances(trip)`** → per member: `+ amount paid` (payer gets full expense base) `− their share` across all expenses. Positive = should receive; negative = owes.
- **`transfers(trip)`** → minimal settle-up: round nets; greedily match largest creditor with largest debtor until balanced. Produces `{from, to, amount}` list.
- **Eat bill math:** subtotal → apply discount (percent across discountable items, or fixed amount distributed proportionally over discountable items only) → add VAT % and service charge % → per-person totals from item claims.

## Design Tokens — quick reference
See the Design Tokens section above (colors, type, spacing, radius, shadow, breakpoint, animations).

## Assets
- **Fonts:** IBM Plex Sans Thai + IBM Plex Sans (Google Fonts).
- **Icons:** inline SVG (stroke-based, ~1.8–2.2 stroke width) for nav, back, share, settings, trash, search, plus, logout, arrows, checkmark; Google "G" as multicolor SVG.
- **Emoji** used decoratively for trip/expense/country icons (🗼🚄🍶🏨🛍️⛰️🍜🐼🦁 etc.) and tags (🚫/🍺). No external image assets; swap emoji for the codebase's icon/illustration set if preferred.
- Brand mark placeholder is `₿` in a rounded tile — replace with the product's real logo.

## Files
- `TripSplit.dc.html` — the full prototype (all screens, styles inline, logic in the trailing script class). Read this for exact markup, copy, and any value not spelled out here.
- `support.js` — prototyping runtime only; **do not port to production.**
- `screenshots/` — reference renders of every screen (see below). **Recreate these exactly.**

## Screenshots (target look)
Mobile (< 1180px):
- `screenshots/01-login.png` — Login
- `screenshots/02-eat-home.png` — Eat home (หารบิล)
- `screenshots/03-eat-create.png` — Create bill
- `screenshots/04-eat-split.png` — Bill split / item select
- `screenshots/05-eat-summary.png` — Bill summary (discount / VAT / service charge)
- `screenshots/06-profile.png` — Profile (default country/currency)
- `screenshots/07-dashboard.png` — Trips dashboard
- `screenshots/08-trip-create.png` — Create trip (searchable country + currencies)
- `screenshots/09-trip-expenses.png` — Trip detail · ค่าใช้จ่าย tab
- `screenshots/10-trip-balances.png` — Trip detail · สรุปยอด tab (net + settle-up)
- `screenshots/11-trip-members.png` — Trip detail · สมาชิก tab
- `screenshots/12-add-expense.png` — Add expense (multi-currency, split mode)
- `screenshots/13-trip-settings.png` — Trip settings (manage currencies, delete)
- `screenshots/14-invite.png` — Invite / share

Desktop (≥ 1180px, sidebar layout):
- `screenshots/D1-desktop-eat-home.png`
- `screenshots/D2-desktop-dashboard.png`
- `screenshots/D3-desktop-trip-detail.png`
- `screenshots/D4-desktop-profile.png`
