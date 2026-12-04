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
fn find_in_path(name: &str) -> Option<String> {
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

#[cfg(target_os = "macos")]
pub fn detect_shells() -> Vec<ShellInfo> {
    let mut out = Vec::new();
    for (id, name, short, path) in [
        ("zsh", "zsh", "zsh", "/bin/zsh"),
        ("bash", "bash", "bash", "/bin/bash"),
    ] {
        if std::path::Path::new(path).is_file() {
            out.push(ShellInfo {
                id: id.into(),
                name: name.into(),
                short: short.into(),
                path: path.into(),
                args: vec![],
            });
        }
    }
    out
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn detect_shells() -> Vec<ShellInfo> {
    vec![ShellInfo {
        id: "bash".into(),
        name: "bash".into(),
        short: "bash".into(),
        path: "/bin/bash".into(),
        args: vec![],
    }]
}

pub fn find_shell(id: &str) -> Option<ShellInfo> {
    detect_shells().into_iter().find(|s| s.id == id)
}
