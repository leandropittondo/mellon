// Files that leave Ownbot go to Downloads.
use std::path::PathBuf;

use base64::Engine;
use tauri::{AppHandle, Manager};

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
