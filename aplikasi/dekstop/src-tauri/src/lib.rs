mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![
      commands::secret_set,
      commands::secret_get,
      commands::secret_delete
    ])
    .run(tauri::generate_context!())
    .expect("error while running OMZETARA desktop");
}