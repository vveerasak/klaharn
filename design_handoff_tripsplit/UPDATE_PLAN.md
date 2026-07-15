# แผนปรับปรุง klaharn ให้ตรงกับดีไซน์ TripSplit ฉบับใหม่ (Change-list)

## 1. สรุป (Executive summary)

- **สิ่งที่ดีไซน์ใหม่เพิ่ม (ภาพรวม):** ระบบ **ตัวตน/สิทธิ์แบบมีเจ้าของ** (owner vs invited guest) ทั้งฝั่ง Eat และ Trip — actor switcher, per-actor bill list, owner-only gating, `joinedAs`/`effMe`/`amOwner`; **flow เข้าร่วมผ่านลิงก์ (Join)** 3 สเต็ป (preview → Google/name → join) พร้อม demo-auth toggle; หน้า **eatWho** เลือก/เพิ่มตัวตนในบิล; **โหมดแก้ไข** บิล/ค่าใช้จ่าย (edit-in-place); **FX ต่อรายการ** (วันที่ย้อนหลังได้ + เรทเอง manual rate); และ **ระบบบันทึกจ่ายคืนแบบบางส่วน** (repayment ledger) แทน toggle จบ/ไม่จบ เดิม พร้อม responsive desktop layout (2 คอลัมน์, sticky sidebar, modal-vs-sheet).
- **งานที่เป็น frontend-only (ไม่ต้องแตะ DB/API):** โครง responsive ทั้งหมด (globals.css + AppShell colMode), login refactor, actor switcher/filter, eatWho, join preview UI, banner "เข้าร่วมในชื่อ…", owner-gating ของปุ่มลบทริป, FX sub-labels — ส่วนใหญ่ผูกกับ `role` enum และ `ownerId` ที่ **backend มีแล้ว**.
- **งานที่ต้องแก้ backend (schema + migration + contract):** มี 4 ก้อนหลัก — (1) `expenses.occurred_at` (วันที่ย้อนหลัง), (2) เรท FX ต่อรายการที่เก็บถาวร (`fx_rate_scaled` / manual rate flag) บน `expenses`, (3) **ตารางใหม่ `settlement_payments`** (repayment ledger บางส่วน + note + สกุลเงิน) มาแทนโมเดล toggle, (4) `bill_items.added_by_member_id` (self-added item). บวก **ขยาย `updateExpense` contract/repo** ให้แก้ currency/paidBy/splitMode/items ได้.
- **ประเมินความหนัก:** ~60% frontend/store, ~25% shared logic (money FX ต่อรายการ + split ที่รวม payments), ~15% backend migration. Backend มีโครงตัวตน/สิทธิ์ (role, ownerId, invites) รองรับอยู่แล้ว จึงเน้นที่ FX-per-expense และ repayment ledger เป็นหลัก.
- **ข้อควรระวังหลัก:** เรทในดีไซน์เป็น deterministic-mock (`sin(days/11+seed)`); klaharn ใช้ minor-units + `convertMinor` แบบ THB-pivoted จริง → ต้องตัดสินใจว่าจะ **เก็บเรทที่ตัดจริง ณ เวลาบันทึก** ลง DB (แนะนำ) แทน re-derive จาก sin ทุกครั้ง เพื่อความ deterministic ของยอด settlement.

---

## 2. Per-screen change-list

### Design tokens / global CSS / AppShell (shared)
Purely additive; ไม่มีการเปลี่ยนสี/ฟอนต์/keyframes.

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| ไม่แตะ color/font/keyframes (มีครบใน `@theme` แล้ว) | visual | lib | `app/globals.css` | n/a | S |
| เพิ่ม `.ts-desk-foot{display:none}` + override desktop `display:block` (footer เฉพาะ desktop) | visual | lib, FE | `app/globals.css`, `components/split/SplitView.tsx` | n/a | S |
| เพิ่ม colMode `ts-full`(login) + `ts-mid`(form/split/eatWho) ข้าง `ts-wide`/`ts-narrow` | visual | lib, FE | `app/globals.css`, `components/layout/AppShell.tsx` | n/a | M |
| เพิ่ม form grid `.ts-form2` / `.ts-span2` (2-คอลัมน์บน desktop) | visual | lib, FE | `app/globals.css`, `app/profile/page.tsx`, `app/eat/new/page.tsx`, `app/trips/new/page.tsx`, `app/trips/[id]/add/page.tsx` | n/a | M |
| เพิ่ม `.ts-whogrid` (eatWho) + `.ts-splitgrid`/`.ts-rightcol` sticky (split 2 คอลัมน์) | visual | lib, FE | `app/globals.css`, `components/split/SplitView.tsx`, `app/eat/[billId]/page.tsx` | n/a | L |
| เพิ่ม `.ts-footbar`/`.ts-mob-foot` (bottom bar เฉพาะ mobile) | visual | lib, FE | `app/globals.css`, `components/split/SplitView.tsx` | n/a | M |
| เพิ่ม `.ts-paywrap`/`.ts-paycard` (bottom-sheet → centered 440px modal บน desktop) | visual | lib, FE | `app/globals.css`, `components/ui/BottomSheet.tsx`, `components/split/SplitView.tsx` | n/a | L |
| เพิ่ม `.ts-login`/`.ts-login-hero`/`.ts-login-cta` | visual | lib, FE | `app/globals.css`, `app/login/page.tsx` | n/a | M |

