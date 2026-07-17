//! Native document/data conversion engine.
//!
//! Like the PDF and image engines, each operation is a pure function over file
//! paths that reports progress and honours cooperative cancellation, plus a thin
//! `#[tauri::command]` wrapper in [`commands`]. Keeping the algorithms free of
//! Tauri types makes them unit-testable without a running app.

pub mod commands;
mod csv_json;
mod csv_xml;
pub mod docx;
mod excel_merge;
mod markdown;
mod text_tools;
mod word_merge;
mod word_split;

use tauri::AppHandle;

pub use csv_json::{csv_to_json_file, json_to_csv_file, ConvertResult};
pub use csv_xml::{csv_to_xml_file, xml_to_csv_file};
pub use excel_merge::{merge_workbooks, MergeResult};
pub use markdown::{html_to_markdown_file, markdown_to_html_file};
pub use text_tools::{transform_text_file, TextTransformOptions};
pub use word_merge::{merge_documents, DocxMergeResult};
pub use word_split::split_document_by_heading;

/// Outcome of a text-oriented conversion (Markdown/HTML/plain text).
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TextResult {
    /// Absolute path of the written file.
    pub output: String,
    /// Number of characters written to the output.
    pub char_count: u64,
}

// Cancellation and progress are shared across every engine.
pub use crate::jobs::{clear_cancel, is_cancelled, request_cancel};

/// Event channel the frontend subscribes to for live document job progress.
const PROGRESS_EVENT: &str = "documents:progress";

/// Emits a document progress update on the documents event channel.
pub fn emit_progress(app: &AppHandle, job_id: &str, done: u32, total: u32) {
    crate::jobs::emit_progress(app, PROGRESS_EVENT, job_id, done, total);
}
