# Terminal

Terminal moderna multiplataforma (Windows + macOS), estilo Warp pero ligera (~5–15MB de instalador).

**Stack:** Tauri 2 · Rust (PTY nativo) · Svelte 5 · xterm.js

## Características

- **Secciones (pestañas)** con badge de shell visible: PowerShell / CMD en Windows, zsh en macOS
- **Sesiones** como sub-tabs dentro de cada sección (múltiples shells en paralelo)
- **Tools Panel** colapsable (`Ctrl+B`) con explorador de archivos y búsqueda por nombre
- **Sincronía de carpeta**: `cd` en la terminal mueve el panel · navegar en el panel hace `cd` en la terminal
- **Logo de AI** en la sesión cuando corre una CLI de AI (claude, codex, gemini…) — Fase 2

## Requisitos de desarrollo

- Windows: [Rust (MSVC)](https://rustup.rs) + Visual Studio Build Tools (workload C++) + WebView2 (incluido en Win 10/11)
- macOS: Xcode Command Line Tools + [Rust](https://rustup.rs)

## Comandos

```bash
npm install        # dependencias frontend
npm run dev        # solo el webview (vite en :1420)
npm run tauri dev  # app completa en modo desarrollo
npm run build      # build de producción del frontend
npm run tauri build  # empaquete .msi (Windows) / .dmg (macOS)
npm run icons      # regenerar íconos desde scripts/icon.png
```

## Atajos de teclado

| Atajo | Acción |
|---|---|
| `Ctrl+B` | Abrir/cerrar Tools Panel |
| `Ctrl+Shift+T` | Nueva sesión en la sección activa |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Siguiente / anterior sección |

## Estructura

```
src/                     Frontend Svelte
├── App.svelte           Layout + atajos + eventos PTY
├── lib/
│   ├── stores.ts        Estado: secciones, sesiones, cwd
│   ├── termManager.ts   Ciclo de vida de instancias xterm.js
│   └── components/      TabBar, SessionTabs, TerminalView, ToolsPanel, StatusBar
src-tauri/               Backend Rust
├── src/
│   ├── lib.rs           Comandos Tauri (PTY, dir, búsqueda)
│   ├── pty.rs           Sesiones PTY (portable-pty / ConPTY)
│   ├── shells.rs        Detección de shells instalados
│   └── ai.rs            Watcher de CLIs de AI activas (evento `ai-status`)
scripts/gen-icon.mjs     Generador del ícono de la app
scripts/cargo-check-sac.ps1  Reintenta cargo borrando build scripts bloqueados por SAC
```

> **Nota (Windows + Smart App Control):** con SAC activo, Windows bloquea
> ejecutables sin firma de CA pública (os error 4551). Si `cargo check` falla
> con *"Una directiva de Control de aplicaciones bloqueó este archivo"*, corre
> `powershell -File scripts/cargo-check-sac.ps1` — borra los build scripts
> afectados para que cargo los regenere. La app final se empaqueta y prueba en
> CI (GitHub Actions), que no tiene SAC.

## Roadmap

- [x] **Fase 0** — Cimientos: Tauri + Svelte + xterm + tema + íconos
- [x] **Fase 1** — Núcleo terminal: PTY, secciones con badge, sub-tabs de sesiones, Tools Panel navegable
- [ ] **Fase 2** — Detección de CLI AI activa + logo en la sesión
- [ ] **Fase 3** — Tools Panel completo: watch de archivos, búsqueda por contenido (ripgrep), shell integration OSC 7
- [ ] **Fase 4** — Command palette, restauración de sesiones, notificaciones
- [ ] **Fase 5** — Temas, splits, plugins del panel, SSH, auto-update
