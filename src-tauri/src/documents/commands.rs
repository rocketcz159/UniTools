//! Tauri command layer for the document/data conversion engine.
//!
//! Commands run the work on a blocking thread so the UI stays responsive, stream
//! progress through the shared event channel and resolve cancellation via the
//! shared registry.

use tauri::AppHandle;

use super::{
    clear_cancel, csv_to_json_file, csv_to_xml_file, emit_progress, html_to_markdown_file,
    is_cancelled, json_to_csv_file, markdown_to_html_file, merge_documents, merge_workbooks,
    request_cancel, split_document_by_heading, transform_text_file, xml_to_csv_file, ConvertResult,
    DocxMergeResult, MergeResult, TextResult, TextTransformOptions,
};

/// Derives a document title from an output path's file stem (fallback "Document").
fn title_from_path(path: &str) -> String {
    std::path::Path::new(path)
        .file_stem()
        .and_then(|stem| stem.to_str())
        .filter(|stem| !stem.is_empty())
        .unwrap_or("Document")
        .to_string()
}

/// Converts a CSV file into a JSON array of objects.
#[tauri::command]
pub async fn doc_csv_to_json(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<ConvertResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        csv_to_json_file(
            &input,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Converts a JSON array of objects into a CSV file.
#[tauri::command]
pub async fn doc_json_to_csv(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<ConvertResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        json_to_csv_file(
            &input,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Converts a Markdown file into a standalone HTML document.
#[tauri::command]
pub async fn doc_markdown_to_html(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<TextResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let title = title_from_path(&output);

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        markdown_to_html_file(
            &input,
            &output,
            &title,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Converts an HTML file into Markdown.
#[tauri::command]
pub async fn doc_html_to_markdown(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<TextResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        html_to_markdown_file(
            &input,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Converts a CSV file into the structured XML shape.
#[tauri::command]
pub async fn doc_csv_to_xml(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<ConvertResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        csv_to_xml_file(
            &input,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Converts structured XML into a CSV file.
#[tauri::command]
pub async fn doc_xml_to_csv(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<ConvertResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        xml_to_csv_file(
            &input,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Applies text cleanups (line endings, whitespace, BOM, tabs) to a text file.
#[tauri::command]
pub async fn doc_text_transform(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    options: TextTransformOptions,
) -> Result<TextResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        transform_text_file(
            &input,
            &output,
            &options,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Merges every worksheet of every input workbook into a single `.xlsx`.
#[tauri::command]
pub async fn doc_excel_merge(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output: String,
) -> Result<MergeResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        merge_workbooks(
            &inputs,
            &output,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Merges every input `.docx` into a single `.docx` (text-level, page-break
/// separated).
#[tauri::command]
pub async fn doc_word_merge(
    app: AppHandle,
    job_id: String,
    inputs: Vec<String>,
    output: String,
) -> Result<DocxMergeResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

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
    outcome
}

/// Splits a `.docx` into one document per heading (at or above `heading_level`),
/// written into `output_dir`. Returns the created paths.
#[tauri::command]
pub async fn doc_word_split(
    app: AppHandle,
    job_id: String,
    input: String,
    output_dir: String,
    heading_level: u8,
) -> Result<Vec<String>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        split_document_by_heading(
            &input,
            &output_dir,
            heading_level,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Requests cancellation of an in-flight document job.
#[tauri::command]
pub fn doc_cancel(job_id: String) {
    request_cancel(&job_id);
}