### login
ไม่มีการเปลี่ยนคอนเทนต์เลย — เป็น responsive refactor ล้วน; `app/login/page.tsx` มี `dt:` utilities ที่ match อยู่แล้ว.

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| refactor layout เป็น class + colMode `ts-full` (คอนเทนต์ byte-identical) | visual/logic | FE | `app/login/page.tsx` | ✅ (มีแล้ว) | S |

### eatHome (`app/eat/page.tsx`, `components/eat/BillCard.tsx`)

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| Actor view-switcher (chip `ปุ๊ · เจ้าของ` / `แนน · เพื่อนที่ถูกชวน`, caption `เดโม: สลับมุมมองผู้ใช้ · แนนถูกชวนเข้ามา ยังไม่เคยสร้างบิลเอง`) + state `eatActor` | control | FE, store | `app/eat/page.tsx`, `stores/eatStore.ts` | ✅ (owner=`bills.ownerId`) | M |
| ฟิลด์ `Bill.owner` (แยกจาก paidBy); rename p1 `คุณ`→`ปุ๊`, member ใหม่ p5 `แนน` | field | schema, store, FE | `lib/types.ts`, `stores/eatStore.ts`, `components/eat/BillCard.tsx` | ✅ (`bills.ownerId` มีแล้ว) | M |
| bill list filter ตาม actor (invitee เห็นเฉพาะบิลที่ถูกชวน) | logic | FE | `app/eat/page.tsx` | ✅ | S |
| header title/subtitle ตาม actor: owner `หารค่าอาหาร` / invitee `บิลที่แชร์กับคุณ`; subtitle invitee `เพื่อนชวนคุณมาหารบิลด้านล่าง — แตะเข้าไปเลือกเมนูที่คุณกิน หรือเพิ่มรายการที่คุณสั่งเองได้` | copy | FE | `app/eat/page.tsx` | ✅ | S |
| invitee empty-state banner (📥 `คุณยังไม่ได้สร้างบิลของตัวเอง — ด้านล่างคือบิลที่เพื่อนชวนคุณมาหาร`) | state | FE | `app/eat/page.tsx` | ✅ | S |
| list label ตาม actor: `บิลล่าสุด` / `เพื่อนชวนคุณมาหาร` | copy | FE | `app/eat/page.tsx` | ✅ | S |
| bill card ใหม่: owner avatar + owner tag (`บิลของคุณ` / `โดย <ชื่อ>`) + meta | visual | FE | `components/eat/BillCard.tsx` | ✅ | M |
| status pill รู้จัก actor: invitee `คุณเลือกแล้ว`/`ยังไม่ได้เลือกเมนู`; owner `เลือกครบแล้ว`/`{done}/{all} คนเลือกแล้ว` | logic | FE | `components/eat/BillCard.tsx` | ✅ | S |
| FAB `หารบิลใหม่` ซ่อนสำหรับ invitee (`showFab=!isInvitee`) | control | FE | `app/eat/page.tsx`, `components/ui/Fab.tsx` | ✅ | S |
| openBill routing: owner→split, invitee→`eatWho` | logic | FE | `app/eat/page.tsx` | ✅ | S |

### eatCreate (`app/eat/new/page.tsx`)

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| โหมดแก้ไขบิล (title `บิลใหม่`/`แก้ไขบิล`, ปุ่ม `สร้างบิล แล้วแชร์ให้เพื่อน`/`บันทึกการแก้ไข`); `editingBillId`, `openEatEdit`, saveBill edit branch (preserve `claimedBy` ตาม index) | screen | FE, store | `app/eat/new/page.tsx`, `stores/eatStore.ts`, `components/ui/ItemsEditor.tsx`, `components/split/SplitView.tsx` | ✅ (`PATCH /bills/[billId]` มี) | L |
| desktop 2-col grid (`ts-form2`/`ts-span2`) — klaharn มี `dt:grid-cols-2` แล้ว | visual | FE | `app/eat/new/page.tsx` | ✅ | S |

### eatWho — หน้าใหม่ทั้งหน้า (`app/eat/[billId]/page.tsx` route ใหม่ / mode)

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| หน้าเลือก/เพิ่มตัวตนในบิล: header `เข้าร่วมบิล`, heading `คุณคือใครในบิลนี้?`, subcopy `เลือกชื่อของคุณเพื่อดูว่าต้องจ่ายเท่าไหร่ — ถ้ายังไม่มีชื่อคุณ เพิ่มเองได้เลยด้านล่าง`, hint `น่าจะเป็นคุณ — แตะเพื่อเข้าเลย`/`เจ้าของบิล`, add row placeholder `พิมพ์ชื่อของคุณ` + ปุ่ม `เพิ่ม`, footnote `เพิ่มแล้วคุณจะเข้าไปในนามนี้ แล้วเลือกเมนูที่คุณกินได้เลย`; logic `pickWho`/`addWho`/`changeWho`/`whoName` | screen | FE, store | `app/eat/[billId]/page.tsx`, `components/eat/BillCard.tsx`, `stores/eatStore.ts`, `components/split/SplitView.tsx`, `components/layout/AppShell.tsx`, `lib/types.ts` | ⚠️ addWho = POST bill member (`POST /bills/[billId]/members` มี) | L |
| desktop `ts-whogrid` (.9fr/1.1fr) | visual | FE | `app/eat/[billId]/page.tsx`, `app/globals.css` | ✅ | S |

