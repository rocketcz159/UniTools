//! Tauri command wrappers for self-update.

use super::UpdateInfo;

/// Progress channel the download reports on (percent complete, 0–100).
#[cfg(desktop)]
const PROGRESS_CHANNEL: &str = "update:progress";

/// Checks the configured update endpoint for a newer signed release.
///
/// Returns `Ok(None)` when the app is already up to date. Any transport or
/// configuration problem surfaces as an `Err(String)` the UI can display.
#[tauri::command]
pub async fn update_check(app: tauri::AppHandle) -> Result<Option<UpdateInfo>, String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_updater::UpdaterExt;

        let updater = app.updater().map_err(|e| e.to_string())?;
        let update = updater.check().await.map_err(|e| e.to_string())?;
        Ok(update.map(|u| UpdateInfo {
            version: u.version.clone(),
            current_version: u.current_version.clone(),
            notes: u.body.clone(),
        }))
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        Err("Updates are not supported on this platform.".into())
    }
}

/// Downloads, verifies and installs the pending update, then restarts the app.
///
/// Download progress is emitted on the `update:progress` channel as a percentage
/// (`done` out of `100`). On success the app relaunches into the new version and
/// this call never returns.
#[tauri::command]
pub async fn update_install(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_updater::UpdaterExt;

        let updater = app.updater().map_err(|e| e.to_string())?;
        let update = updater
            .check()
            .await
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "No update is available.".to_string())?;

        let mut downloaded: u64 = 0;
        let progress_app = app.clone();
        update
            .download_and_install(
                move |chunk_length, content_length| {
                    downloaded = downloaded.saturating_add(chunk_length as u64);
                    let percent = match content_length {
                        Some(total) if total > 0 => {
                            ((downloaded.min(total) * 100) / total) as u32
                        }
                        _ => 0,
                    };
                    crate::jobs::emit_progress(
                        &progress_app,
                        PROGRESS_CHANNEL,
                        "update",
                        percent,
                        100,
                    );
                },
                || {},
            )
            .await
            .map_err(|e| e.to_string())?;

        // Relaunch into the freshly installed version. Never returns.
        app.restart()
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        Err("Updates are not supported on this platform.".into())
    }
}
