//! Leer y guardar archivos desde el editor integrado.

use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

const MAX_TEXT: u64 = 5 * 1024 * 1024;
const MAX_IMAGE: u64 = 50 * 1024 * 1024;
const BOM: &str = "\u{feff}";

#[derive(Debug, serde::Serialize)]
pub struct TextFile {
    content: String,
    /// el archivo empezaba con BOM UTF-8: se repone al guardar
    bom: bool,
    version: String,
}

/// Huella barata del contenido en disco: detecta que otro programa (o un agente) lo cambió.
fn version_of(path: &Path) -> Result<String, String> {
    let meta = fs::metadata(path).map_err(|e| e.to_string())?;
    let at = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_nanos());
    Ok(format!("{at}-{}", meta.len()))
}

fn check(path: &Path, max: u64) -> Result<(), String> {
    let meta = fs::metadata(path).map_err(|e| e.to_string())?;
    if !meta.is_file() {
        return Err("No es un archivo".into());
    }
    if meta.len() > max {
        return Err(format!("Es demasiado grande para abrirlo aquí (máximo {} MB)", max / 1024 / 1024));
    }
    Ok(())
}

#[tauri::command(async)]
pub fn read_file(path: String) -> Result<TextFile, String> {
    let path = Path::new(&path);
    check(path, MAX_TEXT)?;
    // la versión se toma antes de leer: un cambio a mitad se detecta en la próxima comprobación
    let version = version_of(path)?;
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    let text = String::from_utf8(bytes)
        .ok()
        .filter(|t| !t.contains('\0'))
        .ok_or("No es texto UTF-8: editarlo aquí podría dañarlo")?;
    let (bom, content) = match text.strip_prefix(BOM) {
        Some(rest) => (true, rest.to_string()),
        None => (false, text),
    };
    Ok(TextFile { content, bom, version })
}

#[tauri::command(async)]
pub fn read_image(path: String) -> Result<tauri::ipc::Response, String> {
    let path = Path::new(&path);
    check(path, MAX_IMAGE)?;
    fs::read(path).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
}

/// Versión actual en disco; `None` si el archivo ya no existe.
#[tauri::command(async)]
pub fn file_version(path: String) -> Result<Option<String>, String> {
    let path = Path::new(&path);
    if !path.try_exists().map_err(|e| e.to_string())? {
        return Ok(None);
    }
    version_of(path).map(Some)
}

/// Guarda y devuelve la versión nueva. Con `expected`, falla con "conflict" si el
/// archivo ya no es el que se abrió, para no pisar cambios ajenos.
#[tauri::command(async)]
pub fn write_file(path: String, content: String, bom: bool, expected: Option<String>) -> Result<String, String> {
    let path = Path::new(&path);
    if !path.is_absolute() {
        return Err("La ruta debe ser absoluta".into());
    }
    if expected.is_some() && version_of(path).ok() != expected {
        return Err("conflict".into());
    }
    let text = if bom { format!("{BOM}{content}") } else { content };
    fs::write(path, text).map_err(|e| e.to_string())?;
    version_of(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str, bytes: &[u8]) -> String {
        let path = std::env::temp_dir().join(format!("codigma-{}-{name}", uuid::Uuid::new_v4()));
        fs::write(&path, bytes).unwrap();
        path.to_string_lossy().into_owned()
    }

    #[test]
    fn round_trips_bytes_with_bom_and_crlf() {
        let original = "\u{feff}CLAVE=ñ\r\nB=2\r\n".as_bytes();
        let path = temp(".env", original);
        let file = read_file(path.clone()).unwrap();
        assert!(file.bom && file.content.starts_with("CLAVE"));
        write_file(path.clone(), file.content, file.bom, Some(file.version)).unwrap();
        assert_eq!(fs::read(&path).unwrap(), original);
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn does_not_overwrite_external_changes() {
        let path = temp("a.txt", b"uno");
        let opened = read_file(path.clone()).unwrap().version;
        fs::write(&path, "cambiado por otro").unwrap();
        let err = write_file(path.clone(), "mio".into(), false, Some(opened.clone())).unwrap_err();
        assert_eq!(err, "conflict");
        assert_eq!(fs::read(&path).unwrap(), b"cambiado por otro");
        write_file(path.clone(), "mio".into(), false, None).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"mio");
        fs::remove_file(&path).unwrap();
        assert_eq!(file_version(path.clone()).unwrap(), None);
        assert_eq!(write_file(path, "x".into(), false, Some(opened)).unwrap_err(), "conflict");
    }

    #[test]
    fn refuses_binary_and_non_utf8() {
        for bytes in [&b"a\0b"[..], &[0xff, 0xfe, 0x41][..]] {
            let path = temp("bin", bytes);
            assert!(read_file(path.clone()).is_err());
            fs::remove_file(path).unwrap();
        }
    }
}
