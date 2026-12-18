//! What shows on top of every app while a Bot is asked to do something from
//! anywhere: the Bot itself and what it points at (a click-through window over
//! one display), and a small pill with its words, its questions and Stop.
//! Both are panels that never take the focus from the app in use, and so is the
//! pill of a meeting being recorded.

use serde::Serialize;
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const BUDDY: &str = "buddy";
const PILL: &str = "pill";
const RECORDER: &str = "recorder";
/// Above the Dock, where it covers the least of the app in use.
const BOTTOM: f64 = 84.0;
/// From the Dock, or from the edge of the screen, to the recorder's pill.
const RECORDER_BOTTOM: f64 = 4.0;

/// A display, in screen points.
#[derive(Serialize, Clone, Copy)]
pub struct Place {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

/// Makes both windows, hidden, so they show without a wait.
#[tauri::command(async)]
pub fn overlay_open(app: AppHandle) -> Result<(), String> {
    for (label, w, h) in [(BUDDY, 800.0, 600.0), (PILL, 380.0, 60.0)] {
        make(&app, label, w, h)?;
    }
    Ok(())
}

fn make(app: &AppHandle, label: &str, w: f64, h: f64) -> Result<(), String> {
    if app.get_webview_window(label).is_some() {
        return Ok(());
    }
    let win = WebviewWindowBuilder::new(app, label, WebviewUrl::App(format!("index.html?overlay={label}").into()))
        .title("Mellon")
        .inner_size(w, h)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .accept_first_mouse(true)
        .focused(false)
        .visible(false)
        // The others in a call don't see the recorder when the screen is shared.
        .content_protected(label == RECORDER)
        .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
        .build()
        .map_err(|e| e.to_string())?;
    if label == BUDDY {
        win.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    on_main(&win, as_panel)?;
    Ok(())
}

/// Shows the recorder's pill on the display with this point, or hides it. Made
/// hidden the first time, so it shows without a wait.
#[tauri::command(async)]
pub fn recorder_show(app: AppHandle, at: Option<(f64, f64)>) -> Result<(), String> {
    make(&app, RECORDER, 90.0, 52.0)?;
    let win = window(&app, RECORDER)?;
    let Some((x, y)) = at else { return win.hide().map_err(|e| e.to_string()) };
    let monitors = win.available_monitors().map_err(|e| e.to_string())?;
    let all: Vec<Place> = monitors.iter().map(|m| place(*m.position(), *m.size(), m.scale_factor())).collect();
    let on = display(&all, x, y).ok_or("No display.")?;
    // Without the Dock and the menu bar.
    let free = monitors
        .iter()
        .find(|m| (m.position().to_logical::<f64>(m.scale_factor()).x - on.x).abs() < 1.0 && (m.position().to_logical::<f64>(m.scale_factor()).y - on.y).abs() < 1.0)
        .map_or(on, |m| place(m.work_area().position, m.work_area().size, m.scale_factor()));
    let size = win.outer_size().map_err(|e| e.to_string())?.to_logical::<f64>(win.scale_factor().unwrap_or(1.0));
    win.set_position(LogicalPosition::new(on.x + (on.w - size.width) / 2.0, free.y + free.h - RECORDER_BOTTOM - size.height)).map_err(|e| e.to_string())?;
    show(&win)
}

fn place(p: tauri::PhysicalPosition<i32>, s: tauri::PhysicalSize<u32>, scale: f64) -> Place {
    let (p, s) = (p.to_logical::<f64>(scale), s.to_logical::<f64>(scale));
    Place { x: p.x, y: p.y, w: s.width, h: s.height }
}

#[tauri::command(async)]
pub fn recorder_fit(app: AppHandle, w: f64, h: f64) -> Result<(), String> {
    fit(&window(&app, RECORDER)?, w, h)
}

fn window(app: &AppHandle, label: &str) -> Result<WebviewWindow, String> {
    app.get_webview_window(label).ok_or_else(|| "The overlay is not open.".into())
}

/// Puts the Bot's window over the display with this point, and the pill at its
/// bottom. Returns the display.
#[tauri::command(async)]
pub fn overlay_place(app: AppHandle, x: f64, y: f64) -> Result<Place, String> {
    let (buddy, pill) = (window(&app, BUDDY)?, window(&app, PILL)?);
    let all: Vec<Place> = buddy
        .available_monitors()
        .map_err(|e| e.to_string())?
        .iter()
        .map(|m| place(*m.position(), *m.size(), m.scale_factor()))
        .collect();
    let at = display(&all, x, y).ok_or("No display.")?;
    buddy.set_size(LogicalSize::new(at.w, at.h)).map_err(|e| e.to_string())?;
    buddy.set_position(LogicalPosition::new(at.x, at.y)).map_err(|e| e.to_string())?;
    let scale = pill.scale_factor().unwrap_or(1.0);
    let size = pill.outer_size().map_err(|e| e.to_string())?.to_logical::<f64>(scale);
    pill.set_position(LogicalPosition::new(at.x + (at.w - size.width) / 2.0, at.y + at.h - BOTTOM - size.height)).map_err(|e| e.to_string())?;
    show(&buddy)?;
    show(&pill)?;
    Ok(at)
}

/// The display with the point, or the first one.
fn display(all: &[Place], x: f64, y: f64) -> Option<Place> {
    all.iter().find(|d| x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h).or(all.first()).copied()
}

/// Fits the pill's window to what it shows, keeping its middle and
/// its bottom where they are.
#[tauri::command(async)]
pub fn overlay_pill(app: AppHandle, w: f64, h: f64) -> Result<(), String> {
    fit(&window(&app, PILL)?, w, h)
}

fn fit(pill: &WebviewWindow, w: f64, h: f64) -> Result<(), String> {
    let scale = pill.scale_factor().map_err(|e| e.to_string())?;
    let size = pill.outer_size().map_err(|e| e.to_string())?.to_logical::<f64>(scale);
    let at = pill.outer_position().map_err(|e| e.to_string())?.to_logical::<f64>(scale);
    pill.set_size(LogicalSize::new(w, h)).map_err(|e| e.to_string())?;
    pill.set_position(LogicalPosition::new(at.x + (size.width - w) / 2.0, at.y + size.height - h)).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn overlay_hide(app: AppHandle) {
    for label in [BUDDY, PILL] {
        if let Some(w) = app.get_webview_window(label) {
            let _ = w.hide();
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn show(w: &WebviewWindow) -> Result<(), String> {
    w.show().map_err(|e| e.to_string())
}

/// Shows it without making it the key window, as `show` would.
#[cfg(target_os = "macos")]
fn show(w: &WebviewWindow) -> Result<(), String> {
    on_main(w, |win| unsafe {
        let _: () = objc2::msg_send![win, orderFrontRegardless];
    })
}

#[cfg(target_os = "macos")]
fn on_main(w: &WebviewWindow, f: impl Fn(&objc2::runtime::AnyObject) + Send + 'static) -> Result<(), String> {
    let win = w.clone();
    w.run_on_main_thread(move || {
        if let Ok(ns) = win.ns_window() {
            f(unsafe { &*(ns as *const objc2::runtime::AnyObject) });
        }
    })
    .map_err(|e| e.to_string())
}

/// Only a panel that doesn't activate its app can take clicks without taking the
/// focus, and show over apps in full screen. Tauri makes plain windows, so this
/// one changes class once it exists.
#[cfg(target_os = "macos")]
fn as_panel(win: &objc2::runtime::AnyObject) {
    use objc2::{msg_send, runtime::AnyObject, sel};
    const NONACTIVATING: usize = 1 << 7;
    // canJoinAllSpaces, stationary, ignoresCycle, fullScreenAuxiliary.
    const EVERYWHERE: usize = 1 | 1 << 4 | 1 << 6 | 1 << 8;
    const ABOVE_MENUS: isize = 101;
    unsafe {
        AnyObject::set_class(win, panel_like(win.class()));
        let mask: usize = msg_send![win, styleMask];
        let _: () = msg_send![win, setStyleMask: mask | NONACTIVATING];
        // The window server reads that style only when a window is made; this
        // tells it again. Without it a click on the pill brings Mellon forward.
        if msg_send![win, respondsToSelector: sel!(_setPreventsActivation:)] {
            let _: () = msg_send![win, _setPreventsActivation: true];
        }
        let _: () = msg_send![win, setHidesOnDeactivate: false];
        let _: () = msg_send![win, setBecomesKeyOnlyIfNeeded: true];
        let _: () = msg_send![win, setCollectionBehavior: EVERYWHERE];
        let _: () = msg_send![win, setLevel: ABOVE_MENUS];
    }
}

/// A panel with room for what Tauri's window class keeps in each window, so the
/// memory of the window stays as it was.
#[cfg(target_os = "macos")]
fn panel_like(of: &objc2::runtime::AnyClass) -> &'static objc2::runtime::AnyClass {
    use objc2::{class, runtime::ClassBuilder};
    static CLASS: std::sync::OnceLock<&'static objc2::runtime::AnyClass> = std::sync::OnceLock::new();
    CLASS.get_or_init(|| {
        let panel = class!(NSPanel);
        let mut new = ClassBuilder::new(c"MellonPanel", panel).expect("made once");
        let room = of.instance_size().saturating_sub(panel.instance_size());
        for i in 0..room.div_ceil(8) {
            new.add_ivar::<u64>(&std::ffi::CString::new(format!("_tauri{i}")).unwrap());
        }
        new.register()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_display_with_the_point() {
        let all = [Place { x: 0.0, y: 0.0, w: 1440.0, h: 900.0 }, Place { x: -1920.0, y: -100.0, w: 1920.0, h: 1080.0 }];
        assert_eq!(display(&all, 10.0, 10.0).unwrap().w, 1440.0);
        assert_eq!(display(&all, -5.0, 10.0).unwrap().w, 1920.0);
        assert_eq!(display(&all, 9999.0, 10.0).unwrap().w, 1440.0);
        assert!(display(&[], 0.0, 0.0).is_none());
    }
}
