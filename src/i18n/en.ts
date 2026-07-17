/**
 * English dictionary — the source of truth for the app's copy. Every other
 * locale mirrors this shape (see {@link Dictionary}). Placeholders use
 * `{name}` syntax and are filled by the translator's interpolation.
 */
export const en = {
  common: {
    cancel: "Cancel",
    copy: "Copy",
    copied: "Copied to clipboard",
    clearAll: "Clear all",
    viewAll: "View all",
    stop: "Stop",
    clear: "Clear",
  },
  theme: {
    light: "Light",
    dark: "Dark",
    system: "System",
    label: "Theme",
  },
  nav: {
    toolsSection: "Tools",
    dashboard: "Dashboard",
    pdf: "PDF",
    images: "Images",
    documents: "Documents",
    translation: "Translation",
    compression: "Compression",
    conversion: "Conversion",
    ai: "AI",
    settings: "Settings",
    about: "About",
    tagline: "Unified utilities",
  },
  topbar: {
    toggleSidebar: "Toggle sidebar",
    search: "Search tools and actions…",
    openFiles: "Open files",
    recentFiles: "Recent files",
    noRecentFiles: "No recent files yet.",
    viewAllHistory: "View all history",
    notifications: "Notifications",
  },
  dashboard: {
    title: "Welcome to UniTools",
    description:
      "One place for PDF, images, documents, translation, compression and conversion.",
    dropHint: "Drop files anywhere — UniTools will suggest the best tools",
    mostUsed: "Most used tools",
    recentActivity: "Recent activity",
    toolsCount: "{count} tools",
  },
  category: {
    noToolsTitle: "No tools registered",
    noToolsDesc: "This category has no tools yet.",
  },
  toolCard: {
    ready: "Ready",
    beta: "Beta",
    soon: "Soon",
  },
  comingSoon: {
    badge: "On the roadmap",
    title: "{name} is coming soon",
    body: "The interface and pipeline for “{name}” are designed and wired into the plugin system. The processing engine will be enabled in an upcoming phase — no UI changes required when it lands.",
  },
  dropzone: {
    title: "Drag & drop files here",
    hint: "or browse from your computer",
    browse: "Browse files",
  },
  toolScreen: {
    notFoundTitle: "Tool not found",
    notFoundDesc: "No tool is registered for {path}.",
  },
  palette: {
    search: "Search tools, actions and pages…",
    empty: "No results found.",
    tools: "Tools",
    goTo: "Go to",
  },
  settings: {
    title: "Settings",
    description: "Configure UniTools to your liking.",
    appearance: "Appearance",
    theme: "Theme",
    themeDesc: "Light, dark or follow the system.",
    language: "Language",
    languageDesc: "Interface language.",
    languageSystem: "System",
    filesPerf: "Files & performance",
    outputDir: "Default output folder",
    outputDirDesc: "Where produced files are saved. Empty = ask each time.",
    concurrent: "Concurrent jobs",
    concurrentDesc: "How many operations run at once.",
    hwAccel: "Hardware acceleration",
    hwAccelDesc: "Use the GPU for image and PDF rendering.",
    autoUpdate: "Automatic updates",
    autoUpdateDesc: "Keep UniTools up to date.",
    aiTranslation: "AI & translation",
    translationProvider: "Translation provider",
    translationProviderDesc: "Swap backends without changing any tool.",
    freeOnline: "Free online translation",
    freeOnlineDesc:
      "Works instantly, no setup. Online and rate-limited — switch to Ollama (offline) or DeepL (best quality) for heavy use.",
    noKeyNeeded: "No key needed",
    ollamaServer: "Ollama server",
    ollamaServerDesc: "URL of your local Ollama instance.",
    ollamaModel: "Ollama model",
    ollamaModelDesc: "A pulled model, e.g. llama3.1 or qwen2.5.",
    deeplKey: "DeepL API key",
    deeplKeyDesc: "Kept private — sent only from Rust.",
    deeplPlan: "DeepL plan",
    deeplPlanDesc: "Free or Pro API endpoint.",
    planFree: "Free",
    planPro: "Pro",
    libreServer: "LibreTranslate server",
    libreServerDesc: "URL of your self-hosted instance.",
    libreKey: "LibreTranslate API key",
    libreKeyDesc: "Optional, if your instance requires one.",
    aiProvider: "AI provider",
    aiProviderDesc: "Used for summaries and document intelligence.",
    aiEndpoint: "AI endpoint",
    aiEndpointDesc:
      "OpenAI, or a local server (e.g. http://127.0.0.1:11434/v1 for Ollama).",
    aiModel: "AI model",
    aiModelDesc: "e.g. gpt-4o-mini, or a local model name.",
    aiKey: "AI API key",
    aiKeyDescLocal: "Not needed for a local server.",
    aiKeyDescRemote: "Kept private — sent only from Rust.",
    shortcuts: "Keyboard shortcuts",
  },
  about: {
    title: "About UniTools",
    tagline: "A unified, modern desktop utility suite.",
    toolsBadge: "{count} tools",
    installedPlugins: "Installed plugins",
    builtWith: "Built with",
    openSource: "using open source",
  },
  history: {
    title: "History",
    description: "Review and re-run past operations.",
    emptyTitle: "No history yet",
    emptyDesc: "Operations you run will appear here so you can repeat them.",
    rerun: "Re-run",
    remove: "Remove",
    succeeded: "succeeded",
    failed: "failed",
    cancelled: "cancelled",
  },
  notFound: {
    title: "Page not found",
    description: "The page you are looking for doesn't exist.",
    back: "Back to dashboard",
  },
  dropOverlay: {
    title: "Drop files to get started",
    subtitle: "UniTools will suggest the best tools for your files",
  },
  queue: {
    title: "Queue",
    active: "{count} active",
    clearDone: "Clear done",
  },
  notifications: {
    title: "Notifications",
    emptyTitle: "You're all caught up",
    emptyDesc: "Notifications about your operations will show up here.",
  },
  actionSheet: {
    title: "What would you like to do?",
    ready: "{count} file(s) ready — pick an action below.",
    noMatch: "No matching tools for these files yet.",
  },
  fileStager: {
    hint: "Add files to get started",
    emptyTitle: "No files added yet",
    emptyDesc: "Drop files above or browse to choose files.",
    count: "{count} file(s)",
  },
  ai: {
    noProvider: "No provider",
    notConfigured:
      "The AI provider isn't configured yet. Add an API key (or point it at a local server such as Ollama) in Settings → AI & translation.",
    providerInSettings: "provider configurable in Settings",
    summarize: {
      length: "Length",
      short: "Short",
      medium: "Medium",
      long: "Long",
      language: "Language",
      langAuto: "Same as source",
      source: "Text",
      sourcePlaceholder:
        "Paste an article, report or any long text to summarize…",
      result: "Summary",
      resultPlaceholder: "Summary appears here…",
      run: "Summarize",
      ready: "Summary ready",
      failed: "Summarization failed",
      chunkNote: "Long text is chunked automatically",
    },
    chat: {
      context: "Document context",
      contextPlaceholder:
        "Paste a document here to ground the answers (optional)…",
      contextHint: "Answers are based on this text when provided.",
      conversation: "Conversation",
      emptyHint: "Ask a question to start the conversation.",
      thinking: "Thinking…",
      inputPlaceholder:
        "Ask about the document… (Enter to send, Shift+Enter for a new line)",
      send: "Send",
      failed: "Chat failed",
    },
    tables: {
      intro: "Paste text containing tabular data — the model returns clean CSV.",
      source: "Text",
      sourcePlaceholder: "Paste a report, invoice or any text with tables…",
      result: "CSV",
      resultPlaceholder: "Extracted CSV appears here…",
      run: "Extract tables",
      ready: "Tables extracted",
      failed: "Extraction failed",
      note: "Output is RFC 4180 CSV",
    },
  },
  translate: {
    swap: "Swap languages",
    detect: "Detect language",
    source: "Source",
    sourcePlaceholder: "Type or paste text to translate…",
    result: "Translation",
    resultPlaceholder: "Translation appears here…",
    run: "Translate",
    complete: "Translation complete",
    failed: "Translation failed",
    noProvider: "No provider",
    via: "via {provider}",
    note: "Formatting-aware translation • provider configurable in Settings",
  },
  categories: {
    pdf: {
      label: "PDF",
      description:
        "Merge, split, compress, organise and secure PDF documents.",
    },
    images: {
      label: "Images",
      description: "Compress, resize, crop, rotate and convert images.",
    },
    documents: {
      label: "Documents",
      description: "Work with Word, Excel, CSV, JSON, XML and Markdown files.",
    },
    translation: {
      label: "Translation",
      description: "Provider-agnostic translation that preserves formatting.",
    },
    compression: {
      label: "Compression",
      description: "Create and extract ZIP, RAR, 7Z, TAR and GZIP archives.",
    },
    conversion: {
      label: "Conversion",
      description: "Convert between PDF, Office formats, images and text.",
    },
    ai: {
      label: "AI",
      description:
        "Summaries, chat-over-document and more with your chosen model.",
    },
  },
  tools: {
    "pdf.merge": {
      title: "Merge PDF",
      description: "Combine multiple PDFs into a single document.",
    },
    "pdf.split": {
      title: "Split PDF",
      description: "Split by pages, ranges or bookmarks.",
    },
    "pdf.compress": {
      title: "Compress PDF",
      description: "Reduce file size with Low / Medium / High presets.",
    },
    "pdf.rotate": {
      title: "Rotate pages",
      description: "Rotate selected or all pages.",
    },
    "pdf.organize": {
      title: "Organize pages",
      description: "Delete, extract and rearrange pages.",
    },
    "pdf.extract": {
      title: "Extract pages",
      description: "Pull selected pages into a new PDF.",
    },
    "pdf.watermark": {
      title: "Watermark",
      description: "Stamp diagonal text across every page.",
    },
    "pdf.protect": {
      title: "Password protect",
      description: "Encrypt a PDF with a password.",
    },
    "pdf.unlock": {
      title: "Unlock PDF",
      description: "Remove password protection.",
    },
    "pdf.ocr": {
      title: "OCR",
      description: "Make scanned PDFs searchable or extract their text.",
    },
    "image.compress": {
      title: "Compress Image",
      description: "Reduce image size while keeping quality.",
    },
    "image.resize": {
      title: "Resize",
      description: "Change dimensions by pixels or percentage.",
    },
    "image.crop": {
      title: "Crop",
      description: "Crop to a selection or aspect ratio.",
    },
    "image.rotate": {
      title: "Rotate",
      description: "Rotate and flip images.",
    },
    "image.convert": {
      title: "Convert",
      description: "PNG, JPEG, WEBP, BMP, TIFF, GIF.",
    },
    "image.to-pdf": {
      title: "Image to PDF",
      description: "Bundle images into a single PDF.",
    },
    "image.from-pdf": {
      title: "PDF to Image",
      description: "Export PDF pages as images.",
    },
    "doc.word-merge": {
      title: "Word merge",
      description: "Combine multiple Word documents.",
    },
    "doc.word-split": {
      title: "Word split",
      description: "Split a Word document into sections.",
    },
    "doc.excel-merge": {
      title: "Excel merge",
      description: "Combine sheets from multiple workbooks.",
    },
    "doc.csv": {
      title: "CSV ⇄ JSON",
      description: "Convert CSV to JSON and back.",
    },
    "doc.xml": {
      title: "CSV ⇄ XML",
      description: "Convert CSV to structured XML and back.",
    },
    "doc.markdown": {
      title: "Markdown ⇄ HTML",
      description: "Convert Markdown to HTML and back.",
    },
    "doc.txt": {
      title: "Text tools",
      description: "Line endings, whitespace, BOM and tab cleanup.",
    },
    "convert.pdf-to-word": {
      title: "PDF to Word",
      description: "Extract text into an editable .docx.",
    },
    "convert.word-to-pdf": {
      title: "Word to PDF",
      description: "Convert .doc/.docx into PDF.",
    },
    "convert.pdf-to-excel": {
      title: "PDF to Excel",
      description: "Extract tables into .xlsx.",
    },
    "convert.pdf-to-ppt": {
      title: "PDF to PowerPoint",
      description: "Convert PDF pages into slides.",
    },
    "convert.pdf-to-image": {
      title: "PDF to Image",
      description: "Export pages as PNG or JPEG.",
    },
    "convert.pdf-to-text": {
      title: "PDF to Text / Markdown",
      description: "Extract text as TXT, Markdown or HTML.",
    },
    "compress.zip": {
      title: "Create ZIP",
      description: "Compress files and folders into a ZIP archive.",
    },
    "compress.extract": {
      title: "Extract archive",
      description: "Unpack ZIP, 7Z, TAR, TAR.GZ and GZIP.",
    },
    "compress.7z": {
      title: "Create 7Z",
      description: "High-ratio 7Z archives.",
    },
    "compress.tar": {
      title: "Create TAR / GZIP",
      description: "Create TAR, TAR.GZ and GZIP archives.",
    },
    "translate.text": {
      title: "Translate",
      description: "Smart CS ⇄ EN translation with auto-detect.",
    },
    "translate.document": {
      title: "Translate document",
      description: "Translate files while preserving formatting.",
    },
    "ai.summarize": {
      title: "Summarize",
      description: "Condense long text into a short, faithful summary.",
    },
    "ai.chat": {
      title: "Chat over document",
      description: "Ask questions about a document and get grounded answers.",
    },
    "ai.extract-tables": {
      title: "Extract tables",
      description: "Pull structured tables out of text into CSV.",
    },
  },
};

export type Dictionary = typeof en;
