// The app's database: one SQLite file that holds every collection (chats,
// routines, skills, files...) as JSON documents. The interface keeps what it
// shows in memory, so this only has to save and load, never to query inside.
use std::sync::Mutex;

use rusqlite::{Connection, params};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

#[derive(Default)]
pub struct Db(Mutex<Option<Connection>>);

fn open(app: &AppHandle) -> Result<Connection, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("mellon.db");
    let db = Connection::open(&path).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    init(&db).map_err(|e| e.to_string())?;
    Ok(db)
}

fn init(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = FULL;
         CREATE TABLE IF NOT EXISTS docs (
           seq INTEGER PRIMARY KEY AUTOINCREMENT,
           collection TEXT NOT NULL,
           id TEXT NOT NULL,
           json TEXT NOT NULL,
           UNIQUE (collection, id)
         );",
    )
}

fn load(db: &Connection, collection: &str, ids: Option<&[String]>) -> rusqlite::Result<Vec<String>> {
    let Some(ids) = ids else {
        let mut q = db.prepare("SELECT json FROM docs WHERE collection = ?1 ORDER BY seq")?;
        return q.query_map([collection], |r| r.get(0))?.collect();
    };
    let mut q = db.prepare("SELECT json FROM docs WHERE collection = ?1 AND id = ?2")?;
    let mut out = vec![];
    for id in ids {
        out.extend(q.query_map([collection, id], |r| r.get(0))?.collect::<rusqlite::Result<Vec<String>>>()?);
    }
    Ok(out)
}

/// All of it or none of it. A document that exists keeps its place in the order.
fn write(db: &mut Connection, collection: &str, put: &[(String, String)], delete: &[String]) -> rusqlite::Result<()> {
    let tx = db.transaction()?;
    for (id, json) in put {
        tx.execute(
            "INSERT INTO docs (collection, id, json) VALUES (?1, ?2, ?3)
             ON CONFLICT (collection, id) DO UPDATE SET json = excluded.json",
            params![collection, id, json],
        )?;
    }
    for id in delete {
        tx.execute("DELETE FROM docs WHERE collection = ?1 AND id = ?2", params![collection, id])?;
    }
    tx.commit()
}

fn with<T>(app: &AppHandle, db: &Db, f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>) -> Result<T, String> {
    let mut slot = db.0.lock().unwrap_or_else(|e| e.into_inner());
    if slot.is_none() {
        *slot = Some(open(app)?);
    }
    f(slot.as_mut().unwrap()).map_err(|e| e.to_string())
}

/// The documents of a collection in the order they were added, or only `ids`.
#[tauri::command(async)]
pub fn db_load(app: AppHandle, db: State<'_, Db>, collection: String, ids: Option<Vec<String>>) -> Result<Vec<String>, String> {
    with(&app, &db, |c| load(c, &collection, ids.as_deref()))
}

#[derive(Clone, Serialize)]
struct Changed<'a> {
    collection: &'a str,
    ids: Vec<&'a str>,
    from: &'a str,
}

/// Saves and deletes documents, then tells the other windows which ones.
#[tauri::command(async)]
pub fn db_write(
    app: AppHandle,
    window: WebviewWindow,
    db: State<'_, Db>,
    collection: String,
    put: Vec<(String, String)>,
    delete: Vec<String>,
) -> Result<(), String> {
    with(&app, &db, |c| write(c, &collection, &put, &delete))?;
    let ids = put.iter().map(|(id, _)| id.as_str()).chain(delete.iter().map(String::as_str)).collect();
    let _ = app.emit("db:changed", Changed { collection: &collection, ids, from: window.label() });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn doc(id: &str, json: &str) -> (String, String) {
        (id.into(), json.into())
    }

    #[test]
    fn keeps_order_updates_and_deletes() {
        let mut db = Connection::open_in_memory().unwrap();
        init(&db).unwrap();
        write(&mut db, "chats", &[doc("b", "1"), doc("a", "2")], &[]).unwrap();
        write(&mut db, "skills", &[doc("a", "other")], &[]).unwrap();
        write(&mut db, "chats", &[doc("b", "3"), doc("c", "4")], &["a".into()]).unwrap();
        assert_eq!(load(&db, "chats", None).unwrap(), ["3", "4"]);
        assert_eq!(load(&db, "chats", Some(&["c".into(), "a".into()])).unwrap(), ["4"]);
        assert_eq!(load(&db, "skills", None).unwrap(), ["other"]);
    }
}
