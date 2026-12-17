//! Push to talk: the microphone turned into text by macOS while the shortcut is
//! held, and replies read aloud. Speech stays on the Mac whenever macOS can
//! recognize the language by itself.

use serde::Serialize;

#[derive(Serialize, Clone, Default)]
pub struct Heard {
    text: String,
    /// False when macOS sends this language's audio to Apple to recognize it.
    on_device: bool,
}

/// Whether the person lets Pronto hear them. With `prompt`, asks what was never
/// asked. The error says what is off.
#[tauri::command]
pub async fn voice_access(prompt: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || imp::access(prompt)).await.map_err(|e| e.to_string())?
}

/// Starts to listen. What it hears comes in "voice:text", how loud in "voice:level".
#[tauri::command]
pub async fn voice_start(app: tauri::AppHandle, language: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        imp::access(true)?;
        imp::start(&app, language)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Stops listening and returns everything heard.
#[tauri::command]
pub async fn voice_stop(app: tauri::AppHandle) -> Result<Heard, String> {
    tauri::async_runtime::spawn_blocking(move || imp::stop(&app)).await.map_err(|e| e.to_string())?
}

#[tauri::command(async)]
pub fn voice_say(app: tauri::AppHandle, text: String, language: String) {
    imp::say(&app, Some((text, language)));
}

#[tauri::command(async)]
pub fn voice_hush(app: tauri::AppHandle) {
    imp::say(&app, None);
}

#[cfg(target_os = "macos")]
pub use imp::states;

#[cfg(target_os = "macos")]
mod imp {
    use super::Heard;
    use crate::permissions::State;
    use block2::RcBlock;
    use objc2::AnyThread;
    use objc2::rc::Retained;
    use objc2::runtime::Bool;
    use objc2_avf_audio::{
        AVAudioApplication, AVAudioApplicationRecordPermission, AVAudioEngine, AVAudioPCMBuffer, AVAudioTime, AVSpeechBoundary, AVSpeechSynthesisVoice,
        AVSpeechSynthesizer, AVSpeechUtterance,
    };
    use objc2_foundation::{NSError, NSLocale, NSString};
    use objc2_speech::{
        SFSpeechAudioBufferRecognitionRequest, SFSpeechRecognitionResult, SFSpeechRecognitionTask, SFSpeechRecognizer, SFSpeechRecognizerAuthorizationStatus,
    };
    use std::cell::RefCell;
    use std::ptr::NonNull;
    use std::sync::mpsc::{Receiver, channel};
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};
    use tauri::{AppHandle, Emitter};

    const MIC_OFF: &str = "The microphone is off for Pronto. Turn it on in System Settings, Privacy & Security, Microphone.";
    const SPEECH_OFF: &str = "Speech recognition is off for Pronto. Turn it on in System Settings, Privacy & Security, Speech Recognition.";

    /// Long enough for the person to answer macOS.
    const ANSWER: Duration = Duration::from_secs(120);
    /// What was said last comes in a moment after the audio ends.
    const LAST_WORDS: Duration = Duration::from_millis(1500);

    #[derive(Default)]
    struct Progress {
        text: String,
        done: bool,
        on_device: bool,
    }

    struct Listening {
        engine: Retained<AVAudioEngine>,
        request: Retained<SFSpeechAudioBufferRecognitionRequest>,
        task: Retained<SFSpeechRecognitionTask>,
        _recognizer: Retained<SFSpeechRecognizer>,
        progress: Arc<Mutex<Progress>>,
    }

    // These objects belong to the main thread.
    thread_local! {
        static NOW: RefCell<Option<Listening>> = const { RefCell::new(None) };
        static VOICE: RefCell<Option<Retained<AVSpeechSynthesizer>>> = const { RefCell::new(None) };
    }

    fn on_main<T: Send + 'static>(app: &AppHandle, f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
        let (tx, rx) = channel();
        app.run_on_main_thread(move || {
            let _ = tx.send(f());
        })
        .map_err(|e| e.to_string())?;
        rx.recv().map_err(|e| e.to_string())
    }

    pub fn access(prompt: bool) -> Result<(), String> {
        unsafe {
            let app = AVAudioApplication::sharedInstance();
            let mic = match app.recordPermission() {
                AVAudioApplicationRecordPermission::Granted => true,
                AVAudioApplicationRecordPermission::Undetermined if prompt => {
                    let (tx, rx) = channel();
                    let answer = RcBlock::new(move |ok: Bool| {
                        let _ = tx.send(ok.as_bool());
                    });
                    AVAudioApplication::requestRecordPermissionWithCompletionHandler(&answer);
                    yes(rx)
                }
                _ => false,
            };
            if !mic {
                return Err(MIC_OFF.into());
            }
            let speech = match SFSpeechRecognizer::authorizationStatus() {
                SFSpeechRecognizerAuthorizationStatus::Authorized => true,
                SFSpeechRecognizerAuthorizationStatus::NotDetermined if prompt => {
                    let (tx, rx) = channel();
                    let answer = RcBlock::new(move |s: SFSpeechRecognizerAuthorizationStatus| {
                        let _ = tx.send(s == SFSpeechRecognizerAuthorizationStatus::Authorized);
                    });
                    SFSpeechRecognizer::requestAuthorization(&answer);
                    yes(rx)
                }
                _ => false,
            };
            if speech { Ok(()) } else { Err(SPEECH_OFF.into()) }
        }
    }

    /// The microphone's and speech recognition's state, without asking.
    pub fn states() -> (State, State) {
        let mic = match unsafe { AVAudioApplication::sharedInstance().recordPermission() } {
            AVAudioApplicationRecordPermission::Granted => State::Granted,
            AVAudioApplicationRecordPermission::Undetermined => State::Ask,
            _ => State::Denied,
        };
        let speech = match unsafe { SFSpeechRecognizer::authorizationStatus() } {
            SFSpeechRecognizerAuthorizationStatus::Authorized => State::Granted,
            SFSpeechRecognizerAuthorizationStatus::NotDetermined => State::Ask,
            _ => State::Denied,
        };
        (mic, speech)
    }

    fn yes(rx: Receiver<bool>) -> bool {
        rx.recv_timeout(ANSWER).unwrap_or(false)
    }

    pub fn start(app: &AppHandle, language: String) -> Result<(), String> {
        let handle = app.clone();
        on_main(app, move || unsafe { begin(handle, &language) })?
    }

    unsafe fn begin(app: AppHandle, language: &str) -> Result<(), String> {
        unsafe {
            end_now();
            let locale = NSLocale::initWithLocaleIdentifier(NSLocale::alloc(), &NSString::from_str(language));
            let recognizer = SFSpeechRecognizer::initWithLocale(SFSpeechRecognizer::alloc(), &locale)
                .filter(|r| r.isAvailable())
                .ok_or_else(|| format!("macOS can't recognize speech in {language} now."))?;
            let request = SFSpeechAudioBufferRecognitionRequest::new();
            request.setShouldReportPartialResults(true);
            let on_device = recognizer.supportsOnDeviceRecognition();
            request.setRequiresOnDeviceRecognition(on_device);

            let engine = AVAudioEngine::new();
            let input = engine.inputNode();
            let format = input.outputFormatForBus(0);
            if format.sampleRate() == 0.0 || format.channelCount() == 0 {
                return Err("No microphone was found.".into());
            }
            let sink = request.clone();
            let meter = app.clone();
            let tap = RcBlock::new(move |buffer: NonNull<AVAudioPCMBuffer>, _: NonNull<AVAudioTime>| {
                let buffer = buffer.as_ref();
                sink.appendAudioPCMBuffer(buffer);
                let _ = meter.emit("voice:level", level(buffer));
            });
            input.installTapOnBus_bufferSize_format_block(0, 1024, Some(&format), RcBlock::as_ptr(&tap));

            let progress = Arc::new(Mutex::new(Progress { on_device, ..Default::default() }));
            let seen = progress.clone();
            let heard = RcBlock::new(move |result: *mut SFSpeechRecognitionResult, error: *mut NSError| {
                let mut p = seen.lock().unwrap();
                if let Some(r) = result.as_ref() {
                    let text = r.bestTranscription().formattedString().to_string();
                    // After a pause it can start over; an empty result says nothing.
                    if !text.is_empty() {
                        p.text = text;
                    }
                    p.done |= r.isFinal();
                    let _ = app.emit("voice:text", &p.text);
                }
                p.done |= !error.is_null();
            });
            let task = recognizer.recognitionTaskWithRequest_resultHandler(&request, &heard);

            engine.prepare();
            if let Err(e) = engine.startAndReturnError() {
                input.removeTapOnBus(0);
                task.cancel();
                return Err(format!("The microphone did not start: {}", e.localizedDescription()));
            }
            NOW.with(|n| *n.borrow_mut() = Some(Listening { engine, request, task, _recognizer: recognizer, progress }));
            Ok(())
        }
    }

    /// How loud, from 0 to 1.
    unsafe fn level(b: &AVAudioPCMBuffer) -> f32 {
        unsafe {
            let data = b.floatChannelData();
            let n = b.frameLength() as usize;
            if data.is_null() || n == 0 {
                return 0.0;
            }
            let samples = std::slice::from_raw_parts((*data).as_ptr(), n);
            let rms = (samples.iter().map(|s| s * s).sum::<f32>() / n as f32).sqrt();
            // From -50 dB, a quiet room, to -10 dB, a loud voice.
            ((20.0 * rms.max(1e-6).log10() + 50.0) / 40.0).clamp(0.0, 1.0)
        }
    }

    fn close_mic(l: &Listening) {
        unsafe {
            l.engine.stop();
            l.engine.inputNode().removeTapOnBus(0);
            l.request.endAudio();
        }
    }

    fn end_now() {
        if let Some(l) = NOW.with(|n| n.borrow_mut().take()) {
            close_mic(&l);
            unsafe { l.task.cancel() };
        }
    }

    pub fn stop(app: &AppHandle) -> Result<Heard, String> {
        let progress = on_main(app, || {
            NOW.with(|n| {
                n.borrow().as_ref().map(|l| {
                    close_mic(l);
                    l.progress.clone()
                })
            })
        })?;
        let Some(progress) = progress else { return Ok(Heard::default()) };
        let until = Instant::now() + LAST_WORDS;
        while Instant::now() < until && !progress.lock().unwrap().done {
            std::thread::sleep(Duration::from_millis(20));
        }
        let heard = {
            let p = progress.lock().unwrap();
            Heard { text: p.text.trim().to_string(), on_device: p.on_device }
        };
        // A new one may have started meanwhile: end only this one.
        on_main(app, move || {
            let mine = NOW.with(|n| n.borrow().as_ref().is_some_and(|l| Arc::ptr_eq(&l.progress, &progress)));
            if mine {
                end_now();
            }
        })?;
        Ok(heard)
    }

    /// Reads a text aloud instead of what it was reading, or goes quiet.
    pub fn say(app: &AppHandle, what: Option<(String, String)>) {
        let _ = app.run_on_main_thread(move || unsafe {
            VOICE.with(|v| {
                let mut v = v.borrow_mut();
                if what.is_none() && v.is_none() {
                    return;
                }
                let synth = v.get_or_insert_with(|| AVSpeechSynthesizer::new());
                synth.stopSpeakingAtBoundary(AVSpeechBoundary::Immediate);
                if let Some((text, language)) = what {
                    let u = AVSpeechUtterance::speechUtteranceWithString(&NSString::from_str(&text));
                    u.setVoice(AVSpeechSynthesisVoice::voiceWithLanguage(Some(&NSString::from_str(&language))).as_deref());
                    synth.speakUtterance(&u);
                }
            });
        });
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    use super::Heard;
    use tauri::AppHandle;
    const ERR: &str = "Talking to a Bot from any app works on a Mac only for now.";
    pub fn access(_: bool) -> Result<(), String> {
        Err(ERR.into())
    }
    pub fn start(_: &AppHandle, _: String) -> Result<(), String> {
        Err(ERR.into())
    }
    pub fn stop(_: &AppHandle) -> Result<Heard, String> {
        Err(ERR.into())
    }
    pub fn say(_: &AppHandle, _: Option<(String, String)>) {}
}
