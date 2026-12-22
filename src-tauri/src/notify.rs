//! Avisos nativos del sistema cuando un agente termina.
//!
//! En Windows, al hacer clic se trae la ventana al frente y se emite
//! `notify-click` con el id de la sesión para que la UI la enfoque.

#[cfg(windows)]
const APP_ID: &str = "com.paiva.terminal";

/// Windows descarta en silencio los avisos de un AppUserModelID sin registrar,
/// y en desarrollo no hay instalador que lo registre: se hace aquí (HKCU).
#[cfg(windows)]
fn register_app_id() -> Result<(), String> {
    use windows_sys::Win32::System::Registry::{RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ};

    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
    let key = wide(&format!("Software\\Classes\\AppUserModelId\\{APP_ID}"));
    let name = wide("DisplayName");
    let value = wide("Codigma CLI");
    // SAFETY: punteros a buffers UTF-16 terminados en nulo que viven toda la llamada.
    let code = unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ptr(),
            REG_SZ,
            value.as_ptr().cast(),
            (value.len() * 2) as u32,
        )
    };
    if code == 0 {
        Ok(())
    } else {
        Err(format!("no se pudo registrar la app para avisos (error {code})"))
    }
}

#[cfg(windows)]
fn show(title: &str, body: &str, on_click: impl Fn() + Send + 'static) -> Result<(), String> {
    use std::sync::OnceLock;
    static REGISTERED: OnceLock<Result<(), String>> = OnceLock::new();
    REGISTERED.get_or_init(register_app_id).clone()?;

    tauri_winrt_notification::Toast::new(APP_ID)
        .title(title)
        .text1(body)
        .on_activated(move |_| {
            on_click();
            Ok(())
        })
        .show()
        .map_err(|e| e.to_string())
}

#[cfg(not(windows))]
fn show(title: &str, body: &str, _on_click: impl Fn() + Send + 'static) -> Result<(), String> {
    notify_rust::Notification::new()
        .appname("Codigma CLI")
        .summary(title)
        .body(body)
        .show()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// `async` para no bloquear el hilo de la interfaz mientras el sistema responde.
#[tauri::command]
pub async fn notify(
    app: tauri::AppHandle,
    session_id: String,
    title: String,
    body: String,
) -> Result<(), String> {
    use tauri::{Emitter, Manager};

    show(&title, &body, move || {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
        }
        let _ = app.emit("notify-click", &session_id);
    })
}

#[cfg(all(test, windows))]
mod tests {
    /// Muestra un aviso real: `cargo test shows_toast -- --ignored`
    #[test]
    #[ignore]
    fn shows_toast() {
        super::show("Prueba de Codigma CLI", "Aviso de prueba <ok> & listo", || {}).unwrap();
        std::thread::sleep(std::time::Duration::from_secs(2));
    }
}
