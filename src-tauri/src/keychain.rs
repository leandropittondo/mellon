// API keys live in the system keychain (macOS Keychain, Windows
// Credential Manager), not in the webview's storage.
use keyring::{Entry, Error};

const SERVICE: &str = "com.ownbot.desktop";

fn entry(provider: &str) -> Result<Entry, String> {
    let account = match provider {
        "openrouter" => "openrouter-api-key",
        "anthropic" => "anthropic-api-key",
        _ => return Err("Unknown provider".into()),
    };
    Entry::new(SERVICE, account).map_err(|e| e.to_string())
}

fn read(provider: &str) -> Result<Option<String>, String> {
    match entry(provider)?.get_password() {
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
pub fn api_key_set(provider: String, key: String) -> Result<String, String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("The key is empty".into());
    }
    entry(&provider)?.set_password(key).map_err(|e| e.to_string())?;
    Ok(hint(key))
}

#[tauri::command]
pub fn api_key_get(provider: String) -> Result<Option<String>, String> {
    read(&provider)
}

#[tauri::command]
pub fn api_key_hint(provider: String) -> Result<Option<String>, String> {
    Ok(read(&provider)?.map(|k| hint(&k)))
}

#[tauri::command]
pub fn api_key_delete(provider: String) -> Result<(), String> {
    match entry(&provider)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// `ownbot --ownbot-save-key <provider>`: saves a key read from stdin, so it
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
