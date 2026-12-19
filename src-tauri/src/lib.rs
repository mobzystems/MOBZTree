use std::fs;
use std::path::PathBuf;

// // Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
// #[tauri::command]
// fn greet(name: &str) -> String {
//     format!("Hello, {}! You've been greeted from Rust!", name)
// }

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
        return Err(format!("Failed to read directory: {}", result.err().unwrap()));
    }
    let mut entries = Vec::new();
    for entry in result.unwrap() {
        let entry = entry.unwrap();
        // Use symlink_metadata to detect symbolic links!
        let meta = entry.path().symlink_metadata();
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
        return Err(format!("Cannot determine if file '{}' exists: {}", to, exists.err().unwrap()));
    }
    // TOOO: make sure the destination is not a directory. If so, Access denied (os error 5) will occur

    let exists = exists.unwrap();

    // If we expect to overwrite and the file is missing: error
    if clobber && !exists {
        return Err(format!("Failed to copy file '{}' over '{}': destination file does not exist", from, to));
    }
    // If we expected to create but the file is there: error
    if !clobber && exists {
        return Err(format!("Failed to copy file '{}' to '{}': will not overwrite destination", from, to));
    }

    // Do the copy
    match fs::copy(from, to) {
        Ok(bytes) => Ok(bytes),
        Err(e) => {
            // Copy failed! May be because one of the parent directories of the to path is missing.
            // Get the parent path:
            match PathBuf::from(to).parent() {
                Some(parent) => {
                    // Got the parent - create it:
                    match fs::create_dir_all(parent.to_str().unwrap()) {
                        Ok(()) => {
                            // Try it again
                            match fs::copy(from, to) {
                                Ok(bytes) => Ok(bytes),
                                Err(e) => Err(format!("Failed to copy file '{}' to '{}': {}", from, to, e))
                            }
                        },
                        Err(e) => Err(format!("Failed to copy file '{}' to '{}': {}", from, to, e))
                    }
                },
                None => Err(format!("Failed to copy file '{}' to '{}': {}", from, to, e))
            }
            // Err(format!("Failed to copy file '{}' to '{}': {}", from, to, e))
        }
    }
}

#[tauri::command]
fn delete_file(path: &str) -> Result<(), String> {
    // This will also return os error 5 if the path is a directory
    // TODO: check this and report better error 
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) => Err(format!("Failed to delete file '{}': {}", path, e)),
    }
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
