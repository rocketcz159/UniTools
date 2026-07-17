//! Native image engine.
//!
//! Mirrors the PDF engine: pure algorithms in [`transform`] / [`to_pdf`] that
//! report progress and honour cancellation, plus thin `#[tauri::command]`
//! wrappers in [`commands`] that run the work off the UI thread and bridge
//! progress to the frontend on the `image:progress` channel.

pub mod commands;
mod from_pdf;
mod to_pdf;
mod transform;

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

pub use from_pdf::{get_or_bind_pdfium, pdf_to_images, platform_library_name, RasterFormat};
pub use to_pdf::images_to_pdf;
pub use transform::{
    compress_images, convert_images, crop_image, read_dimensions, resize_images, transform_images,
    CropRect, ImageCompressResult, ResizeSpec, TransformSpec,
};

// Cancellation is shared across every engine; re-export it for the command layer.
pub use crate::jobs::{clear_cancel, is_cancelled, request_cancel};

/// Event channel the frontend subscribes to for live image job progress.
const PROGRESS_EVENT: &str = "image:progress";

/// Emits an image progress update to the frontend on the image event channel.
pub fn emit_progress(app: &AppHandle, job_id: &str, done: u32, total: u32) {
    crate::jobs::emit_progress(app, PROGRESS_EVENT, job_id, done, total);
}

/// Resolves the directory holding the Pdfium library, preferring the bundled
/// resource, then the executable's own folder, then the dev `resources` dir.
/// `bind_pdfium` falls back to a system library if none of these contain it.
/// Shared by the image (PDF → Image) and PDF (OCR) engines.
pub fn resolve_pdfium_dir(app: &AppHandle) -> PathBuf {
    let library = platform_library_name();
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(resource) = app.path().resource_dir() {
        candidates.push(resource.join("resources"));
        candidates.push(resource);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.to_path_buf());
        }
    }
    let dev_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources");
    candidates.push(dev_dir.clone());

    candidates
        .into_iter()
        .find(|dir| dir.join(&library).exists())
        .unwrap_or(dev_dir)
}
