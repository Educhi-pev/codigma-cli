//! Tokens consumidos por cada CLI, leídos de lo que ellas mismas guardan en disco.
//!
//! Solo lectura y sin red: no se usan credenciales. El límite restante se muestra
//! únicamente si la CLI lo publica (Codex en sus sesiones; Claude Code vía su
//! status line oficial, ver scripts/claude-statusline.mjs).

use std::collections::{BTreeMap, HashMap};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::Value;

const WINDOW: Duration = Duration::from_secs(8 * 24 * 60 * 60);
/// tramos de 15 min: la UI los suma por día en la zona horaria local
const BUCKET: i64 = 900;

#[derive(Clone, Default, Debug, PartialEq, serde::Serialize)]
pub struct Bucket {
    pub at: i64,
    /// entrada nueva + salida
    pub tokens: u64,
    /// contexto releído de caché
    pub cached: u64,
}

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Limit {
    pub label: String,
    pub used: f64,
    #[serde(rename = "resetsAt")]
    pub resets_at: i64,
}

#[derive(Default, serde::Serialize)]
pub struct Usage {
    /// false si la CLI no guarda tokens que sepamos leer
    pub supported: bool,
    pub buckets: Vec<Bucket>,
    pub limits: Vec<Limit>,
    /// cuándo se midieron los límites (epoch, s)
    #[serde(rename = "limitsAt")]
    pub limits_at: Option<i64>,
}

#[derive(Default)]
struct Tally(BTreeMap<i64, (u64, u64)>);

impl Tally {
    fn add(&mut self, at: i64, tokens: u64, cached: u64) {
        let slot = self.0.entry(at - at.rem_euclid(BUCKET)).or_default();
        slot.0 += tokens;
        slot.1 += cached;
    }

    fn finish(self) -> Vec<Bucket> {
        self.0
            .into_iter()
            .map(|(at, (tokens, cached))| Bucket { at, tokens, cached })
            .collect()
    }
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

/// `2026-12-22T19:54:34.175Z` → epoch en segundos (las CLIs escriben siempre UTC).
fn parse_utc(s: &str) -> Option<i64> {
    let num = |r: std::ops::Range<usize>| s.get(r)?.parse::<i64>().ok();
    let (y, m, d) = (num(0..4)?, num(5..7)?, num(8..10)?);
    let (hh, mm, ss) = (num(11..13)?, num(14..16)?, num(17..19)?);
    // días desde 1970-01-01 (algoritmo civil de Howard Hinnant)
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * ((m + 9) % 12) + 2) / 5 + d - 1;
    let days = era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468;
    Some(days * 86_400 + hh * 3600 + mm * 60 + ss)
}

fn n(v: &Value, key: &str) -> u64 {
    v[key].as_u64().unwrap_or(0)
}

/// `.jsonl` tocados dentro de la ventana, en cualquier subcarpeta.
fn recent_jsonl(root: &Path, all: bool) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            let path = entry.path();
            if kind.is_dir() {
                stack.push(path);
            } else if path.extension().is_some_and(|e| e == "jsonl") {
                let recent = entry
                    .metadata()
                    .and_then(|m| m.modified())
                    .is_ok_and(|t| t.elapsed().map_or(true, |age| age < WINDOW));
                if all || recent {
                    out.push(path);
                }
            }
        }
    }
    out
}

/// Recorre las líneas que contienen `needle`, ya parseadas.
fn each_line(path: &Path, needle: &str, mut f: impl FnMut(&Value)) {
    let Ok(file) = std::fs::File::open(path) else { return };
    for line in BufReader::new(file).split(b'\n').map_while(Result::ok) {
        let line = String::from_utf8_lossy(&line);
        if !line.contains(needle) {
            continue;
        }
        if let Ok(v) = serde_json::from_str::<Value>(&line) {
            f(&v);
        }
    }
}