### split (`components/split/SplitView.tsx` + eat/trip callers)

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| header actions: invite pill `ชวนเพื่อน`→`คัดลอกแล้ว ✓`, edit pill `แก้ไข` (`onInvite`/`onEdit`) | control | FE | `components/split/SplitView.tsx`, `app/eat/[billId]/page.tsx`, `app/trips/[id]/split/[expenseId]/page.tsx`, `lib/useCopy.ts` | ✅ | M |
| self-view "who banner" แทน who-chips ฝั่ง eat (`กำลังดูในนามของ` + `เปลี่ยนคน`→changeWho); chips เหลือเฉพาะ trip | screen | FE, store | `components/split/SplitView.tsx`, `app/eat/[billId]/page.tsx`, `stores/eatStore.ts` | ✅ | M |
| who-chip ต่อท้าย ` (คุณ)` บนคนที่กำลังดู | copy | FE | `components/split/SplitView.tsx` | ✅ | S |
| owner-vs-invitee gating: `isOwnerView`, `assign=isOwnerView&&eatAssignMode`, `hasModes=isOwnerView` (invitee สลับโหมด `เจ้าของจัดให้` ไม่ได้) | logic | FE, store | `components/split/SplitView.tsx`, `app/eat/[billId]/page.tsx`, `stores/eatStore.ts`, `lib/types.ts` | ✅ | M |
| inline self-added item: ปุ่ม dashed `เพิ่มรายการที่ฉันสั่งเอง` + helper `สั่งอะไรที่ยังไม่มีในบิล? เพิ่มเองได้เลย ระบบจะทำเครื่องหมายว่าเป็นของคุณ`; edit card (`เมนูที่คุณสั่ง`, `🍺 แอลกอฮอล์`, `เสร็จ · เพิ่มลงบิล`) | control | FE, store | `components/split/SplitView.tsx`, `app/eat/[billId]/page.tsx`, `stores/eatStore.ts`, `lib/types.ts` | ⚠️ ต้อง `bill_items.added_by` | L |
| ฟิลด์ใหม่ item `addedBy` + state `editItemId`; toggleEatClaim/addBillItem set `claimedBy:[actor], addedBy:actor` | field | FE, store, schema | `lib/types.ts`, `stores/eatStore.ts`, `components/split/SplitView.tsx`, `lib/db/schema/bills.ts` | ❌ (col ใหม่) | M |
| responsive 2-col (`ts-splitgrid`/`ts-rightcol` sticky + `ts-desk-foot` summary card; footbar → mobile-only) | visual | FE, lib | `app/globals.css`, `components/split/SplitView.tsx`, `components/split/Breakdown.tsx` | ✅ | M |
| trip split ใช้ per-expense FX (`expToBase`) + viewer = `effMe(t)` | logic | FE, lib, schema | `components/split/SplitView.tsx`, `lib/split.ts`, `lib/money/*`, `lib/db/schema/expenses.ts` | ❌ (date/rate) | L |
| trip split `canEdit=true` (ทุก expense แก้ได้ผ่าน header edit) | logic | FE | `components/split/SplitView.tsx`, `app/trips/[id]/split/[expenseId]/page.tsx` | ✅ | S |

### eatSummary (`app/eat/[billId]/summary/page.tsx`)
ทั้งหน้า byte-identical ยกเว้นปุ่มเดียว.

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| ปุ่ม secondary `ดูหน้าที่เพื่อนเห็นเมื่อกดลิงก์` (eye icon) → เปิด join preview (`joinKind:'eat'`) | control | FE | `app/eat/[billId]/summary/page.tsx` | ✅ | S |

### tripCreate (`app/trips/new/page.tsx`)
เปลี่ยนแค่ layout.

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| ฟอร์มเป็น 2-col grid (`ts-form2`/`ts-span2`) + colMode `ts-mid` | visual | FE | `app/trips/new/page.tsx`, `app/globals.css`, `components/layout/AppShell.tsx` | ✅ | S |

