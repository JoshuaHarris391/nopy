use tauri_plugin_fs::FsExt;

#[tauri::command]
fn grant_fs_scope(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let fs_scope = app.fs_scope();
    let path = std::path::PathBuf::from(&path);

    // Allow the directory and all contents recursively
    fs_scope
        .allow_directory(&path, true)
        .map_err(|e| format!("Failed to grant scope for {}: {}", path.display(), e))?;

    log::info!("Granted fs scope for: {}", path.display());
    Ok(())
}

/// Quitting on macOS. The Quit item in Tauri's default menu ends the app without
/// asking the window to close, so the page never gets the chance to save.
/// This one closes the window instead: the page saves first (see
/// `src/services/pendingSaves.ts`), and the app ends with its last window.
#[cfg(target_os = "macos")]
mod quit {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Duration;
    use tauri::menu::{Menu, MenuEvent, MenuItem};
    use tauri::{AppHandle, Manager, Wry};

    const QUIT_ID: &str = "save-and-quit";

    /// How long the page has before nopy quits without it. The page itself
    /// stops waiting for a save after 3 seconds, so this is for one that hangs.
    const PAGE_ANSWER_LIMIT: Duration = Duration::from_secs(5);

    /// Tauri's default menu with only its Quit item swapped, so Copy, Paste,
    /// Hide and the rest stay the system's own.
    pub fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
        let menu = Menu::default(app)?;
        // The first menu is the app's own, and Quit is its last item. Should a
        // later Tauri change that, its menu is left alone and Quit still quits.
        if let Some(app_menu) = menu.items()?.first().and_then(|item| item.as_submenu()) {
            let items = app_menu.items()?;
            if let Some(quit) = items.last().and_then(|item| item.as_predefined_menuitem()) {
                let text = quit.text()?;
                if text.starts_with("Quit") {
                    let ours = MenuItem::with_id(app, QUIT_ID, text, true, Some("Cmd+Q"))?;
                    app_menu.remove(quit)?;
                    app_menu.append(&ours)?;
                }
            }
        }
        Ok(menu)
    }

    pub fn on_menu_event(app: &AppHandle, event: MenuEvent) {
        static QUITTING: AtomicBool = AtomicBool::new(false);
        // Pressing Cmd+Q again while the page saves changes nothing.
        if event.id() != QUIT_ID || QUITTING.swap(true, Ordering::Relaxed) {
            return;
        }
        let asked = app.get_webview_window("main").map(|window| window.close());
        if !matches!(asked, Some(Ok(()))) {
            app.exit(0);
            return;
        }
        // Timed here and not in the page, so it works when the page does not.
        // If the window closes in time, the app ends and takes this with it.
        let app = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(PAGE_ANSWER_LIMIT);
            app.exit(0);
        });
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.menu(quit::menu).on_menu_event(quit::on_menu_event);

    builder
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![grant_fs_scope])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
