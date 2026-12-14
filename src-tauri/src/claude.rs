// Replies through the person's own Claude Code program, signed in with their
// own Claude plan. Ownbot never sees or stores that sign-in: it runs the
// unmodified `claude` binary and reads its output.
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct Runs(Mutex<HashMap<String, Child>>);

fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").map(PathBuf::from)
}

/// Apps opened from the Finder don't get the shell's PATH, so look where the
/// installers put `claude`, then ask a login shell.
fn find_claude() -> Option<PathBuf> {
    let mut candidates = vec![];
    if let Some(h) = home() {
        candidates.push(h.join(".local/bin/claude"));
        candidates.push(h.join(".claude/local/claude"));
    }
    candidates.push("/opt/homebrew/bin/claude".into());
    candidates.push("/usr/local/bin/claude".into());
    if let Some(found) = candidates.into_iter().find(|p| p.is_file()) {
        return Some(found);
    }
    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".into());
    // `command -v` would print an alias; ask for the file on PATH.
    let out = Command::new(shell)
        .args(["-lc", "which -p claude 2>/dev/null || type -P claude"])
        .output()
        .ok()?;
    let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
    (!path.is_empty() && PathBuf::from(&path).is_file()).then(|| PathBuf::from(path))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeStatus {
    installed: bool,
    logged_in: bool,
    /// "claude.ai" for a plan sign-in, or the API key source.
    auth_method: Option<String>,
    /// "pro", "max", ... when signed in with a plan.
    plan: Option<String>,
}

#[tauri::command]
pub async fn claude_status() -> Result<ClaudeStatus, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(bin) = find_claude() else {
            return ClaudeStatus { installed: false, logged_in: false, auth_method: None, plan: None };
        };
        let out = Command::new(bin).args(["auth", "status"]).output();
        // Only these fields leave this function: no email or account ids.
        let v: serde_json::Value = out
            .ok()
            .and_then(|o| serde_json::from_slice(&o.stdout).ok())
            .unwrap_or_default();
        let s = |k: &str| v.get(k).and_then(|x| x.as_str()).map(String::from);
        ClaudeStatus {
            installed: true,
            logged_in: v.get("loggedIn").and_then(|x| x.as_bool()).unwrap_or(false),
            auth_method: s("authMethod"),
            plan: s("subscriptionType").or_else(|| s("planTier")),
        }
    })
    .await
    .map_err(|e| e.to_string())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunArgs {
    run_id: String,
    prompt: String,
    system: String,
    /// The Claude Code session of this chat: resumed when it exists, else created.
    session_id: String,
    resume: bool,
}

