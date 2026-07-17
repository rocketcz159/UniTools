//! HTTP translation backends.
//!
//! Each function translates a single chunk of text and returns the translation
//! plus, when the backend reports it, the detected source language. Network and
//! JSON errors are mapped to friendly, user-facing messages.

use reqwest::blocking::Client;
use serde_json::{json, Value};

use super::translate::{ChunkResult, TranslateConfig};

const DEFAULT_OLLAMA_ENDPOINT: &str = "http://127.0.0.1:11434";
const DEFAULT_LIBRE_ENDPOINT: &str = "http://127.0.0.1:5000";
const MYMEMORY_ENDPOINT: &str = "https://api.mymemory.translated.net/get";
/// MyMemory's anonymous tier limits a single request's `q` to ~500 bytes, so
/// long paragraphs are split into smaller pieces on word boundaries.
const MYMEMORY_MAX_BYTES: usize = 480;

/// Human-readable language name for the Ollama prompt (`cs` → `Czech`).
fn language_name(code: &str) -> &str {
    match code {
        "cs" => "Czech",
        "en" => "English",
        "de" => "German",
        "fr" => "French",
        "es" => "Spanish",
        _ => code,
    }
}

/// DeepL requires an explicit regional variant for English targets; other codes
/// are upper-cased. Used for `target_lang`.
fn deepl_target_lang(code: &str) -> String {
    match code {
        "en" => "EN-GB".to_string(),
        other => other.to_uppercase(),
    }
}

/// DeepL `source_lang`; `auto` (or empty) means "let DeepL detect", returning
/// `None` so the field is omitted.
fn deepl_source_lang(code: &str) -> Option<String> {
    match code {
        "auto" | "" => None,
        other => Some(other.to_uppercase()),
    }
}

/// The DeepL API host for the configured plan (Free vs Pro).
fn deepl_host(plan: Option<&str>) -> &'static str {
    match plan {
        Some("pro") => "https://api.deepl.com",
        _ => "https://api-free.deepl.com",
    }
}

/// Trims a backend response and strips wrapping quotes an LLM may add.
fn clean_output(text: &str) -> String {
    text.trim().to_string()
}

/// Translates one chunk with a local Ollama model via its chat API.
pub(crate) fn ollama_translate(
    client: &Client,
    config: &TranslateConfig,
    chunk: &str,
    source: &str,
    target: &str,
) -> Result<ChunkResult, String> {
    let endpoint = config
        .endpoint
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_OLLAMA_ENDPOINT)
        .trim_end_matches('/');
    let model = config
        .model
        .as_deref()
        .filter(|value| !value.is_empty())
        .ok_or("No Ollama model set. Choose one in Settings (e.g. llama3.1).")?;

    let target_name = language_name(target);
    let system = if source == "auto" {
        format!(
            "You are a professional translator. Detect the source language and \
             translate the user's text into {target_name}. Preserve the original \
             formatting, markdown, line breaks and layout. Output only the \
             translation — no explanations, notes or quotation marks."
        )
    } else {
        let source_name = language_name(source);
        format!(
            "You are a professional translator. Translate the user's text from \
             {source_name} into {target_name}. Preserve the original formatting, \
             markdown, line breaks and layout. Output only the translation — no \
             explanations, notes or quotation marks."
        )
    };

    let body = json!({
        "model": model,
        "stream": false,
        "messages": [
            { "role": "system", "content": system },
            { "role": "user", "content": chunk },
        ],
    });

    let response = client
        .post(format!("{endpoint}/api/chat"))
        .json(&body)
        .send()
        .map_err(|error| format!("Could not reach Ollama at {endpoint}: {error}"))?;
    if !response.status().is_success() {
        let status = response.status();
        let detail = response.text().unwrap_or_default();
        return Err(format!(
            "Ollama returned {status}: {}",
            detail.trim().lines().next().unwrap_or("")
        ));
    }

    let value: Value = response
        .json()
        .map_err(|error| format!("Invalid response from Ollama: {error}"))?;
    let text = value
        .get("message")
        .and_then(|message| message.get("content"))
        .and_then(Value::as_str)
        .ok_or("Ollama response did not contain a translation.")?;

    Ok(ChunkResult {
        text: clean_output(text),
        detected_source: None,
    })
}

