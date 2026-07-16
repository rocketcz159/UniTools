# UniTools — Architecture

This document is the design reference for UniTools: the technology choices,
the folder structure, the data models, the plugin and provider systems, the
service layer, the screens & wireframes, and the phased roadmap.

The guiding principles are **Clean Architecture**, **Feature-Based
organization**, **SOLID**, **DRY** and **KISS**, with **Dependency Inversion**
applied where it buys real flexibility (platform access, translation, AI).

---

## 1. Technology choices & justification

### Shell: Tauri v2 (over Electron)

The user preference was **Tauri + React + TypeScript**, and it is the right call
for this product. Justification versus the main alternative (Electron):

| Criterion            | Tauri v2                                   | Electron                     |
| -------------------- | ------------------------------------------ | ---------------------------- |
| Binary size          | ~3–10 MB (uses OS WebView2/WebKit)         | ~120+ MB (bundles Chromium)  |
| Memory               | Low                                        | High                         |
| Native performance   | Rust backend for CPU-heavy work            | Node.js (slower for CPU work)|
| Security             | Capability-based permissions, no Node in UI| Full Node in renderer by default |
| Distribution         | Small installers, code signing, updater    | Large installers             |

For a **utility suite** the workloads (PDF manipulation, image transcoding,
archive (de)compression, OCR) are CPU/IO heavy and map perfectly onto Rust
commands, keeping the UI thread free. Rust also has best-in-class libraries for
exactly these tasks (`lopdf`/`pdfium`, `image`, `zip`/`sevenz-rust`, `zstd`).

> A pure-web PWA was rejected: no reliable local filesystem access, no native
> file associations, no shell integration (context menus), and sandboxed codec
> access. A .NET/WinUI app was rejected for cross-platform reasons and to reuse
> the rich web UI ecosystem (shadcn, Framer Motion).

### Frontend libraries

| Library            | Why                                                                 |
| ------------------ | ------------------------------------------------------------------- |
| **Vite**           | Fastest dev server/HMR; first-class Tauri integration.              |
| **React + TS**     | Huge ecosystem, type-safety, the requested stack.                   |
| **Tailwind CSS**   | Utility-first, consistent design tokens, tiny production CSS.       |
| **shadcn/ui**      | Unstyled, accessible Radix primitives we **own** (copied in), fully themeable — no black-box component library. |
| **Framer Motion**  | Declarative, high-quality animations (page transitions, lists).     |
| **React Router**   | Mature routing; nested routes model categories → tools cleanly.     |
| **Zustand**        | Minimal, fast client state; `persist` for settings/history.         |
| **TanStack Query** | Async state (mutations, caching, cancellation) for tool operations & provider calls. |
| **lucide-react**   | Consistent, modern icon set.                                        |
| **cmdk**           | Accessible command palette (PowerToys-Run style search).            |
| **sonner**         | Elegant toast notifications.                                        |

---

