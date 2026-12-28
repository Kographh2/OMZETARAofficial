#[tauri::command]
async fn install_release(app: tauri::AppHandle, version: String, progress: tauri::ipc::Channel<(&'static str, u64, Option<u64>)>) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app.updater().map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?
        .ok_or("Tidak ada versi baru")?;
    if update.version != version { return Err("Versi berubah. Periksa lagi.".into()); }
    let mut received = 0u64;
    let mut last = None;
    let bytes = update.download(|chunk, total| {
        received += chunk as u64;
        if last.map_or(true, |time: std::time::Instant| time.elapsed().as_millis() >= 60) {
            let _ = progress.send(("download", received, total));
            last = Some(std::time::Instant::now());
        }
    }, || {
        let _ = progress.send(("verify", 0, None));
    }).await.map_err(|e| e.to_string())?;
    let _ = progress.send(("install", bytes.len() as u64, None));
    update.install(bytes).map_err(|e| e.to_string())?;
    app.restart()
}

mod backend;
mod commands;
mod display;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use tauri::Manager;
    fn handlers() -> impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool {
        tauri::generate_handler![
            install_release,
            display::customer_window,
            backend::api_request,
            commands::secret_set,
            commands::secret_get,
            commands::secret_delete
        ]
    }
    let handlers = handlers();
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(move |invoke| {
            if invoke.message.webview().label() != "main" {
                invoke
                    .resolver
                    .reject("Layar pelanggan hanya dapat menampilkan transaksi.");
                return true;
            }
            handlers(invoke)
        })
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                if let Some(queue) = window.get_webview_window("queue-display") {
                    let _ = queue.destroy();
                }
                if let Some(other) = window.get_webview_window("customer") {
                    let _ = other.destroy();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running OMZETARA desktop");
}