fn claude(home: &Path) -> Usage {
    // un mismo mensaje se escribe en varias líneas (una por bloque) y se copia al
    // retomar una sesión: se cuenta una vez, con su última lectura
    let mut seen: HashMap<String, (i64, u64, u64)> = HashMap::new();
    for path in recent_jsonl(&home.join(".claude/projects"), false) {
        each_line(&path, "\"usage\"", |v| {
            if v["type"] != "assistant" {
                return;
            }
            let (Some(id), Some(at)) = (
                v["message"]["id"].as_str(),
                v["timestamp"].as_str().and_then(parse_utc),
            ) else {
                return;
            };
            let u = &v["message"]["usage"];
            let tokens =
                n(u, "input_tokens") + n(u, "cache_creation_input_tokens") + n(u, "output_tokens");
            let entry = seen.entry(id.to_string()).or_insert((at, 0, 0));
            if tokens >= entry.1 {
                *entry = (entry.0.min(at), tokens, n(u, "cache_read_input_tokens"));
            }
        });
    }
    let mut tally = Tally::default();
    for (at, tokens, cached) in seen.into_values() {
        tally.add(at, tokens, cached);
    }

    let saved: Value = std::fs::read(home.join(".claude/terminal-usage.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    let limits = [("five_hour", "5h"), ("seven_day", "Week")]
        .iter()
        .filter_map(|(key, label)| {
            let w = &saved["rate_limits"][key];
            Some(Limit {
                label: label.to_string(),
                used: w["used_percentage"].as_f64()?,
                resets_at: w["resets_at"].as_i64()?,
            })
        })
        .collect();
    Usage {
        supported: true,
        buckets: tally.finish(),
        limits,
        limits_at: saved["at"].as_i64(),
    }
}

fn codex_limit(w: &Value) -> Option<Limit> {
    let minutes = w["window_minutes"].as_i64()?;
    Some(Limit {
        label: match minutes {
            10_080 => "Week".into(),
            m if m % 1440 == 0 => format!("{}d", m / 1440),
            m if m % 60 == 0 => format!("{}h", m / 60),
            m => format!("{m}m"),
        },
        used: w["used_percent"].as_f64()?,
        resets_at: w["resets_at"].as_i64()?,
    })
}

fn codex(home: &Path) -> Usage {
    let mut tally = Tally::default();
    let mut latest: Option<(i64, Vec<Limit>)> = None;
    // todas las sesiones: el último límite conocido puede ser anterior a la ventana
    for path in recent_jsonl(&home.join(".codex/sessions"), true) {
        let mut prev = (0u64, 0u64);
        each_line(&path, "\"token_count\"", |v| {
            let Some(at) = v["timestamp"].as_str().and_then(parse_utc) else { return };
            let total = &v["payload"]["info"]["total_token_usage"];
            if total.is_object() {
                // el total es acumulado por sesión: se suma solo lo nuevo
                let cached = n(total, "cached_input_tokens");
                let tokens =
                    (n(total, "input_tokens") + n(total, "output_tokens")).saturating_sub(cached);
                tally.add(at, tokens.saturating_sub(prev.0), cached.saturating_sub(prev.1));
                prev = (tokens, cached);
            }
            let rl = &v["payload"]["rate_limits"];
            let limits: Vec<Limit> = ["primary", "secondary"]
                .iter()
                .filter_map(|k| codex_limit(&rl[k]))
                .collect();
            if !limits.is_empty() && latest.as_ref().is_none_or(|(t, _)| at >= *t) {
                latest = Some((at, limits));
            }
        });
    }
    let (limits_at, limits) = latest.map_or((None, Vec::new()), |(t, l)| (Some(t), l));
    Usage {
        supported: true,
        buckets: tally.finish(),
        limits,
        limits_at,
    }
}

fn opencode(home: &Path) -> Result<Usage, rusqlite::Error> {
    let path = home.join(".local/share/opencode/opencode.db");
    let mut usage = Usage {
        supported: true,
        ..Default::default()
    };
    if !path.exists() {
        return Ok(usage);
    }
    let db = rusqlite::Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    db.busy_timeout(Duration::from_secs(2))?;
    let since = (now() - WINDOW.as_secs() as i64) * 1000;
    let mut seen: HashMap<String, (i64, u64, u64)> = HashMap::new();
    // versiones viejas usan `message`; las nuevas, `session_message`
    for table in ["message", "session_message"] {
        let exists = db
            .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1")?
            .exists([table])?;
        if !exists {
            continue;
        }
        let mut stmt =
            db.prepare(&format!("SELECT id, time_created, data FROM {table} WHERE time_created >= ?1"))?;
        let mut rows = stmt.query([since])?;
        while let Some(row) = rows.next()? {
            let (id, ms, data): (String, i64, String) = (row.get(0)?, row.get(1)?, row.get(2)?);
            let Ok(v) = serde_json::from_str::<Value>(&data) else { continue };
            let t = &v["tokens"];
            if !t.is_object() {
                continue;
            }
            let tokens = n(t, "input") + n(t, "output") + n(t, "reasoning") + n(&t["cache"], "write");
            seen.insert(id, (ms / 1000, tokens, n(&t["cache"], "read")));
        }
    }
    let mut tally = Tally::default();
    for (at, tokens, cached) in seen.into_values() {
        tally.add(at, tokens, cached);
    }
    usage.buckets = tally.finish();
    Ok(usage)
}

fn read(cli: &str, home: &Path) -> Result<Usage, String> {
    let mut usage = match cli {
        "claude" => claude(home),
        "codex" => codex(home),
        "opencode" => opencode(home).map_err(|e| e.to_string())?,
        _ => Usage::default(),
    };
    let since = now() - WINDOW.as_secs() as i64;
    usage.buckets.retain(|b| b.at >= since);
    Ok(usage)
}

/// `async` + hilo aparte: leer los registros puede tardar y no debe frenar la interfaz.
#[tauri::command]
pub async fn token_usage(cli: String) -> Result<Usage, String> {
    let home = PathBuf::from(crate::home_dir_string());
    tauri::async_runtime::spawn_blocking(move || read(&cli, &home))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn home(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("terminal-usage-{name}-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn write(path: PathBuf, text: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    #[test]
    fn parses_utc_timestamps() {
        assert_eq!(parse_utc("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_utc("2024-02-29T12:00:01.5Z"), Some(1_709_208_001));
        assert_eq!(parse_utc("nope"), None);
    }

    #[test]
    fn claude_counts_each_message_once() {
        let home = home("claude");
        let line = |out: u32| {
            format!(
                r#"{{"type":"assistant","timestamp":"2026-12-22T10:00:00Z","message":{{"id":"m1","usage":{{"input_tokens":2,"cache_creation_input_tokens":10,"cache_read_input_tokens":500,"output_tokens":{out}}}}}}}"#
            )
        };
        write(home.join(".claude/projects/a/s.jsonl"), &format!("{}\n{}\nrota\n", line(1), line(30)));
        write(home.join(".claude/projects/a/s/subagents/x.jsonl"), &line(30));
        write(
            home.join(".claude/terminal-usage.json"),
            r#"{"at":5,"rate_limits":{"five_hour":{"used_percentage":23.5,"resets_at":99}}}"#,
        );
        let u = claude(&home);
        assert_eq!(u.buckets.len(), 1);
        assert_eq!((u.buckets[0].tokens, u.buckets[0].cached), (42, 500));
        assert_eq!(u.limits, vec![Limit { label: "5h".into(), used: 23.5, resets_at: 99 }]);
        std::fs::remove_dir_all(home).unwrap();
    }

    #[test]
    fn codex_adds_only_new_tokens_and_keeps_latest_limit() {
        let home = home("codex");
        let line = |min: u32, input: u32, used: u32| {
            format!(
                r#"{{"timestamp":"2026-12-05T00:{min:02}:00Z","payload":{{"type":"token_count","info":{{"total_token_usage":{{"input_tokens":{input},"cached_input_tokens":10,"output_tokens":5}}}},"rate_limits":{{"primary":{{"used_percent":{used},"window_minutes":300,"resets_at":7}},"secondary":null}}}}}}"#
            )
        };
        write(
            home.join(".codex/sessions/2026/12/05/r.jsonl"),
            &[line(1, 100, 3), line(2, 100, 3), line(3, 150, 8)].join("\n"),
        );
        let u = codex(&home);
        assert_eq!(u.buckets.iter().map(|b| b.tokens).sum::<u64>(), 145);
        assert_eq!(u.buckets.iter().map(|b| b.cached).sum::<u64>(), 10);
        assert_eq!(u.limits, vec![Limit { label: "5h".into(), used: 8.0, resets_at: 7 }]);
        std::fs::remove_dir_all(home).unwrap();
    }

    /// Lectura de los datos reales de este equipo: `cargo test real_usage -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn real_usage() {
        let home = PathBuf::from(crate::home_dir_string());
        for cli in ["claude", "codex", "opencode"] {
            let start = std::time::Instant::now();
            let u = read(cli, &home).unwrap();
            println!(
                "{cli}: {} tokens, {} caché, límites {:?}, {:?}",
                u.buckets.iter().map(|b| b.tokens).sum::<u64>(),
                u.buckets.iter().map(|b| b.cached).sum::<u64>(),
                u.limits,
                start.elapsed()
            );
        }
    }
}
