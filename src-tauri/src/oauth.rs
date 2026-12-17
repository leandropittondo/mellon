// Signing in to an app happens in the person's own browser, which then comes
// back to this address on this computer with the answer.
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

static TURN: AtomicU64 = AtomicU64::new(0);

const PAGE: &str = "<!doctype html><meta charset=utf-8><title>Pronto</title><body style=\"font:16px system-ui;display:grid;place-items:center;height:90vh\"><p>You can close this tab and go back to Pronto.</p>";

/// Waits for the browser to come back and returns the query of that address.
/// A new call ends the one before it.
#[tauri::command(async)]
pub fn oauth_wait(port: u16, seconds: u64) -> Result<String, String> {
    let turn = TURN.fetch_add(1, Ordering::SeqCst) + 1;
    let end = Instant::now() + Duration::from_secs(seconds);
    // The call that is ending may hold the port for a moment.
    let retry = Instant::now() + Duration::from_secs(1);
    let listener = loop {
        match TcpListener::bind(("127.0.0.1", port)) {
            Ok(l) => break l,
            Err(e) if Instant::now() > retry => return Err(e.to_string()),
            Err(_) => std::thread::sleep(Duration::from_millis(50)),
        }
    };
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    while Instant::now() < end && TURN.load(Ordering::SeqCst) == turn {
        let Ok((mut stream, _)) = listener.accept() else {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        };
        let _ = stream.set_nonblocking(false);
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        let mut line = String::new();
        if BufReader::new(&stream).read_line(&mut line).is_err() {
            continue;
        }
        // "GET /callback?code=...&state=... HTTP/1.1"
        let query = line.split(' ').nth(1).and_then(|p| p.strip_prefix("/callback?")).map(str::to_string);
        let (status, body) = if query.is_some() { ("200 OK", PAGE) } else { ("404 Not Found", "") };
        let _ = write!(
            stream,
            "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        if let Some(q) = query {
            return Ok(q);
        }
    }
    Err("The sign-in was not finished".into())
}

/// Ends a sign-in that is waiting.
#[tauri::command]
pub fn oauth_cancel() {
    TURN.fetch_add(1, Ordering::SeqCst);
}
