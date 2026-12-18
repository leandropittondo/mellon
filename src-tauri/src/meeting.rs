//! Meetings as text: what the person says and what the Mac plays, recognized on
//! this Mac (see swift/Meeting.swift). What it hears comes in "meeting:heard".

/// Starts to record. It hears from the moment this returns.
#[tauri::command]
pub async fn meeting_start(app: tauri::AppHandle, language: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || imp::start(app, &language)).await.map_err(|e| e.to_string())?
}

#[tauri::command(async)]
pub fn meeting_language(language: String) {
    imp::language(&language);
}

/// Stops hearing at once and returns after the last words came in.
#[tauri::command]
pub async fn meeting_stop() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(imp::stop).await.map_err(|e| e.to_string())
}

#[cfg(target_os = "macos")]
mod imp {
    use std::ffi::{CStr, CString, c_char};
    use std::sync::OnceLock;
    use tauri::{AppHandle, Emitter};

    unsafe extern "C" {
        fn mellon_meeting_start(language: *const c_char, report: extern "C" fn(*const c_char)) -> *mut c_char;
        fn mellon_meeting_language(language: *const c_char);
        fn mellon_meeting_stop();
        fn mellon_meeting_free(text: *mut c_char);
    }

    static APP: OnceLock<AppHandle> = OnceLock::new();

    extern "C" fn report(json: *const c_char) {
        let json = unsafe { CStr::from_ptr(json) }.to_bytes();
        if let (Some(app), Ok(heard)) = (APP.get(), serde_json::from_slice::<serde_json::Value>(json)) {
            let _ = app.emit("meeting:heard", heard);
        }
    }

    pub fn start(app: AppHandle, language: &str) -> Result<(), String> {
        let _ = APP.set(app);
        let language = CString::new(language).map_err(|e| e.to_string())?;
        unsafe {
            let error = mellon_meeting_start(language.as_ptr(), report);
            if error.is_null() {
                return Ok(());
            }
            let text = CStr::from_ptr(error).to_string_lossy().into_owned();
            mellon_meeting_free(error);
            Err(text)
        }
    }

    pub fn language(language: &str) {
        if let Ok(language) = CString::new(language) {
            unsafe { mellon_meeting_language(language.as_ptr()) }
        }
    }

    pub fn stop() {
        unsafe { mellon_meeting_stop() }
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    pub fn start(_: tauri::AppHandle, _: &str) -> Result<(), String> {
        Err("Recording meetings works on a Mac only for now.".into())
    }
    pub fn language(_: &str) {}
    pub fn stop() {}
}
