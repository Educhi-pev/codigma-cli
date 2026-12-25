<p align="center"><img src="docs/logo.png" alt="Codigma" width="280"></p>

# Codigma CLI

Terminal moderna multiplataforma (Windows + macOS), estilo Warp pero ligera (~5–15MB de instalador).

**Stack:** Tauri 2 · Rust (PTY nativo) · Svelte 5 · xterm.js

## Características (réplica del diseño del video)

- **Sidebar de agentes** a toda altura: *New session*, buscador (`/`), filtros All / Waiting / Working, sesiones agrupadas por proyecto con título, estado y tiempo
- **Working / Waiting real**: agente con salida reciente = Working; en silencio = Waiting (punto azul si terminó mientras mirabas otra cosa)
- **Lanzadores de CLIs** en el pie del sidebar con tarjeta de uso al pasar el mouse: tokens de los últimos 7 días (Claude Code, Codex y OpenCode, leídos de sus registros locales) y % de límite restante si la CLI lo publica. Para verlo en Claude Code, activar `scripts/claude-statusline.mjs`
- **Spaces** (pestañas superiores) por proyecto, con logo del agente activo
- **Launcher "What should we build in X?"** (pantalla de inicio): carpeta + rama, agente (Tab para cambiar), modelo y permisos (Ask first / Auto-edit / Full access) → lanza `claude` / `codex` / `gemini` con el prompt
- **Paneles**: split a la derecha o abajo, divisores arrastrables, maximizar, y **arrastrar un panel por su cabecera** para moverlo a otro borde o intercambiarlo
- **Prompt por bloques** (integración de shell para PowerShell, CMD, bash, zsh y fish): `📁 ~/ruta  ⎇ rama  ±N +N −N`, comando en la línea siguiente y separador entre bloques. Desactivable con `TERMINAL_NO_INTEGRATION=1`
- Botones de ventana según el sistema: nativos a la izquierda en macOS, a la derecha en Windows y Linux, panel de archivos (`Ctrl+B`)

- **Módulos de trabajo**: agrupan en el sidebar los agentes y terminales de un mismo proyecto o tarea, con nombre y color. Se crean con el ícono de capas; clic derecho en una pestaña o agente para moverlo. Lo que abras desde un módulo se queda en él
- **Avisos del sistema** cuando un agente termina y no lo estás mirando; en Windows, clic en el aviso para ir a la sesión. Se apagan con la campana

- **Editor integrado**: clic en un archivo del explorador para verlo y editarlo junto a la terminal, con pestañas, resaltado de sintaxis y búsqueda. Abre también `.env` e imágenes; los `.md` y `.svg` tienen selector **Vista / Código**. Si otro programa cambia el archivo, se recarga o pregunta qué versión conservar
- **En español o en inglés**: usa el idioma del sistema y se cambia en **Ajustes** (ícono de controles del sidebar)
- **Todo sigue ahí al reabrir**: pestañas, paneles, carpetas y archivos del editor vuelven como estaban, y cada agente retoma su conversación. Los shells se abren de nuevo en su carpeta: un servidor o build en marcha no sobrevive al cierre
- **Archivados a mano**: clic derecho en una pestaña, panel o agente → *Mover a archivados*. Clic en un archivado para sacarlo de ahí o borrarlo
- **Paneles ajustables**: sidebar, editor y explorador se ensanchan o reducen arrastrando su borde

## Instalación

