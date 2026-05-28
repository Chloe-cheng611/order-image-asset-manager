# Order Asset Manager

A workspace for product-ops teams to **audit order relationships** and **prepare launch-ready imagery** — built as an end-to-end portfolio piece around a realistic e-commerce ops loop.

> *Designed for the daily reality of a merchandising team: deduplicating orders, approving candidate links, reviewing imagery, and leaving a clean audit trail — all without leaving the order context.*

---

## Highlights

- **Six tightly linked screens** — Order list, Workbench, Asset Studio, Review Queue, Relation Map, Activity Log — sharing a unified topbar, side rail, and breadcrumb model.
- **Server-rendered + realtime** — Next.js App Router with Supabase Realtime subscriptions for live audit/notification updates.
- **End-to-end review loop** — upload → metadata → hero selection → review verdict (approve / send back / reject / hold) with reason templates and saved drafts.
- **Relation graph** — pan/zoom SVG canvas mapping `same`, `relations`, `references`, `referenced-by`, and `candidates` around the focal order.
- **Comments + in-app notifications** — `@email` mentions write to a `notifications` table; a bell with realtime unread badge.
- **Bilingual** — full **EN / JP** locale switch persisted to cookie, every page and toast translated. JP is labeled as the requested **JP** chip.
- **RBAC** — `viewer / designer / reviewer / manager / admin` enforced at the action level (review verdicts, candidate resolution, link writes).
- **Demo sandbox** — one-click demo login with rate-limited writes and a periodic reset script.

---

## Tech Stack

| Layer        | Choice                                                          |
|--------------|-----------------------------------------------------------------|
| Framework    | Next.js 16 (App Router, Turbopack), React 19                    |
| Language     | TypeScript (strict)                                             |
| Styling      | Tailwind v4, custom design tokens, Radix UI primitives          |
| Backend      | Supabase — Postgres, Auth (magic link + OTP), Storage, Realtime |
| Uploads      | Uppy (drag-and-drop, restriction, queue UI)                     |
| State / Data | React Server Components + Server Actions, `useTransition` for optimistic UI |
| i18n         | Custom typed message catalog + Server-resolved locale via cookie / Accept-Language |
| Analytics    | Vercel Analytics                                                |

---

## Architecture at a Glance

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
│          │                     │                              │
│          ▼                     ▼                              │
│   ┌──────────────────────────────────────┐                   │
│   │  Supabase JS (SSR + browser clients) │                   │
│   └──────────────────────────────────────┘                   │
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

Key folders:

- [app/](app/) — routes (`/orders`, `/orders/[orderNo]/{studio,review,relations,activity}`, `/auth/*`)
- [components/workspace/](components/workspace/) — workspace shell, rail, topbar, page-level clients (asset studio, review queue, activity log, relation map)
- [components/providers/locale-provider.tsx](components/providers/locale-provider.tsx) — client-side locale + messages, writes cookie + `router.refresh()`
- [lib/i18n/](lib/i18n/) — typed `Messages`, EN/JP catalog, server resolver
- [lib/actions.ts](lib/actions.ts) — server actions (links, candidates, assets, reviews, comments, exports)
- [lib/permissions.ts](lib/permissions.ts) — role checks (`canReview`, `canResolveCandidate`, …)

---

## Feature Walkthrough

| Screen | What it does |
|--------|--------------|
| **Order list** | KPI cards, status tabs, asset-readiness filter, saved views, CSV export. |
| **Workbench** | Single-order overview: progress steps, asset/review/relation summaries, alerts, recent activity, quick actions. |
| **Asset Studio** | Grid of assets with role/review badges, multi-select batch ops (role, tag add/remove, send to review), detail panel with tags / memo / hero / metadata / history. |
| **Review Queue** | Three-column reviewer cockpit: filtered list → preview → judgment panel with reason templates, draft saving, auto-advance to next pending, per-role progress bars. |
| **Relation Map** | SVG canvas with center node + 5 groups; zoom/pan, search, add/remove links, accept/reject candidates with confidence badges. |
| **Activity Log** | Timeline grouped by day, filterable by entry type / actor / date range, before/after diff table, `@email` comment composer that produces notifications. |

---

## Local Setup

```bash
# 1. Install
pnpm install   # or npm install / yarn

# 2. Configure environment
cp .env.example .env.local   # fill in NEXT_PUBLIC_SUPABASE_URL / ANON_KEY / SERVICE_ROLE_KEY

# 3. (optional) Spin up Supabase locally
pnpm supabase:start
pnpm supabase:push          # apply migrations

# 4. (optional) Seed demo tenant
pnpm demo:setup

# 5. Run
pnpm dev                    # http://localhost:3000
```

Useful scripts:

| Script | Purpose |
|--------|---------|
| `pnpm build` | Production build (Next 16 / Turbopack) |
| `pnpm lint` | ESLint |
| `pnpm smoke:supabase` | Sanity check Supabase connectivity & RLS |
| `pnpm demo:reset` | Reset demo tenant data |

---

## Demo Walkthrough

1. Click **Try Demo** on the auth screen → seeded sandbox tenant.
2. Open any order from the list → Workbench overview.
3. Jump to **Asset Studio** → upload an image, set tags, mark hero, save metadata.
4. Open **Review Queue** → select a verdict (with a reason template if rejecting), execute. The next pending asset auto-loads.
5. Open **Relation Map** → search a candidate order, add a link, or accept a system-suggested candidate.
6. Open **Activity Log** → see every action you just took, leave a comment with `@teammate@email.com` to trigger an in-app notification.
7. Toggle **EN / JP** in the topbar — every label, toast, and breadcrumb switches.

---

## Design Decisions

- **Server-first** — Pages are RSCs; mutations are server actions returning typed `{ success, data, error }` envelopes. The client renders optimistic state via `useTransition` and reconciles after `router.refresh()`.
- **Typed message catalog** — i18n is plain TypeScript, not a runtime lib. Missing keys are compile-time errors; function-valued entries (`(count: number) => string`) keep grammar correct without a library.
- **One source of layout** — `WorkspaceShell` composes a single rail + topbar + content slot so each page only declares `active`, `title`, `description`, `currentOrderNo`.
- **Audit-first writes** — Every mutation also writes an `audit_logs` row, surfaced live in the Activity Log via Supabase Realtime.
- **Read-only mode** — `tenantMode === "read_only"` (demo) hides destructive controls and shows a banner without forking the UI.

---

## Roadmap

- [ ] Onboarding tour for first-time demo users
- [ ] Skeleton loaders + finer error boundaries per panel
- [ ] Saved-view sharing across teammates
- [ ] Asset diffing across versions
- [ ] Export to PDF (review summary)

---

## License

Built as a portfolio / showcase project. Code is provided for review; commercial use requires permission.
