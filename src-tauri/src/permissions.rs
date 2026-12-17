//! What macOS lets Mellon do, for the welcome guide: the state of each
//! permission, asking for it, and the page of System Settings that turns it on.

use serde::Serialize;

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Granted,
    /// Never asked, or macOS can't tell (Screen Recording and Accessibility
    /// only say whether they are on).
    Ask,
    Denied,
}

#[derive(Serialize)]
pub struct Access {
    notifications: State,
    /// The microphone and speech recognition together.
    voice: State,
    accessibility: State,
    screen: State,
}

#[tauri::command]
pub async fn permissions() -> Result<Access, String> {
    tauri::async_runtime::spawn_blocking(imp::all).await.map_err(|e| e.to_string())
}

/// Shows macOS's own prompt for one permission, if it was never asked.
#[tauri::command]
pub async fn permission_ask(which: String) -> Result<(), String> {
    match which.as_str() {
        "voice" => {
            let _ = crate::voice::voice_access(true).await;
        }
        "accessibility" => {
            crate::picker::picker_access(true);
        }
        "screen" => {
            crate::picker::screen_access(true);
        }
        "notifications" => {
            tauri::async_runtime::spawn_blocking(imp::ask_notifications).await.map_err(|e| e.to_string())?;
        }
        _ => return Err("Unknown permission".into()),
    }
    Ok(())
}

/// Opens the page of System Settings where the person turns it on.
#[tauri::command]
pub fn permission_settings(which: String) -> Result<(), String> {
    imp::open_settings(&which)
}

/// macOS applies Screen Recording only to apps started after it was turned on.
#[tauri::command]
pub fn relaunch(app: tauri::AppHandle) {
    app.restart();
}

#[cfg(target_os = "macos")]
mod imp {
    use super::{Access, State};

    pub fn all() -> Access {
        let (mic, speech) = crate::voice::states();
        let voice = if mic == State::Denied || speech == State::Denied {
            State::Denied
        } else if mic == State::Granted && speech == State::Granted {
            State::Granted
        } else {
            State::Ask
        };
        let on = |yes: bool| if yes { State::Granted } else { State::Ask };
        Access {
            notifications: crate::notify::state(),
            voice,
            accessibility: on(crate::picker::picker_access(false)),
            screen: on(crate::picker::screen_access(false)),
        }
    }

    pub fn ask_notifications() {
        crate::notify::ask();
    }

    pub fn open_settings(which: &str) -> Result<(), String> {
        const PRIVACY: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_";
        let url = match which {
            "notifications" => "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=run.mellon.desktop".to_string(),
            "voice" if crate::voice::states().0 != State::Granted => format!("{PRIVACY}Microphone"),
            "voice" => format!("{PRIVACY}SpeechRecognition"),
            "accessibility" => format!("{PRIVACY}Accessibility"),
            "screen" => format!("{PRIVACY}ScreenCapture"),
            _ => return Err("Unknown permission".into()),
        };
        std::process::Command::new("/usr/bin/open").arg(url).status().map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    use super::{Access, State};

    pub fn all() -> Access {
        Access { notifications: State::Granted, voice: State::Granted, accessibility: State::Granted, screen: State::Granted }
    }

    pub fn ask_notifications() {}

    pub fn open_settings(_: &str) -> Result<(), String> {
        Err("Only on a Mac for now.".into())
    }
}
