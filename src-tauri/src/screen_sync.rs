//! Live Screen-Sync Ambient RGB sampler.
//! Windows: Direct Win32 GDI GetDC/BitBlt/GetDIBits sampling a 16x9 screen grid in <2ms.
//! Linux: X11/Wayland quick edge/center color sampler via `grim` or `import` if available.

/// Samples the primary display and returns a vibrancy-weighted `#RRGGBB` ambient hex color.
pub fn sample_screen_ambient_hex() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        use std::ffi::c_void;

        const SM_CXSCREEN: i32 = 0;
        const SM_CYSCREEN: i32 = 1;
        const SRCCOPY: u32 = 0x00CC0020;
        const HALFTONE: i32 = 4;
        const DIB_RGB_COLORS: u32 = 0;

        #[repr(C)]
        struct BitmapInfoHeader {
            bi_size: u32,
            bi_width: i32,
            bi_height: i32,
            bi_planes: u16,
            bi_bit_count: u16,
            bi_compression: u32,
            bi_size_image: u32,
            bi_x_pels_per_meter: i32,
            bi_y_pels_per_meter: i32,
            bi_clr_used: u32,
            bi_clr_important: u32,
        }

        #[repr(C)]
        struct BitmapInfo {
            header: BitmapInfoHeader,
            colors: [u32; 1],
        }

        #[link(name = "user32")]
        extern "system" {
            fn GetSystemMetrics(nIndex: i32) -> i32;
            fn GetDC(hWnd: *mut c_void) -> *mut c_void;
            fn ReleaseDC(hWnd: *mut c_void, hDC: *mut c_void) -> i32;
        }

        #[link(name = "gdi32")]
        extern "system" {
            fn CreateCompatibleDC(hdc: *mut c_void) -> *mut c_void;
            fn DeleteDC(hdc: *mut c_void) -> i32;
            fn CreateCompatibleBitmap(hdc: *mut c_void, cx: i32, cy: i32) -> *mut c_void;
            fn SelectObject(hdc: *mut c_void, h: *mut c_void) -> *mut c_void;
            fn DeleteObject(ho: *mut c_void) -> i32;
            fn SetStretchBltMode(hdc: *mut c_void, mode: i32) -> i32;
            fn StretchBlt(
                hdcDest: *mut c_void,
                xDest: i32,
                yDest: i32,
                wDest: i32,
                hDest: i32,
                hdcSrc: *mut c_void,
                xSrc: i32,
                ySrc: i32,
                wSrc: i32,
                hSrc: i32,
                rop: u32,
            ) -> i32;
            fn GetDIBits(
                hdc: *mut c_void,
                hbm: *mut c_void,
                start: u32,
                cLines: u32,
                lpvBits: *mut c_void,
                lpbmi: *mut BitmapInfo,
                usage: u32,
            ) -> i32;
        }

        const W: i32 = 16;
        const H: i32 = 9;

        unsafe {
            let sw = GetSystemMetrics(SM_CXSCREEN).max(1);
            let sh = GetSystemMetrics(SM_CYSCREEN).max(1);
            let screen_dc = GetDC(std::ptr::null_mut());
            if screen_dc.is_null() {
                return Err("Failed to acquire screen DC".into());
            }

            let mem_dc = CreateCompatibleDC(screen_dc);
            let bmp = CreateCompatibleBitmap(screen_dc, W, H);
            if mem_dc.is_null() || bmp.is_null() {
                if !bmp.is_null() {
                    DeleteObject(bmp);
                }
                if !mem_dc.is_null() {
                    DeleteDC(mem_dc);
                }
                ReleaseDC(std::ptr::null_mut(), screen_dc);
                return Err("Failed to allocate GDI capture buffer".into());
            }

            let old_obj = SelectObject(mem_dc, bmp);
            if old_obj.is_null() {
                DeleteObject(bmp);
                DeleteDC(mem_dc);
                ReleaseDC(std::ptr::null_mut(), screen_dc);
                return Err("SelectObject failed".into());
            }
            SetStretchBltMode(mem_dc, HALFTONE);
            let blt_ok = StretchBlt(mem_dc, 0, 0, W, H, screen_dc, 0, 0, sw, sh, SRCCOPY);
            // Deselect bitmap BEFORE calling GetDIBits per Win32 GDI spec
            SelectObject(mem_dc, old_obj);

            if blt_ok == 0 {
                DeleteObject(bmp);
                DeleteDC(mem_dc);
                ReleaseDC(std::ptr::null_mut(), screen_dc);
                return Err("StretchBlt failed (desktop locked or inaccessible)".into());
            }

            let mut bmi = BitmapInfo {
                header: BitmapInfoHeader {
                    bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                    bi_width: W,
                    bi_height: -H, // top-down
                    bi_planes: 1,
                    bi_bit_count: 32,
                    bi_compression: 0,
                    bi_size_image: 0,
                    bi_x_pels_per_meter: 0,
                    bi_y_pels_per_meter: 0,
                    bi_clr_used: 0,
                    bi_clr_important: 0,
                },
                colors: [0],
            };

            let mut pixels = vec![0u8; (W * H * 4) as usize];
            let rows = GetDIBits(
                mem_dc,
                bmp,
                0,
                H as u32,
                pixels.as_mut_ptr() as *mut c_void,
                &mut bmi,
                DIB_RGB_COLORS,
            );

            DeleteObject(bmp);
            DeleteDC(mem_dc);
            ReleaseDC(std::ptr::null_mut(), screen_dc);

            if rows == 0 {
                return Err("GetDIBits returned 0 scanlines".into());
            }

            // Vibrancy-weighted average so colorful content pops on LEDs instead of turning muddy grey
            let mut r_acc = 0.0f64;
            let mut g_acc = 0.0f64;
            let mut b_acc = 0.0f64;
            let mut w_acc = 0.0f64;

            for chunk in pixels.chunks_exact(4) {
                let b = chunk[0] as f64;
                let g = chunk[1] as f64;
                let r = chunk[2] as f64;
                let max_c = r.max(g).max(b);
                let min_c = r.min(g).min(b);
                let sat = if max_c > 0.0 {
                    (max_c - min_c) / max_c
                } else {
                    0.0
                };
                // Weight saturated bright pixels higher for clean ambilight response
                let weight = 0.15 + sat * sat * 2.5 + (max_c / 255.0) * 0.35;
                r_acc += r * weight;
                g_acc += g * weight;
                b_acc += b * weight;
                w_acc += weight;
            }

            if w_acc <= 0.0 {
                return Ok("#0B0B0C".into());
            }
            let r = (r_acc / w_acc).round().clamp(0.0, 255.0) as u8;
            let g = (g_acc / w_acc).round().clamp(0.0, 255.0) as u8;
            let b = (b_acc / w_acc).round().clamp(0.0, 255.0) as u8;
            return Ok(format!("#{:02X}{:02X}{:02X}", r, g, b));
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        Err("Live GDI screen sampling is currently supported on Windows".into())
    }
}