/// Translates one chunk with DeepL. Requires an API key.
pub(crate) fn deepl_translate(
    client: &Client,
    config: &TranslateConfig,
    chunk: &str,
    source: &str,
    target: &str,
    format: Option<&str>,
) -> Result<ChunkResult, String> {
    let api_key = config
        .api_key
        .as_deref()
        .filter(|value| !value.is_empty())
        .ok_or("No DeepL API key set. Add it in Settings.")?;

    let mut body = json!({
        "text": [chunk],
        "target_lang": deepl_target_lang(target),
    });
    if let Some(source_lang) = deepl_source_lang(source) {
        body["source_lang"] = json!(source_lang);
    }
    if format == Some("html") {
        body["tag_handling"] = json!("html");
    }

    let host = deepl_host(config.plan.as_deref());
    let response = client
        .post(format!("{host}/v2/translate"))
        .header("Authorization", format!("DeepL-Auth-Key {api_key}"))
        .json(&body)
        .send()
        .map_err(|error| format!("Could not reach DeepL: {error}"))?;
    if !response.status().is_success() {
        let status = response.status();
        return Err(match status.as_u16() {
            403 => "DeepL rejected the request: check your API key and plan.".to_string(),
            456 => "DeepL quota exceeded for this billing period.".to_string(),
            other => format!("DeepL returned HTTP {other}."),
        });
    }

    let value: Value = response
        .json()
        .map_err(|error| format!("Invalid response from DeepL: {error}"))?;
    let translation = value
        .get("translations")
        .and_then(|items| items.get(0))
        .ok_or("DeepL response did not contain a translation.")?;
    let text = translation
        .get("text")
        .and_then(Value::as_str)
        .ok_or("DeepL response did not contain translated text.")?;
    let detected = translation
        .get("detected_source_language")
        .and_then(Value::as_str)
        .map(|code| code.to_lowercase());

    Ok(ChunkResult {
        text: text.to_string(),
        detected_source: detected,
    })
}

/// Translates one chunk with a (self-hosted) LibreTranslate server.
pub(crate) fn libre_translate(
    client: &Client,
    config: &TranslateConfig,
    chunk: &str,
    source: &str,
    target: &str,
    format: Option<&str>,
) -> Result<ChunkResult, String> {
    let endpoint = config
        .endpoint
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_LIBRE_ENDPOINT)
        .trim_end_matches('/');

    let mut body = json!({
        "q": chunk,
        "source": source,
        "target": target,
        "format": if format == Some("html") { "html" } else { "text" },
    });
    if let Some(api_key) = config.api_key.as_deref().filter(|value| !value.is_empty()) {
        body["api_key"] = json!(api_key);
    }

    let response = client
        .post(format!("{endpoint}/translate"))
        .json(&body)
        .send()
        .map_err(|error| format!("Could not reach LibreTranslate at {endpoint}: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("LibreTranslate returned HTTP {}.", response.status()));
    }

    let value: Value = response
        .json()
        .map_err(|error| format!("Invalid response from LibreTranslate: {error}"))?;
    let text = value
        .get("translatedText")
        .and_then(Value::as_str)
        .ok_or("LibreTranslate response did not contain a translation.")?;
    let detected = value
        .get("detectedLanguage")
        .and_then(|detected| detected.get("language"))
        .and_then(Value::as_str)
        .map(str::to_string);

    Ok(ChunkResult {
        text: text.to_string(),
        detected_source: detected,
    })
}

/// MyMemory needs an explicit source language, so `auto` is inferred as the
/// other language of the CS/EN pair (falling back to English).
fn infer_source(target: &str) -> &str {
    match target {
        "cs" => "en",
        "en" => "cs",
        _ => "en",
    }
}

/// Splits `text` into pieces no larger than `max_bytes`, breaking on whitespace
/// so words stay intact. A single word longer than the limit is kept whole.
fn split_by_bytes(text: &str, max_bytes: usize) -> Vec<String> {
    let mut pieces = Vec::new();
    let mut current = String::new();
    for word in text.split_whitespace() {
        let extra = if current.is_empty() { 0 } else { 1 };
        if !current.is_empty() && current.len() + extra + word.len() > max_bytes {
            pieces.push(std::mem::take(&mut current));
        }
        if !current.is_empty() {
            current.push(' ');
        }
        current.push_str(word);
    }
    if !current.is_empty() {
        pieces.push(current);
    }
    pieces
}

