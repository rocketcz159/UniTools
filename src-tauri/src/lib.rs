//! UniTools native backend.
//!
//! Heavy, security-sensitive or performance-critical work (PDF processing,
//! image transcoding, archive (de)compression, OCR, HTTP calls to translation
//! providers) is implemented here as Tauri commands and invoked from the
//! TypeScript services layer. Keeping this logic in Rust keeps the UI thread
//! responsive and the binaries small.

mod ai;
mod archive;
mod documents;
mod imaging;
mod jobs;
mod pdf;
mod secrets;
mod translation;
mod updater;

use serde::Serialize;

#[derive(Serialize)]
pub struct AppInfo {
    name: String,
    version: String,
}

/// Example command demonstrating the frontend <-> backend bridge.
#[tauri::command]
fn app_info() -> AppInfo {
    AppInfo {
        name: "UniTools".into(),
        version: env!("CARGO_PKG_VERSION").into(),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());

    // The self-updater is desktop-only (no mobile app-store equivalent).
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .invoke_handler(tauri::generate_handler![
            app_info,
            pdf::commands::pdf_merge,
            pdf::commands::pdf_split,
            pdf::commands::pdf_rotate,
            pdf::commands::pdf_organize,
            pdf::commands::pdf_compress,
            pdf::commands::pdf_extract,
            pdf::commands::pdf_watermark,
            pdf::commands::pdf_protect,
            pdf::commands::pdf_unlock,
            pdf::commands::pdf_to_text,
            pdf::commands::pdf_to_word,
            pdf::commands::pdf_ocr,
            pdf::commands::pdf_page_count,
            pdf::commands::pdf_cancel,
            imaging::commands::image_convert,
            imaging::commands::image_resize,
            imaging::commands::image_transform,
            imaging::commands::image_crop,
            imaging::commands::image_compress,
            imaging::commands::image_to_pdf,
            imaging::commands::image_from_pdf,
            imaging::commands::image_dimensions,
            imaging::commands::image_cancel,
            archive::commands::archive_create,
            archive::commands::archive_extract,
            archive::commands::archive_cancel,
            documents::commands::doc_csv_to_json,
            documents::commands::doc_json_to_csv,
            documents::commands::doc_csv_to_xml,
            documents::commands::doc_xml_to_csv,
            documents::commands::doc_markdown_to_html,
            documents::commands::doc_html_to_markdown,
            documents::commands::doc_text_transform,
            documents::commands::doc_excel_merge,
            documents::commands::doc_word_merge,
            documents::commands::doc_word_split,
            documents::commands::doc_cancel,
            translation::commands::translate_text,
            translation::commands::translate_document_file,
            translation::commands::translate_cancel,
            ai::commands::ai_summarize,
            ai::commands::ai_chat,
            ai::commands::ai_extract_tables,
            ai::commands::ai_cancel,
            secrets::commands::secret_set,
            secrets::commands::secret_has,
            secrets::commands::secret_delete,
            updater::commands::update_check,
            updater::commands::update_install
        ])
        .run(tauri::generate_context!())
        .expect("error while running the UniTools application");
}
