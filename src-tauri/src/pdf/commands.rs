//! Tauri command layer for the PDF engine.
//!
//! Commands run the CPU-bound work on a blocking thread so the UI stays
//! responsive, stream progress through the shared event channel and resolve
//! cancellation via the shared registry.

use tauri::AppHandle;

use super::{clear_cancel, emit_progress, is_cancelled, merge_documents, request_cancel};

/// Merges `inputs` (in order) into a single PDF at `output`.
/// Returns the output path on success.
#[tauri::command]
pub async fn pdf_merge(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output: String,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let result_path = output.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        merge_documents(
            &inputs,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome.map(|()| result_path)
}

/// Requests cancellation of an in-flight PDF job.
#[tauri::command]
pub fn pdf_cancel(job_id: String) {
    request_cancel(&job_id);
}