### add-expense (`app/trips/[id]/add/page.tsx`) — FX ต่อรายการ

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| การ์ด `วันที่` + `<input type=date max={today}>` (ย้อนหลังได้), `form.date`/`onDate`/`dateMax` | field | FE, store, lib, schema | `app/trips/[id]/add/page.tsx`, `stores/tripsStore.ts`, `lib/types.ts`, `lib/db/schema/expenses.ts`, `lib/contracts/expenses.ts`, `app/api/v1/**` | ❌ (col `occurred_at`) | M |
| toggle FX `ใช้เรทของวันนั้น`(auto)/`ใส่เรทเอง`(manual) — แสดงเมื่อ currency ≠ trip currency; header `อัตราแลกเปลี่ยน → {baseCur}` | control | FE, store, lib | `app/trips/[id]/add/page.tsx`, `stores/tripsStore.ts`, `lib/currency.ts` | ❌ | M |
| auto-rate pill `1 {cur} ≈ {rate} {baseCur}` + helper `ใช้เรทตลาดของวันที่เลือก — เลือกย้อนหลังได้` | copy | FE, lib | `app/trips/[id]/add/page.tsx`, `lib/currency.ts` | ❌ | S |
| manual-rate input `1 {cur} = ___ {baseCur}` + helper `ใช้ตอนแลกเงินเก็บไว้ล่วงหน้า — ไม่ใช่เรทตัดจริงของวันนั้น`; ฟิลด์ `manualRate` | field | FE, store, lib, schema | `app/trips/[id]/add/page.tsx`, `stores/tripsStore.ts`, `lib/types.ts`, `lib/db/schema/expenses.ts`, `lib/contracts/expenses.ts` | ❌ | M |
| FX math ใหม่ `rateOn`/`expRate`/`expToBase`/`formRate` แทน static `toBase` | logic | lib | `lib/currency.ts`, `lib/split.ts`, `lib/money/currency.ts`, `lib/money/trip.ts` | ❌ | L |
| `openAdd` seed `date/rateMode/manualRate`; `openEdit` hydrate date + infer rateMode; `saveExpense` persist date + manualRate (เฉพาะ foreign+manual) | state/logic | store, FE, api, schema | `stores/tripsStore.ts`, `app/trips/[id]/add/page.tsx`, `app/api/v1/**`, `lib/contracts/expenses.ts`, `lib/db/schema/expenses.ts` | ❌ | M |
| conversion preview/perHead ใช้ `formRate` | logic | FE, lib | `app/trips/[id]/add/page.tsx`, `lib/currency.ts` | ❌ | S |
| seed expenses มี `date` (`2026-03-15`) + บางตัว `manualRate:'0.252'`; trip t1 currency `JPY→THB` | state | store, schema | `stores/tripsStore.ts`, `lib/db/seed.ts`, `lib/seed.ts` | ❌ | S |

### trip expenses tab / ExpenseCard (`components/trips/ExpenseCard.tsx`, `app/trips/[id]/page.tsx`)

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| converted amount ใช้ `expToBase(t,e,net)` (date/manual-aware) แทน static rate | logic | FE, lib, store, schema | `components/trips/ExpenseCard.tsx`, `lib/currency.ts`, `lib/split.ts`, `lib/types.ts`, `stores/tripsStore.ts`, `lib/db/schema/expenses.ts` | ❌ | M |
| suffix `· เรทเอง` เมื่อมี manualRate | copy | FE | `components/trips/ExpenseCard.tsx`, `lib/types.ts` | ❌ | S |
| `openEdit(id)` prefill add-form + `saveExpense` edit branch (patch in-place, preserve `claimedBy`); addTitle `แก้ไขค่าใช้จ่าย`/saveLabel `บันทึกการแก้ไข` | logic | FE, store, api, schema | `app/trips/[id]/add/page.tsx`, `app/trips/[id]/split/[expenseId]/page.tsx`, `components/split/SplitView.tsx`, `stores/tripsStore.ts`, `lib/contracts/expenses.ts`, `app/api/v1/trips/[tripId]/expenses/[expenseId]/route.ts` | ⚠️ ต้องขยาย `updateExpense` | M |

### trip balances / repayment (`app/trips/[id]/page.tsx`) — เปลี่ยนหนัก

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| ปุ่ม `จ่ายคืน` (dark pill) แทน toggle `จบ`/`✓`; เอา line-through/settled state ออก; `allSettled = trs.length===0` | control | FE, store, api, schema | `app/trips/[id]/page.tsx`, `stores/tripsStore.ts`, `lib/types.ts`, `app/api/v1/trips/[tripId]/settlements/**`, `lib/db/schema/settlements.ts`, `lib/contracts/*`, `lib/repositories/settlements.repo.ts` | ❌ (ใหม่ ledger) | L |
| modal `บันทึกการจ่ายคืน` (`{from} → {to}`) โหมด `จ่ายเต็มยอด`/`ระบุจำนวน`, `ค้างอยู่ {amount}`, ปุ่ม `ยกเลิก`/`บันทึก` | screen | FE, store | `app/trips/[id]/page.tsx`, `components/ui/BottomSheet.tsx`, `stores/tripsStore.ts`, `lib/types.ts` | ❌ | L |
| partial amount + currency picker `จ่ายเป็นสกุล` + convLabel; helper `จ่ายบางส่วนได้ — ยอดค้างจะลดลงตามจำนวนที่บันทึก` | field | FE, store, lib | `app/trips/[id]/page.tsx`, `stores/tripsStore.ts`, `lib/split.ts`, `lib/money/*` | ❌ | M |
| note field `โน้ต (ถ้ามี)` placeholder `เช่น โอนพร้อมเพย์แล้ว / จ่ายสด` | field | FE, store, api, schema | `app/trips/[id]/page.tsx`, `stores/tripsStore.ts`, `lib/db/schema/settlements.ts` | ❌ | M |
| payments feed balances (`balances()` ลบหนี้ตาม payments แทน bool) | logic | lib, store, FE, api, schema | `lib/split.ts`, `lib/money/trip.ts`, `stores/tripsStore.ts`, `app/trips/[id]/page.tsx`, `lib/repositories/settlements.repo.ts` | ❌ | L |
| history list `ประวัติการจ่ายคืน` (`จ่ายเป็น {raw}`, fallback `จ่ายคืนแล้ว`, ปุ่ม `ลบ`) | screen | FE, store, api | `app/trips/[id]/page.tsx`, `stores/tripsStore.ts`, `app/api/v1/trips/[tripId]/settlements/**` | ❌ | L |
| FX sub-label `≈ …` บน net-per-person + transfer rows (multi-currency) | visual | FE, lib | `app/trips/[id]/page.tsx`, `lib/split.ts`, `lib/currency.ts`, `lib/money/*` | ⚠️ (FX date) | M |
| state `payFor/payAmount/payNote/payMode/payCur` + `payments:[]` บน trip | state | store, FE, schema | `stores/tripsStore.ts`, `lib/types.ts`, `lib/db/schema/settlements.ts` | ❌ | M |

