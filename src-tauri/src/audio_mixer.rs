//! Cross-platform system audio device listing and master volume / mute controls.
//! Linux: PipeWire (wpctl). Windows: PnP audio device listing + Win32 media volume/mute keys.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct AudioEndpoint {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioMixerState {
    pub volume_percent: Option<u8>,
    pub muted: bool,
    pub endpoints: Vec<AudioEndpoint>,
    pub backend: String,
}

pub fn get_audio_mixer() -> AudioMixerState {
    #[cfg(target_os = "linux")]
    {
        use std::process::Command;
        let mut volume_percent = None;
        let mut muted = false;
        if let Ok(out) = Command::new("wpctl")
            .args(["get-volume", "@DEFAULT_AUDIO_SINK@"])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout);
                muted = s.contains("MUTED");
                if let Some(num) = s.split_whitespace().nth(1).and_then(|v| v.parse::<f32>().ok()) {
                    volume_percent = Some((num * 100.0).round().clamp(0.0, 150.0) as u8);
                }
            }
        }
        let mut endpoints = Vec::new();
        if let Ok(out) = Command::new("wpctl").arg("status").output() {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                let mut in_sinks = false;
                for line in text.lines() {
                    if line.contains("Sinks:") {
                        in_sinks = true;
                        continue;
                    }
                    if in_sinks {
                        if line.trim().is_empty() || line.contains("Sources:") || line.contains("Streams:") {
                            break;
                        }
                        let is_default = line.contains('*');
                        let cleaned = line.replace(['│', '├', '└', '─', '*'], " ");
                        let trimmed = cleaned.trim();
                        if let Some((id_part, rest)) = trimmed.split_once('.') {
                            let id = id_part.trim().to_string();
                            let name = rest.split('[').next().unwrap_or(rest).trim().to_string();
                            if id.chars().all(|c| c.is_ascii_digit()) && !id.is_empty() && !name.is_empty() {
                                endpoints.push(AudioEndpoint { id, name, is_default });
                            }
                        }
                    }
                }
            }
        }
        return AudioMixerState {
            volume_percent,
            muted,
            endpoints,
            backend: "pipewire-wpctl".into(),
        };
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let ps = std::path::PathBuf::from(system_root)
            .join("System32")
            .join("WindowsPowerShell")
            .join("v1.0")
            .join("powershell.exe");

        let mut endpoints = Vec::new();
        if let Ok(out) = std::process::Command::new(ps)
            .args([
                "-NoProfile",
                "-Command",
                "Get-CimInstance Win32_SoundDevice | Where-Object { $_.Status -eq 'OK' } | Select-Object -ExpandProperty Name",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if out.status.success() {
                for (i, line) in String::from_utf8_lossy(&out.stdout).lines().enumerate() {
                    let name = line.trim().to_string();
                    if !name.is_empty() {
                        endpoints.push(AudioEndpoint {
                            id: format!("win-{}", i),
                            name,
                            is_default: i == 0,
                        });
                    }
                }
            }
        }
        return AudioMixerState {
            volume_percent: None,
            muted: false,
            endpoints,
            backend: "windows-audio".into(),
        };
    }

    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        AudioMixerState {
            volume_percent: None,
            muted: false,
            endpoints: Vec::new(),
            backend: std::env::consts::OS.into(),
        }
    }
}

pub fn set_system_volume(percent: u8) -> Result<String, String> {
    let clamped = percent.min(100);
    #[cfg(target_os = "linux")]
    {
        let status = std::process::Command::new("wpctl")
            .args(["set-volume", "@DEFAULT_AUDIO_SINK@", &format!("{}%", clamped)])
            .status()
            .map_err(|e| format!("wpctl failed: {}", e))?;
        if status.success() {
            return Ok(format!("System volume set to {}%", clamped));
        }
        return Err("wpctl rejected volume update".into());
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = clamped;
        Err("Direct percentage slider uses PipeWire (wpctl) on Linux; use quick volume/mute controls on Windows".into())
    }
}

pub fn toggle_system_mute() -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        let status = std::process::Command::new("wpctl")
            .args(["set-mute", "@DEFAULT_AUDIO_SINK@", "toggle"])
            .status()
            .map_err(|e| format!("wpctl failed: {}", e))?;
        if status.success() {
            return Ok("Toggled PipeWire master mute".into());
        }
        return Err("wpctl mute toggle failed".into());
    }
    #[cfg(target_os = "windows")]
    {
        // Trigger standard OS VK_VOLUME_MUTE (0xAD) via Win32 SendInput
        #[repr(C)]
        #[derive(Copy, Clone)]
        struct KeybdInput {
            w_vk: u16,
            w_scan: u16,
            dw_flags: u32,
            time: u32,
            dw_extra_info: usize,
        }
        #[repr(C)]
        #[derive(Copy, Clone)]
        union InputUnion {
            ki: KeybdInput,
            _pad: [u8; 32],
        }
        #[repr(C)]
        struct Input {
            r#type: u32,
            u: InputUnion,
        }
        #[link(name = "user32")]
        extern "system" {
            fn SendInput(cInputs: u32, pInputs: *const Input, cbSize: i32) -> u32;
        }
        let down = Input {
            r#type: 1,
            u: InputUnion {
                ki: KeybdInput { w_vk: 0xAD, w_scan: 0, dw_flags: 0, time: 0, dw_extra_info: 0 },
            },
        };
        let up = Input {
            r#type: 1,
            u: InputUnion {
                ki: KeybdInput { w_vk: 0xAD, w_scan: 0, dw_flags: 2, time: 0, dw_extra_info: 0 },
            },
        };
        unsafe {
            SendInput(1, &down, std::mem::size_of::<Input>() as i32);
            SendInput(1, &up, std::mem::size_of::<Input>() as i32);
        }
        return Ok("Toggled Windows master mute".into());
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        Err("Master mute toggle supported on Windows and Linux".into())
    }
}

pub fn set_default_audio_endpoint(endpoint_id: &str) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        if endpoint_id.is_empty() || !endpoint_id.chars().all(|c| c.is_ascii_digit()) {
            return Err("Invalid PipeWire sink ID".into());
        }
        let status = std::process::Command::new("wpctl")
            .args(["set-default", endpoint_id])
            .status()
            .map_err(|e| format!("wpctl failed: {}", e))?;
        if status.success() {
            return Ok(format!("Switched default audio output to sink {}", endpoint_id));
        }
        return Err("wpctl failed to switch sink".into());
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = endpoint_id;
        Err("Instant output switching uses PipeWire (wpctl) on Linux".into())
    }
}
