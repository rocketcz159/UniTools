//! CSV ⇄ JSON conversion built on the `csv` crate and `serde_json`.
//!
//! CSV → JSON treats the first row as headers and emits an array of objects
//! (all values kept as strings, so the conversion is lossless and predictable).
//! JSON → CSV expects an array of objects, writing the union of keys as columns;
//! non-string values are serialised compactly and missing keys become empty
//! cells. Both directions report per-record progress and honour cancellation.

use serde_json::{Map, Value};

/// Outcome of a conversion run.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertResult {
    /// Absolute path of the written file.
    pub output: String,
    /// Number of data records (rows / array items) converted.
    pub record_count: u64,
}

const CANCELLED: &str = "Operation cancelled.";

/// Converts a CSV file at `input` into a JSON array of objects at `output`.
pub fn csv_to_json_file(
    input: &str,
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<ConvertResult, String> {
    let mut reader = csv::ReaderBuilder::new()
        .has_headers(true)
        .from_path(input)
        .map_err(|error| format!("Could not open the CSV: {error}"))?;

    let headers: Vec<String> = reader
        .headers()
        .map_err(|error| format!("Could not read the CSV header: {error}"))?
        .iter()
        .map(|field| field.to_string())
        .collect();
    if headers.is_empty() {
        return Err("The CSV has no columns.".to_string());
    }

    let mut rows: Vec<Value> = Vec::new();
    for (index, record) in reader.records().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }
        let record =
            record.map_err(|error| format!("Could not read CSV row {}: {error}", index + 1))?;

        let mut object = Map::with_capacity(headers.len());
        for (column, header) in headers.iter().enumerate() {
            let cell = record.get(column).unwrap_or("");
            object.insert(header.clone(), Value::String(cell.to_string()));
        }
        rows.push(Value::Object(object));
    }

    let total = rows.len() as u32;
    on_progress(total, total.max(1));

    let json = serde_json::to_string_pretty(&Value::Array(rows))
        .map_err(|error| format!("Could not serialise JSON: {error}"))?;
    std::fs::write(output, json.as_bytes())
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    Ok(ConvertResult {
        output: output.to_string(),
        record_count: total as u64,
    })
}

/// Renders a JSON value as a single CSV cell: strings verbatim, `null` as empty,
/// and everything else (numbers, booleans, nested arrays/objects) as compact
/// JSON so no information is lost.
fn cell_value(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(text) => text.clone(),
        Value::Bool(flag) => flag.to_string(),
        Value::Number(number) => number.to_string(),
        other => other.to_string(),
    }
}

/// Converts a JSON array of objects at `input` into a CSV file at `output`.
pub fn json_to_csv_file(
    input: &str,
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<ConvertResult, String> {
    let raw = std::fs::read_to_string(input)
        .map_err(|error| format!("Could not read \"{input}\": {error}"))?;
    let parsed: Value =
        serde_json::from_str(&raw).map_err(|error| format!("Invalid JSON: {error}"))?;

    let items = match parsed {
        Value::Array(items) => items,
        _ => return Err("JSON → CSV expects a top-level array of objects.".to_string()),
    };

    // First pass: collect the union of keys in first-seen order for stable columns.
    let mut headers: Vec<String> = Vec::new();
    for item in &items {
        let object = item
            .as_object()
            .ok_or_else(|| "Every array item must be a JSON object.".to_string())?;
        for key in object.keys() {
            if !headers.iter().any(|existing| existing == key) {
                headers.push(key.clone());
            }
        }
    }
    if headers.is_empty() {
        return Err("The JSON objects have no fields to convert.".to_string());
    }

    let mut writer = csv::Writer::from_path(output)
        .map_err(|error| format!("Could not create \"{output}\": {error}"))?;
    writer
        .write_record(&headers)
        .map_err(|error| format!("Could not write the CSV header: {error}"))?;

    let total = items.len() as u32;
    for (index, item) in items.iter().enumerate() {
        if should_cancel() {
            drop(writer);
            let _ = std::fs::remove_file(output);
            return Err(CANCELLED.to_string());
        }
        let object = item.as_object().unwrap();
        let row: Vec<String> = headers
            .iter()
            .map(|header| object.get(header).map(cell_value).unwrap_or_default())
            .collect();
        writer
            .write_record(&row)
            .map_err(|error| format!("Could not write CSV row {}: {error}", index + 1))?;
        on_progress(index as u32 + 1, total.max(1));
    }

    writer
        .flush()
        .map_err(|error| format!("Could not finalise the CSV: {error}"))?;

    Ok(ConvertResult {
        output: output.to_string(),
        record_count: total as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    #[test]
    fn csv_to_json_maps_headers_to_objects() {
        let input = temp_path("unitools_c2j_in.csv");
        let output = temp_path("unitools_c2j_out.json");
        std::fs::write(&input, "name,age\nAlice,30\nBob,25\n").unwrap();

        let result = csv_to_json_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.record_count, 2);
        let parsed: Value =
            serde_json::from_str(&std::fs::read_to_string(&output).unwrap()).unwrap();
        assert_eq!(parsed[0]["name"], "Alice");
        assert_eq!(parsed[1]["age"], "25");
    }

    #[test]
    fn json_to_csv_unions_keys_and_fills_gaps() {
        let input = temp_path("unitools_j2c_in.json");
        let output = temp_path("unitools_j2c_out.csv");
        std::fs::write(
            &input,
            r#"[{"a":1,"b":"x"},{"a":2,"c":true}]"#,
        )
        .unwrap();

        let result = json_to_csv_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.record_count, 2);
        let written = std::fs::read_to_string(&output).unwrap();
        // Union of keys, first-seen order: a,b,c. Missing cells are empty.
        assert!(written.contains("a,b,c"));
        assert!(written.contains("1,x,"));
        assert!(written.contains("2,,true"));
    }

    #[test]
    fn round_trip_preserves_string_values() {
        let csv_in = temp_path("unitools_rt_in.csv");
        let json_mid = temp_path("unitools_rt_mid.json");
        let csv_out = temp_path("unitools_rt_out.csv");
        std::fs::write(&csv_in, "id,label\n1,hello\n2,world\n").unwrap();

        csv_to_json_file(
            csv_in.to_str().unwrap(),
            json_mid.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();
        json_to_csv_file(
            json_mid.to_str().unwrap(),
            csv_out.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        let written = std::fs::read_to_string(&csv_out).unwrap();
        assert!(written.contains("id,label"));
        assert!(written.contains("1,hello"));
        assert!(written.contains("2,world"));
    }

    #[test]
    fn json_to_csv_rejects_non_array() {
        let input = temp_path("unitools_j2c_bad.json");
        let output = temp_path("unitools_j2c_bad.csv");
        std::fs::write(&input, r#"{"a":1}"#).unwrap();

        let error = json_to_csv_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("array of objects"));
    }

    #[test]
    fn cancellation_stops_json_to_csv() {
        let input = temp_path("unitools_j2c_cancel.json");
        let output = temp_path("unitools_j2c_cancel.csv");
        let _ = std::fs::remove_file(&output);
        std::fs::write(&input, r#"[{"a":1},{"a":2}]"#).unwrap();

        let error = json_to_csv_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || true,
        )
        .unwrap_err();
        assert_eq!(error, CANCELLED);
        assert!(!output.exists());
    }
}
