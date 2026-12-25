use crate::{
    database::{
        catalog::{Bank, Catalog},
        Store,
    },
    remote::Runtime,
};
use tauri::State;

#[tauri::command]
pub(crate) async fn load_catalog(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
) -> Result<Catalog, String> {
    match runtime.0.lock().await.as_ref() {
        Some(remote) => Ok(remote.catalog.clone()),
        None => store.catalog(),
    }
}

#[tauri::command]
pub(crate) async fn save_bank(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    mut bank: Bank,
) -> Result<Bank, String> {
    let mut active = runtime.0.lock().await;
    let Some(remote) = active.as_mut() else {
        return store.save_bank(bank);
    };
    let mut catalog = remote.catalog.clone();
    if let Some(id) = bank.id {
        let current = catalog
            .banks
            .iter_mut()
            .find(|b| b.id == Some(id))
            .ok_or("题库不存在")?;
        *current = bank.clone();
    } else {
        bank.id = Some(catalog.banks.iter().filter_map(|b| b.id).max().unwrap_or(0) + 1);
        catalog.banks.push(bank.clone());
    }
    remote.save_catalog(catalog).await?;
    Ok(bank)
}

#[tauri::command]
pub(crate) async fn delete_bank(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    id: i64,
) -> Result<(), String> {
    let mut active = runtime.0.lock().await;
    let Some(remote) = active.as_mut() else {
        return store.delete_bank(id);
    };
    let mut catalog = remote.catalog.clone();
    let index = catalog
        .banks
        .iter()
        .position(|b| b.id == Some(id))
        .ok_or("题库不存在")?;
    catalog.banks.remove(index);
    remote.save_catalog(catalog).await
}

#[tauri::command]
pub(crate) async fn save_question_tags(
    store: State<'_, Store>,
    runtime: State<'_, Runtime>,
    id: i64,
    tags: Vec<String>,
    difficulty: Option<u8>,
) -> Result<(), String> {
    if difficulty.is_some_and(|level| level > 3) {
        return Err("题目难度无效".into());
    }
    let mut active = runtime.0.lock().await;
    let Some(remote) = active.as_mut() else {
        return store.save_question_tags(id, tags, difficulty);
    };
    let mut catalog = remote.catalog.clone();
    let question = catalog
        .questions
        .iter_mut()
        .find(|q| q.id == id)
        .ok_or("题目不存在")?;
    question.tags = tags;
    if let Some(level) = difficulty {
        question.difficulty = level;
    }
    remote.save_catalog(catalog).await
}
