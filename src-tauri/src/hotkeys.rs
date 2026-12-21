//! System-wide global hotkeys (works inside fullscreen games).
//! Windows: Native Win32 RegisterHotKey + GetMessageW background thread.
//! Default global hotkeys:
//! - Ctrl+Alt+M (ID 1): Toggle Master Audio Mute
//! - Ctrl+Alt+P (ID 2): Cycle Active Tactile Profile
//! - Ctrl+Alt+8 (ID 3): Instant Lock 800 DPI on active Logitech mouse

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct GlobalHotkeyBinding {
    pub id: u32,
    pub shortcut: String,
    pub action: String,
    pub description: String,
    pub active: bool,
}

pub fn list_global_hotkeys() -> Vec<GlobalHotkeyBinding> {
    let supported = cfg!(target_os = "windows");
    vec![
        GlobalHotkeyBinding {
            id: 1,
            shortcut: "Ctrl+Alt+M".into(),
            action: "toggle_mute".into(),
            description: "Toggle system master audio mute".into(),
            active: supported,
        },
        GlobalHotkeyBinding {
            id: 2,
            shortcut: "Ctrl+Alt+P".into(),
            action: "cycle_profile".into(),
            description: "Cycle to the next Tactile profile".into(),
            active: supported,
        },
        GlobalHotkeyBinding {
            id: 3,
            shortcut: "Ctrl+Alt+8".into(),
            action: "lock_800_dpi".into(),
            description: "Lock active Logitech mouse to 800 DPI".into(),
            active: supported,
        },
    ]
}

#[cfg(target_os = "windows")]
pub fn spawn_global_hotkey_listener<F>(on_trigger: F)
where
    F: Fn(u32) + Send + 'static,
{
    std::thread::spawn(move || {
        use std::ffi::c_void;

        const MOD_ALT: u32 = 0x0001;
        const MOD_CONTROL: u32 = 0x0002;
        const MOD_NOREPEAT: u32 = 0x4000;
        const WM_HOTKEY: u32 = 0x0312;

        #[repr(C)]
        struct Point {
            x: i32,
            y: i32,
        }

        #[repr(C)]
        struct Msg {
            hwnd: *mut c_void,
            message: u32,
            w_param: usize,
            l_param: isize,
            time: u32,
            pt: Point,
        }

        #[link(name = "user32")]
        extern "system" {
            fn RegisterHotKey(hWnd: *mut c_void, id: i32, fsModifiers: u32, vk: u32) -> i32;
            fn GetMessageW(
                lpMsg: *mut Msg,
                hWnd: *mut c_void,
                wMsgFilterMin: u32,
                wMsgFilterMax: u32,
            ) -> i32;
        }

        let mods = MOD_CONTROL | MOD_ALT | MOD_NOREPEAT;
        unsafe {
            // 1: Ctrl+Alt+M (0x4D), 2: Ctrl+Alt+P (0x50), 3: Ctrl+Alt+8 (0x38)
            RegisterHotKey(std::ptr::null_mut(), 1, mods, 0x4D);
            RegisterHotKey(std::ptr::null_mut(), 2, mods, 0x50);
            RegisterHotKey(std::ptr::null_mut(), 3, mods, 0x38);

            let mut msg = Msg {
                hwnd: std::ptr::null_mut(),
                message: 0,
                w_param: 0,
                l_param: 0,
                time: 0,
                pt: Point { x: 0, y: 0 },
            };

            while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                if msg.message == WM_HOTKEY {
                    on_trigger(msg.w_param as u32);
                }
            }
        }
    });
}

#[cfg(not(target_os = "windows"))]
pub fn spawn_global_hotkey_listener<F>(_on_trigger: F)
where
    F: Fn(u32) + Send + 'static,
{
}
