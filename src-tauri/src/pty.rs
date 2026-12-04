use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::Mutex;
use tauri::Emitter;

use crate::{PtyData, PtyExit, SharedSessions};

pub struct Session {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Mutex<Box<dyn portable_pty::Child + Send + Sync>>,
    /// pid del shell raíz de la sesión (para el watcher de CLIs de AI)
    pub pid: Option<u32>,
}

impl Session {
    pub fn write(&mut self, data: &str) -> Result<(), String> {
        self.writer
            .write_all(data.as_bytes())
            .map_err(|e| e.to_string())?;
        self.writer.flush().map_err(|e| e.to_string())
    }

    pub fn resize(&self, cols: u16, rows: u16) -> Result<(), String> {
        self.master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| e.to_string())
    }

    pub fn kill(&mut self) {
        if let Ok(mut child) = self.child.lock() {
            let _ = child.kill();
        }
    }
}

pub fn create_session(
    app: tauri::AppHandle,
    sessions: SharedSessions,
    shell_id: &str,
    cols: u16,
    rows: u16,
) -> Result<String, String> {
    let shell = crate::shells::find_shell(shell_id)
        .ok_or_else(|| format!("shell desconocido: {shell_id}"))?;

    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;

    let mut cmd = CommandBuilder::new(&shell.path);
    cmd.args(&shell.args);
    cmd.cwd(crate::home_dir_string());

    #[cfg(not(windows))]
    {
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
    }

    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("no se pudo iniciar {}: {}", shell.name, e))?;
    // cerrar el slave en el padre para que el reader reciba EOF al salir
    drop(pair.slave);

    let writer = pair
        .master
        .take_writer()
        .map_err(|e| e.to_string())?;
    let reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| e.to_string())?;

    let id = uuid::Uuid::new_v4().to_string();
    let pid = child.process_id();
    let session = Session {
        master: pair.master,
        writer: Box::new(writer),
        child: Mutex::new(child),
        pid,
    };
    sessions
        .lock()
        .map_err(|e| e.to_string())?
        .insert(id.clone(), session);

    spawn_reader(app, id.clone(), reader, sessions);
    Ok(id)
}

fn spawn_reader(
    app: tauri::AppHandle,
    session_id: String,
    mut reader: Box<dyn Read + Send>,
    sessions: SharedSessions,
) {
    std::thread::spawn(move || {
        let mut carry: Vec<u8> = Vec::new();
        let mut buf = [0u8; 16_384];

        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    carry.extend_from_slice(&buf[..n]);
                    // decodificar UTF-8 reteniendo secuencias incompletas entre lecturas
                    loop {
                        match std::str::from_utf8(&carry) {
                            Ok(s) => {
                                if !s.is_empty() {
                                    let _ = app.emit(
                                        "pty-data",
                                        PtyData {
                                            session_id: session_id.clone(),
                                            data: s.to_string(),
                                        },
                                    );
                                }
                                carry.clear();
                                break;
                            }
                            Err(e) => {
                                let valid = e.valid_up_to();
                                let invalid = e.error_len();
                                if valid > 0 {
                                    let s = String::from_utf8_lossy(&carry[..valid]).to_string();
                                    let _ = app.emit(
                                        "pty-data",
                                        PtyData {
                                            session_id: session_id.clone(),
                                            data: s,
                                        },
                                    );
                                    carry.drain(..valid);
                                    continue;
                                }
                                if invalid.is_some() {
                                    // byte inválido: emitir reemplazo y descartarlo
                                    let s = String::from_utf8_lossy(&carry[..1]).to_string();
                                    let _ = app.emit(
                                        "pty-data",
                                        PtyData {
                                            session_id: session_id.clone(),
                                            data: s,
                                        },
                                    );
                                    carry.drain(..1);
                                    continue;
                                }
                                // secuencia incompleta al final: esperar más datos
                                break;
                            }
                        }
                    }
                }
                Err(_) => break,
            }
        }

        let _ = app.emit(
            "pty-exit",
            PtyExit {
                session_id: session_id.clone(),
            },
        );

        // recolectar el proceso y limpiar el estado
        if let Ok(mut map) = sessions.lock() {
            if let Some(session) = map.remove(&session_id) {
                if let Ok(mut child) = session.child.lock() {
                    let _ = child.try_wait();
                }
            }
        }
    });
}

// mantener el tipo de sesión referenciado desde lib.rs
#[allow(dead_code)]
type _Sessions = HashMap<String, Session>;
