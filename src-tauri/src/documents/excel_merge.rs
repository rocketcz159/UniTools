//! Excel workbook merge built on `calamine` (read) + `rust_xlsxwriter` (write).
//!
//! Every worksheet from every input workbook (`.xlsx` / `.xls` / `.ods`) is
//! copied into a single output `.xlsx`, one output sheet per input sheet. This
//! is a **value-level** merge: cell values (text, numbers, booleans, dates as
//! their serial value) are preserved, but styles, formulas, merged cells,
//! charts and images are not. Sheet names are sanitised to Excel's rules and
//! de-duplicated so nothing collides.

use calamine::{open_workbook_auto, Data, Reader};
use rust_xlsxwriter::Workbook;

const CANCELLED: &str = "Operation cancelled.";
const MAX_SHEET_NAME: usize = 31;

/// Outcome of a workbook merge.
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeResult {
    /// Absolute path of the written workbook.
    pub output: String,
    /// Number of worksheets written.
    pub sheet_count: u32,
    /// Total number of data rows copied across all sheets.
    pub row_count: u64,
}

/// Sanitises a desired worksheet name to Excel's rules (≤31 chars, none of
/// `[ ] : * ? / \`) and de-duplicates it against `used`, appending `_N` on
/// collision. The returned name is recorded in `used`.
fn unique_sheet_name(desired: &str, used: &mut Vec<String>) -> String {
    let cleaned: String = desired
        .chars()
        .map(|character| match character {
            '[' | ']' | ':' | '*' | '?' | '/' | '\\' => '_',
            other => other,
        })
        .collect();
    let mut base: String = cleaned.chars().take(MAX_SHEET_NAME).collect();
    if base.trim().is_empty() {
        base = "Sheet".to_string();
    }

    if !used.iter().any(|existing| existing == &base) {
        used.push(base.clone());
        return base;
    }

    for index in 2.. {
        let suffix = format!("_{index}");
        let trimmed: String = base
            .chars()
            .take(MAX_SHEET_NAME - suffix.len())
            .collect::<String>();
        let candidate = format!("{trimmed}{suffix}");
        if !used.iter().any(|existing| existing == &candidate) {
            used.push(candidate.clone());
            return candidate;
        }
    }
    unreachable!("an available suffixed sheet name always exists")
}

/// Merges every worksheet of every workbook in `inputs` into a single `.xlsx`
/// at `output`. Progress advances one step per input file; cancellation is
/// checked between files and sheets.
pub fn merge_workbooks(
    inputs: &[String],
    output: &str,
    mut on_progress: impl FnMut(u32, u32),
    should_cancel: impl Fn() -> bool,
) -> Result<MergeResult, String> {
    if inputs.is_empty() {
        return Err("Add at least one workbook to merge.".to_string());
    }

    let mut workbook = Workbook::new();
    let mut used_names: Vec<String> = Vec::new();
    let mut sheet_count = 0u32;
    let mut row_count = 0u64;
    let total = inputs.len() as u32;

    for (file_index, input) in inputs.iter().enumerate() {
        if should_cancel() {
            return Err(CANCELLED.to_string());
        }

        let mut source = open_workbook_auto(input)
            .map_err(|error| format!("Could not open \"{input}\": {error}"))?;
        let sheet_names = source.sheet_names().to_vec();

        for sheet_name in sheet_names {
            if should_cancel() {
                return Err(CANCELLED.to_string());
            }
            let range = source
                .worksheet_range(&sheet_name)
                .map_err(|error| format!("Could not read sheet \"{sheet_name}\": {error}"))?;

            let target_name = unique_sheet_name(&sheet_name, &mut used_names);
            let worksheet = workbook.add_worksheet();
            worksheet
                .set_name(&target_name)
                .map_err(|error| format!("Could not name sheet \"{target_name}\": {error}"))?;

            for (row_index, row) in range.rows().enumerate() {
                let row_number = row_index as u32;
                for (column_index, cell) in row.iter().enumerate() {
                    let column_number = column_index as u16;
                    write_cell(worksheet, row_number, column_number, cell)?;
                }
                row_count += 1;
            }
            sheet_count += 1;
        }

        on_progress(file_index as u32 + 1, total);
    }

    if should_cancel() {
        return Err(CANCELLED.to_string());
    }

    workbook
        .save(output)
        .map_err(|error| format!("Could not write \"{output}\": {error}"))?;

    Ok(MergeResult {
        output: output.to_string(),
        sheet_count,
        row_count,
    })
}

