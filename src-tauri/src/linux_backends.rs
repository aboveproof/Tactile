use serde::{Deserialize, Serialize};
#[cfg(target_os = "linux")]
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioPreset {
    pub id: String,
    pub name: String,
    pub category: String, // "input" | "output"
    pub description: String,
    pub easyeffects_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioStatus {
    pub os: String,
    pub pipewire_available: bool,
    pub easyeffects_available: bool,
    pub active_input_preset: Option<String>,
    pub active_output_preset: Option<String>,
    pub default_sink: Option<String>,
    pub default_source: Option<String>,
    pub presets: Vec<AudioPreset>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RatbagStatus {
    pub available: bool,
    pub devices: Vec<String>,
}

pub fn builtin_audio_presets() -> Vec<AudioPreset> {
    vec![
        AudioPreset {
            id: "blue-voice-broadcast".into(),
            name: "Broadcast Voice (Blue VO!CE Style)".into(),
            category: "input".into(),
            description: "High-pass 80 Hz, RNNoise gate, gentle de-esser, and vocal compressor.".into(),
            easyeffects_name: "Tactile_Broadcast".into(),
        },
        AudioPreset {
            id: "clean-rnnoise".into(),
            name: "Crisp Mic + RNNoise".into(),
            category: "input".into(),
            description: "Removes keyboard clatter and fan hum while keeping natural voice tone.".into(),
            easyeffects_name: "Tactile_RNNoise".into(),
        },
        AudioPreset {
            id: "fps-footsteps".into(),
            name: "FPS Footsteps EQ".into(),
            category: "output".into(),
            description: "Attenuates sub-bass explosions and boosts 2–6 kHz positional cues.".into(),
            easyeffects_name: "Tactile_FPS".into(),
        },
        AudioPreset {
            id: "warm-studio".into(),
            name: "Warm Studio".into(),
            category: "output".into(),
            description: "Balanced low-end shelf with smooth treble for music and media.".into(),
            easyeffects_name: "Tactile_Warm".into(),
        },
        AudioPreset {
            id: "flat-bypass".into(),
            name: "Flat / Bypass".into(),
            category: "output".into(),
            description: "Bypasses all EQ and DSP filters for unmodified hardware audio.".into(),
            easyeffects_name: "Tactile_Flat".into(),
        },
    ]
}

#[cfg(target_os = "linux")]
fn command_exists(bin: &str) -> bool {
    Command::new(bin)
        .arg("--version")
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub fn get_ratbag_status() -> RatbagStatus {
    #[cfg(target_os = "linux")]
    {
        if let Ok(out) = Command::new("ratbagctl").arg("list").output() {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                let devices = text
                    .lines()
                    .map(|l| l.trim().to_string())
                    .filter(|l| !l.is_empty())
                    .collect();
                return RatbagStatus {
                    available: true,
                    devices,
                };
            }
        }
    }
    RatbagStatus {
        available: false,
        devices: vec![],
    }
}

pub fn get_audio_status(
    active_input: Option<String>,
    active_output: Option<String>,
) -> AudioStatus {
    let os = std::env::consts::OS.to_string();
    #[cfg(target_os = "linux")]
    let pipewire_available = command_exists("wpctl") || command_exists("pw-cli");
    #[cfg(not(target_os = "linux"))]
    let pipewire_available = false;

    #[cfg(target_os = "linux")]
    let easyeffects_available = command_exists("easyeffects");
    #[cfg(not(target_os = "linux"))]
    let easyeffects_available = false;

    #[allow(unused_mut)]
    let mut default_sink = None;
    #[allow(unused_mut)]
    let mut default_source = None;

    #[cfg(target_os = "linux")]
    if pipewire_available {
        if let Ok(out) = Command::new("wpctl").args(["inspect", "@DEFAULT_AUDIO_SINK@"]).output() {
            if out.status.success() {
                for line in String::from_utf8_lossy(&out.stdout).lines() {
                    if line.contains("node.description") {
                        default_sink = line.split('=').nth(1).map(|s| s.trim().trim_matches('"').to_string());
                        break;
                    }
                }
            }
        }
        if let Ok(out) = Command::new("wpctl").args(["inspect", "@DEFAULT_AUDIO_SOURCE@"]).output() {
            if out.status.success() {
                for line in String::from_utf8_lossy(&out.stdout).lines() {
                    if line.contains("node.description") {
                        default_source = line.split('=').nth(1).map(|s| s.trim().trim_matches('"').to_string());
                        break;
                    }
                }
            }
        }
    }

    AudioStatus {
        os,
        pipewire_available,
        easyeffects_available,
        active_input_preset: active_input,
        active_output_preset: active_output,
        default_sink,
        default_source,
        presets: builtin_audio_presets(),
    }
}

pub fn apply_easyeffects_preset(preset_name: &str) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        if !command_exists("easyeffects") {
            return Err("EasyEffects is not installed. Install `easyeffects` and `pipewire` on Linux.".into());
        }
        let status = Command::new("easyeffects")
            .args(["-l", preset_name])
            .status()
            .map_err(|e| format!("Failed to invoke easyeffects: {}", e))?;
        if status.success() {
            return Ok(format!("Loaded PipeWire/EasyEffects preset '{}'", preset_name));
        }
        return Err(format!("EasyEffects returned non-zero status for '{}'", preset_name));
    }
    #[cfg(not(target_os = "linux"))]
    {
        Ok(format!(
            "Saved '{}' (PipeWire/EasyEffects DSP activates automatically on Linux)",
            preset_name
        ))
    }
}

