//! Lightweight active-window process detection for game/app auto-profile switching.
//! Uses direct OS APIs on Windows (zero subprocess spawns) and Hyprland/X11 tools on Linux.

#[cfg(target_os = "windows")]
pub fn get_active_process_name() -> Option<String> {
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;

    type HWND = *mut std::ffi::c_void;
    type HANDLE = *mut std::ffi::c_void;
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;

    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> HWND;
        fn GetWindowThreadProcessId(hwnd: HWND, lpdwProcessId: *mut u32) -> u32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(dwDesiredAccess: u32, bInheritHandle: i32, dwProcessId: u32) -> HANDLE;
        fn QueryFullProcessImageNameW(
            hProcess: HANDLE,
            dwFlags: u32,
            lpExeName: *mut u16,
            lpdwSize: *mut u32,
        ) -> i32;
        fn CloseHandle(hObject: HANDLE) -> i32;
    }

    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return None;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size);
        CloseHandle(handle);
        if ok == 0 || size == 0 {
            return None;
        }
        let full = OsString::from_wide(&buf[..size as usize]);
        let path = std::path::Path::new(&full);
        path.file_name()
            .and_then(|n| n.to_str())
            .map(|s| s.to_lowercase())
    }
}

#[cfg(target_os = "linux")]
pub fn get_active_process_name() -> Option<String> {
    use std::process::Command;

    // Wayland / Hyprland fast path
    if let Ok(out) = Command::new("hyprctl").args(["activewindow", "-j"]).output() {
        if out.status.success() {
            if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                if let Some(cls) = v.get("class").and_then(|c| c.as_str()) {
                    let clean = cls.trim().to_lowercase();
                    if !clean.is_empty() {
                        return Some(clean);
                    }
                }
            }
        }
    }

    // X11 fallback via xdotool + /proc/<pid>/comm
    if let Ok(out) = Command::new("xdotool")
        .args(["getactivewindow", "getwindowpid"])
        .output()
    {
        if out.status.success() {
            let pid = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if pid.chars().all(|c| c.is_ascii_digit()) && !pid.is_empty() {
                if let Ok(comm) = std::fs::read_to_string(format!("/proc/{}/comm", pid)) {
                    let clean = comm.trim().to_lowercase();
                    if !clean.is_empty() {
                        return Some(clean);
                    }
                }
            }
        }
    }

    None
}

#[cfg(not(any(target_os = "windows", target_os = "linux")))]
pub fn get_active_process_name() -> Option<String> {
    None
}
