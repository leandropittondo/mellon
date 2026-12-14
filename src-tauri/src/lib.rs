mod claude;
mod keychain;
mod picker;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Claude Code starts this same binary as Ownbot's memory server.
    if std::env::args().any(|a| a == "--ownbot-memory-mcp") {
        claude::memory_mcp_server();
        return;
    }
    tauri::Builder::default()
        .manage(claude::Runs::default())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            picker::picker_access,
            picker::element_at,
            picker::capture_region,
            keychain::api_key_set,
            keychain::api_key_get,
            keychain::api_key_hint,
            keychain::api_key_delete,
            claude::claude_status,
            claude::claude_run,
            claude::claude_cancel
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
