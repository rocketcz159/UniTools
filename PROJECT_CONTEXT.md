# UniTools — Project Context

> Living context file so any new chat / agent session can get up to speed fast.
> Keep this updated at the end of every completed task (see
> `.cursor/rules/task-summary.mdc`).

_Last updated: 2026-07-18 — **Auto-update + signed releases (Phase 6).** UniTools can now update itself. New Rust module `src-tauri/src/updater/{mod,commands}.rs` wraps the **`tauri-plugin-updater`** (v2, desktop-only via a `cfg(not(android/ios))` target dep) behind the app's own command layer — so the frontend talks to it like every other engine (invoke a command, receive progress on an event channel) instead of using the plugin's JS API. Two commands: **`update_check`** → `Option<UpdateInfo{version,currentVersion,notes}>` (checks the endpoint; `None` = up to date) and **`update_install`** (re-checks, `download_and_install` with **signature verification in Rust** against the baked-in public key, emits download percent on channel **`update:progress`** as done/100, then `app.restart()`). Both are `#[cfg(desktop)]`-guarded (return a friendly error off-desktop) so the shared `generate_handler!` still compiles everywhere; the plugin is registered only `#[cfg(desktop)]`. Config: `tauri.conf.json` gained `plugins.updater` (**endpoints** → GitHub-releases `latest.json` pattern (placeholder `UniTools/UniTools` — set the real repo before shipping), **pubkey**, Windows `installMode: "passive"`) and `bundle.createUpdaterArtifacts: true`. A **signing keypair** was generated (`cargo tauri signer generate`): public key is in the config, the private key lives in **git-ignored** `src-tauri/.tauri/unitools.key` (dev key, empty password — see §5 / release skill for the build-time env vars). Frontend: `services/update/update-service.ts` (`checkForUpdate`/`installUpdate` w/ progress bridge, `getAppVersion` via `app_info`, and `maybeAutoCheckForUpdate` = silent best-effort startup check gated by the existing `autoUpdate` setting, toasts if found & stashes it for the panel); new `components/common/UpdateCard.tsx` (version + "Check for updates" → up-to-date / available w/ release notes → "Download & install" w/ progress bar + restart note) wired into **AboutPage** (its version badge is now dynamic via `app_info`); `bootstrap.ts` fires the startup check. i18n `update.*` (EN+CS). No new Rust unit tests (the updater is a thin plugin wrapper needing network+installers); **140 Rust tests still pass**; cargo build clean, typecheck/lint/build clean (lint: only the 3 pre-existing shadcn warnings). Next: remaining Phase 6 items (external plugin discovery, list virtualization) or wiring a real release/CI pipeline._

