// Notifications. On macOS straight through the system's API, which the Tauri
// plugin doesn't use: so a click opens the chat, and Mellon knows when the
// person doesn't allow them.
use tauri::AppHandle;

#[cfg(target_os = "macos")]
mod mac {
    use std::sync::mpsc;
    use std::time::Duration;

    use block2::{DynBlock, RcBlock};
    use objc2::rc::Retained;
    use objc2::runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject};
    use objc2::{AnyThread, DefinedClass, define_class, msg_send};
    use objc2_foundation::{NSError, NSString};
    use objc2_user_notifications::*;
    use tauri::{AppHandle, Emitter};

    define_class!(
        // SAFETY: NSObject has no rules for its subclasses, and this has no Drop.
        #[unsafe(super(NSObject))]
        #[name = "MellonNotifications"]
        #[ivars = AppHandle]
        struct Delegate;

        unsafe impl NSObjectProtocol for Delegate {}

        unsafe impl UNUserNotificationCenterDelegate for Delegate {
            // Mellon may be in front, with another chat open.
            #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
            fn will_present(
                &self,
                _center: &UNUserNotificationCenter,
                _notification: &UNNotification,
                done: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
            ) {
                done.call((UNNotificationPresentationOptions::Banner
                    | UNNotificationPresentationOptions::List
                    | UNNotificationPresentationOptions::Sound,));
            }

            #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
            fn clicked(&self, _center: &UNUserNotificationCenter, response: &UNNotificationResponse, done: &DynBlock<dyn Fn()>) {
                let app = self.ivars().clone();
                let chat = response.notification().request().content().threadIdentifier().to_string();
                let on_main = app.clone();
                let _ = app.run_on_main_thread(move || {
                    crate::desktop::show_main(&on_main);
                    if !chat.is_empty() {
                        let _ = on_main.emit_to("main", "desktop:open-chat", chat);
                    }
                });
                done.call(());
            }
        }
    );

    /// Asking for the center outside an app bundle ends the process.
    fn bundled() -> bool {
        std::env::current_exe().is_ok_and(|p| p.to_string_lossy().contains(".app/Contents/MacOS/"))
    }

    pub fn setup(app: &AppHandle) {
        if !bundled() {
            return;
        }
        let this = Delegate::alloc().set_ivars(app.clone());
        let delegate: Retained<Delegate> = unsafe { msg_send![super(this), init] };
        UNUserNotificationCenter::currentNotificationCenter().setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
        // The center doesn't keep it.
        std::mem::forget(delegate);
    }

    /// Whether the person allows notifications; the first time macOS asks them.
    pub fn ask() -> bool {
        if !bundled() {
            return false;
        }
        let (tx, rx) = mpsc::channel();
        let answer = RcBlock::new(move |ok: Bool, _: *mut NSError| {
            let _ = tx.send(ok.as_bool());
        });
        UNUserNotificationCenter::currentNotificationCenter()
            .requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound, &answer);
        rx.recv_timeout(Duration::from_secs(120)).unwrap_or(false)
    }

    /// What the person chose, without asking.
    pub fn state() -> crate::permissions::State {
        use crate::permissions::State;
        if !bundled() {
            return State::Ask;
        }
        let (tx, rx) = mpsc::channel();
        let answer = RcBlock::new(move |s: std::ptr::NonNull<UNNotificationSettings>| {
            let _ = tx.send(unsafe { s.as_ref() }.authorizationStatus());
        });
        UNUserNotificationCenter::currentNotificationCenter().getNotificationSettingsWithCompletionHandler(&answer);
        match rx.recv_timeout(Duration::from_secs(3)) {
            Ok(UNAuthorizationStatus::Denied) => State::Denied,
            Ok(UNAuthorizationStatus::NotDetermined) | Err(_) => State::Ask,
            Ok(_) => State::Granted,
        }
    }

    /// False when the person doesn't allow notifications.
    pub fn send(title: &str, body: &str, sound: Option<&str>, chat: Option<&str>) -> Result<bool, String> {
        if !bundled() {
            return Err("Notifications work only in the built app.".into());
        }
        if !ask() {
            return Ok(false);
        }

        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(body));
        if let Some(s) = sound {
            content.setSound(Some(&UNNotificationSound::soundNamed(&NSString::from_str(s))));
        }
        if let Some(c) = chat {
            content.setThreadIdentifier(&NSString::from_str(c));
        }
        let id = objc2_foundation::NSUUID::UUID().UUIDString();
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(&id, &content, None);
        let (tx, rx) = mpsc::channel();
        let added = RcBlock::new(move |e: *mut NSError| {
            let _ = tx.send(unsafe { e.as_ref() }.map(|e| e.localizedDescription().to_string()));
        });
        UNUserNotificationCenter::currentNotificationCenter().addNotificationRequest_withCompletionHandler(&request, Some(&added));
        match rx.recv_timeout(Duration::from_secs(10)) {
            Ok(Some(e)) => Err(e),
            _ => Ok(true),
        }
    }
}

#[cfg(target_os = "macos")]
pub use mac::{ask, state};

pub fn setup(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    mac::setup(app);
    #[cfg(not(target_os = "macos"))]
    let _ = app;
}

/// `sound` is a file that comes with the app. `chat` opens with a click.
#[tauri::command]
pub async fn notify(app: AppHandle, title: String, body: String, sound: Option<String>, chat: Option<String>) -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        let _ = app;
        tauri::async_runtime::spawn_blocking(move || mac::send(&title, &body, sound.as_deref(), chat.as_deref()))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "macos"))]
    {
        use tauri_plugin_notification::NotificationExt;
        let _ = (sound, chat);
        app.notification().builder().title(title).body(body).show().map_err(|e| e.to_string())?;
        Ok(true)
    }
}
