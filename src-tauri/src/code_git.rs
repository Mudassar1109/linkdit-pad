use crate::{AppError, AppResult};
use serde::Serialize;
use std::{path::{Path, PathBuf}, process::{Command, Output}};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub available: bool,
    pub initialized: bool,
    pub branch: Option<String>,
    pub ahead: usize,
    pub behind: usize,
    pub changes: Vec<GitChange>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitChange {
    pub index_status: String,
    pub worktree_status: String,
    pub path: String,
}

fn project_root(root: &str) -> AppResult<PathBuf> {
    let path = std::fs::canonicalize(root)?;
    if !path.is_dir() {
        return Err(AppError::Message("Project root must be a directory.".into()));
    }
    Ok(path)
}

fn run_git(root: &Path, args: &[&str]) -> AppResult<Output> {
    Command::new("git")
        .arg("-C")
        .arg(root)
        .args(args)
        .output()
        .map_err(|error| AppError::Message(format!("Unable to start Git. Install Git for Windows and ensure git.exe is on PATH. Details: {error}")))
}

fn output_text(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).trim().to_string()
}

fn ensure_success(output: Output) -> AppResult<String> {
    if output.status.success() {
        Ok(output_text(&output))
    } else {
        let message = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(AppError::Message(if message.is_empty() { "Git command failed.".into() } else { message }))
    }
}

#[tauri::command]
pub fn code_git_status(root: String) -> AppResult<GitStatus> {
    let root = project_root(&root)?;
    let probe = run_git(&root, &["rev-parse", "--is-inside-work-tree"])?;
    if !probe.status.success() {
        return Ok(GitStatus { available: true, initialized: false, branch: None, ahead: 0, behind: 0, changes: Vec::new() });
    }
    let branch_output = run_git(&root, &["status", "--porcelain=v1", "--branch"])?;
    let raw = ensure_success(branch_output)?;
    let mut lines = raw.lines();
    let header = lines.next().unwrap_or_default();
    let branch = header.strip_prefix("## ").unwrap_or(header).split("...").next().unwrap_or("HEAD");
    let mut ahead = 0usize;
    let mut behind = 0usize;
    if let Some((_, tracking)) = header.split_once("...") {
        if let Some((left, right)) = tracking.split_once("]") {
            let _ = right;
            for part in left.trim_start_matches("[").split(", ") {
                if let Some(value) = part.strip_prefix("ahead ") { ahead = value.parse().unwrap_or(0); }
                if let Some(value) = part.strip_prefix("behind ") { behind = value.parse().unwrap_or(0); }
            }
        }
    }
    let changes = lines.filter_map(|line| {
        if line.len() < 4 { return None; }
        let status = &line[..2];
        Some(GitChange {
            index_status: status[..1].to_string(),
            worktree_status: status[1..2].to_string(),
            path: line[3..].trim_matches('"').to_string(),
        })
    }).collect();
    Ok(GitStatus { available: true, initialized: true, branch: Some(branch.to_string()), ahead, behind, changes })
}

#[tauri::command]
pub fn code_git_init(root: String) -> AppResult<String> {
    let root = project_root(&root)?;
    ensure_success(run_git(&root, &["init"])?)
}

#[tauri::command]
pub fn code_git_stage_all(root: String) -> AppResult<String> {
    let root = project_root(&root)?;
    ensure_success(run_git(&root, &["add", "--all"])?)
}

#[tauri::command]
pub fn code_git_commit(root: String, message: String) -> AppResult<String> {
    let root = project_root(&root)?;
    let message = message.trim();
    if message.is_empty() || message.len() > 200 {
        return Err(AppError::Message("Commit message must contain 1–200 characters.".into()));
    }
    ensure_success(run_git(&root, &["commit", "-m", message])?)
}

#[tauri::command]
pub fn code_git_pull(root: String) -> AppResult<String> {
    let root = project_root(&root)?;
    ensure_success(run_git(&root, &["pull", "--ff-only"])?)
}

#[tauri::command]
pub fn code_git_push(root: String) -> AppResult<String> {
    let root = project_root(&root)?;
    ensure_success(run_git(&root, &["push"])?)
}

#[tauri::command]
pub fn code_git_checkout(root: String, branch: String) -> AppResult<String> {
    let root = project_root(&root)?;
    let branch = branch.trim();
    if branch.is_empty() || branch.len() > 120 || branch.starts_with('-') ||
        branch.chars().any(|c| c.is_control() || c == '\\' || c == ';') {
        return Err(AppError::Message("Invalid branch name.".into()));
    }
    ensure_success(run_git(&root, &["switch", branch])?)
}

#[tauri::command]
pub fn code_git_create_branch(root: String, branch: String) -> AppResult<String> {
    let root = project_root(&root)?;
    let branch = branch.trim();
    if branch.is_empty() || branch.len() > 120 || branch.starts_with('-') ||
        branch.chars().any(|c| c.is_control() || c == '\\' || c == ';') {
        return Err(AppError::Message("Invalid branch name.".into()));
    }
    ensure_success(run_git(&root, &["switch", "-c", branch])?)
}

#[tauri::command]
pub fn code_git_list_branches(root: String) -> AppResult<Vec<String>> {
    let root = project_root(&root)?;
    let output = ensure_success(run_git(&root, &["branch", "--format=%(refname:short)"] )?);
    Ok(output.lines().map(str::to_string).collect())
}
