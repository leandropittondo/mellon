//! Computer use: sees and controls one app the person approved.
//!
//! Everything here is tied to a session for that app. Captures hold only its
//! windows, and input goes to its process, so the rest of the screen is neither
//! seen nor touched. By default the app stays in the background and the real
//! pointer doesn't move: Accessibility first, then events posted to the process.
//! `computer_front` switches to the real pointer for apps that ignore those.
//! Coordinates from the model are pixels of the last capture sent to it.
//!
//! The background approach (Accessibility first, then events addressed to a
//! window of the process) follows the design of Freefall
//! (github.com/walidboulanouar/freefall, MIT).

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::State;

#[derive(Serialize, Clone)]
pub struct AppInfo {
    pub name: String,
    pub bundle: String,
    pub pid: i32,
    /// Never seen or controlled: Mellon itself, passwords, system settings.
    pub blocked: bool,
}

/// How the last capture maps to the screen.
#[derive(Clone, Copy)]
struct Shot {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    /// Image pixels per screen point.
    scale: f64,
}

#[derive(Clone)]
struct Session {
    pid: i32,
    control: bool,
    front: bool,
    shot: Option<Shot>,
    /// Where the pointer is for this app, in screen points.
    at: Option<(f64, f64)>,
    stop: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct Control(Arc<Mutex<Option<Session>>>);

#[derive(Serialize)]
pub struct Capture {
    /// Base64 JPEG.
    data: String,
    width: usize,
    height: usize,
    /// Where it was on the screen, in points, and its pixels per point.
    x: f64,
    y: f64,
    scale: f64,
}

/// Something in the app's windows, numbered for the model.
#[derive(Serialize)]
pub struct Listed {
    role: String,
    label: String,
    /// What a text field or a checkbox holds. Never a password.
    value: String,
    enabled: bool,
    /// In an open menu, sheet or dialog, on top of the rest.
    on_top: bool,
    /// Its centre and size, in pixels of the last capture.
    x: i32,
    y: i32,
    w: i32,
    h: i32,
}

#[derive(Serialize, Default)]
pub struct Element {
    role: String,
    label: String,
    /// A text field or text area.
    text: bool,
    /// A password field.
    secure: bool,
}

#[derive(Deserialize)]
#[serde(tag = "name", rename_all = "snake_case")]
pub enum Action {
    Click { x: Option<f64>, y: Option<f64>, button: Button, count: i64, modifiers: Option<String> },
    Drag { from: [f64; 2], to: [f64; 2], modifiers: Option<String> },
    Move { x: f64, y: f64 },
    Scroll { x: Option<f64>, y: Option<f64>, dx: i32, dy: i32, modifiers: Option<String> },
    Type { text: String },
    Key { text: String, repeat: u32 },
}

#[derive(Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Button {
    Left,
    Right,
    Middle,
}

const STOPPED: &str = "Stopped by the user.";

fn session(c: &Control) -> Result<Session, String> {
    c.0.lock().unwrap().clone().ok_or_else(|| STOPPED.to_string())
}

fn controlling(c: &Control) -> Result<Session, String> {
    let s = session(c)?;
    if !s.control {
        return Err("The user allowed looking at this app, not controlling it.".into());
    }
    Ok(s)
}

/// Keeps what an action learned, unless the session ended meanwhile.
fn update(c: &Mutex<Option<Session>>, from: &Session, f: impl FnOnce(&mut Session)) {
    if let Some(s) = c.lock().unwrap().as_mut().filter(|s| Arc::ptr_eq(&s.stop, &from.stop)) {
        f(s);
    }
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

/// The running app with this name, or the one in front for "frontmost".
#[tauri::command]
pub async fn computer_find(app: String) -> Result<Option<AppInfo>, String> {
    blocking(move || Ok(imp::find(&app))).await
}

/// Starts a session, opening the app when it isn't running. Call it only after
/// the person approved this app.
#[tauri::command]
pub async fn computer_start(c: State<'_, Control>, app: String, pid: Option<i32>, control: bool) -> Result<AppInfo, String> {
    let info = blocking(move || imp::open(&app, pid)).await?;
    if info.blocked {
        return Err(format!("Mellon never uses {}.", info.name));
    }
    let next = Session { pid: info.pid, control, front: false, shot: None, at: None, stop: Arc::default() };
    if let Some(old) = c.0.lock().unwrap().replace(next) {
        old.stop.store(true, Ordering::SeqCst);
    }
    Ok(info)
}

/// Captures the app's windows, or one region of the last capture up close.
#[tauri::command]
pub async fn computer_screenshot(c: State<'_, Control>, region: Option<[f64; 4]>) -> Result<Capture, String> {
    let s = session(&c)?;
    let state = c.0.clone();
    blocking(move || {
        let (capture, shot) = imp::capture(s.pid, region, s.shot)?;
        if region.is_none() {
            update(&state, &s, |s| s.shot = Some(shot));
        }
        Ok(capture)
    })
    .await
}

/// What is at a point of the last capture, or what has the keyboard focus.
#[tauri::command]
pub async fn computer_inspect(c: State<'_, Control>, point: Option<[f64; 2]>) -> Result<Element, String> {
    let s = session(&c)?;
    blocking(move || {
        let at = match point {
            Some([x, y]) => Some(to_screen(&s, x, y)?),
            None => None,
        };
        Ok(imp::inspect(s.pid, at))
    })
    .await
}

/// The buttons, fields and texts in the last capture, what can be used first.
#[tauri::command]
pub async fn computer_elements(c: State<'_, Control>) -> Result<Vec<Listed>, String> {
    let s = session(&c)?;
    let shot = s.shot.ok_or("Take a screenshot first.")?;
    blocking(move || Ok(imp::elements(s.pid, shot))).await
}

/// Opens a web address in the default browser, in the background, and returns
/// the browser's name.
#[tauri::command]
pub async fn computer_open_url(url: String) -> Result<String, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Only web addresses can be opened.".into());
    }
    blocking(move || imp::open_url(&url)).await
}

/// Gives the focus back to the app behind Mellon, once its window is hidden.
#[tauri::command]
pub async fn give_focus_back() -> Result<(), String> {
    blocking(|| imp::find("frontmost").map_or(Ok(()), |a| imp::activate(a.pid))).await
}

/// Where the person's pointer is, in screen points from the top left.
#[tauri::command]
pub fn pointer_position() -> (f64, f64) {
    imp::pointer()
}

#[tauri::command]
pub async fn computer_act(c: State<'_, Control>, action: Action) -> Result<(), String> {
    let s = controlling(&c)?;
    let state = c.0.clone();
    blocking(move || {
        let at = imp::act(&s, action)?;
        if s.stop.load(Ordering::SeqCst) {
            return Err(STOPPED.into());
        }
        update(&state, &s, |s| s.at = at.or(s.at));
        Ok(())
    })
    .await
}

