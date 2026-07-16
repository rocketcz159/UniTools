//! Plain-text cleanup utilities.
//!
//! A single pass over a UTF-8 text file that can normalise line endings, strip a
//! leading byte-order mark, trim trailing whitespace, expand tabs to spaces and
//! guarantee a final newline. The transform is deterministic and works on an
//! in-memory copy, so the source is only touched when the output path matches.

use super::TextResult;

const CANCELLED: &str = "Operation cancelled.";

/// Target line-ending style for the cleaned file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LineEnding {
    /// Unix `\n`.
    Lf,
    /// Windows `\r\n`.
    Crlf,
    /// Classic Mac `\r`.
    Cr,
}

impl LineEnding {
    fn as_str(self) -> &'static str {
        match self {
            LineEnding::Lf => "\n",
            LineEnding::Crlf => "\r\n",
            LineEnding::Cr => "\r",
        }
    }
}

/// Which cleanups to apply, mirrored from the frontend (camelCase) payload.
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextTransformOptions {
    /// Line-ending style every line is joined with.
    pub line_ending: LineEnding,
    /// Remove spaces and tabs at the end of each line.
    pub trim_trailing_whitespace: bool,
    /// Ensure the file ends with exactly one trailing newline.
    pub ensure_final_newline: bool,
    /// Drop a leading UTF-8 byte-order mark if present.
    pub strip_bom: bool,
    /// When set, replace each tab with this many spaces.
    pub tabs_to_spaces: Option<u8>,
}

/// Applies the requested cleanups to `content`, returning the rewritten text.
fn transform(content: &str, options: &TextTransformOptions) -> String {
    let mut body = content;
    if options.strip_bom {
        body = body.strip_prefix('\u{feff}').unwrap_or(body);
    }

    // Collapse every line-ending variant to `\n` so lines can be processed uniformly.
    let normalised = body.replace("\r\n", "\n").replace('\r', "\n");
    let tab_replacement = options.tabs_to_spaces.map(|width| " ".repeat(width as usize));

    let lines: Vec<String> = normalised
        .split('\n')
        .map(|line| {
            let mut result = match &tab_replacement {
                Some(spaces) => line.replace('\t', spaces),
                None => line.to_string(),
            };
            if options.trim_trailing_whitespace {
                let trimmed_len = result.trim_end_matches([' ', '\t']).len();
                result.truncate(trimmed_len);
            }
            result
        })
        .collect();

    let eol = options.line_ending.as_str();
    let mut joined = lines.join(eol);

    if options.ensure_final_newline && !joined.is_empty() && !joined.ends_with(eol) {
        joined.push_str(eol);
    }
    joined
}

/// Cleans a text file at `input`, writing the result to `output`.
pub fn transform_text_file(
    input: &str,
    output: &str,
    options: &TextTransformOptions,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<TextResult, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    let content = std::fs::read_to_string(input)
        .map_err(|error| format!("Could not read \"{input}\": {error}"))?;

    let cleaned = transform(&content, options);

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    std::fs::write(output, cleaned.as_bytes())
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    on_progress(1, 1);
    Ok(TextResult {
        output: output.to_string(),
        char_count: cleaned.chars().count() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn options() -> TextTransformOptions {
        TextTransformOptions {
            line_ending: LineEnding::Lf,
            trim_trailing_whitespace: false,
            ensure_final_newline: false,
            strip_bom: false,
            tabs_to_spaces: None,
        }
    }

    #[test]
    fn normalises_crlf_to_lf() {
        let opts = options();
        assert_eq!(transform("a\r\nb\r\n", &opts), "a\nb\n");
    }

    #[test]
    fn converts_to_crlf() {
        let mut opts = options();
        opts.line_ending = LineEnding::Crlf;
        assert_eq!(transform("a\nb", &opts), "a\r\nb");
    }

    #[test]
    fn trims_trailing_whitespace() {
        let mut opts = options();
        opts.trim_trailing_whitespace = true;
        assert_eq!(transform("a   \nb\t\n", &opts), "a\nb\n");
    }

    #[test]
    fn expands_tabs_to_spaces() {
        let mut opts = options();
        opts.tabs_to_spaces = Some(2);
        assert_eq!(transform("\tx", &opts), "  x");
    }

    #[test]
    fn strips_bom_and_adds_final_newline() {
        let mut opts = options();
        opts.strip_bom = true;
        opts.ensure_final_newline = true;
        assert_eq!(transform("\u{feff}hello", &opts), "hello\n");
    }

    #[test]
    fn transform_file_round_trip() {
        let input = std::env::temp_dir().join("unitools_txt_in.txt");
        let output = std::env::temp_dir().join("unitools_txt_out.txt");
        std::fs::write(&input, "a  \r\nb\t\r\n").unwrap();

        let mut opts = options();
        opts.trim_trailing_whitespace = true;
        opts.ensure_final_newline = true;

        let result = transform_text_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            &opts,
            |_, _| {},
            || false,
        )
        .unwrap();

        assert!(result.char_count > 0);
        assert_eq!(std::fs::read_to_string(&output).unwrap(), "a\nb\n");
    }
}