### members / invite / join / permissions — flow ใหม่ทั้งหมด

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| หน้า Join ใหม่ (`screen:'join'`, รองรับ trip+eat) พร้อม preview card, joined avatars, benefit note | screen | FE, store, lib | `app/trips/[id]/join/page.tsx` (ใหม่), `app/eat/[billId]/join/page.tsx` (ใหม่), `stores/sessionStore.ts`, `stores/tripsStore.ts`, `stores/eatStore.ts`, `lib/types.ts` | ✅ (`POST /invites/[token]/accept` มี) | L |
| 3-step (preview→name→join): CTA `เข้าร่วม` / `เข้าร่วมด้วย Google`; name step `คุณชื่ออะไร?` + `เข้าร่วมเลือกเมนู`/`เข้าร่วมทริป` + `ย้อนกลับ` | logic | FE, store, lib | `app/trips/[id]/join/page.tsx`, `stores/sessionStore.ts`, `stores/tripsStore.ts`, `lib/types.ts` | ✅ | L |
| demo-auth toggle `ยังไม่ล็อกอิน`/`ล็อกอินแล้ว` (caption `มุมมองของเพื่อนที่เปิดลิงก์ (สลับเพื่อดูตัวอย่าง)`) | control | FE | `app/trips/[id]/join/page.tsx` | ✅ (แทนด้วย auth จริง) | S |
| copy join (Thai): `<owner> ชวนคุณเข้าร่วมทริป/บิล`, `เข้าไปช่วยเติมค่าใช้จ่าย และเลือกรายการที่ตัวเองหารได้เลย`, `คุณจะได้เลือกเฉพาะรายการที่ตัวเองกิน ระบบหารให้อัตโนมัติ ไม่ต้องสมัครสมาชิก`, `{n} คนอยู่ในทริปนี้`/`{n} คนกำลังหารบิลนี้`, `ชื่อนี้จะแสดงให้เพื่อนคนอื่นเห็น`, placeholder `เช่น บอส, มิ้นท์`, `เข้าร่วมเพื่อเลือกรายการของตัวเอง — ไม่ต้องสมัคร แค่ล็อกอิน Google`, `ยังไม่เข้าร่วมตอนนี้` | copy | FE | `app/trips/[id]/join/page.tsx`, `app/eat/[billId]/join/page.tsx`, `lib/useCopy.ts` | ✅ | S |
| effective-identity: `joinedAs:{}`, `effMe(t)`, `amOwner(t)`, `setMe` เขียน `joinedAs[tripId]`; thread ผ่าน openAdd/toggleClaim/dashboard/balances | logic | store, lib, FE | `stores/sessionStore.ts`, `stores/tripsStore.ts`, `lib/split.ts`, `lib/types.ts`, `app/trips/[id]/page.tsx`, `app/trips/[id]/add/page.tsx`, `components/split/SplitView.tsx` | ✅ (`trip_members.role`) | L |
| banner "เข้าร่วมในชื่อ" (`คุณเข้าร่วมในชื่อ <name>` + `<role> · เลือกรายการที่คุณร่วมจ่ายได้เลย`) เมื่อ non-owner | screen | FE | `app/trips/[id]/page.tsx` | ✅ | M |
| dashboard `owed` ใช้ `effMe(t)` แทน fixed meId | logic | FE, store | `app/trips/page.tsx`, `stores/sessionStore.ts`, `stores/tripsStore.ts`, `lib/split.ts` | ✅ | S |
| invite screen: ปุ่ม `ดูหน้าที่เพื่อนเห็นเมื่อกดลิงก์` → join preview | control | FE | `app/trips/[id]/invite/page.tsx`, `lib/useCopy.ts` | ✅ | S |
| post-join routing `joinedFlash`/`joinCancel` (trip→invite, eat→eatSummary) | logic | FE, store | `stores/sessionStore.ts`, `app/trips/[id]/page.tsx`, `app/eat/[billId]/page.tsx` | ✅ | M |

### tripSettings + profile

| Change | kind | layers | klaharn files | backend-ready? | effort |
|---|---|---|---|---|---|
| ปุ่ม `ลบทริปนี้` gate เฉพาะ owner (`sc-if amOwner`) + notice member `เฉพาะเจ้าของทริปเท่านั้นที่ลบทริปได้` | logic/copy | FE, store | `app/trips/[id]/settings/page.tsx`, `stores/tripsStore.ts` (`amOwner`) | ✅ (DELETE ตรวจ owner ฝั่ง server อยู่แล้ว) | M |
| profile: layout classes เท่านั้น (`ts-form2`/`ts-span2`) — logic byte-identical | visual | FE | `app/profile/page.tsx`, `app/globals.css` | ✅ | S |

