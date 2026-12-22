# ARQUITECTURA_ANALISIS — Réplica de la terminal de agentes AI

> **Fuente:** `C:\Users\paiva\Videos\Captures\(3659) GTA VI para PC + ... - YouTube - Brave 2026-12-04 19-07-54.mp4`
> 64.5 s · 1920×1080 · 60 fps · 21 frames analizados (detección de escena sin cortes → fallback `fps=1/3`)
> **Objetivo:** replicar fielmente el diseño de la terminal de agentes mostrada en el video (Antigravity, macOS) y añadir reconocimiento de plataforma (macOS / Linux / Windows con cmd o shell).

---

## 1. Resumen del sistema

El video muestra **Antigravity (Google AI IDE)** corriendo en macOS: una app de escritorio con terminal embebida (PTY) donde el usuario navega carpetas (`ls`, `cd`) y lanza una CLI de agentes AI (`agy`) que ejecuta comandos git por él.

**Patrón arquitectónico principal:** *Shell Wrapper con capa de agentes* — una consola PTY clásica (PTY + emulador de terminal) envuelta en una shell de aplicación con:

- **Sidebar de sesiones/agentes** (estado, filtros, agrupación por proyecto).
- **Watcher de procesos** que detecta qué CLI de AI está corriendo en cada sesión y expone su estado (Waiting/Working).
- **Integración git en la UI** (branch + stats de diff visibles en el header del panel).
- **Capa de orquestación del agente**: la CLI escribe en el mismo PTY que el usuario (banner, prompts, tool calls).

El frontend de este repo (Tauri 2 + Svelte 5 + xterm.js) replica ese diseño sobre un backend Rust con PTY nativo.

---

## 2. Diagrama replicado (Mermaid)

```mermaid
graph TD
    subgraph UI["Frontend (Svelte 5 · webview)"]
        TB["TopBar<br/>tabs por proyecto + iconos"]
        SB["Sidebar de agentes<br/>Buscar · All/Waiting/Working<br/>agrupado por proyecto"]
        PH["Panel header<br/>ruta · ⎇ branch · ±N +N −N"]
        XT["xterm.js<br/>scrollback + theme"]
        TP["Tools Panel<br/>explorador + búsqueda (Ctrl+B)"]
        ST["StatusBar<br/>badge shell · AI · cwd"]
    end

    subgraph CORE["Estado (stores)"]
        SEC["sections / sessions<br/>sección = pestaña, sesión = PTY"]
        AI["aiBySession<br/>sesión → CLI activa"]
        GIT["gitInfo<br/>branch · ahead/behind · diff"]
    end

    subgraph RUST["Backend Rust (Tauri)"]
        PTY["pty.rs<br/>PTY nativo (ConPTY / portable-pty)"]
        SH["shells.rs<br/>detección por plataforma"]
        WATCH["ai.rs<br/>watcher de CLIs (evento ai-status)"]
        GITC["comando git_info<br/>git status --porcelain=v2"]
    end

    subgraph SHELLS["Shells detectadas por SO"]
        W1["Windows: PowerShell · CMD · PS7"]
        M1["macOS: $SHELL · zsh · bash"]
        L1["Linux: $SHELL · fish · zsh · bash · sh"]
    end

    TB --> SEC
    SB --> SEC
    SEC --> PTY
    PTY -->|"pty-data"| XT
    XT -->|"write_session"| PTY
    PH --> GIT
    GIT --> GITC
    SH --> W1
    SH --> M1
    SH --> L1
    SEC --> SH
    PTY -.->|"procesos hijos"| WATCH
    WATCH -->|"ai-status"| AI
    AI --> SB
    AI --> TB
```

### Flujo del agente visto en el video

```mermaid
sequenceDiagram
    participant U as Usuario
    participant SB as Sidebar
    participant AG as CLI agente (agy)
    participant PTY as PTY/bash
    participant G as git

    U->>SB: lanza CLI desde el pie del sidebar
    SB->>PTY: spawn shell + banner (user@host · modelo · cwd)
    U->>AG: "Haz commit y push de todos los cambios"
    AG->>PTY: escribe comando de inspección
    AG->>G: git status / git diff --numstat / git log
    G-->>AG: cambios (+799 −382)
    AG->>PTY: git commit + git push
    AG-->>SB: estado "Working" con contador de tiempo
    AG-->>U: "esc to cancel" · stats 2.8k in | 182 out | 74 thinking
```

