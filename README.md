<img width="1100" height="618" alt="order-demo" src="https://github.com/user-attachments/assets/636ce12c-7b08-43f7-ac46-4a4691386556" />
<div align="center">

# [📦 Order Asset Manager](https://github.com/user-attachments/assets/99b7d12d-1a9c-42bf-816a-630a13b6f895)

**A production-style image asset review workspace for e-commerce order operations.**

This project is written as a technical portfolio system. It demonstrates how I design a domain workflow, model operational data, enforce permissions, and build a responsive full-stack dashboard around a realistic business process.

The core loop is: identify orders that need image work, prepare assets, review them, resolve related orders, and leave an auditable activity trail.

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%7C%20Auth%20%7C%20Storage%20%7C%20Realtime-3fcf8e?logo=supabase)](https://supabase.com/)
[![i18n](https://img.shields.io/badge/i18n-EN%20%7C%20JP-6366f1)](#internationalisation)

</div>

---

## Contents

- [For Interviewers](#for-interviewers)
- [Product Scope](#product-scope)
- [Delivered Capabilities](#delivered-capabilities)
- [Engineering Highlights](#engineering-highlights)
- [Architecture](#architecture)
- [Data Model](#data-model)
- [Internationalisation](#internationalisation)
- [Tech Stack](#tech-stack)
- [Local Setup](#local-setup)
- [Quality Gates](#quality-gates)
- [Demo Script](#demo-script)
- [Trade-offs and Next Steps](#trade-offs-and-next-steps)
- [License](#license)

---

## For Interviewers

This README is intentionally structured for technical review. The fastest way to evaluate the project is to inspect the workflow depth, the data model, and the permission boundaries.

**What this project demonstrates**

- Full-stack product thinking: a workflow across order list, workbench, asset studio, review queue, relation map, and activity log.
- Server-first React architecture: Next.js App Router, React Server Components, Server Actions, and route handlers.
- Operational data modeling: order state, asset state, review history, relation candidates, audit logs, saved views, notifications, and demo quotas.
- Backend safety: Supabase Auth, private Storage, Postgres RLS, role-checked RPCs, signed image access, and audit-first mutations.
- UI engineering: responsive dense dashboards, keyboard-aware navigation, bilingual EN/JP copy, optimistic interactions, and recoverable loading/error states.

**Suggested code review path**

| Area | Why it matters | Start here |
| --- | --- | --- |
| Routes and page composition | Shows how the workspace is split by workflow, not by components alone. | [`app/orders`](app/orders) |
| Server Actions | Centralizes reads, mutations, validation envelopes, refresh behavior, and RPC calls. | [`lib/actions.ts`](lib/actions.ts) |
| Permissions | Keeps reviewer, producer, manager, and admin actions explicit. | [`lib/permissions.ts`](lib/permissions.ts) |
| Supabase schema | Shows the domain model, RLS, RPCs, views, and demo guard tables. | [`supabase/migrations`](supabase/migrations) |
| Shared workspace shell | Demonstrates reusable layout, mobile navigation, demo banner, and topbar composition. | [`components/workspace`](components/workspace) |
| i18n model | Uses typed TypeScript catalogs instead of untyped runtime string keys. | [`lib/i18n`](lib/i18n) |
| Architecture notes | Explains the staged evolution from a single-order tool into a workflow system. | [`docs/新系统架构文件`](docs/新系统架构文件) |
| Payment management design (JP) | Accounting-domain design doc: append-only allocations, reversal entries, monthly close, and segregation of duties. | [`docs/basic-design_payment-management.md`](docs/basic-design_payment-management.md) |

---

## Product Scope

Order Asset Manager is a workspace for teams that prepare product imagery before launch. It targets the messy middle of e-commerce operations: image readiness, order relationships, review status, and team traceability.

The system is not a generic CRUD app. It models a specific operational workflow:

1. Find orders that are missing images or blocked in review.
2. Upload and annotate image assets.
3. Select a hero image and assign asset roles.
4. Review assets with structured verdicts and reason templates.
5. Resolve suggested order relationships.
6. Preserve every meaningful action in an activity log.

---

## Delivered Capabilities

| Screen | Purpose |
| --- | --- |
| Order List | KPI cards, search, status filters, asset-readiness filters, sorting, pagination, saved views, and CSV export. |
| Workbench | Single-order summary with asset, review, relation, and activity snapshots. |
| Asset Studio | Uploads, private image previews, metadata editing, role/tag updates, hero selection, batch actions, and workflow controls. |
| Review Queue | Reviewer-focused cockpit with filters, previews, verdicts, rejection templates, draft persistence, and auto-advance. |
| Relation Map | Pan/zoom SVG map for same-order links, references, reverse references, and candidate relationships. |
| Activity Log | Filterable audit timeline with before/after details, comments, mentions, export flow, and realtime notification updates. |
| Payments | Accounting-domain module: payment registration, many-to-many allocation against orders, reversal entries with mandatory reasons, monthly close, and derived balances. |
| Auth and Demo | Supabase login, one-click demo entry, tenant modes, quota checks, and reset scripts for portfolio safety. |

---

## Engineering Highlights

| Concern | Implementation |
| --- | --- |
| Server-first data flow | Pages are mostly Server Components. Mutations live in Server Actions and return typed result envelopes. |
| Transactional domain writes | Multi-step operations such as review submission, candidate resolution, and link mutation are handled through Postgres RPCs where atomicity matters. |
| Permission model | `designer`, `reviewer`, `producer`, `manager`, and `admin` roles are checked both in application code and database policies. |
| Private asset access | Uploaded files live in a private Supabase Storage bucket. UI rendering uses signed URLs rather than public object paths. |
| Auditability | Mutations write structured audit rows with actor, entity, before/after, metadata, and event naming. |
| Append-only money ledger | Payment allocations are immutable: corrections are negative reversal entries (accounting 赤黒処理), UPDATE/DELETE is revoked at the database layer, and all balances are derived views — never stored. |
| Money invariants under concurrency | Allocation RPCs serialize on row locks; `pnpm test:payments` fires two concurrent full allocations and proves over-allocation is impossible. |
| Segregation of duties | Producers create allocations, managers reverse them, self-reversal is blocked (admin excepted but flagged in the audit log) — J-SOX-style internal control in the schema, not just the UI. |
| Realtime collaboration | Supabase Realtime drives notification badges and live activity updates where immediacy improves the workflow. |
| Demo safety | Portfolio demo usage is guarded with tenant modes, per-action quotas, file-size limits, and reset scripts. |
| Typed i18n | EN/JP messages are TypeScript objects, so missing keys fail at compile time. |
| Responsive operations UI | The interface favors dense, scannable dashboards instead of landing-page styling. |

---

## Architecture

```mermaid
flowchart TB
  Browser["Browser / Responsive Workspace"]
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

**Application boundary**

- `app/orders` contains the route-level workflow.
- `components/workspace` contains the shared shell and page-level clients.
- `components/assets` contains asset-specific editing and upload flows.
- `lib/actions.ts` is the server-side application service layer.
- `supabase/migrations` contains schema, RLS, views, RPCs, demo guard logic, and seed support.

**Mutation pattern**

Client components call Server Actions. Server Actions validate context, check demo quotas when needed, call Supabase queries or RPCs, and return `{ success, data, error }`.

For operations that must be atomic, the action delegates to Postgres RPCs. This keeps state transitions and audit writes close to the data.

---

## Data Model

Core tables:

- `orders`: lifecycle, review status, asset status, assignment, priority, brand, season, category, and due date.
- `image_assets`: private storage path, role, tags, note, hero flag, review status, file metadata, and reviewer metadata.
- `asset_reviews`: immutable review history and verdict context.
- `order_links`: manually confirmed relationships between orders.
- `candidates`: suggested relationships with confidence and resolution lifecycle.
- `audit_logs`: structured activity timeline.
- `comments` and `notifications`: collaboration layer with mentions and unread state.
- `profiles`, `tenants`, and demo quota tables: auth profile, role, tenant mode, and portfolio demo guardrails.

The schema is documented in [`docs/新系统架构文件/DATA_MODEL.md`](docs/新系统架构文件/DATA_MODEL.md).

---

## Internationalisation

The app supports English and Japanese through a typed TypeScript message catalog, not an untyped runtime translation layer.

- Server rendering resolves the locale from a cookie, then falls back to `Accept-Language`.
- Client switching writes the locale cookie and refreshes the current route.
- Missing message keys fail during TypeScript checks because the message object shape is shared.
- Function-valued messages handle dynamic labels such as counts and statuses without scattering string formatting across components.

Start in [`lib/i18n`](lib/i18n) and [`components/providers/locale-provider.tsx`](components/providers/locale-provider.tsx).

---

## Tech Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, Turbopack |
| UI runtime | React 19, TypeScript strict mode |
| Styling | Tailwind CSS v4, Radix UI primitives, shadcn-style local components |
| Backend | Supabase Auth, Postgres, Row Level Security, Storage, Realtime |
| Uploads | Uppy dashboard with server-side upload route |
| Data mutations | Server Actions plus Postgres RPCs for transactional workflows |
| i18n | Custom typed EN/JP message catalog |
| Analytics | Vercel Analytics |

---

## Local Setup

**Prerequisites**

- Node.js 20+
- `pnpm`
- Supabase project or local Supabase CLI

```bash
pnpm install
cp .env.example .env.local
pnpm supabase:start
pnpm supabase:push
pnpm demo:setup
pnpm dev
```

The app runs at [http://localhost:3000](http://localhost:3000).

Required environment variables are listed in [`.env.example`](.env.example):

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_PASSWORD=
DEMO_USER_EMAIL=
DEMO_USER_PASSWORD=
DEMO_TENANT_ID=
```

### Useful Scripts

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Start the Next.js dev server. |
| `pnpm build` | Run a production build. |
| `pnpm lint` | Run ESLint. |
| `pnpm smoke:supabase` | Check Supabase connectivity and basic access assumptions. |
| `pnpm demo:setup` | Create/configure the demo user and tenant. |
| `pnpm demo:seed:professional` | Seed a richer portfolio demo dataset. |
| `pnpm demo:reset` | Reset demo tenant data. |
| `pnpm test:payments` | Prove payment invariants: concurrent allocation cannot over-allocate (row locks), duplicate `external_ref` registration is idempotent. |

---

## Quality Gates

Current verification commands:

```bash
pnpm lint
pnpm build
pnpm smoke:supabase
pnpm test:payments
```

The project currently relies on linting, production build checks, database migrations, and Supabase smoke checks. A dedicated unit/integration test suite would be the next investment before treating this as a production service.

---

## Demo Script

Use this path for a quick technical walkthrough:

1. Open `/auth` and click the demo entry if demo credentials are configured.
2. Review `/orders` to see KPI cards, filters, sorting, pagination, and saved views.
3. Open an order workbench and inspect its asset, review, relation, and activity summaries.
4. Go to Asset Studio, upload an image, edit metadata, assign tags, and set a hero image.
5. Go to Review Queue, submit a verdict, choose a reason template, and observe review history.
6. Go to Relation Map, accept or reject a suggested relationship.
7. Go to Activity Log, filter events, add a comment with an `@email` mention, and observe the notification badge.
8. Open `/payments`: note the unallocated-balance KPI and the aged advance payment sitting unallocated. Open a payment, allocate part of it across orders, and watch the remaining balance update live — over-allocation is blocked before submit and again by database invariants.
9. In a payment's allocation history, reverse an allocation with a reason: the original row stays, a negative reversal entry is appended, and the audit log records who did it (self-reversal is blocked for non-admins).
10. Run the monthly close from the payments list, then try registering a payment dated inside the closed period — it is rejected with the close date.
11. Toggle EN/JP from the topbar to verify typed i18n coverage across navigation, labels, toasts, and empty states.

---

## Trade-offs and Next Steps

Implemented with portfolio review in mind:

- The workflow and schema are deeper than a toy CRUD app.
- Demo guardrails are included so the app can be safely shown publicly.
- The architecture favors explicit domain actions over generic client-side database writes.

Known next steps:

- Add Playwright coverage for the main demo path.
- Add unit tests around Server Action result envelopes and permission helpers.
- Add asset version diffing for before/after review comparison.
- Add PDF export for review summaries.
- Expand saved-view sharing across teammates.
- Add onboarding guidance for first-time demo users.