/// Writes a single calamine cell into the output worksheet, mapping each value
/// kind to the closest native Excel type.
fn write_cell(
    worksheet: &mut rust_xlsxwriter::Worksheet,
    row: u32,
    column: u16,
    cell: &Data,
) -> Result<(), String> {
    let outcome = match cell {
        Data::Empty => return Ok(()),
        Data::String(text) => worksheet.write_string(row, column, text),
        Data::Float(number) => worksheet.write_number(row, column, *number),
        Data::Int(number) => worksheet.write_number(row, column, *number as f64),
        Data::Bool(flag) => worksheet.write_boolean(row, column, *flag),
        Data::DateTime(value) => worksheet.write_number(row, column, value.as_f64()),
        Data::DateTimeIso(text) | Data::DurationIso(text) => {
            worksheet.write_string(row, column, text)
        }
        Data::Error(error) => worksheet.write_string(row, column, format!("{error:?}")),
    };
    outcome
        .map(|_| ())
        .map_err(|error| format!("Could not write cell: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_xlsxwriter::Workbook;

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(name)
    }

    /// Writes a one-sheet workbook whose cells are the given rows of strings.
    fn make_xlsx(path: &std::path::Path, sheet: &str, rows: &[&[&str]]) {
        let mut workbook = Workbook::new();
        let worksheet = workbook.add_worksheet();
        worksheet.set_name(sheet).unwrap();
        for (row_index, row) in rows.iter().enumerate() {
            for (column_index, value) in row.iter().enumerate() {
                worksheet
                    .write_string(row_index as u32, column_index as u16, *value)
                    .unwrap();
            }
        }
        workbook.save(path).unwrap();
    }

    #[test]
    fn merges_sheets_from_every_workbook() {
        let a = temp_path("unitools_xlsx_a.xlsx");
        let b = temp_path("unitools_xlsx_b.xlsx");
        let output = temp_path("unitools_xlsx_merged.xlsx");
        make_xlsx(&a, "Alpha", &[&["name", "age"], &["Alice", "30"]]);
        make_xlsx(&b, "Beta", &[&["city"], &["Prague"]]);

        let result = merge_workbooks(
            &[a.to_string_lossy().into(), b.to_string_lossy().into()],
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        assert_eq!(result.sheet_count, 2);
        // Alpha has 2 rows (header + Alice); Beta has 2 rows (header + Prague).
        assert_eq!(result.row_count, 4);

        let mut merged = open_workbook_auto(&output).unwrap();
        let names = merged.sheet_names().to_vec();
        assert!(names.contains(&"Alpha".to_string()));
        assert!(names.contains(&"Beta".to_string()));
        let alpha = merged.worksheet_range("Alpha").unwrap();
        assert_eq!(alpha.get((1, 0)), Some(&Data::String("Alice".to_string())));
    }

    #[test]
    fn deduplicates_colliding_sheet_names() {
        let a = temp_path("unitools_xlsx_dup_a.xlsx");
        let b = temp_path("unitools_xlsx_dup_b.xlsx");
        let output = temp_path("unitools_xlsx_dup_out.xlsx");
        make_xlsx(&a, "Sheet1", &[&["x"]]);
        make_xlsx(&b, "Sheet1", &[&["y"]]);

        merge_workbooks(
            &[a.to_string_lossy().into(), b.to_string_lossy().into()],
            output.to_str().unwrap(),
            |_, _| {},
            || false,
        )
        .unwrap();

        let merged = open_workbook_auto(&output).unwrap();
        let names = merged.sheet_names().to_vec();
        assert!(names.contains(&"Sheet1".to_string()));
        assert!(names.contains(&"Sheet1_2".to_string()));
    }

    #[test]
    fn unique_sheet_name_sanitises_and_suffixes() {
        let mut used = Vec::new();
        assert_eq!(unique_sheet_name("a/b:c", &mut used), "a_b_c");
        assert_eq!(unique_sheet_name("a/b:c", &mut used), "a_b_c_2");
        let long = "x".repeat(40);
        assert!(unique_sheet_name(&long, &mut used).chars().count() <= MAX_SHEET_NAME);
    }

    #[test]
    fn rejects_empty_input() {
        let error = merge_workbooks(&[], "unused.xlsx", |_, _| {}, || false).unwrap_err();
        assert!(error.contains("at least one"));
    }

    #[test]
    fn cancellation_stops_before_writing() {
        let a = temp_path("unitools_xlsx_cancel.xlsx");
        let output = temp_path("unitools_xlsx_cancel_out.xlsx");
        let _ = std::fs::remove_file(&output);
        make_xlsx(&a, "S", &[&["v"]]);

        let error = merge_workbooks(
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
