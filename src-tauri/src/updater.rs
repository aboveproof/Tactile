use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::time::Duration;
use tauri::Emitter;

const GITHUB_LATEST_API: &str = "https://api.github.com/repos/aboveproof/Tactile/releases/latest";
const ALLOWED_RELEASE_PREFIX: &str = "https://github.com/aboveproof/Tactile/";
const MAX_INSTALLER_BYTES: u64 = 250 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgress {
    pub stage: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub release_notes: String,
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    html_url: String,
    body: Option<String>,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

fn parse_semver(raw: &str) -> (u32, u32, u32) {
    let cleaned = raw.trim().trim_start_matches(['v', 'V']);
    let core = cleaned.split('-').next().unwrap_or(cleaned);
    let mut parts = core.split('.').map(|s| s.parse::<u32>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn pick_os_asset(assets: &[GhAsset]) -> Option<&GhAsset> {
    #[cfg(target_os = "windows")]
    let exts = [".exe", ".msi"];
    #[cfg(target_os = "linux")]
    let exts = [".AppImage", ".deb", ".rpm"];
    #[cfg(target_os = "macos")]
    let exts = [".dmg", ".app.tar.gz"];
    #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
    let exts: [&str; 0] = [];

    for ext in exts {
        if let Some(a) = assets
            .iter()
            .find(|a| a.name.to_lowercase().ends_with(&ext.to_lowercase()))
        {
            if a.browser_download_url.starts_with(ALLOWED_RELEASE_PREFIX) {
                return Some(a);
            }
        }
    }
    None
}

pub fn check_for_updates() -> UpdateInfo {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(4))
        .timeout_read(Duration::from_secs(6))
        .build();

    let resp = agent
        .get(GITHUB_LATEST_API)
        .set("User-Agent", &format!("Tactile/{}", current))
        .set("Accept", "application/vnd.github+json")
        .call();

    let Ok(ok_resp) = resp else {
        let msg = resp
            .err()
            .map(|e| format!("Update check failed: {}", e))
            .unwrap_or_else(|| "Update check failed".into());
        return UpdateInfo {
            current_version: current.clone(),
            latest_version: current,
            update_available: false,
            release_url: format!("{}releases/latest", ALLOWED_RELEASE_PREFIX),
            download_url: None,
            asset_name: None,
            release_notes: String::new(),
            error: Some(msg),
        };
    };

    let parsed: Result<GhRelease, _> = ok_resp.into_json();
    match parsed {
        Ok(rel) => {
            let latest_clean = rel.tag_name.trim().trim_start_matches(['v', 'V']).to_string();
            let update_available = parse_semver(&latest_clean) > parse_semver(&current);
            let matched_asset = pick_os_asset(&rel.assets);
            let release_url = if rel.html_url.starts_with(ALLOWED_RELEASE_PREFIX) {
                rel.html_url
            } else {
                format!("{}releases/latest", ALLOWED_RELEASE_PREFIX)
            };
            UpdateInfo {
                current_version: current,
                latest_version: latest_clean,
                update_available,
                release_url,
                download_url: matched_asset.map(|a| a.browser_download_url.clone()),
                asset_name: matched_asset.map(|a| a.name.clone()),
                release_notes: rel.body.unwrap_or_default().chars().take(1200).collect(),
                error: None,
            }
        }
        Err(e) => UpdateInfo {
            current_version: current.clone(),
            latest_version: current,
            update_available: false,
            release_url: format!("{}releases/latest", ALLOWED_RELEASE_PREFIX),
            download_url: None,
            asset_name: None,
            release_notes: String::new(),
            error: Some(format!("Invalid release payload: {}", e)),
        },
    }
}

fn validate_tactile_url(url: &str) -> Result<(), String> {
    if !url.starts_with(ALLOWED_RELEASE_PREFIX) {
        return Err("Refused non-Tactile URL".into());
    }
    let lower = url.to_lowercase();
    if url.contains("..")
        || lower.contains("%2e")
        || url.contains('\\')
        || url.chars().any(|c| c.is_control() || c == '"' || c == '\'' || c == ' ')
    {
        return Err("Invalid or unsafe characters in URL".into());
    }
    Ok(())
}

/// Safely open an allowlisted Tactile GitHub URL in the user's default browser.
pub fn open_tactile_url(url: &str) -> Result<(), String> {
    validate_tactile_url(url)?;

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let explorer = std::path::PathBuf::from(system_root).join("explorer.exe");
        std::process::Command::new(explorer)
            .arg(url)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Failed to open browser: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|e| format!("Failed to launch xdg-open: {}", e))?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map_err(|e| format!("Failed to launch open: {}", e))?;
    }

    Ok(())
}