_Earlier 2026-07-18 — **Secure API-key storage in the OS keychain.** API keys (DeepL, LibreTranslate, and the OpenAI-compatible AI backend) are no longer persisted as plain text in `localStorage`; they now live in the **OS credential store** via the Rust [`keyring`](https://crates.io/crates/keyring) crate v3 (Windows Credential Manager / macOS Keychain / Linux Secret Service — features `windows-native`+`apple-native`+`sync-secret-service`). New Rust module `src-tauri/src/secrets/{mod,commands}.rs`: an id **allowlist** (`deepl`/`libretranslate`/`ai`) guards `set_secret`/`get_secret`/`delete_secret`, exposed as commands **`secret_set` / `secret_has` / `secret_delete`** — crucially there is **no command that returns a value to the webview**. The value is read only inside Rust: the translation & AI command layers gained `resolve_api_key()` which fills the key from the keychain (by provider → id) when the frontend config omits it, so **keys never travel through the webview anymore**. Frontend: new `services/secrets/secrets-service.ts` (`setSecret`/`hasSecret`/`deleteSecret` + `syncSecretPresence()`); `settings-store` dropped `deeplApiKey`/`aiApiKey`/`libreApiKey` (+setters) in favour of non-secret **presence flags** `deeplKeySet`/`aiKeySet`/`libreKeySet` (keep `isConfigured()` synchronous); `resolveTranslateConfig` + `DeepLProvider.isConfigured` + `OpenAIProvider.{isConfigured,backendConfig}` now use the flags and no longer send `apiKey`. New reusable `components/common/SecretKeyField.tsx` (password input + Save/Remove + "Saved" badge, never reads the value back) wired into the three Settings key rows. Bootstrap runs `syncSecretPresence()` — reconciles the flags with the keychain **and one-time-migrates** any legacy plain-text keys out of `localStorage` into the keychain. i18n `settings.{keySet,save,remove,keySaved,keyRemoved,keySaveFailed,keyRemoveFailed}` + updated key descriptions (EN+CS). **140 Rust tests pass** (+3 secrets: id allowlist, unknown-id never touches the store, lookup swallows errors — all keychain-free); typecheck/lint/build clean (lint: only the 3 pre-existing shadcn warnings). Next: Phase 6 items (external plugin discovery, auto-update + signing, list virtualization)._

_Earlier 2026-07-17 — **Translate document (whole-file translation) — Phase 4 complete.** The last remaining translation tool `translate.document` is now **available**. New Rust module `src-tauri/src/translation/document.rs` translates a whole file while keeping its structure, reusing a new shared primitive `translate::translate_segments()` (extracted from `translate_document`, which now delegates to it) so the same backends (MyMemory/Ollama/DeepL/LibreTranslate), chunking, per-segment progress and cancellation all apply. Three input kinds are inferred from the extension: **text** (`txt`/`md`/`html`/`csv`/`xml`/`json`/…) → translated paragraph-by-paragraph and written back in the same format (a `format` hint lets backends preserve Markdown/HTML); **PDF** → existing text layer extracted page-by-page (never rasterised — scanned PDFs need OCR first) and written as `.txt`; **Word `.docx`** → each paragraph translated and a new `.docx` rebuilt preserving heading levels (reuses `documents::docx` helpers, now a `pub mod`). Command `translate_document_file` (channel `translation:progress`, shared `translate_cancel`); `translateFile()` in `translation-service.ts`; new `TranslateDocumentPage` (language pickers + single-file `FileStager` + provider badge; output format follows input, PDF→txt; save dialog names files `<stem>.<target>.<ext>`). DRY refactor: extracted `providers/translation/config.ts::resolveTranslateConfig(providerId)` (single source for building the native `TranslateBackendConfig` from settings with clear not-configured errors) and rewired all 4 providers + the new page through it. i18n `translate.doc.*` added (EN+CS). **137 Rust tests pass** (+4 document: classify, blank-text round-trip, cancel-before-write, docx rebuild — all network-free); typecheck/lint/build clean (lint: only the 3 pre-existing shadcn warnings). **Phase 4 is now fully COMPLETE** — both translation descriptors are `available`. Next: secure OS-keychain key storage, or Phase 6 items (external plugin discovery, auto-update, virtualization, signing)._

_Earlier 2026-07-17 — **Tool-page i18n complete (CZ/EN)**. The i18n follow-up is done: every individual tool-page body is now localized (previously only the shell/dashboard/settings/etc. were). Extended `src/i18n/{en,cs}.ts` with a new **`pages`** namespace — a shared `pages.common` (remove, save/folder/output hints, page ranges, `pageCount`, `password`, …) plus per-area sections `pages.{pdf,image,doc,compress,convert}`. Wired `useI18n()` into all **28 tool pages** + shared widgets (`ImageStager`, `FormatPicker`, `QualitySlider`, `ArchiveBuilder`): PDF (10), Images (7), Documents (7), Compression (Extract + `ArchiveBuilder` driving the 3 create pages), Conversion (PDF→Text, PDF→Word). All visible copy is translated — dropzone hints, empty states, labels, option groups, button text, toast success/error messages, and `runJob` titles (which surface in the queue/history). Module-scope option arrays (compress levels, rotate angles, OCR modes, text-format cards, archive levels) were converted from literal `label`/`hint` to `labelKey`/`hintKey` and resolved via `t()` in render. Language-neutral tokens left as-is (format names PNG/JPEG/…, DPI values, LF/CRLF/CR, "CSV → JSON" direction labels, X/Y crop axes). Czech uses simple genitive-plural forms (e.g. "{count} stránek") — no plural-rule engine, per the avoid-overengineering rule. typecheck/lint/build all clean (lint: only the 3 pre-existing benign shadcn fast-refresh warnings). Next: secure OS-keychain key storage, `translate.document`, or Phase 6 items._

_Earlier 2026-07-17 — **Extract tables + app i18n (CZ/EN)**. (1) **AI Extract tables** (`ai.extract-tables`, now `available`; `src-tauri/src/ai/tables.rs`) — one request asks the OpenAI-compatible backend to return RFC 4180 CSV; output is defensively de-fenced (strips a ```` ```csv ```` wrapper) and input truncated at 24k chars via a new shared `ai/util.rs::truncate_on_char_boundary` (chat refactored to reuse it). Command `ai_extract_tables` (+shared `ai_cancel`); `extractTables()` in `ai-service.ts`; new `AIProvider.extractTables()` interface method + `OpenAIProvider.extractTables()` (capability `extractTables: true`); `ExtractTablesPage` (text in → CSV out, copy). **132 Rust tests pass** (+7: 5 tables + 2 util, network-free). (2) **App localization** — lightweight, dependency-free i18n: `src/i18n/{en,cs,index}.ts` (en is the typed source of truth; `cs` mirrors its shape) + `useI18n()`/`useDocumentLanguage()` hooks (`src/hooks/use-i18n.ts`). Locale resolves from the existing `language` setting (`system`→navigator lang), and because it reads the Zustand settings store the whole UI re-renders live on change; `<html lang>` kept in sync. `t("dot.path", vars)` with `{name}` interpolation + EN fallback; `tool(descriptor)` localizes tool title/description centrally (keyed by tool id → covers sidebar/dashboard/category/search/command-palette without touching plugins). Localized: shell (Sidebar/Topbar incl. theme menu), Dashboard, Category, Settings (all rows), About, History, NotFound, CommandPalette, all AI pages + TranslatePage, and shared widgets (Dropzone, FileStager, QueueDock, DropOverlay, NotificationsPanel, ActionSheet). Category labels/descriptions + all 38 tool titles/descriptions translated. (Individual tool-page bodies e.g. PDF-merge still English — follow-up.) typecheck/build/lint clean._

_Earlier 2026-07-17 — **Phase 5: Chat-over-document** (`ai.chat`, now `available`; `src-tauri/src/ai/chat.rs`). Second AI tool, same OpenAI-compatible HTTP-in-Rust engine. The chat completions backend was generalised to an arbitrary message list (`backends::send_chat`, reused by summarize). `chat_over_document` builds a grounding **system prompt** that inlines the (optionally provided) document — truncated at 24k chars on a char boundary — instructing the model to answer only from it (and to say when the answer isn't there), then forwards the running conversation verbatim; reply-language clause (`auto` mirrors the question). Single request per turn, cancellable before send. Command `ai_chat` (+ shared `ai_cancel`); `chatOverDocument()` in `ai-service.ts`; `OpenAIProvider.chat()` implemented (capability `chat: true`). `ChatPage` — split view (document context pane + conversation with user/assistant bubbles, Enter-to-send, Stop, Clear). `ai.chat` is now `featured`/`available`. **125 Rust tests pass** (+6 chat: empty-conversation + cancel guards, system-prompt with/without context, char-safe truncation, language clause — network-free); typecheck/build/lint clean. Next: table extraction / AI-OCR, or secure key storage._

_Earlier 2026-07-17 — **Phase 5 kickoff: AI engine + Summarize tool** (`src-tauri/src/ai/`, new top-level **AI** category). Mirrors the Phase 4 translation engine exactly: **HTTP lives in Rust** (`reqwest` blocking on `spawn_blocking`) via an **OpenAI-compatible** `chat/completions` protocol, so one backend covers hosted **OpenAI** and any local server (**Ollama** `http://127.0.0.1:11434/v1`, LM Studio, …) — keys never touch the webview and local servers dodge CORS. First tool **Summarize** (`ai.summarize`, `available`): long text is chunked on paragraph boundaries (≤8000 chars/chunk) and summarized **map-reduce** (per-chunk summaries → a final combine pass), with per-request progress + cancellation on channel `ai:progress` (`ai_summarize`/`ai_cancel`). Length (short/medium/long) + output-language (auto/cs/en) controls. Tauri-free orchestration in `ai/summarize.rs`, backend in `ai/backends.rs`. Frontend: `services/ai/ai-service.ts` (invoke + progress bridge); AI provider pattern filled in — `OpenAIProvider` (`providers/ai/providers/`, reads live settings; `isConfigured()` = model set AND (API key OR local endpoint)) + `bootstrapAiProviders()`; new settings `aiEndpoint`/`aiModel`/`aiApiKey` (default `https://api.openai.com/v1` + `gpt-4o-mini`, `aiProviderId="openai"`) with a Settings → AI section (endpoint/model/key rows; key hidden for local endpoints). New **AI** `ToolCategory` (sidebar/nav/router/CATEGORY_META, dashboard card auto-derived); `features/ai/plugin.ts` registers Summarize (available) + Chat-over-document & Extract-tables (`planned`). **119 Rust tests pass** (+8 AI: chunk split/keep-whole, empty-input + cancel guards, length/language/prompt mapping — all network-free); typecheck/build/lint clean. Next: wire Chat-over-document (reuse `chat_completion`) then table extraction / OCR-via-AI._

_Earlier 2026-07-17 — **Distribution hardening (works for other users).** (1) **Installer verified**: `npm run tauri build` succeeds and produces `UniTools_0.1.0_x64_en-US.msi` + `UniTools_0.1.0_x64-setup.exe` (desktop icons + `pdfium.dll` bundle correctly). (2) **Zero-setup translation default**: added a free, keyless online backend **MyMemory** (`mymemory`, `translation/backends.rs`) — now the default `translationProviderId`, so a fresh user gets working CS⇄EN with no server/key (online, rate-limited; long paragraphs are auto-split under MyMemory's ~500-byte request limit). Ollama (offline) / DeepL (quality) remain the configurable upgrades. New `MyMemoryProvider` registered first; Settings shows a "no key needed" note. (3) **OCR groundwork for bundling**: `tessdata_fast` **eng + ces** downloaded into `src-tauri/resources/tessdata/` (git-ignored) and `tauri.conf.json` now bundles `resources/tessdata/*`; the runtime resolver already prefers bundled binaries. The portable `tesseract.exe` + its DLLs still must be dropped into `resources/` before a release build (no 7-Zip here to extract the UB-Mannheim installer reliably) — see §5. **111 Rust tests pass** (+3 MyMemory: source inference, byte-bounded splitting); typecheck/lint/build clean._

_Earlier 2026-07-17 — **Phase 4: real translation backends** (`src-tauri/src/translation/`, first **network engine**). The Translate tool (`translate.text`, now `available`) does real CS⇄EN (+de/fr/es) translation through swappable HTTP backends: **Ollama** (local LLM — free/offline, best Czech quality, preserves markdown/layout; the default), **DeepL** (highest quality, needs an API key — the intended document default) and self-hosted **LibreTranslate**. **HTTP lives in Rust** (`reqwest` 0.12, blocking client on `spawn_blocking`) not the webview — so local `127.0.0.1` servers aren't blocked by CORS, API keys never reach the frontend, and long text is chunked (by blank-line paragraphs) with real per-chunk progress + cancellation. Command `translate_text` / `translate_cancel` (channel `translation:progress`); Tauri-free orchestration in `translation/translate.rs` (chunk→translate→reassemble), backends in `translation/backends.rs` (language-name/DeepL-lang/host mapping). Frontend: `src/services/translation/translation-service.ts` (invoke + progress bridge); the existing provider pattern is now backed by Rust — `OllamaProvider` (new), `DeepLProvider` + `LibreTranslateProvider` rewritten to call the service, all reading **live config from the settings store** (endpoints/model/keys added to `settings-store.ts` + Settings UI, provider-specific rows). `TranslatePage` resolves the active provider reactively from settings. **108 Rust tests pass** (+10 translation: chunk round-trip, cancel, blank/unknown-provider guards, progress, language/host mappings — no network needed); typecheck/lint/build clean. Needs a running Ollama (or LibreTranslate server / DeepL key) — see §5. Next: **Phase 5 AI** (OpenAI for summaries/Q&A/extraction) reuses this HTTP-in-Rust pattern._

_Earlier 2026-07-17 — **PDF OCR** (`pdf.ocr`, `pdf/ocr.rs`) — the last remaining PDF tool is now **available**, completing the PDF engine. Scanned PDFs have no text layer, so the pipeline **rasterises every page** (reusing the existing Pdfium `pdf_to_images` at 300 DPI) then runs the **Tesseract CLI** per page. **No new Cargo dependency** — it shells out via `std::process::Command` rather than linking `libtesseract` (which would drag in bindgen/clang + prebuilt leptonica on Windows and still not expose Tesseract's PDF renderer). Two output modes (`OcrMode`): **searchable PDF** (`tesseract … pdf` per page → single-page searchable PDFs → merged via the existing lopdf `merge_documents`) or **plain text** (`tesseract … txt` per page → concatenated `.txt`). Per-page progress + cancellation (between pages; a page's Tesseract call is atomic). Language selector (eng/ces/deu/fra/spa; the matching tessdata must be present). The Tesseract binary + a `tessdata` dir are resolved at runtime mirroring Pdfium (`resolve_tesseract`): bundled `resources/` → exe dir → **system `tesseract` on PATH** (the graceful default). `resolve_pdfium_dir` was moved to `imaging/mod.rs` and is now shared by both engines. Command `pdf_ocr` (channel `pdf:progress`, `pdf_cancel`); `ocrPdf()` → `OcrResult { output, pageCount }`; `OcrPdfPage` (mode + language button groups). **98 Rust tests pass** (+5 OCR: config/extension mapping, missing-binary unavailable + friendly error, and searchable-PDF + cancellation that self-skip when Pdfium/Tesseract are absent); typecheck/lint/build clean. **Phase 1 (PDF) is now fully COMPLETE** — every PDF descriptor is `available`. See §5 for the Tesseract runtime requirement._

_Earlier 2026-07-17 — **PDF → Image (rasterisation)** (`image.from-pdf`, `imaging/from_pdf.rs`) — the first **native (C-backed) dependency**: `pdfium-render` 0.9 binds to **Pdfium** (Chromium's renderer) at run-time. Renders every page to a bitmap at a chosen DPI (96/150/300, clamped 36–600 → scale = dpi/72) and encodes **PNG or JPEG** (JPEG quality slider), one image per page named `<stem>-page-NN.ext`. Pdfium's bindings are a **process-wide singleton** (`pdfium-render`'s default `thread_safe` feature only lets `Pdfium::new` run once), so the instance is created once via a `OnceLock` (`get_or_bind_pdfium`) and reused for every job; `pdf_to_images(&Pdfium, …)` takes it as a param. Command `image_from_pdf` (channel `image:progress`, `image_cancel`); `pdfToImages()`; `FromPdfPage` (format + DPI button groups). The `pdfium.dll` (win-x64, ~7 MB, build 7947) lives in `src-tauri/resources/` — **git-ignored**, fetched from bblanchon/pdfium-binaries (see §5); bundled via `tauri.conf.json` `bundle.resources`. Runtime lib dir resolved by `resolve_pdfium_dir` (bundled resource → exe dir → dev `resources/`, else system lib). **93 Rust tests pass** (+2 from_pdf, which actually rasterise via the dll and self-skip if it is absent); typecheck/lint/build clean. Next: **AI OCR** (Phase 5) builds on this rasterisation._

_Earlier 2026-07-17 — **PDF Password protect / Unlock** (`pdf.protect` / `pdf.unlock`, `pdf/security.rs`) via `lopdf`'s built-in encryption — **no new dependency**. Protect encrypts every string/stream with **AES-128 (standard security handler, encryption revision V4)** using the chosen password as both the user (open) and owner (full-permissions) password; unlock authenticates the password, decrypts and drops the `/Encrypt` entry. AES-128 (V4) derives its file key from the password, so — unlike AES-256 (V5) — no random-number crate is needed; a `/ID` is synthesised (non-crypto `DefaultHasher`) when the source lacks one, since the key derivation needs it. Commands `pdf_protect` / `pdf_unlock` → output path; `protectPdf()` / `unlockPdf()`; `ProtectPdfPage` (password + confirm) / `UnlockPdfPage`. Both PDF descriptors are now `available` — only `pdf.ocr` remains `planned` (needs tesseract). **91 Rust tests pass** (+5 security: protect→unlock round-trip, wrong password, empty password, already-encrypted, not-encrypted); typecheck/lint/build clean._

_Earlier 2026-07-17 — pure-Rust tools batch (no new dependencies). Included: (1) **PDF Extract pages** (`pdf.extract`, `pdf/extract.rs`) — pull selected ranges into one PDF in document order (reuses `expand_pages` + `organize_document`); command `pdf_extract`, `extractPdf()`, `ExtractPdfPage`. (2) **Word split** (`doc.word-split`, `documents/word_split.rs`) — split a `.docx` into one document per heading (level 1–3 selectable); command `doc_word_split` → `Vec<String>` paths, `splitWord()`, `WordSplitPage`. Shared docx reader/writer extracted to `documents/docx.rs` (`DocxParagraph{ heading_level, text }`, `read_docx_paragraphs`, `paragraph_from_text`), now used by both word_merge & word_split. (3) **PDF Watermark (text)** (`pdf.watermark`, `pdf/watermark.rs`) — diagonal, semi-transparent (ExtGState `ca`/`CA`) Helvetica text stamped on every page; adds font+gstate to page resources (handles inline/referenced/inherited resources) and appends a `q…Q` content stream; opacity slider; command `pdf_watermark`, `watermarkPdf()`, `WatermarkPdfPage`. Earlier this session: Word merge, PDF→Word, Excel merge, Markdown⇄HTML, Text tools, CSV⇄XML. **86 Rust tests pass** (11 new: 3 extract + 4 docx/split-shared + 5 word_split + 3 watermark, minus refactor); typecheck/lint/build clean. Remaining deferred (need a dependency/scope decision): Word→PDF, PDF→Excel, PDF→PPT, PDF→Image (C-backed rasteriser), PDF protect/unlock (encryption) and OCR (tesseract)._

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
- **UI:** React 19 + TypeScript, Vite 5.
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
Conversion 6, AI 3.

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

- **Toolchain is now fully installed and verified** (2026-07-16):
  - **Rust** stable 1.97.1 (`x86_64-pc-windows-msvc`) via rustup at
    `%USERPROFILE%\.cargo\bin` — prepend to PATH if `cargo`/`rustc` not found.
  - **MSVC** C++ Build Tools present (Visual Studio Community 2022, MSVC 14.44).
  - **cargo-tauri** 2.11.4 installed (`cargo install tauri-cli`), so both
    `cargo build` and `cargo tauri dev` succeed. (`npm run tauri:dev` also works.)
  - **Node.js 24.18.0 LTS** (winget, user scope) at
    `C:\Users\ASUS\AppData\Local\Microsoft\WinGet\Packages\OpenJS.NodeJS.LTS_Microsoft.Winget.Source_8wekyb3d8bbwe\node-v24.18.0-win-x64`
    — prepend to PATH if `npm` isn't found; npm 11.16.0.
- Windows shell sandbox is unsupported here → shell commands need
  `required_permissions: ["all"]` (and `full_network` for network/cargo/winget).
- `cargo tauri dev` runs with `CARGO_TARGET_DIR` redirected into a sandbox cache
  dir; the plain `src-tauri/target` is used by `cargo build`/`cargo test`.
- **Pdfium runtime library (for PDF→Image).** `src-tauri/resources/pdfium.dll`
  is required by `image_from_pdf` and is **git-ignored** (a ~7 MB binary). Fetch
  it before `cargo build`/`tauri build` on a fresh checkout:
  ```powershell
  # from src-tauri/
  iwr "https://github.com/bblanchon/pdfium-binaries/releases/latest/download/pdfium-win-x64.tgz" -OutFile "$env:TEMP\pdfium.tgz"
  tar -xzf "$env:TEMP\pdfium.tgz" -C "$env:TEMP\pdfium"; copy "$env:TEMP\pdfium\bin\pdfium.dll" .\resources\
  ```
  Linux/macOS: use `pdfium-linux-x64.tgz` / `pdfium-mac-*.tgz` and place
  `libpdfium.so` / `libpdfium.dylib` in `resources/`. `tauri.conf.json` bundles
  `resources/*`; without the library, PDF→Image errors (all other tools work).
- **Tesseract OCR (for `pdf.ocr`).** The OCR tool shells out to the **Tesseract
  CLI**, resolved at runtime preferring a bundled `resources/tesseract(.exe)` +
  `resources/tessdata/` folder, then the exe dir, finally a system `tesseract` on
  PATH. **Language data is bundled**: `resources/tessdata/{eng,ces}.traineddata`
  (`tessdata_fast`, git-ignored) and `tauri.conf.json` bundles
  `resources/tessdata/*`. **The `tesseract.exe` binary is NOT yet in the repo /
  bundle** — for a release that ships OCR working out of the box, drop a portable
  Tesseract into `src-tauri/resources/` before building:
  ```powershell
  # Extract the UB-Mannheim installer with 7-Zip and copy the runtime, e.g.:
  #   7z x tesseract-ocr-w64-setup-*.exe -o tess
  #   copy tess\tesseract.exe            src-tauri\resources\
  #   copy tess\*.dll                    src-tauri\resources\   # leptonica, libpng, …
  ```
  Add more languages by dropping their `*.traineddata` into `resources/tessdata/`.
  Without a reachable Tesseract, `pdf_ocr` returns a friendly "not installed"
  error; every other tool still works. OCR unit tests self-skip when Tesseract
  (or Pdfium) is absent. Fetch language data directly if needed:
  `curl -L -o src-tauri/resources/tessdata/deu.traineddata
  https://github.com/tesseract-ocr/tessdata_fast/raw/main/deu.traineddata`.
- **Free translation default (MyMemory).** `translate.text` defaults to the
  **MyMemory** backend — free, keyless, online — so translation works for any
  user with zero setup (rate-limited; switch to Ollama/DeepL in Settings for
  offline/higher-quality use). No install required.
- **Translation backends (for `translate.text`).** The Translate tool calls one
  of three HTTP backends via Rust (`reqwest`); pick and configure it in Settings:
  - **Ollama** (default, free/offline) — install Ollama, run it (serves
    `http://127.0.0.1:11434`) and `ollama pull llama3.1` (or `qwen2.5`, etc.).
    Set the model name in Settings. Best Czech quality of the free options.
  - **DeepL** — paste an API key in Settings (Free vs Pro selectable). Highest
    quality; the intended default for documents.
  - **LibreTranslate** — run a self-hosted server (Docker/pip) and set its URL.
    Lightweight CPU-only fallback.
  Translation unit tests are network-free (they cover chunking/mapping/guards),
  so they pass without any backend running.
- **Updater signing keys (for auto-update).** A minisign keypair signs release
  artifacts; clients verify against the public key in `tauri.conf.json` →
  `plugins.updater.pubkey`. The **private** key is git-ignored at
  `src-tauri/.tauri/unitools.key` (dev key, empty password). To sign a release,
  export it before `tauri build`:
  ```powershell
  $env:TAURI_SIGNING_PRIVATE_KEY = Get-Content src-tauri\.tauri\unitools.key -Raw
  $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""
  npm run tauri build
  ```
  Regenerate with `npm run tauri -- signer generate -w src-tauri\.tauri\unitools.key -f --ci`
  (then paste the new `.pub` into `tauri.conf.json`). The updater endpoint points
  at `https://github.com/UniTools/UniTools/releases/latest/download/latest.json`
  — **replace the `UniTools/UniTools` placeholder with the real repo** and publish
  a `latest.json` manifest alongside the signed installers. Without a reachable
  endpoint the startup check silently no-ops and "Check for updates" reports an
  error; every other feature works. See the release skill for the full checklist.
- `src-tauri/tauri.conf.json` references desktop icons under `src-tauri/icons/`
  that do not exist yet (only Android XML stubs). `cargo build`/`cargo tauri dev`
  work without them; run `npm run tauri icon <logo.png>` before `tauri build`
  (bundling) to produce the ico/icns/png set.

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

- **Phase 1 — PDF engine ✅ COMPLETE**. All real (native Rust via `invoke()`),
  unit-tested and committed one-by-one. No mock Rust.
  - **Merge ✅** `pdf_merge` (lopdf) — renumber + rebuild single catalog/page
    tree, first-file metadata preserved, per-file progress, cancellable.
  - **Split ✅** `pdf_split` — one file per range (or every page); clone +
    delete-pages + prune per range. `parsePageRanges` helper.
  - **Rotate ✅** `pdf_rotate` — adjusts `/Rotate` on all/selected pages, any
    90° multiple (negatives normalised). Shared `expand_pages` helper.
  - **Organize ✅** `pdf_organize` — delete/extract/rearrange via one ordered
    keep-list; reparents + reorders under a flat page tree, prunes. Uses
    `pdf_page_count` to prefill order.
  - **Compress ✅** `pdf_compress` — lossless optimisation (stream
    (re)compression, prune, drop empty streams, id compaction) at Low/Medium/
    High; never grows the file; returns real byte savings. NOTE: image
    downsampling (lossy) is a future enhancement (needs the `image` feature).
  - **Extract pages ✅** `pdf_extract` (`pdf/extract.rs`) — pull selected page
    ranges into one new PDF, in document order. Reuses `expand_pages` +
    `organize_document` (delete-others + reparent + prune). `extractPdf()` +
    `ExtractPdfPage` (range input like Split).
  - **Watermark (text) ✅** `pdf_watermark` (`pdf/watermark.rs`) — diagonal,
    semi-transparent Helvetica text stamped on every page. Ensures a font +
    translucent `ExtGState` (`ca`/`CA`) live in each page's resources (normalises
    inline/referenced/inherited resource dicts) and appends a self-contained
    `q…Q` content stream (45° `Tm`, centred, gray). Opacity slider (5–100%).
    `watermarkPdf()` + `WatermarkPdfPage`. Image watermarks are a future add.
  - **Password protect ✅** `pdf_protect` (`pdf/security.rs`) — encrypts every
    string/stream with **AES-128** (standard security handler, revision V4) via
    `lopdf`'s built-in encryption (no new dep). The chosen password is used for
    both the user (open) and owner (full-permissions) password. Synthesises a
    trailer `/ID` (non-crypto `DefaultHasher`) when missing, as the file-key
    derivation requires it. `protectPdf()` + `ProtectPdfPage` (password +
    confirm).
  - **Unlock ✅** `pdf_unlock` (`pdf/security.rs`) — authenticates the password,
    decrypts every object and drops `/Encrypt`, saving an unencrypted copy.
    Wrong password → friendly error; non-encrypted input rejected. `unlockPdf()`
    + `UnlockPdfPage`.
  - **OCR ✅** `pdf_ocr` (`pdf/ocr.rs`) — makes scanned PDFs searchable or
    extracts their text. Rasterises each page (reusing Pdfium `pdf_to_images` at
    300 DPI) then runs the **Tesseract CLI** per page (no new Cargo dep — via
    `std::process::Command`). `OcrMode::Pdf` → per-page searchable PDFs merged
    with the existing lopdf `merge_documents`; `OcrMode::Text` → concatenated
    `.txt`. Per-page progress + cancellation; language selector (tessdata must be
    present). Tesseract + tessdata resolved at runtime (bundled → exe dir →
    system PATH; see §5). `ocrPdf()` + `OcrPdfPage`.
  - Rust: `src-tauri/src/pdf/{merge,split,rotate,organize,compress,extract,
    watermark,security,ocr,info}.rs` (pure algorithms + tests) + `commands.rs` +
    `mod.rs`. Frontend: `src/features/pdf/pages/*` +
    `src/services/pdf/pdf-service.ts`. **All PDF descriptors are now
    `available`** (merge/split/compress/rotate/organize/extract/watermark/
    protect/unlock/ocr).
- **Phase 2 — Images engine ✅ COMPLETE** (native Rust `image` 0.25 + lopdf).
  - **Convert ✅** `image_convert` — batch to PNG/JPEG/WebP(lossless)/BMP/TIFF/GIF;
    JPEG honours a quality slider.
  - **Resize ✅** `image_resize` — by width/height (optional keep-aspect) or by
    percentage; Lanczos3 filter.
  - **Rotate/Flip ✅** `image_transform` — 90° increments (negatives normalised)
    plus horizontal/vertical mirroring, batch.
  - **Crop ✅** `image_crop` — single image to a pixel rectangle; dimensions
    seeded via `image_dimensions` (no asset-protocol/webview FS).
  - **Compress ✅** `image_compress` — re-encode at a target quality, keeping the
    source format; returns per-file byte sizes / aggregate savings.
  - **Image→PDF ✅** `image_to_pdf` — one page per image (sized to the image),
    embedded as JPEG XObjects (DCTDecode) via lopdf; drag-to-order UI.
  - **PDF→Image ✅** `image_from_pdf` (`imaging/from_pdf.rs`) — rasterises each
    page to PNG/JPEG at a chosen DPI via `pdfium-render` (Pdfium). Process-wide
    Pdfium singleton (`get_or_bind_pdfium`, `OnceLock`); `pdf_to_images(&Pdfium,
    …)`. `pdfToImages()` + `FromPdfPage`. Needs the `pdfium.dll` in
    `src-tauri/resources/` (git-ignored — see §5).
  - Rust: `src-tauri/src/imaging/{transform,to_pdf,from_pdf,commands,mod}.rs`
    (7 image unit tests). Shared job-control extracted to `src-tauri/src/jobs.rs`
    (cancel registry + `emit_progress(channel,…)`); PDF + image engines both
    delegate to it. Frontend: `src/features/images/{pages,components,lib}/*` +
    `src/services/image/image-service.ts` (`image:progress` / `image_cancel`).
- **Phase 2b — Compression (archives) engine ✅ COMPLETE** (native Rust
  `zip` 8 + `tar` + `flate2` + `sevenz-rust`).
  - **Create ZIP ✅** `archive_create` (format `zip`) — deflate, level 0–9;
    recursively walks folders, deterministic (sorted) entry order.
  - **Create 7Z ✅** (format `7z`) — LZMA2 via `sevenz-rust`; per-file entries.
  - **Create TAR / TAR.GZ / GZIP ✅** (formats `tar` / `targz` / `gz`) — gzip
    level 0–9; `gz` enforces a single input file (use TAR.GZ for many).
  - **Extract ✅** `archive_extract` — detects format by extension
    (`.zip`/`.7z`/`.tar`/`.tar.gz`/`.tgz`/`.gz`); path-traversal safe
    (`enclosed_name` / `unpack_in`). RAR → clear "not supported yet" error.
  - Rust: `src-tauri/src/archive/{create,extract,commands,mod}.rs` (12 tests:
    round-trips per format + guards). Shared job-control (`archive:progress`,
    `archive_cancel`). Frontend: `src/features/compression/{pages,components,
    lib}/*` + `src/services/archive/archive-service.ts`. `ArchiveBuilder`
    (format/level pickers) + `FileStager` (generic multi/single stager).
    All 4 compression tool descriptors are now `status: "available"`.
  - NOTE: extraction supports deflate/stored ZIP (bzip2/zstd ZIP members and
    RAR are future enhancements — would add C-backed deps).
- **Phase 3 — Conversion & Documents 🚧 IN PROGRESS** (pure-Rust tools done;
  Office/rasterisation tools deferred pending a dependency decision).
  - **PDF → Word ✅** `convert.pdf-to-word` — extends the PDF engine
    (`pdf/to_word.rs`, command `pdf_to_word`, `WordResult { output, pageCount,
    charCount }`). **Text-only**: extracts the text layer page-by-page (lopdf
    `extract_text`) and writes an editable `.docx` via `docx-rs` — a bold
    "Page N" heading + one paragraph per non-empty line, pages separated by page
    breaks. No layout/images (scanned PDFs need OCR). Per-page progress + cancel
    on the shared `pdf:progress` / `pdf_cancel` channel. Frontend:
    `features/conversion/pages/PdfToWordPage.tsx` + `pdfToWord()` in
    `pdf-service.ts`. Descriptor now `available`. 3 tests (docx = ZIP, asserts
    `PK` magic bytes).
  - **PDF → Text/Markdown/HTML ✅** `pdf_to_text` — extends the PDF engine:
    pure `extract_text_document` (lopdf `extract_text` per page → TXT / Markdown
    with `## Page N` headings / standalone HTML doc with escaped per-page
    `<section>`s), per-page progress + cancel (removes nothing — writes only at
    the end). Rust: `src-tauri/src/pdf/extract_text.rs` (4 tests). Frontend:
    `src/features/conversion/pages/PdfToTextPage.tsx` (format picker) +
    `pdfToText()` in `pdf-service.ts`. Descriptor `convert.pdf-to-text` is now
    `available`. Text-only — scanned PDFs need OCR (future).
  - **CSV ⇄ JSON ✅** `doc.csv` — first tool of a new native `documents` engine
    (`src-tauri/src/documents/`): pure `csv_to_json_file` / `json_to_csv_file`
    (`csv` crate + `serde_json`, per-record progress + cancel). CSV→JSON =
    array of string-valued objects (lossless); JSON→CSV = union of keys as
    columns (first-seen order), missing cells empty, non-string values compact
    JSON. Rust: `documents/{csv_json,commands,mod}.rs` (5 tests, channel
    `documents:progress` / `doc_cancel`). Frontend:
    `src/features/documents/pages/CsvJsonPage.tsx` (direction toggle) +
    `src/services/documents/documents-service.ts`. Descriptor now `available`.
  - **Markdown ⇄ HTML ✅** `doc.markdown` — MD→HTML via `pulldown-cmark`
    (CommonMark + tables/tasklists/strikethrough/footnotes/smart-punct), wrapped
    in a minimal standalone HTML document (escaped `<title>` from the output
    stem); HTML→MD via `htmd` (Turndown-inspired). Rust:
    `documents/markdown.rs` (4 tests). Frontend:
    `features/documents/pages/MarkdownPage.tsx` (direction toggle) +
    `markdownToHtml()` / `htmlToMarkdown()`.
  - **Text tools ✅** `doc.txt` — single-pass UTF-8 cleanup: normalise line
    endings (LF/CRLF/CR), trim trailing whitespace, strip a leading BOM, expand
    tabs→spaces (configurable width) and ensure a final newline. Rust:
    `documents/text_tools.rs` (`TextTransformOptions` deserialised camelCase;
    6 tests). Frontend: `features/documents/pages/TextToolsPage.tsx`
    (line-ending picker + option switches) + `transformText()`.
  - Markdown/text return `TextResult { output, charCount }` (see
    `documents/mod.rs`) via commands `doc_markdown_to_html` /
    `doc_html_to_markdown` / `doc_text_transform`.
  - **CSV ⇄ XML ✅** `doc.xml` — `csv` crate + `quick-xml`. CSV→XML writes a
    structured, indented document `<rows><row><field name="header">value</field>
    …</row></rows>` (values auto-escaped); XML→CSV parses that same shape,
    unions `field` names as columns (first-seen order) and fills gaps with empty
    cells — lossless string round-trip. Rust: `documents/csv_xml.rs` (6 tests;
    entity unescape via `quick_xml::escape::unescape`). Frontend:
    `features/documents/pages/CsvXmlPage.tsx` (direction toggle) +
    `csvToXml()` / `xmlToCsv()`. Returns `ConvertResult` via commands
    `doc_csv_to_xml` / `doc_xml_to_csv`. Documents now expose 7 tools (5
    available: CSV⇄JSON, CSV⇄XML, Markdown⇄HTML, Text tools; Word/Excel merge &
    split still `planned`).
  - **Excel merge ✅** `doc.excel-merge` — `calamine` (read `.xlsx`/`.xls`/`.ods`)
    + `rust_xlsxwriter` (write `.xlsx`). Copies every worksheet of every input
    workbook into one output workbook, one sheet per input sheet; **value-level**
    (text/number/bool/date-serial — no styles/formulas/charts/images). Sheet
    names sanitised to Excel rules (≤31 chars, no `[]:*?/\`) and de-duped with
    `_N`. Rust: `documents/excel_merge.rs` (`MergeResult { output, sheetCount,
    rowCount }`; 5 tests, per-file progress + cancel). Frontend:
    `features/documents/pages/ExcelMergePage.tsx` (multi-file `FileStager`,
    restricts to xlsx/xls/ods) + `mergeExcel()`; command `doc_excel_merge`.
  - **Word merge ✅** `doc.word-merge` — `zip` (read `.docx` = ZIP) + `quick-xml`
    (parse `word/document.xml`) + `docx-rs` (write). Concatenates every input
    `.docx` into one output `.docx`, separated by page breaks; **text-level**
    (paragraph text only — styles/images/tables/headers/footers dropped).
    `<w:t>` runs concatenated per `<w:p>`; `<w:br/>`→line break, `<w:tab/>`→tab;
    empty paragraphs preserved. `.docx` only (legacy binary `.doc` unreadable).
    Rust: `documents/word_merge.rs` (`DocxMergeResult { output, documentCount,
    paragraphCount }`; 5 tests, per-file progress + cancel). Frontend:
    `features/documents/pages/WordMergePage.tsx` (multi-file `FileStager`,
    restricts to .docx) + `mergeWord()`; command `doc_word_merge`.
  - **Word split ✅** `doc.word-split` (`documents/word_split.rs`) — split one
    `.docx` into one document per heading (a `Heading{N}` at or above the chosen
    level 1–3 starts a new section; leading content becomes its own section).
    Text-level; outputs `<stem>-NN-<slug>.docx` into a chosen folder. Command
    `doc_word_split` → `Vec<String>`; `splitWord()` + `WordSplitPage`. Shared
    docx read/write now lives in `documents/docx.rs` (`DocxParagraph`,
    `read_docx_paragraphs` with `Heading{N}` detection, `paragraph_from_text`),
    used by both word_merge & word_split. Documents expose 7 tools, all
    available: CSV⇄JSON, CSV⇄XML, Markdown⇄HTML, Text tools, Excel merge, Word
    merge, Word split.
  - **Deferred (need a dependency/scope decision):** Word→PDF, PDF→Excel,
    PDF→PPT (full layout engine or complex Office-format manipulation, low
    fidelity); PDF→image needs a native PDF rasteriser (e.g. pdfium, C-backed).
    Not pulled in yet — flag to the user before adding.
- **Phase 4 — Real translation backends ✅ COMPLETE** (`src-tauri/src/
  translation/`). Provider-agnostic HTTP engine in Rust (`reqwest`, blocking on
  `spawn_blocking`): **Ollama** (local LLM, free/offline, default), **DeepL**
  (API key) and **LibreTranslate** (self-hosted). Chunked by paragraph with
  per-chunk progress + cancellation on the `translation:progress` channel;
  command `translate_text` / `translate_cancel`. HTTP is in Rust (not the
  webview) to dodge CORS on local servers and keep API keys off the frontend.
  Frontend: `translation-service.ts` + the existing provider pattern rewired to
  it (`Ollama`/`DeepL`/`LibreTranslate` providers reading live settings), config
  in `settings-store.ts` + Settings UI, reactive provider in `TranslatePage`.
  - **Translate document ✅** `translate.document` (`translation/document.rs`) —
    whole-file translation preserving structure via the shared
    `translate::translate_segments()` primitive. Text files (`txt`/`md`/`html`/
    `csv`/`xml`/`json`/…) translate in place with a format hint; **PDF** extracts
    its text layer page-by-page (never rasterised) → `.txt`; **`.docx`** rebuilds
    a Word doc paragraph-by-paragraph preserving heading levels (reuses
    `documents::docx`). Command `translate_document_file`; `translateFile()` +
    `TranslateDocumentPage`. Config resolution centralised in
    `providers/translation/config.ts` (`resolveTranslateConfig`), reused by all
    providers + the page.
  **Secure key storage ✅** — API keys now live in the OS keychain (Rust
  `keyring` crate) via `src-tauri/src/secrets/`; the frontend can only set/
  remove/check presence (never read a value), and the translation/AI command
  layers resolve the key from the keychain at call time. See the top entry.
- **Phase 5 — AI features 🚧 IN PROGRESS** (`src-tauri/src/ai/`, new top-level
  **AI** category). OpenAI-compatible HTTP-in-Rust backend (`reqwest`, blocking
  on `spawn_blocking`) — one `chat/completions` protocol covers hosted OpenAI
  and local servers (Ollama `…/v1`, LM Studio). Keys stay in Rust; local servers
  dodge CORS. Chunked with progress + cancellation on channel `ai:progress`.
  - **Summarize ✅** `ai.summarize` (`ai/summarize.rs`) — map-reduce over
    paragraph-bounded chunks (≤8000 chars): each chunk summarized, then a final
    combine pass on multi-chunk input. Length (short/medium/long) + output
    language (auto/cs/en). Command `ai_summarize`/`ai_cancel`; `summarizeText()`
    in `services/ai/ai-service.ts`; `OpenAIProvider` (`providers/ai/`) reads live
    settings. `SummarizePage`. 8 network-free tests.
  - **Chat over document ✅** `ai.chat` (`ai/chat.rs`) — grounds a conversation
    in an optional pasted document (inlined in a system prompt, truncated at 24k
    chars on a char boundary; model told to answer only from it). Backend
    generalised to a message list (`backends::send_chat`). Command `ai_chat`;
    `chatOverDocument()`; `OpenAIProvider.chat()`; `ChatPage` (context pane +
    conversation bubbles, Enter-to-send, Stop/Clear). 6 network-free tests.
  - **Extract tables ✅** `ai.extract-tables` (`ai/tables.rs`) — one request asks
    the model to return RFC 4180 CSV; output is defensively de-fenced (strips a
    ```` ```csv ```` wrapper) and input truncated at 24k chars (shared
    `ai/util.rs` `truncate_on_char_boundary`, also used by chat). Command
    `ai_extract_tables`; `extractTables()`; `OpenAIProvider.extractTables()` (new
    interface method, `capability extractTables: true`); `ExtractTablesPage`
    (text in → CSV out, copy). 5 tests + 2 util tests.
  - Settings: `aiProviderId` (default `openai`), `aiEndpoint`, `aiModel`,
    `aiApiKey` + a Settings → AI section (key hidden for local endpoints).
- **Phase 6 — 🚧 IN PROGRESS.**
  - **Auto-update + signing ✅** (`src-tauri/src/updater/`). `tauri-plugin-updater`
    wrapped in `update_check` / `update_install` commands (progress on
    `update:progress`, signature verified in Rust, `app.restart()` on success).
    `tauri.conf.json` → `plugins.updater` (endpoints + pubkey + Windows passive
    install) and `bundle.createUpdaterArtifacts`. Signing keypair generated
    (public key in config; private key git-ignored at `src-tauri/.tauri/`).
    Frontend `services/update/update-service.ts` + `UpdateCard` in About +
    startup auto-check gated by the `autoUpdate` setting. i18n `update.*`.
  - **i18n (CZ/EN) ✅** (done earlier — full app + tool-page localization).
  - Remaining: external plugin discovery (bootstrap already notes the registry
    supports dynamic registration), list virtualization, real release/CI
    pipeline (see release skill for the signing/publish steps).

### PDF engine conventions (Phase 1)
- Rust lives in `src-tauri/src/pdf/`: `merge.rs` etc. (pure, testable algorithms
  taking `on_progress`/`should_cancel` closures) + `commands.rs` (`#[tauri::command]`
  wrappers running work on `spawn_blocking`) + `mod.rs` (progress event
  `pdf:progress` + a `Mutex<Vec<String>>` cancellation registry).
- Frontend calls go through `src/services/pdf/pdf-service.ts`, which invokes the
  command, bridges `pdf:progress` → `onProgress`, and forwards `AbortSignal` →
  `pdf_cancel`. Screens wrap it in `runJob` for uniform queue/history/notifs.
- JS passes `jobId` (camelCase) → Rust `job_id` (Tauri arg conversion).

### Image engine conventions (Phase 2)
- Mirrors the PDF engine: pure algorithms in `imaging/transform.rs` +
  `imaging/to_pdf.rs` (Tauri-free, `on_progress`/`should_cancel` closures) with
  `#[tauri::command]` wrappers in `imaging/commands.rs` on `spawn_blocking`.
- Progress channel is `image:progress`; cancellation via `image_cancel`. Both
  the PDF and image engines share the cancel registry / progress emitter in
  `src-tauri/src/jobs.rs` (`emit_progress` takes the channel name).
- Batch ops (convert/resize/rotate/compress) take `inputs` + `output_dir`;
  output folder resolved by `features/images/lib/output.ts` (settings default
  else a directory picker). Progress is per-file (done/total = file index).
- Shared UI: `ImageStager` (dropzone + list, optional single/reorder),
  `FormatPicker`, `QualitySlider`.

### Archive engine conventions (Phase 2b)
- Mirrors the PDF/image engines: pure algorithms in `archive/create.rs` +
  `archive/extract.rs` (Tauri-free, `on_progress`/`should_cancel` closures) with
  `#[tauri::command]` wrappers in `archive/commands.rs` on `spawn_blocking`.
- Progress channel is `archive:progress`; cancellation via `archive_cancel`
  (shared registry in `jobs.rs`). Create is cancellable per entry and removes
  the partial output on failure/cancel; 7z extraction cancels only pre-start
  (the crate extracts in one call).
- `archive_create(inputs, output, format, level?)` → `ArchiveResult`
  (path + input/output bytes + entryCount). `archive_extract(input, outputDir)`
  → extracted file paths (format detected from the input extension).
- Frontend: `ArchiveBuilder` (format + level button-group pickers, save dialog)
  drives the three create pages; `ExtractArchivePage` uses a single-file
  `FileStager` (accepts `archive` kind) + `resolveOutputDir`.

### Documents engine conventions (Phase 3)
- Mirrors the other engines: pure algorithms in `documents/csv_json.rs`
  (Tauri-free, `on_progress`/`should_cancel` closures) with `#[tauri::command]`
  wrappers in `documents/commands.rs` on `spawn_blocking`. Progress channel is
  `documents:progress`; cancellation via `doc_cancel` (shared registry).
- Path-based single-file conversions. Data conversions return `ConvertResult`
  (`output` + `recordCount`); text conversions (Markdown/HTML/plain text) return
  `TextResult` (`output` + `charCount`). Frontend calls go through
  `src/services/documents/documents-service.ts`.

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

**Resolved (2026-07-16, per user decision):**

1. **React version** → migrated to **React 19** (react/react-dom 19.2.x,
   @types/react 19.x). Typecheck + build verified. `Architecture.mdc` already
   said 19, so now aligned.
2. **Feature folder granularity** → keep features per *category*
   (`features/{pdf,images,documents,translation,compression,conversion}`) with
   operations registered as `ToolDescriptor`s by each plugin. `Architecture.mdc`
   was updated to document this convention.

Note: `src-tauri/icons/` only has two Android XML stubs (no desktop PNG/ICO yet)
→ run `npm run tauri icon <logo.png>` before the first Tauri build.
