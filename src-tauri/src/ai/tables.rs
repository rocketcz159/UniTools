//! Table extraction: pull tabular data out of free text into CSV.
//!
//! A single request asks the model to identify the table(s) in the text and
//! return RFC 4180 CSV. Model output is defensively de-fenced (some models wrap
//! CSV in a ```` ```csv ```` block despite instructions). Cancellation is
//! checked before the request; very large input is truncated on a char boundary.
//!
//! Tauri-free and unit-testable, mirroring the rest of the AI engine.

use reqwest::blocking::Client;
use serde::Serialize;

use super::backends;
use super::summarize::AiConfig;
use super::util::truncate_on_char_boundary;

const CANCELLED: &str = "Operation cancelled.";
/// Upper bound on input characters to stay within the context window.
const MAX_INPUT_CHARS: usize = 24000;

/// The extracted CSV.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TablesOutput {
    pub csv: String,
}

/// System prompt instructing the model to return clean CSV.
fn system_prompt() -> &'static str {
    "You extract tabular data from documents. Identify the table(s) in the \
     user's text and output them as CSV following RFC 4180: comma-separated, a \
     single header row, and fields containing commas, quotes or newlines wrapped \
     in double quotes (with internal quotes doubled). If there are several \
     distinct tables, separate them with one blank line. Output only raw CSV — \
     no explanations and no markdown code fences."
}

/// Removes a wrapping markdown code fence (```` ``` ```` or ```` ```csv ````)
/// if the model added one despite instructions.
fn strip_code_fences(text: &str) -> String {
    let trimmed = text.trim();
    let Some(after_open) = trimmed.strip_prefix("```") else {
        return trimmed.to_string();
    };
    // Drop the rest of the opening fence line (an optional language token).
    let body = after_open.splitn(2, '\n').nth(1).unwrap_or("");
    let body = body.trim_end();
    let body = body.strip_suffix("```").unwrap_or(body);
    body.trim().to_string()
}

/// Extracts tables from `text` as CSV using the configured backend.
pub fn extract_tables(
    client: &Client,
    config: &AiConfig,
    text: &str,
    should_cancel: impl Fn() -> bool,
) -> Result<TablesOutput, String> {
    if should_cancel() {
        return Err(CANCELLED.to_string());
    }
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("There is no text to extract tables from.".to_string());
    }

    let input = truncate_on_char_boundary(trimmed, MAX_INPUT_CHARS);
    let raw = backends::chat_completion(client, config, system_prompt(), input)?;

    Ok(TablesOutput {
        csv: strip_code_fences(&raw),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> AiConfig {
        AiConfig {
            provider: "openai".to_string(),
            endpoint: None,
            model: None,
            api_key: None,
        }
    }

    fn client() -> Client {
        Client::builder().build().unwrap()
    }

    #[test]
    fn empty_input_needs_no_backend() {
        let error =
            extract_tables(&client(), &config(), "   \n ", || false).unwrap_err();
        assert!(error.contains("no text"));
    }

    #[test]
    fn cancellation_stops_before_any_request() {
        let error =
            extract_tables(&client(), &config(), "Name Age\nAda 36", || true).unwrap_err();
        assert_eq!(error, CANCELLED);
    }

    #[test]
    fn strips_labelled_code_fence() {
        let fenced = "```csv\na,b\n1,2\n```";
        assert_eq!(strip_code_fences(fenced), "a,b\n1,2");
    }

    #[test]
    fn strips_bare_code_fence() {
        let fenced = "```\na,b\n1,2\n```";
        assert_eq!(strip_code_fences(fenced), "a,b\n1,2");
    }

    #[test]
    fn leaves_plain_csv_untouched() {
        assert_eq!(strip_code_fences("a,b\n1,2"), "a,b\n1,2");
    }
}
