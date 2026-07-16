//! CSV ⇄ XML conversion built on the `csv` crate and `quick-xml`.
//!
//! The tool defines a simple, lossless XML shape so the conversion round-trips:
//!
//! ```xml
//! <?xml version="1.0" encoding="UTF-8"?>
//! <rows>
//!   <row>
//!     <field name="header">value</field>
//!     ...
//!   </row>
//! </rows>
//! ```
//!
//! CSV → XML treats the first row as headers and emits one `<row>` per record.
//! XML → CSV reads that same shape, taking the union of `field` names (in
//! first-seen order) as columns and filling missing cells with empty strings.
//! Both directions report per-record progress and honour cancellation.

use quick_xml::escape::unescape;
use quick_xml::events::{BytesDecl, BytesEnd, BytesStart, BytesText, Event};
use quick_xml::reader::Reader;
use quick_xml::writer::Writer;

use super::ConvertResult;

const CANCELLED: &str = "Operation cancelled.";

/// Converts a CSV file at `input` into the structured XML shape at `output`.
pub fn csv_to_xml_file(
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

    let records: Vec<csv::StringRecord> = reader
        .records()
        .collect::<Result<_, _>>()
        .map_err(|error| format!("Could not read the CSV rows: {error}"))?;

    let mut writer = Writer::new_with_indent(Vec::new(), b' ', 2);
    writer
        .write_event(Event::Decl(BytesDecl::new("1.0", Some("UTF-8"), None)))
        .map_err(|error| format!("Could not start the XML document: {error}"))?;
    writer
        .write_event(Event::Start(BytesStart::new("rows")))
        .map_err(|error| format!("Could not write the XML root: {error}"))?;

    let total = records.len() as u32;
    for (index, record) in records.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }
        writer
            .write_event(Event::Start(BytesStart::new("row")))
            .map_err(|error| format!("Could not write a row: {error}"))?;
        for (column, header) in headers.iter().enumerate() {
            let cell = record.get(column).unwrap_or("");
            let mut field = BytesStart::new("field");
            field.push_attribute(("name", header.as_str()));
            writer
                .write_event(Event::Start(field))
                .map_err(|error| format!("Could not write a field: {error}"))?;
            writer
                .write_event(Event::Text(BytesText::new(cell)))
                .map_err(|error| format!("Could not write a value: {error}"))?;
            writer
                .write_event(Event::End(BytesEnd::new("field")))
                .map_err(|error| format!("Could not close a field: {error}"))?;
        }
        writer
            .write_event(Event::End(BytesEnd::new("row")))
            .map_err(|error| format!("Could not close a row: {error}"))?;
        on_progress(index as u32 + 1, total.max(1));
    }

    writer
        .write_event(Event::End(BytesEnd::new("rows")))
        .map_err(|error| format!("Could not close the XML root: {error}"))?;

    let bytes = writer.into_inner();
    std::fs::write(output, &bytes)
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    Ok(ConvertResult {
        output: output.to_string(),
        record_count: total as u64,
    })
}

/// Parses the structured XML at `input` into rows of `(field name, value)` pairs.
fn parse_xml_rows(xml: &str) -> Result<Vec<Vec<(String, String)>>, String> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);

    let mut rows: Vec<Vec<(String, String)>> = Vec::new();
    let mut current_row: Option<Vec<(String, String)>> = None;
    let mut current_field: Option<String> = None;
    let mut current_value = String::new();

    loop {
        match reader.read_event() {
            Ok(Event::Start(element)) => match element.name().as_ref() {
                b"row" => current_row = Some(Vec::new()),
                b"field" => {
                    let name = element
                        .try_get_attribute("name")
                        .map_err(|error| format!("Invalid XML attribute: {error}"))?
                        .map(|attribute| {
                            let decoded = std::str::from_utf8(attribute.value.as_ref())
                                .map_err(|error| format!("Invalid attribute encoding: {error}"))?;
                            unescape(decoded)
                                .map(|value| value.into_owned())
                                .map_err(|error| format!("Invalid attribute value: {error}"))
                        })
                        .transpose()?
                        .unwrap_or_default();
                    current_field = Some(name);
                    current_value.clear();
                }
                _ => {}
            },
            Ok(Event::Text(text)) => {
                if current_field.is_some() {
                    let decoded = text
                        .decode()
                        .map_err(|error| format!("Invalid XML text encoding: {error}"))?;
                    let value = unescape(&decoded)
                        .map_err(|error| format!("Invalid XML text: {error}"))?;
                    current_value.push_str(&value);
                }
            }
            Ok(Event::End(element)) => match element.name().as_ref() {
                b"field" => {
                    if let (Some(row), Some(name)) = (current_row.as_mut(), current_field.take()) {
                        row.push((name, std::mem::take(&mut current_value)));
                    }
                }
                b"row" => {
                    if let Some(row) = current_row.take() {
                        rows.push(row);
                    }
                }
                _ => {}
            },
            Ok(Event::Eof) => break,
            Err(error) => return Err(format!("Could not parse the XML: {error}")),
            _ => {}
        }
    }

    Ok(rows)
}

