//! Abrir archivos del panel Files con su programa predeterminado.

use std::path::Path;
use std::process::Command;

/// Extensiones que Windows ejecutaría al abrirlas: un clic en el panel solo
/// debe mostrarlas en su carpeta, nunca lanzarlas.
const RUNNABLE: &[&str] = &[
    "exe", "com", "scr", "pif", "bat", "cmd", "ps1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "hta",
    "msi", "msp", "msc", "cpl", "reg", "lnk", "url", "jar", "appref-ms", "application", "command",
    "app", "desktop", "sh", "py", "pyw", "rb", "pl",
];

fn is_runnable(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| RUNNABLE.contains(&e.to_ascii_lowercase().as_str()))
}

#[cfg(windows)]
fn command(path: &Path, reveal: bool) -> Command {
    use std::os::windows::process::CommandExt;
    let mut cmd = Command::new("explorer.exe");
    // explorer interpreta sus argumentos a su manera; un nombre en Windows no puede llevar comillas
    let select = if reveal { "/select," } else { "" };
    cmd.raw_arg(format!("{select}\"{}\"", path.display()));
    cmd
}

#[cfg(target_os = "macos")]
fn command(path: &Path, reveal: bool) -> Command {
    let mut cmd = Command::new("open");
    if reveal {
        cmd.arg("-R");
    }
    cmd.arg(path);
    cmd
}

#[cfg(not(any(windows, target_os = "macos")))]
fn command(path: &Path, reveal: bool) -> Command {
    let mut cmd = Command::new("xdg-open");
    cmd.arg(if reveal { path.parent().unwrap_or(path) } else { path });
    cmd
}

#[tauri::command(async)]
pub fn open_file(path: String) -> Result<(), String> {
    let path = Path::new(&path);
    if !path.is_absolute() || !path.exists() {
        return Err(format!("{} no existe", path.display()));
    }
    // se espera al proceso para no dejar zombis; explorer devuelve 1 aunque abra bien
    let mut child = command(path, is_runnable(path)).spawn().map_err(|e| e.to_string())?;
    std::thread::spawn(move || child.wait());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_runs_programs() {
        assert!(is_runnable(Path::new("setup.EXE")) && is_runnable(Path::new("a.ps1")));
        assert!(!is_runnable(Path::new("foto.png")) && !is_runnable(Path::new("README")));
    }

    #[test]
    fn rejects_missing_files() {
        assert!(open_file("no-existe.txt".into()).is_err());
    }
}
