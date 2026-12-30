//! Stack'd Minimalist for Windows (and, prepared, the Mac): PRD 1.7.0 part G.
//!
//! The window shows the same files as the website and the iPhone app
//! (www/, built by scripts/build-www.mjs). This side adds only what a web
//! page cannot do safely by itself:
//!
//! - secure_get / secure_set / secure_remove: the account's session token,
//!   kept in Windows Credential Manager (the Mac's Keychain), decision 145.
//!   Reached from src/secure.js.
//! - auth_status / auth_ask: Windows Hello for the app lock, decision 155.
//!   Windows asks and answers yes or no. Reached from src/deviceauth.js.
//! - mic_ask_again: after a No to the microphone, the next press of Record
//!   asks again (a web view keeps the No, and has no address bar to undo it).
//! - one window: opening the app again brings the open window forward;
//! - the window keeps its size and place between runs;
//! - links to the privacy page and the terms open in the default browser
//!   (the opener plugin, limited to https in capabilities/default.json).
//!
//! Nothing here logs a value, and the app sends nothing by itself: every
//! request to the server comes from the page, as on the website.

use tauri::Manager;

/// Values are a token or a small JSON object; anything bigger is a mistake.
const MAX_VALUE_BYTES: usize = 16 * 1024;

/// The app's own fixed names only: short, plain characters.
fn checked_key(key: &str) -> Result<&str, String> {
    let ok = !key.is_empty()
        && key.len() <= 64
        && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_');
    if ok { Ok(key) } else { Err("A key is needed: up to 64 letters, digits, dots, dashes or underscores.".into()) }
}

/// One service name for every item, the app's own identifier: a test build
/// with another identifier never reaches the real app's session.
fn entry(app: &tauri::AppHandle, key: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(&app.config().identifier, checked_key(key)?).map_err(|_| "The credential store could not be opened.".to_string())
}

#[tauri::command]
fn secure_get(app: tauri::AppHandle, key: String) -> Result<Option<String>, String> {
    match entry(&app, &key)?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("The credential store could not be read.".into()),
    }
}

#[tauri::command]
fn secure_set(app: tauri::AppHandle, key: String, value: String) -> Result<(), String> {
    if value.len() > MAX_VALUE_BYTES {
        return Err("A text value of at most 16 KB is needed.".into());
    }
    entry(&app, &key)?.set_password(&value).map_err(|_| "The credential store could not be written.".to_string())
}

#[tauri::command]
fn secure_remove(app: tauri::AppHandle, key: String) -> Result<(), String> {
    match entry(&app, &key)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("The credential store could not be cleared.".into()),
    }
}

/// Windows Hello: a face, a finger or the PIN for Windows, asked by Windows
/// in its own window, in front of ours. Waiting for the person blocks, so
/// both calls run on a thread of their own.
#[cfg(windows)]
mod hello {
    use windows::core::{factory, Result, HSTRING};
    use windows::Security::Credentials::UI::{UserConsentVerificationResult as Answer, UserConsentVerifier, UserConsentVerifierAvailability as State};
    use windows::Win32::{Foundation::HWND, System::WinRT::IUserConsentVerifierInterop};
    use windows_future::IAsyncOperation;

    pub fn state() -> Result<State> {
        UserConsentVerifier::CheckAvailabilityAsync()?.join()
    }

    pub fn ready() -> bool {
        matches!(state(), Ok(State::Available | State::DeviceBusy))
    }

    /// "unavailable" only when Windows itself says there is nothing to ask
    /// with; anything unclear stays "cancelled", so a fault never opens the app.
    pub fn ask(window: isize, reason: &str) -> &'static str {
        if matches!(state(), Ok(State::DeviceNotPresent | State::NotConfiguredForUser | State::DisabledByPolicy)) {
            return "unavailable";
        }
        let answer = || -> Result<Answer> {
            let verifier = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()?;
            let asked: IAsyncOperation<Answer> = unsafe { verifier.RequestVerificationForWindowAsync(HWND(window as *mut _), &HSTRING::from(reason))? };
            asked.join()
        };
        if matches!(answer(), Ok(Answer::Verified)) { "ok" } else { "cancelled" }
    }
}

/// Is there something to unlock with on this PC?
#[tauri::command]
async fn auth_status() -> bool {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(hello::ready).await.unwrap_or(false);
    #[cfg(not(windows))]
    false
}

/// "ok" | "cancelled" | "unavailable"
#[tauri::command]
async fn auth_ask(window: tauri::WebviewWindow, reason: String) -> &'static str {
    #[cfg(windows)]
    {
        let reason: String = reason.chars().take(120).collect();
        let Ok(handle) = window.hwnd() else { return "cancelled" };
        let handle = handle.0 as isize;
        return tauri::async_runtime::spawn_blocking(move || hello::ask(handle, &reason)).await.unwrap_or("cancelled");
    }
    #[cfg(not(windows))]
    {
        let _ = (window, reason);
        "unavailable"
    }
}

/// Puts this app's own microphone permission back to "ask". It never allows
/// anything: only the person's answer to the next prompt does.
#[tauri::command]
fn mic_ask_again(window: tauri::WebviewWindow) {
    #[cfg(windows)]
    let _ = window.with_webview(|view| {
        use webview2_com::{Microsoft::Web::WebView2::Win32::*, SetPermissionStateCompletedHandler};
        use windows::core::{Interface, HSTRING};
        let forget = || -> windows::core::Result<()> {
            unsafe {
                let page: ICoreWebView2_13 = view.controller().CoreWebView2()?.cast()?;
                let profile: ICoreWebView2Profile4 = page.Profile()?.cast()?;
                profile.SetPermissionState(
                    COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
                    &HSTRING::from("https://tauri.localhost"),
                    COREWEBVIEW2_PERMISSION_STATE_DEFAULT,
                    &SetPermissionStateCompletedHandler::create(Box::new(|_| Ok(()))),
                )
            }
        };
        let _ = forget();
    });
    #[cfg(not(windows))]
    let _ = window;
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
        .invoke_handler(tauri::generate_handler![secure_get, secure_set, secure_remove, auth_status, auth_ask, mic_ask_again])
        .run(tauri::generate_context!())
        .expect("Stack'd Minimalist could not start");
}
