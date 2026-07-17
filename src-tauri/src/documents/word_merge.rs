//! Word document merge built on the `zip` + `quick-xml` reader and `docx-rs`.
//!
//! Every input `.docx` is concatenated into a single output `.docx`, separated
//! by page breaks. This is a **text-level** merge: it reads each document's
//! paragraph text (from `word/document.xml`) and re-emits one Word paragraph per
//! source paragraph. Styles, images, tables, headers/footers and exact
//! formatting are not preserved — only the readable paragraph text.
//!
//! `.docx` is the only supported input (the modern Open XML format). Legacy
//! binary `.doc` files are not readable here.

use std::io::Read;

use docx_rs::{BreakType, Docx, Paragraph, Run};
use quick_xml::events::Event;
use quick_xml::reader::Reader;

const CANCELLED: &str = "Operation cancelled.";

/// Outcome of a Word document merge.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocxMergeResult {
    /// Absolute path of the written `.docx`.
    pub output: String,
    /// Number of source documents merged.
    pub document_count: u32,
    /// Total number of paragraphs written across all documents.
    pub paragraph_count: u64,
}

/// Reads the paragraph text of a `.docx` by parsing its `word/document.xml`.
///
/// Each `<w:p>` becomes one string; `<w:t>` runs are concatenated, `<w:tab/>`
/// becomes a tab and `<w:br/>` / `<w:cr/>` become a newline inside the
/// paragraph. Empty paragraphs are preserved to keep the document's spacing.
fn read_docx_paragraphs(path: &str) -> Result<Vec<String>, String> {
    let file =
        std::fs::File::open(path).map_err(|error| format!("Could not open \"{path}\": {error}"))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|error| format!("\"{path}\" is not a valid .docx file: {error}"))?;

    let mut document = archive.by_name("word/document.xml").map_err(|_| {
        format!("\"{path}\" is not a Word .docx file (missing word/document.xml).")
    })?;
    let mut xml = String::new();
    document
        .read_to_string(&mut xml)
        .map_err(|error| format!("Could not read \"{path}\": {error}"))?;

    let mut reader = Reader::from_str(&xml);
    reader.config_mut().trim_text(false);

    let mut paragraphs: Vec<String> = Vec::new();
    let mut current: Option<String> = None;
    let mut in_text = false;

    loop {
        match reader.read_event() {
            Ok(Event::Start(element)) => match element.name().as_ref() {
                b"w:p" => current = Some(String::new()),
                b"w:t" => in_text = true,
                _ => {}
            },
            Ok(Event::Empty(element)) => {
                if let Some(buffer) = current.as_mut() {
                    match element.name().as_ref() {
                        b"w:tab" => buffer.push('\t'),
                        b"w:br" | b"w:cr" => buffer.push('\n'),
                        _ => {}
                    }
                }
            }
            Ok(Event::Text(text)) => {
                if in_text {
                    if let Some(buffer) = current.as_mut() {
                        let decoded = text
                            .decode()
                            .map_err(|error| format!("Invalid text encoding in \"{path}\": {error}"))?;
                        buffer.push_str(&decoded);
                    }
                }
            }
            Ok(Event::End(element)) => match element.name().as_ref() {
                b"w:t" => in_text = false,
                b"w:p" => {
                    if let Some(buffer) = current.take() {
                        paragraphs.push(buffer);
                    }
                }
                _ => {}
            },
            Ok(Event::Eof) => break,
            Err(error) => return Err(format!("Could not parse \"{path}\": {error}")),
            _ => {}
        }
    }

    Ok(paragraphs)
}

/// Turns a paragraph string into a Word paragraph. Newlines within the text
/// (from `<w:br/>`) become line breaks inside the single paragraph.
fn build_paragraph(text: &str) -> Paragraph {
    if text.is_empty() {
        return Paragraph::new();
    }

    let paragraph = Paragraph::new();
    let mut run = Run::new();
    for (index, line) in text.split('\n').enumerate() {
        if index > 0 {
            run = run.add_break(BreakType::TextWrapping);
        }
        run = run.add_text(line);
    }
    paragraph.add_run(run)
}