/// Find a matching ratbagctl device ID on Linux for multi-brand mice (Razer, SteelSeries, Corsair, Glorious, ASUS, Roccat, Logitech).
#[cfg(target_os = "linux")]
fn find_ratbag_device_id(device_name: &str) -> Option<String> {
    let out = Command::new("ratbagctl").arg("list").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let needle = device_name.to_lowercase();
    let text = String::from_utf8_lossy(&out.stdout);
    let mut single_id = None;
    let mut count = 0usize;
    for line in text.lines() {
        let mut parts = line.splitn(2, ':');
        let id = parts.next()?.trim().to_string();
        let label = parts.next().unwrap_or("").trim().to_lowercase();
        if id.is_empty()
            || id.starts_with('-')
            || !id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
        {
            continue;
        }
        count += 1;
        if count == 1 {
            single_id = Some(id.clone());
        }
        if !needle.is_empty() && !label.is_empty() && (label.contains(&needle) || needle.contains(&label)) {
            return Some(id);
        }
    }
    if count == 1 && needle.is_empty() {
        single_id
    } else {
        None
    }
}

/// Apply live DPI on Linux via libratbag/ratbagctl for non-Logitech brands (Razer, SteelSeries, Glorious, Corsair, ASUS, Roccat).
pub fn apply_ratbag_dpi(device_name: &str, dpi: u16) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        let dev = find_ratbag_device_id(device_name)
            .ok_or_else(|| "No libratbag device found (install libratbag)".to_string())?;
        let status = Command::new("ratbagctl")
            .args([&dev, "dpi", "set", &dpi.to_string()])
            .status()
            .map_err(|e| format!("ratbagctl error: {}", e))?;
        if status.success() {
            return Ok(format!("Applied {} DPI via libratbag ({})", dpi, dev));
        }
        return Err("ratbagctl rejected DPI command".into());
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (device_name, dpi);
        Err("Multi-brand mouse writes require libratbag on Linux".into())
    }
}

/// Apply live polling rate on Linux via libratbag/ratbagctl.
pub fn apply_ratbag_rate(device_name: &str, rate_hz: u16) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        let dev = find_ratbag_device_id(device_name)
            .ok_or_else(|| "No libratbag device found".to_string())?;
        let status = Command::new("ratbagctl")
            .args([&dev, "rate", "set", &rate_hz.to_string()])
            .status()
            .map_err(|e| format!("ratbagctl error: {}", e))?;
        if status.success() {
            return Ok(format!("Applied {} Hz via libratbag ({})", rate_hz, dev));
        }
        return Err("ratbagctl rejected rate command".into());
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (device_name, rate_hz);
        Err("Multi-brand mouse writes require libratbag on Linux".into())
    }
}

/// Apply live RGB LED color on Linux via libratbag/ratbagctl.
pub fn apply_ratbag_led(device_name: &str, enabled: bool, hex_color: &str) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        let dev = find_ratbag_device_id(device_name)
            .ok_or_else(|| "No libratbag device found".to_string())?;
        let clean = hex_color.trim().trim_start_matches('#');
        let args: Vec<String> = if enabled {
            vec![dev.clone(), "led".into(), "0".into(), "set".into(), "mode".into(), "on".into(), "color".into(), clean.into()]
        } else {
            vec![dev.clone(), "led".into(), "0".into(), "set".into(), "mode".into(), "off".into()]
        };
        let status = Command::new("ratbagctl")
            .args(&args)
            .status()
            .map_err(|e| format!("ratbagctl error: {}", e))?;
        if status.success() {
            return Ok(format!("Updated LED via libratbag ({})", dev));
        }
        return Err("ratbagctl rejected LED command".into());
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (device_name, enabled, hex_color);
        Err("Multi-brand mouse LED writes require libratbag on Linux".into())
    }
}
