//! Cross-platform OS pointer settings (Enhance Pointer Precision / Acceleration & Pointer Speed).
//! Windows: Direct Win32 SystemParametersInfoW (SPI_GETMOUSE/SPI_SETMOUSE, SPI_GETMOUSESPEED/SPI_SETMOUSESPEED).
//! Linux: GNOME gsettings accel-profile ('flat' vs 'default').

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct OsMouseSettings {
    pub enhance_pointer_precision: bool,
    pub pointer_speed: u32,
    pub supported: bool,
    pub backend: String,
}

pub fn get_os_mouse_settings() -> OsMouseSettings {
    #[cfg(target_os = "windows")]
    {
        use std::ffi::c_void;
        const SPI_GETMOUSE: u32 = 0x0003;
        const SPI_GETMOUSESPEED: u32 = 0x0070;

        #[link(name = "user32")]
        extern "system" {
            fn SystemParametersInfoW(
                uiAction: u32,
                uiParam: u32,
                pvParam: *mut c_void,
                fWinIni: u32,
            ) -> i32;
        }

        let mut params = [0i32; 3];
        let mut speed: u32 = 10;
        let ok_mouse = unsafe {
            SystemParametersInfoW(SPI_GETMOUSE, 0, params.as_mut_ptr() as *mut c_void, 0) != 0
        };
        let ok_speed = unsafe {
            SystemParametersInfoW(
                SPI_GETMOUSESPEED,
                0,
                (&mut speed as *mut u32) as *mut c_void,
                0,
            ) != 0
        };

        return OsMouseSettings {
            enhance_pointer_precision: ok_mouse && params[2] != 0,
            pointer_speed: if ok_speed { speed.clamp(1, 20) } else { 10 },
            supported: ok_mouse || ok_speed,
            backend: "win32-spi".into(),
        };
    }

    #[cfg(target_os = "linux")]
    {
        use std::process::Command;
        if let Ok(out) = Command::new("gsettings")
            .args([
                "get",
                "org.gnome.desktop.peripherals.mouse",
                "accel-profile",
            ])
            .output()
        {
            if out.status.success() {
                let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
                let accel_on = !s.contains("flat");
                return OsMouseSettings {
                    enhance_pointer_precision: accel_on,
                    pointer_speed: 10,
                    supported: true,
                    backend: "gnome-gsettings".into(),
                };
            }
        }
        return OsMouseSettings {
            enhance_pointer_precision: false,
            pointer_speed: 10,
            supported: false,
            backend: "linux-compositor".into(),
        };
    }

    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        OsMouseSettings {
            enhance_pointer_precision: false,
            pointer_speed: 10,
            supported: false,
            backend: std::env::consts::OS.into(),
        }
    }
}

pub fn set_os_mouse_settings(
    enhance_pointer_precision: bool,
    pointer_speed: u32,
) -> Result<OsMouseSettings, String> {
    let clamped_speed = pointer_speed.clamp(1, 20);

    #[cfg(target_os = "windows")]
    {
        use std::ffi::c_void;
        const SPI_SETMOUSE: u32 = 0x0004;
        const SPI_SETMOUSESPEED: u32 = 0x0071;
        const SPIF_UPDATEINIFILE: u32 = 0x01;
        const SPIF_SENDCHANGE: u32 = 0x02;

        #[link(name = "user32")]
        extern "system" {
            fn SystemParametersInfoW(
                uiAction: u32,
                uiParam: u32,
                pvParam: *mut c_void,
                fWinIni: u32,
            ) -> i32;
        }

        let mut params = if enhance_pointer_precision {
            [6i32, 10i32, 1i32]
        } else {
            [0i32, 0i32, 0i32]
        };

        let flags = SPIF_UPDATEINIFILE | SPIF_SENDCHANGE;
        let ok_accel = unsafe {
            SystemParametersInfoW(SPI_SETMOUSE, 0, params.as_mut_ptr() as *mut c_void, flags) != 0
        };
        let ok_speed = unsafe {
            SystemParametersInfoW(
                SPI_SETMOUSESPEED,
                0,
                clamped_speed as usize as *mut c_void,
                flags,
            ) != 0
        };

        if !ok_accel || !ok_speed {
            return Err("Windows rejected SystemParametersInfoW pointer update".into());
        }
        return Ok(get_os_mouse_settings());
    }

    #[cfg(target_os = "linux")]
    {
        use std::process::Command;
        let profile = if enhance_pointer_precision {
            "default"
        } else {
            "flat"
        };
        let status = Command::new("gsettings")
            .args([
                "set",
                "org.gnome.desktop.peripherals.mouse",
                "accel-profile",
                profile,
            ])
            .status()
            .map_err(|e| format!("gsettings failed: {}", e))?;
        if !status.success() {
            return Err("gsettings rejected accel-profile update".into());
        }
        let _ = clamped_speed;
        return Ok(get_os_mouse_settings());
    }

    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        let _ = (enhance_pointer_precision, clamped_speed);
        Err("OS pointer acceleration toggle is supported on Windows and Linux".into())
    }
}