/// Converts structured XML at `input` into a CSV file at `output`.
pub fn xml_to_csv_file(
    input: &str,
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<ConvertResult, String> {
    let xml = std::fs::read_to_string(input)
        .map_err(|error| format!("Could not read \"{input}\": {error}"))?;

    let rows = parse_xml_rows(&xml)?;
    if rows.is_empty() {
        return Err("No <row> elements were found in the XML.".to_string());
    }

    // Union of field names in first-seen order gives stable columns.
    let mut headers: Vec<String> = Vec::new();
    for row in &rows {
        for (name, _) in row {
            if !headers.iter().any(|existing| existing == name) {
                headers.push(name.clone());
            }
        }
    }
    if headers.is_empty() {
        return Err("The XML rows have no fields to convert.".to_string());
    }

    let mut writer = csv::Writer::from_path(output)
        .map_err(|error| format!("Could not create \"{output}\": {error}"))?;
    writer
        .write_record(&headers)
        .map_err(|error| format!("Could not write the CSV header: {error}"))?;

    let total = rows.len() as u32;
    for (index, row) in rows.iter().enumerate() {
        if should_cancel() {
            drop(writer);
            let _ = std::fs::remove_file(output);
            return Err(CANCELLED.to_string());
        }
        let cells: Vec<String> = headers
            .iter()
            .map(|header| {
                row.iter()
                    .find(|(name, _)| name == header)
                    .map(|(_, value)| value.clone())
                    .unwrap_or_default()
            })
            .collect();
        writer
            .write_record(&cells)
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
    fn csv_to_xml_emits_rows_and_fields() {
        let input = temp_path("unitools_c2x_in.csv");
        let output = temp_path("unitools_c2x_out.xml");
        std::fs::write(&input, "name,age\nAlice,30\nBob,25\n").unwrap();

        let result = csv_to_xml_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.record_count, 2);
        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("<rows>"));
        assert!(written.contains("<field name=\"name\">Alice</field>"));
        assert!(written.contains("<field name=\"age\">25</field>"));
    }

    #[test]
    fn csv_to_xml_escapes_special_characters() {
        let input = temp_path("unitools_c2x_esc_in.csv");
        let output = temp_path("unitools_c2x_esc_out.xml");
        std::fs::write(&input, "text\n\"a < b & c\"\n").unwrap();

        csv_to_xml_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("a &lt; b &amp; c"));
    }

    #[test]
    fn xml_to_csv_unions_fields_and_fills_gaps() {
        let input = temp_path("unitools_x2c_in.xml");
        let output = temp_path("unitools_x2c_out.csv");
        std::fs::write(
            &input,
            r#"<rows><row><field name="a">1</field><field name="b">x</field></row><row><field name="a">2</field><field name="c">y</field></row></rows>"#,
        )
        .unwrap();

        let result = xml_to_csv_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.record_count, 2);
        let written = std::fs::read_to_string(&output).unwrap();
        assert!(written.contains("a,b,c"));
        assert!(written.contains("1,x,"));
        assert!(written.contains("2,,y"));
    }

    #[test]
    fn round_trip_preserves_values() {
        let csv_in = temp_path("unitools_x_rt_in.csv");
        let xml_mid = temp_path("unitools_x_rt_mid.xml");
        let csv_out = temp_path("unitools_x_rt_out.csv");
        std::fs::write(&csv_in, "id,label\n1,hello\n2,world\n").unwrap();

        csv_to_xml_file(
            csv_in.to_str().unwrap(),
            xml_mid.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();
        xml_to_csv_file(
            xml_mid.to_str().unwrap(),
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
    fn xml_to_csv_rejects_empty() {
        let input = temp_path("unitools_x2c_empty.xml");
        let output = temp_path("unitools_x2c_empty.csv");
        std::fs::write(&input, "<rows></rows>").unwrap();

        let error = xml_to_csv_file(
            input.to_str().unwrap(),
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap_err();
        assert!(error.contains("No <row>"));
    }

    #[test]
    fn cancellation_stops_xml_to_csv() {
        let input = temp_path("unitools_x2c_cancel.xml");
        let output = temp_path("unitools_x2c_cancel.csv");
        let _ = std::fs::remove_file(&output);
        std::fs::write(
            &input,
            r#"<rows><row><field name="a">1</field></row></rows>"#,
        )
        .unwrap();

        let error = xml_to_csv_file(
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
