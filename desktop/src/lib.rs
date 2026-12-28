//! Stack'd Minimalist for Windows (and, prepared, the Mac): PRD 1.7.0 part G.
//!
//! The window shows the same files as the website and the iPhone app
//! (www/, built by scripts/build-www.mjs). This side adds only what a web
//! page cannot do safely by itself:
//!
//! - secure_get / secure_set / secure_remove: the account's session token
//!   and the app lock's PIN check, kept in Windows Credential Manager (the
//!   Mac's Keychain), decision 145. Reached from src/secure.js.
//! - one window: opening the app again brings the open window forward;
//! - the window keeps its size and place between runs;
//! - links to the privacy page and the terms open in the default browser
//!   (the opener plugin, limited to https in capabilities/default.json).
//!
//! Nothing here logs a value, and the app sends nothing by itself: every
//! request to the server comes from the page, as on the website.

use tauri::Manager;

/// One service name for every item; each key is one credential under it.
const SERVICE: &str = "com.eugeniocalva.stackd.desktop";
/// Values are a token or a small JSON object; anything bigger is a mistake.
const MAX_VALUE_BYTES: usize = 16 * 1024;

/// The app's own fixed names only: short, plain characters.
fn checked_key(key: &str) -> Result<&str, String> {
    let ok = !key.is_empty()
        && key.len() <= 64
        && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_');
    if ok { Ok(key) } else { Err("A key is needed: up to 64 letters, digits, dots, dashes or underscores.".into()) }
}

fn entry(key: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, checked_key(key)?).map_err(|_| "The credential store could not be opened.".to_string())
}

#[tauri::command]
fn secure_get(key: String) -> Result<Option<String>, String> {
    match entry(&key)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("The credential store could not be read.".into()),
    }
}

#[tauri::command]
fn secure_set(key: String, value: String) -> Result<(), String> {
    if value.len() > MAX_VALUE_BYTES {
        return Err("A text value of at most 16 KB is needed.".into());
    }
    entry(&key)?.set_password(&value).map_err(|_| "The credential store could not be written.".to_string())
}

#[tauri::command]
fn secure_remove(key: String) -> Result<(), String> {
    match entry(&key)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("The credential store could not be cleared.".into()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // first, so a second start is caught before anything else opens
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![secure_get, secure_set, secure_remove])
        .run(tauri::generate_context!())
        .expect("Stack'd Minimalist could not start");
}
