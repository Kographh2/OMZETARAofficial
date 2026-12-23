use serde_json::Value;
use std::{
    collections::BTreeMap,
    ffi::c_void,
    ptr::{null, null_mut},
};
use windows_sys::Win32::{
    Foundation::LocalFree, Networking::WinHttp::*, Security::Cryptography::*,
};

const API: &str = env!("OMZ_API_HOST");
type Reply = Result<(u32, String), String>;

struct Handle(*mut c_void);
impl Drop for Handle {
    fn drop(&mut self) {
        unsafe {
            WinHttpCloseHandle(self.0);
        }
    }
}

fn check(ok: i32) -> Result<(), String> {
    if ok == 0 {
        Err(format!(
            "WINHTTP_{}",
            std::io::Error::last_os_error()
                .raw_os_error()
                .unwrap_or_default()
        ))
    } else {
        Ok(())
    }
}
fn handle(raw: *mut c_void) -> Result<Handle, String> {
    check((!raw.is_null()) as i32)?;
    Ok(Handle(raw))
}
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

// Synchronous WinHTTP runs on Tauri's blocking pool. Do not forward credentials across redirects.
fn send(host: &str, path: &str, method: &str, headers: &str, body: &str) -> Reply {
    let disabled = WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_REDIRECTS;
    let len = body.len() as u32;
    let headers = wide(headers);
    let mut status = 0u32;
    let mut size = 4u32;
    let mut result = Vec::new();
    // All string buffers live through their respective calls. Handles close in reverse order.
    unsafe {
        let session = handle(WinHttpOpen(
            wide("OMZETARA/Windows").as_ptr(),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            null(),
            null(),
            0,
        ))?;
        check(WinHttpSetTimeouts(session.0, 5000, 7000, 10000, 20000))?;
        let connection = handle(WinHttpConnect(session.0, wide(host).as_ptr(), 443, 0))?;
        let req = handle(WinHttpOpenRequest(
            connection.0,
            wide(method).as_ptr(),
            wide(path).as_ptr(),
            null(),
            null(),
            null(),
            WINHTTP_FLAG_SECURE,
        ))?;
        check(WinHttpSetOption(
            req.0,
            WINHTTP_OPTION_DISABLE_FEATURE,
            (&disabled as *const u32).cast(),
            4,
        ))?;
        check(WinHttpSendRequest(
            req.0,
            headers.as_ptr(),
            (headers.len() - 1) as u32,
            body.as_ptr().cast(),
            len,
            len,
            0,
        ))?;
        check(WinHttpReceiveResponse(req.0, null_mut()))?;
        check(WinHttpQueryHeaders(
            req.0,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            null(),
            (&mut status as *mut u32).cast(),
            &mut size,
            null_mut(),
        ))?;
        let mut buffer = [0u8; 16384];
        loop {
            let mut count = 0;
            check(WinHttpReadData(
                req.0,
                buffer.as_mut_ptr().cast(),
                buffer.len() as u32,
                &mut count,
            ))?;
            if count == 0 {
                break;
            }
            if result.len() + count as usize > 16 * 1024 * 1024 {
                return Err("RESPONSE_LIMIT".into());
            }
            result.extend_from_slice(&buffer[..count as usize]);
        }
    }
    Ok((
        status,
        String::from_utf8(result).map_err(|_| "INVALID_RESPONSE")?,
    ))
}

fn public_auth() -> Option<(String, String)> {
    let mut bytes = include_bytes!(concat!(env!("OUT_DIR"), "/auth.dpapi")).to_vec();
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_mut_ptr(),
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    // DPAPI owns the output buffer. Parse into owned values before freeing it.
    let config: Value = unsafe {
        if CryptUnprotectData(
            &input,
            null_mut(),
            null(),
            null(),
            null(),
            CRYPTPROTECT_UI_FORBIDDEN,
            &mut output,
        ) == 0
        {
            return None;
        }
        let parsed = serde_json::from_slice(std::slice::from_raw_parts(
            output.pbData,
            output.cbData as usize,
        ));
        LocalFree(output.pbData.cast());
        parsed.ok()?
    };
    Some((
        config["auth"].as_str()?.to_owned(),
        config["key"].as_str()?.to_owned(),
    ))
}

