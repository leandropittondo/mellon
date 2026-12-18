// Mellon as a Mac app that stays around: the menu bar icon, the window that
// hides instead of ending the app, and the clock that starts routines.
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use base64::Engine;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, WindowEvent};

static KEEP_RUNNING: AtomicBool = AtomicBool::new(true);
const TRAY: &str = "main";
const RECORD: &str = "Record Meeting";

/// The menu bar's item that starts and stops a recording.
struct Record(MenuItem<tauri::Wry>);

pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Mellon", true, None::<&str>)?;
    let chat = MenuItem::with_id(app, "new-chat", "New Chat", true, None::<&str>)?;
    let summon = MenuItem::with_id(app, "summon", "Summon", true, None::<&str>)?;
    let record = MenuItem::with_id(app, "meeting", RECORD, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Mellon", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &chat, &summon, &record, &PredefinedMenuItem::separator(app)?, &quit])?;
    let tray = TrayIconBuilder::with_id(TRAY)
        .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
        .tooltip("Mellon")
        .menu(&menu)
        .on_menu_event(|app, e| match e.id.as_ref() {
            "open" => show_main(app),
            "new-chat" => {
                show_main(app);
                let _ = app.emit_to("main", "desktop:new-chat", ());
            }
            // The way in when another app has the shortcut.
            "summon" => {
                show_main(app);
                let _ = app.emit_to("main", "desktop:summon", ());
            }
            // Mellon's window stays as it is: the pill shows that it records.
            "meeting" => {
                let _ = app.emit_to("main", "desktop:meeting", ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .build(app)?;
    app.manage(Record(record));
    // The interface turns it on once it has read the setting.
    tray.set_visible(false)?;

    // Opened at login, it starts in the menu bar.
    if !std::env::args().any(|a| a == "--hidden") {
        show_main(app);
    }

    if let Some(main) = app.get_webview_window("main") {
        let window = main.clone();
        main.on_window_event(move |e| {
            if let WindowEvent::CloseRequested { api, .. } = e {
                if KEEP_RUNNING.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    window.app_handle().exit(0);
                }
            }
        });
    }

    // A clock out here, because the one in a hidden window can be put to sleep.
    let app = app.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(15));
            let _ = app.emit_to("main", "desktop:tick", ());
        }
    });
    Ok(())
}

#[tauri::command]
pub fn desktop_sync(app: AppHandle, menu_bar: bool, keep_running: bool) -> Result<(), String> {
    KEEP_RUNNING.store(keep_running, Ordering::Relaxed);
    if let Some(tray) = app.tray_by_id(TRAY) {
        tray.set_visible(menu_bar).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn desktop_recording(app: AppHandle, on: bool) -> Result<(), String> {
    app.state::<Record>().0.set_text(if on { "Stop Recording" } else { RECORD }).map_err(|e| e.to_string())
}

/// A name that is only a file name, whatever was asked for.
fn file_name(name: &str) -> String {
    let clean: String = name.chars().map(|c| if c.is_control() || "/\\:".contains(c) { '-' } else { c }).collect();
    let clean = clean.trim().trim_start_matches('.').trim();
    if clean.is_empty() { "File".into() } else { clean.chars().take(120).collect() }
}

fn free_path(dir: PathBuf, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() => (s, format!(".{e}")),
        _ => (name, String::new()),
    };
    (2..).map(|n| dir.join(format!("{stem} {n}{ext}"))).find(|p| !p.exists()).unwrap()
}

/// Saves a file in Downloads, next to what is already there, and returns its path.
#[tauri::command(async)]
pub fn save_download(app: AppHandle, name: String, data: String) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD.decode(data).map_err(|e| e.to_string())?;
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let path = free_path(dir, &file_name(&name));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_stays_in_its_folder() {
        assert_eq!(file_name("../../.zshrc"), "-..-.zshrc");
        assert_eq!(file_name(".zshrc"), "zshrc");
        assert_eq!(file_name("Plano: 2027.md"), "Plano- 2027.md");
        assert_eq!(file_name("  "), "File");
    }
}