#[tauri::command]
pub async fn claude_run(
    app: AppHandle,
    runs: State<'_, Runs>,
    args: RunArgs,
    on_line: Channel<String>,
) -> Result<i32, String> {
    let bin = find_claude().ok_or("Claude Code is not installed")?;
    // Sessions live in Ownbot's own folder, so no project's CLAUDE.md applies.
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("claude");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    let mcp = serde_json::json!({
        "mcpServers": { "ownbot": { "command": me, "args": ["--ownbot-memory-mcp"] } }
    })
    .to_string();

    let mut cmd = Command::new(bin);
    cmd.current_dir(&dir)
        .args(["-p", &args.prompt])
        .args(["--output-format", "stream-json", "--verbose", "--include-partial-messages"])
        .args(["--system-prompt", &args.system])
        // Only web search and fetch from Claude Code, plus Ownbot's memory.
        .args(["--tools", "WebSearch,WebFetch"])
        .args(["--allowedTools", "WebSearch,WebFetch,mcp__ownbot__remember,mcp__ownbot__forget"])
        .args(["--permission-mode", "dontAsk"])
        .args(["--mcp-config", &mcp, "--strict-mcp-config"])
        // Leave out the person's own Claude Code settings, plugins and skills.
        .args(["--setting-sources", "", "--disable-slash-commands"])
        .args(["--effort", "low"])
        .env("CLAUDE_CODE_ENTRYPOINT", "ownbot")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if args.resume {
        cmd.args(["--resume", &args.session_id]);
    } else {
        cmd.args(["--session-id", &args.session_id]);
    }

    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let stdout = child.stdout.take().ok_or("no output")?;
    let stderr = child.stderr.take().ok_or("no error output")?;
    runs.0.lock().unwrap().insert(args.run_id.clone(), child);

    let err = std::thread::spawn(move || {
        let mut text = String::new();
        for line in BufReader::new(stderr).lines().map_while(Result::ok) {
            if text.len() < 4000 {
                text.push_str(&line);
                text.push('\n');
            }
        }
        text
    });
    let lines = tauri::async_runtime::spawn_blocking(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if on_line.send(line).is_err() {
                break;
            }
        }
    });
    lines.await.map_err(|e| e.to_string())?;

    let child = runs.0.lock().unwrap().remove(&args.run_id);
    let code = match child {
        Some(mut c) => c.wait().map_err(|e| e.to_string())?.code().unwrap_or(-1),
        None => -2, // stopped by claude_cancel
    };
    let stderr = err.join().unwrap_or_default();
    if code != 0 && code != -2 && !stderr.trim().is_empty() {
        return Err(stderr.trim().to_string());
    }
    Ok(code)
}

#[tauri::command]
pub fn claude_cancel(runs: State<'_, Runs>, run_id: String) {
    if let Some(mut child) = runs.0.lock().unwrap().remove(&run_id) {
        let _ = child.kill();
        let _ = child.wait();
    }
}

/// `ownbot --ownbot-memory-mcp`: a minimal MCP server over stdio that Claude
/// Code starts for each turn. It only acknowledges; the app reads each call
/// from the turn's output and changes the Bot's memory itself.
pub fn memory_mcp_server() {
    let tools = serde_json::json!([
        {
            "name": "remember",
            "description": "Save one short fact to your memory so you know it in every later chat.",
            "inputSchema": { "type": "object", "properties": { "text": { "type": "string", "description": "The fact, one sentence." } }, "required": ["text"] }
        },
        {
            "name": "forget",
            "description": "Remove one fact from your memory. Quote it exactly as saved.",
            "inputSchema": { "type": "object", "properties": { "text": { "type": "string", "description": "The saved fact, word for word." } }, "required": ["text"] }
        }
    ]);
    let stdin = std::io::stdin();
    let mut out = std::io::stdout();
    for line in stdin.lock().lines().map_while(Result::ok) {
        let Ok(msg) = serde_json::from_str::<serde_json::Value>(&line) else { continue };
        let Some(id) = msg.get("id").cloned() else { continue }; // notifications
        let method = msg.get("method").and_then(|m| m.as_str()).unwrap_or("");
        let result = match method {
            "initialize" => serde_json::json!({
                "protocolVersion": msg.pointer("/params/protocolVersion").cloned().unwrap_or("2025-06-18".into()),
                "capabilities": { "tools": {} },
                "serverInfo": { "name": "ownbot", "version": "0.1.0" }
            }),
            "tools/list" => serde_json::json!({ "tools": tools }),
            "tools/call" => {
                let name = msg.pointer("/params/name").and_then(|n| n.as_str()).unwrap_or("");
                let text = if name == "forget" { "Forgotten." } else { "Saved." };
                serde_json::json!({ "content": [{ "type": "text", "text": text }] })
            }
            "ping" => serde_json::json!({}),
            _ => {
                let reply = serde_json::json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "Method not found" } });
                let _ = writeln!(out, "{reply}");
                let _ = out.flush();
                continue;
            }
        };
        let reply = serde_json::json!({ "jsonrpc": "2.0", "id": id, "result": result });
        let _ = writeln!(out, "{reply}");
        let _ = out.flush();
    }
}