Descarga el instalador de la [última versión](https://github.com/Educhi-pev/codigma-cli/releases/latest). Mientras el repositorio sea privado, hay que iniciar sesión en GitHub con una cuenta que tenga acceso.

Las CLIs de agentes (`claude`, `codex`, `gemini`…) se instalan aparte; Codigma detecta las que ya tengas.

### Windows (64 bits)

1. Descarga `Codigma-CLI_<versión>_Windows_x64.msi` y ábrelo.
2. El instalador no está firmado: si aparece SmartScreen, pulsa **Más información → Ejecutar de todas formas**.
3. Abre **Codigma CLI** desde el menú Inicio.

Con **Smart App Control** activo, Windows puede bloquear la app sin ofrecer una excepción.

### macOS (Apple Silicon, M1 o posterior)

1. Descarga `Codigma-CLI_<versión>_macOS_AppleSilicon.dmg`, ábrelo y arrastra **Codigma CLI** a **Aplicaciones**.
2. Ábrela. La app no está notarizada por Apple, así que macOS la bloqueará la primera vez: pulsa **Listo** y ve a **Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente**.

   Si dice que está dañada (pasa con la 0.1.1 y anteriores) o no aparece ese botón, quita la marca de descarga desde Terminal y vuelve a abrirla:

   ```bash
   xattr -dr com.apple.quarantine "/Applications/Codigma CLI.app"
   ```

Con [GitHub CLI](https://cli.github.com) también se puede descargar desde la terminal:

```bash
gh release download --repo Educhi-pev/codigma-cli --pattern '*.dmg' --dir ~/Downloads
```

En un Mac con Intel hay que compilarla (ver abajo).

### Actualizar

Cierra Codigma e instala la versión nueva encima de la anterior.

## Requisitos de desarrollo

- [Node.js](https://nodejs.org) 24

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

Se eligen en **Ajustes** (`⌘,` en macOS; `Ctrl+,` en Windows y Linux, o `Ctrl+Shift+F2` con los de Kitty): **Codigma**, **Ghostty**, **Kitty** o **Personalizado**, donde cada acción lleva el atajo que quieras. En Windows, Ghostty y Kitty usan sus atajos de Linux.

| Acción | Codigma | Ghostty (macOS / resto) | Kitty (macOS / resto) |
|---|---|---|---|
| Nueva pestaña | `Ctrl/⌘+Shift+T` | `⌘T` / `Ctrl+Shift+T` | `⌘T` / `Ctrl+Shift+T` |
| Nueva sesión de agente | `Ctrl/⌘+Shift+N` | `⌘N` / `Ctrl+Shift+N` | `⌘N` / `Ctrl+Shift+N` |
| Cerrar pestaña | — | `⌥⌘W` / `Ctrl+Shift+W` | `⌘W` / `Ctrl+Shift+Q` |
| Cerrar panel | `Ctrl/⌘+Shift+W` | `⌘W` / — | `⇧⌘D` / `Ctrl+Shift+W` |
| Split a la derecha | `Ctrl/⌘+Shift+D` | `⌘D` / `Ctrl+Shift+O` | `⌘↵` / `Ctrl+Shift+↵` |
| Split abajo | `Ctrl/⌘+Shift+E` | `⇧⌘D` / `Ctrl+Shift+E` | `Ctrl+Shift+E` |
| Siguiente / anterior pestaña | `Ctrl+Tab` / `Ctrl+Shift+Tab` | igual | igual |

La lista completa está en la app. Fijos en todos los casos:

| Atajo | Acción |
|---|---|
| `Ctrl/⌘+S` (en el editor) | Guardar el archivo |
| `Ctrl/⌘+F` (en el editor) | Buscar en el archivo |
| `/` (fuera de la terminal) | Buscar agentes |
| `Tab` (en el launcher) | Cambiar de agente |

## Previsualizar la UI sin Tauri

`npm run dev` y abrir `http://localhost:1420/preview.html` (mock del backend). Escenarios: `?agents`, `?launcher`.

## Estructura

```
ARQUITECTURA_ANALISIS.md  Análisis del video fuente + plan de réplica
src/                     Frontend Svelte
├── App.svelte           Layout + atajos + eventos PTY
├── lib/
│   ├── stores.ts        Estado: spaces, sesiones, agentes, uso local
│   ├── termManager.ts   Ciclo de vida de instancias xterm.js
│   ├── editor.ts        Archivos abiertos, guardado y cambios en disco
│   ├── shortcuts.ts     Atajos en vigor (Codigma, Ghostty, Kitty o Personalizado)
│   ├── i18n.ts          Idioma de la interfaz (textos en domain/i18n.ts)
│   ├── ai-logos.ts      Logos SVG de las CLIs de AI detectables
│   ├── icons.ts         Íconos de línea
│   ├── domain/          layout (árbol de splits), agents (comandos), shortcuts, workspace (pestañas guardadas), path
│   └── components/      Sidebar, TopBar, Workspace, PaneView, HomeLauncher, UsageCard…
src-tauri/               Backend Rust
├── src/
│   ├── lib.rs           Comandos Tauri (PTY, dir, búsqueda)
│   ├── pty.rs           Sesiones PTY (portable-pty / ConPTY)
│   ├── files.rs         Leer y guardar archivos del editor
│   ├── open.rs          Abrir archivos con su programa predeterminado
│   ├── shells.rs        Detección de shells instalados
│   ├── menu.rs          Barra de menús de macOS en español
│   ├── integration.rs   Prompt por bloques (OSC 7 / 633) por shell
│   └── ai.rs            Watcher de CLIs de AI activas (evento `ai-status`)
scripts/icon.png         Ícono fuente de la app (`npm run icons`)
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
- [x] **Fase 2** — Detección de CLI AI activa + logo en la sesión (watcher `ai.rs` → evento `ai-status`)
- [ ] **Fase 3** — Tools Panel completo: watch de archivos, búsqueda por contenido (ripgrep), shell integration OSC 7
- [ ] **Fase 4** — Command palette (restauración de sesiones y notificaciones: hechas)
- [ ] **Fase 5** — Temas, splits, plugins del panel, SSH, auto-update

### Ideas de diseño (referencia: terminal de agentes AI — `ARQUITECTURA_ANALISIS.md`)

- [x] Lanzador rápido de CLIs en el pie del sidebar (claude, codex, gemini, opencode, aider)
- [x] Estado por sesión estilo Waiting/Working con chip animado (chip "Working" cuando hay CLI AI activa)
- [x] Buscador/filtros de sesiones en el sidebar (All / Waiting / Working)
- [x] Ruta, rama de git y stats de diff `±N +N −N` en el prompt (los calcula la integración de shell); la rama del launcher usa el comando Rust `git_info`
- [x] Agrupar sesiones por proyecto/carpeta en el sidebar (campo `Section.project`, renombra el tab al hacer `cd`)
- [x] Banner de la CLI al iniciar sesión (logo, `user@host`, SO, shell y cwd — comando `sys_info`)
- [x] Iconos de acción en TopBar (nueva sesión, tools, estadísticas, ajustes)
- [x] Reconocimiento de plataforma: Windows (PowerShell/CMD/PS7), macOS (`$SHELL`/zsh/bash), Linux (`$SHELL`/fish/zsh/bash/sh)
- [x] Splits horizontales con header por panel (arrastre de ancho y botón maximizar/restaurar)
- [x] Launcher "What should we build?" + detección de proveedores locales instalados
- [x] Integración OSC 7 + título automático desde prompt de agente + `esc to cancel` / `auto · modelo · medium`

## Licencia

Código bajo licencia [MIT](LICENSE). El nombre y el logo de Codigma no están
incluidos en la licencia; los logos de otras CLIs pertenecen a sus dueños.
