mod backend;
mod commands;
mod display;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use tauri::Manager;
    fn handlers() -> impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool {
        tauri::generate_handler![
            display::customer_window,
            backend::api_request,
            commands::secret_set,
            commands::secret_get,
            commands::secret_delete
        ]
    }
    let handlers = handlers();
    tauri::Builder::default()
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
