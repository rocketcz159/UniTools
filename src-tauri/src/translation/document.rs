//! Whole-document translation.
//!
//! Translates a file's text while keeping its structure, reusing the shared
//! [`translate_segments`](super::translate::translate_segments) primitive so the
//! same backends (Ollama / DeepL / LibreTranslate / MyMemory), chunking, progress
//! and cancellation apply. Three input kinds are handled, inferred from the
//! extension:
//!
//! - **Text** (`txt`/`md`/`html`/`csv`/`xml`/`json`/…): read as UTF-8, translate
//!   paragraph by paragraph and write the same format back. A `format` hint lets
//!   the backend preserve Markdown/HTML markup.
//! - **PDF**: extract the existing text layer page by page (never rasterised — a
//!   scanned PDF needs OCR first) and write the translation as a `.txt` file.
//! - **Word** (`.docx`): translate each paragraph and rebuild a `.docx`,
//!   preserving paragraph and heading structure (text-level, like the merge/split
//!   tools — styles, images and tables are not reproduced).

use std::path::Path;

use docx_rs::Docx;
use lopdf::Document;
use reqwest::blocking::Client;
use serde::Serialize;

use super::translate::{translate_segments, TranslateConfig};
use crate::documents::docx::{paragraph_from_text, read_docx_paragraphs};

const CANCELLED: &str = "Operation cancelled.";
/// Paragraph separator used to split and reassemble plain-text documents.
const PARAGRAPH_SEP: &str = "\n\n";

/// Outcome of a document translation run.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslateFileResult {
    /// Absolute path of the written file.
    pub output: String,
    /// Number of segments (paragraphs / pages) that were translated.
    pub segment_count: u32,
    /// Source language a backend detected, when available.
    pub detected_source: Option<String>,
}

