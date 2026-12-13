// The Anthropic API key lives in the system keychain (macOS Keychain, Windows
// Credential Manager), not in the webview's storage.
use keyring::{Entry, Error};

const SERVICE: &str = "com.ownbot.desktop";
const ACCOUNT: &str = "anthropic-api-key";

fn entry() -> Result<Entry, String> {
    Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

fn read() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// The last four characters, so Settings can show which key is saved.
fn hint(key: &str) -> String {
    let tail: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
    format!("…{tail}")
}

#[tauri::command]
pub fn api_key_set(key: String) -> Result<String, String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("The key is empty".into());
    }
    entry()?.set_password(key).map_err(|e| e.to_string())?;
    Ok(hint(key))
}

#[tauri::command]
pub fn api_key_get() -> Result<Option<String>, String> {
    read()
}

#[tauri::command]
pub fn api_key_hint() -> Result<Option<String>, String> {
    Ok(read()?.map(|k| hint(&k)))
}

#[tauri::command]
pub fn api_key_delete() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
