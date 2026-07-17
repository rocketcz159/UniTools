//! Shared Word (`.docx`) reading/writing helpers used by the merge and split
//! tools.
//!
//! Reading is **text-level**: a `.docx` is a ZIP whose `word/document.xml` holds
//! the body. Each `<w:p>` becomes one [`DocxParagraph`] — its `<w:t>` runs
//! concatenated (with `<w:tab/>`→tab and `<w:br/>`/`<w:cr/>`→newline), plus the
//! heading level parsed from its `<w:pStyle w:val="Heading{N}">` when present.
//! Styles, images, tables and exact formatting are not represented.

use std::io::Read;

use docx_rs::{BreakType, Paragraph, Run};
use quick_xml::events::Event;
use quick_xml::reader::Reader;

/// A single Word paragraph reduced to its text and (optional) heading level.
#[derive(Debug, Clone, PartialEq)]
pub struct DocxParagraph {
    /// Heading level (1-based) when the paragraph uses a `Heading{N}` style.
    pub heading_level: Option<u8>,
    /// The paragraph's concatenated run text.
    pub text: String,
}

/// Parses a `Heading{N}` paragraph-style id into its level. A bare `"Heading"`
/// maps to level 1; anything else is not a heading.
fn heading_level_from_style(style: &str) -> Option<u8> {
    let rest = style.strip_prefix("Heading").or_else(|| style.strip_prefix("heading"))?;
    if rest.is_empty() {
        return Some(1);
    }
    rest.parse::<u8>().ok().filter(|level| *level >= 1)
}