---

## 3. Desglose de componentes

| # | Componente en el video | Responsabilidad | Implementación en este repo |
|---|---|---|---|
| 1 | Sidebar "New session / Search agents" | Alta de sesiones, búsqueda, filtros All/Waiting/Working, tiempos, chip Working pulsante | `src/lib/components/Sidebar.svelte` |
| 2 | Lista agrupada por proyecto (`bigibai-2025`) | Agrupa sesiones por carpeta/proyecto | `Sidebar.svelte` + campo `Section.project` en `stores.ts` |
| 3 | Pie de sidebar (launchers + Archived) | Arranque rápido de CLIs (claude, codex, gemini…), archivar | `Sidebar.svelte` (`LAUNCHERS`) |
| 4 | TopBar de tabs | Pestaña por proyecto con logo AI/ badge shell, `+`, iconos de acciones | `src/lib/components/TopBar.svelte` |
| 5 | Header de panel (`~/Dev/x · main ±11 +799 −382`) | Rama git y stats de diff en vivo | `App.svelte` + comando Rust `git_info` |
| 6 | Terminal embebida (PTY) | Ejecución real de shells, scrollback, tema oscuro | `termManager.ts`, `TerminalView.svelte`, `src-tauri/src/pty.rs` |
| 7 | Banner de la CLI (logo + user@host + modelo + cwd) | Identidad de la sesión de agente | `stores.ts` (`writeBanner`) + comando `sys_info` |
| 8 | Línea de agente (`> prompt`, tool calls, `esc to cancel`, footer `auto · modelo · medium`) | UI de orquestación del agente | Fase 2/4 (watcher ya emite `ai-status`) |
| 9 | Splits side-by-side con header por panel | Múltiples terminales en paralelo | Fase 5 (roadmap) |
| 10 | Estado vacío "No agents running / Start Claude Code, Codex, Gemini… in any tab" | Onboarding | `Sidebar.svelte` |
| 11 | Widget de uso Claude Code (66%, credits) | Telemetría de créditos | Pendiente (requiere API del proveedor) |
| 12 | Detección de plataforma (macOS/Windows/Linux) | Elegir shell correcta por SO | `src-tauri/src/shells.rs` |

---

## 4. Reconocimiento de dispositivo y shell (requisito explícito)

Implementado en `shells.rs` (`detect_shells()`), se ejecuta al arrancar y alimenta los badges de la UI:

| Plataforma | Detección | Shells ofrecidas |
|---|---|---|
| **Windows** | Rutas fijas + `PATH`/`PATHEXT` | `PowerShell 5.1` (por defecto), `CMD`, `PowerShell 7` si está en PATH |
| **macOS** | `$SHELL` del usuario + PATH | `zsh` (por defecto en macOS), `bash` |
| **Linux** | `$SHELL` del usuario + PATH | `fish`, `zsh`, `bash`, `sh` (cualquier ausente se omite) |

- En Windows se detecta además **si el usuario prefiere cmd o PowerShell** (el picker de "Nueva sección" lista todas las disponibles y el badge del header/StatusBar refleja la elegida).
- `navigateTo()` adapta la sintaxis del `cd` al shell activo: `cd /d "ruta"` para CMD, `cd "ruta"` para el resto.

---

## 5. Flujo de datos paso a paso

1. **Arranque:** `App.onMount` → `loadHome()` → `initShells()` (Rust detecta shells del SO) → `createSection()` spawnea el PTY por defecto.
2. **Entrada de usuario:** xterm `onData` → `write_session` → PTY → salida del shell → evento `pty-data` → xterm escribe (con buffer para vistas aún no montadas).
3. **Navegación:** `cd` tecleado → `trackCdFromInput` actualiza `cwd` y el **proyecto** de la sección activa → header y sidebar reaccionan; Tools Panel puede inyectar `cd` de vuelta (`navigateTo`).
4. **Info git:** `cwd` cambia → `refreshGitInfo()` → comando Rust `git_info` (`git status --porcelain=v2 --branch` + `git diff --numstat`) → store `gitInfo` → header muestra `⎇ main ±N +N −N` (poll cada 3 s).
5. **Agente AI:** lanzador del sidebar → `createSection(shell, "claude")` → banner (`sys_info` + cwd) → comando tras 1.6 s → watcher `ai.rs` detecta el proceso → evento `ai-status` → chip **Working** + tiempo en sidebar/topbar.
6. **Limpieza:** cerrar sesión/pestaña → `close_session` mata el PTY → evento `pty-exit`.

