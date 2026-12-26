pub mod application;
mod storage;

use application::{LearningLog, Scope};
use learning_core::assessment::Author;
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let directory = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&directory)?;
            // 首期只有本机工作空间和本机学习者，归属与操作主体由宿主绑定。
            let log = LearningLog::open(
                &directory.join("learning.sqlite3"),
                Scope {
                    workspace: 1,
                    learner: 1,
                },
                Author::Learner,
            )?;
            app.manage(Mutex::new(log));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("无法运行 Q_to_fool");
}
