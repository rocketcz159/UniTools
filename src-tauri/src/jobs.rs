//! Shared job control for the native engines.
//!
//! Every long-running command (PDF, image, …) needs the same two things:
//! cooperative cancellation and progress reporting to the frontend. Keeping
//! that plumbing here avoids duplicating it in each engine — the algorithms
//! stay Tauri-free and unit-testable, while each engine only picks the event
//! channel name it emits on.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

/// Job IDs that have been asked to cancel. Job IDs are UUIDs generated per run,
/// so a single global registry is safe to share across every engine. A small
/// `Vec` is ample for the number of concurrent jobs a desktop user can start.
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

/// Emits a progress update for a job on the given event channel. Delivery
/// failures are ignored: progress is advisory and must never abort the work.
pub fn emit_progress(app: &AppHandle, channel: &str, job_id: &str, done: u32, total: u32) {
    let _ = app.emit(
        channel,
        ProgressPayload {
            job_id: job_id.to_string(),
            done,
            total,
        },
    );
}
