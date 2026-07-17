//! Tauri command layer for secret storage.
//!
//! The commands intentionally expose no way to read a secret's value back to the
//! frontend: it can store one, delete one, or ask whether one exists. The actual
//! value is only ever read inside Rust when a request is made to a backend.

/// Stores (or overwrites) the secret identified by `id`.
#[tauri::command]
pub fn secret_set(id: String, value: String) -> Result<(), String> {
    super::set_secret(&id, &value)
}

/// Reports whether a non-empty secret is stored for `id` — never its value.
#[tauri::command]
pub fn secret_has(id: String) -> Result<bool, String> {
    Ok(super::get_secret(&id)?
        .map(|value| !value.is_empty())
        .unwrap_or(false))
}

/// Deletes the secret for `id` (a missing secret is treated as success).
#[tauri::command]
pub fn secret_delete(id: String) -> Result<(), String> {
    super::delete_secret(&id)
}