## 2. Layered / Clean Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  Presentation      layouts/ · pages/ · features/*/pages · ui/  │
│  (React components, animations, routing)                       │
├──────────────────────────────────────────────────────────────┤
│  Application       hooks/ · store/ · services/queue (runJob)   │
│  (use-cases, orchestration, state)                             │
├──────────────────────────────────────────────────────────────┤
│  Domain            types/ · core/ (plugin registry, DI, events)│
│  (models & contracts — no framework dependencies)              │
├──────────────────────────────────────────────────────────────┤
│  Infrastructure    services/platform · providers/* · src-tauri │
│  (Tauri, HTTP, filesystem, external APIs)                      │
└──────────────────────────────────────────────────────────────┘
```

**Dependency rule:** outer layers depend on inner ones, never the reverse.
Features depend on **interfaces** (`PlatformBridge`, `TranslationProvider`,
`AIProvider`) resolved through the DI container — so infrastructure is swappable
and testable.

---

## 3. Folder structure

```
UniTools/
├─ index.html
├─ package.json / vite.config.ts / tsconfig*.json
├─ tailwind.config.ts / postcss.config.js / components.json
├─ src/
│  ├─ main.tsx                 # React entry
│  ├─ App.tsx                  # bootstraps plugins, gates render
│  ├─ index.css                # design tokens (light/dark), base styles
│  ├─ app/
│  │  ├─ bootstrap.ts          # wires platform + loads plugins (idempotent)
│  │  ├─ providers.tsx         # QueryClient, Router, Theme, Tooltip
│  │  ├─ router.tsx            # data-driven routes
│  │  └─ navigation.ts         # sidebar sections + category metadata
│  ├─ core/
│  │  ├─ di/container.ts       # tiny service container (lazy singletons)
│  │  ├─ events/event-bus.ts   # typed pub/sub
│  │  └─ plugins/registry.ts   # plugin loader + tool aggregation
│  ├─ types/                   # ManagedFile, ToolDescriptor, Job, Plugin, ...
│  ├─ providers/
│  │  ├─ translation/          # TranslationProvider + DeepL/OpenAI/Google/Libre/Mock
│  │  └─ ai/                   # AIProvider interface (summarize/chat/ocr/...)
│  ├─ services/
│  │  ├─ platform/             # PlatformBridge (Tauri impl + web fallback)
│  │  ├─ file/file-service.ts  # path/File → ManagedFile, size formatting
│  │  ├─ queue/run-job.ts      # runs work as a tracked, cancellable job
│  │  └─ tools/suggestions.ts  # file → suggested tools
│  ├─ store/                   # settings, ui, files, queue, history, notifications
│  ├─ hooks/                   # use-theme, use-import-files, use-global-file-drop
│  ├─ layouts/                 # AppLayout, Sidebar, Topbar
│  ├─ components/
│  │  ├─ ui/                   # shadcn primitives (button, card, dialog, ...)
│  │  └─ common/               # PageHeader, ToolCard, Dropzone, EmptyState, ...
│  ├─ features/                # FEATURE-BASED modules
│  │  ├─ pdf/         (plugin.ts + pages/MergePdfPage.tsx)
│  │  ├─ images/      (plugin.ts)
│  │  ├─ documents/   (plugin.ts)
│  │  ├─ translation/ (plugin.ts + pages/TranslatePage.tsx)
│  │  ├─ compression/ (plugin.ts)
│  │  ├─ conversion/  (plugin.ts)
│  │  ├─ search/      (CommandPalette.tsx)
│  │  ├─ files/       (ActionSheet.tsx)
│  │  ├─ queue/       (QueueDock.tsx)
│  │  └─ notifications/ (NotificationsPanel.tsx)
│  └─ pages/                   # Dashboard, Category, ToolScreen, Settings, About, History, NotFound
└─ src-tauri/                  # Rust backend
   ├─ Cargo.toml / tauri.conf.json / build.rs
   ├─ capabilities/default.json
   └─ src/{main.rs, lib.rs}    # Tauri commands (app_info, future: pdf/img/zip/ocr)
```

---

## 4. Data models

Defined in `src/types` (framework-agnostic domain layer).

```ts
// The unit users manipulate
interface ManagedFile {
  id: string; name: string; path: string;
  extension: string; kind: FileKind;   // pdf | image | document | ... | unknown
  size?: number; mimeType?: string; addedAt: number;
}

// A capability contributed by a plugin — the shell renders entirely from these
interface ToolDescriptor {
  id: string;                 // "pdf.merge"
  title: string; description: string;
  category: ToolCategory;     // pdf | images | documents | translation | compression | conversion
  icon: LucideIcon; route: string;
  accepts: FileKind[];        // powers drag & drop suggestions
  keywords?: string[]; featured?: boolean;
  status: "available" | "beta" | "planned";
  component?: ComponentType;  // lazy tool screen
}

// A tracked operation in the queue
interface Job<I, O> {
  id: string; toolId: string; title: string;
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  progress: { ratio: number | null; message?: string };
  input: I; output?: O; error?: string;
  createdAt: number; startedAt?: number; finishedAt?: number;
}

interface HistoryEntry { id; toolId; title; status; inputPaths[]; outputPaths[]; finishedAt; }

// Plugin contract
interface Plugin {
  manifest: { id; name; version; description; category?; dependencies?[] };
  setup: (ctx: PluginContext) => void | Promise<void>;
}
interface Result<T,E> = { ok: true; value: T } | { ok: false; error: E };
```

---

## 5. Plugin system

Each feature area ships a `Plugin`. On startup, `bootstrapApp()` hands the list
to the `PluginRegistry`, which:

1. **Topologically sorts** by `manifest.dependencies`.
2. Runs each `setup(ctx)`, where the plugin calls `ctx.registerTool(...)` and
   optionally `ctx.registerService(token, factory)` (into the DI container).
3. Aggregates all `ToolDescriptor`s.

The shell reads only from the registry:

```
registry.getTools()            → command palette
registry.getToolsByCategory()  → sidebar counts + category pages
registry.getFeaturedTools()    → dashboard "most used"
registry.getTool(id)           → history re-run
```

```
             ┌───────────────┐
 plugins ──▶ │ PluginRegistry │ ──┬─▶ Sidebar / counts
             └───────┬────────┘   ├─▶ Dashboard cards
                     │            ├─▶ Command palette
                     ▼            ├─▶ Category pages
              DI Container        └─▶ Drop suggestions
        (PlatformBridge, providers…)
```

**Why this matters:** adding a tool or an entire feature never touches the shell.
The system is ready for **externally-discovered plugins** later — the registry
and container already accept dynamic registration; only a discovery/loader step
(reading a plugins directory, or dynamic `import()`) needs to be added.

Bundled plugins: `pdf-plugin`, `image-plugin`, `document-plugin`,
`translate-plugin`, `compress-plugin`, `converter-plugin`.

---

## 6. Provider pattern (Translation & AI)

External, swappable backends sit behind interfaces so the app is never coupled
to a vendor.

```
TranslationProvider (interface)
├─ MockTranslationProvider     (offline, dev/demo)
├─ LibreTranslateProvider      (offline / self-hosted)
├─ DeepLProvider               (API key)
├─ OpenAIProvider              (API key, LLM — preserves formatting)
└─ GoogleProvider              (API key)

AIProvider (interface)  ← future
   capabilities: { summarize, chat, ocr, extractTables, search, imageToText }
```

- `TranslationProviderRegistry` / `AIProviderRegistry` track available backends
  and the active selection (bound to Settings; changeable at runtime).
- Both are resolvable via DI tokens (`TRANSLATION_PROVIDER`, `AI_PROVIDER`).
- API keys and network calls will run in the **Rust layer** (not the webview) so
  secrets never touch the frontend — the TS providers become thin `invoke`
  wrappers.

**Future AI architecture:** every AI feature (document translation, PDF
summaries, OCR, chat-over-document, table extraction, semantic search,
image-to-text) is delivered through the single `AIProvider` seam. Features query
`provider.info.capabilities` and degrade gracefully when a capability is absent.

---

## 7. Service layer

| Service                    | Responsibility                                                    |
| -------------------------- | ----------------------------------------------------------------- |
| `PlatformBridge`           | All OS access (dialogs, fs, os info, native drop). Tauri impl + Web fallback so the UI runs in the browser during dev. |
| `fileService`              | Normalise paths / `File` objects → `ManagedFile`; format sizes.   |
| `runJob()`                 | Execute work as a tracked job: queue entry, live progress, cancel via `AbortSignal`, history entry, completion notification. **Every** tool op goes through this for a uniform UX. |
| `suggestToolsForFiles()`   | Rank tools by accepted `FileKind` for the drop → action flow.     |
| `eventBus`                 | Decoupled cross-cutting events (`files:dropped`, `job:finished`). |

State (Zustand): `settings` (persisted), `ui`, `files` (staged/drop), `queue`
(jobs), `history` (persisted), `notifications`.

---

## 8. Screens & wireframes

### 8.1 App shell

```
┌───────────────────────────────────────────────────────────────────────┐
│ ▨ UniTools     🔍 Search tools and actions…  [Ctrl K]     📂 🕘 🔔 ◑    │  ← Topbar (drag region)
├──────────────┬────────────────────────────────────────────────────────┤
│ ▸ Dashboard  │                                                          │
│  TOOLS       │                 main content (routed)                    │
│ ▸ PDF     10 │                                                          │
│ ▸ Images   7 │                                                          │
│ ▸ Documents6 │                                                          │
│ ▸ Translat.2 │                                                          │
│ ▸ Compress 4 │                                                          │
│ ▸ Conversn 6 │                                                          │
│  ─────────── │                                                          │
│ ▸ Settings   │                                          ┌─────────────┐ │
│ ▸ About      │                                          │  Queue dock │ │  ← floating
└──────────────┴──────────────────────────────────────────┴─────────────┘
```

### 8.2 Dashboard

```
Welcome to UniTools
┌───────────────────────────────────────────────┐
│  ⤒  Drag & drop files here — suggestions appear │   ← global dropzone
└───────────────────────────────────────────────┘
✦ MOST USED TOOLS
[Merge PDF][Split PDF][Compress PDF][Compress Img]
[Convert  ][Img→PDF  ][Translate   ][Create ZIP  ]
[ PDF ▸ ] [ Images ▸ ] [ Documents ▸ ] …  (category shortcuts)
🕘 Recent activity ……………………………………
```

### 8.3 Drop → action sheet (2–3 clicks total)

```
        drop file(s) anywhere
                 ▼
┌─────────────────────────────────┐
│ What would you like to do?      │
│ report.pdf · 1.2 MB             │
│ ┌────────────┐ ┌─────────────┐  │
│ │ Merge PDF  │ │ Split PDF   │  │
│ ├────────────┤ ├─────────────┤  │
│ │ Compress   │ │ PDF → Word  │  │
│ └────────────┘ └─────────────┘  │
└─────────────────────────────────┘
```

### 8.4 Tool screen (e.g. Merge PDF)

```
◧ Merge PDF   Combine multiple PDFs into a single document.
┌ drop / browse ─────────────────────────────┐
└─────────────────────────────────────────────┘
1. report.pdf     1.2 MB       ▲ ▼ 🗑
2. appendix.pdf   340 KB       ▲ ▼ 🗑
[ ▶ Merge PDFs ]     progress shown in Queue dock ↘
```

### 8.5 Translate

```
[Detect ▾]  ⇄  [Čeština ▾]                     ✦ Built-in (demo)
┌ Source ─────────────┐   ┌ Translation ───────── Copy ┐
│                     │   │                            │
└─────────────────────┘   └────────────────────────────┘
[ ⌘ Translate ]   Cancel        (progress bar while running)
```

### 8.6 Command palette · Settings · History · Notifications
- **Palette** (`Ctrl/Cmd+K`): fuzzy search across all tools + quick links.
- **Settings**: Appearance (theme/language), Files & performance (output dir,
  concurrency, HW accel, auto-update), AI & translation providers, shortcuts.
- **History**: past operations with status + re-run.
- **Notifications**: per-operation results; unread badge in the topbar.

---

## 9. Performance strategy

- **Lazy loading**: pages and tool screens are `React.lazy` code-split (verified
  in the production build — each page is its own chunk).
- **Virtualization**: long file/history lists will use a virtual list
  (`@tanstack/react-virtual`) — planned where lists can grow large.
- **Worker/background processing**: heavy work runs in **Rust commands**
  (off the UI thread); web-side CPU tasks can move to Web Workers.
- **Progress reporting & cancellation**: unified through `runJob` +
  `AbortSignal`, surfaced by the Queue dock.
- **Memory efficiency**: stream large files through Rust; avoid loading whole
  files into the webview.
- **Concurrency**: configurable `maxConcurrentJobs`.

---

## 10. Roadmap (phased implementation)

**Phase 0 — Foundation (this scaffold) ✅**
Architecture, app shell (sidebar/topbar), theming, routing, plugin registry, DI,
provider interfaces, file queue + `runJob`, global drag & drop, command palette,
notifications, settings, history. Functional demo: Translate (mock) + Merge PDF
(simulated pipeline).

**Phase 1 — PDF engine**
Rust commands via `pdfium`/`lopdf`: merge, split (pages/ranges/bookmarks),
compress (Low/Med/High + size preview), rotate, delete/extract/rearrange,
watermark. Thumbnails & page preview.

**Phase 2 — Images & Compression**
`image` crate: compress, resize, crop, rotate, convert (PNG/JPEG/WEBP/BMP/TIFF/
HEIC), Image↔PDF. Archives via `zip`/`sevenz-rust`/`tar`/`flate2`: create &
extract ZIP/7Z/TAR/GZIP (+ RAR extraction).

**Phase 3 — Conversion & Documents**
PDF ↔ Word/Excel/PowerPoint/PNG/JPEG/TXT/Markdown/HTML/RTF; Word/Excel merge &
split; CSV/JSON/XML/Markdown transforms.

**Phase 4 — Real translation backends**
DeepL/OpenAI/Google/LibreTranslate wired through Rust HTTP (secure key storage);
format-preserving document translation (paragraphs, lists, tables).

**Phase 5 — AI features**
`AIProvider` implementations: PDF summaries, OCR, chat-over-document, table
extraction, semantic search, image-to-text.

**Phase 6 — Ecosystem & polish**
External plugin discovery/loading, auto-updater, i18n (cs/en), onboarding,
keyboard-shortcut customization, virtualization, packaging & signing.
```
