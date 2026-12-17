//! Summon screen picking: what is under the cursor (an accessibility
//! element when allowed, else the window) and a capture of a screen region.
//! Coordinates are global screen points with the origin at the top-left of the
//! main display, the space both CGWindowList and Accessibility use.

use serde::Serialize;

#[derive(Serialize, Clone)]
pub struct Target {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub label: String,
    /// "element" when Accessibility resolved it, "window" otherwise.
    pub kind: &'static str,
}

#[tauri::command]
pub fn picker_access(prompt: bool) -> bool {
    imp::ax_trusted(prompt)
}

/// Whether macOS lets Mellon capture other apps' windows. With `prompt`, asks
/// for it when it is off.
#[tauri::command]
pub fn screen_access(prompt: bool) -> bool {
    imp::screen_access(prompt)
}

#[tauri::command]
pub async fn element_at(x: f64, y: f64) -> Option<Target> {
    imp::element_at(x, y)
}

#[tauri::command]
pub async fn capture_region(x: f64, y: f64, w: f64, h: f64) -> Result<String, String> {
    use base64::Engine;
    if w < 1.0 || h < 1.0 {
        return Err("empty region".into());
    }
    let path = std::env::temp_dir().join(format!("mellon-pick-{}.png", std::process::id()));
    let status = std::process::Command::new("/usr/sbin/screencapture")
        .args([
            "-x",
            "-t",
            "png",
            &format!("-R{},{},{},{}", x.round(), y.round(), w.round(), h.round()),
        ])
        .arg(&path)
        .status()
        .map_err(|e| e.to_string())?;
    if !status.success() {
        return Err("screen capture failed".into());
    }
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&path);
    if bytes.is_empty() {
        return Err("Screen Recording permission is off".into());
    }
    Ok(format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

#[cfg(target_os = "macos")]
pub(crate) mod imp {
    use super::Target;
    use core_foundation::base::{CFRelease, CFType, CFTypeRef, TCFType};
    use core_foundation::boolean::CFBoolean;
    use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
    use core_foundation::number::CFNumber;
    use core_foundation::string::{CFString, CFStringRef};
    use core_graphics::window::{
        copy_window_info, kCGNullWindowID, kCGWindowBounds, kCGWindowLayer, kCGWindowListExcludeDesktopElements,
        kCGWindowListOptionOnScreenOnly, kCGWindowName, kCGWindowOwnerName, kCGWindowOwnerPID,
    };
    use std::ffi::c_void;

    pub(crate) type AXUIElementRef = CFTypeRef;
    pub(crate) const AX_OK: i32 = 0;
    pub(crate) const AX_VALUE_CGPOINT: u32 = 1;
    pub(crate) const AX_VALUE_CGSIZE: u32 = 2;

    #[repr(C)]
    #[derive(Default)]
    struct Pair {
        a: f64,
        b: f64,
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    unsafe extern "C" {
        pub(crate) fn AXUIElementCreateApplication(pid: i32) -> AXUIElementRef;
        pub(crate) fn AXUIElementCopyElementAtPosition(app: AXUIElementRef, x: f32, y: f32, out: *mut AXUIElementRef) -> i32;
        fn AXUIElementCopyAttributeValue(el: AXUIElementRef, attr: CFStringRef, out: *mut CFTypeRef) -> i32;
        fn AXValueGetValue(value: CFTypeRef, kind: u32, out: *mut c_void) -> u8;
        fn AXIsProcessTrustedWithOptions(options: CFDictionaryRef) -> u8;
    }

    pub fn ax_trusted(prompt: bool) -> bool {
        let key = CFString::new("AXTrustedCheckOptionPrompt");
        let val = if prompt { CFBoolean::true_value() } else { CFBoolean::false_value() };
        let opts = CFDictionary::from_CFType_pairs(&[(key.as_CFType(), val.as_CFType())]);
        unsafe { AXIsProcessTrustedWithOptions(opts.as_concrete_TypeRef()) != 0 }
    }

    pub fn screen_access(prompt: bool) -> bool {
        let access = core_graphics::access::ScreenCaptureAccess;
        access.preflight() || (prompt && access.request())
    }

    struct Win {
        pid: i32,
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        owner: String,
        title: String,
    }

    pub(crate) fn num(d: &CFDictionary<CFString, CFType>, key: CFStringRef) -> Option<f64> {
        let k = unsafe { CFString::wrap_under_get_rule(key) };
        d.find(&k)?.downcast::<CFNumber>()?.to_f64()
    }

    pub(crate) fn text(d: &CFDictionary<CFString, CFType>, key: CFStringRef) -> String {
        let k = unsafe { CFString::wrap_under_get_rule(key) };
        d.find(&k).and_then(|v| v.downcast::<CFString>()).map(|s| s.to_string()).unwrap_or_default()
    }

    /// Front-most normal window (layer 0) of another app containing the point.
    fn window_at(x: f64, y: f64) -> Option<Win> {
        let me = std::process::id() as i32;
        let list = copy_window_info(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID)?;
        for item in list.iter() {
            let d: CFDictionary<CFString, CFType> = unsafe { CFDictionary::wrap_under_get_rule(*item as CFDictionaryRef) };
            if num(&d, unsafe { kCGWindowLayer }) != Some(0.0) {
                continue;
            }
            let pid = num(&d, unsafe { kCGWindowOwnerPID }).unwrap_or(0.0) as i32;
            if pid == me {
                continue;
            }
            let bk = unsafe { CFString::wrap_under_get_rule(kCGWindowBounds) };
            let Some(b) = d.find(&bk) else { continue };
            let b: CFDictionary<CFString, CFType> = unsafe { CFDictionary::wrap_under_get_rule(b.as_CFTypeRef() as CFDictionaryRef) };
            let get = |k: &'static str| b.find(&CFString::from_static_string(k)).and_then(|v| v.downcast::<CFNumber>()).and_then(|n| n.to_f64()).unwrap_or(0.0);
            let (wx, wy, ww, wh) = (get("X"), get("Y"), get("Width"), get("Height"));
            if x >= wx && x < wx + ww && y >= wy && y < wy + wh && ww > 1.0 && wh > 1.0 {
                return Some(Win {
                    pid,
                    x: wx,
                    y: wy,
                    w: ww,
                    h: wh,
                    owner: text(&d, unsafe { kCGWindowOwnerName }),
                    title: text(&d, unsafe { kCGWindowName }),
                });
            }
        }
        None
    }

    pub(crate) unsafe fn attr(el: AXUIElementRef, name: &'static str) -> Option<CFType> {
        let key = CFString::from_static_string(name);
        let mut out: CFTypeRef = std::ptr::null();
        if unsafe { AXUIElementCopyAttributeValue(el, key.as_concrete_TypeRef(), &mut out) } == AX_OK && !out.is_null() {
            Some(unsafe { CFType::wrap_under_create_rule(out) })
        } else {
            None
        }
    }

    pub(crate) unsafe fn pair(el: AXUIElementRef, name: &'static str, kind: u32) -> Option<(f64, f64)> {
        pair_of(&unsafe { attr(el, name) }?, kind)
    }

    /// The two numbers of a position or a size.
    pub(crate) fn pair_of(v: &CFType, kind: u32) -> Option<(f64, f64)> {
        let mut p = Pair::default();
        (unsafe { AXValueGetValue(v.as_CFTypeRef(), kind, &mut p as *mut Pair as *mut c_void) } != 0).then_some((p.a, p.b))
    }

    pub(crate) unsafe fn string(el: AXUIElementRef, name: &'static str) -> String {
        unsafe { attr(el, name) }
            .and_then(|v| v.downcast::<CFString>())
            .map(|s| s.to_string())
            .unwrap_or_default()
    }

    /// Hit-tests inside one app (so our overlay is ignored), then climbs to a
    /// parent while the element is too small to be a useful target.
    fn ax_element(pid: i32, x: f64, y: f64) -> Option<Target> {
        unsafe {
            let app = AXUIElementCreateApplication(pid);
            if app.is_null() {
                return None;
            }
            let mut el: AXUIElementRef = std::ptr::null();
            let ok = AXUIElementCopyElementAtPosition(app, x as f32, y as f32, &mut el) == AX_OK && !el.is_null();
            CFRelease(app);
            if !ok {
                return None;
            }
            let mut cur = CFType::wrap_under_create_rule(el);
            for _ in 0..4 {
                let r = cur.as_CFTypeRef();
                let (px, py) = pair(r, "AXPosition", AX_VALUE_CGPOINT)?;
                let (w, h) = pair(r, "AXSize", AX_VALUE_CGSIZE)?;
                let role = string(r, "AXRole");
                if (w >= 24.0 && h >= 16.0) || role == "AXWindow" {
                    let desc = string(r, "AXRoleDescription");
                    let name = [string(r, "AXTitle"), string(r, "AXDescription"), string(r, "AXValue")]
                        .into_iter()
                        .find(|s| !s.trim().is_empty())
                        .unwrap_or_default();
                    let mut label = if name.is_empty() { desc } else { format!("{desc} \u{201c}{}\u{201d}", name.trim()) };
                    if label.chars().count() > 60 {
                        label = label.chars().take(59).collect::<String>() + "\u{2026}";
                    }
                    return Some(Target { x: px, y: py, w, h, label, kind: "element" });
                }
                cur = attr(r, "AXParent")?;
            }
            None
        }
    }

    pub fn element_at(x: f64, y: f64) -> Option<Target> {
        let win = window_at(x, y)?;
        if ax_trusted(false) {
            if let Some(t) = ax_element(win.pid, x, y) {
                return Some(t);
            }
        }
        let label = if win.title.is_empty() { win.owner } else { format!("{} \u{2014} {}", win.owner, win.title) };
        Some(Target { x: win.x, y: win.y, w: win.w, h: win.h, label, kind: "window" })
    }
}

#[cfg(not(target_os = "macos"))]
pub(crate) mod imp {
    use super::Target;
    pub fn ax_trusted(_prompt: bool) -> bool {
        false
    }
    pub fn screen_access(_prompt: bool) -> bool {
        false
    }
    pub fn element_at(_x: f64, _y: f64) -> Option<Target> {
        None
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    #[test]
    #[ignore = "reads the live screen; run manually"]
    fn hit_test_live_screen() {
        for (x, y) in [(400.0, 300.0), (800.0, 500.0)] {
            let t = super::imp::element_at(x, y);
            println!("({x},{y}) -> {:?}", t.map(|t| (t.kind, t.x, t.y, t.w, t.h, t.label.chars().count())));
        }
        println!("ax trusted: {}", super::imp::ax_trusted(false));
    }
}
