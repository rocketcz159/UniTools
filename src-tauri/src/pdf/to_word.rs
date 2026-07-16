//! Native PDF → Word (.docx) conversion built on `lopdf` + `docx-rs`.
//!
//! This is a **text-only** conversion: it reads the PDF's existing text layer
//! page by page (never rasterising) and lays each page out as Word paragraphs
//! under a bold "Page N" heading, separated by page breaks. Layout, images and
//! exact positioning are not reproduced — scanned/image-only PDFs need OCR
//! (a future feature) and will yield little or no text.

use docx_rs::{BreakType, Docx, Paragraph, Run};
use lopdf::Document;

const CANCELLED: &str = "Operation cancelled.";

/// Result of a PDF → Word conversion run.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WordResult {
    /// Absolute path of the written .docx file.
    pub output: String,
    /// Number of pages that were processed.
    pub page_count: u32,
    /// Total number of text characters written.
    pub char_count: u64,
}

/// Builds the Word document for a page: a bold heading then one paragraph per
/// non-empty source line. Returns the paragraphs and the character count added.
fn page_paragraphs(page_number: u32, text: &str) -> (Vec<Paragraph>, u64) {
    let mut paragraphs = vec![Paragraph::new()
        .add_run(Run::new().add_text(format!("Page {page_number}")).bold())];

    let mut chars = 0u64;
    for line in text.lines() {
        let trimmed = line.trim_end();
        if trimmed.is_empty() {
            continue;
        }
        chars += trimmed.chars().count() as u64;
        paragraphs.push(Paragraph::new().add_run(Run::new().add_text(trimmed)));
    }
    (paragraphs, chars)
}

/// Extracts the text of `input` and writes it as a Word document at `output`.
/// Progress advances one step per page; cancellation is checked between pages.
pub fn pdf_to_word_document(
    input: &str,
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<WordResult, String> {
    let doc = Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;

    let page_numbers: Vec<u32> = doc.get_pages().keys().copied().collect();
    let total = page_numbers.len() as u32;
    if total == 0 {
        return Err("This PDF has no pages.".to_string());
    }

    let mut docx = Docx::new();
    let mut char_count = 0u64;
    for (index, &page_number) in page_numbers.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }

        let page_text = doc
            .extract_text(&[page_number])
            .map_err(|error| format!("Could not extract text from page {page_number}: {error}"))?;

        // Separate pages with a page break before every page except the first.
        if index > 0 {
            docx = docx
                .add_paragraph(Paragraph::new().add_run(Run::new().add_break(BreakType::Page)));
        }

        let (paragraphs, chars) = page_paragraphs(page_number, &page_text);
        char_count += chars;
        for paragraph in paragraphs {
            docx = docx.add_paragraph(paragraph);
        }

        on_progress(index as u32 + 1, total);
    }

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let file = std::fs::File::create(output)
        .map_err(|error| format!("Could not create \"{output}\": {error}"))?;
    docx.build()
        .pack(file)
        .map_err(|error| format!("Could not write the Word document: {error:?}"))?;

    Ok(WordResult {
        output: output.to_string(),
        page_count: total,
        char_count,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Object, Stream};

    /// Builds a PDF whose pages each show a line of Helvetica text.
    fn text_pdf(lines: &[&str]) -> Document {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let font_id = doc.add_object(dictionary! {
            "Type" => "Font",
            "Subtype" => "Type1",
            "BaseFont" => "Helvetica",
        });

        let mut kids = Vec::new();
        for line in lines {
            let content = Content {
                operations: vec![
                    Operation::new("BT", vec![]),
                    Operation::new("Tf", vec!["F1".into(), 12.into()]),
                    Operation::new("Td", vec![72.into(), 720.into()]),
                    Operation::new("Tj", vec![Object::string_literal(*line)]),
                    Operation::new("ET", vec![]),
                ],
            };
            let content_id =
                doc.add_object(Stream::new(dictionary! {}, content.encode().unwrap()));
            let page_id = doc.add_object(dictionary! {
                "Type" => "Page",
                "Parent" => pages_id,
                "Contents" => content_id,
                "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
                "Resources" => dictionary! {
                    "Font" => dictionary! { "F1" => font_id },
                },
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

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn writes_a_valid_docx_for_every_page() {
        let input = temp_path("unitools_pdf2word_in.pdf");
        let output = temp_path("unitools_pdf2word_out.docx");
        text_pdf(&["Hello World", "Second Page"]).save(&input).unwrap();

        let mut progress = 0u32;
        let result = pdf_to_word_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |done, _| progress = done,
            || false,
        )
        .unwrap();

        assert_eq!(result.page_count, 2);
        assert_eq!(progress, 2);
        assert!(result.char_count > 0);

        // A .docx is a ZIP archive: verify the local-file-header magic bytes.
        let bytes = std::fs::read(&output).unwrap();
        assert_eq!(&bytes[0..2], b"PK");
    }

    #[test]
    fn page_paragraphs_add_heading_and_skip_blank_lines() {
        let (paragraphs, chars) = page_paragraphs(3, "Alpha\n\n  \nBeta\n");
        // Heading + two non-empty lines.
        assert_eq!(paragraphs.len(), 3);
        assert_eq!(chars, "Alpha".len() as u64 + "Beta".len() as u64);
    }

    #[test]
    fn cancellation_stops_before_writing() {
        let input = temp_path("unitools_pdf2word_cancel_in.pdf");
        let output = temp_path("unitools_pdf2word_cancel_out.docx");
        let _ = std::fs::remove_file(&output);
        text_pdf(&["One", "Two"]).save(&input).unwrap();

        let error = pdf_to_word_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || true,
        )
        .unwrap_err();

        assert_eq!(error, CANCELLED);
        assert!(!output.exists());
    }
}
