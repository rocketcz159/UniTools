//! OpenAI-compatible chat completions backend.
//!
//! A single protocol (`POST {endpoint}/chat/completions`) covers hosted OpenAI,
//! a local Ollama server (`http://127.0.0.1:11434/v1`), LM Studio and any other
//! OpenAI-compatible endpoint — the user chooses the endpoint, model and key in
//! Settings. The HTTP call lives in Rust so local servers dodge browser CORS
//! and API keys never reach the webview.

use reqwest::blocking::Client;
use serde_json::{json, Value};

use super::summarize::AiConfig;

const DEFAULT_ENDPOINT: &str = "https://api.openai.com/v1";

/// Sends a two-message (system + user) chat completion and returns the
/// assistant's reply text. Network and API errors map to friendly messages.
pub(crate) fn chat_completion(
    client: &Client,
    config: &AiConfig,
    system: &str,
    user: &str,
) -> Result<String, String> {
    let messages = vec![
        json!({ "role": "system", "content": system }),
        json!({ "role": "user", "content": user }),
    ];
    send_chat(client, config, messages)
}

/// Sends an arbitrary message list to the chat completions endpoint and returns
/// the assistant's reply text. Used by both summarization and chat-over-document.
pub(crate) fn send_chat(
    client: &Client,
    config: &AiConfig,
    messages: Vec<Value>,
) -> Result<String, String> {
    let endpoint = config
        .endpoint
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_ENDPOINT)
        .trim_end_matches('/');
    let model = config
        .model
        .as_deref()
        .filter(|value| !value.is_empty())
        .ok_or("No AI model set. Choose one in Settings (e.g. gpt-4o-mini).")?;

    let body = json!({
        "model": model,
        "stream": false,
        "messages": messages,
    });

    let mut request = client.post(format!("{endpoint}/chat/completions")).json(&body);
    if let Some(api_key) = config.api_key.as_deref().filter(|value| !value.is_empty()) {
        request = request.header("Authorization", format!("Bearer {api_key}"));
    }

    let response = request
        .send()
        .map_err(|error| format!("Could not reach the AI service at {endpoint}: {error}"))?;
    if !response.status().is_success() {
        let status = response.status();
        let detail = response.text().unwrap_or_default();
        return Err(format!(
            "AI service returned {status}: {}",
            detail.trim().lines().next().unwrap_or("")
        ));
    }

    let value: Value = response
        .json()
        .map_err(|error| format!("Invalid response from the AI service: {error}"))?;
    let text = value
        .get("choices")
        .and_then(|choices| choices.get(0))
        .and_then(|choice| choice.get("message"))
        .and_then(|message| message.get("content"))
        .and_then(Value::as_str)
        .ok_or("The AI service did not return any text.")?;

    Ok(text.trim().to_string())
}
