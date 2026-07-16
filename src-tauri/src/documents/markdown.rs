//! Markdown ⇄ HTML conversion.
//!
//! Markdown → HTML uses `pulldown-cmark` (a CommonMark pull parser) with the
//! common GitHub-flavoured extensions enabled (tables, task lists, strikethrough,
//! footnotes) and wraps the rendered fragment in a minimal standalone HTML
//! document. HTML → Markdown uses `htmd` (a Turndown-inspired converter). Both
//! directions are single-file, report coarse progress and honour cancellation.

use super::TextResult;

const CANCELLED: &str = "Operation cancelled.";

/// Escapes the five characters that are significant in HTML text/attributes.
fn escape_html(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

/// Wraps a rendered HTML body fragment in a minimal, valid standalone document.
fn wrap_html_document(title: &str, body: &str) -> String {
    format!(
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n\
<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\
<title>{}</title>\n</head>\n<body>\n{}</body>\n</html>\n",
        escape_html(title),
        body
    )
}

/// Converts a Markdown file at `input` into a standalone HTML file at `output`.
pub fn markdown_to_html_file(
    input: &str,
    output: &str,
    title: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TextResult, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let markdown = std::fs::read_to_string(input)
        .map_err(|error| format!("Could not read \"{input}\": {error}"))?;

    let mut options = pulldown_cmark::Options::empty();
    options.insert(pulldown_cmark::Options::ENABLE_TABLES);
    options.insert(pulldown_cmark::Options::ENABLE_STRIKETHROUGH);
    options.insert(pulldown_cmark::Options::ENABLE_TASKLISTS);
    options.insert(pulldown_cmark::Options::ENABLE_FOOTNOTES);
    options.insert(pulldown_cmark::Options::ENABLE_SMART_PUNCTUATION);

    let parser = pulldown_cmark::Parser::new_ext(&markdown, options);
    let mut body = String::new();
    pulldown_cmark::html::push_html(&mut body, parser);

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let document = wrap_html_document(title, &body);
    std::fs::write(output, document.as_bytes())
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    on_progress(1, 1);
    Ok(TextResult {
        output: output.to_string(),
        char_count: document.chars().count() as u64,
    })
}

/// Converts an HTML file at `input` into a Markdown file at `output`.
pub fn html_to_markdown_file(
    input: &str,
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TextResult, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let html = std::fs::read_to_string(input)
        .map_err(|error| format!("Could not read \"{input}\": {error}"))?;

    let markdown =
        htmd::convert(&html).map_err(|error| format!("Could not convert the HTML: {error}"))?;

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    std::fs::write(output, markdown.as_bytes())
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    on_progress(1, 1);
    Ok(TextResult {
        output: output.to_string(),
        char_count: markdown.chars().count() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn markdown_renders_headings_and_emphasis() {
        let input = temp_path("unitools_md2html_in.md");
        let output = temp_path("unitools_md2html_out.html");
        std::fs::write(&input, "# Title\n\nSome **bold** text.\n").unwrap();

        let result = markdown_to_html_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "Doc",
            |_, _| {},
            || false,
        )
        .unwrap();

        assert!(result.char_count > 0);
        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("<!DOCTYPE html>"));
        assert!(written.contains("<h1>Title</h1>"));
        assert!(written.contains("<strong>bold</strong>"));
        assert!(written.contains("<title>Doc</title>"));
    }

    #[test]
    fn markdown_renders_tables() {
        let input = temp_path("unitools_md2html_tbl_in.md");
        let output = temp_path("unitools_md2html_tbl_out.html");
        std::fs::write(&input, "| a | b |\n|---|---|\n| 1 | 2 |\n").unwrap();

        markdown_to_html_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "T",
            |_, _| {},
            || false,
        )
        .unwrap();

        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("<table>"));
        assert!(written.contains("<td>1</td>"));
    }

    #[test]
    fn html_converts_back_to_markdown() {
        let input = temp_path("unitools_html2md_in.html");
        let output = temp_path("unitools_html2md_out.md");
        std::fs::write(&input, "<h1>Hello</h1><p>A <strong>bold</strong> line.</p>").unwrap();

        let result = html_to_markdown_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert!(result.char_count > 0);
        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("# Hello"));
        assert!(written.contains("**bold**"));
    }

    #[test]
    fn cancellation_stops_before_writing() {
        let input = temp_path("unitools_md_cancel_in.md");
        let output = temp_path("unitools_md_cancel_out.html");
        let _ = std::fs::remove_file(&output);
        std::fs::write(&input, "# Hi\n").unwrap();

        let error = markdown_to_html_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            "X",
            |_, _| {},
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
        assert!(!output.exists());
    }
}
