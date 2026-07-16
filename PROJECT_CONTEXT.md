# UniTools — Project Context

> Living context file so any new chat / agent session can get up to speed fast.
> Keep this updated at the end of every completed task (see
> `.cursor/rules/task-summary.mdc`).

_Last updated: 2026-07-16 — Phase 0 (Foundation) complete._

---

## 1. What UniTools is

A unified, modern **desktop utility suite** (Windows-first, cross-platform
capable) combining PDF, image, document, translation, compression and conversion
tools into one app. Inspiration: PowerToys + PDFgear + WinRAR + SmallPDF.
Design language: Fluent / Windows 11 — clean, minimal, rounded, dark/light,
smooth animations. Goal: any task in **2–3 clicks** (drop → pick action → done).

Not an MVP — the emphasis is a **well-architected, long-term extensible**
codebase. Individual processing engines are added phase by phase into a stable
foundation.

## 2. Tech stack

- **Shell:** Tauri v2 (Rust backend) — small/fast/secure; Rust for CPU-heavy work.
- **UI:** React 18 + TypeScript, Vite 5.
- **Styling:** Tailwind CSS 3.4 + shadcn/ui (Radix primitives, hand-owned).
- **Animation:** Framer Motion. **Routing:** React Router 6.
- **State:** Zustand (+persist). **Async:** TanStack Query.
- **Icons:** lucide-react. **Palette:** cmdk. **Toasts:** sonner.

## 3. Current status — Phase 0 COMPLETE ✅

Implemented, and **verified** (typecheck 0 errors, production build OK with code
splitting, eslint 0 errors, ran dev server + visually checked light & dark):

- App shell: `Sidebar` (live tool counts) + `Topbar` (search, open files,
  history/recent, notifications, theme toggle) + animated routed content.
- Theme: light/dark/system with live OS sync.
- **Plugin system**: `PluginRegistry` (topo-sorted) — 6 plugins register
  `ToolDescriptor`s; shell is 100% data-driven from the registry.
- **DI container** + **event bus** in `core/`.
- **Provider pattern**: Translation (Mock/LibreTranslate/DeepL/OpenAI/Google) +
  AI interface (summarize/chat/ocr/... — future). Registries + DI tokens.
- **Platform bridge**: Tauri impl + Web fallback (so UI runs in browser dev).
- **File queue** via `runJob()` (progress + cancel via AbortSignal + history +
  notifications) shown in floating `QueueDock`.
- **Global drag & drop** (Tauri native paths + browser) → `DropOverlay` +
  `ActionSheet` suggesting best tools.
- **Command palette** (Ctrl/Cmd+K) fuzzy search over tools + quick links.
- **Notifications panel**, **Settings** (theme/lang/output dir/concurrency/HW
  accel/auto-update/providers/shortcuts), **History** (re-run), **About**.
- Functional demos: **Translate** (mock provider, progress/cancel) and
  **Merge PDF** (staging/reorder/remove + simulated tracked job).
- All 6 categories have full tool descriptors; non-implemented tools render a
  consistent `ComingSoon` scaffold. Deep-link routing works.

Tools registered: PDF 10, Images 7, Documents 6, Translation 2, Compression 4,
Conversion 6.

## 4. Key files & where things live

- Entry: `src/main.tsx` → `src/App.tsx` (awaits `app/bootstrap.ts` to load plugins).
- Shell: `src/layouts/{AppLayout,Sidebar,Topbar}.tsx`.
- Routing: `src/app/router.tsx`; nav config: `src/app/navigation.ts`.
- Core: `src/core/{plugins/registry.ts, di/container.ts, events/event-bus.ts}`.
- Types (domain models): `src/types/*`.
- Providers: `src/providers/{translation,ai}/*`.
- Services: `src/services/{platform, file, queue/run-job.ts, tools/suggestions.ts}`.
- State: `src/store/*`.
- Features (feature-based): `src/features/<area>/plugin.ts` (+ `pages/`).
- shadcn primitives: `src/components/ui/*`; shared widgets: `src/components/common/*`.
- Rust backend: `src-tauri/{Cargo.toml, tauri.conf.json, src/lib.rs, capabilities/}`.
- Docs: `README.md`, `ARCHITECTURE.md` (full design: wireframes, models, roadmap).

