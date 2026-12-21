use serde_json::{json, Value};
use std::io::Read;
use std::time::Duration;

const GIST_API_BASE: &str = "https://api.github.com/gists";
const GIST_FILENAME: &str = "tactile-config.json";
const MAX_GIST_BYTES: usize = 512 * 1024;

fn validate_gist_id(id: &str) -> Result<&str, String> {
    let trimmed = id.trim();
    if trimmed.is_empty() || trimmed.len() > 64 || !trimmed.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("Invalid GitHub Gist ID (must be alphanumeric)".into());
    }
    Ok(trimmed)
}

fn validate_token(token: &str) -> Result<&str, String> {
    let trimmed = token.trim();
    if trimmed.len() < 10 || trimmed.len() > 256 || !trimmed.is_ascii() || trimmed.chars().any(|c| c.is_control()) {
        return Err("Invalid GitHub Personal Access Token".into());
    }
    Ok(trimmed)
}

/// Push Tactile JSON store to a private GitHub Gist. Creates a new gist if `gist_id` is None/empty.
pub fn push_to_gist(token: &str, gist_id: Option<&str>, payload_json: &str) -> Result<String, String> {
    let tok = validate_token(token)?;
    if payload_json.len() > MAX_GIST_BYTES {
        return Err("Configuration exceeds 512 KB sync limit".into());
    }

    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(10))
        .build();

    let existing_id = gist_id.and_then(|s| {
        let t = s.trim();
        if t.is_empty() { None } else { Some(t) }
    });

    let body = json!({
        "description": "Tactile Peripheral Profiles & Settings (Private Sync)",
        "public": false,
        "files": {
            GIST_FILENAME: {
                "content": payload_json
            }
        }
    });

    let req = if let Some(id) = existing_id {
        let clean_id = validate_gist_id(id)?;
        agent.patch(&format!("{}/{}", GIST_API_BASE, clean_id))
    } else {
        agent.post(GIST_API_BASE)
    };

    let resp = req
        .set("Accept", "application/vnd.github+json")
        .set("Authorization", &format!("Bearer {}", tok))
        .set("User-Agent", "Tactile-Desktop")
        .set("X-GitHub-Api-Version", "2022-11-28")
        .send_json(body)
        .map_err(|e| format!("GitHub Gist push failed: {}", e))?;

    let parsed: Value = resp
        .into_json()
        .map_err(|e| format!("Invalid GitHub Gist response: {}", e))?;

    let id = parsed
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "GitHub Gist response missing id".to_string())?;

    Ok(id.to_string())
}

/// Pull Tactile JSON store from a GitHub Gist.
pub fn pull_from_gist(token: &str, gist_id: &str) -> Result<String, String> {
    let clean_id = validate_gist_id(gist_id)?;
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(10))
        .build();

    let mut req = agent
        .get(&format!("{}/{}", GIST_API_BASE, clean_id))
        .set("Accept", "application/vnd.github+json")
        .set("User-Agent", "Tactile-Desktop")
        .set("X-GitHub-Api-Version", "2022-11-28");

    let tok_trimmed = token.trim();
    if !tok_trimmed.is_empty() {
        let tok = validate_token(tok_trimmed)?;
        req = req.set("Authorization", &format!("Bearer {}", tok));
    }

    let resp = req
        .call()
        .map_err(|e| format!("GitHub Gist pull failed: {}", e))?;

    let mut raw_body = Vec::new();
    resp.into_reader()
        .take((MAX_GIST_BYTES as u64) + 65536)
        .read_to_end(&mut raw_body)
        .map_err(|e| format!("Failed reading GitHub Gist body: {}", e))?;

    let parsed: Value = serde_json::from_slice(&raw_body)
        .map_err(|e| format!("Invalid GitHub Gist JSON: {}", e))?;

    let content = parsed
        .get("files")
        .and_then(|f| f.get(GIST_FILENAME))
        .and_then(|file| file.get("content"))
        .and_then(|c| c.as_str())
        .ok_or_else(|| format!("Gist does not contain {}", GIST_FILENAME))?;

    if content.len() > MAX_GIST_BYTES {
        return Err("Remote Gist config exceeds 512 KB limit".into());
    }

    Ok(content.to_string())
}
