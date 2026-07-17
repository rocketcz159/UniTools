//! Native translation engine.
//!
//! Translation happens through swappable HTTP backends — a local LLM served by
//! **Ollama** (free/offline), **DeepL** (highest quality, needs an API key) and
//! self-hosted **LibreTranslate**. The HTTP calls live in Rust (via `reqwest`)
//! rather than the webview so that: (1) requests to `127.0.0.1` local servers
//! are not blocked by browser CORS, (2) API keys never touch the frontend, and
//! (3) large text can be chunked with real progress and cancellation.
//!
//! Mirroring the other engines, the orchestration in [`translate`] is Tauri-free
//! (it takes `on_progress` / `should_cancel` closures) and unit-testable; the
//! `#[tauri::command]` wrapper in [`commands`] runs it off the UI thread.

pub mod commands;
mod backends;
mod document;
mod translate;

use tauri::AppHandle;

pub use document::{translate_file, TranslateFileResult};
pub use translate::{translate_document, TranslateConfig, TranslateOutput};

// Cancellation is shared across every engine; re-export it for the command layer.
pub use crate::jobs::{clear_cancel, is_cancelled, request_cancel};

/// Event channel the frontend subscribes to for live translation progress.
const PROGRESS_EVENT: &str = "translation:progress";

/// Emits a translation progress update on the translation event channel.
pub fn emit_progress(app: &AppHandle, job_id: &str, done: u32, total: u32) {
    crate::jobs::emit_progress(app, PROGRESS_EVENT, job_id, done, total);
}
