//! Native PDF engine.
//!
//! Each operation is a pure function over file paths that reports progress and
//! honours cooperative cancellation, plus a thin `#[tauri::command]` wrapper in
//! [`commands`] that bridges progress to the frontend via events and looks up
//! cancellation requests in a small shared registry. Keeping the algorithms
//! free of Tauri types makes them unit-testable without a running app.

pub mod commands;
mod compress;
mod info;
mod merge;
mod organize;
mod rotate;
mod split;

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

pub use compress::{compress_document, CompressLevel, CompressResult};
pub use info::count_pages;
pub use merge::merge_documents;
pub use organize::organize_document;
pub use rotate::rotate_document;
pub use split::{split_document, PageRange};

/// Event channel the frontend subscribes to for live PDF job progress.
const PROGRESS_EVENT: &str = "pdf:progress";

/// Job IDs that have been asked to cancel. A small `Vec` is ample for the number
/// of concurrent PDF jobs a desktop user can realistically start.
static CANCELLED_JOBS: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// Records a cancellation request for the given job.
pub fn request_cancel(job_id: &str) {
    if let Ok(mut jobs) = CANCELLED_JOBS.lock() {
        if !jobs.iter().any(|id| id == job_id) {
            jobs.push(job_id.to_string());
        }
    }
}

/// Returns whether the given job has a pending cancellation request.
pub fn is_cancelled(job_id: &str) -> bool {
    CANCELLED_JOBS
        .lock()
        .map(|jobs| jobs.iter().any(|id| id == job_id))
        .unwrap_or(false)
}

/// Clears any cancellation state for a job once it has finished.
pub fn clear_cancel(job_id: &str) {
    if let Ok(mut jobs) = CANCELLED_JOBS.lock() {
        jobs.retain(|id| id != job_id);
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProgressPayload {
    job_id: String,
    done: u32,
    total: u32,
}

/// Emits a progress update for a job to the frontend. Delivery failures are
/// ignored: progress is advisory and must never abort the operation.
pub fn emit_progress(app: &AppHandle, job_id: &str, done: u32, total: u32) {
    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressPayload {
            job_id: job_id.to_string(),
            done,
            total,
        },
    );
}
