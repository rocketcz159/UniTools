//! Native PDF OCR built on Pdfium (rasterisation) + the Tesseract CLI.
//!
//! Scanned PDFs have no text layer, so the pipeline first rasterises every page
//! to an image (via the shared Pdfium engine), then hands each page image to the
//! Tesseract command-line tool. Tesseract can emit either a *searchable* PDF
//! (the original page image with an invisible, selectable text layer on top) or
//! plain text; the per-page searchable PDFs are then merged back into a single
//! document with the existing lopdf-based merge.
//!
//! Shelling out to the Tesseract CLI (rather than linking `libtesseract`) keeps
//! the build free of a C/bindgen toolchain dependency and reuses Tesseract's own
//! well-tested PDF renderer. The algorithm is Tauri-free — it takes a resolved
//! [`Tesseract`] plus the usual `on_progress` / `should_cancel` closures — so it
//! can be unit-tested directly.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use pdfium_render::prelude::Pdfium;
use serde::{Deserialize, Serialize};

use super::merge_documents;
use crate::imaging::{pdf_to_images, RasterFormat};

const CANCELLED: &str = "Operation cancelled.";
/// Rasterisation resolution handed to Tesseract; 300 DPI is the accuracy sweet
/// spot for OCR without producing needlessly large intermediate images.
const OCR_DPI: u32 = 300;

/// Output produced by an OCR run.
#[derive(Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum OcrMode {
    /// A searchable PDF: the page image with an invisible text layer.
    Pdf,
    /// A plain-text file containing the recognised text of every page.
    Text,
}

impl OcrMode {
    /// The Tesseract "configfile" that selects this output (`pdf` or `txt`).
    fn config_name(self) -> &'static str {
        match self {
            OcrMode::Pdf => "pdf",
            OcrMode::Text => "txt",
        }
    }

    /// The extension Tesseract appends to the output base for this mode.
    fn output_extension(self) -> &'static str {
        match self {
            OcrMode::Pdf => "pdf",
            OcrMode::Text => "txt",
        }
    }
}

/// Counts reported by an OCR run.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrResult {
    /// Absolute path of the written file.
    pub output: String,
    /// Number of pages processed.
    pub page_count: u32,
}

/// A resolved Tesseract invocation: the executable to run plus an optional
/// explicit `tessdata` directory (language data) passed via `--tessdata-dir`.
pub struct Tesseract {
    program: PathBuf,
    tessdata_dir: Option<PathBuf>,
}

impl Tesseract {
    pub fn new(program: PathBuf, tessdata_dir: Option<PathBuf>) -> Self {
        Self {
            program,
            tessdata_dir,
        }
    }

    /// A `Command` for the resolved program with the tessdata dir applied.
    fn command(&self) -> Command {
        let mut command = Command::new(&self.program);
        if let Some(dir) = &self.tessdata_dir {
            command.arg("--tessdata-dir").arg(dir);
        }
        command
    }

    /// True when the Tesseract executable can be launched (`tesseract --version`
    /// succeeds). Used to fail early with a friendly message.
    pub fn is_available(&self) -> bool {
        Command::new(&self.program)
            .arg("--version")
            .output()
            .map(|output| output.status.success())
            .unwrap_or(false)
    }

    /// Runs Tesseract on `image`, writing `<output_base>.<ext>` in `mode`'s
    /// format for language `lang`. Returns the produced file path.
    fn run_page(
        &self,
        image: &Path,
        output_base: &Path,
        lang: &str,
        mode: OcrMode,
    ) -> Result<PathBuf, String> {
        let output = self
            .command()
            .arg(image)
            .arg(output_base)
            .arg("-l")
            .arg(lang)
            .arg(mode.config_name())
            .output()
            .map_err(|error| format!("Could not run Tesseract OCR: {error}"))?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(format!(
                "Tesseract OCR failed: {}",
                stderr.trim().lines().last().unwrap_or("unknown error")
            ));
        }

