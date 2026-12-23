mod commands;
mod code_workspace;
mod code_git;
mod db;
mod error;
mod print;

use error::AppError;
use tauri::{Emitter, Manager};
use tauri_plugin_fs::FsExt;

/// Application entry point invoked from `main.rs`. Wires together the
/// Tauri plugins (filesystem, dialog, key-value store, single-instance)
/// and exposes the Rust command surface consumed by the React frontend via
/// `invoke()`.
///
/// `.ldp` files delivered by the OS (double-click on an associated document,
/// or a second launch while the app is running) are captured here and
/// forwarded to the main window via the `linkdit://open-file` event plus a
/// `take_pending_open_path` command that the frontend polls on startup.
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            // Windows starts a second process for a custom URL. The
            // single-instance plugin forwards its argv here, so explicitly
            // hand OAuth URLs to the already-running frontend as well.
            if let Some(url) = commands::extract_auth_callback(&argv) {
                if let Ok(mut pending) = commands::PENDING_AUTH_CALLBACK.lock() {
                    *pending = Some(url.clone());
                }
                let _ = app.emit("typodocs://oauth-callback", url);
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_focus();
                }
                return;
            }

            if let Some(path) = commands::extract_open_path(&argv) {
                // Scope only the exact file delivered by the OS.
                let _ = app.fs_scope().allow_file(&path);
                if let Ok(mut pending) = commands::PENDING_OPEN_PATH.lock() {
                    *pending = Some(path.clone());
                }
                let _ = app.emit("linkdit://open-file", path);
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_focus();
                }
            }
        }))
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            db::init(app.handle()).map_err(|e| e.to_string())?;

            // Re-authorize only files the user previously opened through the
            // native file picker. The filesystem plugin's runtime scopes reset
            // on restart, so restore these exact paths from the local recent list.
            {
                let db = app.state::<db::Db>();
                let conn = db.0.lock().map_err(|e| e.to_string())?;
                let mut statement = conn
                    .prepare("SELECT path FROM recent_files")
                    .map_err(|e| e.to_string())?;
                let rows = statement
                    .query_map([], |row| row.get::<_, String>(0))
                    .map_err(|e| e.to_string())?;
                for row in rows {
                    let path = row.map_err(|e| e.to_string())?;
                    if std::path::Path::new(&path).is_file() {
                        let _ = app.fs_scope().allow_file(&path);
                    }
                }
            }

            // In Windows development builds, the OS does not automatically
            // associate custom URL schemes with the unpackaged dev executable.
            // Register the configured typodocs:// scheme so OAuth can return
            // from the system browser to this running desktop app.
            #[cfg(all(debug_assertions, windows))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                app.deep_link().register_all().map_err(|e| e.to_string())?;
                let registered = app.deep_link().is_registered("typodocs").map_err(|e| e.to_string())?;
                eprintln!("TypoDocs deep-link registration: {registered}");
            }

            let args = std::env::args().collect::<Vec<_>>();
            if let Some(url) = commands::extract_auth_callback(&args) {
                if let Ok(mut pending) = commands::PENDING_AUTH_CALLBACK.lock() {
                    *pending = Some(url);
                }
            }
            if let Some(path) = commands::extract_open_path(&args) {
                // File-association launches are an explicit OS handoff; scope
                // that single document before the frontend opens it.
                if std::path::Path::new(&path).is_file() {
                    let _ = app.fs_scope().allow_file(&path);
                }
                if let Ok(mut pending) = commands::PENDING_OPEN_PATH.lock() {
                    *pending = Some(path);
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::open_document,
            commands::save_document,
            commands::list_recent_files,
            commands::app_version,
            code_workspace::code_workspace_read_tree,
            code_workspace::code_workspace_read_file,
            code_workspace::code_workspace_write_file,
            code_workspace::code_workspace_create_entry,
            code_workspace::code_workspace_rename_entry,
            code_workspace::code_workspace_delete_entry,
            code_workspace::code_workspace_search,
            code_git::code_git_status,
            code_git::code_git_init,
            code_git::code_git_stage_all,
            code_git::code_git_commit,
            code_git::code_git_pull,
            code_git::code_git_push,
            code_git::code_git_checkout,
            code_git::code_git_create_branch,
            code_git::code_git_list_branches,
            commands::take_pending_open_path,
            commands::take_pending_auth_callback,
            print::list_printers,
            print::printer_capabilities,
            print::open_printer_properties,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LinkDit Pad");
}

pub type AppResult<T> = Result<T, AppError>;