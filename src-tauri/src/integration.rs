// Integración de shell: prompt por bloques estilo "terminal de agentes".
//
// Cada prompt emite:
//   - una línea en blanco antes (salvo el primero) → la UI dibuja ahí el separador
//   - OSC 7  (cwd real, para el header del panel y el launcher)
//   - OSC 633;A (inicio de bloque, la UI pinta el ícono de carpeta)
//   - "   ~/ruta  ⎇ rama  ±N +N −N" y salto de línea: el comando se escribe abajo
//
// Los scripts se escriben una sola vez en un directorio temporal y se cargan
// después del perfil del usuario. Para desactivarla: TERMINAL_NO_INTEGRATION=1.

use std::path::PathBuf;
use std::sync::OnceLock;

use portable_pty::CommandBuilder;

use crate::shells::ShellInfo;

const VERSION: &str = "v1";

const PWSH: &str = r#"# Terminal: integracion de shell (PowerShell 5.1 / 7)
$global:__TmFirst = $true
try {
  Set-PSReadLineOption -ExtraPromptLineCount 1
  $__e = [string][char]27
  Set-PSReadLineOption -Colors @{ Command = "$__e[32m"; Parameter = "$__e[37m"; String = "$__e[36m" }
} catch {}

$global:__TmClear = ${function:Clear-Host}
function global:Clear-Host { $global:__TmFirst = $true; & $global:__TmClear }

function global:__TmGit {
  $out = git --no-optional-locks status --porcelain=v2 --branch 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $out) { return '' }
  $e = [char]27
  $branch = ''
  $files = 0
  foreach ($l in $out) {
    if ($l.StartsWith('# branch.head ')) { $branch = $l.Substring(14) }
    elseif (-not $l.StartsWith('#')) { $files++ }
  }
  $add = 0
  $del = 0
  $ns = git --no-optional-locks diff HEAD --numstat 2>$null
  foreach ($l in $ns) {
    $p = $l -split "`t"
    if ($p[0] -match '^\d+$') { $add += [int]$p[0] }
    if ($p.Count -gt 1 -and $p[1] -match '^\d+$') { $del += [int]$p[1] }
  }
  $s = "  $e[38;2;192;132;252m" + [char]0x2387 + " $branch$e[0m"
  if ($files -gt 0) {
    $s += "  $e[38;2;227;179;65m" + [char]0x00B1 + "$files$e[0m $e[38;2;63;185;80m+$add$e[0m $e[38;2;248;81;73m" + [char]0x2212 + "$del$e[0m"
  }
  return $s
}