**พื้นที่ที่ไม่เปลี่ยน (skip):** COUNTRIES/CURS/MEMBER_COLORS/RATE-SYM constants, `receiptCompute` math (byte-identical), color/font/keyframe tokens, dashboard markup/copy/FAB, tripCreate fields/search/currency logic, eatSummary breakdown+share block.

---

## 3. Backend gaps requiring migration

> ทั้งหมดต่อไปนี้คือส่วนที่ `backendAlreadyHas:false` เมื่อ cross-check กับ schema/contracts จริง (verified).

1. **`expenses.occurred_at`** — วันที่เกิดค่าใช้จ่าย (ย้อนหลังได้).
   - Table `expenses`: เพิ่มคอลัมน์ `occurred_at date NOT NULL DEFAULT current_date` (หรือ `timestamptz`). ปัจจุบันมีแค่ `created_at`.
   - Contract `createExpense`/`updateExpense`: เพิ่ม `occurredAt: z.string().date()`.
   - Repo `expenses.repo.ts` (`createExpense`/`updateExpense`) + routes ต้อง persist/return.

2. **เรท FX ต่อรายการ (เก็บถาวร)** — บน `expenses`.
   - เพิ่ม `fx_rate_scaled bigint NULL` (THB-per-1-unit × `RATE_SCALE`, snapshot ณ วันบันทึก) **และ** flag `fx_is_manual boolean NOT NULL DEFAULT false` (ตรงกับ design `manualRate>0`).
   - Contract: `manualRate`/`fxMode` ('auto'|'manual') → map เป็น `fxRateScaled` + `fxIsManual`.
   - `lib/money/currency.ts convertMinor` + `lib/money/trip.ts` (sharesMinor/tripTotalMinor/balancesMinor): เพิ่ม overload ที่รับเรทต่อรายการแทนอ่านจาก global `RATE_SCALED` เมื่อ expense มี `fx_rate_scaled`.
   - หมายเหตุ: design ใช้ `rateOn(cur,date)` แบบ deterministic sin — **แนะนำเก็บเรทที่ตัดจริงลง DB** (ไม่ re-derive) เพื่อ settlement คงที่.

3. **ตารางใหม่ `settlement_payments`** (repayment ledger) — มาแทนโมเดล toggle (`settlements.isSettled`/`settledAt`).
   ```
   settlement_payments(
     id uuid pk default gen_random_uuid(),
     trip_id uuid not null references trips(id) on delete cascade,
     from_member_id uuid not null references trip_members(id) on delete cascade,
     to_member_id   uuid not null references trip_members(id) on delete cascade,
     amount_minor bigint not null,          -- เก็บใน trip base currency
     currency_code text not null references currencies(code),  -- สกุลที่จ่ายจริง (raw)
     raw_amount_minor bigint not null,       -- จำนวนในสกุลที่จ่ายจริง (แสดง "จ่ายเป็น {raw}")
     note text,
     created_at timestamptz not null default now(),
     check(from_member_id <> to_member_id),
     check(amount_minor >= 0)
   )
   index (trip_id)
   ```
   - `settlements` table เดิม (toggle) **เลิกใช้** สำหรับ UI นี้ (คงไว้ได้ถ้ายังมี Stripe payout อ้าง `payout_id`, แต่ balances เลิกอ่าน `isSettled`).
   - Contract ใหม่ `recordPayment` = `{ fromMemberId, toMemberId, amountMinor, currency, rawAmountMinor, note? }`; `DELETE` per-payment.
   - Routes: `POST /api/v1/trips/[tripId]/settlements` (record), `DELETE /api/v1/trips/[tripId]/settlements/[paymentId]`, `GET` (list history). ต้องรื้อ `PUT .../[fromMemberId]/[toMemberId]` (toggle) ออก.
   - `balancesMinor`/`transfersMinor` ใน `lib/money/trip.ts` + `lib/split.ts`: บวก pass ของ payments (`net[from]+=amt; net[to]-=amt`).

4. **`bill_items.added_by_member_id`** — self-added item ในหน้า split.
   - Table `bill_items`: เพิ่ม `added_by_member_id uuid NULL references bill_members(id) on delete set null`.
   - (พิจารณา `expense_items.added_by_member_id` ด้วยหากต้องรองรับ trip self-add — diff เน้น eat เป็นหลัก.)
   - Contract items: เพิ่ม `addedBy` optional; repo persist.

5. **ขยาย `updateExpense` contract + repo** — ปัจจุบันรับแค่ `title/icon/amountMinor/participants/receipt`. โหมดแก้ไขของ design ต้องแก้ `currency`, `paidByMemberId`, `splitMode`, `items[]` (พร้อมคง `claimedBy`).
   - `lib/contracts/expenses.ts updateExpense`: เพิ่ม `currency`, `paidByMemberId`, `splitMode`, `items` (optional) — ใกล้เคียง `createExpense`.
   - `lib/repositories/expenses.repo.ts updateExpense`: rebuild items แต่คง item claims ตาม positional index.
   - **eat bill แก้ไข**: `PATCH /bills/[billId]` มีอยู่แล้ว — ตรวจว่ารองรับ update items + preserve claims.

