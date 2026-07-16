//! Native PDF text extraction built on `lopdf`.
//!
//! Extracts the text layer of a PDF page by page (so progress and cancellation
//! stay responsive) and writes it out as plain text, Markdown or HTML. This is
//! a text-only conversion: it reads the document's existing text content and
//! never rasterises pages, so scanned/image-only PDFs yield little or no text
//! (OCR is a separate, future feature).

use lopdf::Document;

/// Output format for the extracted text.
#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TextFormat {
    Txt,
    Markdown,
    Html,
}

/// Result of a text-extraction run.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractTextResult {
    /// Absolute path of the written file.
    pub output: String,
    /// Number of pages that were processed.
    pub page_count: u32,
    /// Total number of characters written to the output file.
    pub char_count: u64,
}

/// Escapes the five characters that are unsafe to embed as HTML text.
fn escape_html(input: &str) -> String {
    let mut escaped = String::with_capacity(input.len());
    for character in input.chars() {
        match character {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            '\'' => escaped.push_str("&#39;"),
            other => escaped.push(other),
        }
    }
    escaped
}

/// Renders one page's extracted text for the given format.
fn render_page(page_number: u32, text: &str, format: TextFormat) -> String {
    let trimmed = text.trim_end();
    match format {
        TextFormat::Txt => trimmed.to_string(),
        TextFormat::Markdown => format!("## Page {page_number}\n\n{trimmed}"),
        TextFormat::Html => {
            let paragraphs: String = trimmed
                .lines()
                .map(|line| line.trim())
                .filter(|line| !line.is_empty())
                .map(|line| format!("      <p>{}</p>", escape_html(line)))
                .collect::<Vec<_>>()
                .join("\n");
            format!("    <section data-page=\"{page_number}\">\n{paragraphs}\n    </section>")
        }
    }
}

/// Joins per-page blocks into the final document for the given format.
fn assemble(pages: &[String], format: TextFormat) -> String {
    match format {
        TextFormat::Txt => pages.join("\n\n\u{000C}\n"),
        TextFormat::Markdown => pages.join("\n\n---\n\n"),
        TextFormat::Html => format!(
            "<!DOCTYPE html>\n<html>\n  <head>\n    <meta charset=\"utf-8\">\n    <title>Extracted text</title>\n  </head>\n  <body>\n{}\n  </body>\n</html>\n",
            pages.join("\n")
        ),
    }
}

/// Extracts the text of `input` and writes it to `output` in `format`.
/// Progress advances one step per page; cancellation is checked between pages.
pub fn extract_text_document(
    input: &str,
    output: &str,
    format: TextFormat,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<ExtractTextResult, String> {
    let doc = Document::load(input).map_err(|error| format!("Could not open the PDF: {error}"))?;

    let page_numbers: Vec<u32> = doc.get_pages().keys().copied().collect();
    let total = page_numbers.len() as u32;
    if total == 0 {
        return Err("This PDF has no pages.".to_string());
    }

    let mut rendered_pages: Vec<String> = Vec::with_capacity(page_numbers.len());
    for (index, &page_number) in page_numbers.iter().enumerate() {
        if should_cancel() {
            return Err("Operation cancelled.".to_string());
        }

        let page_text = doc
            .extract_text(&[page_number])
            .map_err(|error| format!("Could not extract text from page {page_number}: {error}"))?;
        rendered_pages.push(render_page(page_number, &page_text, format));

        on_progress(index as u32 + 1, total);
    }

    let contents = assemble(&rendered_pages, format);
    std::fs::write(output, contents.as_bytes())
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    Ok(ExtractTextResult {
        output: output.to_string(),
        page_count: total,
        char_count: contents.chars().count() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::content::{Content, Operation};
    use lopdf::{dictionary, Object, Stream};

    /// Builds a PDF whose pages each show a line of Helvetica text so that
    /// `extract_text` returns real, decodable content.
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
    fn extracts_plain_text_from_every_page() {
        let input = temp_path("unitools_extract_txt_in.pdf");
        let output = temp_path("unitools_extract_txt_out.txt");
        text_pdf(&["Hello World", "Second Page"]).save(&input).unwrap();

        let mut progress = 0u32;
        let result = extract_text_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            TextFormat::Txt,
            |done, _| progress = done,
            || false,
        )
        .unwrap();

        let written = std::fs::read_to_string(&output).unwrap();
        assert_eq!(result.page_count, 2);
        assert_eq!(progress, 2);
        assert!(written.contains("Hello World"));
        assert!(written.contains("Second Page"));
    }

    #[test]
    fn markdown_adds_page_headings() {
        let input = temp_path("unitools_extract_md_in.pdf");
        let output = temp_path("unitools_extract_md_out.md");
        text_pdf(&["Alpha"]).save(&input).unwrap();

        extract_text_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            TextFormat::Markdown,
            |_, _| {},
            || false,
        )
        .unwrap();

        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("## Page 1"));
        assert!(written.contains("Alpha"));
    }

    #[test]
    fn html_escapes_and_wraps_content() {
        assert_eq!(escape_html("a<b>&\"'"), "a&lt;b&gt;&amp;&quot;&#39;");

        let input = temp_path("unitools_extract_html_in.pdf");
        let output = temp_path("unitools_extract_html_out.html");
        text_pdf(&["Body"]).save(&input).unwrap();

        extract_text_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            TextFormat::Html,
            |_, _| {},
            || false,
        )
        .unwrap();

        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("<!DOCTYPE html>"));
        assert!(written.contains("data-page=\"1\""));
    }

    #[test]
    fn cancellation_stops_before_writing() {
        let input = temp_path("unitools_extract_cancel_in.pdf");
        let output = temp_path("unitools_extract_cancel_out.txt");
        let _ = std::fs::remove_file(&output);
        text_pdf(&["One", "Two"]).save(&input).unwrap();

        let error = extract_text_document(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            TextFormat::Txt,
            |_, _| {},
            || true,
        )
        .unwrap_err();

        assert_eq!(error, "Operation cancelled.");
        assert!(!output.exists());
    }
}
