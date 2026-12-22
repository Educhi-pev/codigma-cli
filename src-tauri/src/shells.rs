use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct ShellInfo {
    pub id: String,
    pub name: String,
    pub short: String,
    pub path: String,
    pub args: Vec<String>,
}

/// Busca un ejecutable en PATH (con extensiones de PATHEXT en Windows).
#[cfg(windows)]
pub fn find_in_path(name: &str) -> Option<String> {
    let path_var = std::env::var("PATH").ok()?;
    let exts: Vec<String> = std::env::var("PATHEXT")
        .unwrap_or_else(|_| ".EXE;.CMD;.BAT".into())
        .split(';')
        .filter(|e| !e.is_empty())
        .map(|e| e.to_string())
        .collect();

    for dir in path_var.split(';') {
        if dir.is_empty() {
            continue;
        }
        let direct = std::path::Path::new(dir).join(name);
        if direct.is_file() {
            return Some(direct.to_string_lossy().to_string());
        }
        for ext in &exts {
            let p = std::path::Path::new(dir).join(format!("{name}{ext}"));
            if p.is_file() {
                return Some(p.to_string_lossy().to_string());
            }
        }
    }
    None
}

#[cfg(windows)]
pub fn detect_shells() -> Vec<ShellInfo> {
    let mut out = Vec::new();

    // PowerShell 5.1 (presente en todo Windows)
    let ps = std::path::Path::new(
        "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    );
    if ps.is_file() {
        out.push(ShellInfo {
            id: "powershell".into(),
            name: "PowerShell".into(),
            short: "PS".into(),
            path: ps.to_string_lossy().to_string(),
            args: vec!["-NoLogo".into()],
        });
    }

    // CMD
    let cmd = std::path::Path::new("C:\\Windows\\System32\\cmd.exe");
    if cmd.is_file() {
        out.push(ShellInfo {
            id: "cmd".into(),
            name: "CMD".into(),
            short: "CMD".into(),
            path: cmd.to_string_lossy().to_string(),
            args: vec![],
        });
    }

    // PowerShell 7+ (si está instalado)
    if let Some(pwsh) = find_in_path("pwsh") {
        out.push(ShellInfo {
            id: "pwsh".into(),
            name: "PowerShell 7".into(),
            short: "PS7".into(),
            path: pwsh,
            args: vec!["-NoLogo".into()],
        });
    }

    out
}

/// Busca un ejecutable en PATH (Unix: separador ':').
#[cfg(not(windows))]
pub fn find_in_path(name: &str) -> Option<String> {
    let path_var = std::env::var("PATH").ok()?;
    for dir in path_var.split(':') {
        if dir.is_empty() {
            continue;
        }
        let p = std::path::Path::new(dir).join(name);
        if p.is_file() {
            return Some(p.to_string_lossy().to_string());
        }
    }
    None
}

#[cfg(not(windows))]
fn push_shell(out: &mut Vec<ShellInfo>, id: &str, name: &str, short: &str, path: String) {
    if out.iter().any(|s| s.id == id) {
        return;
    }
    out.push(ShellInfo {
        id: id.into(),
        name: name.into(),
        short: short.into(),
        path,
        args: vec![],
    });
}

/// Detección compartida para macOS y Linux:
/// 1. `$SHELL` del usuario (la shell por defecto de la sesión) va primero.
/// 2. Luego las conocidas si están instaladas: zsh, fish, bash, sh.
/// 3. Fallback a las rutas absolutas clásicas de Unix.
#[cfg(not(windows))]
fn detect_shells_unix() -> Vec<ShellInfo> {
    let mut out = Vec::new();

    if let Ok(sh) = std::env::var("SHELL") {
        if std::path::Path::new(&sh).is_file() {
            let name = std::path::Path::new(&sh)
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| sh.clone());
            push_shell(&mut out, &name, &name, &name, sh);
        }
    }

    for id in ["zsh", "fish", "bash", "sh"] {
        if let Some(p) = find_in_path(id) {
            push_shell(&mut out, id, id, id, p);
        }
    }

    if out.is_empty() {
        for p in ["/bin/zsh", "/usr/bin/zsh", "/bin/bash", "/usr/bin/bash", "/bin/sh"] {
            if std::path::Path::new(p).is_file() {
                let name = std::path::Path::new(p)
                    .file_name()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| "sh".into());
                push_shell(&mut out, &name, &name, &name, p.to_string());
                break;
            }
        }
    }

    out
}

#[cfg(target_os = "macos")]
pub fn detect_shells() -> Vec<ShellInfo> {
    detect_shells_unix()
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn detect_shells() -> Vec<ShellInfo> {
    detect_shells_unix()
}

pub fn find_shell(id: &str) -> Option<ShellInfo> {
    detect_shells().into_iter().find(|s| s.id == id)
}
