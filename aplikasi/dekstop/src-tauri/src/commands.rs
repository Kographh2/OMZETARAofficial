use keyring::Entry;

const SERVICE: &str = "id.omzetara.desktop";

fn validate_name(value: &str, label: &str) -> Result<(), String> {
  if label == "service" && value != SERVICE {
    return Err("service tidak valid".to_string());
  }
  if value.is_empty() || value.len() > 128 || !value.chars().all(|c| {
    c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.'
  }) {
    return Err(format!("{label} tidak valid"));
  }
  Ok(())
}

#[tauri::command]
pub fn secret_set(service: String, key: String, value: String) -> Result<(), String> {
  validate_name(&service, "service")?;
  validate_name(&key, "key")?;
  if value.len() > 8192 {
    return Err("nilai terlalu besar".to_string());
  }
  Entry::new(&service, &key)
    .map_err(|e| e.to_string())?
    .set_password(&value)
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_get(service: String, key: String) -> Result<String, String> {
  validate_name(&service, "service")?;
  validate_name(&key, "key")?;
  Entry::new(&service, &key)
    .map_err(|e| e.to_string())?
    .get_password()
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_delete(service: String, key: String) -> Result<(), String> {
  validate_name(&service, "service")?;
  validate_name(&key, "key")?;
  match Entry::new(&service, &key).map_err(|e| e.to_string())?.delete_credential() {
    Ok(()) => Ok(()),
    Err(keyring::Error::NoEntry) => Ok(()),
    Err(e) => Err(e.to_string()),
  }
}