        let mut produced = output_base.to_path_buf();
        produced.set_extension(mode.output_extension());
        Ok(produced)
    }
}

/// OCRs `input` into `output`, producing a searchable PDF or a text file per
/// `mode`, recognising language `lang`, using the shared `pdfium` instance and
/// the resolved `tesseract` CLI. Reports progress per page and aborts cleanly on
/// cancellation.
#[allow(clippy::too_many_arguments)]
pub fn ocr_pdf(
    pdfium: &Pdfium,
    tesseract: &Tesseract,
    input: &str,
    output: &str,
    lang: &str,
    mode: OcrMode,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<OcrResult, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }
    if !tesseract.is_available() {
        return Err(
            "Tesseract OCR is not installed. Install it and ensure it is on your PATH, \
             or place the executable in the app's resources folder."
                .to_string(),
        );
    }

    let work_dir = create_work_dir(input)?;
    // Best-effort cleanup on every exit path.
    let result = run_pipeline(
        pdfium,
        tesseract,
        input,
        output,
        lang,
        mode,
        &work_dir,
        &mut on_progress,
        &should_cancel,
    );
    let _ = fs::remove_dir_all(&work_dir);
    result
}

/// Runs the rasterise → OCR → assemble pipeline inside `work_dir`.
#[allow(clippy::too_many_arguments)]
fn run_pipeline(
    pdfium: &Pdfium,
    tesseract: &Tesseract,
    input: &str,
    output: &str,
    lang: &str,
    mode: OcrMode,
    work_dir: &Path,
    on_progress: &mut impl FnMut(u32, u32),
    should_cancel: &impl Fn() -> bool,
) -> Result<OcrResult, String> {
    let work = work_dir.to_string_lossy();
    // Rasterise every page to PNG. The images are the OCR input; page count also
    // drives progress. Rasterisation is fast relative to OCR, so we report 0 up
    // front and advance the bar per OCR'd page below.
    let images = pdf_to_images(
        pdfium,
        input,
        &work,
        RasterFormat::Png,
        OCR_DPI,
        90,
        |_, _| {},
        should_cancel,
    )?;

    let total = images.len() as u32;
    on_progress(0, total);

    let digits = total.to_string().len();
    let mut page_pdfs: Vec<String> = Vec::new();
    let mut text = String::new();

    for (index, image) in images.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }
        let base = work_dir.join(format!("ocr-{:0width$}", index + 1, width = digits));
        let produced = tesseract.run_page(Path::new(image), &base, lang, mode)?;

        match mode {
            OcrMode::Pdf => page_pdfs.push(produced.to_string_lossy().into_owned()),
            OcrMode::Text => {
                let page_text = fs::read_to_string(&produced)
                    .map_err(|error| format!("Could not read OCR output: {error}"))?;
                if index > 0 {
                    text.push_str("\n\n");
                }
                text.push_str(page_text.trim_end());
            }
        }
        on_progress(index as u32 + 1, total);
    }

    match mode {
        OcrMode::Pdf => {
            merge_documents(&page_pdfs, output, |_, _| {}, should_cancel)?;
        }
        OcrMode::Text => {
            fs::write(output, text)
                .map_err(|error| format!("Could not write text file: {error}"))?;
        }
    }

    Ok(OcrResult {
        output: output.to_string(),
        page_count: total,
    })
}

