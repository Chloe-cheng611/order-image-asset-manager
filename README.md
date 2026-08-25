<img width="1100" height="618" alt="order-demo" src="https://github.com/user-attachments/assets/636ce12c-7b08-43f7-ac46-4a4691386556" />
<div align="center">

# [📦 Order Asset Manager](https://github.com/user-attachments/assets/99b7d12d-1a9c-42bf-816a-630a13b6f895)

**A workspace for product-ops teams to audit order relationships and prepare launch-ready imagery.**

Built as an end-to-end portfolio piece around a realistic e-commerce operations loop — deduplicating orders, approving candidate links, reviewing imagery, and leaving a clean audit trail, all without leaving the order context.

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%7C%20Auth%20%7C%20Realtime-3fcf8e?logo=supabase)](https://supabase.com/)
[![i18n](https://img.shields.io/badge/i18n-EN%20%7C%20JP-6366f1)](#-internationalisation)

</div>

---

## Table of Contents

- [Highlights](#-highlights)
- [Tech Stack](#-tech-stack)
- [Architecture at a Glance](#-architecture-at-a-glance)
- [Feature Walkthrough](#-feature-walkthrough)
- [Local Setup](#️-local-setup)
- [Demo Walkthrough](#-demo-walkthrough)
- [Internationalisation](#-internationalisation)
- [Design Decisions](#-design-decisions)
- [Roadmap](#-roadmap)
- [License](#-license)

---

## ✨ Highlights

- **Six tightly linked screens** — Order list, Workbench, Asset Studio, Review Queue, Relation Map, and Activity Log, all sharing a unified topbar, side rail, and breadcrumb model.
- **Server-rendered + realtime** — Next.js App Router (RSC + Server Actions) with Supabase Realtime subscriptions for live audit and notification updates.
- **End-to-end review loop** — upload → metadata → hero selection → review verdict (approve / send back / reject / hold) with reason templates and saved drafts.
- **Relation graph** — pan/zoom SVG canvas mapping `same`, `relations`, `references`, `referenced-by`, and `candidates` around the focal order.
- **Comments + in-app notifications** — `@email` mentions write to a `notifications` table; a bell with a realtime unread badge.
- **Bilingual** — full **EN / JP** locale switch persisted to a cookie, with every page and toast translated.
- **Role-based access control** — `viewer / designer / reviewer / manager / admin` enforced at the action level (review verdicts, candidate resolution, link writes).
- **Demo sandbox** — one-click demo login with rate-limited writes and a periodic reset script.

---

## 🧱 Tech Stack

| Layer        | Choice                                                                                |
|--------------|---------------------------------------------------------------------------------------|
| Framework    | Next.js 16 (App Router, Turbopack), React 19                                           |
| Language     | TypeScript (strict)                                                                    |
| Styling      | Tailwind v4, custom design tokens, Radix UI primitives                                 |
| Backend      | Supabase — Postgres (RLS), Auth (magic link + OTP), Storage, Realtime                  |
| Uploads      | Uppy (drag-and-drop, restrictions, queue UI)                                           |
| State / Data | React Server Components + Server Actions, `useTransition` for optimistic UI            |
| i18n         | Custom typed message catalog + server-resolved locale via cookie / `Accept-Language`  |
| Analytics    | Vercel Analytics                                                                       |

---

## 🏗 Architecture at a Glance

```
┌─────────────────────────────────────────────────────────────┐
│                       Next.js App Router                     │
│                                                              │
│   /orders          /orders/[no]      /orders/[no]/studio     │
│   /orders/[no]/review   /relations   /activity   /auth       │
│                                                              │
│   ┌──────────────┐    ┌──────────────────┐                   │
│   │ Server Pages │    │  Server Actions  │ ← /lib/actions.ts │
│   │ (RSC)        │    │  (mutations)     │                   │
│   └──────┬───────┘    └────────┬─────────┘                   │
│          │                     │                             │
│          ▼                     ▼                             │
│   ┌──────────────────────────────────────┐                  │
│   │  Supabase JS (SSR + browser clients) │                  │
│   └──────────────────────────────────────┘                  │
└────────────────────────┬─────────────────────────────────────┘
                         │
       ┌─────────────────┼──────────────────┐
       ▼                 ▼                  ▼
   ┌────────┐       ┌─────────┐        ┌─────────┐
   │Postgres│       │ Storage │        │Realtime │ ← notifications,
   │ (RLS)  │       │ private │        │ channels│   audit_logs,
   └────────┘       │ bucket  │        └─────────┘   image_assets
                    └─────────┘
```

**Data model** (`scripts/001_create_tables.sql`): `orders`, `order_links`, `image_assets`, `candidates`, and `audit_logs` — all protected by row-level security.

**Key folders:**

- [app/](app/) — routes (`/orders`, `/orders/[orderNo]/{studio,review,relations,activity}`, `/auth/*`)
- [components/workspace/](components/workspace/) — workspace shell, rail, topbar, and page-level clients (asset studio, review queue, activity log, relation map)
- [components/providers/locale-provider.tsx](components/providers/locale-provider.tsx) — client-side locale + messages; writes the cookie and triggers `router.refresh()`
- [lib/i18n/](lib/i18n/) — typed `Messages`, EN/JP catalog, server resolver
- [lib/actions.ts](lib/actions.ts) — server actions (links, candidates, assets, reviews, comments, exports)
- [lib/permissions.ts](lib/permissions.ts) — role checks (`canReview`, `canResolveCandidate`, …)

---

## 🚶 Feature Walkthrough

| Screen | What it does |
|--------|--------------|
| **Order list** | KPI cards, status tabs, asset-readiness filter, saved views, CSV export. |
| **Workbench** | Single-order overview: progress steps, asset/review/relation summaries, alerts, recent activity, quick actions. |
| **Asset Studio** | Grid of assets with role/review badges, multi-select batch ops (role, tag add/remove, send to review), and a detail panel with tags / memo / hero / metadata / history. |
| **Review Queue** | Three-column reviewer cockpit: filtered list → preview → judgment panel with reason templates, draft saving, auto-advance to next pending, per-role progress bars. |
| **Relation Map** | SVG canvas with a center node + 5 groups; zoom/pan, search, add/remove links, accept/reject candidates with confidence badges. |
| **Activity Log** | Timeline grouped by day, filterable by entry type / actor / date range, before/after diff table, and an `@email` comment composer that produces notifications. |

---

## ⚙️ Local Setup

> **Prerequisites:** Node.js 20+ and `pnpm` (or `npm` / `yarn`), plus a Supabase project (or the local Supabase CLI) for the backend.

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment
cp .env.example .env.local   # fill in NEXT_PUBLIC_SUPABASE_URL / ANON_KEY / SERVICE_ROLE_KEY

# 3. (optional) Spin up Supabase locally
pnpm supabase:start
pnpm supabase:push           # apply migrations

# 4. (optional) Seed the demo tenant
pnpm demo:setup

# 5. Run the dev server
pnpm dev                     # http://localhost:3000
```

### Useful scripts

| Script | Purpose |
|--------|---------|
| `pnpm dev` | Start the dev server (Turbopack) |
| `pnpm build` | Production build (Next 16) |
| `pnpm lint` | Run ESLint |
| `pnpm smoke:supabase` | Sanity-check Supabase connectivity & RLS |
| `pnpm demo:setup` | Create the demo user and tenant |
| `pnpm demo:seed:professional` | Seed a richer professional demo dataset |
| `pnpm demo:reset` | Reset demo tenant data |

---

## 🎬 Demo Walkthrough

1. Click **Try Demo** on the auth screen → enter a seeded sandbox tenant.
2. Open any order from the list → Workbench overview.
3. Jump to **Asset Studio** → upload an image, set tags, mark a hero, save metadata.
4. Open **Review Queue** → choose a verdict (with a reason template if rejecting) and execute. The next pending asset auto-loads.
5. Open **Relation Map** → search a candidate order, add a link, or accept a system-suggested candidate.
6. Open **Activity Log** → see every action you just took; leave a comment with `@teammate@email.com` to trigger an in-app notification.
7. Toggle **EN / JP** in the topbar — every label, toast, and breadcrumb switches.

---

## 🌐 Internationalisation

i18n is implemented as a **typed TypeScript message catalog**, not a runtime library:

- Missing keys are **compile-time errors**.
- Function-valued entries (e.g. `(count: number) => string`) keep grammar correct without pluralisation hacks.
- The active locale is resolved on the server from a cookie (falling back to `Accept-Language`), so the first paint is already translated.
- Switching language writes the cookie and calls `router.refresh()` — no full reload, no flash of untranslated content.

---

## 🧠 Design Decisions

- **Server-first** — Pages are RSCs; mutations are server actions returning typed `{ success, data, error }` envelopes. The client renders optimistic state via `useTransition` and reconciles after `router.refresh()`.
- **Typed message catalog** — i18n is plain TypeScript; missing keys fail the build.
- **One source of layout** — `WorkspaceShell` composes a single rail + topbar + content slot, so each page only declares `active`, `title`, `description`, and `currentOrderNo`.
- **Audit-first writes** — Every mutation also writes an `audit_logs` row, surfaced live in the Activity Log via Supabase Realtime.
- **Read-only mode** — `tenantMode === "read_only"` (demo) hides destructive controls and shows a banner without forking the UI.

---

## 🗺 Roadmap

- [ ] Onboarding tour for first-time demo users
- [ ] Skeleton loaders + finer error boundaries per panel
- [ ] Saved-view sharing across teammates
- [ ] Asset diffing across versions
- [ ] Export to PDF (review summary)

---


