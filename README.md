<div align="center">

<img width="1100" height="618" alt="order-demo" src="https://github.com/user-attachments/assets/636ce12c-7b08-43f7-ac46-4a4691386556" />

# 📦 Order Asset Manager

**A production-style operations workspace for e-commerce order and image-asset review — with a real accounting module underneath.**

▶︎ **[Watch the walkthrough video](https://github.com/user-attachments/assets/99b7d12d-1a9c-42bf-816a-630a13b6f895)**

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%7C%20RLS%20%7C%20Auth%20%7C%20Storage%20%7C%20Realtime-3fcf8e?logo=supabase)](https://supabase.com/)
[![PWA](https://img.shields.io/badge/PWA-offline%20ready-5a0fc8)](#frontend-engineering)
[![i18n](https://img.shields.io/badge/i18n-EN%20%7C%20JP-6366f1)](#internationalisation)

</div>

---

## Contents

- [What This Is](#what-this-is)
- [Reading Guide for Reviewers](#reading-guide-for-reviewers)
- [Highlight: The Payments Module](#highlight-the-payments-module)
- [Screens](#screens)
- [Architecture](#architecture)
- [Data Model](#data-model)
- [Security and Permissions](#security-and-permissions)
- [Frontend Engineering](#frontend-engineering)
- [Internationalisation](#internationalisation)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Scripts and Quality Gates](#scripts-and-quality-gates)
- [Demo Walkthrough](#demo-walkthrough)
- [Documentation Map](#documentation-map)
- [Trade-offs and Roadmap](#trade-offs-and-roadmap)

---

## What This Is

Order Asset Manager is a workspace for teams that prepare product imagery before launch, and then have to account for the money attached to those orders.

It is written as a technical portfolio system — not a CRUD demo. The point is to show how I take a messy operational process, model it, enforce its rules in the database rather than in the UI, and build a workspace an operator could actually sit in all day.

**The operational loop**

1. Find orders that are missing images or blocked in review.
2. Upload and annotate image assets.
3. Select a hero image and assign asset roles.
4. Review assets with structured verdicts and reason templates.
5. Resolve suggested relationships between orders.
6. Register incoming payments and allocate them against those orders.
7. Leave an auditable trail behind every one of those actions.

**Scale at a glance**

| | |
| --- | --- |
| Application code | ~26,800 lines of TypeScript / TSX |
| Database | 34 migrations, ~6,700 lines of SQL |
| Schema | 18 tables, 4 derived views, 44 RPCs |
| Surfaces | 9 workspace routes, 2 API route handlers, EN + JP throughout |

---

## Reading Guide for Reviewers

The fastest way to evaluate this project is to look at the workflow depth, the invariants, and the permission boundaries — in that order.

| Area | Why it matters | Start here |
| --- | --- | --- |
| Money invariants | Append-only ledger, row locks, invariant checks, and a concurrency proof. The densest engineering in the repo. | [`supabase/migrations/20260825000400_payments_review_fixes.sql`](supabase/migrations/20260825000400_payments_review_fixes.sql) |
| Payment design doc (JP) | How the accounting domain was designed before it was built: decisions, rejected alternatives, invariants. | [`docs/basic-design_payment-management.md`](docs/basic-design_payment-management.md) |
| Server Actions | The application service layer: reads, mutations, typed result envelopes, RPC delegation. | [`lib/actions.ts`](lib/actions.ts) · [`lib/payment-actions.ts`](lib/payment-actions.ts) |
| Permissions | Where `designer` / `reviewer` / `producer` / `manager` / `admin` actually diverge. | [`lib/permissions.ts`](lib/permissions.ts) |
| Schema, RLS, RPCs | The domain model and everything enforced below the application. | [`supabase/migrations`](supabase/migrations) |
| Route composition | How the workspace is split by workflow rather than by component. | [`app/orders`](app/orders) · [`app/payments`](app/payments) |
| Shared shell | Reusable layout, mobile navigation, demo banner, topbar composition. | [`components/workspace`](components/workspace) |
| Typed i18n | Compile-time-checked message catalogs instead of runtime string keys. | [`lib/i18n`](lib/i18n) |

---

## Highlight: The Payments Module

Most portfolio projects stop at CRUD. This one models a domain where being *approximately* right is the same as being wrong.

B2B payments never map one-to-one onto orders: one transfer covers several orders, one order is paid in instalments, money arrives before the order is confirmed, and amounts over- or under-shoot. That makes reconciliation a **many-to-many allocation problem**, and the interesting part is what happens when someone gets it wrong.

**The design decisions that matter**

| Decision | Why |
| --- | --- |
| **Allocations are append-only** | A correction is not an edit — it is a new fact. `UPDATE` / `DELETE` are revoked at the database layer; a correction appends a negative reversal row (赤黒処理). Any historical balance can be reconstructed. |
| **Balances are derived, never stored** | Unallocated balance and outstanding amount are views over the ledger. A stored `paid_amount` column is a second source of truth waiting to drift. |
| **Invariants live in the database** | Over-allocation, over-payment, reversal beyond the standing amount, closed-period writes, and allocation dates preceding the receipt date are all rejected by RPCs under row locks — not by form validation. |
| **Segregation of duties is structural** | Producers create allocations; managers reverse them. Self-reversal is blocked outright, except for `admin`, where it is allowed but flagged `self_reversal: true` in the audit log. J-SOX-style internal control expressed in the schema. |
| **Monthly close is monotonic** | A close date only moves forward. Corrections to a closed period are made with a reversal dated after the close — mirroring how accounting actually handles a closed book. |
| **Money is integer minor units** | `bigint` yen. No floats, so no rounding drift. |
| **Business dates are JST** | The database and server run in UTC, so every "today" comparison goes through an explicit `Asia/Tokyo` calendar date. Between 00:00 and 09:00 JST, a naive UTC date silently books a payment into the previous month — the wrong side of a close boundary. |

**Proven, not asserted**

```bash
pnpm test:payments
```

19 checks against a live database, including the ones that only fail under load:

- Two clients firing full allocations against the same payment **concurrently** — exactly one wins, the loser is rejected by an invariant rather than by luck, and the ledger total still equals the payment amount.
- Replaying the same bank-statement line (`external_ref`) returns the existing payment instead of double-counting it — and keeps doing so after the period is closed.
- Reversal restores the balance; a second reversal is rejected; self-reversal is rejected for non-admins.
- A payment can be voided only once its net allocation is zero — and voiding releases its `external_ref` so a corrected line can be re-imported.
- Registrations, allocations, and reversals into a closed period are all rejected.

```mermaid
flowchart LR
    A[Bank transfer received] --> B[Register payment]
    B --> C{Allocation target known?}
    C -->|Yes| D[Allocate across orders]
    C -->|No| E[Hold as unallocated<br/>advance payment]
    E --> D
    D --> F{Mistake found?}
    F -->|No| G[Monthly close]
    F -->|Yes| H[Append reversal entry<br/>reason required]
    H --> D
    G --> I[Closed period is immutable<br/>corrections dated after close]
```

The full design — including the alternatives that were rejected and why — is in [`docs/basic-design_payment-management.md`](docs/basic-design_payment-management.md).

---

## Screens

| Route | Purpose |
| --- | --- |
| `/orders` | KPI cards, search, status and asset-readiness filters, sorting, pagination, saved views, CSV export. |
| `/orders/[orderNo]` | Single-order workbench: asset, review, relation, and activity snapshots in one view. |
| `/orders/[orderNo]/studio` | Asset studio — uploads, private previews, metadata editing, roles and tags, hero selection, batch actions. |
| `/orders/[orderNo]/review` | Reviewer cockpit — filters, previews, verdicts, rejection templates, draft persistence, auto-advance. |
| `/orders/[orderNo]/relations` | Pan/zoom SVG map of same-order links, references, reverse references, and unresolved candidates. |
| `/orders/[orderNo]/activity` | Audit timeline with before/after detail, comments, `@mentions`, and export. |
| `/orders/[orderNo]/payments` | Order-side accounting view: order total, paid, outstanding, and full allocation history including reversals. |
| `/payments` | Payment register — unallocated-balance KPI, filters, monthly close. |
| `/payments/[paymentNo]` | Payment detail — allocate across multiple orders, reverse with a reason, void a mis-registered payment. |
| `/auth` | Supabase login plus one-click demo entry, tenant modes, and quota guardrails. |

---

## Architecture

```mermaid
flowchart TB
  Browser["Browser / Responsive PWA"]
  AppRouter["Next.js App Router"]
  RSC["Server Components"]
  Actions["Server Actions"]
  Upload["Route Handler: asset upload"]
  SupabaseSSR["Supabase SSR / Browser Clients"]
  Auth["Supabase Auth"]
  DB["Postgres + RLS + RPC"]
  Storage["Private Storage Bucket"]
  Realtime["Realtime Channels"]

  Browser --> AppRouter
  AppRouter --> RSC
  AppRouter --> Actions
  AppRouter --> Upload
  RSC --> SupabaseSSR
  Actions --> SupabaseSSR
  Upload --> SupabaseSSR
  SupabaseSSR --> Auth
  SupabaseSSR --> DB
  SupabaseSSR --> Storage
  DB --> Realtime
  Realtime --> Browser
```

**Boundaries**

- `app/` — route-level workflow composition; pages are Server Components by default.
- `components/workspace/` — the shared shell and page-level client components.
- `components/assets/` — asset editing and upload flows.
- `lib/actions.ts`, `lib/payment-actions.ts` — the server-side application service layer.
- `supabase/migrations/` — schema, RLS policies, views, RPCs, demo guards, and seed support.

**The mutation pattern**

Client components call Server Actions. An action validates its context, checks demo quotas where relevant, calls Supabase queries or RPCs, and returns a typed `{ success, data, error }` envelope. Nothing writes to the database directly from the client.

Where a mutation spans multiple rows or needs an invariant to hold under concurrency — review submission, candidate resolution, link mutation, every payment operation — the action delegates to a `SECURITY DEFINER` RPC. Role check, row locks, invariant checks, the write, and the audit entry then happen inside one transaction, with no path around it.

---

## Data Model

**Order and asset domain**

- `orders` — lifecycle, review status, asset status, assignment, priority, brand, season, category, due date, and order total.
- `image_assets` — private storage path, role, tags, note, hero flag, review status, and file/reviewer metadata.
- `asset_reviews` — immutable review history with verdict context.
- `order_links` / `candidates` — confirmed relationships, and suggested ones with confidence and a resolution lifecycle.
- `rejection_reasons` — reusable structured rejection templates.

**Accounting domain**

- `payments` — one received payment, in integer minor units, with an idempotency key and void state.
- `payment_allocations` — the append-only ledger. Positive rows allocate, negative rows reverse and point at what they reverse.
- `v_payment_balance` / `v_order_payment_summary` / `v_payment_open_totals` — every balance in the system, derived.

**Platform**

- `audit_logs` — the structured activity timeline behind every mutation.
- `comments` / `notifications` — collaboration with mentions and unread state.
- `profiles` / `tenants` / `tenant_members` — identity, role, and tenant mode.
- `demo_quota_events` / `demo_reset_runs` — portfolio demo guardrails.
- `saved_views` / `review_drafts` — per-user workspace state.

Detailed schema notes live in [`docs/新系统架构文件/DATA_MODEL.md`](docs/新系统架构文件/DATA_MODEL.md).

---

## Security and Permissions

Five roles — `designer`, `reviewer`, `producer`, `manager`, `admin` — enforced in application code *and* in the database, on the assumption that the application layer can be bypassed.

- **Row Level Security** on every table, scoped by tenant. Core tables grant `SELECT` only; writes are revoked and routed through RPCs.
- **`SECURITY DEFINER` RPCs** carry their own role checks (`is_role_in(...)`), take row locks in a fixed order, verify invariants, write, and record the audit entry — all in one transaction.
- **No existence oracle**: tenant scoping lives inside the row lookup, so an ID from another tenant is indistinguishable from an ID that does not exist.
- **Private storage**: uploads land in a private bucket and are served through 10-minute signed URLs. No public object paths.
- **Audit-first mutations**: every write records actor, entity, before/after state, metadata, and a stable event name.
- **Demo guardrails**: tenant modes (`read_only`, `closed`), per-action daily quotas, and file-size limits — consumed *inside* the RPC transaction, so a failed write cannot burn quota and a direct RPC call cannot dodge it.

---

## Frontend Engineering

- **Server-first** — pages are React Server Components; mutations are Server Actions returning typed envelopes. Clients render optimistic state via `useTransition` and reconcile on `router.refresh()`.
- **Dense operations UI** — built to be scanned, not admired: tabular data, tabular numerals, keyboard-aware navigation, and no landing-page styling inside the workspace.
- **Mobile-first responsive** — the workspace rail collapses into a mobile navigation drawer, toolbars overflow gracefully, and tables scroll within their own containers rather than the page.
- **PWA with offline fallback** — a web app manifest, a service worker, and a dedicated offline page ([`app/manifest.ts`](app/manifest.ts), [`public/sw.js`](public/sw.js)); the upload bundle is split so the heavy uploader is not in the critical path.
- **Realtime where it earns it** — Supabase Realtime drives notification badges and live activity updates; everything else stays on request/refresh rather than paying for a socket.
- **Recoverable failure states** — panels have their own error boundaries and retry affordances, so one failing section does not take the page with it.

---

## Internationalisation

English and Japanese, through a typed TypeScript message catalog rather than an untyped runtime translation layer.

- Server rendering resolves the locale from a cookie, falling back to `Accept-Language`.
- Switching locale writes the cookie and calls `router.refresh()` — no full reload, no flash of untranslated content.
- Both catalogs share one object shape, so a missing key is a **TypeScript error**, not a `undefined` rendered in production.
- Function-valued messages handle counts and dynamic labels, keeping string formatting out of components.

Start at [`lib/i18n`](lib/i18n) and [`components/providers/locale-provider.tsx`](components/providers/locale-provider.tsx).

---

## Tech Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) |
| UI runtime | React 19, TypeScript strict mode |
| Styling | Tailwind CSS v4, Radix UI primitives, shadcn-style local components |
| Backend | Supabase — Postgres, Row Level Security, Auth, Storage, Realtime |
| Uploads | Uppy dashboard with a server-side upload route |
| Mutations | Server Actions, delegating to Postgres RPCs for transactional work |
| i18n | Custom typed EN/JP message catalog |
| Analytics | Vercel Analytics |

---

## Getting Started

**Prerequisites** — Node.js 20+, `pnpm`, and either a Supabase project or the Supabase CLI.

```bash
pnpm install
cp .env.example .env.local   # then fill in the values below
```

Then bring up the database — the 34 migrations apply either way:

```bash
# Option A — local stack (migrations run on start)
pnpm supabase:start

# Option B — hosted project
pnpm supabase:link
pnpm supabase:push --linked
```

Finally:

```bash
pnpm demo:setup   # create the demo user and tenant
pnpm dev
```

The app runs at [http://localhost:3000](http://localhost:3000) and redirects to `/orders` once you are signed in.

Environment variables, as listed in [`.env.example`](.env.example):

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_PASSWORD=

# Portfolio demo login
DEMO_USER_EMAIL=
DEMO_USER_PASSWORD=
DEMO_TENANT_ID=
```

---

## Scripts and Quality Gates

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Start the dev server. |
| `pnpm build` | Production build — the primary type-safety gate. |
| `pnpm lint` | ESLint across the repo. |
| `pnpm test:payments` | 19 payment invariant checks against a live database, including concurrent allocation, idempotent re-registration, reversal rules, void rules, and closed-period rejection. |
| `pnpm smoke:supabase` | Verify Supabase connectivity and baseline access assumptions. |
| `pnpm demo:setup` | Create and configure the demo user and tenant. |
| `pnpm demo:seed:professional` | Seed the richer portfolio demo dataset. |
| `pnpm demo:reset` | Reset demo tenant data. |

Current verification pipeline:

```bash
pnpm lint && pnpm build && pnpm smoke:supabase && pnpm test:payments
```

**Where this is honest about itself:** correctness currently rests on strict TypeScript, the production build, database-level invariants, and the payment invariant suite. There is no unit or end-to-end test suite yet — that is the next investment before calling this production software, and it is listed in the roadmap rather than papered over.

---

## Demo Walkthrough

A ten-minute path that exercises the parts worth looking at.

**Asset workflow**

1. Sign in at `/auth` — use the one-click demo entry if demo credentials are configured.
2. On `/orders`, work the KPI cards, filters, sorting, saved views, and CSV export.
3. Open an order workbench and read its asset, review, relation, and activity snapshots.
4. In Asset Studio, upload an image, edit metadata, assign tags, and set a hero image.
5. In Review Queue, submit a verdict with a reason template and watch the review history grow.
6. On Relation Map, accept or reject a suggested relationship.
7. In Activity Log, filter events and leave a comment with an `@email` mention — the notification badge updates over Realtime.

**Accounting workflow — where the invariants show up**

8. On `/payments`, note the unallocated-balance KPI and the aged advance payment sitting unallocated.
9. Open a payment and allocate part of it across several orders. The remaining balance updates as you type; over-allocation is blocked before submit, and blocked again by database invariants if you get past the form.
10. Reverse an allocation with a reason. The original row stays, a negative entry is appended, and the audit log records who did it — try it as a non-admin on your own allocation and it is refused.
11. Run the monthly close, then try registering a payment dated inside the closed period. It is rejected, with the close date in the message.
12. Toggle EN/JP from the topbar — navigation, labels, toasts, and empty states all follow.

---

## Documentation Map

The repo carries the documents the build was driven from, not just the code that came out of it.

| Document | Contents |
| --- | --- |
| [`docs/basic-design_payment-management.md`](docs/basic-design_payment-management.md) | Payment management basic design (JP) — background, design decisions with rejected alternatives, ER model, invariants, permissions, error cases, phasing. |
| [`docs/system-architecture-ja.md`](docs/system-architecture-ja.md) | System architecture notes (JP). |
| [`docs/prd-mvp-order-review-zh.md`](docs/prd-mvp-order-review-zh.md) | The original MVP product requirements. |
| [`docs/新系统架构文件/`](docs/新系统架构文件) | Architecture, data model, API spec, UI spec, and implementation notes for the staged rebuild. |
| [`docs/ERD　DB表`](docs/ERD　DB表) | Entity relationship diagrams and table definitions. |

---

## Trade-offs and Roadmap

**Deliberate choices**

- Depth over breadth: one workflow modelled properly, including its accounting consequences, instead of many shallow screens.
- Invariants in the database rather than the UI, so they survive a bug in the application layer.
- Explicit domain actions instead of generic client-side database writes.
- Demo guardrails built in, so the project can be shown publicly without being vandalised.

**Known next steps**

- Playwright coverage for the primary demo path.
- Unit tests around Server Action envelopes and permission helpers.
- Per-tenant payment numbering (currently a global sequence).
- CSV import for bank statements, reusing the existing idempotency key.
- Unallocated-balance (advance payment) ageing report.
- Asset version diffing for before/after review comparison.
- Saved-view sharing across teammates, and onboarding guidance for first-time demo users.