/// Creates a unique scratch directory (next to the OS temp dir) for the page
/// images and per-page OCR output of a single run.
fn create_work_dir(input: &str) -> Result<PathBuf, String> {
    let stem = Path::new(input)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("document");
    let unique = format!(
        "{}-{}",
        stem,
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|value| value.as_nanos())
            .unwrap_or(0)
    );
    let dir = std::env::temp_dir().join("unitools-ocr").join(unique);
    fs::create_dir_all(&dir)
        .map_err(|error| format!("Could not create OCR work folder: {error}"))?;
    Ok(dir)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::imaging::get_or_bind_pdfium;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Document, Object, Stream};

    fn dev_lib_dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources")
    }

    /// A Tesseract resolved from PATH (the common dev/runtime fallback).
    fn system_tesseract() -> Tesseract {
        Tesseract::new(PathBuf::from("tesseract"), None)
    }

    fn dependencies_available() -> bool {
        get_or_bind_pdfium(&dev_lib_dir()).is_ok() && system_tesseract().is_available()
    }

    fn sample_pdf(pages: u32) -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let mut kids = Vec::new();
        for _ in 0..pages {
            let content = Content {
                operations: vec![Operation::new("BT", vec![]), Operation::new("ET", vec![])],
            };
            let content_id =
                doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
            let page_id = doc.add_object(dictionary! {
                "Type" => "Page",
                "Parent" => pages_id,
                "Contents" => content_id,
                "MediaBox" => vec![0.into(), 0.into(), 300.into(), 400.into()],
            });
            kids.push(page_id.into());
        }
        let count = kids.len() as u32;
        doc.objects.insert(
            pages_id,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Kids" => kids,
                "Count" => count,
            }),
        );
        let catalog_id = doc.add_object(dictionary! {
            "Type" => "Catalog",
            "Pages" => pages_id,
        });
        doc.trailer.set("Root", catalog_id);
        doc
    }

    #[test]
    fn config_and_extension_map_to_tesseract() {
        assert_eq!(OcrMode::Pdf.config_name(), "pdf");
        assert_eq!(OcrMode::Pdf.output_extension(), "pdf");
        assert_eq!(OcrMode::Text.config_name(), "txt");
        assert_eq!(OcrMode::Text.output_extension(), "txt");
    }

    #[test]
    fn missing_binary_reports_unavailable() {
        let bogus = Tesseract::new(PathBuf::from("tesseract-does-not-exist-xyz"), None);
        assert!(!bogus.is_available());
    }

    #[test]
    fn missing_binary_yields_friendly_error() {
        // No Pdfium needed: the availability check short-circuits first. Bind
        // Pdfium only when present so this test still runs on bare CI.
        if get_or_bind_pdfium(&dev_lib_dir()).is_err() {
            eprintln!("skipping: Pdfium library not available");
            return;
        }
        let pdfium = get_or_bind_pdfium(&dev_lib_dir()).unwrap();
        let bogus = Tesseract::new(PathBuf::from("tesseract-does-not-exist-xyz"), None);
        let error = ocr_pdf(
            pdfium,
            &bogus,
            "whatever.pdf",
            "out.pdf",
            "eng",
            OcrMode::Pdf,
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("Tesseract OCR is not installed"));
    }

    #[test]
    fn produces_searchable_pdf() {
        if !dependencies_available() {
            eprintln!("skipping: Pdfium and/or Tesseract not available");
            return;
        }
        let input = std::env::temp_dir().join("unitools_ocr_in.pdf");
        let output = std::env::temp_dir().join("unitools_ocr_out.pdf");
        sample_pdf(2).save(&input).unwrap();

        let pdfium = get_or_bind_pdfium(&dev_lib_dir()).unwrap();
        let mut progress = 0u32;
        let result = ocr_pdf(
            pdfium,
            &system_tesseract(),
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "eng",
            OcrMode::Pdf,
            |done, _| progress = done,
            || false,
        )
        .unwrap();

        assert_eq!(result.page_count, 2);
        assert_eq!(progress, 2);
        // The merged output is a valid, loadable multi-page PDF.
        let doc = Document::load(&output).unwrap();
        assert_eq!(doc.get_pages().len(), 2);
    }

    #[test]
    fn cancellation_stops_before_work() {
        if !dependencies_available() {
            eprintln!("skipping: Pdfium and/or Tesseract not available");
            return;
        }
        let pdfium = get_or_bind_pdfium(&dev_lib_dir()).unwrap();
        let error = ocr_pdf(
            pdfium,
            &system_tesseract(),
            "whatever.pdf",
            "out.pdf",
            "eng",
            OcrMode::Pdf,
            |_, _| {},
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
    }
}