function global:prompt {
  $code = $global:LASTEXITCODE
  $e = [char]27
  $p = $executionContext.SessionState.Path.CurrentLocation.ProviderPath
  $h = $HOME.TrimEnd('\')
  if ($p -eq $h) { $d = '~' }
  elseif ($p.StartsWith($h + '\', [StringComparison]::OrdinalIgnoreCase)) { $d = '~' + $p.Substring($h.Length).Replace('\', '/') }
  else { $d = $p.Replace('\', '/') }
  $uri = 'file:///' + $p.Replace('%', '%25').Replace(' ', '%20').Replace('\', '/')
  $g = __TmGit
  $pre = ''
  if (-not $global:__TmFirst) { $pre = "`n" }
  $global:__TmFirst = $false
  $global:LASTEXITCODE = $code
  return "$pre$e]7;$uri$e\$e]633;A$e\   $e[1m$d$e[0m$g`n"
}
"#;

const BASH: &str = r#"# Terminal: integracion de shell (bash)
[ -f "$HOME/.bashrc" ] && . "$HOME/.bashrc"
if [ "$(uname)" = "Darwin" ] && [ -f "$HOME/.bash_profile" ]; then . "$HOME/.bash_profile"; fi

__tm_first=1
__tm_git() {
  local st br files add del
  st=$(git --no-optional-locks status --porcelain=v2 --branch 2>/dev/null) || return 0
  br=$(printf '%s\n' "$st" | sed -n 's/^# branch.head //p')
  files=$(printf '%s\n' "$st" | grep -vc '^#')
  read -r add del <<EOF
$(git --no-optional-locks diff HEAD --numstat 2>/dev/null | awk '{a+=$1; d+=$2} END {print a+0, d+0}')
EOF
  printf '  \033[38;2;192;132;252m\342\216\207 %s\033[0m' "$br"
  if [ "${files:-0}" -gt 0 ]; then
    printf '  \033[38;2;227;179;65m\302\261%s\033[0m \033[38;2;63;185;80m+%s\033[0m \033[38;2;248;81;73m\342\210\222%s\033[0m' "$files" "$add" "$del"
  fi
}
__tm_prompt() {
  local code=$? t='~' pre=''
  local d="${PWD/#"$HOME"/$t}"
  [ -z "$__tm_first" ] && pre=$'\n'
  unset __tm_first
  printf '%s\033]7;file://%s%s\007\033]633;A\007   \033[1m%s\033[0m%s\n' "$pre" "${HOSTNAME:-localhost}" "${PWD// /%20}" "$d" "$(__tm_git)"
  PS1=''
  return $code
}
PROMPT_COMMAND="${PROMPT_COMMAND:+$PROMPT_COMMAND;}__tm_prompt"
clear() { __tm_first=1; command clear "$@"; }
"#;

const ZSH_ENV: &str = r#"__tm_zd="$ZDOTDIR"
ZDOTDIR="${TERMINAL_USER_ZDOTDIR:-$HOME}"
[ -f "$ZDOTDIR/.zshenv" ] && . "$ZDOTDIR/.zshenv"
ZDOTDIR="$__tm_zd"
"#;

const ZSH_PROFILE: &str = r#"__tm_zd="$ZDOTDIR"
ZDOTDIR="${TERMINAL_USER_ZDOTDIR:-$HOME}"
[ -f "$ZDOTDIR/.zprofile" ] && . "$ZDOTDIR/.zprofile"
ZDOTDIR="$__tm_zd"
"#;

const ZSH_RC: &str = r#"# Terminal: integracion de shell (zsh)
ZDOTDIR="${TERMINAL_USER_ZDOTDIR:-$HOME}"
[ -f "$ZDOTDIR/.zshrc" ] && . "$ZDOTDIR/.zshrc"

typeset -g __tm_first=1
__tm_git() {
  local st br files add del
  st=$(git --no-optional-locks status --porcelain=v2 --branch 2>/dev/null) || return 0
  br=$(print -r -- "$st" | sed -n 's/^# branch.head //p')
  files=$(print -r -- "$st" | grep -vc '^#')
  read -r add del <<< "$(git --no-optional-locks diff HEAD --numstat 2>/dev/null | awk '{a+=$1; d+=$2} END {print a+0, d+0}')"
  printf '  \033[38;2;192;132;252m\342\216\207 %s\033[0m' "$br"
  if (( ${files:-0} > 0 )); then
    printf '  \033[38;2;227;179;65m\302\261%s\033[0m \033[38;2;63;185;80m+%s\033[0m \033[38;2;248;81;73m\342\210\222%s\033[0m' "$files" "$add" "$del"
  fi
}
__tm_precmd() {
  # Powerlevel10k ya dibuja ruta y rama, y cierra su instant prompt dentro del primer
  # PROMPT: si se borra, se traga la salida y muestra errores. Aquí solo va el cwd, a la
  # tty porque stdout sigue redirigido durante el instant prompt.
  if (( ${+functions[p10k]} )); then
    printf '\033]7;file://%s%s\007' "$HOST" "${PWD// /%20}" > "$TTY"
    return
  fi
  local pre=''
  [[ -z $__tm_first ]] && pre=$'\n'
  unset __tm_first
  printf '%s\033]7;file://%s%s\007\033]633;A\007   \033[1m%s\033[0m%s\n' "$pre" "$HOST" "${PWD// /%20}" "${(D)PWD}" "$(__tm_git)"
  PROMPT=''
  RPROMPT=''
}
autoload -Uz add-zsh-hook
add-zsh-hook precmd __tm_precmd
clear() { __tm_first=1; command clear "$@"; }
"#;

const FISH: &str = r#"# Terminal: integracion de shell (fish)
set -g __tm_first 1
function __tm_git
  set -l st (git --no-optional-locks status --porcelain=v2 --branch 2>/dev/null); or return 0
  set -l br (string replace -r '^# branch.head ' '' -- (string match -r '^# branch.head .*' -- $st))
  set -l files (count (string match -v -r '^#' -- $st))
  set -l nums (git --no-optional-locks diff HEAD --numstat 2>/dev/null | awk '{a+=$1; d+=$2} END {print a+0, d+0}' | string split ' ')
  printf '  \e[38;2;192;132;252m⎇ %s\e[0m' $br
  if test $files -gt 0
    printf '  \e[38;2;227;179;65m±%s\e[0m \e[38;2;63;185;80m+%s\e[0m \e[38;2;248;81;73m−%s\e[0m' $files $nums[1] $nums[2]
  end
end
function fish_prompt
  set -l pre ''
  if not set -q __tm_first
    set pre \n
  end
  set -e __tm_first
  set -l d (string replace -r "^$HOME" '~' -- $PWD)
  printf '%s\e]7;file://%s%s\a\e]633;A\a   \e[1m%s\e[0m%s\n' $pre (hostname) (string replace -a ' ' '%20' -- $PWD) $d (__tm_git)
end
function fish_right_prompt; end
"#;

static DIR: OnceLock<Option<PathBuf>> = OnceLock::new();

/// Escribe (una vez por proceso) los scripts en el directorio temporal.
fn scripts_dir() -> Option<PathBuf> {
    DIR.get_or_init(|| {
        let base = std::env::temp_dir().join(format!("terminal-app-integration-{VERSION}"));
        let zsh = base.join("zsh");
        std::fs::create_dir_all(&zsh).ok()?;
        let files: [(PathBuf, &str); 6] = [
            (base.join("integration.bash"), BASH),
            (base.join("integration.fish"), FISH),
            (zsh.join(".zshenv"), ZSH_ENV),
            (zsh.join(".zprofile"), ZSH_PROFILE),
            (zsh.join(".zshrc"), ZSH_RC),
            (zsh.join(".zlogin"), ""),
        ];
        for (path, body) in files {
            std::fs::write(&path, body).ok()?;
        }
        Some(base)
    })
    .clone()
}

/// Devuelve los argumentos con los que lanzar el shell, aplicando la integración
/// si está disponible para ese shell. `cmd` recibe además las variables de entorno.
pub fn apply(shell: &ShellInfo, cmd: &mut CommandBuilder) -> Vec<String> {
    let default = shell.args.clone();
    if std::env::var_os("TERMINAL_NO_INTEGRATION").is_some() {
        return default;
    }

    let kind = shell_kind(shell);
    if kind == "cmd" {
        // CMD no tiene funciones: basta con la variable PROMPT ($E = ESC, $_ = salto)
        cmd.env("PROMPT", "$_$E]633;A$E\\   $E[1m$P$E[0m$_");
        return default;
    }

    if kind == "powershell" {
        // -EncodedCommand: no depende de la ExecutionPolicy ni de archivos .ps1
        return vec![
            "-NoLogo".into(),
            "-NoExit".into(),
            "-EncodedCommand".into(),
            encode_ps_command(PWSH),
        ];
    }

    let Some(dir) = scripts_dir() else {
        return default;
    };

    match kind {
        "bash" => vec![
            "--rcfile".into(),
            dir.join("integration.bash").to_string_lossy().to_string(),
            "-i".into(),
        ],
        "zsh" => {
            let user = std::env::var("ZDOTDIR").unwrap_or_else(|_| crate::home_dir_string());
            cmd.env("TERMINAL_USER_ZDOTDIR", user);
            cmd.env("ZDOTDIR", dir.join("zsh").to_string_lossy().to_string());
            let mut args = default;
            if cfg!(target_os = "macos") && !args.iter().any(|a| a == "-l") {
                args.push("-l".into());
            }
            args
        }
        "fish" => vec![
            "--init-command".into(),
            format!(
                "source '{}'",
                dir.join("integration.fish").to_string_lossy().replace('\'', "\\'")
            ),
        ],
        _ => default,
    }
}

/// Base64 de UTF-16LE, el formato que espera `powershell -EncodedCommand`.
fn encode_ps_command(script: &str) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let bytes: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = (u32::from(b[0]) << 16) | (u32::from(b[1]) << 8) | u32::from(b[2]);
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

fn shell_kind(shell: &ShellInfo) -> &'static str {
    let file = std::path::Path::new(&shell.path)
        .file_stem()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    match file.as_str() {
        "powershell" | "pwsh" => "powershell",
        "cmd" => "cmd",
        "bash" => "bash",
        "zsh" => "zsh",
        "fish" => "fish",
        _ => "other",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shell(path: &str) -> ShellInfo {
        ShellInfo {
            id: "x".into(),
            name: "x".into(),
            short: "x".into(),
            path: path.into(),
            args: vec![],
        }
    }

    #[test]
    fn detects_shell_kind_from_path() {
        assert_eq!(shell_kind(&shell("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe")), "powershell");
        assert_eq!(shell_kind(&shell("C:\\Program Files\\PowerShell\\7\\pwsh.exe")), "powershell");
        assert_eq!(shell_kind(&shell("C:\\Windows\\System32\\cmd.exe")), "cmd");
        assert_eq!(shell_kind(&shell("/bin/zsh")), "zsh");
        assert_eq!(shell_kind(&shell("/usr/bin/bash")), "bash");
        assert_eq!(shell_kind(&shell("/opt/homebrew/bin/fish")), "fish");
        assert_eq!(shell_kind(&shell("/bin/sh")), "other");
    }

    #[test]
    fn writes_scripts_once() {
        let dir = scripts_dir().expect("temp dir writable");
        assert!(dir.join("integration.bash").is_file());
        assert!(dir.join("zsh").join(".zshrc").is_file());
    }

    #[test]
    fn encodes_powershell_command_as_utf16le_base64() {
        // "dir" en UTF-16LE = 64 00 69 00 72 00
        assert_eq!(encode_ps_command("dir"), "ZABpAHIA");
        assert_eq!(encode_ps_command("a"), "YQA=");
    }
}
