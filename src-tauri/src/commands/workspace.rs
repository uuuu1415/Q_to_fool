use crate::{
    database::{Snapshot, Store},
    remote::Runtime,
};
use tauri::State;

#[tauri::command]
pub(crate) async fn load_workspace(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    initial: String,
) -> Result<Snapshot, String> {
    let active = runtime.0.lock().await;
    let Some(remote) = active.as_ref() else {
        return store.workspace("workspace");
    };
    let mut row = store.workspace(&remote.workspace_key())?;
    let mut local: serde_json::Value =
        serde_json::from_str(row.data.as_deref().unwrap_or(&initial))
            .map_err(|_| "工作区数据无效")?;
    let study = local
        .get_mut("study")
        .and_then(|s| s.as_object_mut())
        .ok_or("工作区格式错误")?;
    let progress = serde_json::to_value(&remote.progress).map_err(|_| "学习记录无效")?;
    study.remove("mistakeMarks");
    study.extend(progress.as_object().unwrap().clone());
    row.data = Some(local.to_string());
    Ok(row)
}
#[tauri::command]
pub(crate) async fn save_workspace(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    data: String,
    revision: i64,
) -> Result<Option<i64>, String> {
    let mut active = runtime.0.lock().await;
    let Some(remote) = active.as_mut() else {
        return store.save_workspace("workspace", &data, revision);
    };
    let key = remote.workspace_key();
    if store.workspace(&key)?.revision != revision || !remote.save_progress(&data).await? {
        return Ok(None);
    }
    store.save_workspace(&key, &data, revision)
}
