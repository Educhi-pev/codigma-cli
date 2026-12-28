//! Barra de menús de macOS en el idioma de la interfaz. Tauri solo la trae en inglés.

#[cfg(target_os = "macos")]
fn spanish(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{
        AboutMetadata, Menu, PredefinedMenuItem as Item, Submenu, HELP_SUBMENU_ID, WINDOW_SUBMENU_ID,
    };

    let name = app.package_info().name.clone();
    let about = AboutMetadata {
        name: Some(name.clone()),
        version: Some(app.package_info().version.to_string()),
        ..Default::default()
    };
    // mismos elementos que Menu::default
    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                &name,
                true,
                &[
                    &Item::about(app, Some(&format!("Acerca de {name}")), Some(about))?,
                    &Item::separator(app)?,
                    &Item::services(app, Some("Servicios"))?,
                    &Item::separator(app)?,
                    &Item::hide(app, Some(&format!("Ocultar {name}")))?,
                    &Item::hide_others(app, Some("Ocultar otros"))?,
                    &Item::separator(app)?,
                    &Item::quit(app, Some(&format!("Salir de {name}")))?,
                ],
            )?,
            &Submenu::with_items(app, "Archivo", true, &[&Item::close_window(app, Some("Cerrar ventana"))?])?,
            &Submenu::with_items(
                app,
                "Edición",
                true,
                &[
                    &Item::undo(app, Some("Deshacer"))?,
                    &Item::redo(app, Some("Rehacer"))?,
                    &Item::separator(app)?,
                    &Item::cut(app, Some("Cortar"))?,
                    &Item::copy(app, Some("Copiar"))?,
                    &Item::paste(app, Some("Pegar"))?,
                    &Item::select_all(app, Some("Seleccionar todo"))?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Visualización",
                true,
                &[&Item::fullscreen(app, Some("Pantalla completa"))?],
            )?,
            &Submenu::with_id_and_items(
                app,
                WINDOW_SUBMENU_ID,
                "Ventana",
                true,
                &[
                    &Item::minimize(app, Some("Minimizar"))?,
                    &Item::maximize(app, Some("Zoom"))?,
                    &Item::separator(app)?,
                    &Item::close_window(app, Some("Cerrar ventana"))?,
                ],
            )?,
            &Submenu::with_id_and_items(app, HELP_SUBMENU_ID, "Ayuda", true, &[])?,
        ],
    )
}

#[tauri::command]
pub fn set_menu_language(app: tauri::AppHandle, lang: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let menu = if lang == "es" { spanish(&app) } else { tauri::menu::Menu::default(&app) };
        menu.and_then(|m| app.set_menu(m)).map_err(|e| e.to_string())?;
    }
    // en Windows y Linux la ventana no tiene barra de menús
    #[cfg(not(target_os = "macos"))]
    let _ = (app, lang);
    Ok(())
}