/// Merges every `.docx` in `inputs` into a single `.docx` at `output`, inserting
/// a page break before every document after the first. Progress advances one
/// step per input file; cancellation is checked between files.
pub fn merge_documents(
    inputs: &[String],
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<DocxMergeResult, String> {
    if inputs.is_empty() {
        return Err("Add at least one Word document to merge.".to_string());
    }

    let mut docx = Docx::new();
    let mut paragraph_count = 0u64;
    let total = inputs.len() as u32;

    for (file_index, input) in inputs.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }

        let paragraphs = read_docx_paragraphs(input)?;

        // Separate documents with a page break before every one but the first.
        if file_index > 0 {
            docx = docx
                .add_paragraph(Paragraph::new().add_run(Run::new().add_break(BreakType::Page)));
        }

        for text in &paragraphs {
            docx = docx.add_paragraph(build_paragraph(text));
            paragraph_count += 1;
        }

        on_progress(file_index as u32 + 1, total);
    }

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let file = std::fs::File::create(output)
        .map_err(|error| format!("Could not create \"{output}\": {error}"))?;
    docx.build()
        .pack(file)
        .map_err(|error| format!("Could not write the Word document: {error:?}"))?;

    Ok(DocxMergeResult {
        output: output.to_string(),
        document_count: total,
        paragraph_count,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    /// Writes a `.docx` whose body is one paragraph per given line.
    fn make_docx(path: &std::path::Path, paragraphs: &[&str]) {
        let mut docx = Docx::new();
        for text in paragraphs {
            docx = docx.add_paragraph(Paragraph::new().add_run(Run::new().add_text(*text)));
        }
        let file = std::fs::File::create(path).unwrap();
        docx.build().pack(file).unwrap();
    }

    #[test]
    fn reads_paragraph_text_from_a_docx() {
        let path = temp_path("unitools_wordread.docx");
        make_docx(&path, &["Alpha", "Beta", "Gamma"]);

        let paragraphs = read_docx_paragraphs(path.to_str().unwrap()).unwrap();
        assert_eq!(paragraphs, vec!["Alpha", "Beta", "Gamma"]);
    }

    #[test]
    fn merges_paragraphs_from_every_document() {
        let a = temp_path("unitools_wordmerge_a.docx");
        let b = temp_path("unitools_wordmerge_b.docx");
        let output = temp_path("unitools_wordmerge_out.docx");
        make_docx(&a, &["A1", "A2"]);
        make_docx(&b, &["B1"]);

        let mut progress = 0u32;
        let result = merge_documents(
            &[a.to_string_lossy().into(), b.to_string_lossy().into()],
            output.to_str().unwrap(),
            |done, _| progress = done,
            || false,
        )
        .unwrap();

        assert_eq!(result.document_count, 2);
        // A1, A2, B1 — the page-break separator is not counted.
        assert_eq!(result.paragraph_count, 3);
        assert_eq!(progress, 2);

        // A .docx is a ZIP archive: verify the local-file-header magic bytes.
        let bytes = std::fs::read(&output).unwrap();
        assert_eq!(&bytes[0..2], b"PK");

        // The merged document must contain the text of both inputs.
        let merged = read_docx_paragraphs(output.to_str().unwrap()).unwrap();
        assert!(merged.iter().any(|paragraph| paragraph == "A1"));
        assert!(merged.iter().any(|paragraph| paragraph == "B1"));
    }

    #[test]
    fn rejects_empty_input() {
        let error = merge_documents(&[], "unused.docx", |_, _| {}, || false).unwrap_err();
        assert!(error.contains("at least one"));
    }

    #[test]
    fn rejects_a_non_docx_file() {
        let path = temp_path("unitools_notdocx.docx");
        std::fs::write(&path, b"this is not a zip").unwrap();

        let error = read_docx_paragraphs(path.to_str().unwrap()).unwrap_err();
        assert!(error.contains("not a valid .docx"));
    }

    #[test]
    fn cancellation_stops_before_writing() {
        let a = temp_path("unitools_wordmerge_cancel.docx");
        let output = temp_path("unitools_wordmerge_cancel_out.docx");
        let _ = std::fs::remove_file(&output);
        make_docx(&a, &["Only"]);

        let error = merge_documents(
            &[a.to_string_lossy().into()],
            output.to_str().unwrap(),
            |_, _| {},
            || true,
        )
        .unwrap_err();

        assert_eq!(error, CANCELLED);
        assert!(!output.exists());
    }
}