6. **(รอง) join member creation** — flow join ใช้ `POST /invites/[token]/accept` + `POST /trips/[tripId]/members` / `POST /bills/[billId]/members` ที่มีอยู่แล้ว (backend-ready). ไม่ต้อง migration; แค่ตรวจ member `role='member', status='joined'`.

---

## 4. Ordered task plan

### (A) Backend schema + migrations
1. [ ] เพิ่ม `expenses.occurred_at` (`lib/db/schema/expenses.ts`) + migration ใหม่ใน `drizzle/`.
2. [ ] เพิ่ม `expenses.fx_rate_scaled` (bigint, nullable) + `expenses.fx_is_manual` (bool) (`lib/db/schema/expenses.ts`) + migration.
3. [ ] เพิ่ม `bill_items.added_by_member_id` (`lib/db/schema/bills.ts`) + migration.
4. [ ] สร้างตาราง `settlement_payments` (`lib/db/schema/settlements.ts` หรือไฟล์ใหม่ `payments-ledger`) + migration; ปรับ `lib/db/schema/index.ts`.
5. [ ] อัปเดต `lib/db/seed.ts` + `lib/seed.ts`: expenses มี `occurred_at`/`manualRate`; trip base `THB`; seed payments ตัวอย่าง.
6. [ ] Contracts: `lib/contracts/expenses.ts` (createExpense/updateExpense + `occurredAt`/`manualRate`/widen update) และ contract ใหม่สำหรับ `recordPayment`/`deletePayment` (ไฟล์ใหม่ `lib/contracts/settlements.ts`).
7. [ ] Repositories: `lib/repositories/expenses.repo.ts` (persist date/fx + update-widening + preserve claims), `lib/repositories/settlements.repo.ts` (record/list/delete payment; balances query อ่าน payments).
8. [ ] Routes: `app/api/v1/trips/[tripId]/expenses/**` (date/fx), รื้อ `settlements/[fromMemberId]/[toMemberId]/route.ts` (toggle) → `settlements/route.ts` POST/GET + `settlements/[paymentId]/route.ts` DELETE. ตรวจ `PATCH bills/[billId]` รองรับ item update + added_by.

### (B) Shared logic (money / split / FX)
9. [ ] `lib/currency.ts`: เพิ่ม `rateOn(cur,date)` seam (auto), `expRate`/`expToBase`/`formRate` (honor manualRate); คง `toBase` ไว้ backward-compat.
10. [ ] `lib/money/currency.ts` + `lib/money/trip.ts`: `convertMinor` overload รับเรทต่อรายการ; `sharesMinor`/`tripTotalMinor`/`balancesMinor` ใช้เรทที่เก็บใน expense + บวก payments pass.
11. [ ] `lib/split.ts`: `expToBase`/`expRate`/`formRate` (client), payments ใน balances, FX sub-labels helper; effMe integration.
12. [ ] `lib/types.ts`: `Bill.owner`, `Item.addedBy`, `Expense.date`/`Expense.manualRate`, `Trip.payments[]`, session `joinedAs`, pay/join state, `eatActor`/`editItemId`/`editingId`/`editingBillId`.
13. [ ] อัปเดต money tests: `lib/money/__tests__/{fx,trip}.test.ts`, `lib/split.test.ts` ให้ครอบคลุมเรทต่อรายการ + payments.

### (C) Frontend per screen
14. [ ] Global: `app/globals.css` (11 helper classes ใน media ≥1180px + `.ts-desk-foot` base); `components/layout/AppShell.tsx` colMode `ts-full`/`ts-mid`/`ts-wide`/`ts-narrow` + eatWho/join routes.
15. [ ] `stores/sessionStore.ts`: `joinedAs`/`effMe`/`amOwner`/`setMe`; `stores/eatStore.ts`: `eatActor`/`editItemId`/`whoName`/owner+addedBy/openBill-branch/pickWho/addWho/changeWho/addBillItem/openEatEdit/edit-save; `stores/tripsStore.ts`: date/rateMode/manualRate/openEdit/edit-save/pay-modal state/recordPayment/deletePayment/join methods.
16. [ ] eatHome: `app/eat/page.tsx` + `components/eat/BillCard.tsx` (actor switcher, filter, dynamic copy, owner avatar/tag, actor-aware pill, FAB gate).
17. [ ] eatCreate: `app/eat/new/page.tsx` (edit mode) + `components/ui/ItemsEditor.tsx`.
18. [ ] eatWho: `app/eat/[billId]/page.tsx` (หน้าใหม่) + `app/globals.css` grid.
19. [ ] split: `components/split/SplitView.tsx` (header actions, who banner, gating, inline self-add item, splitgrid/desk-foot, per-expense FX, canEdit) + `components/split/Breakdown.tsx` + callers `app/eat/[billId]/page.tsx`, `app/trips/[id]/split/[expenseId]/page.tsx`.
20. [ ] add-expense: `app/trips/[id]/add/page.tsx` (date card, FX toggle, manual input, convLabel/perHead via formRate).
21. [ ] expenses tab: `components/trips/ExpenseCard.tsx` (expToBase + `· เรทเอง`) + `app/trips/[id]/page.tsx`.
22. [ ] balances/repayment: `app/trips/[id]/page.tsx` (จ่ายคืน button, `บันทึกการจ่ายคืน` modal, currency picker, note, history `ประวัติการจ่ายคืน` + ลบ, FX sub-labels) + `components/ui/BottomSheet.tsx` (desktop modal variant `ts-paywrap`/`ts-paycard`).
23. [ ] join: `app/trips/[id]/join/page.tsx` + `app/eat/[billId]/join/page.tsx` (3-step, demo-auth, all Thai copy) + `lib/useCopy.ts`; entry points ใน `app/trips/[id]/invite/page.tsx` + `app/eat/[billId]/summary/page.tsx`.
24. [ ] joined-banner ใน `app/trips/[id]/page.tsx`; dashboard `app/trips/page.tsx` (owed via effMe).
25. [ ] settings owner-gate: `app/trips/[id]/settings/page.tsx` (delete gate + member notice).
26. [ ] layout-only: `app/login/page.tsx`, `app/profile/page.tsx`, `app/trips/new/page.tsx` (ts-form2/span2 — ส่วนใหญ่มี `dt:` แล้ว, ตรวจให้ครบ).

