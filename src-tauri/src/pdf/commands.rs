//! Tauri command layer for the PDF engine.
//!
//! Commands run the CPU-bound work on a blocking thread so the UI stays
//! responsive, stream progress through the shared event channel and resolve
//! cancellation via the shared registry.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use super::{
    clear_cancel, compress_document, count_pages, emit_progress, extract_pages,
    extract_text_document, is_cancelled, merge_documents, ocr_pdf, organize_document,
    pdf_to_word_document, protect_document, request_cancel, rotate_document, split_document,
    unlock_document, watermark_document, CompressLevel, CompressResult, ExtractTextResult, OcrMode,
    OcrResult, PageRange, Tesseract, TextFormat, WordResult,
};
use crate::imaging::{get_or_bind_pdfium, resolve_pdfium_dir};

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

/// Splits `input` into one PDF per page range, written to `output_dir`.
/// When `ranges` is empty every page becomes its own file. Returns the created
/// paths.
#[tauri::command]
pub async fn pdf_split(
    app: AppHandle,
    job_id: String,
    input: String,
    output_dir: String,
    ranges: Vec<PageRange>,
) -> Result<Vec<String>, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        split_document(
            &input,
            &output_dir,
            &ranges,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Rotates the selected pages of `input` by `angle` degrees (multiple of 90),
/// writing the result to `output`. Empty `ranges` rotates every page.
#[tauri::command]
pub async fn pdf_rotate(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    angle: i64,
    ranges: Vec<PageRange>,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let result_path = output.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        rotate_document(
            &input,
            &output,
            angle,
            &ranges,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome.map(|()| result_path)
}

/// Keeps only the pages in `order` (in that order), covering delete, extract and
/// rearrange, and writes the result to `output`.
#[tauri::command]
pub async fn pdf_organize(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    order: Vec<u32>,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let result_path = output.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        organize_document(
            &input,
            &output,
            &order,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome.map(|()| result_path)
}

/// Extracts the pages covered by `ranges` from `input` into a single PDF at
/// `output`, keeping their original order.
#[tauri::command]
pub async fn pdf_extract(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    ranges: Vec<PageRange>,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let result_path = output.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        extract_pages(
            &input,
            &output,
            &ranges,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome.map(|()| result_path)
}

/// Losslessly optimises `input` into `output` at the given level, returning the
/// achieved byte sizes.
#[tauri::command]
pub async fn pdf_compress(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    level: CompressLevel,
) -> Result<CompressResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        compress_document(
            &input,
            &output,
            level,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Stamps `text` diagonally across every page of `input`, writing the result to
/// `output`. `opacity` (0–1) controls the stamp's translucency.
#[tauri::command]
pub async fn pdf_watermark(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    text: String,
    opacity: f32,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let result_path = output.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        watermark_document(
            &input,
            &output,
            &text,
            opacity,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome.map(|()| result_path)
}

/// Encrypts `input` with `password` (AES-128) and writes the protected PDF to
/// `output`. Returns the output path on success.
#[tauri::command]
pub async fn pdf_protect(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    password: String,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let result_path = output.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        protect_document(
            &input,
            &output,
            &password,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome.map(|()| result_path)
}

/// Removes password protection from `input` using `password`, writing the
/// unlocked PDF to `output`. Returns the output path on success.
#[tauri::command]
pub async fn pdf_unlock(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    password: String,
) -> Result<String, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let result_path = output.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        unlock_document(
            &input,
            &output,
            &password,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome.map(|()| result_path)
}

/// Extracts the text layer of `input` and writes it to `output` in the given
/// text `format`, returning the output path and character/page counts.
#[tauri::command]
pub async fn pdf_to_text(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    format: TextFormat,
) -> Result<ExtractTextResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        extract_text_document(
            &input,
            &output,
            format,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Extracts the text layer of `input` and writes it as a Word (.docx) document
/// at `output`, returning the output path and character/page counts.
#[tauri::command]
pub async fn pdf_to_word(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
) -> Result<WordResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        pdf_to_word_document(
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

/// Resolves the Tesseract CLI: prefers a bundled `tesseract` executable and a
/// `tessdata` folder under the app's resources (mirroring the Pdfium lookup),
/// then the executable's own folder, finally falling back to a system-installed
/// `tesseract` on the PATH (and Tesseract's own language-data location).
fn resolve_tesseract(app: &AppHandle) -> Tesseract {
    let exe_name = if cfg!(windows) {
        "tesseract.exe"
    } else {
        "tesseract"
    };

    let mut program_candidates: Vec<PathBuf> = Vec::new();
    let mut tessdata_candidates: Vec<PathBuf> = Vec::new();
    if let Ok(resource) = app.path().resource_dir() {
        program_candidates.push(resource.join("resources").join(exe_name));
        program_candidates.push(resource.join(exe_name));
        tessdata_candidates.push(resource.join("resources").join("tessdata"));
        tessdata_candidates.push(resource.join("tessdata"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            program_candidates.push(parent.join(exe_name));
            tessdata_candidates.push(parent.join("tessdata"));
        }
    }
    let dev_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources");
    program_candidates.push(dev_dir.join(exe_name));
    tessdata_candidates.push(dev_dir.join("tessdata"));

    let program = program_candidates
        .into_iter()
        .find(|path| path.exists())
        .unwrap_or_else(|| PathBuf::from("tesseract"));
    let tessdata_dir = tessdata_candidates.into_iter().find(|path| path.is_dir());

    Tesseract::new(program, tessdata_dir)
}

/// Runs OCR on `input`, producing a searchable PDF or a text file at `output`
/// (per `mode`) for language `lang`. Returns the output path and page count.
#[tauri::command]
pub async fn pdf_ocr(
    app: AppHandle,
    job_id: String,
    input: String,
    output: String,
    lang: String,
    mode: OcrMode,
) -> Result<OcrResult, String> {
    let progress_job = job_id.clone();
    let cancel_job = job_id.clone();
    let lib_dir = resolve_pdfium_dir(&app);
    let tesseract = resolve_tesseract(&app);

    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let pdfium = get_or_bind_pdfium(&lib_dir)?;
        ocr_pdf(
            pdfium,
            &tesseract,
            &input,
            &output,
            &lang,
            mode,
            |done, total| emit_progress(&app, &progress_job, done, total),
            || is_cancelled(&cancel_job),
        )
    })
    .await
    .map_err(|error| error.to_string())?;

    clear_cancel(&job_id);
    outcome
}

/// Returns the number of pages in a PDF (used to drive page-selection UIs).
#[tauri::command]
pub async fn pdf_page_count(input: String) -> Result<u32, String> {
    tauri::async_runtime::spawn_blocking(move || count_pages(&input))
        .await
        .map_err(|error| error.to_string())?
}

/// Requests cancellation of an in-flight PDF job.
#[tauri::command]
pub fn pdf_cancel(job_id: String) {
    request_cancel(&job_id);
}
