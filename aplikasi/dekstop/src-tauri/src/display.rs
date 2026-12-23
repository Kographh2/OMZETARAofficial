use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[tauri::command]
pub async fn customer_window(
    window: WebviewWindow,
    channel: String,
    action: String,
) -> Result<bool, String> {
    let display = window.get_webview_window("customer");
    if action == "close" {
        if let Some(display) = display {
            display.destroy().map_err(|_| "Layar gagal ditutup.")?;
        }
        return Ok(false);
    }
    if !matches!(action.as_str(), "open" | "check")
        || channel.len() != 36
        || !channel.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
    {
        return Err("Permintaan layar tidak valid.".into());
    }
    if action == "check" && display.is_none() {
        return Ok(false);
    }
    let current = window
        .current_monitor()
        .ok()
        .flatten()
        .ok_or("Monitor kasir tidak ditemukan.")?;
    let target = window
        .available_monitors()
        .map_err(|_| "Daftar monitor tidak dapat dibaca.")?
        .into_iter()
        .find(|m| m.position() != current.position());
    let Some(monitor) = target else {
        if let Some(display) = display {
            let _ = display.destroy();
        }
        return Err("Monitor kedua tidak ditemukan. Sambungkan layar, lalu pilih Extend dengan Windows + P.".into());
    };
    if action == "check" {
        return Ok(true);
    }
    if let Some(display) = display {
        display.destroy().map_err(|_| "Tutup layar sebelumnya.")?;
    }
    let display =
        WebviewWindowBuilder::new(&window, "customer", WebviewUrl::App("index.html".into()))
            .initialization_script(format!("window.__OMZ_DISPLAY__='{channel}';"))
            .title("OMZETARA Pelanggan")
            .decorations(false)
            .visible(false)
            .focused(false)
            .skip_taskbar(true)
            .build()
            .map_err(|_| "Gagal membuka layar pelanggan.")?;
    let start = || -> tauri::Result<()> {
        display.set_position(*monitor.position())?;
        display.set_size(*monitor.size())?;
        display.set_fullscreen_on_monitor(monitor.position().cast())?;
        display.show()?;
        Ok(())
    };
    if start().is_err() {
        let _ = display.destroy();
        return Err("Monitor kedua tidak dapat ditampilkan.".into());
    }
    Ok(true)
}
