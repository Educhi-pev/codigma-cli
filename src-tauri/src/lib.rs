mod ai;
mod pty;
mod shells;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tauri::Manager;

pub type SharedSessions = Arc<Mutex<HashMap<String, pty::Session>>>;

pub struct AppState {
    pub sessions: SharedSessions,
}

#[derive(Clone, serde::Serialize)]
pub struct PtyData {
    #[serde(rename = "sessionId")]
    pub session_id: String,
    pub data: String,
}

#[derive(Clone, serde::Serialize)]
pub struct PtyExit {
    #[serde(rename = "sessionId")]
    pub session_id: String,
}

#[derive(Clone, serde::Serialize)]
pub struct DirEntryInfo {
    pub name: String,
    pub path: String,
    #[serde(rename = "isDir")]
    pub is_dir: bool,
    pub size: u64,
}

pub fn home_dir_string() -> String {
    #[cfg(windows)]
    {
        std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into())
    }
    #[cfg(not(windows))]
    {
        std::env::var("HOME").unwrap_or_else(|_| ".".into())
    }
}

#[tauri::command]
fn list_shells() -> Vec<shells::ShellInfo> {
    shells::detect_shells()
}

#[tauri::command]
fn get_home() -> String {
    home_dir_string()
}

#[tauri::command]
fn create_session(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    shell: String,
    cols: u16,
    rows: u16,
) -> Result<String, String> {
    pty::create_session(app, state.sessions.clone(), &shell, cols, rows)
}

#[tauri::command]
fn write_session(
    state: tauri::State<'_, AppState>,
    id: String,
    data: String,
) -> Result<(), String> {
    let mut map = state.sessions.lock().map_err(|e| e.to_string())?;
    let session = map.get_mut(&id).ok_or("sesión desconocida")?;
    session.write(&data)
}

#[tauri::command]
fn resize_session(
    state: tauri::State<'_, AppState>,
    id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let map = state.sessions.lock().map_err(|e| e.to_string())?;
    let session = map.get(&id).ok_or("sesión desconocida")?;
    session.resize(cols, rows)
}

#[tauri::command]
fn close_session(state: tauri::State<'_, AppState>, id: String) -> Result<(), String> {
    let mut map = state.sessions.lock().map_err(|e| e.to_string())?;
    if let Some(mut session) = map.remove(&id) {
        session.kill();
    }
    Ok(())
}

#[tauri::command]
fn list_dir(path: Option<String>) -> Result<Vec<DirEntryInfo>, String> {
    let target = match path {
        Some(p) if !p.is_empty() => PathBuf::from(p),
        _ => PathBuf::from(home_dir_string()),
    };
    let rd = std::fs::read_dir(&target)
        .map_err(|e| format!("{} — {}", target.display(), e))?;
    let mut out = Vec::new();
    for entry in rd {
        let entry = entry.map_err(|e| e.to_string())?;
        let meta = entry.metadata().map_err(|e| e.to_string())?;
        out.push(DirEntryInfo {
            name: entry.file_name().to_string_lossy().to_string(),
            path: entry.path().to_string_lossy().to_string(),
            is_dir: meta.is_dir(),
            size: if meta.is_file() { meta.len() } else { 0 },
        });
    }
    out.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(out)
}

#[tauri::command]
fn search_files(
    root: String,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<DirEntryInfo>, String> {
    let q = query.to_lowercase();
    if q.is_empty() {
        return Ok(Vec::new());
    }
    let limit = limit.unwrap_or(80).min(500);
    let skip_dirs = [".git", "node_modules", "target", "dist", ".next", "__pycache__"];
    let mut results = Vec::new();
    let mut stack = vec![PathBuf::from(&root)];
    let mut visited = 0usize;

    while let Some(dir) = stack.pop() {
        if results.len() >= limit || visited > 30_000 {
            break;
        }
        let rd = match std::fs::read_dir(&dir) {
            Ok(rd) => rd,
            Err(_) => continue,
        };
        for entry in rd {
            let entry = match entry {
                Ok(e) => e,
                Err(_) => continue,
            };
            visited += 1;
            if visited > 30_000 {
                break;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            if meta.is_dir() {
                if skip_dirs.contains(&name.as_str()) || name.starts_with('.') {
                    continue;
                }
                if name.to_lowercase().contains(&q) {
                    results.push(DirEntryInfo {
                        name: name.clone(),
                        path: entry.path().to_string_lossy().to_string(),
                        is_dir: true,
                        size: 0,
                    });
                }
                stack.push(entry.path());
            } else if name.to_lowercase().contains(&q) {
                results.push(DirEntryInfo {
                    name,
                    path: entry.path().to_string_lossy().to_string(),
                    is_dir: false,
                    size: meta.len(),
                });
                if results.len() >= limit {
                    break;
                }
            }
        }
    }
    Ok(results)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            sessions: Arc::new(Mutex::new(HashMap::new())),
        })
        .invoke_handler(tauri::generate_handler![
            list_shells,
            get_home,
            create_session,
            write_session,
            resize_session,
            close_session,
            list_dir,
            search_files
        ])
        .setup(|app| {
            let state = app.state::<AppState>();
            ai::spawn_watcher(app.handle().clone(), state.sessions.clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