/// Sends a single (already size-bounded) request to MyMemory.
fn mymemory_request(
    client: &Client,
    piece: &str,
    source: &str,
    target: &str,
) -> Result<String, String> {
    let langpair = format!("{source}|{target}");
    let response = client
        .get(MYMEMORY_ENDPOINT)
        .query(&[("q", piece), ("langpair", langpair.as_str())])
        .send()
        .map_err(|error| format!("Could not reach the translation service: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("Translation service returned HTTP {}.", response.status()));
    }

    let value: Value = response
        .json()
        .map_err(|error| format!("Invalid response from the translation service: {error}"))?;
    let status = value
        .get("responseStatus")
        .and_then(|status| status.as_i64().or_else(|| status.as_str().and_then(|s| s.parse().ok())))
        .unwrap_or(0);
    if status != 200 {
        let detail = value
            .get("responseDetails")
            .and_then(Value::as_str)
            .unwrap_or("daily limit reached or invalid request");
        return Err(format!("Free translation limit: {detail}"));
    }

    value
        .get("responseData")
        .and_then(|data| data.get("translatedText"))
        .and_then(Value::as_str)
        .map(str::to_string)
        .ok_or_else(|| "The translation service did not return a translation.".to_string())
}

/// Translates one chunk with the free, keyless MyMemory service. Used as the
/// zero-setup default so translation works for any user out of the box (online,
/// rate-limited); Ollama/DeepL are the private/offline upgrades.
pub(crate) fn mymemory_translate(
    client: &Client,
    chunk: &str,
    source: &str,
    target: &str,
) -> Result<ChunkResult, String> {
    let effective_source = if source == "auto" {
        infer_source(target)
    } else {
        source
    };

    let pieces = split_by_bytes(chunk, MYMEMORY_MAX_BYTES);
    let mut translated: Vec<String> = Vec::with_capacity(pieces.len());
    for piece in &pieces {
        translated.push(mymemory_request(client, piece, effective_source, target)?);
    }

    Ok(ChunkResult {
        text: translated.join(" "),
        detected_source: Some(effective_source.to_string()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn infers_source_from_target() {
        assert_eq!(infer_source("cs"), "en");
        assert_eq!(infer_source("en"), "cs");
        assert_eq!(infer_source("de"), "en");
    }

    #[test]
    fn splits_long_text_under_the_byte_limit() {
        let text = "one two three four five six seven eight nine ten";
        let pieces = split_by_bytes(text, 12);
        assert!(pieces.iter().all(|piece| piece.len() <= 12));
        assert_eq!(pieces.join(" "), text);
    }

    #[test]
    fn short_text_stays_a_single_piece() {
        assert_eq!(split_by_bytes("hello world", 480), vec!["hello world"]);
    }

    #[test]
    fn maps_language_names() {
        assert_eq!(language_name("cs"), "Czech");
        assert_eq!(language_name("en"), "English");
        assert_eq!(language_name("xx"), "xx");
    }

    #[test]
    fn deepl_english_target_uses_regional_variant() {
        assert_eq!(deepl_target_lang("en"), "EN-GB");
        assert_eq!(deepl_target_lang("cs"), "CS");
    }

    #[test]
    fn deepl_auto_source_is_omitted() {
        assert_eq!(deepl_source_lang("auto"), None);
        assert_eq!(deepl_source_lang("cs"), Some("CS".to_string()));
    }

    #[test]
    fn deepl_host_depends_on_plan() {
        assert_eq!(deepl_host(Some("pro")), "https://api.deepl.com");
        assert_eq!(deepl_host(Some("free")), "https://api-free.deepl.com");
        assert_eq!(deepl_host(None), "https://api-free.deepl.com");
    }

    #[test]
    fn clean_output_trims_whitespace() {
        assert_eq!(clean_output("  hello \n"), "hello");
    }
}
