//! Word document merge built on the shared `docx` reader/writer helpers.
//!
//! Every input `.docx` is concatenated into a single output `.docx`, separated
//! by page breaks. This is a **text-level** merge: it reads each document's
//! paragraph text and re-emits one Word paragraph per source paragraph. Styles,
//! images, tables, headers/footers and exact formatting are not preserved.
//!
//! `.docx` is the only supported input (the modern Open XML format). Legacy
//! binary `.doc` files are not readable here.

use docx_rs::{BreakType, Docx, Paragraph, Run};

use super::docx::{paragraph_from_text, read_docx_paragraphs};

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

        for paragraph in &paragraphs {
            docx = docx.add_paragraph(paragraph_from_text(&paragraph.text));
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
    use super::super::docx::read_docx_paragraphs;
    use super::super::docx::test_support::make_docx;
    use super::*;

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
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
        assert!(merged.iter().any(|paragraph| paragraph.text == "A1"));
        assert!(merged.iter().any(|paragraph| paragraph.text == "B1"));
    }

    #[test]
    fn rejects_empty_input() {
        let error = merge_documents(&[], "unused.docx", |_, _| {}, || false).unwrap_err();
        assert!(error.contains("at least one"));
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