---

## 6. Estructura de proyecto (propuesta = actual)

```
terminal/
├── ARQUITECTURA_ANALISIS.md    ← este documento
├── index.html · vite.config.js · tsconfig.json
├── scripts/
│   ├── gen-icon.mjs            Generador de ícono
│   └── cargo-check-sac.ps1     Workaround Smart App Control
├── src/                        Frontend Svelte 5
│   ├── App.svelte              Layout + atajos + header con git
│   ├── app.css                 Tema (variables CSS)
│   └── lib/
│       ├── stores.ts           sections/sessions/cwd/gitInfo/sysInfo
│       ├── termManager.ts      Ciclo de vida de xterm.js
│       ├── ai-logos.ts         Logos SVG de CLIs detectables
│       └── components/
│           ├── TopBar.svelte       Tabs por proyecto + iconos
│           ├── Sidebar.svelte      Agentes: filtros, agrupación, launchers
│           ├── TerminalView.svelte Contenedor xterm por sesión
│           ├── ToolsPanel.svelte   Explorador + búsqueda (Ctrl+B)
│           └── StatusBar.svelte    Badge shell · AI · cwd
└── src-tauri/                  Backend Rust
    ├── src/main.rs
    ├── src/lib.rs              Comandos Tauri (PTY, dir, git_info, sys_info)
    ├── src/pty.rs              Sesiones PTY (portable-pty / ConPTY)
    ├── src/shells.rs           Detección de shells por plataforma
    └── src/ai.rs               Watcher de CLIs de AI (evento ai-status)
```

---

## 7. Plan de implementación

| Paso | Tarea | Estado |
|---|---|---|
| 1 | Cimientos Tauri + Svelte + xterm + tema | ✅ Fase 0 |
| 2 | Núcleo terminal: PTY, secciones, sub-tabs, Tools Panel | ✅ Fase 1 |
| 3 | Detección de CLI AI + chip Working (watcher `ai-status`) | ✅ Fase 2 |
| 4 | Detección de plataforma: Windows/macOS/Linux + `$SHELL` | ✅ `shells.rs` |
| 5 | Agrupación de sesiones por proyecto + estado vacío estilo video | ✅ esta iteración |
| 6 | Header con branch git + stats `±N +N −N` (`git_info`) | ✅ esta iteración |
| 7 | Banner de CLI al iniciar sesión (`sys_info`) | ✅ esta iteración |
| 8 | Iconos de acción en TopBar (sesión, tools, ajustes) | ✅ esta iteración |
| 9 | Splits horizontales con header por panel | ✅ implementado (`PaneView.svelte` + `paneLayout.ts`) |
| 10 | Shell integration OSC 7 (cwd real por evento en vez de parsear `cd`) | ✅ implementado (`parseOsc7Path` en `path.ts`) |
| 11 | Línea de agente (`> prompt`, título automático, `esc to cancel`, footer `auto · modelo · medium`) | ✅ implementado (`PaneView.svelte` + `agentTitle.ts`) |
| 12 | Widget de proveedores/uso + launcher "What should we build?" | ✅ implementado (`list_ai_providers` + `Sidebar.svelte` + `HomeLauncher.svelte`) |

---

## 8. Limitaciones del análisis

- La detección de escena no encontró cortes (umbral 0.20): se usó el fallback de 1 frame/3 s → 21 frames. Hay frames donde la app queda estática; los momentos de menor resolución (paneles en blanco) son transiciones.
- El audio no se transcribió (whisper no instalado): la lectura se basa 100 % en los frames.
- Los frames 1–6 y 21 son presentación/captura del navegador, no de la terminal: se ignoraron para el análisis de arquitectura.