/// Chooses an item of the app's menu bar, e.g. ["File", "Save"].
#[tauri::command]
pub async fn computer_menu(c: State<'_, Control>, path: Vec<String>) -> Result<(), String> {
    let s = controlling(&c)?;
    blocking(move || imp::menu(s.pid, &path)).await
}

/// Brings the app to the front and uses the real pointer from here on.
#[tauri::command]
pub async fn computer_front(c: State<'_, Control>) -> Result<(), String> {
    let s = controlling(&c)?;
    let state = c.0.clone();
    blocking(move || {
        imp::activate(s.pid)?;
        update(&state, &s, |s| s.front = true);
        Ok(())
    })
    .await
}

#[tauri::command]
pub fn computer_stop(c: State<'_, Control>) {
    if let Some(s) = c.0.lock().unwrap().take() {
        s.stop.store(true, Ordering::SeqCst);
    }
}

fn to_screen(s: &Session, x: f64, y: f64) -> Result<(f64, f64), String> {
    let shot = s.shot.ok_or("Take a screenshot first.")?;
    let (px, py) = (x / shot.scale, y / shot.scale);
    if px < 0.0 || py < 0.0 || px > shot.w || py > shot.h {
        return Err("That point is outside the last screenshot.".into());
    }
    Ok((shot.x + px, shot.y + py))
}

/// Never used, whatever the person or the model asks: places that hold
/// passwords or change the security of the Mac.
fn is_blocked(bundle: &str) -> bool {
    const BLOCKED: [&str; 13] = [
        "run.mellon",
        "com.apple.keychainaccess",
        "com.apple.passwords",
        "com.apple.systempreferences",
        "com.apple.securityagent",
        "com.apple.localauthentication",
        "com.1password",
        "com.agilebits",
        "com.bitwarden",
        "com.dashlane",
        "com.lastpass",
        "com.callpod.keeper",
        "org.keepassxc",
    ];
    let b = bundle.to_lowercase();
    BLOCKED.iter().any(|x| b.starts_with(x))
}

/// Splits "cmd+shift+s" into modifiers and the key. "+" alone is a key.
fn split_combo(combo: &str) -> Result<(Vec<Modifier>, Option<String>), String> {
    let mut mods = vec![];
    let mut key = None;
    let parts: Vec<&str> = if combo == "+" {
        vec!["+"]
    } else if let Some(rest) = combo.strip_suffix("++") {
        rest.split('+').chain(["+"]).collect()
    } else {
        combo.split('+').collect()
    };
    for part in parts {
        let m = match part.trim().to_lowercase().as_str() {
            "cmd" | "command" | "super" | "meta" | "win" | "super_l" | "super_r" => Modifier::Cmd,
            "ctrl" | "control" | "control_l" | "control_r" => Modifier::Ctrl,
            "alt" | "option" | "opt" | "alt_l" | "alt_r" => Modifier::Alt,
            "shift" | "shift_l" | "shift_r" => Modifier::Shift,
            "" => return Err(format!("Unknown key: {combo}")),
            _ if key.is_some() => return Err(format!("One key at a time: {combo}")),
            _ => {
                key = Some(part.trim().to_string());
                continue;
            }
        };
        mods.push(m);
    }
    Ok((mods, key))
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Modifier {
    Cmd,
    Ctrl,
    Alt,
    Shift,
}

/// Virtual key codes of a US layout. Letters used in shortcuts sit in the same
/// place on most Latin layouts; plain text never goes through here.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn key_code(name: &str) -> Option<u16> {
    let n = name.to_lowercase();
    Some(match n.as_str() {
        "return" | "enter" | "kp_enter" => 36,
        "tab" => 48,
        "space" | " " => 49,
        "backspace" => 51,
        "delete" => 117,
        "escape" | "esc" => 53,
        "left" => 123,
        "right" => 124,
        "down" => 125,
        "up" => 126,
        "home" => 115,
        "end" => 119,
        "page_up" | "pageup" | "prior" => 116,
        "page_down" | "pagedown" | "next" => 121,
        "f1" => 122,
        "f2" => 120,
        "f3" => 99,
        "f4" => 118,
        "f5" => 96,
        "f6" => 97,
        "f7" => 98,
        "f8" => 100,
        "f9" => 101,
        "f10" => 109,
        "f11" => 103,
        "f12" => 111,
        "minus" => 27,
        "plus" | "equal" => 24,
        "comma" => 43,
        "period" => 47,
        "slash" => 44,
        _ => {
            let mut chars = n.chars();
            let c = chars.next()?;
            if chars.next().is_some() {
                return None;
            }
            const CODES: [(char, u16); 48] = [
                ('a', 0), ('s', 1), ('d', 2), ('f', 3), ('h', 4), ('g', 5), ('z', 6), ('x', 7), ('c', 8), ('v', 9),
                ('b', 11), ('q', 12), ('w', 13), ('e', 14), ('r', 15), ('y', 16), ('t', 17), ('1', 18), ('2', 19),
                ('3', 20), ('4', 21), ('6', 22), ('5', 23), ('=', 24), ('9', 25), ('7', 26), ('-', 27), ('8', 28),
                ('0', 29), (']', 30), ('o', 31), ('u', 32), ('[', 33), ('i', 34), ('p', 35), ('l', 37), ('j', 38),
                ('\'', 39), ('k', 40), (';', 41), ('\\', 42), (',', 43), ('/', 44), ('n', 45), ('m', 46), ('.', 47),
                ('`', 50), ('+', 24),
            ];
            CODES.iter().find(|(k, _)| *k == c)?.1
        }
    })
}