## 5. Environment notes (important)

- Machine had **no working system Node/npm** and **no Rust**. I installed
  **Node.js 24.18.0 LTS via winget** (user scope) at:
  `C:\Users\ASUS\AppData\Local\Microsoft\WinGet\Packages\OpenJS.NodeJS.LTS_Microsoft.Winget.Source_8wekyb3d8bbwe\node-v24.18.0-win-x64`
  — prepend this to PATH in a shell if `npm` isn't found.
- **Rust toolchain + MSVC Build Tools are NOT installed** → `tauri:dev` /
  `tauri:build` won't run yet. `npm run dev` (web preview) works without Rust.
- Windows shell sandbox is unsupported here → shell commands need
  `required_permissions: ["all"]` (and `full_network` for winget/network).
- `src-tauri/tauri.conf.json` references icons under `src-tauri/icons/` that do
  not exist yet → run `npm run tauri icon <logo.png>` before first Tauri build.

## 6. Commands

```bash
npm install          # deps installed already
npm run dev          # web preview http://localhost:1420
npm run typecheck    # tsc -b (passes)
npm run build        # tsc + vite build (passes)
npm run lint         # eslint (0 errors, 3 benign shadcn fast-refresh warnings)
npm run tauri:dev    # desktop app — needs Rust
```

## 7. How to extend (the whole point)

Add a `ToolDescriptor` to `src/features/<area>/plugin.ts` (optionally a lazy
screen component). Sidebar counts, dashboard cards, search, category pages and
drop-suggestions update automatically — no shell changes.

## 8. Roadmap (next up)

- **Phase 1 — PDF engine** (Rust: merge/split/compress/rotate/organize/watermark).
- Phase 2 — Images & Compression engines.
- Phase 3 — Conversion & Documents.
- Phase 4 — Real translation backends (secure keys in Rust).
- Phase 5 — AI features (summaries/OCR/chat-over-doc/tables/search).
- Phase 6 — External plugin discovery, auto-update, i18n, virtualization, signing.

_Phase 1 has NOT been started (per user instruction)._

## 9. Decisions / conventions

- Clean Architecture + Feature-Based + SOLID/DRY/KISS; DI only where it adds
  real value (platform, providers).
- Every tool operation goes through `runJob()` for uniform progress/cancel/
  history/notifications.
- Type-only imports use `import type` (`verbatimModuleSyntax` is on).
- Git repo initialized at end of Phase 0 (branch `master`, first commit
  `chore: Phase 0 foundation`).

## 10. Pre-existing project rules (READ THESE) + open discrepancies

The workspace already contained `.cursor/rules/*.mdc` (Master-Rule, Workflow,
Architecture, Coding-Style, Git, React, UI, Tauri) authored by the user. They
are `alwaysApply: true`. Key mandates: explain architecture before major
changes; ask when uncertain; no business logic in UI; filesystem/PDF work only
in Rust via `#[tauri::command]` returning `Result<T,String>`, frontend uses
`invoke()`; functional components <250 lines; functions <50 lines; strict TS,
avoid `any`; commit after each feature (feat/fix/refactor/style/docs), never
commit broken code.

**Two divergences to resolve with the user (do NOT silently change):**

1. **React version** — `Architecture.mdc` specifies **React 19**; the scaffold
   currently uses **React 18.3.1** (chosen for ecosystem safety while building
   blind). Migration to 19 is straightforward if desired.
2. **Feature folder granularity** — `Architecture.mdc` lists features per
   *operation* (`features/{merge,split,compress,convert,translate,organize,
   watermark,protect}`); the scaffold uses features per *category*
   (`features/{pdf,images,documents,translation,compression,conversion}`) which
   scales better across ~35 tools. Both are feature-based; confirm preference.

Also: `src-tauri/icons/` only has two Android XML stubs (no desktop PNG/ICO yet).
