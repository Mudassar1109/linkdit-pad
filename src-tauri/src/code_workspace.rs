use serde::Serialize;
use std::{fs, path::{Component, Path, PathBuf}, time::UNIX_EPOCH};
use crate::{AppError, AppResult};

const MAX_TEXT_FILE_BYTES: u64 = 2 * 1024 * 1024;
const MAX_TREE_ENTRIES: usize = 20_000;
const MAX_TREE_DEPTH: usize = 16;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceEntry { path: String, name: String, is_directory: bool, size: u64, modified_at: Option<u128> }

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSnapshot { root: String, entries: Vec<WorkspaceEntry> }

fn canonical_root(root: &str) -> AppResult<PathBuf> {
    let path = fs::canonicalize(root)?;
    if !path.is_dir() { return Err(AppError::Message("Project root must be a directory.".into())); }
    Ok(path)
}

fn safe_path(root: &Path, relative: &str) -> AppResult<PathBuf> {
    let relative_path = Path::new(relative);
    if relative.trim().is_empty() || relative_path.is_absolute() || relative_path.components().any(|part|
        matches!(part, Component::ParentDir | Component::RootDir | Component::Prefix(_))) {
        return Err(AppError::Message("Project paths must stay inside the selected folder.".into()));
    }
    let candidate = root.join(relative_path);
    let checked = if candidate.exists() {
        fs::canonicalize(&candidate)?
    } else {
        let parent = candidate.parent().ok_or_else(|| AppError::Message("Invalid project path.".into()))?;
        fs::canonicalize(parent)?.join(candidate.file_name().ok_or_else(|| AppError::Message("Invalid project entry name.".into()))?)
    };
    if !checked.starts_with(root) { return Err(AppError::Message("Access outside the selected project is denied.".into())); }
    Ok(checked)
}

fn collect(root: &Path, dir: &Path, out: &mut Vec<WorkspaceEntry>, depth: usize) -> std::io::Result<()> {
    if depth > MAX_TREE_DEPTH || out.len() >= MAX_TREE_ENTRIES { return Ok(()); }
    for item in fs::read_dir(dir)? {
        if out.len() >= MAX_TREE_ENTRIES { break; }
        let item = item?;
        let path = item.path();
        let metadata = fs::symlink_metadata(&path)?;
        if metadata.file_type().is_symlink() { continue; }
        let name = item.file_name().to_string_lossy().into_owned();
        if metadata.is_dir() && matches!(name.as_str(), ".git" | "node_modules" | "target" | "dist" | ".next") { continue; }
        let is_directory = metadata.is_dir();
        let relative = path.strip_prefix(root).unwrap_or(&path).to_string_lossy().replace('\\', "/");
        out.push(WorkspaceEntry {
            path: relative, name, is_directory, size: metadata.len(),
            modified_at: metadata.modified().ok().and_then(|time| time.duration_since(UNIX_EPOCH).ok()).map(|duration| duration.as_millis()),
        });
        if is_directory { collect(root, &path, out, depth + 1)?; }
    }
    Ok(())
}

#[tauri::command]
pub fn code_workspace_read_tree(root: String) -> AppResult<WorkspaceSnapshot> {
    let root = canonical_root(&root)?;
    let mut entries = Vec::new();
    collect(&root, &root, &mut entries, 0)?;
    entries.sort_by(|a, b| b.is_directory.cmp(&a.is_directory).then(a.path.to_lowercase().cmp(&b.path.to_lowercase())));
    Ok(WorkspaceSnapshot { root: root.to_string_lossy().into_owned(), entries })
}

#[tauri::command]
pub fn code_workspace_read_file(root: String, path: String) -> AppResult<String> {
    let root = canonical_root(&root)?;
    let path = safe_path(&root, &path)?;
    let metadata = fs::metadata(&path)?;
    if !metadata.is_file() { return Err(AppError::Message("Selected path is not a file.".into())); }
    if metadata.len() > MAX_TEXT_FILE_BYTES { return Err(AppError::Message("Files larger than 2 MB are not opened yet.".into())); }
    fs::read_to_string(path).map_err(|_| AppError::Message("This file is not valid UTF-8 text.".into()))
}

#[tauri::command]
pub fn code_workspace_write_file(root: String, path: String, content: String) -> AppResult<()> {
    let root = canonical_root(&root)?;
    let path = safe_path(&root, &path)?;
    if !path.is_file() { return Err(AppError::Message("File does not exist.".into())); }
    if content.len() as u64 > MAX_TEXT_FILE_BYTES { return Err(AppError::Message("Text files are limited to 2 MB.".into())); }
    fs::write(path, content)?;
    Ok(())
}

#[tauri::command]
pub fn code_workspace_create_entry(root: String, path: String, directory: bool) -> AppResult<()> {
    let root = canonical_root(&root)?;
    let path = safe_path(&root, &path)?;
    if path.exists() { return Err(AppError::Message("That project path already exists.".into())); }
    if directory { fs::create_dir(path)?; } else { fs::OpenOptions::new().write(true).create_new(true).open(path)?; }
    Ok(())
}

#[tauri::command]
pub fn code_workspace_rename_entry(root: String, from: String, to: String) -> AppResult<()> {
    let root = canonical_root(&root)?;
    let source = safe_path(&root, &from)?;
    let destination = safe_path(&root, &to)?;
    if !source.exists() || destination.exists() { return Err(AppError::Message("Source missing or destination already exists.".into())); }
    fs::rename(source, destination)?;
    Ok(())
}

#[tauri::command]
pub fn code_workspace_delete_entry(root: String, path: String) -> AppResult<()> {
    let root = canonical_root(&root)?;
    let path = safe_path(&root, &path)?;
    if path.is_dir() { fs::remove_dir_all(path)?; }
    else if path.is_file() { fs::remove_file(path)?; }
    else { return Err(AppError::Message("Project entry does not exist.".into())); }
    Ok(())
}

#[tauri::command]
pub fn code_workspace_search(root: String, query: String) -> AppResult<Vec<WorkspaceEntry>> {
    let root = canonical_root(&root)?;
    let mut entries = Vec::new();
    collect(&root, &root, &mut entries, 0)?;
    let query = query.to_lowercase();
    Ok(entries.into_iter().filter(|entry| entry.name.to_lowercase().contains(&query) || entry.path.to_lowercase().contains(&query)).take(500).collect())
}

#[cfg(test)]
mod tests {
    use super::safe_path;
    use std::{fs, path::Path};

    #[test]
    fn rejects_parent_directory_traversal() {
        let dir = std::env::temp_dir().join(format!("typodocs-workspace-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        assert!(safe_path(Path::new(&dir), "../outside.txt").is_err());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn accepts_file_inside_selected_project() {
        let dir = std::env::temp_dir().join(format!("typodocs-workspace-safe-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let root = fs::canonicalize(&dir).unwrap();
        fs::write(root.join("main.ts"), "const value = 1;").unwrap();
        assert_eq!(safe_path(&root, "main.ts").unwrap(), root.join("main.ts"));
        let _ = fs::remove_dir_all(dir);
    }
}