#[cfg(target_os = "macos")]
mod imp {
    use super::*;
    use crate::picker::imp::{
        AX_OK, AXUIElementCopyElementAtPosition, AXUIElementCreateApplication, AXUIElementRef, AX_VALUE_CGPOINT, AX_VALUE_CGSIZE, attr, num, pair_of, string, text,
    };
    use core_foundation::array::{CFArray, CFArrayRef};
    use core_foundation::base::{CFRelease, CFType, CFTypeRef, TCFType};
    use core_foundation::boolean::CFBoolean;
    use core_foundation::data::{CFData, CFMutableDataRef};
    use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
    use core_foundation::number::CFNumber;
    use core_foundation::string::{CFString, CFStringRef};
    use core_graphics::base::kCGImageAlphaNoneSkipLast;
    use core_graphics::color_space::CGColorSpace;
    use core_graphics::context::CGContext;
    use core_graphics::event::{CGEvent, CGEventFlags, CGEventTapLocation, CGEventType, CGMouseButton, EventField, ScrollEventUnit};
    use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};
    use core_graphics::geometry::{CGPoint, CGRect, CGSize};
    use core_graphics::image::CGImage;
    use core_graphics::window::{
        copy_window_info, create_image_from_array, kCGNullWindowID, kCGWindowAlpha, kCGWindowBounds, kCGWindowImageBestResolution,
        kCGWindowImageBoundsIgnoreFraming, kCGWindowLayer, kCGWindowListExcludeDesktopElements, kCGWindowListOptionOnScreenOnly,
        kCGWindowNumber, kCGWindowOwnerName, kCGWindowOwnerPID,
    };
    use foreign_types::ForeignType;
    use objc2_app_kit::{NSApplicationActivationOptions, NSApplicationActivationPolicy, NSRunningApplication, NSWorkspace};
    use objc2_foundation::{NSString, NSURL};
    use std::time::{Duration, Instant};

    /// The model reads an app window well at this size; zoom covers small text.
    const MAX_EDGE: f64 = 1568.0;
    /// kCGMouseEventWindowUnderMousePointer, and ...ThatCanHandleThisEvent.
    const WINDOW_FIELDS: [u32; 2] = [91, 92];
    const AX_CANNOT_COMPLETE: i32 = -25204;

    #[link(name = "ApplicationServices", kind = "framework")]
    unsafe extern "C" {
        fn AXUIElementPerformAction(el: AXUIElementRef, action: CFStringRef) -> i32;
        fn AXUIElementCopyActionNames(el: AXUIElementRef, out: *mut CFArrayRef) -> i32;
        fn AXUIElementSetAttributeValue(el: AXUIElementRef, attr: CFStringRef, value: CFTypeRef) -> i32;
        fn AXUIElementIsAttributeSettable(el: AXUIElementRef, attr: CFStringRef, out: *mut u8) -> i32;
        fn AXUIElementCopyMultipleAttributeValues(el: AXUIElementRef, names: CFArrayRef, options: u32, out: *mut CFArrayRef) -> i32;
        fn AXUIElementSetMessagingTimeout(el: AXUIElementRef, seconds: f32) -> i32;
    }

    #[link(name = "ImageIO", kind = "framework")]
    unsafe extern "C" {
        fn CGImageDestinationCreateWithData(data: CFMutableDataRef, kind: CFStringRef, count: usize, options: CFDictionaryRef) -> CFTypeRef;
        fn CGImageDestinationAddImage(dest: CFTypeRef, image: *mut core_graphics::sys::CGImage, props: CFDictionaryRef);
        fn CGImageDestinationFinalize(dest: CFTypeRef) -> bool;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFDataCreateMutable(alloc: CFTypeRef, capacity: isize) -> CFMutableDataRef;
    }

    // Apps

    fn info(a: &NSRunningApplication) -> AppInfo {
        let bundle = a.bundleIdentifier().map(|s| s.to_string()).unwrap_or_default();
        let pid = a.processIdentifier();
        AppInfo {
            name: a.localizedName().map(|s| s.to_string()).unwrap_or_else(|| bundle.clone()),
            blocked: pid == std::process::id() as i32 || is_blocked(&bundle),
            bundle,
            pid,
        }
    }

    pub fn find(name: &str) -> Option<AppInfo> {
        let q = name.trim().to_lowercase();
        if q.is_empty() {
            return None;
        }
        if q == "frontmost" {
            let me = std::process::id() as i32;
            let pid = windows().into_iter().find(|w| w.layer == 0 && w.pid != me && w.w > 100.0 && w.h > 60.0)?.pid;
            return NSRunningApplication::runningApplicationWithProcessIdentifier(pid).map(|a| info(&a));
        }
        let apps: Vec<AppInfo> = NSWorkspace::sharedWorkspace()
            .runningApplications()
            .iter()
            .filter(|a| a.activationPolicy() == NSApplicationActivationPolicy::Regular)
            .map(|a| info(&a))
            .collect();
        apps.iter()
            .find(|a| a.name.to_lowercase() == q || a.bundle.to_lowercase() == q)
            .or_else(|| apps.iter().find(|a| a.name.to_lowercase().contains(&q)))
            .cloned()
    }

    pub fn open(name: &str, pid: Option<i32>) -> Result<AppInfo, String> {
        let running = |pid| NSRunningApplication::runningApplicationWithProcessIdentifier(pid).map(|a| info(&a));
        let mut found = match pid {
            Some(p) => Some(running(p).ok_or("That app was closed.")?),
            None => find(name),
        };
        if found.as_ref().is_some_and(|a| a.blocked) {
            return Ok(found.unwrap());
        }
        let has_window = |a: &AppInfo| windows().iter().any(|w| w.pid == a.pid && w.layer == 0);
        if !found.as_ref().is_some_and(has_window) {
            // `open` also brings back the window of a running app that has none.
            let mut cmd = std::process::Command::new("/usr/bin/open");
            match &found {
                Some(a) if !a.bundle.is_empty() => cmd.args(["-g", "-b", &a.bundle]),
                _ if name.contains('/') => return Err("Use the app's name, not a path.".into()),
                _ => cmd.args(["-g", "-a", name]),
            };
            if !cmd.output().map_err(|e| e.to_string())?.status.success() {
                return Err(format!("No app called {name} on this Mac. Try its English name."));
            }
            let until = Instant::now() + Duration::from_secs(10);
            while Instant::now() < until {
                found = match &found {
                    Some(a) => running(a.pid),
                    None => find(name),
                };
                if found.as_ref().is_some_and(|a| a.blocked || has_window(a)) {
                    break;
                }
                std::thread::sleep(Duration::from_millis(200));
            }
        }
        let a = found.ok_or_else(|| format!("{name} did not open."))?;
        // Electron apps describe their contents only when asked to.
        unsafe {
            let app = app_element(a.pid);
            set(app.as_CFTypeRef(), "AXManualAccessibility", CFBoolean::true_value().as_CFTypeRef());
        }
        Ok(a)
    }

    pub fn activate(pid: i32) -> Result<(), String> {
        let app = NSRunningApplication::runningApplicationWithProcessIdentifier(pid).ok_or("The app was closed.")?;
        app.unhide();
        #[allow(deprecated)]
        app.activateWithOptions(NSApplicationActivationOptions::ActivateIgnoringOtherApps);
        // macOS may refuse an activation asked by a background app; this one it honors.
        unsafe { set(app_element(pid).as_CFTypeRef(), "AXFrontmost", CFBoolean::true_value().as_CFTypeRef()) };
        let until = Instant::now() + Duration::from_secs(3);
        while Instant::now() < until {
            if find("frontmost").is_some_and(|a| a.pid == pid) {
                return Ok(());
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        Err("The app did not come to the front.".into())
    }

    // Windows and captures

    struct Win {
        id: u32,
        pid: i32,
        owner: String,
        layer: i32,
        x: f64,
        y: f64,
        w: f64,
        h: f64,
    }

    impl Win {
        fn contains(&self, x: f64, y: f64) -> bool {
            x >= self.x && x < self.x + self.w && y >= self.y && y < self.y + self.h
        }
        fn touches(&self, o: &Win) -> bool {
            self.x < o.x + o.w && o.x < self.x + self.w && self.y < o.y + o.h && o.y < self.y + self.h
        }
    }

    /// Visible windows of every app, front to back.
    fn windows() -> Vec<Win> {
        let Some(list) = copy_window_info(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID) else {
            return vec![];
        };
        list.iter()
            .filter_map(|item| unsafe {
                let d: CFDictionary<CFString, CFType> = CFDictionary::wrap_under_get_rule(*item as CFDictionaryRef);
                let b = d.find(&CFString::wrap_under_get_rule(kCGWindowBounds))?;
                let b: CFDictionary<CFString, CFType> = CFDictionary::wrap_under_get_rule(b.as_CFTypeRef() as CFDictionaryRef);
                let get = |k: &'static str| b.find(CFString::from_static_string(k))?.downcast::<CFNumber>()?.to_f64();
                let w = Win {
                    id: num(&d, kCGWindowNumber)? as u32,
                    pid: num(&d, kCGWindowOwnerPID)? as i32,
                    owner: text(&d, kCGWindowOwnerName),
                    layer: num(&d, kCGWindowLayer)? as i32,
                    x: get("X")?,
                    y: get("Y")?,
                    w: get("Width")?,
                    h: get("Height")?,
                };
                (num(&d, kCGWindowAlpha).unwrap_or(1.0) > 0.0 && w.w > 1.0 && w.h > 1.0).then_some(w)
            })
            .collect()
    }

    /// The app's front window with its menus, sheets and panels.
    fn app_windows(pid: i32) -> Result<Vec<Win>, String> {
        let mut all: Vec<Win> = windows().into_iter().filter(|w| w.pid == pid && !(24..=25).contains(&w.layer)).collect();
        let front = all
            .iter()
            .position(|w| w.layer == 0 && w.w >= 100.0 && w.h >= 60.0)
            .ok_or("The app has no visible window. It may be minimized or on another desktop.")?;
        let f = Win { owner: String::new(), ..all[front] };
        all.retain(|w| w.layer != 0 || w.touches(&f));
        Ok(all)
    }

    pub fn capture(pid: i32, region: Option<[f64; 4]>, last: Option<Shot>) -> Result<(Capture, Shot), String> {
        if !core_graphics::access::ScreenCaptureAccess.preflight() {
            return Err("Screen Recording permission is off.".into());
        }
        let wins = app_windows(pid)?;
        let (x, y, w, h) = match region {
            Some([x0, y0, x1, y1]) => {
                let s = last.ok_or("Take a screenshot first.")?;
                let (x0, x1) = (x0.clamp(0.0, s.w * s.scale), x1.clamp(0.0, s.w * s.scale));
                let (y0, y1) = (y0.clamp(0.0, s.h * s.scale), y1.clamp(0.0, s.h * s.scale));
                if x1 - x0 < 2.0 || y1 - y0 < 2.0 {
                    return Err("Empty region.".into());
                }
                (s.x + x0 / s.scale, s.y + y0 / s.scale, (x1 - x0) / s.scale, (y1 - y0) / s.scale)
            }
            None => {
                let x = wins.iter().map(|w| w.x).fold(f64::MAX, f64::min);
                let y = wins.iter().map(|w| w.y).fold(f64::MAX, f64::min);
                let r = wins.iter().map(|w| w.x + w.w).fold(f64::MIN, f64::max);
                let b = wins.iter().map(|w| w.y + w.h).fold(f64::MIN, f64::max);
                (x, y, r - x, b - y)
            }
        };
        let ids: Vec<*const std::ffi::c_void> = wins.iter().map(|w| w.id as usize as *const _).collect();
        // The array holds window numbers, not objects: no retain callbacks.
        let array: CFArray = unsafe {
            CFArray::wrap_under_create_rule(core_foundation::array::CFArrayCreate(
                std::ptr::null(),
                ids.as_ptr(),
                ids.len() as isize,
                std::ptr::null(),
            ))
        };
        let image = create_image_from_array(
            CGRect::new(&CGPoint::new(x, y), &CGSize::new(w, h)),
            array,
            kCGWindowImageBoundsIgnoreFraming | kCGWindowImageBestResolution,
        )
        .ok_or("Screen capture failed.")?;
        // Zoomed regions grow to the same size, so small text becomes readable.
        let mut scale = MAX_EDGE / w.max(h);
        if region.is_none() {
            scale = scale.min(image.width() as f64 / w);
        }
        let (pw, ph) = ((w * scale).round().max(1.0) as usize, (h * scale).round().max(1.0) as usize);
        let data = jpeg(&image, pw, ph)?;
        Ok((Capture { data, width: pw, height: ph, x, y, scale }, Shot { x, y, w, h, scale }))
    }

    fn jpeg(image: &CGImage, w: usize, h: usize) -> Result<String, String> {
        use base64::Engine;
        let ctx = CGContext::create_bitmap_context(None, w, h, 8, 0, &CGColorSpace::create_device_rgb(), kCGImageAlphaNoneSkipLast);
        let all = CGRect::new(&CGPoint::new(0.0, 0.0), &CGSize::new(w as f64, h as f64));
        ctx.set_rgb_fill_color(1.0, 1.0, 1.0, 1.0);
        ctx.fill_rect(all);
        ctx.draw_image(all, image);
        let small = ctx.create_image().ok_or("Screen capture failed.")?;
        unsafe {
            let data = CFDataCreateMutable(std::ptr::null(), 0);
            let owned = CFData::wrap_under_create_rule(data as _);
            let dest = CGImageDestinationCreateWithData(data, CFString::from_static_string("public.jpeg").as_concrete_TypeRef(), 1, std::ptr::null());
            if dest.is_null() {
                return Err("Could not encode the capture.".into());
            }
            let quality = CFDictionary::from_CFType_pairs(&[(
                CFString::from_static_string("kCGImageDestinationLossyCompressionQuality"),
                CFNumber::from(0.8),
            )]);
            CGImageDestinationAddImage(dest, small.as_ptr(), quality.as_concrete_TypeRef());
            let ok = CGImageDestinationFinalize(dest);
            CFRelease(dest);
            if !ok {
                return Err("Could not encode the capture.".into());
            }
            Ok(base64::engine::general_purpose::STANDARD.encode(owned.bytes()))
        }
    }

    // Accessibility

    fn app_element(pid: i32) -> CFType {
        unsafe {
            let app = CFType::wrap_under_create_rule(AXUIElementCreateApplication(pid));
            // A press that opens a menu doesn't return until it closes.
            AXUIElementSetMessagingTimeout(app.as_CFTypeRef(), 1.5);
            app
        }
    }

    unsafe fn set(el: AXUIElementRef, name: &'static str, value: CFTypeRef) -> bool {
        unsafe { AXUIElementSetAttributeValue(el, CFString::from_static_string(name).as_concrete_TypeRef(), value) == AX_OK }
    }

    unsafe fn settable(el: AXUIElementRef, name: &'static str) -> bool {
        let mut out = 0u8;
        unsafe { AXUIElementIsAttributeSettable(el, CFString::from_static_string(name).as_concrete_TypeRef(), &mut out) == AX_OK && out != 0 }
    }

    unsafe fn perform(el: AXUIElementRef, action: &'static str) -> bool {
        let mut names: CFArrayRef = std::ptr::null();
        unsafe {
            if AXUIElementCopyActionNames(el, &mut names) != AX_OK || names.is_null() {
                return false;
            }
            let names: CFArray<CFString> = CFArray::wrap_under_create_rule(names);
            if !names.iter().any(|n| *n == action) {
                return false;
            }
            AXUIElementSetMessagingTimeout(el, 1.5);
            let r = AXUIElementPerformAction(el, CFString::from_static_string(action).as_concrete_TypeRef());
            r == AX_OK || r == AX_CANNOT_COMPLETE
        }
    }

    fn element_at(pid: i32, (x, y): (f64, f64)) -> Option<CFType> {
        let app = app_element(pid);
        let mut el: AXUIElementRef = std::ptr::null();
        unsafe {
            (AXUIElementCopyElementAtPosition(app.as_CFTypeRef(), x as f32, y as f32, &mut el) == AX_OK && !el.is_null())
                .then(|| CFType::wrap_under_create_rule(el))
        }
    }

    fn focused(pid: i32) -> Option<CFType> {
        unsafe { attr(app_element(pid).as_CFTypeRef(), "AXFocusedUIElement") }
    }

    fn describe(el: &CFType) -> Element {
        let r = el.as_CFTypeRef();
        unsafe {
            let role = string(r, "AXRole");
            let secure = string(r, "AXSubrole") == "AXSecureTextField";
            let text = matches!(role.as_str(), "AXTextField" | "AXTextArea" | "AXComboBox" | "AXSearchField");
            // What is inside a text field is content, not its name.
            let mut label = ["AXTitle", "AXDescription", "AXHelp"].into_iter().map(|a| string(r, a)).find(|s| !s.trim().is_empty());
            if label.is_none() && !text {
                label = Some(string(r, "AXValue"));
            }
            Element { label: label.unwrap_or_default().trim().chars().take(120).collect(), role, text, secure }
        }
    }

    const PRESSABLE: [&str; 9] = [
        "AXButton", "AXCheckBox", "AXRadioButton", "AXPopUpButton", "AXMenuButton", "AXMenuItem", "AXMenuBarItem", "AXLink", "AXDisclosureTriangle",
    ];

    /// The control or text field an element belongs to: a click on a button's
    /// icon or caption is a click on the button.
    fn control(el: CFType) -> (CFType, Element) {
        let first = (el.clone(), describe(&el));
        let mut cur = el;
        for _ in 0..5 {
            let d = describe(&cur);
            if d.text || PRESSABLE.contains(&d.role.as_str()) {
                let label = if d.label.is_empty() { first.1.label.clone() } else { d.label.clone() };
                return (cur, Element { label, ..d });
            }
            match unsafe { attr(cur.as_CFTypeRef(), "AXParent") } {
                Some(p) => cur = p,
                None => break,
            }
        }
        first
    }

    pub fn inspect(pid: i32, at: Option<(f64, f64)>) -> Element {
        match at {
            Some(p) => element_at(pid, p).map(|e| control(e).1),
            None => focused(pid).map(|e| describe(&e)),
        }
        .unwrap_or_default()
    }

    /// Presses a button-like element or focuses a text field without events.
    fn ax_click(pid: i32, at: (f64, f64)) -> bool {
        let Some((el, d)) = element_at(pid, at).map(control) else { return false };
        let r = el.as_CFTypeRef();
        unsafe {
            if d.text {
                return set(r, "AXFocused", CFBoolean::true_value().as_CFTypeRef()) && focused(pid).is_some_and(|f| f == el);
            }
            PRESSABLE.contains(&d.role.as_str()) && perform(r, "AXPress")
        }
    }

    /// Inserts text at the caret of the focused field and checks that it landed.
    fn ax_type(pid: i32, text: &str) -> bool {
        let Some(el) = focused(pid) else { return false };
        let r = el.as_CFTypeRef();
        unsafe {
            if !describe(&el).text || !settable(r, "AXSelectedText") {
                return false;
            }
            let before = string(r, "AXValue");
            if !set(r, "AXSelectedText", CFString::new(text).as_CFTypeRef()) {
                return false;
            }
            // Web-based fields update a moment later.
            for _ in 0..25 {
                if string(r, "AXValue") != before {
                    return true;
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            false
        }
    }

    pub fn menu(pid: i32, path: &[String]) -> Result<(), String> {
        if path.len() < 2 {
            return Err("Give the menu and the item, e.g. [\"File\", \"Save\"].".into());
        }
        let mut cur = unsafe { attr(app_element(pid).as_CFTypeRef(), "AXMenuBar") }.ok_or("This app has no menu bar.")?;
        let clean = |s: &str| s.trim().trim_end_matches(['…', '.']).to_lowercase();
        for name in path {
            let mut items = children(&cur);
            // A menu item holds its submenu as a single AXMenu child.
            if items.len() == 1 && unsafe { string(items[0].as_CFTypeRef(), "AXRole") } == "AXMenu" {
                items = children(&items[0]);
            }
            let titles: Vec<String> = items.iter().map(|i| unsafe { string(i.as_CFTypeRef(), "AXTitle") }).collect();
            let i = titles.iter().position(|t| clean(t) == clean(name)).ok_or_else(|| {
                let there: Vec<&str> = titles.iter().map(String::as_str).filter(|t| !t.is_empty() && *t != "Apple").collect();
                format!("No menu item {name:?}. There is: {}", there.join(", "))
            })?;
            cur = items.swap_remove(i);
        }
        unsafe {
            let off = attr(cur.as_CFTypeRef(), "AXEnabled").and_then(|v| v.downcast::<CFBoolean>()).is_some_and(|b| b == CFBoolean::false_value());
            if off {
                return Err("That menu item is disabled now.".into());
            }
            if perform(cur.as_CFTypeRef(), "AXPress") { Ok(()) } else { Err("The menu item did not respond.".into()) }
        }
    }

    fn children(el: &CFType) -> Vec<CFType> {
        unsafe {
            let Some(v) = attr(el.as_CFTypeRef(), "AXChildren") else { return vec![] };
            if !v.instance_of::<CFArray>() {
                return vec![];
            }
            let a: CFArray<CFType> = CFArray::wrap_under_get_rule(v.as_CFTypeRef() as CFArrayRef);
            a.iter().map(|c| c.clone()).collect()
        }
    }

    // The list of elements, after Freefall's element table (MIT): one walk of
    // the windows in the capture, never into a password field.

    const NAMES: [&str; 11] = [
        "AXRole", "AXSubrole", "AXTitle", "AXDescription", "AXPlaceholderValue", "AXHelp", "AXValue", "AXEnabled", "AXPosition", "AXSize", "AXChildren",
    ];
    const MAX_LISTED: usize = 150;
    const MAX_NODES: usize = 3000;
    const MAX_WALK: Duration = Duration::from_millis(700);

    /// Several attributes in one call: each call waits for the other app.
    fn attrs(el: &CFType, names: &CFArray<CFString>) -> Option<Vec<CFType>> {
        let mut out: CFArrayRef = std::ptr::null();
        unsafe {
            if AXUIElementCopyMultipleAttributeValues(el.as_CFTypeRef(), names.as_concrete_TypeRef(), 0, &mut out) != AX_OK || out.is_null() {
                return None;
            }
            let a: CFArray<CFType> = CFArray::wrap_under_create_rule(out);
            Some(a.iter().map(|v| v.clone()).collect())
        }
    }

    struct Walk {
        names: CFArray<CFString>,
        shot: Shot,
        until: Instant,
        nodes: usize,
        found: Vec<Listed>,
    }

    impl Walk {
        fn visit(&mut self, el: &CFType, on_top: bool, depth: usize) {
            self.nodes += 1;
            if depth > 60 || self.nodes > MAX_NODES || Instant::now() > self.until {
                return;
            }
            let Some(v) = attrs(el, &self.names).filter(|v| v.len() == NAMES.len()) else { return };
            let s = |i: usize| v[i].downcast::<CFString>().map(|s| s.to_string()).unwrap_or_default();
            let (role, subrole) = (s(0), s(1));
            if role == "AXMenuBar" || role == "AXSecureTextField" || subrole == "AXSecureTextField" {
                return;
            }
            let on_top = on_top
                || matches!(role.as_str(), "AXMenu" | "AXPopover" | "AXSheet" | "AXDialog")
                || matches!(subrole.as_str(), "AXDialog" | "AXSystemDialog" | "AXApplicationDialog" | "AXApplicationAlertDialog");
            if let (Some((x, y)), Some((w, h))) = (pair_of(&v[8], AX_VALUE_CGPOINT), pair_of(&v[9], AX_VALUE_CGSIZE)) {
                let shot = self.shot;
                // Scrolled out of sight, with all it holds.
                if w > 0.0 && h > 0.0 && (x >= shot.x + shot.w || y >= shot.y + shot.h || x + w <= shot.x || y + h <= shot.y) {
                    return;
                }
                self.list(&role, &v, (x + w / 2.0, y + h / 2.0), (w, h), on_top);
            }
            if PRESSABLE.contains(&role.as_str()) && role != "AXMenuItem" && role != "AXPopUpButton" {
                return;
            }
            if !v[10].instance_of::<CFArray>() {
                return;
            }
            let kids: CFArray<CFType> = unsafe { CFArray::wrap_under_get_rule(v[10].as_CFTypeRef() as CFArrayRef) };
            for k in kids.iter() {
                self.visit(&k, on_top, depth + 1);
            }
        }

        fn list(&mut self, role: &str, v: &[CFType], (cx, cy): (f64, f64), (w, h): (f64, f64), on_top: bool) {
            let shot = self.shot;
            let inside = cx >= shot.x && cy >= shot.y && cx < shot.x + shot.w && cy < shot.y + shot.h;
            let usable = usable(role);
            if w <= 1.0 || h <= 1.0 || !inside || !(usable || matches!(role, "AXStaticText" | "AXHeading" | "AXImage" | "AXRow" | "AXCell")) {
                return;
            }
            let s = |i: usize| v[i].downcast::<CFString>().map(|s| s.to_string()).unwrap_or_default();
            let short = |s: &str, n| s.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(n).collect::<String>();
            let value = s(6);
            let mut label = (2..6).map(s).find(|t| !t.trim().is_empty()).unwrap_or_default();
            let mut held = String::new();
            if role == "AXStaticText" {
                label = if label.is_empty() { value } else { label };
            } else if usable {
                held = match v[6].downcast::<CFNumber>().and_then(|n| n.to_i64()) {
                    Some(n) => if n != 0 { "on".into() } else { "off".into() },
                    None => value,
                };
            }
            if label.trim().is_empty() && !matches!(role, "AXTextField" | "AXTextArea" | "AXComboBox" | "AXSearchField") {
                return;
            }
            self.found.push(Listed {
                role: role.trim_start_matches("AX").into(),
                label: short(&label, 80),
                value: ending(&held),
                enabled: v[7].downcast::<CFBoolean>().is_none_or(|b| b == CFBoolean::true_value()),
                on_top,
                x: ((cx - shot.x) * shot.scale).round() as i32,
                y: ((cy - shot.y) * shot.scale).round() as i32,
                w: (w * shot.scale).round() as i32,
                h: (h * shot.scale).round() as i32,
            });
        }
    }

    /// What a field holds, with its lines. Of a long text, the end: that is
    /// where typing goes on.
    fn ending(text: &str) -> String {
        const MOST: usize = 300;
        let text = text.trim_end_matches(' ');
        match text.chars().count().checked_sub(MOST) {
            Some(extra) if extra > 0 => format!("…{}", text.chars().skip(extra).collect::<String>()),
            _ => text.into(),
        }
    }

    fn usable(role: &str) -> bool {
        PRESSABLE.contains(&role) || matches!(role, "AXTextField" | "AXTextArea" | "AXComboBox" | "AXSearchField" | "AXSlider" | "AXIncrementor" | "AXTab")
    }

    pub fn elements(pid: i32, shot: Shot) -> Vec<Listed> {
        let names: Vec<CFString> = NAMES.iter().map(|n| CFString::from_static_string(n)).collect();
        let mut w = Walk { names: CFArray::from_CFTypes(&names), shot, until: Instant::now() + MAX_WALK, nodes: 0, found: vec![] };
        let app = app_element(pid);
        for top in children(&app) {
            w.visit(&top, false, 0);
        }
        // What is on top first, then what can be used, each in reading order.
        let rank = |e: &Listed| (!e.on_top, !usable(&format!("AX{}", e.role)), !e.enabled, e.y / 12, e.x);
        w.found.sort_by_key(rank);
        w.found.dedup_by(|a, b| a.label == b.label && a.role == b.role && (a.x - b.x).abs() < 3 && (a.y - b.y).abs() < 3);
        w.found.truncate(MAX_LISTED);
        w.found
    }

    pub fn open_url(url: &str) -> Result<String, String> {
        let address = NSURL::URLWithString(&NSString::from_str(url)).ok_or("That is not a web address.")?;
        let app = NSWorkspace::sharedWorkspace().URLForApplicationToOpenURL(&address).ok_or("No browser is set on this Mac.")?;
        let path = app.path().map(|p| p.to_string()).unwrap_or_default();
        let name = std::path::Path::new(&path).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
        let done = std::process::Command::new("/usr/bin/open").args(["-g", "-a", &path, "--", url]).status();
        if done.is_ok_and(|s| s.success()) { Ok(name) } else { Err("The browser did not open the address.".into()) }
    }

    pub fn pointer() -> (f64, f64) {
        CGEventSource::new(CGEventSourceStateID::CombinedSessionState)
            .and_then(CGEvent::new)
            .map(|e| (e.location().x, e.location().y))
            .unwrap_or_default()
    }

    // Input

    fn flags(mods: &[Modifier]) -> CGEventFlags {
        mods.iter().fold(CGEventFlags::CGEventFlagNull, |f, m| {
            f | match m {
                Modifier::Cmd => CGEventFlags::CGEventFlagCommand,
                Modifier::Ctrl => CGEventFlags::CGEventFlagControl,
                Modifier::Alt => CGEventFlags::CGEventFlagAlternate,
                Modifier::Shift => CGEventFlags::CGEventFlagShift,
            }
        })
    }

    struct Poster<'a> {
        s: &'a Session,
        source: CGEventSource,
        flags: CGEventFlags,
    }

    impl Poster<'_> {
        fn new<'a>(s: &'a Session, mods: &[Modifier]) -> Result<Poster<'a>, String> {
            let source = CGEventSource::new(CGEventSourceStateID::Private).map_err(|_| "No event source.")?;
            Ok(Poster { s, source, flags: flags(mods) })
        }

        fn stopped(&self) -> Result<(), String> {
            if self.s.stop.load(Ordering::SeqCst) { Err(STOPPED.into()) } else { Ok(()) }
        }

        /// Pointer events go to the app's window under the point, or through the
        /// real pointer when the app is in front. A real click lands on whatever
        /// is on top, so that has to be this app.
        fn pointer(&self, ev: CGEvent, (x, y): (f64, f64)) -> Result<(), String> {
            ev.set_flags(self.flags);
            let all = windows();
            if self.s.front {
                let top = all.iter().find(|w| !matches!(w.owner.as_str(), "Window Server" | "Dock") && w.contains(x, y));
                if top.is_none_or(|w| w.pid != self.s.pid) {
                    return Err("Another app's window covers that point.".into());
                }
                ev.post(CGEventTapLocation::HID);
            } else {
                let win = all.iter().find(|w| w.pid == self.s.pid && w.contains(x, y)).ok_or("That point is outside the app's windows.")?;
                for f in WINDOW_FIELDS {
                    ev.set_integer_value_field(f, win.id as i64);
                }
                ev.post_to_pid(self.s.pid);
            }
            Ok(())
        }

        fn mouse(&self, kind: CGEventType, button: CGMouseButton, at: (f64, f64), count: i64) -> Result<(), String> {
            let ev = CGEvent::new_mouse_event(self.source.clone(), kind, CGPoint::new(at.0, at.1), button).map_err(|_| "No mouse event.")?;
            ev.set_integer_value_field(EventField::MOUSE_EVENT_CLICK_STATE, count);
            self.pointer(ev, at)
        }

        /// Keys always go to the app's process, also in front: a real Esc would
        /// trigger Mellon's own stop shortcut.
        fn key(&self, code: u16, chars: Option<&str>) -> Result<(), String> {
            for down in [true, false] {
                let ev = CGEvent::new_keyboard_event(self.source.clone(), code, down).map_err(|_| "No key event.")?;
                if let Some(c) = chars {
                    ev.set_string(c);
                }
                ev.set_flags(self.flags);
                ev.post_to_pid(self.s.pid);
                std::thread::sleep(Duration::from_millis(6));
            }
            Ok(())
        }
    }

    /// Runs one action. Returns where the pointer ended up, if it moved.
    pub fn act(s: &Session, action: Action) -> Result<Option<(f64, f64)>, String> {
        let point = |x: Option<f64>, y: Option<f64>| match (x, y) {
            (Some(x), Some(y)) => to_screen(s, x, y),
            _ => s.at.ok_or_else(|| "Give a coordinate.".to_string()),
        };
        let mods = |m: &Option<String>| match m.as_deref().filter(|m| !m.is_empty()) {
            Some(m) => split_combo(m).and_then(|(mods, key)| if key.is_some() { Err(format!("Unknown modifier: {m}")) } else { Ok(mods) }),
            None => Ok(vec![]),
        };
        let pause = |ms| std::thread::sleep(Duration::from_millis(ms));
        match action {
            Action::Click { x, y, button, count, modifiers } => {
                let at = point(x, y)?;
                let mods = mods(&modifiers)?;
                let p = Poster::new(s, &mods)?;
                p.stopped()?;
                if !s.front && button == Button::Left && count == 1 && mods.is_empty() && ax_click(s.pid, at) {
                    return Ok(Some(at));
                }
                let (down, up, b) = match button {
                    Button::Left => (CGEventType::LeftMouseDown, CGEventType::LeftMouseUp, CGMouseButton::Left),
                    Button::Right => (CGEventType::RightMouseDown, CGEventType::RightMouseUp, CGMouseButton::Right),
                    Button::Middle => (CGEventType::OtherMouseDown, CGEventType::OtherMouseUp, CGMouseButton::Center),
                };
                p.mouse(CGEventType::MouseMoved, b, at, 0)?;
                pause(30);
                for n in 1..=count.clamp(1, 3) {
                    p.stopped()?;
                    p.mouse(down, b, at, n)?;
                    pause(20);
                    p.mouse(up, b, at, n)?;
                    pause(40);
                }
                Ok(Some(at))
            }
            Action::Drag { from, to, modifiers } => {
                let (a, b) = (to_screen(s, from[0], from[1])?, to_screen(s, to[0], to[1])?);
                let p = Poster::new(s, &mods(&modifiers)?)?;
                p.stopped()?;
                p.mouse(CGEventType::MouseMoved, CGMouseButton::Left, a, 0)?;
                pause(30);
                p.mouse(CGEventType::LeftMouseDown, CGMouseButton::Left, a, 1)?;
                let mut last = a;
                let mut result = Ok(());
                for i in 1..=20 {
                    let t = i as f64 / 20.0;
                    let at = (a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t);
                    result = p.stopped().and_then(|_| p.mouse(CGEventType::LeftMouseDragged, CGMouseButton::Left, at, 1));
                    if result.is_err() {
                        break;
                    }
                    last = at;
                    pause(12);
                }
                // Whatever happened, never leave the button pressed.
                p.mouse(CGEventType::LeftMouseUp, CGMouseButton::Left, last, 1)?;
                result.map(|_| Some(last))
            }
            Action::Move { x, y } => {
                let at = to_screen(s, x, y)?;
                let p = Poster::new(s, &[])?;
                p.stopped()?;
                p.mouse(CGEventType::MouseMoved, CGMouseButton::Left, at, 0)?;
                Ok(Some(at))
            }
            Action::Scroll { x, y, dx, dy, modifiers } => {
                let at = match (x, y, s.shot) {
                    // Without a point, scroll the middle of the window.
                    (None, _, Some(shot)) if s.at.is_none() => (shot.x + shot.w / 2.0, shot.y + shot.h / 2.0),
                    _ => point(x, y)?,
                };
                let p = Poster::new(s, &mods(&modifiers)?)?;
                if s.front {
                    p.mouse(CGEventType::MouseMoved, CGMouseButton::Left, at, 0)?;
                }
                for _ in 0..dx.abs().max(dy.abs()).min(50) {
                    p.stopped()?;
                    let ev = CGEvent::new_scroll_event(p.source.clone(), ScrollEventUnit::LINE, 2, dy.signum() * 3, dx.signum() * 3, 0)
                        .map_err(|_| "No scroll event.")?;
                    ev.set_location(CGPoint::new(at.0, at.1));
                    p.pointer(ev, at)?;
                    pause(15);
                }
                Ok(Some(at))
            }
            Action::Type { text } => {
                if inspect(s.pid, None).secure {
                    return Err("That is a password field. Ask the user to fill it in.".into());
                }
                let p = Poster::new(s, &[])?;
                p.stopped()?;
                if !text.contains('\n') && ax_type(s.pid, &text) {
                    return Ok(None);
                }
                for c in text.chars() {
                    p.stopped()?;
                    match c {
                        '\n' => p.key(36, None)?,
                        '\t' => p.key(48, None)?,
                        _ => p.key(0, Some(c.encode_utf8(&mut [0; 4])))?,
                    }
                }
                Ok(None)
            }
            Action::Key { text, repeat } => {
                let (mods, key) = split_combo(text.trim())?;
                let key = key.ok_or_else(|| format!("Give a key with {text}."))?;
                let code = key_code(&key).ok_or_else(|| format!("Unknown key: {key}"))?;
                let p = Poster::new(s, &mods)?;
                // An app in the background ignores Select All as a shortcut.
                if !s.front && mods == [Modifier::Cmd] && code == 0 && select_all(s.pid) {
                    return Ok(None);
                }
                for _ in 0..repeat.clamp(1, 100) {
                    p.stopped()?;
                    if !s.front && mods.is_empty() && code == 36 {
                        if let Some(f) = focused(s.pid) {
                            if unsafe { perform(f.as_CFTypeRef(), "AXConfirm") } {
                                continue;
                            }
                        }
                    }
                    p.key(code, None)?;
                }
                Ok(None)
            }
        }
    }

    fn select_all(pid: i32) -> bool {
        #[repr(C)]
        struct CFRange {
            at: isize,
            len: isize,
        }
        #[link(name = "ApplicationServices", kind = "framework")]
        unsafe extern "C" {
            fn AXValueCreate(kind: u32, value: *const std::ffi::c_void) -> CFTypeRef;
        }
        const AX_VALUE_CFRANGE: u32 = 4;
        let Some(el) = focused(pid) else { return false };
        let d = describe(&el);
        if !d.text || d.secure {
            return false;
        }
        unsafe {
            let len = string(el.as_CFTypeRef(), "AXValue").encode_utf16().count() as isize;
            let range = CFRange { at: 0, len };
            let v = AXValueCreate(AX_VALUE_CFRANGE, &range as *const _ as *const _);
            !v.is_null() && set(el.as_CFTypeRef(), "AXSelectedTextRange", CFType::wrap_under_create_rule(v).as_CFTypeRef())
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    use super::*;
    const ERR: &str = "Using apps works on a Mac only for now.";
    pub fn find(_: &str) -> Option<AppInfo> {
        None
    }
    pub fn open(_: &str, _: Option<i32>) -> Result<AppInfo, String> {
        Err(ERR.into())
    }
    pub fn activate(_: i32) -> Result<(), String> {
        Err(ERR.into())
    }
    pub fn capture(_: i32, _: Option<[f64; 4]>, _: Option<Shot>) -> Result<(Capture, Shot), String> {
        Err(ERR.into())
    }
    pub fn inspect(_: i32, _: Option<(f64, f64)>) -> Element {
        Element::default()
    }
    pub fn menu(_: i32, _: &[String]) -> Result<(), String> {
        Err(ERR.into())
    }
    pub fn elements(_: i32, _: Shot) -> Vec<Listed> {
        vec![]
    }
    pub fn open_url(_: &str) -> Result<String, String> {
        Err(ERR.into())
    }
    pub fn pointer() -> (f64, f64) {
        (0.0, 0.0)
    }
    pub fn act(_: &Session, _: Action) -> Result<Option<(f64, f64)>, String> {
        Err(ERR.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn combos() {
        assert_eq!(split_combo("cmd+shift+s").unwrap(), (vec![Modifier::Cmd, Modifier::Shift], Some("s".into())));
        assert_eq!(split_combo("super+a").unwrap(), (vec![Modifier::Cmd], Some("a".into())));
        assert_eq!(split_combo("Return").unwrap(), (vec![], Some("Return".into())));
        assert_eq!(split_combo("cmd++").unwrap(), (vec![Modifier::Cmd], Some("+".into())));
        assert_eq!(split_combo("ctrl+shift").unwrap().1, None);
        assert!(split_combo("a+b").is_err());
        assert!(split_combo("").is_err());
        assert_eq!(key_code("Page_Down"), Some(121));
        assert_eq!(key_code("nope"), None);
    }

    #[test]
    fn points() {
        let shot = Shot { x: 100.0, y: 50.0, w: 800.0, h: 400.0, scale: 1.96 };
        let mut s = Session { pid: 1, control: true, front: false, shot: Some(shot), at: None, stop: Arc::default() };
        let (x, y) = to_screen(&s, 784.0, 392.0).unwrap();
        assert!((x - 500.0).abs() < 0.01 && (y - 250.0).abs() < 0.01);
        assert!(to_screen(&s, 1600.0, 10.0).is_err());
        s.shot = None;
        assert!(to_screen(&s, 1.0, 1.0).is_err());
    }

    #[test]
    fn blocked() {
        assert!(is_blocked("com.1password.1password") && is_blocked("com.apple.Passwords") && is_blocked("run.mellon.desktop"));
        assert!(!is_blocked("com.apple.Notes"));
    }
}
