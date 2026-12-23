fn main() {
    println!("cargo:rerun-if-changed=../dist");
    println!("cargo:rerun-if-changed=icons");
    println!("cargo:rerun-if-changed=tauri.conf.json");
    println!("cargo:rerun-if-changed=../../../.env");
    println!("cargo:rerun-if-changed=../scripts/protect-auth.ps1");
    println!("cargo:rerun-if-changed=../scripts/public-config.mjs");
    let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
    let result = std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-File",
            "../scripts/protect-auth.ps1",
        ])
        .arg(out.join("auth.dpapi"))
        .output()
        .expect("Windows PowerShell diperlukan");
    assert!(
        result.status.success(),
        "Gagal memproteksi konfigurasi publik dari .env root"
    );
    let host = String::from_utf8(result.stdout).unwrap();
    let host = host.trim();
    assert!(
        !host.is_empty()
            && host
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    );
    println!("cargo:rustc-env=OMZ_API_HOST={host}");
    tauri_build::build()
}
