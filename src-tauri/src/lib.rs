#[cfg(unix)]
mod bridge;
mod browser;
mod claude;
mod computer;
mod db;
mod desktop;
mod keychain;
mod meeting;
mod notify;
mod oauth;
mod overlay;
mod permissions;
mod picker;
mod voice;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut args = std::env::args();
    if args.any(|a| a == "--mellon-save-key") {
        keychain::save_from_stdin(args.next().unwrap_or_default());
        return;
    }
    // Claude Code starts this same binary as Mellon's memory server.
    if std::env::args().any(|a| a == "--mellon-memory-mcp") {
        claude::memory_mcp_server();
        return;
    }
    // ...and as the way to the tools that run in the app.
    #[cfg(unix)]
    if let Some(path) = std::env::args_os().skip_while(|a| a != "--mellon-bridge").nth(1) {
        bridge::relay(path.as_ref());
        return;
    }
    let builder = tauri::Builder::default()
        // Opening Mellon again brings back the one that is running.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| desktop::show_main(app)));
    #[cfg(unix)]
    let builder = builder.manage(bridge::Bridges::default());
    #[cfg(not(target_os = "macos"))]
    let builder = builder.plugin(tauri_plugin_notification::init());
    builder
        .manage(claude::Runs::default())
        .manage(computer::Control::default())
        .manage(db::Db::default())
        .manage(browser::Browsers::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .invoke_handler(tauri::generate_handler![
            picker::picker_access,
            picker::screen_access,
            picker::element_at,
            picker::capture_region,
            computer::computer_find,
            computer::computer_start,
            computer::computer_screenshot,
            computer::computer_inspect,
            computer::computer_elements,
            computer::computer_open_url,
            computer::pointer_position,
            computer::give_focus_back,
            computer::computer_act,
            computer::computer_menu,
            computer::computer_front,
            computer::computer_stop,
            overlay::overlay_open,
            overlay::overlay_place,
            overlay::overlay_pill,
            overlay::overlay_hide,
            overlay::recorder_show,
            overlay::recorder_fit,
            meeting::meeting_start,
            meeting::meeting_language,
            meeting::meeting_stop,
            voice::voice_access,
            permissions::permissions,
            permissions::permission_ask,
            permissions::permission_settings,
            permissions::relaunch,
            voice::voice_start,
            voice::voice_stop,
            voice::voice_say,
            voice::voice_hush,
            keychain::api_key_set,
            keychain::api_key_get,
            keychain::api_key_saved,
            keychain::api_key_delete,
            claude::claude_status,
            claude::claude_run,
            claude::claude_cancel,
            db::db_load,
            db::db_write,
            desktop::desktop_sync,
            desktop::desktop_recording,
            desktop::save_download,
            notify::notify,
            oauth::oauth_wait,
            oauth::oauth_cancel,
            browser::browser_open,
            browser::browser_eval,
            browser::browser_show,
            browser::browser_close,
            #[cfg(unix)]
            bridge::claude_answer
        ])
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_global_shortcut::Builder::new().build())?;
            notify::setup(app.handle());
            desktop::setup(app.handle())?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                desktop::show_main(app);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}
