// The Bot's own browser: one window per Bot, with its own cookies and sign-ins,
// apart from the person's browser. The pages in it are remote content, which
// Tauri keeps away from every command of the app.
use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::mpsc;
use std::time::Duration;

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::{AppHandle, Manager, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

/// The window of each Bot that has one open.
#[derive(Default)]
pub struct Browsers(Mutex<HashMap<String, String>>);

// No page gets the microphone or the camera, which the app may use.
const NO_MEDIA: &str = "Object.defineProperty(Navigator.prototype, 'mediaDevices', { get: () => undefined });";

fn web(url: &str) -> Result<Url, String> {
    let url = Url::parse(url).map_err(|e| e.to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("Only web addresses can be opened".into());
    }
    Ok(url)
}

/// A stable identifier for the Bot's cookies: FNV-1a, twice, over its id.
fn store_of(bot: &str) -> [u8; 16] {
    let hash = |seed: u64| bot.bytes().fold(seed, |h, b| (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3));
    let mut id = [0; 16];
    id[..8].copy_from_slice(&hash(0xcbf2_9ce4_8422_2325).to_be_bytes());
    id[8..].copy_from_slice(&hash(0x9e37_79b9_7f4a_7c15).to_be_bytes());
    id
}

fn window(app: &AppHandle, browsers: &Browsers, bot: &str) -> Option<WebviewWindow> {
    let label = browsers.0.lock().unwrap().get(bot).cloned()?;
    app.get_webview_window(&label)
}

/// Opens an address, in a new hidden window when the Bot has none yet.
#[tauri::command(async)]
pub fn browser_open(app: AppHandle, browsers: State<'_, Browsers>, bot: String, title: String, url: String) -> Result<(), String> {
    let url = web(&url)?;
    if let Some(w) = window(&app, &browsers, &bot) {
        return w.navigate(url).map_err(|e| e.to_string());
    }
    let label = {
        let mut all = browsers.0.lock().unwrap();
        let label = format!("browser-{}", all.len());
        all.entry(bot.clone()).or_insert(label).clone()
    };
    let opener = app.clone();
    let same = label.clone();
    let w = WebviewWindowBuilder::new(&app, &label, WebviewUrl::External(url))
        .title(title)
        .inner_size(1100.0, 800.0)
        .visible(false)
        .focused(false)
        .profile_identifier(store_of(&bot))
        .background_throttling(BackgroundThrottlingPolicy::Disabled)
        .initialization_script_for_all_frames(NO_MEDIA)
        .on_navigation(|url| matches!(url.scheme(), "http" | "https" | "about" | "blob" | "data"))
        // A link that asks for a new window opens in this one.
        .on_new_window(move |url, _| {
            if let (Some(w), Ok(url)) = (opener.get_webview_window(&same), web(url.as_str())) {
                let _ = w.navigate(url);
            }
            NewWindowResponse::Deny
        })
        .on_download(|_, event| !matches!(event, DownloadEvent::Requested { .. }))
        .build()
        .map_err(|e| e.to_string())?;
    // Closing only puts it away: the Bot may be in the middle of something.
    let hide = w.clone();
    w.on_window_event(move |e| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = e {
            api.prevent_close();
            let _ = hide.hide();
        }
    });
    Ok(())
}

/// Runs a script in the page and returns its result as JSON.
#[tauri::command(async)]
pub fn browser_eval(app: AppHandle, browsers: State<'_, Browsers>, bot: String, script: String) -> Result<String, String> {
    let w = window(&app, &browsers, &bot).ok_or("The browser is not open")?;
    let (tx, rx) = mpsc::channel();
    w.eval_with_callback(script, move |r| {
        let _ = tx.send(r);
    })
    .map_err(|e| e.to_string())?;
    rx.recv_timeout(Duration::from_secs(15)).map_err(|_| "The page did not answer".into())
}

#[tauri::command(async)]
pub fn browser_show(app: AppHandle, browsers: State<'_, Browsers>, bot: String, show: bool) -> Result<bool, String> {
    let Some(w) = window(&app, &browsers, &bot) else { return Ok(false) };
    if show {
        w.unminimize().and_then(|_| w.show()).and_then(|_| w.set_focus()).map_err(|e| e.to_string())?;
    } else {
        w.hide().map_err(|e| e.to_string())?;
    }
    Ok(true)
}

/// Ends the Bot's browser. With `forget`, its cookies and sign-ins too.
#[tauri::command]
pub async fn browser_close(app: AppHandle, browsers: State<'_, Browsers>, bot: String, forget: bool) -> Result<(), String> {
    let Some(w) = window(&app, &browsers, &bot) else {
        // Not open since the app started, but what it kept is on disk.
        if forget && app.fetch_profile_identifiers().await.is_ok_and(|all| all.contains(&store_of(&bot))) {
            app.remove_profile(store_of(&bot)).await.map_err(|e| e.to_string())?;
        }
        return Ok(());
    };
    if forget {
        w.clear_all_browsing_data().map_err(|e| e.to_string())?;
    }
    w.navigate(Url::parse("about:blank").unwrap()).map_err(|e| e.to_string())?;
    w.hide().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_only_the_web() {
        assert!(web("https://example.com/a").is_ok());
        assert!(web("file:///etc/passwd").is_err());
        assert!(web("tauri://localhost").is_err());
        assert!(web("javascript:alert(1)").is_err());
    }

    #[test]
    fn each_bot_has_its_own_cookies() {
        assert_eq!(store_of("atlas"), store_of("atlas"));
        assert_ne!(store_of("atlas"), store_of("nova"));
    }
}
