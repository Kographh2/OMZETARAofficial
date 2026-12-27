#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
  // Match the splash before WebView2 creates its first surface (opaque ARGB).
  #[cfg(target_os = "windows")]
  std::env::set_var("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "FF0B1F44");
  omzetara_desktop::run()
}
