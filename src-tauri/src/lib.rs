pub mod backup;
pub mod commands;
pub mod db;
pub mod epub;
pub mod error;
pub mod sync;

use tauri::Manager;

use crate::db::Database;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;
            let db_path = app_data_dir.join("esach.sqlite");
            let database = Database::open(&db_path)?;
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::get_settings,
            commands::set_setting,
            commands::get_color_labels,
            commands::update_color_label,
            commands::list_highlights,
            commands::create_highlight,
            commands::update_highlight,
            commands::delete_highlight,
            commands::list_notes,
            commands::create_note,
            commands::update_note,
            commands::delete_note,
            commands::list_tags,
            commands::set_item_tags,
            commands::export_notes,
            commands::export_backup,
            commands::import_backup,
            commands::list_books,
            commands::list_categories,
            commands::create_category,
            commands::update_category,
            commands::delete_category,
            commands::set_book_categories,
            commands::get_book,
            commands::import_books,
            commands::delete_book,
            commands::update_book_status,
            commands::mark_book_opened,
            commands::get_progress,
            commands::save_progress,
            commands::read_book_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running E-Sách Tauri application");
}
