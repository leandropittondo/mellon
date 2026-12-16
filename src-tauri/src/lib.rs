#[cfg(unix)]
mod bridge;
mod claude;
mod computer;
mod db;
mod desktop;
mod keychain;
mod picker;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut args = std::env::args();
    if args.any(|a| a == "--ownbot-save-key") {
        keychain::save_from_stdin(args.next().unwrap_or_default());
        return;
    }
    // Claude Code starts this same binary as Ownbot's memory server.
    if std::env::args().any(|a| a == "--ownbot-memory-mcp") {
        claude::memory_mcp_server();
        return;
    }
    // ...and as the way to the tools that run in the app.
    #[cfg(unix)]
    if let Some(path) = std::env::args_os().skip_while(|a| a != "--ownbot-bridge").nth(1) {
        bridge::relay(path.as_ref());
        return;
    }
    let builder = tauri::Builder::default();
    #[cfg(unix)]
    let builder = builder.manage(bridge::Bridges::default());
    builder
        .manage(claude::Runs::default())
        .manage(computer::Control::default())
        .manage(db::Db::default())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            picker::picker_access,
            picker::screen_access,
            picker::element_at,
            picker::capture_region,
            computer::computer_find,
            computer::computer_start,
            computer::computer_screenshot,
            computer::computer_inspect,
            computer::computer_act,
            computer::computer_menu,
            computer::computer_front,
            computer::computer_stop,
            keychain::api_key_set,
            keychain::api_key_get,
            keychain::api_key_hint,
            keychain::api_key_delete,
            claude::claude_status,
            claude::claude_run,
            claude::claude_cancel,
            db::db_load,
            db::db_write,
            desktop::save_download,
            #[cfg(unix)]
            bridge::claude_answer
        ])
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_global_shortcut::Builder::new().build())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
