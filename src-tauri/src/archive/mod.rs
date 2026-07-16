//! Native archive engine.
//!
//! Mirrors the PDF and image engines: pure algorithms in [`create`] / [`extract`]
//! that report progress and honour cancellation, plus thin `#[tauri::command]`
//! wrappers in [`commands`] that run the work off the UI thread and bridge
//! progress to the frontend on the `archive:progress` channel.

pub mod commands;
mod create;
mod extract;

use tauri::AppHandle;

pub use create::{create_archive, ArchiveResult};
pub use extract::extract_archive;

// Cancellation is shared across every engine; re-export it for the command layer.
pub use crate::jobs::{clear_cancel, is_cancelled, request_cancel};

/// Event channel the frontend subscribes to for live archive job progress.
const PROGRESS_EVENT: &str = "archive:progress";

/// Emits an archive progress update to the frontend on the archive event channel.
pub fn emit_progress(app: &AppHandle, job_id: &str, done: u32, total: u32) {
    crate::jobs::emit_progress(app, PROGRESS_EVENT, job_id, done, total);
}
