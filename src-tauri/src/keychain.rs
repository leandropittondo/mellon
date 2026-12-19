// API keys live in the system keychain (macOS Keychain, Windows
// Credential Manager), not in the webview's storage.
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard};

use keyring::{Entry, Error};

const SERVICE: &str = "run.mellon.desktop";

fn account(provider: &str) -> Result<&str, String> {
    match provider {
        "openrouter" => Ok("openrouter-api-key"),
        "anthropic" => Ok("anthropic-api-key"),
        // What an app connected to Mellon gave to sign in with.
        app if app.starts_with("app-") => Ok(app),
        _ => Err("Unknown provider".into()),
    }
}

fn entry(provider: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, account(provider)?).map_err(|e| e.to_string())
}

// macOS can ask the person on every read, so each key is read once and kept in
// memory until the app closes.
static KEYS: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(Default::default);

fn keys() -> MutexGuard<'static, HashMap<String, String>> {
    KEYS.lock().unwrap_or_else(|e| e.into_inner())
}

fn read(provider: &str) -> Result<Option<String>, String> {
    // Held while reading, so two reads at once ask only once.
    let mut keys = keys();
    if let Some(key) = keys.get(provider) {
        return Ok(Some(key.clone()));
    }
    match entry(provider)?.get_password() {
        Ok(key) => {
            keys.insert(provider.into(), key.clone());
            Ok(Some(key))
        }
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Whether a key is saved, without reading it: macOS asks the person for the
/// key itself, not for the item's name.
#[cfg(target_os = "macos")]
fn saved(provider: &str) -> Result<bool, String> {
    use security_framework::item::{ItemClass, ItemSearchOptions};
    const NOT_FOUND: i32 = -25300; // errSecItemNotFound
    let found = ItemSearchOptions::new()
        .class(ItemClass::generic_password())
        .service(SERVICE)
        .account(account(provider)?)
        .load_attributes(true)
        .search();
    match found {
        Ok(items) => Ok(!items.is_empty()),
        Err(e) if e.code() == NOT_FOUND => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(not(target_os = "macos"))]
fn saved(provider: &str) -> Result<bool, String> {
    Ok(read(provider)?.is_some())
}

/// The last four characters, so Settings can show which key is saved.
fn hint(key: &str) -> String {
    let tail: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
    format!("…{tail}")
}

#[tauri::command]
pub fn api_key_set(provider: String, key: String) -> Result<String, String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("The key is empty".into());
    }
    entry(&provider)?.set_password(key).map_err(|e| e.to_string())?;
    keys().insert(provider, key.into());
    Ok(hint(key))
}

#[tauri::command]
pub fn api_key_get(provider: String) -> Result<Option<String>, String> {
    read(&provider)
}

#[tauri::command]
pub fn api_key_saved(provider: String) -> Result<bool, String> {
    saved(&provider)
}

#[tauri::command]
pub fn api_key_delete(provider: String) -> Result<(), String> {
    match entry(&provider)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => {
            keys().remove(&provider);
            Ok(())
        }
        Err(e) => Err(e.to_string()),
    }
}

/// `mellon --mellon-save-key <provider>`: saves a key read from stdin, so it
/// never shows up in the command line.
pub fn save_from_stdin(provider: String) {
    let mut key = String::new();
    let saved = std::io::stdin()
        .read_line(&mut key)
        .map_err(|e| e.to_string())
        .and_then(|_| api_key_set(provider, key));
    match saved {
        Ok(hint) => println!("Saved, ending in {hint}"),
        Err(e) => {
            eprintln!("Couldn't save the key: {e}");
            std::process::exit(1);
        }
    }
}
