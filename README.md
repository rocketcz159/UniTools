# UniTools

A unified, modern desktop utility suite — PDF, images, documents, translation,
compression and conversion in one beautiful app. Think **PowerToys + PDFgear +
WinRAR + SmallPDF**, brought together with a Fluent / Windows 11 inspired UI.

> Status: **foundation / scaffold**. The architecture, app shell, navigation,
> theming, plugin system, provider pattern, file queue, drag & drop and command
> palette are implemented. Individual processing engines (PDF, image, archive,
> real translation backends) plug into this foundation phase by phase — see
> [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the roadmap.

## Highlights

- **Tauri v2 + React + TypeScript** — tiny, fast, secure native desktop app.
- **Plugin-based** — every feature area (pdf, images, …) is an independent
  plugin that contributes tools to a registry. The shell is 100% data-driven.
- **Provider pattern** for Translation and AI — swap DeepL / OpenAI / Google /
  LibreTranslate (and future AI backends) without touching the UI.
- **Global drag & drop** — drop a file anywhere and UniTools suggests the best
  tools for it. Two-to-three clicks from file to result.
- **Command palette** (`Ctrl/Cmd+K`) — PowerToys-Run-style fuzzy search.
- **File queue** with live progress, cancellation and concurrency.
- **Dark / light / system** theme with smooth animations (Framer Motion).

## Tech stack

| Concern           | Choice                                   |
| ----------------- | ---------------------------------------- |
| Shell / runtime   | Tauri v2 (Rust)                          |
| UI                | React 18 + TypeScript                    |
| Build             | Vite 5                                    |
| Styling           | Tailwind CSS + shadcn/ui (Radix)         |
| Animation         | Framer Motion                            |
| Routing           | React Router                             |
| Client state      | Zustand (+ persist)                      |
| Server/async state| TanStack Query                           |
| Icons             | lucide-react                             |

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the rationale behind each choice.

## Prerequisites

- **Node.js ≥ 20** (ships with npm)
- **Rust toolchain** (`rustup`, stable) — only needed to run the *desktop* app
- Windows: **WebView2** (preinstalled on Win 11) and the **MSVC C++ Build Tools**

The browser preview (`npm run dev`) runs without Rust.

## Getting started

```bash
# install JS dependencies
npm install

# run the UI in the browser (fast dev loop, no native features)
npm run dev            # http://localhost:1420

# run the full desktop app (requires Rust)
npm run tauri:dev

# type-check / lint / format
npm run typecheck
npm run lint
npm run format

# production
npm run build          # builds the web assets
npm run tauri:build    # builds native installers
```

### App icons (before first `tauri:dev`/`tauri:build`)

Tauri needs icon assets referenced in `src-tauri/tauri.conf.json`. Generate them
from a single 1024×1024 PNG:

```bash
npm run tauri icon path/to/logo.png
```

## Project layout

A high-level map (full breakdown in [`ARCHITECTURE.md`](./ARCHITECTURE.md)):

```
src/
  app/         # bootstrap, providers, router, navigation config
  components/  # ui/ (shadcn primitives) + common/ (shared widgets)
  core/        # plugin registry, DI container, event bus
  features/    # pdf, images, documents, translation, compression, conversion
  hooks/       # theme, file import, global drag & drop
  layouts/     # AppLayout, Sidebar, Topbar
  pages/       # Dashboard, Category, ToolScreen, Settings, About, History
  providers/   # translation/ + ai/ provider interfaces & implementations
  services/    # platform bridge, file service, job/queue runner, suggestions
  store/       # zustand stores (settings, ui, files, queue, history, ...)
  types/       # shared domain models
src-tauri/     # Rust backend (Tauri commands, plugins, config)
```

## Adding a new tool (the whole point of the architecture)

1. Add a `ToolDescriptor` to the relevant plugin in `src/features/<area>/plugin.ts`.
2. (Optional) point it at a lazy-loaded screen component.

That's it — the sidebar count, dashboard cards, search palette, category page
and drop-suggestions update automatically. No shell code changes.

## License

MIT
