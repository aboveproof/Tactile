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
pub struct AppAudioSession {
    pub id: String,
    pub pid: u32,
    pub name: String,
    pub volume_percent: u8,
    pub muted: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioMixerState {
    pub volume_percent: Option<u8>,
    pub muted: bool,
    pub endpoints: Vec<AudioEndpoint>,
    pub app_sessions: Vec<AppAudioSession>,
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
        app_sessions: list_linux_app_sessions(),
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
            app_sessions: list_windows_app_sessions(),
            backend: "windows-core-audio".into(),
        };
    }

    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        AudioMixerState {
            volume_percent: None,
            muted: false,
            endpoints: Vec::new(),
            app_sessions: Vec::new(),
            backend: std::env::consts::OS.into(),
        }
    }
}

#[cfg(target_os = "windows")]
const WIN_WASAPI_SESSIONS_CS: &str = r#"
using System;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class TactileSessions {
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
  [Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionManager2 {
    int NotImpl1();
    int NotImpl2();
    int GetSessionEnumerator(out IAudioSessionEnumerator SessionEnum);
  }
  [Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionEnumerator {
    int GetCount(out int SessionCount);
    int GetSession(int SessionCount, out IAudioSessionControl2 Session);
  }
  [Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionControl2 {
    int NotImpl0();
    int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
    int NotImpl2(); int NotImpl3(); int NotImpl4(); int NotImpl5(); int NotImpl6(); int NotImpl7(); int NotImpl8();
    int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
    int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
    int GetProcessId(out uint pRetVal);
  }
  [Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISimpleAudioVolume {
    int SetMasterVolume(float fLevel, ref Guid EventContext);
    int GetMasterVolume(out float pfLevel);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid EventContext);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
  }
  static IAudioSessionEnumerator GetEnum() {
    var e = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
    IMMDevice dev;
    Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    var iid = typeof(IAudioSessionManager2).GUID;
    object o;
    Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out o));
    var mgr = (IAudioSessionManager2)o;
    IAudioSessionEnumerator en;
    Marshal.ThrowExceptionForHR(mgr.GetSessionEnumerator(out en));
    return en;
  }
  public static string List() {
    var en = GetEnum();
    int count; en.GetCount(out count);
    var seen = new HashSet<uint>();
    var lines = new List<string>();
    for (int i = 0; i < count; i++) {
      IAudioSessionControl2 ctl;
      if (en.GetSession(i, out ctl) != 0 || ctl == null) continue;
      uint pid; ctl.GetProcessId(out pid);
      if (pid == 0 || seen.Contains(pid)) continue;
      seen.Add(pid);
      string name = "";
      try { name = Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
      var vol = (ISimpleAudioVolume)ctl;
      float lvl; bool m;
      vol.GetMasterVolume(out lvl);
      vol.GetMute(out m);
      lines.Add(pid.ToString() + "|" + name + "|" + ((int)Math.Round(lvl * 100.0f)).ToString() + "|" + (m ? "1" : "0"));
    }
    return string.Join("\n", lines);
  }
  public static void SetApp(uint targetPid, int pct, int muteFlag) {
    var en = GetEnum();
    int count; en.GetCount(out count);
    Guid g = Guid.Empty;
    for (int i = 0; i < count; i++) {
      IAudioSessionControl2 ctl;
      if (en.GetSession(i, out ctl) != 0 || ctl == null) continue;
      uint pid; ctl.GetProcessId(out pid);
      if (pid != targetPid) continue;
      var vol = (ISimpleAudioVolume)ctl;
      if (pct >= 0) vol.SetMasterVolume(Math.Max(0, Math.Min(100, pct)) / 100.0f, ref g);
      if (muteFlag >= 0) vol.SetMute(muteFlag == 1, ref g);
    }
  }
}
"#;

#[cfg(target_os = "windows")]
fn list_windows_app_sessions() -> Vec<AppAudioSession> {
    let script = format!(
        "Add-Type -TypeDefinition @'\n{}\n'@ -ErrorAction SilentlyContinue; try {{ [TactileSessions]::List() }} catch {{}}",
        WIN_WASAPI_SESSIONS_CS
    );
    let mut sessions = Vec::new();
    if let Ok(out) = run_windows_ps(&script) {
        for line in out.lines() {
            let parts: Vec<&str> = line.trim().split('|').collect();
            if parts.len() == 4 {
                if let (Ok(pid), Ok(vol)) = (parts[0].parse::<u32>(), parts[2].parse::<u8>()) {
                    let name = parts[1].trim().to_string();
                    if !name.is_empty() {
                        sessions.push(AppAudioSession {
                            id: pid.to_string(),
                            pid,
                            name,
                            volume_percent: vol.min(100),
                            muted: parts[3].trim() == "1",
                        });
                    }
                }
            }
        }
    }
    sessions.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    sessions
}

#[cfg(target_os = "linux")]
fn list_linux_app_sessions() -> Vec<AppAudioSession> {
    use std::process::Command;
    let mut sessions = Vec::new();
    let Ok(out) = Command::new("pactl").args(["list", "sink-inputs"]).output() else {
        return sessions;
    };
    if !out.status.success() {
        return sessions;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut cur_id = String::new();
    let mut cur_vol: u8 = 100;
    let mut cur_mute = false;
    let mut cur_name = String::new();
    let mut cur_pid: u32 = 0;

    let flush = |sessions: &mut Vec<AppAudioSession>, id: &str, pid: u32, name: &str, vol: u8, muted: bool| {
        if !id.is_empty() && !name.is_empty() {
            sessions.push(AppAudioSession {
                id: id.to_string(),
                pid,
                name: name.to_string(),
                volume_percent: vol.min(100),
                muted,
            });
        }
    };

    for line in text.lines() {
        let t = line.trim();
        if let Some(rest) = t.strip_prefix("Sink Input #") {
            flush(&mut sessions, &cur_id, cur_pid, &cur_name, cur_vol, cur_mute);
            cur_id = rest.trim().to_string();
            cur_vol = 100;
            cur_mute = false;
            cur_name.clear();
            cur_pid = 0;
        } else if let Some(rest) = t.strip_prefix("Mute:") {
            cur_mute = rest.trim().eq_ignore_ascii_case("yes");
        } else if t.starts_with("Volume:") {
            if let Some(pct_part) = t.split('/').nth(1) {
                if let Ok(v) = pct_part.trim().trim_end_matches('%').trim().parse::<u8>() {
                    cur_vol = v.min(100);
                }
            }
        } else if let Some(rest) = t.strip_prefix("application.name = ") {
            cur_name = rest.trim().trim_matches('"').to_string();
        } else if let Some(rest) = t.strip_prefix("application.process.id = ") {
            cur_pid = rest.trim().trim_matches('"').parse::<u32>().unwrap_or(0);
        }
    }
    flush(&mut sessions, &cur_id, cur_pid, &cur_name, cur_vol, cur_mute);
    sessions
}

pub fn set_app_audio_volume(session_id: &str, percent: u8) -> Result<String, String> {
    let clamped = percent.min(100);
    #[cfg(target_os = "windows")]
    {
        let pid = session_id
            .parse::<u32>()
            .map_err(|_| "Invalid Windows audio session PID".to_string())?;
        let script = format!(
            "Add-Type -TypeDefinition @'\n{}\n'@ -ErrorAction SilentlyContinue; [TactileSessions]::SetApp({}, {}, -1)",
            WIN_WASAPI_SESSIONS_CS, pid, clamped
        );
        run_windows_ps(&script)?;
        return Ok(format!("App volume set to {}%", clamped));
    }
    #[cfg(target_os = "linux")]
    {
        if session_id.is_empty() || !session_id.chars().all(|c| c.is_ascii_digit()) {
            return Err("Invalid sink-input ID".into());
        }
        let status = std::process::Command::new("pactl")
            .args(["set-sink-input-volume", session_id, &format!("{}%", clamped)])
            .status()
            .map_err(|e| format!("pactl failed: {}", e))?;
        if status.success() {
            return Ok(format!("App volume set to {}%", clamped));
        }
        return Err("pactl rejected app volume update".into());
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        let _ = (session_id, clamped);
        Err("Per-app audio mixer is supported on Windows and Linux".into())
    }
}

pub fn set_app_audio_mute(session_id: &str, muted: bool) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let pid = session_id
            .parse::<u32>()
            .map_err(|_| "Invalid Windows audio session PID".to_string())?;
        let flag = if muted { 1 } else { 0 };
        let script = format!(
            "Add-Type -TypeDefinition @'\n{}\n'@ -ErrorAction SilentlyContinue; [TactileSessions]::SetApp({}, -1, {})",
            WIN_WASAPI_SESSIONS_CS, pid, flag
        );
        run_windows_ps(&script)?;
        return Ok(if muted { "App muted".into() } else { "App unmuted".into() });
    }
    #[cfg(target_os = "linux")]
    {
        if session_id.is_empty() || !session_id.chars().all(|c| c.is_ascii_digit()) {
            return Err("Invalid sink-input ID".into());
        }
        let status = std::process::Command::new("pactl")
            .args(["set-sink-input-mute", session_id, if muted { "1" } else { "0" }])
            .status()
            .map_err(|e| format!("pactl failed: {}", e))?;
        if status.success() {
            return Ok(if muted { "App muted".into() } else { "App unmuted".into() });
        }
        return Err("pactl rejected app mute update".into());
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        let _ = (session_id, muted);
        Err("Per-app audio mixer is supported on Windows and Linux".into())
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
