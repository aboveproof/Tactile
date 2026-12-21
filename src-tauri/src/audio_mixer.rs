//! Cross-platform system audio device listing and live master volume / mute controls.
//! Linux: PipeWire (wpctl).
//! Windows: Core Audio COM (IMMDeviceEnumerator + IAudioEndpointVolume) + PnP audio endpoints.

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

#[cfg(target_os = "windows")]
const WIN_CORE_AUDIO_CS: &str = r#"
using System;
using System.Runtime.InteropServices;
public class TactileAudio {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
  class MMDeviceEnumerator {}
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
  }
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr pNotify);
    int UnregisterControlChangeNotify(IntPtr pNotify);
    int GetChannelCount(out int pnChannelCount);
    int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
    int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
    int GetMasterVolumeLevel(out float pfLevelDB);
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
    int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
    int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
    int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
  }
  static IAudioEndpointVolume GetVol() {
    var e = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
    IMMDevice dev;
    Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    var iid = typeof(IAudioEndpointVolume).GUID;
    object o;
    Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out o));
    return (IAudioEndpointVolume)o;
  }
  public static string GetState() {
    var v = GetVol();
    float lvl; bool m;
    v.GetMasterVolumeLevelScalar(out lvl);
    v.GetMute(out m);
    return ((int)Math.Round(lvl * 100.0f)).ToString() + "|" + (m ? "1" : "0");
  }
  public static void SetVol(int pct) {
    var v = GetVol();
    Guid g = Guid.Empty;
    float s = Math.Max(0, Math.Min(100, pct)) / 100.0f;
    v.SetMasterVolumeLevelScalar(s, ref g);
  }
  public static bool ToggleMute() {
    var v = GetVol();
    bool m; v.GetMute(out m);
    Guid g = Guid.Empty;
    v.SetMute(!m, ref g);
    return !m;
  }
}
"#;

#[cfg(target_os = "windows")]
fn run_windows_ps(script: &str) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
    let ps = std::path::PathBuf::from(system_root)
        .join("System32")
        .join("WindowsPowerShell")
        .join("v1.0")
        .join("powershell.exe");

    let out = std::process::Command::new(ps)
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("PowerShell audio bridge failed: {}", e))?;

    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if err.is_empty() {
            "Windows Core Audio command failed".into()
        } else {
            err
        })
    }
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
                        if line.trim().is_empty()
                            || line.contains("Sources:")
                            || line.contains("Streams:")
                        {
                            break;
                        }
                        let is_default = line.contains('*');
                        let cleaned = line.replace(['│', '├', '└', '─', '*'], " ");
                        let trimmed = cleaned.trim();
                        if let Some((id_part, rest)) = trimmed.split_once('.') {
                            let id = id_part.trim().to_string();
                            let name = rest.split('[').next().unwrap_or(rest).trim().to_string();
                            if id.chars().all(|c| c.is_ascii_digit())
                                && !id.is_empty()
                                && !name.is_empty()
                            {
                                endpoints.push(AudioEndpoint {
                                    id,
                                    name,
                                    is_default,
                                });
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
        let script = format!(
            "Add-Type -TypeDefinition @'\n{}\n'@ -ErrorAction SilentlyContinue; \
             try {{ Write-Output ('VOL:' + [TactileAudio]::GetState()) }} catch {{}}; \
             Get-CimInstance Win32_SoundDevice | Where-Object {{ $_.Status -eq 'OK' }} | ForEach-Object {{ Write-Output ('DEV:' + $_.Name) }}",
            WIN_CORE_AUDIO_CS
        );

        let mut volume_percent = None;
        let mut muted = false;
        let mut endpoints = Vec::new();

        if let Ok(out) = run_windows_ps(&script) {
            for line in out.lines() {
                let l = line.trim();
                if let Some(rest) = l.strip_prefix("VOL:") {
                    if let Some((pct_s, mute_s)) = rest.split_once('|') {
                        volume_percent = pct_s.trim().parse::<u8>().ok().map(|v| v.min(100));
                        muted = mute_s.trim() == "1";
                    }
                } else if let Some(name) = l.strip_prefix("DEV:") {
                    let clean = name.trim().to_string();
                    if !clean.is_empty() {
                        let idx = endpoints.len();
                        endpoints.push(AudioEndpoint {
                            id: format!("win-{}", idx),
                            name: clean,
                            is_default: idx == 0,
                        });
                    }
                }
            }
        }

        return AudioMixerState {
            volume_percent,
            muted,
            endpoints,
            backend: "windows-core-audio".into(),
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
    #[cfg(target_os = "windows")]
    {
        let script = format!(
            "Add-Type -TypeDefinition @'\n{}\n'@ -ErrorAction SilentlyContinue; [TactileAudio]::SetVol({})",
            WIN_CORE_AUDIO_CS, clamped
        );
        run_windows_ps(&script)?;
        return Ok(format!("Windows master volume set to {}%", clamped));
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        let _ = clamped;
        Err("System volume control is supported on Windows and Linux".into())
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
        let script = format!(
            "Add-Type -TypeDefinition @'\n{}\n'@ -ErrorAction SilentlyContinue; [TactileAudio]::ToggleMute()",
            WIN_CORE_AUDIO_CS
        );
        let res = run_windows_ps(&script)?;
        if res.eq_ignore_ascii_case("true") {
            return Ok("Windows audio muted".into());
        }
        return Ok("Windows audio unmuted".into());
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
            return Ok(format!(
                "Switched default audio output to sink {}",
                endpoint_id
            ));
        }
        return Err("wpctl failed to switch sink".into());
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = endpoint_id;
        Err("Instant output switching uses PipeWire (wpctl) on Linux".into())
    }
}