/// Reads the paragraphs of a `.docx` from its `word/document.xml`.
pub fn read_docx_paragraphs(path: &str) -> Result<Vec<DocxParagraph>, String> {
    let file =
        std::fs::File::open(path).map_err(|error| format!("Could not open \"{path}\": {error}"))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|error| format!("\"{path}\" is not a valid .docx file: {error}"))?;

    let mut document = archive
        .by_name("word/document.xml")
        .map_err(|_| format!("\"{path}\" is not a Word .docx file (missing word/document.xml)."))?;
    let mut xml = String::new();
    document
        .read_to_string(&mut xml)
        .map_err(|error| format!("Could not read \"{path}\": {error}"))?;

    let mut reader = Reader::from_str(&xml);
    reader.config_mut().trim_text(false);

    let mut paragraphs: Vec<DocxParagraph> = Vec::new();
    let mut current: Option<String> = None;
    let mut current_heading: Option<u8> = None;
    let mut in_text = false;

    // `<w:pStyle>` may arrive as a self-closing (Empty) or Start element.
    let capture_style = |element: &quick_xml::events::BytesStart, heading: &mut Option<u8>| {
        if element.name().as_ref() == b"w:pStyle" {
            if let Ok(Some(attribute)) = element.try_get_attribute("w:val") {
                if let Ok(value) = std::str::from_utf8(attribute.value.as_ref()) {
                    *heading = heading_level_from_style(value);
                }
            }
        }
    };

    loop {
        match reader.read_event() {
            Ok(Event::Start(element)) => match element.name().as_ref() {
                b"w:p" => {
                    current = Some(String::new());
                    current_heading = None;
                }
                b"w:t" => in_text = true,
                b"w:pStyle" => capture_style(&element, &mut current_heading),
                _ => {}
            },
            Ok(Event::Empty(element)) => {
                if element.name().as_ref() == b"w:pStyle" {
                    capture_style(&element, &mut current_heading);
                } else if let Some(buffer) = current.as_mut() {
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
                        let decoded = text.decode().map_err(|error| {
                            format!("Invalid text encoding in \"{path}\": {error}")
                        })?;
                        buffer.push_str(&decoded);
                    }
                }
            }
            Ok(Event::End(element)) => match element.name().as_ref() {
                b"w:t" => in_text = false,
                b"w:p" => {
                    if let Some(text) = current.take() {
                        paragraphs.push(DocxParagraph {
                            heading_level: current_heading.take(),
                            text,
                        });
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

/// Builds a Word paragraph from text. Newlines (from `<w:br/>`) become soft line
/// breaks inside the single paragraph.
pub fn paragraph_from_text(text: &str) -> Paragraph {
    if text.is_empty() {
        return Paragraph::new();
    }

    let mut run = Run::new();
    for (index, line) in text.split('\n').enumerate() {
        if index > 0 {
            run = run.add_break(BreakType::TextWrapping);
        }
        run = run.add_text(line);
    }
    Paragraph::new().add_run(run)
}

#[cfg(test)]
pub(crate) mod test_support {
    use docx_rs::{Docx, Paragraph, Run};

    /// Writes a `.docx` whose body is one plain paragraph per given line.
    pub fn make_docx(path: &std::path::Path, paragraphs: &[&str]) {
        let mut docx = Docx::new();
        for text in paragraphs {
            docx = docx.add_paragraph(Paragraph::new().add_run(Run::new().add_text(*text)));
        }
        let file = std::fs::File::create(path).unwrap();
        docx.build().pack(file).unwrap();
    }

    /// Writes a `.docx` from `(style_id, text)` pairs; an empty style id means a
    /// normal paragraph, otherwise the paragraph adopts that named style.
    pub fn make_styled_docx(path: &std::path::Path, paragraphs: &[(&str, &str)]) {
        let mut docx = Docx::new();
        for (style, text) in paragraphs {
            let mut paragraph = Paragraph::new().add_run(Run::new().add_text(*text));
            if !style.is_empty() {
                paragraph = paragraph.style(style);
            }
            docx = docx.add_paragraph(paragraph);
        }
        let file = std::fs::File::create(path).unwrap();
        docx.build().pack(file).unwrap();
    }
}

#[cfg(test)]
mod tests {
    use super::test_support::{make_docx, make_styled_docx};
    use super::*;

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn heading_level_parsing() {
        assert_eq!(heading_level_from_style("Heading1"), Some(1));
        assert_eq!(heading_level_from_style("Heading3"), Some(3));
        assert_eq!(heading_level_from_style("Heading"), Some(1));
        assert_eq!(heading_level_from_style("Normal"), None);
        assert_eq!(heading_level_from_style("Title"), None);
    }

    #[test]
    fn reads_paragraph_text() {
        let path = temp_path("unitools_docx_read.docx");
        make_docx(&path, &["Alpha", "Beta", "Gamma"]);

        let paragraphs = read_docx_paragraphs(path.to_str().unwrap()).unwrap();
        let texts: Vec<&str> = paragraphs.iter().map(|p| p.text.as_str()).collect();
        assert_eq!(texts, vec!["Alpha", "Beta", "Gamma"]);
        assert!(paragraphs.iter().all(|p| p.heading_level.is_none()));
    }

    #[test]
    fn reads_heading_levels() {
        let path = temp_path("unitools_docx_headings.docx");
        make_styled_docx(
            &path,
            &[
                ("Heading1", "Chapter"),
                ("", "Body text"),
                ("Heading2", "Section"),
            ],
        );

        let paragraphs = read_docx_paragraphs(path.to_str().unwrap()).unwrap();
        assert_eq!(paragraphs[0].heading_level, Some(1));
        assert_eq!(paragraphs[1].heading_level, None);
        assert_eq!(paragraphs[2].heading_level, Some(2));
    }

    #[test]
    fn rejects_a_non_docx_file() {
        let path = temp_path("unitools_docx_notzip.docx");
        std::fs::write(&path, b"this is not a zip").unwrap();

        let error = read_docx_paragraphs(path.to_str().unwrap()).unwrap_err();
        assert!(error.contains("not a valid .docx"));
    }

    #[test]
    fn builds_paragraph_from_text() {
        // An empty string yields an empty paragraph without panicking.
        let _ = paragraph_from_text("");
        let _ = paragraph_from_text("line one\nline two");
    }
}
