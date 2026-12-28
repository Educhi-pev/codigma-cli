mod ai;
mod files;
mod integration;
mod menu;
mod notify;
mod open;
mod paste;
mod pty;
mod shells;
mod usage;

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

#[derive(Clone, serde::Serialize)]
pub struct GitInfo {
    pub repo: bool,
    pub branch: String,
    pub ahead: i64,
    pub behind: i64,
    pub files: i64,
    pub added: i64,
    pub removed: i64,
}

#[derive(Clone, serde::Serialize)]
pub struct SysInfo {
    pub user: String,
    pub host: String,
    pub os: String,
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

fn git_output(path: &str, args: &[&str]) -> Option<String> {
    let mut cmd = std::process::Command::new("git");
    cmd.arg("--no-optional-locks").arg("-C").arg(path).args(args);
    // sin esto Windows abre una consola por cada llamada, que parpadea y roba el foco
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd.output().ok()?;
    if !out.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&out.stdout).to_string())
}

/// Estado git del directorio: rama, ahead/behind y stats de diff (±N +N −N).
// async: git no debe bloquear el hilo de la interfaz
#[tauri::command(async)]
fn git_info(path: String) -> GitInfo {
    let mut info = GitInfo {
        repo: false,
        branch: String::new(),
        ahead: 0,
        behind: 0,
        files: 0,
        added: 0,
        removed: 0,
    };

    let status = match git_output(&path, &["status", "--porcelain=v2", "--branch"]) {
        Some(s) => s,
        None => return info,
    };
    info.repo = true;

    for line in status.lines() {
        if let Some(rest) = line.strip_prefix("# branch.head ") {
            info.branch = rest.to_string();
        } else if let Some(rest) = line.strip_prefix("# branch.ab ") {
            for tok in rest.split_whitespace() {
                if let Some(n) = tok.strip_prefix('+') {
                    info.ahead = n.parse().unwrap_or(0);
                } else if let Some(n) = tok.strip_prefix('-') {
                    info.behind = n.parse().unwrap_or(0);
                }
            }
        } else if !line.starts_with('#') && line.len() > 2 {
            // entradas "1 ", "2 ", "u ", "? ", "! " → archivos tocados
            info.files += 1;
        }
    }

    for args in [
        vec!["diff", "--numstat"],
        vec!["diff", "--cached", "--numstat"],
    ] {
        if let Some(s) = git_output(&path, &args) {
            for line in s.lines() {
                let mut it = line.split('\t');
                if let (Some(a), Some(d)) = (it.next(), it.next()) {
                    if let Ok(n) = a.parse::<i64>() {
                        info.added += n;
                    }
                    if let Ok(n) = d.parse::<i64>() {
                        info.removed += n;
                    }
                }
            }
        }
    }

    info
}

/// Datos del usuario/sistema para el banner de sesión (estilo video).
#[tauri::command]
fn sys_info() -> SysInfo {
    let user = std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_else(|_| "user".into());
    let host = std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "localhost".into());
    let os = if cfg!(target_os = "macos") {
        "macOS"
    } else if cfg!(target_os = "linux") {
        "Linux"
    } else {
        "Windows"
    };
    SysInfo {
        user,
        host,
        os: os.into(),
    }
}

#[tauri::command]
fn create_session(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    shell: String,
    cols: u16,
    rows: u16,
    cwd: Option<String>,
) -> Result<String, String> {
    pty::create_session(app, state.sessions.clone(), &shell, cols, rows, cwd)
}

#[tauri::command]
fn list_ai_providers() -> Vec<ai::AiProviderInfo> {
    ai::detect_providers()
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

/// Al (re)cargar la interfaz: los shells de una carga anterior ya no tienen ventana.
#[tauri::command]
fn close_all_sessions(state: tauri::State<'_, AppState>) -> Result<(), String> {
    let mut map = state.sessions.lock().map_err(|e| e.to_string())?;
    for (_, mut session) in map.drain() {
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
            git_info,
            sys_info,
            create_session,
            list_ai_providers,
            write_session,
            resize_session,
            close_session,
            close_all_sessions,
            ai::claude_session_exists,
            list_dir,
            search_files,
            open::open_file,
            files::read_file,
            files::read_image,
            files::file_version,
            files::write_file,
            notify::notify,
            menu::set_menu_language,
            usage::token_usage,
            paste::save_pasted_image,
            paste::clipboard_files
        ])
        .setup(|app| {
            paste::cleanup_old(app.handle());
            let state = app.state::<AppState>();
            ai::spawn_watcher(app.handle().clone(), state.sessions.clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
