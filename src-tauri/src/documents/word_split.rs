//! Word document split built on the shared `docx` reader/writer helpers.
//!
//! Splits one `.docx` into several by heading: every paragraph whose style is a
//! `Heading{N}` at or above the chosen level starts a new section document. Any
//! content before the first qualifying heading becomes a leading section. This
//! is a **text-level** split — styles, images, tables and exact formatting are
//! not preserved.

use std::path::Path;

use docx_rs::Docx;

use super::docx::{paragraph_from_text, read_docx_paragraphs, DocxParagraph};

const CANCELLED: &str = "Operation cancelled.";
const MAX_SLUG: usize = 40;

fn file_stem(path: &str) -> String {
    Path::new(path)
        .file_stem()
        .map(|stem| stem.to_string_lossy().into_owned())
        .unwrap_or_else(|| "document".to_string())
}

/// Turns heading text into a filename-safe slug (alphanumerics kept, runs of
/// other characters collapsed to single underscores, trimmed and truncated).
fn slugify(text: &str) -> String {
    let mut slug = String::new();
    let mut pending_separator = false;
    for character in text.chars() {
        if character.is_alphanumeric() {
            if pending_separator && !slug.is_empty() {
                slug.push('_');
            }
            pending_separator = false;
            for lowered in character.to_lowercase() {
                slug.push(lowered);
            }
        } else {
            pending_separator = true;
        }
    }
    slug.chars().take(MAX_SLUG).collect()
}

/// One output section: an optional title (the heading text) and its paragraphs.
struct Section {
    title: Option<String>,
    paragraphs: Vec<DocxParagraph>,
}

/// Groups paragraphs into sections at every heading at or above `heading_level`.
/// Returns the sections and how many qualifying headings were found.
fn group_into_sections(paragraphs: Vec<DocxParagraph>, heading_level: u8) -> (Vec<Section>, u32) {
    let mut sections: Vec<Section> = Vec::new();
    let mut current: Option<Section> = None;
    let mut heading_count = 0u32;

    for paragraph in paragraphs {
        let is_boundary = matches!(paragraph.heading_level, Some(level) if level <= heading_level);
        if is_boundary {
            heading_count += 1;
            if let Some(section) = current.take() {
                sections.push(section);
            }
            current = Some(Section {
                title: Some(paragraph.text.clone()),
                paragraphs: vec![paragraph],
            });
        } else {
            match current.as_mut() {
                Some(section) => section.paragraphs.push(paragraph),
                None => {
                    current = Some(Section {
                        title: None,
                        paragraphs: vec![paragraph],
                    });
                }
            }
        }
    }
    if let Some(section) = current.take() {
        sections.push(section);
    }

    (sections, heading_count)
}

/// Splits the `.docx` at `input` into one `.docx` per heading-delimited section,
/// written into `output_dir`. Returns the created paths. Reports progress per
/// section and removes any partial output on cancellation.
pub fn split_document_by_heading(
    input: &str,
    output_dir: &str,
    heading_level: u8,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<Vec<String>, String> {
    if heading_level < 1 {
        return Err("Heading level must be at least 1.".to_string());
    }

    let paragraphs = read_docx_paragraphs(input)?;
    let (sections, heading_count) = group_into_sections(paragraphs, heading_level);
    if heading_count == 0 {
        return Err(format!(
            "No headings at level {heading_level} or above were found to split on."
        ));
    }

    let stem = file_stem(input);
    let total = sections.len() as u32;
    let mut outputs: Vec<String> = Vec::with_capacity(sections.len());

    for (index, section) in sections.iter().enumerate() {
        if should_cancel() {
            for path in &outputs {
                let _ = std::fs::remove_file(path);
            }
            return Err(CANCELLED.to_string());
        }

        let slug = section
            .title
            .as_deref()
            .map(slugify)
            .filter(|slug| !slug.is_empty());
        let name = match slug {
            Some(slug) => format!("{stem}-{:02}-{slug}.docx", index + 1),
            None => format!("{stem}-{:02}.docx", index + 1),
        };

        let mut docx = Docx::new();
        for paragraph in &section.paragraphs {
            docx = docx.add_paragraph(paragraph_from_text(&paragraph.text));
        }

        let path = Path::new(output_dir).join(name);
        let file = std::fs::File::create(&path)
            .map_err(|error| format!("Could not create \"{}\": {error}", path.display()))?;
        docx.build()
            .pack(file)
            .map_err(|error| format!("Could not write \"{}\": {error:?}", path.display()))?;
        outputs.push(path.to_string_lossy().into_owned());

        on_progress(index as u32 + 1, total);
    }

    Ok(outputs)
}

#[cfg(test)]
mod tests {
    use super::super::docx::read_docx_paragraphs;
    use super::super::docx::test_support::{make_docx, make_styled_docx};
    use super::*;

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(name);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn splits_at_each_heading() {
        let dir = temp_dir("unitools_wordsplit_headings");
        let input = dir.join("in.docx");
        make_styled_docx(
            &input,
            &[
                ("Heading1", "First"),
                ("", "Body of first"),
                ("Heading1", "Second"),
                ("", "Body of second"),
            ],
        );

        let outputs = split_document_by_heading(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            1,
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(outputs.len(), 2);
        let first = read_docx_paragraphs(&outputs[0]).unwrap();
        assert!(first.iter().any(|p| p.text == "First"));
        assert!(first.iter().any(|p| p.text == "Body of first"));
        let second = read_docx_paragraphs(&outputs[1]).unwrap();
        assert!(second.iter().any(|p| p.text == "Second"));
    }

    #[test]
    fn keeps_leading_content_as_its_own_section() {
        let dir = temp_dir("unitools_wordsplit_leading");
        let input = dir.join("in.docx");
        make_styled_docx(
            &input,
            &[
                ("", "Intro paragraph"),
                ("Heading1", "Chapter"),
                ("", "Chapter body"),
            ],
        );

        let outputs = split_document_by_heading(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            1,
            |_, _| {},
            || false,
        )
        .unwrap();

        // Leading intro + one headed chapter = two sections.
        assert_eq!(outputs.len(), 2);
        let intro = read_docx_paragraphs(&outputs[0]).unwrap();
        assert!(intro.iter().any(|p| p.text == "Intro paragraph"));
    }

    #[test]
    fn errors_when_no_headings_present() {
        let dir = temp_dir("unitools_wordsplit_none");
        let input = dir.join("in.docx");
        make_docx(&input, &["Just", "plain", "text"]);

        let error = split_document_by_heading(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            1,
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("No headings"));
    }

    #[test]
    fn respects_the_chosen_heading_level() {
        let dir = temp_dir("unitools_wordsplit_level");
        let input = dir.join("in.docx");
        // Only a level-2 heading exists; splitting at level 1 must find none.
        make_styled_docx(&input, &[("Heading2", "Sub"), ("", "body")]);

        let error = split_document_by_heading(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            1,
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("No headings"));

        // At level 2 it splits into the single sub-section.
        let outputs = split_document_by_heading(
            input.to_str().unwrap(),
            dir.to_str().unwrap(),
            2,
            |_, _| {},
            || false,
        )
        .unwrap();
        assert_eq!(outputs.len(), 1);
    }

    #[test]
    fn slugify_makes_filename_safe_slugs() {
        assert_eq!(slugify("Hello, World!"), "hello_world");
        assert_eq!(slugify("  spaced  out  "), "spaced_out");
        assert_eq!(slugify("***"), "");
    }
}
