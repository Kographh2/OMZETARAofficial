use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[tauri::command]
pub async fn customer_window(
    window: WebviewWindow,
    channel: String,
    action: String,
    purpose: String,
) -> Result<bool, String> {
    let (label, other) = match purpose.as_str() {
        "queue" => ("queue-display", "customer"),
        "qris" => ("customer", "queue-display"),
        _ => return Err("Jenis layar tidak valid.".into()),
    };
    let display = window.get_webview_window(label);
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
    let occupied = window.get_webview_window(other)
        .and_then(|w| w.current_monitor().ok().flatten());
    let selected = display.as_ref().and_then(|w| w.current_monitor().ok().flatten());
    let target = window
        .available_monitors()
        .map_err(|_| "Daftar monitor tidak dapat dibaca.")?
        .into_iter()
        .find(|m| m.position() != current.position()
            && occupied.as_ref().map_or(true, |used| used.position()!=m.position())
            && (action!="check" || selected.as_ref().is_some_and(|s| s.position()==m.position())));
    let Some(monitor) = target else {
        if let Some(display) = display {
            let _ = display.destroy();
        }
        return Err("Tidak ada monitor kosong. Pilih Extend lewat Windows + P, tutup layar kabel lain atau gunakan browser.".into());
    };
    if action == "check" {
        return Ok(true);
    }
    if let Some(display) = display {
        display.destroy().map_err(|_| "Tutup layar sebelumnya.")?;
    }
    let display =
        WebviewWindowBuilder::new(&window, label, WebviewUrl::App("index.html".into()))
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