/// Download the verified Tactile release binary with live progress events and launch the native installer.
pub fn download_and_install_update(
    app: &tauri::AppHandle,
    url: &str,
    asset_name: &str,
) -> Result<String, String> {
    validate_tactile_url(url)?;
    if !url.starts_with("https://github.com/aboveproof/Tactile/releases/download/") {
        return Err("Update URL must point to an official Tactile release asset".into());
    }

    // Sanitize filename and enforce OS-specific extension allowlist
    let clean_name: String = asset_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .take(128)
        .collect();
    if clean_name.is_empty() || clean_name.contains("..") {
        return Err("Invalid installer filename".into());
    }
    let lower_name = clean_name.to_lowercase();
    #[cfg(target_os = "windows")]
    let ext_ok = lower_name.ends_with(".exe") || lower_name.ends_with(".msi");
    #[cfg(target_os = "linux")]
    let ext_ok = lower_name.ends_with(".appimage")
        || lower_name.ends_with(".deb")
        || lower_name.ends_with(".rpm");
    #[cfg(target_os = "macos")]
    let ext_ok = lower_name.ends_with(".dmg");
    #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
    let ext_ok = false;
    if !ext_ok {
        return Err(format!("Disallowed installer extension: {}", clean_name));
    }

    // Use user-private cache directory (never world-writable /tmp)
    let base_cache = dirs::cache_dir().unwrap_or_else(|| {
        dirs::config_dir().unwrap_or_else(std::env::temp_dir)
    });
    let update_dir = base_cache.join("tactile").join("updates");
    std::fs::create_dir_all(&update_dir)
        .map_err(|e| format!("Could not create private update folder: {}", e))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&update_dir, std::fs::Permissions::from_mode(0o700));
    }
    let dest_path = update_dir.join(&clean_name);
    let tmp_path = update_dir.join(format!("{}.part", clean_name));
    let _ = std::fs::remove_file(&tmp_path);

    let _ = app.emit(
        "update-download-progress",
        UpdateProgress {
            stage: "connecting".into(),
            downloaded: 0,
            total: 0,
            percent: 0,
        },
    );

    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(10))
        .timeout_read(Duration::from_secs(60))
        .build();

    let resp = agent
        .get(url)
        .set("User-Agent", &format!("Tactile/{}", env!("CARGO_PKG_VERSION")))
        .call()
        .map_err(|e| format!("Download failed: {}", e))?;

    let total: u64 = resp
        .header("Content-Length")
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);
    if total > MAX_INSTALLER_BYTES {
        return Err("Installer exceeds 250 MB safety limit".into());
    }

    let mut reader = resp.into_reader();
    let mut file = std::fs::File::create(&tmp_path)
        .map_err(|e| format!("Could not create installer file: {}", e))?;

    let mut buf = [0u8; 32 * 1024];
    let mut downloaded: u64 = 0;
    let mut last_pct: u8 = 255;
    let mut hasher = Sha256::new();

    loop {
        let n = reader
            .read(&mut buf)
            .map_err(|e| format!("Network read error during update download: {}", e))?;
        if n == 0 {
            break;
        }
        downloaded += n as u64;
        if downloaded > MAX_INSTALLER_BYTES {
            drop(file);
            let _ = std::fs::remove_file(&tmp_path);
            return Err("Downloaded file exceeded 250 MB limit".into());
        }
        hasher.update(&buf[..n]);
        file.write_all(&buf[..n])
            .map_err(|e| format!("Disk write error during update download: {}", e))?;

        let pct = if total > 0 {
            ((downloaded * 100) / total).min(100) as u8
        } else {
            0
        };
        if pct != last_pct {
            last_pct = pct;
            let _ = app.emit(
                "update-download-progress",
                UpdateProgress {
                    stage: "downloading".into(),
                    downloaded,
                    total,
                    percent: pct,
                },
            );
        }
    }

    file.flush()
        .map_err(|e| format!("Failed flushing installer file: {}", e))?;
    drop(file);

    if downloaded < 100_000 {
        let _ = std::fs::remove_file(&tmp_path);
        return Err("Downloaded update looks incomplete or corrupted".into());
    }

    // Fail-closed SHA-256 verification against SHA256SUMS.txt published alongside the release
    let actual_hash: String = hasher
        .finalize()
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect();
    let (base_dir, _) = url.rsplit_once('/').ok_or_else(|| {
        let _ = std::fs::remove_file(&tmp_path);
        "Invalid release asset URL".to_string()
    })?;
    let sums_url = format!("{}/SHA256SUMS.txt", base_dir);
    let sums_resp = agent
        .get(&sums_url)
        .set("User-Agent", &format!("Tactile/{}", env!("CARGO_PKG_VERSION")))
        .call()
        .map_err(|e| {
            let _ = std::fs::remove_file(&tmp_path);
            format!(
                "Update blocked: could not fetch SHA256SUMS.txt for verification ({})",
                e
            )
        })?;
    let sums_text = sums_resp.into_string().map_err(|e| {
        let _ = std::fs::remove_file(&tmp_path);
        format!("Update blocked: invalid SHA256SUMS.txt payload ({})", e)
    })?;

    let mut matched_hash = false;
    for line in sums_text.lines() {
        let mut parts = line.split_whitespace();
        if let (Some(expected), Some(fname)) = (parts.next(), parts.next()) {
            let clean_f = fname.trim_start_matches('*');
            if clean_f.eq_ignore_ascii_case(&clean_name) {
                if !expected.eq_ignore_ascii_case(&actual_hash) {
                    let _ = std::fs::remove_file(&tmp_path);
                    return Err(format!(
                        "SHA-256 verification failed for {} (expected {}, got {})",
                        clean_name, expected, actual_hash
                    ));
                }
                matched_hash = true;
                break;
            }
        }
    }
    if !matched_hash {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!(
            "Update blocked: {} was not found in SHA256SUMS.txt",
            clean_name
        ));
    }

    std::fs::rename(&tmp_path, &dest_path)
        .map_err(|e| format!("Failed finalizing installer file: {}", e))?;

    let _ = app.emit(
        "update-download-progress",
        UpdateProgress {
            stage: "installing".into(),
            downloaded,
            total: total.max(downloaded),
            percent: 100,
        },
    );

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x00000200;
        let current_exe = std::env::current_exe()
            .ok()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        let dest_str = dest_path.to_string_lossy().to_string();
        let pid_str = std::process::id().to_string();
        let log_path = dirs::config_dir()
            .unwrap_or_else(std::env::temp_dir)
            .join("tactile")
            .join("updater.log")
            .to_string_lossy()
            .to_string();

        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let ps = std::path::PathBuf::from(&system_root)
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");

        // Wait for Tactile PID to exit cleanly so WebView2 releases locks, run silent setup, then relaunch Tactile
        let ps_cmd = if lower_name.ends_with(".exe") {
            r#"
$ErrorActionPreference = 'Continue'
try { Wait-Process -Id ([int]$env:TACTILE_PID) -Timeout 15 -ErrorAction SilentlyContinue } catch {}
Start-Sleep -Milliseconds 900
$p = Start-Process -FilePath $env:TACTILE_INSTALLER -ArgumentList '/S' -Wait -PassThru
Start-Sleep -Milliseconds 900
$target = $env:TACTILE_RELAUNCH
$defaultInstall = Join-Path $env:LOCALAPPDATA 'Tactile\tactile.exe'
if (-not ($target -and (Test-Path $target)) -and (Test-Path $defaultInstall)) { $target = $defaultInstall }
if ($target -and (Test-Path $target)) {
  Start-Process -FilePath $target
} else {
  "Update finished (exit $($p.ExitCode)) but relaunch target missing: $target" | Out-File -FilePath $env:TACTILE_UPDATER_LOG -Encoding utf8
}
"#
        } else {
            r#"
$ErrorActionPreference = 'Continue'
try { Wait-Process -Id ([int]$env:TACTILE_PID) -Timeout 15 -ErrorAction SilentlyContinue } catch {}
Start-Sleep -Milliseconds 900
Start-Process -FilePath msiexec.exe -ArgumentList @('/i', $env:TACTILE_INSTALLER, '/passive', '/norestart') -Wait
Start-Sleep -Milliseconds 900
$target = $env:TACTILE_RELAUNCH
$defaultInstall = Join-Path $env:LOCALAPPDATA 'Tactile\tactile.exe'
if (-not ($target -and (Test-Path $target)) -and (Test-Path $defaultInstall)) { $target = $defaultInstall }
if ($target -and (Test-Path $target)) { Start-Process -FilePath $target }
"#
        };

        std::process::Command::new(&ps)
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", ps_cmd])
            .env("TACTILE_PID", &pid_str)
            .env("TACTILE_INSTALLER", &dest_str)
            .env("TACTILE_RELAUNCH", &current_exe)
            .env("TACTILE_UPDATER_LOG", &log_path)
            .creation_flags(CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP)
            .spawn()
            .map_err(|e| format!("Failed to launch Windows updater helper: {}", e))?;

        let handle = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(250));
            handle.exit(0);
        });
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dest_path)
            .spawn()
            .map_err(|e| format!("Failed to open macOS DMG: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::PermissionsExt;
        if lower_name.ends_with(".appimage") {
            let _ = std::fs::set_permissions(&dest_path, std::fs::Permissions::from_mode(0o755));
            // Atomic replacement via sibling .new + rename avoids ETXTBSY on running AppImage
            let launch_target = if let Ok(current_appimage) = std::env::var("APPIMAGE") {
                let target = std::path::PathBuf::from(&current_appimage);
                let is_regular = target.metadata().map(|m| m.is_file()).unwrap_or(false);
                if is_regular {
                    let staged = target.with_extension("AppImage.new");
                    if std::fs::copy(&dest_path, &staged).is_ok() {
                        let _ = std::fs::set_permissions(&staged, std::fs::Permissions::from_mode(0o755));
                        if std::fs::rename(&staged, &target).is_ok() {
                            target
                        } else {
                            let _ = std::fs::remove_file(&staged);
                            dest_path.clone()
                        }
                    } else {
                        dest_path.clone()
                    }
                } else {
                    dest_path.clone()
                }
            } else {
                dest_path.clone()
            };
            std::process::Command::new(&launch_target)
                .spawn()
                .map_err(|e| format!("Failed to launch new AppImage: {}", e))?;
            let handle = app.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(300));
                handle.exit(0);
            });
        } else {
            std::process::Command::new("xdg-open")
                .arg(&dest_path)
                .spawn()
                .map_err(|e| format!("Failed to open Linux package: {}", e))?;
        }
    }

    Ok(format!("Installing {} silently and relaunching...", clean_name))
}
