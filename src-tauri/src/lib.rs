mod agent;
mod commands;
mod credentials;
mod database;
mod remote;

use agent::Pending;
use database::Store;
use tauri::Manager;

fn open_store(app: &tauri::AppHandle) -> Result<Store, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法定位应用数据目录。\n{e}"))?;
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("无法创建数据目录。\n{}\n{e}", dir.display()))?;
    let file = dir.join("study.sqlite3");
    Store::open(&file).map_err(|e| {
        let reason =
            "无法打开本地数据库。请检查文件权限、磁盘空间或其他运行中的版本。原文件已保留。";
        format!("{reason}\n\n{}\n{e}", file.display())
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }));
    builder
        .setup(|app| {
            match open_store(app.handle()) {
                Ok(store) => {
                    app.manage(store);
                }
                Err(message) => {
                    #[cfg(windows)]
                    rfd::MessageDialog::new()
                        .set_title("Q_to_fool 启动失败")
                        .set_description(&message)
                        .set_level(rfd::MessageLevel::Error)
                        .show();
                    eprintln!("{message}");
                    app.handle().exit(1);
                }
            }
            Ok(())
        })
        .manage(Pending::default())
        .manage(remote::Runtime::default())
        .invoke_handler(tauri::generate_handler![
            commands::setup::get_setup,
            commands::setup::save_identity,
            commands::setup::activate_setup,
            commands::setup::test_connection,
            commands::setup::restore_connection,
            commands::setup::sign_out,
            commands::catalog::load_catalog,
            commands::catalog::save_bank,
            commands::catalog::delete_bank,
            commands::catalog::save_question_tags,
            commands::workspace::load_workspace,
            commands::workspace::save_workspace,
            commands::agent::get_profile,
            commands::agent::configure,
            commands::agent::ask,
            commands::agent::stop,
        ])
        .run(tauri::generate_context!())
        .expect("无法启动 Q_to_fool");
}
