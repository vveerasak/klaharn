# klaharn — Canonical Backend Design

> Status: canonical merge of four independent design drafts (schema / API / money-engine / payments-auth). Downstream code generation follows this document **literally**. Every table name, column name, enum, endpoint path and money-engine signature below is FINAL.

---

## 1. Overview & Principles

klaharn is a Thai trip-expense & bill-splitting app migrating from a client-only Zustand+localStorage prototype to a real Postgres backend on Supabase.

Locked, non-negotiable principles (design AROUND these):

1. **Postgres on Supabase, Drizzle ORM** (TS schema → generated SQL migrations).
2. **Money = integer minor units (`bigint`)** with a per-currency exponent. NEVER float/`numeric` for stored balances. The only intentional non-integer is the FX rate, and even that is stored as a scaled integer (`rate_scaled bigint`, ×1e9).
3. **Exact arithmetic via largest-remainder (Hamilton) allocation** so per-person shares always reconcile to the whole ("หารไม่ลงตัว" is impossible).
4. **Auth deferred**: every "person" FK points at `profiles.id` which equals `auth.users(id)`. A mock current-user seam (`CURRENT_USER_ID='m1'` → a fixed profile uuid) satisfies "session" today; RLS policies ship but are enforced at OAuth cutover with **no schema change**.
5. **Computed, never stored**: receipt breakdown, shares, balances, transfers, FX-converted values, trip/expense/bill totals. Only inputs + settle/payment snapshots persist.
6. **Timestamps everywhere** (`created_at`/`updated_at` timestamptz UTC). `bills.created_at` / `expenses.created_at` / `trips.created_at` are first-class financial anchors for the future Stripe collection trigger.
7. **Two product modes share ONE receipt engine**: an Eat `bill` and a trip item-mode `expense` both feed `receiptComputeMinor`.

### Cross-draft conflicts resolved (pinned)

