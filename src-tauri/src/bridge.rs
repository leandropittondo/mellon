// Lets Claude Code use tools that run in the app. Claude Code starts this same
// binary as an MCP server, which only relays lines to a private socket of the
// app. The app answers there, so approvals and permissions stay with it.
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::Shutdown;
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::State;
use tauri::ipc::Channel;

type Writer = Arc<Mutex<UnixStream>>;

/// The open bridges, by run.
#[derive(Default, Clone)]
pub struct Bridges(Arc<Mutex<HashMap<String, Writer>>>);

/// One run's socket. Dropping it ends the bridge.
pub struct Bridge {
    pub path: PathBuf,
    run_id: String,
    bridges: Bridges,
}

impl Bridges {
    pub fn open(&self, run_id: &str, tools: Value, on_call: Channel<Value>) -> Result<Bridge, String> {
        // Short, because socket paths are limited to about 100 bytes.
        let id: String = run_id.chars().filter(char::is_ascii_alphanumeric).take(20).collect();
        let path = std::env::temp_dir().join(format!("mellon-{id}"));
        let listener = UnixListener::bind(&path).map_err(|e| e.to_string())?;
        let bridge = Bridge { path: path.clone(), run_id: run_id.into(), bridges: self.clone() };
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600)).map_err(|e| e.to_string())?;
        let (bridges, run_id) = (self.clone(), run_id.to_string());
        std::thread::spawn(move || {
            let Ok((stream, _)) = listener.accept() else { return };
            // One client only: nobody else can join after Claude Code.
            drop(listener);
            let _ = std::fs::remove_file(&path);
            let Ok(writer) = stream.try_clone() else { return };
            let writer = Arc::new(Mutex::new(writer));
            bridges.0.lock().unwrap().insert(run_id, writer.clone());
            serve(stream, &writer, &tools, &on_call);
        });
        Ok(bridge)
    }
}

impl Drop for Bridge {
    fn drop(&mut self) {
        // Wakes the thread if nothing ever connected.
        let _ = UnixStream::connect(&self.path);
        let _ = std::fs::remove_file(&self.path);
        if let Some(w) = self.bridges.0.lock().unwrap().remove(&self.run_id) {
            let _ = w.lock().unwrap().shutdown(Shutdown::Both);
        }
    }
}

fn send(writer: &Writer, msg: &Value) -> std::io::Result<()> {
    writeln!(writer.lock().unwrap(), "{msg}")
}

fn serve(stream: UnixStream, writer: &Writer, tools: &Value, on_call: &Channel<Value>) {
    for line in BufReader::new(stream).lines().map_while(Result::ok) {
        let Ok(msg) = serde_json::from_str::<Value>(&line) else { continue };
        let Some(id) = msg.get("id").cloned() else { continue }; // notifications
        let reply = match msg.get("method").and_then(Value::as_str).unwrap_or("") {
            "tools/call" => {
                let call = json!({ "id": id, "name": msg.pointer("/params/name"), "input": msg.pointer("/params/arguments") });
                if on_call.send(call).is_ok() {
                    continue; // answered by claude_answer
                }
                json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32603, "message": "The app is closed" } })
            }
            method => match crate::claude::mcp_basics(method, &msg, tools) {
                Some(result) => json!({ "jsonrpc": "2.0", "id": id, "result": result }),
                None => json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "Method not found" } }),
            },
        };
        if send(writer, &reply).is_err() {
            break;
        }
    }
}

/// The result of one tool call, as MCP content blocks.
#[tauri::command]
pub async fn claude_answer(
    bridges: State<'_, Bridges>,
    run_id: String,
    id: Value,
    content: Value,
    is_error: bool,
) -> Result<(), String> {
    let writer = bridges.0.lock().unwrap().get(&run_id).cloned();
    let Some(writer) = writer else { return Ok(()) }; // the run was stopped
    let msg = json!({ "jsonrpc": "2.0", "id": id, "result": { "content": content, "isError": is_error } });
    tauri::async_runtime::spawn_blocking(move || send(&writer, &msg))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

/// `mellon --mellon-bridge <socket>`: passes lines between Claude Code and the app.
pub fn relay(path: &Path) {
    let Ok(stream) = UnixStream::connect(path) else { return };
    let Ok(mut to_app) = stream.try_clone() else { return };
    std::thread::spawn(move || {
        let _ = std::io::copy(&mut std::io::stdin(), &mut to_app);
        std::process::exit(0);
    });
    let mut out = std::io::stdout();
    for line in BufReader::new(stream).lines().map_while(Result::ok) {
        if writeln!(out, "{line}").and_then(|_| out.flush()).is_err() {
            break;
        }
    }
}