fn request(path: String, method: String, headers: BTreeMap<String, String>, body: String) -> Reply {
    if !matches!(method.as_str(), "GET" | "POST")
        || !(path.starts_with("/v1/") || path == "/health/ready")
        || path.len() > 8192
        || path.contains("..")
        || path.contains('\\')
        || !path.bytes().all(|c| c.is_ascii_graphic())
        || body.len() > 1048576
    {
        return Err("INVALID_REQUEST".into());
    }
    let mut raw = String::new();
    for (key, value) in headers {
        if !matches!(
            key.as_str(),
            "Accept"
                | "Content-Type"
                | "Authorization"
                | "X-Device-Token"
                | "X-Tenant-Id"
                | "X-Branch-Id"
                | "Idempotency-Key"
        ) || !value.is_ascii()
            || value.chars().any(char::is_control)
        {
            return Err("INVALID_HEADER".into());
        }
        raw.push_str(&format!("{key}: {value}\r\n"));
    }
    let reply = send(API, &path, &method, &raw, &body)?;
    let grant = match path.as_str() {
        "/v1/auth/login" => "password",
        "/v1/auth/refresh" => "refresh_token",
        _ => return Ok(reply),
    };
    // Only the explicit missing-auth configuration response permits direct public Auth.
    if method != "POST"
        || reply.0 != 503
        || serde_json::from_str::<Value>(&reply.1)
            .ok()
            .and_then(|v| v.pointer("/error/code").cloned())
            .as_ref()
            .and_then(Value::as_str)
            != Some("AUTH_SERVICE_NOT_CONFIGURED")
    {
        return Ok(reply);
    }
    let Some((host, key)) = public_auth() else {
        return Ok(reply);
    };
    let response = send(
        &host,
        &format!("/auth/v1/token?grant_type={grant}"),
        "POST",
        &format!("Content-Type: application/json\r\napikey: {key}\r\n"),
        &body,
    )?;
    if response.0 == 200 {
        return Ok(response);
    }
    let (status, message) = match response.0 {
        400 | 401 | 403 => (401, "Email, kata sandi, atau sesi tidak valid."),
        429 => (429, "Terlalu banyak permintaan. Coba lagi nanti."),
        _ => (503, "Layanan masuk belum tersedia."),
    };
    Ok((
        status,
        serde_json::json!({"error":{"code":"AUTH_FAILED","message":message}}).to_string(),
    ))
}

#[tauri::command]
pub async fn api_request(
    path: String,
    method: String,
    headers: BTreeMap<String, String>,
    body: String,
) -> Reply {
    tauri::async_runtime::spawn_blocking(move || request(path, method, headers, body))
        .await
        .map_err(|_| "TRANSPORT_FAILED".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn public_configuration_decrypts_for_builder() {
        let (host, key) = public_auth().expect("DPAPI must decrypt on the build account");
        assert!(host.ends_with(".supabase.co") && !key.is_empty());
    }

    #[test]
    fn rejects_custom_hosts_and_header_injection() {
        for path in ["https://example.org", "//example.org", "/v1/../admin"] {
            assert!(request(path.into(), "GET".into(), BTreeMap::new(), String::new()).is_err());
        }
        let headers = BTreeMap::from([("Accept".into(), "json\r\nHost: example.org".into())]);
        assert!(request("/v1/orders".into(), "GET".into(), headers, String::new()).is_err());
    }

    #[test]
    #[ignore = "Read-only check against configured service"]
    fn installation_service_responds() {
        let headers = BTreeMap::from([("Content-Type".into(), "application/json".into())]);
        let (status, raw) = request(
            "/v1/installations/check".into(),
            "POST".into(),
            headers,
            r#"{"platform":"desktop"}"#.into(),
        )
        .unwrap();
        assert_eq!(status, 403);
        let response: Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(response["error"]["code"], "DEVICE_REQUIRED");
    }
}