| Topic | Decision |
|---|---|
| Member tables | **Separate** `trip_members` + `bill_members` (NOT one polymorphic `members`). Item claims FK to different member tables; different roots, lifecycles, RLS. |
| Primary key format | **UUIDv7**, app-generated (`$defaultFn`), time-sortable. Prototype short ids (`t1`,`m1`,`e1`,`x1`) are dropped as identifiers, mapped to uuids only during seed. |
| Receipt columns | **Duplicated** onto `expenses` and `bills` via a shared Drizzle column-mixin (`receiptColumns`), NOT a unified `receipts` table. |
| Transfers | **Computed, never stored.** Only the settle toggle + payment snapshot persist in `settlements`. |
| Percentages | **Integer basis points** (`*_bps`, 0..10000): 7%→700, 10%→1000. |
| Settle flag column | `is_settled boolean` + `settled_at` (CHECK `is_settled = (settled_at IS NOT NULL)`). |
| Discount pct column | `food_discount_pct_bps` (suffixed `_bps`, consistent with `service_rate_bps`,`vat_rate_bps`). |
| FX rate storage | `fx_rates.rate_scaled bigint` scaled **×1e9** (reconciles money-engine `convertMinor`; supersedes drafts' `numeric(20,10)` and `×1e8`). |
| Currency type | `text` FK → `currencies.code` (NOT a pg enum) so exponent/symbol/FX extend without migration. |
| Invites | ONE `invites` table (trip XOR bill via `num_nonnulls`=1 CHECK). Bill "shareSlug" == an invite row with `bill_id` set. |
| API base | `/api/v1/*`. |
| Pagination | Keyset on `(created_at DESC, id)`, cursor = base64 of last row. |
| Connect status | enum `stripe_connect_status` + boolean mirrors (`charges_enabled`,`payouts_enabled`,`details_submitted`). Draft's `onboarding_status` text dropped in favor of the enum. |

---

## 2. Money & Integer-Minor-Units Strategy

### 2.1 Storage
- Every stored amount is `bigint` **minor units**. `minor = major × 10^exponent`. THB 120.50 → `12050`; JPY 4800 → `4800` (exponent 0).
- Exponent source of truth = `currencies.exponent` (row per currency) **and** a mirrored `EXP: Record<CurrencyCode,number>` in `lib/money/currency.ts` for pure client formatting. THB/USD/EUR/… = 2; JPY/KRW/VND = 0. This matches Stripe's zero-decimal list, so columns feed Stripe with no reconversion.
- Percentages → integer **basis points** (`_bps`, 1/10000). `amount = roundDiv(base × bps, 10000)`.
- FX rate → `rate_scaled bigint` = `round(THB_per_1_major × 1e9)` (0.24 → `240000000n`).

### 2.2 Never stored (recomputed on read, mirroring `lib/split.ts`)
`gross/food/perNet`, `foodSub/alcSub`, resolved `disc/service/vat/net`, `shares`, `balances`, `transfers`, `expNet`, `tripTotal`, `billTotal`. The seed's `b1.foodDiscount:77` alongside `foodDiscountPct:"10"` is a cached display value — persist ONLY the inputs (`discount_type`,`food_discount_pct_bps`,`food_discount_minor`) and recompute; the stored amount is authoritative **only** when `discount_type='amount'`.

### 2.3 Largest-remainder (Hamilton) allocation — the single anti-drift primitive

```
allocate(total: bigint, weights: bigint[]): bigint[]
  n = weights.length; if n==0 return []
  W = Σweights; if W==0n return allocate(total, weights.map(_=>1n))   // degenerate → equal
  for i in 0..n-1:
    prod       = total * weights[i]      // exact bigint
    parts[i]   = prod / W                // floor (operands ≥ 0)
    remainder[i]= prod - parts[i]*W      // == prod mod W, in [0,W)
  leftover = total - Σparts              // integer in [0, n-1]
  order = indices sorted by (remainder DESC, index ASC)   // deterministic
  for k in 0..leftover-1: parts[order[k]] += 1n
  return parts                           // INVARIANT: Σparts === total, exactly
```
Helpers: `allocateEqual(total,n)=allocate(total,[1n×n])`; `allocateClampedEqual(total,caps)` = equal split capped per-person with **no** shortfall redistribution (reproduces the prototype's `Math.min(disc/N, base)` for equal-mode fixed-amount discounts).

`roundDiv(num,den)` = half-up for non-negatives = `(num + den/2n) / den`. It is the ONLY place a percentage/FX is rounded, and it rounds the **aggregate once**; `allocate` then distributes that exact aggregate with zero remainder.

### 2.4 Order of operations (verbatim from prototype, in integer math)
1. Split each item price among claimers (empty `claimedBy` → whole pool) with `allocateEqual`; accumulate `gross[id]`, and `food[id]` when `!alcohol`. (rounding #1: item indivisibility, conserved per item)
2. `disc = receiptDiscountMinor` — percent: `roundDiv(foodSub × pctBps, 10000)` clamped to `[0, foodSub]`; amount: `food_discount_minor` clamped. (rounding #2)
3. `equalSplit = discountType!=='percent' && discountSplit==='equal'`. Proportional: `dp[] = allocate(disc, foodWeights)`. Equal: `dp[] = allocateClampedEqual(disc, grossCaps)`.
4. `afterD[id] = gross[id] − dp[id]`; `afterDiscTotal = grossTotal − Σdp`.
5. `serviceTotal = roundDiv(afterDiscTotal × serviceBps, 10000)` (#3); `svc[] = allocate(serviceTotal, afterD weights)`.
6. `vatTotal = roundDiv((afterDiscTotal+serviceTotal) × vatBps, 10000)` (#4); `vat[] = allocate(vatTotal, (afterD+svc) weights)`.
7. `perNet[id] = afterD[id]+svc[id]+vat[id]`; `net = afterDiscTotal+serviceTotal+vatTotal`. Σ per-person === net by construction.

### 2.5 FX — integer, THB pivot, one rounding per crossing
`convertMinor(m, src, base) = roundDiv( m × rateScaled(src) × 10^EXP[base], rateScaled(base) × 10^EXP[src] )`. Identity when `src===base` (same-currency trips are bit-identical to the prototype, zero FX rounding). `sharesMinor` converts the **expense total once**, then `allocate`s across members, so FX rounding never cascades into drift.

### 2.6 Worked example — bill `b1` (THB, satang)
gross `{p1:20000, p2:31000, p3:32500, p4:14500}` Σ=98000 (=฿980). foodSub=77000, alcSub=21000.
disc(10%)=`roundDiv(77000×1000,10000)`=7700 → proportional `allocate(7700,[13000,24000,25500,14500])` = `{1300,2400,2550,1450}`.
afterDiscTotal=90300; service(1000bps)=9030 → `{1870,2860,2995,1305}`.
vatTotal(700bps on 99330)=6953 → floors `{1439,2202,2306,1004}` (Σ6951, leftover 2) → top remainders p1,p4 +1 → `{1440,2202,2306,1005}`.
perNet `{p1:22010, p2:33662, p3:35251, p4:15360}` Σ=106283 satang (฿1,062.83) → `fmtMinorRounded` ฿220/฿337/฿353/฿154, total ฿1,063 (matches prototype).

### 2.7 Engine function signatures (final — module `lib/money`)
```ts
exponentOf(cur: CurrencyCode): number
toMinor(human: string | number, cur: CurrencyCode): bigint          // string-parse, never float-multiply
fromMinor(m: bigint, cur: CurrencyCode): string
fmtMinorRounded(m: bigint, cur: CurrencyCode): string               // byte-compatible with prototype fmt()
roundDiv(num: bigint, den: bigint): bigint
allocate(total: bigint, weights: bigint[]): bigint[]
allocateEqual(total: bigint, n: number): bigint[]
allocateClampedEqual(total: bigint, caps: bigint[]): bigint[]
rateScaled(cur: CurrencyCode): bigint                               // THB per 1 major ×1e9
convertMinor(m: bigint, src: CurrencyCode, base: CurrencyCode): bigint
billTotalMinor(items): bigint; foodSubtotalMinor(items): bigint; alcoholSubtotalMinor(items): bigint
receiptDiscountMinor(r): bigint
splitItemMinor(item, pool): Array<[string, bigint]>
receiptComputeMinor(r, pool): ReceiptComputationMinor              // { gross,food,perNet: Map; foodSub,alcSub,disc,service,vat,net: bigint; equalSplit; serviceBps; vatBps }
expIsItems(e): boolean; expPool(t,e): string[]
expNetMinor(t,e): bigint
sharesMinor(t,e): Map<string,bigint>                               // trip BASE minor units, Σ===convertMinor(expNet)
balancesMinor(t): Map<string,bigint>                               // Σ===0 exactly
transfersMinor(t): Transfer[]                                      // amount: bigint; greedy creditor↔debtor
tripTotalMinor(t): bigint
billSharesMinor(bill): ReceiptComputationMinor
```

---

## 3. Data Model

### 3.1 ASCII ER overview
```
auth.users(id) ─1:1─ profiles ──< trips ──< trip_currencies >── currencies ──< fx_rates
                       │            │  \                              ^   ^
                       │            │   \─< trip_members             /   /
                       │            │        \                      /   /
                       │            │         └──< expenses ───────/   /
                       │            │               ├─< expense_participants >─ trip_members
                       │            │               └─< expense_items ─< expense_item_claims >─ trip_members
                       │            └──< settlements >── trip_members
                       │            └──< invites >── (trip XOR bill)
                       ├──< bills ──< bill_members
                       │        └──< bill_items ─< bill_item_claims >── bill_members
                       │
                Phase-2: profiles.stripe_* ; trips ─1:1─ trip_funds ──< fund_contributions ── payment_intents
                         settlements ── payouts ; stripe_events (ledger)
```

### 3.2 Enums
```
member_status         = ('joined','pending')
member_role           = ('owner','member')
split_mode            = ('equal','items')
discount_type         = ('percent','amount')
discount_split        = ('proportional','equal')
stripe_connect_status = ('none','pending','active','restricted','disabled')
-- Phase 2:
trip_fund_status      = ('open','funded','closed','cancelled')
contribution_status   = ('pending','processing','succeeded','failed','refunded')
payment_intent_status = ('requires_payment_method','requires_action','processing','succeeded','canceled')
payout_status         = ('pending','in_transit','paid','failed','reversed')
settlement_method     = ('cash','stripe')
stripe_event_status   = ('received','processed','ignored','error')
```
(`currency` is `text` FK → `currencies.code`, NOT an enum.)

### 3.3 Core tables (DDL-style)

**profiles** — 1:1 with `auth.users`; app identity + forward-looking Stripe fields.
```
id                        uuid PK  REFERENCES auth.users(id) ON DELETE CASCADE   -- == auth.uid()
display_name              text NOT NULL                 -- Profile.name
full_name                 text
email                     text UNIQUE
country_code              text                          -- ISO-2 e.g. 'TH'
default_currency_code     text NOT NULL DEFAULT 'THB' REFERENCES currencies(code)
avatar_color              text  CHECK (~ '^#[0-9A-Fa-f]{6}$')
stripe_customer_id        text UNIQUE
stripe_connect_account_id text UNIQUE
stripe_connect_status     stripe_connect_status DEFAULT 'none'
connect_account_type      text NOT NULL DEFAULT 'express'
charges_enabled           boolean NOT NULL DEFAULT false
payouts_enabled           boolean NOT NULL DEFAULT false
details_submitted         boolean NOT NULL DEFAULT false
requirements_due          jsonb
default_payout_currency   text REFERENCES currencies(code)
stripe_account_updated_at timestamptz
created_at, updated_at    timestamptz NOT NULL DEFAULT now()
INDEX(country_code)
```

**currencies** — exponent/symbol source of truth (replaces SYM).
```
code text PK  CHECK (~ '^[A-Z]{3}$')
exponent smallint NOT NULL CHECK (BETWEEN 0 AND 4)     -- JPY/KRW/VND=0 else 2
symbol   text NOT NULL
name     text
stripe_three_decimal boolean NOT NULL DEFAULT false     -- reserved (BHD/KWD/OMR)
is_active boolean NOT NULL DEFAULT true
created_at timestamptz NOT NULL DEFAULT now()
INDEX(is_active)
```

**fx_rates** — time-series FX behind RATE (THB pivot).
```
id uuid PK
quote_code   text NOT NULL REFERENCES currencies(code)
pivot_code   text NOT NULL DEFAULT 'THB' REFERENCES currencies(code)
rate_scaled  bigint NOT NULL CHECK (rate_scaled > 0)    -- THB per 1 quote major, ×1e9
effective_at timestamptz NOT NULL DEFAULT now()
source       text
created_at   timestamptz NOT NULL DEFAULT now()
UNIQUE(quote_code, pivot_code, effective_at); INDEX(quote_code, effective_at DESC)
```

**trips**
```
id uuid PK
owner_id            uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE
name                text NOT NULL
meta                text
base_currency_code  text NOT NULL REFERENCES currencies(code)   -- the PRIMARY (single source; no is_primary flag)
icon                text
icon_bg             text CHECK (~ '^#[0-9A-Fa-f]{6}$')
created_at, updated_at timestamptz NOT NULL DEFAULT now()
deleted_at          timestamptz
FK (id, base_currency_code) → trip_currencies(trip_id, currency_code) DEFERRABLE INITIALLY DEFERRED
INDEX(owner_id); INDEX(deleted_at)
```

**trip_currencies**
```
trip_id       uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE
currency_code text NOT NULL REFERENCES currencies(code)
created_at    timestamptz NOT NULL DEFAULT now()
PK (trip_id, currency_code); INDEX(currency_code)
```

**trip_members** — per-trip identity (Member); NOT a person.
```
id uuid PK                                          -- member identity ≠ profiles.id
trip_id     uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE
profile_id  uuid REFERENCES profiles(id) ON DELETE SET NULL   -- NULL while pending
name        text NOT NULL
initial     text NOT NULL
color       text NOT NULL CHECK (~ '^#[0-9A-Fa-f]{6}$')
role        member_role   NOT NULL DEFAULT 'member'
status      member_status NOT NULL DEFAULT 'pending'
invite_token text
joined_at   timestamptz
created_at, updated_at timestamptz NOT NULL DEFAULT now()
UNIQUE(trip_id, id)  -- composite-FK target
UNIQUE(trip_id, profile_id) WHERE profile_id IS NOT NULL
INDEX(trip_id); INDEX(profile_id)
-- app/trigger: exactly one role='owner' per trip
```

**expenses** — carries the 6 receipt-adjustment columns (mixin).
```
id uuid PK
trip_id             uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE
title               text NOT NULL
icon                text
amount_minor        bigint NOT NULL CHECK (>=0)   -- equal: entered amt; items: gross subtotal (net COMPUTED)
currency_code       text NOT NULL
paid_by_member_id   uuid NOT NULL
split_mode          split_mode NOT NULL DEFAULT 'equal'
-- receiptColumns mixin:
discount_type       discount_type NOT NULL DEFAULT 'percent'
food_discount_pct_bps integer NOT NULL DEFAULT 0 CHECK (BETWEEN 0 AND 10000)
food_discount_minor bigint  NOT NULL DEFAULT 0 CHECK (>=0)
discount_split      discount_split NOT NULL DEFAULT 'proportional'
service_rate_bps    integer NOT NULL DEFAULT 0 CHECK (>=0)
vat_rate_bps        integer NOT NULL DEFAULT 0 CHECK (>=0)
created_at, updated_at timestamptz NOT NULL DEFAULT now()
deleted_at          timestamptz
FK (trip_id, currency_code)     → trip_currencies(trip_id, currency_code) ON DELETE RESTRICT
FK (trip_id, paid_by_member_id) → trip_members(trip_id, id) ON DELETE RESTRICT
UNIQUE(trip_id, id); INDEX(trip_id, created_at DESC, id)
```

**expense_participants** (equal-mode) — PK `(expense_id, member_id)`, composite FKs `(trip_id,expense_id)`→expenses, `(trip_id,member_id)`→trip_members, both ON DELETE CASCADE.

**expense_items** — `id` PK; `(trip_id,expense_id)`→expenses CASCADE; `name`, `price_minor bigint CHECK(>=0)` (LINE total), `alcohol boolean`, `quantity smallint DEFAULT 1 CHECK(>=1)` (display-only), `sort_order`. UNIQUE(trip_id, id).

**expense_item_claims** — PK `(expense_item_id, member_id)`; `(trip_id,expense_item_id)`→expense_items CASCADE, `(trip_id,member_id)`→trip_members CASCADE. Empty claim set is valid (compute falls back to pool). toggleClaim = insert/delete.

**bills** — standalone Eat receipt, same mixin. `created_at` = Stripe-collection anchor.
```
id uuid PK
owner_id            uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE
name                text NOT NULL
icon                text
currency_code       text NOT NULL REFERENCES currencies(code)
paid_by_member_id   uuid NOT NULL
-- receiptColumns mixin (identical to expenses)
created_at, updated_at timestamptz NOT NULL DEFAULT now()
deleted_at          timestamptz
FK (id, paid_by_member_id) → bill_members(bill_id, id) DEFERRABLE INITIALLY DEFERRED
INDEX(owner_id); INDEX(created_at DESC, id); INDEX(deleted_at)
```

**bill_members** — like trip_members but no `role`; `id` PK, `bill_id`→bills CASCADE, `profile_id`→profiles SET NULL, `name/initial/color/status/invite_token/joined_at/sort_order`. UNIQUE(bill_id, id); UNIQUE(bill_id, profile_id) WHERE profile_id IS NOT NULL.

**bill_items** — `id` PK, `bill_id`→bills CASCADE, `name/price_minor/alcohol/quantity/sort_order`. UNIQUE(bill_id, id).

**bill_item_claims** — PK `(bill_item_id, member_id)`; `(bill_id,bill_item_id)`→bill_items CASCADE, `(bill_id,member_id)`→bill_members CASCADE.

**settlements** — persisted settle toggle + payment snapshot; transfers stay computed.
```
id uuid PK
trip_id         uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE
from_member_id  uuid NOT NULL      -- debtor
to_member_id    uuid NOT NULL      -- creditor
amount_minor    bigint NOT NULL DEFAULT 0 CHECK (>=0)   -- SNAPSHOT at settle time (base ccy)
currency_code   text NOT NULL REFERENCES currencies(code)
is_settled      boolean NOT NULL DEFAULT false
settled_at      timestamptz
method          settlement_method   -- cash|stripe (Phase 2)
payout_id       uuid                -- → payouts(id) (Phase 2)
stripe_payment_intent_id text UNIQUE
created_at, updated_at timestamptz NOT NULL DEFAULT now()
FK (trip_id, from_member_id) → trip_members(trip_id, id) ON DELETE CASCADE
FK (trip_id, to_member_id)   → trip_members(trip_id, id) ON DELETE CASCADE
UNIQUE(trip_id, from_member_id, to_member_id)           -- toggle identity (tripId:from:to)
CHECK (from_member_id <> to_member_id)
CHECK (is_settled = (settled_at IS NOT NULL))
```

**invites** — shareable link (trip XOR bill).
```
id uuid PK
token       text NOT NULL UNIQUE          -- klaharn.app/j/<token>  (bill share alias uses same field)
trip_id     uuid REFERENCES trips(id) ON DELETE CASCADE
bill_id     uuid REFERENCES bills(id) ON DELETE CASCADE
created_by  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE
expires_at  timestamptz
max_uses    integer CHECK (max_uses IS NULL OR max_uses >= 1)
use_count   integer NOT NULL DEFAULT 0 CHECK (>=0)
revoked     boolean NOT NULL DEFAULT false
created_at  timestamptz NOT NULL DEFAULT now()
CHECK (num_nonnulls(trip_id, bill_id) = 1)
```

### 3.4 Phase-2 payment tables (schema now, logic later)
- **trip_funds**: `id`, `trip_id UNIQUE`→trips, `currency_code`, `target_amount_minor bigint`, `collected_amount_minor bigint DEFAULT 0`, `status trip_fund_status`, `deadline_at` (= `trips.created_at + N days`), `created_by`→profiles, timestamps + `deleted_at`.
- **fund_contributions**: `id`, `fund_id`→trip_funds, `trip_member_id`→trip_members, `payer_profile_id`→profiles, `expected_amount_minor` (largest-remainder share snapshot), `amount_received_minor DEFAULT 0`, `currency_code`, `status contribution_status`, `stripe_payment_intent_id UNIQUE`, `idempotency_key`, timestamps.
- **payment_intents**: `id`, `stripe_payment_intent_id UNIQUE`, `contribution_id`→fund_contributions, `amount_minor`, `currency_code`, `status payment_intent_status`, `latest_charge_id`, `livemode`, timestamps. **client_secret NEVER persisted.**
- **payouts**: `id`, `trip_id`→trips, `fund_id`→trip_funds, `payee_profile_id`→profiles, `destination_account` (Connect id snapshot), `stripe_transfer_id UNIQUE`, `stripe_payout_id UNIQUE`, `amount_minor`, `currency_code`, `status payout_status`, `idempotency_key`, timestamps.
- **stripe_events**: `id text PK` (evt_…), `type`, `api_version`, `livemode`, `payload jsonb`, `status stripe_event_status`, `error`, `received_at`, `processed_at`. Webhook idempotency: `INSERT … ON CONFLICT DO NOTHING`.

---

## 4. Serving Computed Values
Every single-resource GET embeds a `computed` block so a screen renders in one request; the same computations are also standalone sub-resources for cheap post-mutation refresh:
- `GET /trips/{id}/balances` → `{ currency, balances: { <memberId>: netMinor } }` (`balancesMinor`).
- `GET /trips/{id}/settlements` → `{ currency, allSettled, transfers: [{fromMemberId,toMemberId,amountMinor,settled,settledAt}] }` (`transfersMinor` joined to persisted toggle).
- `GET /trips/{id}/expenses/{id}/breakdown` and `GET /bills/{id}/breakdown` → `ReceiptComputationMinor` (items) or `{ perHeadMinor, sharesMinor }` (equal).
List endpoints embed only a lightweight `summary` (`totalMinor`, `myNetMinor`) per row. `?include=` trims/expands embeds. Stale settlement pairs simply stop appearing in the computed transfer list; between toggles the app compares live transfer vs snapshot to surface drift.

---

## 5. REST API

### 5.1 Conventions
- Base `/api/v1/*`, Route Handlers `app/api/v1/**/route.ts`. JSON in/out. Reference data cacheable; user-owned `no-store`.
- IDs on the wire are always uuids as `id`. Member references (paidBy, participants[], claimedBy[], transfer from/to) use the member uuid. The caller's own member row is flagged `isMe:true`; clients never hardcode an id.
- Money on the wire: JSON integers with a `Minor` suffix (`priceMinor`,`amountMinor`,`netMinor`,`perNetMinor`). Percentages as integer bps with `Bps` suffix (`foodDiscountPctBps`,`serviceRateBps`,`vatRateBps`); fixed discount `foodDiscountMinor`. `discountType` `"percent"|"amount"`, `discountSplit` `"proportional"|"equal"`. Client fetches `/currencies` once for `{code,symbol,exponent}` to format.
- Claim toggling is idempotent set-membership: `PUT .../claims/{memberId}` adds, `DELETE` removes (replaces both stores' `toggleClaim`).
- Timestamps: ISO-8601 UTC. Mutations return an ETag; `PATCH`/`DELETE` may send `If-Match` (409 on stale). `Idempotency-Key` honored on creating POSTs.

### 5.2 Error model
Uniform envelope on non-2xx: `{ "error": { "code": SCREAMING_SNAKE, "message": string, "details"?, "requestId": string } }`. Success bodies are the bare resource / `{ data, page }` for lists.
Codes: 200, 201, 204; 400 `BAD_REQUEST`, 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 404 `NOT_FOUND` (never leak existence), 409 `CONFLICT` (business: `LAST_CURRENCY`, `PAYER_IN_USE`, `CURRENCY_IN_USE`, stale `If-Match`, idempotency reuse), 422 `VALIDATION_FAILED` (`details`=`[{path,code,message}]`), 429 `RATE_LIMITED`, 500 `INTERNAL`. Every body/query parsed with a shared zod schema; money fields = non-negative safe ints, bps = 0..10000-ish ints, currency ∈ supported set, ids = uuid.

### 5.3 Pagination
Keyset on `(created_at DESC, id)`; `?limit=` (default 20, max 100), `?cursor=` (base64 of last row). Response `{ data:[…], page:{ nextCursor|null, hasMore } }`. Always-small nested collections (a trip's members/currencies/settlements, a bill's items/members) are returned in full inside the parent, not paginated.

### 5.4 Auth levels
`public`, `session` (mock user seam satisfies this), `session+member`, `session+owner`, `public+signature` (Stripe webhook). Guest invite/share paths use service-role Route Handlers after token validation (see §8).

---

## 6. Timestamp Strategy
Every table: `created_at`/`updated_at timestamptz NOT NULL DEFAULT now()` (UTC). `updated_at` maintained by a `BEFORE UPDATE` trigger (`moddatetime`/`set_updated_at()`), never app code, because writes arrive from Route Handlers, Stripe webhooks and SQL. Soft-delete: `deleted_at timestamptz` on trips/expenses/bills (+ all Phase-2 money tables); `deleteTrip` = `UPDATE … deleted_at=now()`; reads filter `deleted_at IS NULL`. Partial UNIQUE indexes `WHERE deleted_at IS NULL` so tombstones don't block re-creation. Feeds order by `(created_at DESC, id)` (never `updated_at`); `trips.created_at`/`bills.created_at` are the Stripe-collection anchors (open funding window, derive `deadline_at`, immutable audit reference); `updated_at` flags post-collection edits requiring reconciliation.

---

## 7. Phase-2 Stripe Funding + Payouts
Two flows, seams only today:
- **Flow 1 (collect the trip pot):** `POST /trips/{id}/funding/intents` creates a Stripe PaymentIntent (`amount=expected_amount_minor`, `currency=fund.currency`, `customer=payer.stripe_customer_id`, `metadata={fund_id,contribution_id,trip_id}`, `idempotency_key=contribution_id`); persist `payment_intents` row + `stripe_payment_intent_id`; return `client_secret` to browser but never store it. Confirmation is authoritative via **webhook** (`payment_intent.succeeded` → contribution `succeeded`, recompute `trip_funds.collected_amount_minor`, flip `status='funded'` when collected≥target). Collect strictly in `fund.currency` (no cross-currency charge).
- **Flow 2 (payout via Connect):** at trip end compute `transfersMinor` (still computed), materialize `settlements` rows; cash settle = `PATCH` → `is_settled`, `method='cash'`; Stripe payout requires `payee.payouts_enabled` → Stripe Transfer to `stripe_connect_account_id` → `payouts` row; webhook `payout.paid` → `payouts.status='paid'`, `settlements.is_settled=true`.
Profile payment fields per §3.3. Webhook handling: verify `Stripe-Signature`, then `INSERT INTO stripe_events(id) ON CONFLICT DO NOTHING` (exactly-once). Pin the Stripe API version, record on `stripe_events.api_version`. Every Stripe-triggering write carries an `idempotency_key`. Contributions snapshot their own amount so later receipt edits can't change what was charged.

---

## 8. Deferred Supabase Auth + RLS
Identity chain `auth.uid() === auth.users.id === profiles.id`. Every person-FK points at `profiles.id`. Members are NOT people: `member.profile_id` is NULL while pending, set (status→`joined`, `joined_at`) on invite redemption. Declare `auth.users` via `pgSchema('auth').table('users', { id: uuid().primaryKey() })` for FK typechecking only — migrations must NOT emit CREATE/DROP for it.

**Mock seam (now):** seed ONE `auth.users` row (service-role insert, keep the FK real) + one `profiles` row with a stable uuid mirroring `CURRENT_USER_ID='m1'`; `getCurrentUserId()` returns that constant. At cutover: (1) Google sign-in creates `auth.users`; (2) AFTER INSERT trigger upserts `profiles`; (3) backfill pending members by matching invite email; (4) flip `getCurrentUserId()` to `supabase.auth.getUser()` — the ONLY code change; (5) enable RLS + policies. **No schema change.**

**RLS plan:** SECURITY DEFINER STABLE helpers (search_path pinned) `is_trip_member(t)`, `is_trip_owner(t)`, `is_bill_member(b)`, `is_bill_owner(b)` (DEFINER avoids trip_members self-reference recursion). ENABLE RLS on every app table. profiles: `id = auth.uid()`. currencies/fx_rates: SELECT `true`, writes service_role only. trips: SELECT owner-or-member, INSERT `owner_id=auth.uid()`, UPDATE/DELETE owner. Trip children: SELECT by membership; expenses/items/participants/claims writable by any joined member; `trip_currencies`/member management owner-only. bills + children: owner-or-member. settlements: member SELECT; toggle by owner or the from/to member. invites: `created_by=auth.uid()` or owner. **Anonymous invitee path** (`ไม่ต้องสมัครสมาชิก`): RLS denies no-`auth.uid()` guests by design; guest read+claim served via service-role Route Handlers after validating `invites` (not revoked/expired, `use_count < max_uses`) scoped to the single trip/bill (or SECURITY DEFINER RPCs `redeem_invite`/`guest_toggle_claim`).

---

## 9. Ordered Migration Plan
1. `0000_extensions.sql` — `pgcrypto`, `moddatetime`; declare `auth` schema reference (no create).
2. `0001_enums.sql` — all enums (§3.2).
3. `0002_reference.sql` — `currencies`, `fx_rates` (+ seed currencies).
4. `0003_profiles.sql` — `profiles` (core + Stripe columns) + FK to `auth.users`.
5. `0004_trips.sql` — `trips`, `trip_currencies`, `trip_members` (+ deferrable base-currency FK, owner-uniqueness trigger).
6. `0005_expenses.sql` — `expenses`, `expense_participants`, `expense_items`, `expense_item_claims`.
7. `0006_bills.sql` — `bills`, `bill_members`, `bill_items`, `bill_item_claims`.
8. `0007_settlements_invites.sql` — `settlements`, `invites`.
9. `0008_triggers.sql` — `set_updated_at` triggers on all mutable tables; partial UNIQUE indexes `WHERE deleted_at IS NULL`.
10. `0009_payments_phase2.sql` — `trip_funds`, `fund_contributions`, `payment_intents`, `payouts`, `stripe_events`.
11. `0010_rls.sql` — helper functions + ENABLE RLS + policies.
12. `0011_seed.sql` — mock `auth.users` + profile, seed trips/bills mapped from the prototype (m1/p1/e1/x1 → uuids), fx_rates from RATE.

---

## 10. Open Questions & Gaps — Resolved for v1

The synthesis surfaced open questions and gaps. Decisions baked into this implementation:

| # | Question / Gap | Decision for v1 |
|---|---|---|
| Q1 | FX scale (1e9) & per-expense rate snapshot | Keep `RATE_SCALE = 1_000_000_000n`. FX stays **computed at read** (matches prototype); no `rate_used` snapshot on expenses yet — documented seam for historical reproducibility later. |
| Q2 | UUIDv7 vs v4 | **`gen_random_uuid()` (v4)**, built into Postgres 17 — no extra dependency. Keyset cursor is the composite `(created_at, id)`, base64-encoded. |
| Q3 | Bill share slug vs invite token | **One `invites` table.** A bill share link is an `invites` row with `bill_id` set; `/shared/bills/{slug}` resolves `invites.token`. No separate `bills.share_slug`. |
| Q4 | `removeCurrency` reassigning base currency | **Auto-reassign** `base_currency_code` to the next remaining currency (matches prototype); 409 `LAST_CURRENCY` only when it's the last one. |
| Q5 | Exactly-one-owner-per-trip | **Partial unique index** `UNIQUE (trip_id) WHERE role = 'owner'` (no trigger). |
| Q6 | Zero participants / empty pool | Engine guards `N = max(pool, 1)` and returns zero shares safely; contracts **422** on creating an equal-mode expense with 0 participants. |
| Q7 | Idempotency storage | Per-resource `idempotency_key` unique columns (Phase-2 money) + DB unique constraints; `Idempotency-Key` header honored best-effort. No generic idempotency table in v1. |
| Q8 | `default_payout_currency` | Defaults to the profile's display currency. |
| G1 | Countries reference | **Code-side** (`lib/countries.ts`, already exists). `profiles.country_code` has **no FK**; `GET /countries` serves the static list. |
| G2 | Seed name `"ปุ๊ (คุณ)"` / isMe | Seed preserves member names **verbatim**; `isMe` is derived from the session member id at read time. |
| G3 | Claim ∉ pool | App-level validation only (items-mode pools all members; equal-mode claims validated in the repo). |
| G4 | Rate limiting (429) | Reserved in the error model; no limiter middleware in v1. |
| G5 | `food_discount_minor` while `discount_type='percent'` | Engine ignores it (percent path is authoritative). No DB CHECK — kept permissive. |
| G6 | ETag / If-Match source | ETag = `updated_at` epoch-millis (weak validator). `If-Match` → 409 on stale. |
| G7 | Phase-2 contribution weighting | Deferred (stub). |
| G8 | Webhook out-of-order / reconciliation | Deferred (stub); `stripe_events` gives exactly-once ingestion. |
| G9 | API/repository test coverage | Money engine is **fully unit-tested** (the correctness-critical layer). API/repo tests are out of scope for this route-skeleton pass. |
| G10 | Deferrable composite-FK inserts | Trip/bill creation + seed wrap parent+child inserts in a **single transaction**. |
| G11 | Guest (profile-less) member vs RLS | Deferred to the auth phase. |

### Auth & RLS posture for this pass (login deferred)

- `profiles.id` is a plain `uuid PK DEFAULT gen_random_uuid()`. The **hard FK to `auth.users(id)` is NOT added yet** (avoids Drizzle trying to manage the `auth` schema and lets the mock profile seed without an `auth.users` row). The cutover ALTER is documented in the RLS migration.
- The server talks to Postgres through Drizzle over the pooled `postgres` role, which is **not** subject to the Data-API RLS path, so RLS status does not affect the mock API. RLS enablement is verified empirically against the live DB during migration; if it does not interfere with server access it is applied now (secure-by-default), otherwise the `0010_rls.sql` file ships ready to apply at OAuth cutover.
- `getCurrentUserId()` returns a fixed mock uuid (mirroring `CURRENT_USER_ID`). The **only** cutover change is swapping its body for `supabase.auth.getClaims()`; no schema change.
