// Fase 2: detección de la CLI de AI activa en cada sesión.
//
// Un hilo propio, cada ~800ms, toma los pids raíz de las sesiones PTY,
// camina su árbol de procesos y busca una CLI de AI conocida. Cuando el
// conjunto cambia, emite el evento `ai-status` al frontend.

use std::collections::{HashMap, HashSet, VecDeque};
use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::time::Duration;

use tauri::Emitter;

use crate::SharedSessions;

/// Registro de CLIs detectables. `id` es la clave que viaja en los eventos
/// y la que usa el frontend para elegir el logo (ver src/lib/ai-logos.ts).
pub struct AiCli {
    pub id: &'static str,
}

pub static AI_CLIS: &[AiCli] = &[
    AiCli { id: "agy" },
    AiCli { id: "antigravity" },
    AiCli { id: "claude" },
    AiCli { id: "codex" },
    AiCli { id: "gemini" },
    AiCli { id: "opencode" },
    AiCli { id: "aider" },
    AiCli { id: "kilo" },
    AiCli { id: "copilot" },
    AiCli { id: "cursor" },
    AiCli { id: "goose" },
    AiCli { id: "crush" },
];

#[derive(Clone, serde::Serialize)]
pub struct AiProviderInfo {
    pub id: String,
    pub label: String,
    pub installed: bool,
    pub detail: String,
    pub percent: Option<u8>,
}

/// Detecta proveedores de CLI instalados en el PATH local sin inventar cuotas remotas.
pub fn detect_providers() -> Vec<AiProviderInfo> {
    let specs: &[(&str, &str)] = &[
        ("claude", "Claude Code"),
        ("opencode", "OpenCode"),
        ("agy", "Antigravity"),
        ("codex", "Codex"),
        ("gemini", "Gemini CLI"),
        ("kilo", "Kilo CLI"),
        ("aider", "Aider"),
    ];

    specs
        .iter()
        .map(|&(id, label)| {
            let installed = crate::shells::find_in_path(id).is_some()
                || (id == "agy" && crate::shells::find_in_path("antigravity").is_some());
            let detail = if installed {
                "Plan limits unavailable".to_string()
            } else {
                "Not installed".to_string()
            };
            AiProviderInfo {
                id: id.to_string(),
                label: label.to_string(),
                installed,
                detail,
                percent: None,
            }
        })
        .collect()
}

#[derive(Clone, Default, PartialEq, serde::Serialize)]
pub struct AiStatus {
    /// sessionId → id de la CLI activa en esa sesión
    pub sessions: HashMap<String, String>,
    /// sessionId → conversación abierta en esa CLI (de momento solo Claude Code)
    pub resume: HashMap<String, String>,
}

/// Compara el nombre de proceso + command line contra los ids del registro
/// usando tokens de solo letras/números (así "claude-code", "claude.exe" o
/// ".../claude-code/cli.js" todos producen el token "claude").
fn match_cli(name: &OsStr, cmd: &[OsString]) -> Option<&'static str> {
    let mut hay = name.to_string_lossy().to_lowercase();
    for arg in cmd {
        hay.push(' ');
        hay.push_str(&arg.to_string_lossy().to_lowercase());
    }
    for tok in hay.split(|c: char| !c.is_ascii_alphanumeric()) {
        if tok.is_empty() {
            continue;
        }
        if let Some(cli) = AI_CLIS.iter().find(|c| c.id == tok) {
            return Some(cli.id);
        }
    }
    None
}

/// Más abajo de la raíz no se buscan CLIs.
const MAX_DEPTH: u32 = 12;

/// Procesos que cuelgan de las sesiones.
#[derive(Default)]
struct Procs {
    /// pid → nombre y argumentos
    info: HashMap<u32, (OsString, Vec<OsString>)>,
    children: HashMap<u32, Vec<u32>>,
}

