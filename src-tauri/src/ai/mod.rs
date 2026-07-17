//! Native AI engine.
//!
//! AI features (summaries now; chat-over-document, table extraction and
//! semantic search later) are delivered through an OpenAI-compatible HTTP
//! backend. Like the translation engine the HTTP calls live in Rust (via
//! `reqwest`) so local servers (Ollama, LM Studio) are not blocked by browser
//! CORS and API keys never touch the frontend, and long text can be chunked
//! with real progress and cancellation.
//!
//! The orchestration in [`summarize`] is Tauri-free (it takes `on_progress` /
//! `should_cancel` closures) and unit-testable; the `#[tauri::command]` wrapper
//! in [`commands`] runs it off the UI thread.

pub mod commands;
mod backends;
mod chat;
mod summarize;
mod tables;
mod util;

use tauri::AppHandle;

pub use chat::{chat_over_document, ChatMessage, ChatOutput};
pub use summarize::{summarize_document, AiConfig, SummarizeOutput};
pub use tables::{extract_tables, TablesOutput};

// Cancellation is shared across every engine; re-export it for the command layer.
pub use crate::jobs::{clear_cancel, is_cancelled, request_cancel};

/// Event channel the frontend subscribes to for live AI progress.
const PROGRESS_EVENT: &str = "ai:progress";

/// Emits an AI progress update on the AI event channel.
pub fn emit_progress(app: &AppHandle, job_id: &str, done: u32, total: u32) {
    crate::jobs::emit_progress(app, PROGRESS_EVENT, job_id, done, total);
}
