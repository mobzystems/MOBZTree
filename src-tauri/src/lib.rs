// // Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
// #[tauri::command]
// fn greet(name: &str) -> String {
//     format!("Hello, {}! You've been greeted from Rust!", name)
// }

use std::fs;

#[derive(Debug, serde::Serialize)]
struct FileSystemEntry {
    name: String,
    is_directory: bool,
    size: u64,
    time_modified: u64,
}

#[tauri::command]
fn read_directory(path: &str) -> Result<Vec<FileSystemEntry>, String> {
    let result = std::fs::read_dir(path);
    if result.is_err() {
        let error_message = format!("Failed to read directory: {}", result.err().unwrap());
        return Err(error_message);
    }
    let mut entries = Vec::new();
    for entry in result.unwrap() {
        let entry = entry.unwrap();
        let meta = entry.path().metadata();
        if meta.is_ok() {
            let meta = meta.unwrap();
            if !meta.is_symlink() {
                entries.push(FileSystemEntry {
                    name: entry.file_name().to_string_lossy().into_owned(),
                    is_directory: meta.is_dir(),
                    size: meta.len(),
                    time_modified: meta
                        .modified()
                        .ok()
                        .expect("No time")
                        .duration_since(std::time::SystemTime::UNIX_EPOCH)
                        .expect("Failed to calculate duration")
                        .as_secs(),
                });
            }
        }
    }
    return Ok(entries);
}

#[tauri::command]
fn copy_file(from: &str, to: &str, clobber: bool) -> Result<u64, String> {
    // Determine if the destination file exists to do an overwrite check
    let exists = fs::exists(to);
    if exists.is_err() {
        let error_message = format!("Cannot determine if file '{}' exists: {}", to, exists.err().unwrap());
        return Err(error_message);
    }
    // TOOO: make sure the destination is not a directory. If so, Access denied (os error 5) will occur

    let exists = exists.unwrap();

    // If we expect to overwrite and the file is missing: error
    if clobber && !exists {
        let error_message = format!("Failed to copy file '{}' over '{}': destination file does not exist", from, to);
        return Err(error_message);
    }
    // If we expected to create but the file is there: error
    if !clobber && exists {
        let error_message = format!("Failed to copy file '{}' to '{}': will not overwrite destination", from, to);
        return Err(error_message);
    }

    let result = fs::copy(from, to);
    if result.is_err() {
        let error_message = format!("Failed to copy file '{}' to '{}': {}", from, to, result.err().unwrap());
        return Err(error_message);
    }
    Ok(result.unwrap())
}

#[tauri::command]
fn delete_file(path: &str) -> Result<(), String> {
    // This will also return os error 5 if the path is a directory
    // TODO: check this and report better error 
    let result = fs::remove_file(path);
    if result.is_err() {
        let error_message = format!("Failed to delete file '{}': {}", path, result.err().unwrap());
        return Err(error_message);
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_cli::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![/* greet, */ read_directory, copy_file, delete_file])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