/// The kind of document to translate, with the structure hint to pass backends.
enum DocKind {
    /// A text-based file translated in place; the string is the `format` hint.
    Text(&'static str),
    /// A PDF whose text layer is extracted and written out as plain text.
    Pdf,
    /// A Word `.docx` rebuilt paragraph by paragraph.
    Docx,
}

/// Infers the document kind from the input file extension.
fn classify(input: &str) -> Result<DocKind, String> {
    let extension = Path::new(input)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    match extension.as_str() {
        "pdf" => Ok(DocKind::Pdf),
        "docx" => Ok(DocKind::Docx),
        "md" | "markdown" => Ok(DocKind::Text("markdown")),
        "html" | "htm" => Ok(DocKind::Text("html")),
        "txt" | "text" | "log" | "csv" | "tsv" | "json" | "xml" => Ok(DocKind::Text("plain")),
        other => Err(format!(
            "Unsupported document type: \".{other}\". Supported: txt, md, html, csv, xml, json, pdf, docx."
        )),
    }
}

/// Translates the document at `input`, writing the result to `output`. The
/// output format follows the input (PDF becomes plain text); progress advances
/// per translated segment and cancellation is honoured between segments.
pub fn translate_file(
    client: &Client,
    config: &TranslateConfig,
    input: &str,
    output: &str,
    source: &str,
    target: &str,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TranslateFileResult, String> {
    match classify(input)? {
        DocKind::Text(format) => {
            translate_text_file(client, config, input, output, source, target, format, on_progress, should_cancel)
        }
        DocKind::Pdf => {
            translate_pdf_file(client, config, input, output, source, target, on_progress, should_cancel)
        }
        DocKind::Docx => {
            translate_docx_file(client, config, input, output, source, target, on_progress, should_cancel)
        }
    }
}

/// Reads a UTF-8 text file, translates it paragraph by paragraph and writes the
/// same format back. Splitting and rejoining on blank lines is lossless.
#[allow(clippy::too_many_arguments)]
fn translate_text_file(
    client: &Client,
    config: &TranslateConfig,
    input: &str,
    output: &str,
    source: &str,
    target: &str,
    format: &str,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TranslateFileResult, String> {
    let content = std::fs::read_to_string(input)
        .map_err(|error| format!("Could not read \"{input}\": {error}"))?;

    let segments: Vec<&str> = content.split(PARAGRAPH_SEP).collect();
    let segment_count = segments.len() as u32;
    let (translated, detected_source) = translate_segments(
        client,
        config,
        &segments,
        source,
        target,
        Some(format),
        on_progress,
        should_cancel,
    )?;

    let assembled = translated.join(PARAGRAPH_SEP);
    std::fs::write(output, assembled.as_bytes())
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    Ok(TranslateFileResult {
        output: output.to_string(),
        segment_count,
        detected_source,
    })
}

/// Extracts a PDF's text layer page by page, translates each page and writes the
/// result as a plain-text file. Pages are never rasterised.
#[allow(clippy::too_many_arguments)]
fn translate_pdf_file(
    client: &Client,
    config: &TranslateConfig,
    input: &str,
    output: &str,
    source: &str,
    target: &str,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TranslateFileResult, String> {
    let document =
        Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;

    let page_numbers: Vec<u32> = document.get_pages().keys().copied().collect();
    if page_numbers.is_empty() {
        return Err("This PDF has no pages.".to_string());
    }

    let mut pages: Vec<String> = Vec::with_capacity(page_numbers.len());
    for &page_number in &page_numbers {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }
        let text = document
            .extract_text(&[page_number])
            .map_err(|error| format!("Could not extract text from page {page_number}: {error}"))?;
        pages.push(text.trim_end().to_string());
    }

    let segments: Vec<&str> = pages.iter().map(String::as_str).collect();
    let segment_count = segments.len() as u32;
    let (translated, detected_source) = translate_segments(
        client,
        config,
        &segments,
        source,
        target,
        Some("plain"),
        on_progress,
        should_cancel,
    )?;

    let assembled = translated.join(PARAGRAPH_SEP);
    std::fs::write(output, assembled.as_bytes())
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    Ok(TranslateFileResult {
        output: output.to_string(),
        segment_count,
        detected_source,
    })
}

/// Translates a `.docx` paragraph by paragraph and rebuilds a `.docx`,
/// preserving heading levels so the document keeps its outline.
#[allow(clippy::too_many_arguments)]
fn translate_docx_file(
    client: &Client,
    config: &TranslateConfig,
    input: &str,
    output: &str,
    source: &str,
    target: &str,
    on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TranslateFileResult, String> {
    let paragraphs = read_docx_paragraphs(input)?;

    let segments: Vec<&str> = paragraphs.iter().map(|para| para.text.as_str()).collect();
    let segment_count = segments.len() as u32;
    let (translated, detected_source) = translate_segments(
        client,
        config,
        &segments,
        source,
        target,
        Some("plain"),
        on_progress,
        should_cancel,
    )?;

    let mut docx = Docx::new();
    for (paragraph, text) in paragraphs.iter().zip(translated.iter()) {
        let mut built = paragraph_from_text(text);
        if let Some(level) = paragraph.heading_level {
            built = built.style(&format!("Heading{level}"));
        }
        docx = docx.add_paragraph(built);
    }

    let file = std::fs::File::create(output)
        .map_err(|error| format!("Could not create \"{output}\": {error}"))?;
    docx.build()
        .pack(file)
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    Ok(TranslateFileResult {
        output: output.to_string(),
        segment_count,
        detected_source,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::documents::docx::test_support::make_docx;

    fn config() -> TranslateConfig {
        // A provider that would error if any non-blank segment reached it, so the
        // tests below stay network-free by only translating blank content.
        TranslateConfig {
            provider: "nonexistent-backend".to_string(),
            endpoint: None,
            model: None,
            api_key: None,
            plan: None,
        }
    }

    fn client() -> Client {
        Client::builder().build().unwrap()
    }

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn classifies_by_extension() {
        assert!(matches!(classify("a.pdf"), Ok(DocKind::Pdf)));
        assert!(matches!(classify("a.docx"), Ok(DocKind::Docx)));
        assert!(matches!(classify("a.md"), Ok(DocKind::Text("markdown"))));
        assert!(matches!(classify("a.HTML"), Ok(DocKind::Text("html"))));
        assert!(matches!(classify("a.txt"), Ok(DocKind::Text("plain"))));
        assert!(matches!(classify("a.csv"), Ok(DocKind::Text("plain"))));
        assert!(classify("a.exe").is_err());
        assert!(classify("noextension").is_err());
    }

    #[test]
    fn translates_blank_text_file_without_network() {
        let input = temp_path("unitools_tr_doc_in.txt");
        let output = temp_path("unitools_tr_doc_out.txt");
        // All-blank content: every segment is skipped, so no backend is hit.
        std::fs::write(&input, "\n\n").unwrap();

        let result = translate_file(
            &client(),
            &config(),
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "en",
            "cs",
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.segment_count, 2);
        assert_eq!(std::fs::read_to_string(&output).unwrap(), "\n\n");
    }

    #[test]
    fn cancellation_stops_before_writing() {
        let input = temp_path("unitools_tr_doc_cancel_in.txt");
        let output = temp_path("unitools_tr_doc_cancel_out.txt");
        let _ = std::fs::remove_file(&output);
        std::fs::write(&input, "Some text").unwrap();

        let error = translate_file(
            &client(),
            &config(),
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "en",
            "cs",
            |_, _| {},
            || true,
        )
        .unwrap_err();

        assert_eq!(error, CANCELLED);
        assert!(!output.exists());
    }

    #[test]
    fn rebuilds_docx_preserving_paragraph_count() {
        let input = temp_path("unitools_tr_docx_in.docx");
        let output = temp_path("unitools_tr_docx_out.docx");
        // Blank paragraphs keep the run network-free while exercising the docx
        // read → translate → rebuild path.
        make_docx(&input, &["", ""]);

        let result = translate_file(
            &client(),
            &config(),
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "en",
            "cs",
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.segment_count, 2);
        // The rebuilt .docx is a valid ZIP: it starts with the PK magic bytes.
        let bytes = std::fs::read(&output).unwrap();
        assert_eq!(&bytes[..2], b"PK");
    }

    #[test]
    fn rejects_unsupported_extension() {
        let input = temp_path("unitools_tr_doc.bin");
        std::fs::write(&input, b"data").unwrap();

        let error = translate_file(
            &client(),
            &config(),
            input.to_str().unwrap(),
            temp_path("unitools_tr_doc.out").to_str().unwrap(),
            "en",
            "cs",
            |_, _| {},
            || false,
        )
        .unwrap_err();

        assert!(error.contains("Unsupported document type"));
    }
}
