// Fase 2: detección de la CLI de AI activa en cada sesión.
//
// Un hilo propio, cada ~800ms, toma los pids raíz de las sesiones PTY,
// camina su árbol de procesos y busca una CLI de AI conocida. Cuando el
// conjunto cambia, emite el evento `ai-status` al frontend.

use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::time::Duration;

use sysinfo::{Pid, ProcessesToUpdate, System};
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

#[derive(Clone, serde::Serialize)]
pub struct AiStatus {
    /// sessionId → id de la CLI activa en esa sesión
    pub sessions: HashMap<String, String>,
}

/// Compara el nombre de proceso + command line contra los ids del registro
/// usando tokens de solo letras/números (así "claude-code", "claude.exe" o
/// ".../claude-code/cli.js" todos producen el token "claude").
fn match_cli(name: &OsStr, cmd: &[std::ffi::OsString]) -> Option<&'static str> {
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

/// BFS sobre el árbol de procesos de la sesión; devuelve la primera CLI
/// encontrada (el shell raíz primero, después sus descendientes).
fn find_ai(sys: &System, children: &HashMap<u32, Vec<u32>>, root: u32) -> Option<&'static str> {
    let mut queue: Vec<(u32, u32)> = vec![(root, 0)];
    let mut seen: HashSet<u32> = HashSet::new();
    while let Some((pid, depth)) = queue.pop() {
        if depth > 12 || !seen.insert(pid) {
            continue;
        }
        if let Some(p) = sys.process(Pid::from_u32(pid)) {
            if let Some(id) = match_cli(p.name(), p.cmd()) {
                return Some(id);
            }
        }
        if let Some(kids) = children.get(&pid) {
            for &k in kids {
                queue.push((k, depth + 1));
            }
        }
    }
    None
}

pub fn spawn_watcher(app: tauri::AppHandle, sessions: SharedSessions) {
    std::thread::spawn(move || {
        // new_all deja habilitados todos los refresh kinds (incluye cmd)
        let mut sys = System::new_all();
        let mut prev: HashMap<String, String> = HashMap::new();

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

            sys.refresh_processes(ProcessesToUpdate::All, true);

            // índice padre → hijos para caminar los árboles
            let mut children: HashMap<u32, Vec<u32>> = HashMap::new();
            for (pid, p) in sys.processes() {
                if let Some(par) = p.parent() {
                    children.entry(par.as_u32()).or_default().push(pid.as_u32());
                }
            }

            let mut current: HashMap<String, String> = HashMap::new();
            for (sid, root) in &roots {
                if let Some(id) = find_ai(&sys, &children, *root) {
                    current.insert(sid.clone(), id.to_string());
                }
            }

            // emitir solo cuando algo cambió (evita spam de eventos)
            if current != prev {
                prev = current.clone();
                let _ = app.emit("ai-status", AiStatus { sessions: current });
            }
        }
    });
}
