//! Native PDF engine.
//!
//! Each operation is a pure function over file paths that reports progress and
//! honours cooperative cancellation, plus a thin `#[tauri::command]` wrapper in
//! [`commands`] that bridges progress to the frontend via events and looks up
//! cancellation requests in a small shared registry. Keeping the algorithms
//! free of Tauri types makes them unit-testable without a running app.

pub mod commands;
mod compress;
mod extract;
mod extract_text;
mod info;
mod merge;
mod ocr;
mod organize;
mod rotate;
mod security;
mod split;
mod to_word;
mod watermark;

use tauri::AppHandle;

pub use compress::{compress_document, CompressLevel, CompressResult};
pub use extract::extract_pages;
pub use extract_text::{extract_text_document, ExtractTextResult, TextFormat};
pub use info::count_pages;
pub use merge::merge_documents;
pub use ocr::{ocr_pdf, OcrMode, OcrResult, Tesseract};
pub use organize::organize_document;
pub use rotate::rotate_document;
pub use security::{protect_document, unlock_document};
pub use split::{split_document, PageRange};
pub use to_word::{pdf_to_word_document, WordResult};
pub use watermark::watermark_document;

// Cancellation is shared across every engine; re-export it so this module's
// command layer keeps a stable, engine-local surface.
pub use crate::jobs::{clear_cancel, is_cancelled, request_cancel};

/// Event channel the frontend subscribes to for live PDF job progress.
const PROGRESS_EVENT: &str = "pdf:progress";

/// Emits a PDF progress update to the frontend on the PDF event channel.
pub fn emit_progress(app: &AppHandle, job_id: &str, done: u32, total: u32) {
    crate::jobs::emit_progress(app, PROGRESS_EVENT, job_id, done, total);
}
