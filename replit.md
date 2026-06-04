# FreightPilot.ai

A full-featured freight dispatch SaaS PWA for owner-operators and dispatch services. Manages drivers, loads, scoring, routes, reloads, compliance, broker packets, AI assistant, and revenue tracking.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000 → proxied at /api)
- `pnpm --filter @workspace/freightpilot run dev` — run the frontend (Vite, proxied at /)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Demo Credentials

- **Email:** `demo@freightpilot.ai`
- **Password:** `FreightPilot2025!`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 (port 8080, proxied at /api)
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (v4), drizzle-zod
- API codegen: Orval (from OpenAPI spec at lib/api-spec/openapi.yaml)
- Frontend: React 18 + Vite, Wouter, TanStack Query, shadcn/ui, Tailwind CSS, Recharts
- Build: esbuild (CJS bundle) for API server
- Auth: Bearer token (in-memory Map, token → userId; token stored in localStorage)
- PWA: manifest.json + service worker in artifacts/freightpilot/public/

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI spec (source of truth for API contracts)
- `lib/api-zod/src/generated/` — Generated Zod schemas from OpenAPI
- `lib/api-client-react/src/generated/` — Generated React Query hooks from OpenAPI
- `lib/db/src/schema/` — Drizzle ORM schemas (users, workspaces, drivers, loads, documents, packets, ai_messages, revenue, compliance, activity)
- `artifacts/api-server/src/routes/` — Express route handlers (auth, workspaces, drivers, loads, routes, reloads, documents, packets, ai, revenue, compliance, dashboard)
- `artifacts/freightpilot/src/pages/` — Frontend pages (dashboard, loads, drivers, scoring, routes-page, reloads, packets, compliance, ai-assistant, revenue, settings)
- `artifacts/freightpilot/src/components/` — Layout, shadcn/ui components

## Architecture decisions

- **Contract-first API**: OpenAPI spec → codegen → Zod validators on server + React Query hooks on client. Never write fetch calls by hand.
- **Auth token via `setAuthTokenGetter`**: Called in `main.tsx` to inject `localStorage.getItem("freightpilot_token")` into every API call automatically.
- **Load scoring engine**: 100-point inline scoring in `loads.ts` — RPM, deadhead ratio, equipment match, driver preference, broker reputation, reload potential.
- **AI responses are mock**: Pattern-matching in `ai.ts`, no OpenAI key required. Ready to swap in real model calls.
- **Compliance auto-seeded**: Driver creation auto-creates 7 compliance item stubs (insurance, w9, mc_authority, dot_authority, factoring_letter, registration, driver_license).
- **Revenue auto-recorded**: When a load status is updated to `delivered` or `paid`, a revenue record is created at 10% dispatch fee.

## Product

- **Dashboard**: Summary cards (drivers, loads, revenue, compliance alerts) + load pipeline status + recent activity feed
- **Loads**: Full CRUD with status workflow, load scoring, broker message drafting (5 templates)
- **Drivers**: Profile management with home base, equipment, preferred lanes, RPM preferences
- **Load Scoring**: 100-point scoring breakdown with grade (Excellent/Good/Weak/Reject) and filterable view
- **Route Planner**: Mileage calculator, drive time estimator, rate targets by RPM tier, fuel cost estimates
- **Reload Suggestions**: AI-powered next-load recommendations after delivery
- **Broker Packets**: Carrier packet management for broker onboarding
- **Compliance Tracker**: 7-document tracking per driver (insurance, CDL, W9, etc.) with expiry alerts
- **AI Assistant**: Conversational assistant for load analysis, negotiation emails, reload strategy, revenue insights
- **Revenue Dashboard**: Weekly revenue charts (Recharts), by-driver breakdown, dispatch fee tracking
- **Settings**: Profile, company info, notification toggles, PWA install instructions
- **PWA**: Installable on iOS/Android/desktop, works offline via service worker

## User preferences

_Populate as you build._

## Gotchas

- `CreateLoadBody` Zod schema does NOT include `status` field — loads are always created as "found". Use `PATCH /loads/:id/status` to set status.
- Compliance items use `itemType` field (not `documentType`) matching the DB schema.
- Auth token getter is set in `main.tsx` via `setAuthTokenGetter(() => localStorage.getItem("freightpilot_token"))` — this must run before any API calls.
- The API server must be rebuilt (`pnpm run build`) before `start` picks up changes — the dev workflow does this automatically.
- Run `pnpm run typecheck:libs` before typechecking leaf packages if DB or api-zod lib changes were made.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
