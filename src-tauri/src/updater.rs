use serde::{Deserialize, Serialize};
use std::time::Duration;

const GITHUB_LATEST_API: &str = "https://api.github.com/repos/aboveproof/Tactile/releases/latest";
const ALLOWED_RELEASE_PREFIX: &str = "https://github.com/aboveproof/Tactile/";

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

/// Safely open an allowlisted Tactile GitHub URL in the user's default browser.
pub fn open_tactile_url(url: &str) -> Result<(), String> {
    if !url.starts_with(ALLOWED_RELEASE_PREFIX) {
        return Err("Refused to open non-Tactile URL".into());
    }
    if url.chars().any(|c| c.is_control() || c == '"' || c == '\'' || c == ' ') {
        return Err("Invalid characters in URL".into());
    }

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