### (D) Verify
27. [ ] `npm run lint` + `tsc --noEmit` ผ่าน; drizzle migrations apply บน DB สะอาด (`drizzle/000x_*`).
28. [ ] Unit: money/split tests (FX ต่อรายการ + partial payment balances Σ=0) ผ่าน.
29. [ ] Manual (via /run หรือ /verify): (a) invitee เห็น bill list กรอง + no FAB + eatWho + self-add item; (b) backdate expense + manual rate → ยอด settlement คงที่หลัง reload; (c) record partial payment → transfer amount ลด, ลบ payment → ยอดกลับ; (d) join flow trip+eat ทั้ง authed/not-authed; (e) non-owner ไม่เห็นปุ่มลบทริป; (f) desktop ≥1180px: split 2 คอลัมน์ + pay modal centered.

---

## 5. Open questions / risks

1. **FX rate — เก็บ vs re-derive.** Design mock ใช้ `rateOn = sin(days/11+seed)` deterministic ต่อวัน. Production ต้องตัดสิน: (แนะนำ) **snapshot เรทที่ตัดจริงลง `expenses.fx_rate_scaled` ณ เวลาบันทึก** เพื่อยอดคงที่ — หรือ query live-FX-by-date ทุกครั้ง (จะทำให้ settlement เลื่อน). ต้องมี rate provider by-date จริง (`GET /fx/rates` ปัจจุบันไม่รับ date param).
2. **`settlements` เดิมจะเก็บหรือทิ้ง.** Toggle model กับ Stripe `payout_id`/`stripe_payment_intent_id` ผูกกันอยู่ (Phase 2). ต้องตัดสินว่า `settlement_payments` เสริม หรือแทน — และ balances ควรหยุดอ่าน `isSettled` ทันทีหรือค่อย migrate.
3. **`payCur` เก็บ raw + base.** Design เก็บทั้ง base amount และ raw+cur. ต้องยืนยันว่าใช้ `convertMinor` (THB-pivot) ณ **วันที่จ่าย** หรือเรทวันนี้ — และจะ snapshot เรทของ payment ด้วยไหม (ถ้าไม่ ยอด base ของ payment จะเลื่อนเมื่อเรทเปลี่ยน).
4. **`Bill.owner` vs `bills.ownerId`.** DB owner เป็น `profile_id`; design `owner` เป็น member id (`p1`/`p2`). ต้อง map: owner-member = bill_member ที่ `profile_id === bills.ownerId` (หรือเพิ่ม flag). อาจต้อง derive ตอน serialize.
5. **`addedBy` ฝั่ง trip.** Diff เน้น self-add เฉพาะ eat bill; ยังไม่ชัดว่า trip expense ต้องรองรับ self-add item ด้วยไหม (ถ้าใช่ ต้องเพิ่ม `expense_items.added_by` เพิ่มเติมข้อ B4).
6. **demo-auth toggle ในโปรดักชัน.** เป็น prototype switch; ต้องแทนด้วย auth state จริง แต่ **ทั้งสอง CTA variant (Google login vs direct join)** ต้องคงไว้ตาม auth state — ยืนยัน routing หลัง Google login กลับมา resume join ที่ step name.
7. **eatWho เป็น route หรือ mode.** klaharn ใช้ route-based (`app/eat/[billId]/page.tsx`). ต้องตัดสินว่า eatWho เป็น query/segment ใหม่ (`?who=1`) หรือหน้าแยก — กระทบ AppShell colMode (`ts-mid`) + back navigation.
8. **join guest = member ไม่มี profile.** addWho/joinFinish สร้าง member `status:'joined'` โดยยังไม่ผูก account จริง — ยืนยันว่า `trip_members.profile_id` null ได้ (schema อนุญาต) และ RLS (`drizzle/0002_rls.sql`) ยอมให้ guest ที่ยังไม่ auth เขียน member ผ่าน invite token.
9. **Trip t1 currency เปลี่ยน JPY→THB** ในดีไซน์เป็นแค่ seed demo — ยืนยันว่าเป็น seed change เท่านั้น ไม่ใช่ business rule (ไม่บังคับ base = THB).