/// En macOS solo se leen los descendientes de las sesiones. sysinfo copia los argumentos de
/// todos los procesos del sistema en cada vuelta, y eso gastaba un 4-5 % de CPU en reposo.
#[cfg(target_os = "macos")]
struct Scanner;

#[cfg(target_os = "macos")]
impl Scanner {
    fn new() -> Self {
        Scanner
    }

    fn scan(&mut self, roots: &[u32]) -> Procs {
        let mut procs = Procs::default();
        let mut queue: VecDeque<(u32, u32)> = roots.iter().map(|&pid| (pid, 0)).collect();
        while let Some((pid, depth)) = queue.pop_front() {
            if procs.info.contains_key(&pid) {
                continue;
            }
            let Some(name) = macos::process_name(pid) else {
                continue;
            };
            procs.info.insert(pid, (name, Vec::new()));
            // los lanzadores de Claude añaden hasta 3 niveles (ver claude_conversation)
            if depth < MAX_DEPTH + 3 {
                let kids = macos::child_pids(pid);
                queue.extend(kids.iter().map(|&k| (k, depth + 1)));
                procs.children.insert(pid, kids);
            }
        }
        procs
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use std::ffi::{OsStr, OsString};
    use std::os::unix::ffi::OsStrExt;
    use std::path::Path;

    const PROC_PPID_ONLY: u32 = 6;

    pub fn child_pids(pid: u32) -> Vec<u32> {
        let mut pids = vec![0u32; 256];
        loop {
            let size = std::mem::size_of_val(pids.as_slice());
            // SAFETY: el búfer mide `size` bytes y el sistema no escribe más que eso.
            let used = unsafe {
                libc::proc_listpids(PROC_PPID_ONLY, pid, pids.as_mut_ptr().cast(), size as libc::c_int)
            };
            let used = usize::try_from(used).unwrap_or(0);
            // lleno: puede haber más hijos de los que cabían
            if used >= size {
                pids.resize(pids.len() * 2, 0);
                continue;
            }
            pids.truncate(used / std::mem::size_of::<u32>());
            return pids;
        }
    }

    /// Nombre con el que se lanzó el proceso. La ruta real no sirve: `claude` es un enlace a un
    /// binario que se llama como su versión. Solo se usa si no hay permiso para ver el resto.
    pub fn process_name(pid: u32) -> Option<OsString> {
        let path = launch_path(pid).or_else(|| real_path(pid))?;
        Path::new(OsStr::from_bytes(&path)).file_name().map(OsStr::to_os_string)
    }

    /// KERN_PROCARGS2 devuelve `argc` (un entero), la ruta terminada en 0 y los argumentos.
    fn launch_path(pid: u32) -> Option<Vec<u8>> {
        let mut mib = [libc::CTL_KERN, libc::KERN_PROCARGS2, pid as libc::c_int];
        let mut read = |buf: *mut libc::c_void, len: &mut usize| {
            // SAFETY: `buf` es nulo (solo se pide el tamaño) o tiene `len` bytes.
            unsafe { libc::sysctl(mib.as_mut_ptr(), 3, buf, len, std::ptr::null_mut(), 0) == 0 }
        };
        let mut len = 0;
        if !read(std::ptr::null_mut(), &mut len) {
            return None;
        }
        let mut data = vec![0u8; len];
        if !read(data.as_mut_ptr().cast(), &mut len) {
            return None;
        }
        data.truncate(len);
        let path = data.get(std::mem::size_of::<libc::c_int>()..)?.split(|&b| b == 0).next()?;
        (!path.is_empty()).then(|| path.to_vec())
    }

    fn real_path(pid: u32) -> Option<Vec<u8>> {
        let mut buf = vec![0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
        // SAFETY: el búfer tiene el tamaño que se indica.
        let len = unsafe { libc::proc_pidpath(pid as libc::c_int, buf.as_mut_ptr().cast(), buf.len() as u32) };
        buf.truncate(usize::try_from(len).ok().filter(|&n| n > 0)?);
        Some(buf)
    }
}

#[cfg(not(target_os = "macos"))]
struct Scanner(sysinfo::System);

#[cfg(not(target_os = "macos"))]
impl Scanner {
    fn new() -> Self {
        Scanner(sysinfo::System::new())
    }

    fn scan(&mut self, roots: &[u32]) -> Procs {
        let mut procs = Procs::default();
        if roots.is_empty() {
            return procs;
        }
        // solo nombre y padre: ni memoria, ni CPU, ni disco
        self.0.refresh_processes_specifics(
            sysinfo::ProcessesToUpdate::All,
            true,
            sysinfo::ProcessRefreshKind::nothing(),
        );
        for (pid, p) in self.0.processes() {
            procs.info.insert(pid.as_u32(), (p.name().to_os_string(), p.cmd().to_vec()));
            if let Some(parent) = p.parent() {
                procs.children.entry(parent.as_u32()).or_default().push(pid.as_u32());
            }
        }
        procs
    }
}

/// BFS sobre el árbol de procesos de la sesión; devuelve la primera CLI
/// encontrada y su pid (el shell raíz primero, después sus descendientes).
fn find_ai(procs: &Procs, root: u32) -> Option<(&'static str, u32)> {
    let mut queue: Vec<(u32, u32)> = vec![(root, 0)];
    let mut seen: HashSet<u32> = HashSet::new();
    while let Some((pid, depth)) = queue.pop() {
        if depth > MAX_DEPTH || !seen.insert(pid) {
            continue;
        }
        if let Some((name, cmd)) = procs.info.get(&pid) {
            if let Some(id) = match_cli(name, cmd) {
                return Some((id, pid));
            }
        }
        if let Some(kids) = procs.children.get(&pid) {
            for &k in kids {
                queue.push((k, depth + 1));
            }
        }
    }
    None
}

/// Conversación que Claude Code tiene abierta. Cada proceso interactivo la anota en
/// `~/.claude/sessions/<pid>.json`; con lanzadores (npm en Windows) el pid es el de un hijo.
fn claude_conversation(home: &Path, children: &HashMap<u32, Vec<u32>>, pid: u32) -> Option<String> {
    let mut queue = VecDeque::from([(pid, 0)]);
    while let Some((pid, depth)) = queue.pop_front() {
        let file = home.join(format!(".claude/sessions/{pid}.json"));
        if let Some(id) = std::fs::read(file)
            .ok()
            .and_then(|raw| serde_json::from_slice::<serde_json::Value>(&raw).ok())
            .and_then(|v| uuid::Uuid::parse_str(v.get("sessionId")?.as_str()?).ok())
        {
            return Some(id.to_string());
        }
        if depth < 3 {
            queue.extend(children.get(&pid).into_iter().flatten().map(|&k| (k, depth + 1)));
        }
    }
    None
}

/// `claude --resume <id>` falla si la conversación no llegó a tener mensajes.
fn conversation_exists(home: &Path, id: &str) -> bool {
    let Ok(id) = uuid::Uuid::parse_str(id) else {
        return false;
    };
    std::fs::read_dir(home.join(".claude/projects"))
        .into_iter()
        .flatten()
        .flatten()
        .any(|dir| dir.path().join(format!("{id}.jsonl")).is_file())
}

#[tauri::command]
pub fn claude_session_exists(id: String) -> bool {
    conversation_exists(Path::new(&crate::home_dir_string()), &id)
}

pub fn spawn_watcher(app: tauri::AppHandle, sessions: SharedSessions) {
    std::thread::spawn(move || {
        let mut scanner = Scanner::new();
        let mut prev = AiStatus::default();
        let home = PathBuf::from(crate::home_dir_string());

        loop {
            std::thread::sleep(Duration::from_millis(800));

            // pids raíz de las sesiones vivas (el lock solo se sostiene aquí)
            let roots: Vec<(String, u32)> = {
                let guard = match sessions.lock() {
                    Ok(g) => g,
                    Err(_) => continue,
                };
                guard
                    .iter()
                    .filter_map(|(id, s)| s.pid.map(|p| (id.clone(), p)))
                    .collect()
            };

            let pids: Vec<u32> = roots.iter().map(|&(_, pid)| pid).collect();
            let procs = scanner.scan(&pids);

            let mut current = AiStatus::default();
            for (sid, root) in &roots {
                if let Some((id, pid)) = find_ai(&procs, *root) {
                    current.sessions.insert(sid.clone(), id.to_string());
                    if id == "claude" {
                        if let Some(conversation) = claude_conversation(&home, &procs.children, pid) {
                            current.resume.insert(sid.clone(), conversation);
                        }
                    }
                }
            }

            // emitir solo cuando algo cambió (evita spam de eventos)
            if current != prev {
                prev = current.clone();
                let _ = app.emit("ai-status", current);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "1a203968-904e-4c61-a94c-79d50f2a7adf";

    fn home(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("codigma-ai-{name}-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join(".claude/sessions")).unwrap();
        std::fs::create_dir_all(dir.join(".claude/projects/-p")).unwrap();
        dir
    }

    #[test]
    fn finds_the_conversation_of_a_process_or_its_child() {
        let home = home("find");
        let children = HashMap::from([(10, vec![11])]);
        assert_eq!(claude_conversation(&home, &children, 10), None);
        let file = home.join(".claude/sessions/11.json");
        // lo que se lee acaba en un comando: solo vale un UUID
        std::fs::write(&file, r#"{"sessionId":"x; rm -rf ~"}"#).unwrap();
        assert_eq!(claude_conversation(&home, &children, 10), None);
        std::fs::write(&file, format!(r#"{{"sessionId":"{ID}"}}"#)).unwrap();
        assert_eq!(claude_conversation(&home, &children, 10).as_deref(), Some(ID));
        std::fs::remove_dir_all(home).unwrap();
    }

    /// Un enlace llamado `claude` a otro binario, lanzado desde una shell: como el instalador.
    #[cfg(unix)]
    #[test]
    fn finds_a_cli_below_the_shell_by_its_launch_name() {
        let home = home("scan");
        let link = home.join("claude");
        std::os::unix::fs::symlink("/bin/sleep", &link).unwrap();
        let mut shell = std::process::Command::new("/bin/sh")
            .arg("-c")
            .arg(format!("(true; '{}' 30; true) & wait", link.display()))
            .spawn()
            .unwrap();
        let mut scanner = Scanner::new();
        let mut found = None;
        for _ in 0..50 {
            std::thread::sleep(Duration::from_millis(20));
            found = find_ai(&scanner.scan(&[shell.id()]), shell.id());
            if found.is_some() {
                break;
            }
        }
        // se cierra antes de comprobar, para no dejar procesos si falla
        if let Some((_, pid)) = found {
            let _ = std::process::Command::new("kill").arg(pid.to_string()).status();
        }
        let _ = shell.kill();
        let _ = shell.wait();
        std::fs::remove_dir_all(home).unwrap();
        assert_eq!(found.map(|f| f.0), Some("claude"));
        assert!(find_ai(&scanner.scan(&[std::process::id()]), std::process::id()).is_none());
        assert!(scanner.scan(&[]).info.is_empty());
    }

    #[test]
    fn only_conversations_with_messages_exist() {
        let home = home("exists");
        assert!(!conversation_exists(&home, ID));
        std::fs::write(home.join(format!(".claude/projects/-p/{ID}.jsonl")), "{}").unwrap();
        assert!(conversation_exists(&home, ID));
        assert!(!conversation_exists(&home, "../x"));
        std::fs::remove_dir_all(home).unwrap();
    }
}
