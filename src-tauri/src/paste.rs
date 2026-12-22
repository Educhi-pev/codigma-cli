//! Pegado de capturas y archivos en la terminal.
//!
//! Las capturas se guardan en `<datos locales de la app>/pasted` y a la terminal
//! solo llega la ruta: un PTY transporta texto, no imágenes.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use tauri::ipc::{InvokeBody, Request};
use tauri::Manager;

const PREFIX: &str = "captura-";
const MAX_BYTES: usize = 50 * 1024 * 1024;
const KEEP: Duration = Duration::from_secs(30 * 24 * 60 * 60);

fn dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(base.join("pasted"))
}

fn extension(mime: &str) -> Option<&'static str> {
    match mime {
        "image/png" => Some("png"),
        "image/jpeg" => Some("jpg"),
        "image/gif" => Some("gif"),
        "image/webp" => Some("webp"),
        "image/bmp" => Some("bmp"),
        _ => None,
    }
}

fn save(dir: &Path, mime: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    let ext = extension(mime).ok_or_else(|| format!("tipo de imagen no soportado: {mime}"))?;
    if bytes.is_empty() || bytes.len() > MAX_BYTES {
        return Err(format!("tamaño de imagen no válido: {} bytes", bytes.len()));
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{PREFIX}{}.{ext}", uuid::Uuid::new_v4()));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path)
}

/// Borra solo capturas creadas por la app y más antiguas que `keep`.
fn cleanup(dir: &Path, keep: Duration) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let now = SystemTime::now();
    for entry in entries.flatten() {
        let ours = entry.file_name().to_string_lossy().starts_with(PREFIX);
        let old = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| now.duration_since(t).ok())
            .is_some_and(|age| age > keep);
        if ours && old {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

pub fn cleanup_old(app: &tauri::AppHandle) {
    if let Ok(dir) = dir(app) {
        std::thread::spawn(move || cleanup(&dir, KEEP));
    }
}

#[tauri::command(async)]
pub fn save_pasted_image(app: tauri::AppHandle, request: Request<'_>) -> Result<String, String> {
    let mime = request
        .headers()
        .get("x-image-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    let path = match request.body() {
        InvokeBody::Raw(bytes) => save(&dir(&app)?, mime, bytes)?,
        // si el protocolo IPC no está disponible, Tauri envía los bytes como JSON
        InvokeBody::Json(v) => {
            let bytes: Vec<u8> = serde_json::from_value(v.clone()).map_err(|e| e.to_string())?;
            save(&dir(&app)?, mime, &bytes)?
        }
    };
    Ok(path.to_string_lossy().into_owned())
}

/// Rutas de los archivos copiados en el Explorador (CF_HDROP).
#[tauri::command]
pub fn clipboard_files() -> Vec<String> {
    #[cfg(windows)]
    {
        read_hdrop()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

#[cfg(windows)]
fn read_hdrop() -> Vec<String> {
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
    };
    use windows_sys::Win32::UI::Shell::DragQueryFileW;
    const CF_HDROP: u32 = 15;

    let mut out = Vec::new();
    // SAFETY: el handle pertenece al portapapeles y solo se usa mientras está
    // abierto; cada búfer mide lo que pide DragQueryFileW más el NUL final.
    unsafe {
        if IsClipboardFormatAvailable(CF_HDROP) == 0 || OpenClipboard(std::ptr::null_mut()) == 0 {
            return out;
        }
        let drop = GetClipboardData(CF_HDROP);
        if !drop.is_null() {
            let count = DragQueryFileW(drop, u32::MAX, std::ptr::null_mut(), 0);
            for i in 0..count {
                let len = DragQueryFileW(drop, i, std::ptr::null_mut(), 0);
                let mut buf = vec![0u16; len as usize + 1];
                let n = DragQueryFileW(drop, i, buf.as_mut_ptr(), len + 1);
                out.push(String::from_utf16_lossy(&buf[..n as usize]));
            }
        }
        CloseClipboard();
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_and_cleans_only_own_files() {
        let dir = std::env::temp_dir().join(format!("tm-paste-{}", uuid::Uuid::new_v4()));
        let img = save(&dir, "image/png", b"png").unwrap();
        let other = dir.join("ajeno.png");
        std::fs::write(&other, b"x").unwrap();
        assert_eq!(std::fs::read(&img).unwrap(), b"png");

        cleanup(&dir, KEEP);
        assert!(img.exists());
        std::thread::sleep(Duration::from_millis(30));
        cleanup(&dir, Duration::ZERO);
        assert!(!img.exists() && other.exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn rejects_unknown_types_and_empty() {
        let dir = std::env::temp_dir();
        assert!(save(&dir, "text/html", b"x").is_err());
        assert!(save(&dir, "image/png", b"").is_err());
    }
}
