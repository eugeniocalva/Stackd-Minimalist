//! What only the Mac app needs (PRD 1.7.0 part I, decision 182):
//!
//! - Touch ID, or the Mac's own password, for the app lock;
//! - the Mac's own Save window (its web view has none for a page to open);
//! - closing the window keeps the app in the Dock, as Mac apps do: the Dock,
//!   or Window > Main Window, brings it back, and Cmd+Q quits.
//!
//! macOS itself lets an app run only once, and itself asks for the
//! microphone, so neither is here.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;

use block2::RcBlock;
use objc2::runtime::Bool;
use objc2::MainThreadMarker;
use objc2_app_kit::{NSModalResponse, NSModalResponseOK, NSSavePanel, NSWindow, NSWindowDidExitFullScreenNotification};
use objc2_foundation::{NSError, NSNotification, NSNotificationCenter, NSString};
use objc2_local_authentication::{LABiometryType, LAContext, LAError, LAPolicy};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, WINDOW_SUBMENU_ID};
use tauri::{Builder, Manager, RunEvent, WebviewWindow, WindowEvent, Wry};

/// Touch ID, with the Mac's password as the way round it: the same rule as
/// the iPhone's (plugins/device-auth), so a finger that is not read never
/// shuts anybody out.
const OWNER: LAPolicy = LAPolicy::DeviceOwnerAuthentication;

/// "touch" | "password", or None when this Mac has nothing to ask with.
pub fn kind() -> Option<&'static str> {
    let context = unsafe { LAContext::new() };
    unsafe { context.canEvaluatePolicy_error(OWNER) }.ok()?;
    // biometryType is known only after asking about biometrics
    let finger = unsafe { context.canEvaluatePolicy_error(LAPolicy::DeviceOwnerAuthenticationWithBiometrics) }.is_ok()
        && unsafe { context.biometryType() } == LABiometryType::TouchID;
    Some(if finger { "touch" } else { "password" })
}

/// Waits for the person, so it runs on a thread of its own. "unavailable" only
/// when the Mac has no password at all; anything unclear stays "cancelled", so
/// a fault never opens the app.
pub fn ask(reason: &str) -> &'static str {
    let context = unsafe { LAContext::new() };
    if let Err(problem) = unsafe { context.canEvaluatePolicy_error(OWNER) } {
        return if problem.code() == LAError::PasscodeNotSet.0 { "unavailable" } else { "cancelled" };
    }
    let (answer, answered) = mpsc::channel();
    let reply = RcBlock::new(move |ok: Bool, _: *mut NSError| {
        let _ = answer.send(ok.as_bool());
    });
    let reason = if reason.is_empty() { "unlock the app" } else { reason }; // macOS refuses an empty one
    unsafe { context.evaluatePolicy_localizedReason_reply(OWNER, &NSString::from_str(reason), &reply) };
    if answered.recv().unwrap_or(false) { "ok" } else { "cancelled" }
}

/// Asks where to save, then writes the file there. Ok(false): the person
/// closed the Save window. The sandbox lets the app write only to the place
/// that was chosen. Waits for the person, so it runs on a thread of its own.
pub fn save(window: &WebviewWindow, name: &str, bytes: &[u8]) -> Result<bool, String> {
    const NO_WINDOW: &str = "The Save window could not be opened.";
    let name: String = name.chars().filter(|c| !c.is_control() && !matches!(c, '/' | ':')).take(200).collect();
    let (chosen, answered) = mpsc::channel::<Option<PathBuf>>();
    let owner = window.clone();
    window
        .run_on_main_thread(move || {
            // on any early return `chosen` is dropped, and the wait below ends
            let (Some(main), Ok(handle)) = (MainThreadMarker::new(), owner.ns_window()) else { return };
            let panel = NSSavePanel::savePanel(main);
            panel.setNameFieldStringValue(&NSString::from_str(&name));
            let asked = panel.clone();
            let done = RcBlock::new(move |answer: NSModalResponse| {
                let place = if answer == NSModalResponseOK { asked.URL().and_then(|url| url.path()) } else { None };
                let _ = chosen.send(place.map(|path| PathBuf::from(path.to_string())));
            });
            // the window outlives this call: `owner` holds it
            let handle: &NSWindow = unsafe { &*handle.cast::<NSWindow>() };
            panel.beginSheetModalForWindow_completionHandler(handle, &done);
        })
        .map_err(|_| NO_WINDOW.to_string())?;
    match answered.recv() {
        Ok(Some(place)) => std::fs::write(place, bytes).map(|()| true).map_err(|_| "The file could not be written.".to_string()),
        Ok(None) => Ok(false),
        Err(_) => Err(NO_WINDOW.into()),
    }
}

/// Set while a full-screen window that was closed is still leaving full screen.
static CLOSING: AtomicBool = AtomicBool::new(false);
const MAIN_WINDOW: &str = "main-window";

/// The Dock, the menus and the red button.
pub fn ways(app: Builder<Wry>) -> Builder<Wry> {
    app.menu(|app| {
        let menu = Menu::default(app)?;
        // Apple asks for a menu way back to a closed window, besides the Dock
        if let Some(window) = menu.get(WINDOW_SUBMENU_ID).as_ref().and_then(|item| item.as_submenu()) {
            window.append_items(&[
                &PredefinedMenuItem::separator(app)?,
                &MenuItem::with_id(app, MAIN_WINDOW, "Main Window", true, Some("CmdOrCtrl+0"))?,
            ])?;
        }
        Ok(menu)
    })
    .on_menu_event(|app, event| {
        if event.id() == MAIN_WINDOW {
            crate::bring_back(app);
        }
    })
    .on_window_event(|window, event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            // hidden while in full screen, it would leave an empty black screen behind
            if window.is_fullscreen().unwrap_or(false) {
                CLOSING.store(true, Ordering::Relaxed);
                let _ = window.set_fullscreen(false);
            } else {
                let _ = window.hide();
            }
        }
    })
    .setup(|app| {
        // Tauri says "not full screen" as soon as leaving starts; macOS says when it has ended
        let handle = app.handle().clone();
        let left = RcBlock::new(move |_: std::ptr::NonNull<NSNotification>| {
            if CLOSING.swap(false, Ordering::Relaxed) {
                if let Some(window) = handle.get_webview_window("main") {
                    let _ = window.hide();
                }
            }
        });
        let observer = unsafe {
            NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(Some(NSWindowDidExitFullScreenNotification), None, None, &left)
        };
        std::mem::forget(observer); // for as long as the app runs
        Ok(())
    })
}

/// A click on the Dock icon while no window is open.
pub fn on_event(app: &tauri::AppHandle, event: &RunEvent) {
    if let RunEvent::Reopen { has_visible_windows: false, .. } = event {
        crate::bring_back(app);
    }
}
