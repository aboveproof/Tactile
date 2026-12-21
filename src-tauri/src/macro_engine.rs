//! Cross-platform OS keystroke macro playback engine.
//! Windows: native Win32 SendInput (zero external dependencies).
//! Linux: xdotool / ydotool fallback.

use crate::profiles::MacroStep;
use std::thread;
use std::time::Duration;

#[cfg(target_os = "windows")]
fn code_to_vk(code: &str) -> Option<u16> {
    if let Some(ch) = code.strip_prefix("Key") {
        let b = ch.as_bytes().first().copied()?;
        if b.is_ascii_uppercase() {
            return Some(b as u16);
        }
    }
    if let Some(d) = code.strip_prefix("Digit") {
        let b = d.as_bytes().first().copied()?;
        if b.is_ascii_digit() {
            return Some(b as u16);
        }
    }
    match code {
        "Space" | " " => Some(0x20),
        "Enter" => Some(0x0D),
        "Tab" => Some(0x09),
        "Escape" => Some(0x1B),
        "Backspace" => Some(0x08),
        "Delete" => Some(0x2E),
        "ShiftLeft" | "Shift" => Some(0xA0),
        "ShiftRight" => Some(0xA1),
        "ControlLeft" | "Control" => Some(0xA2),
        "ControlRight" => Some(0xA3),
        "AltLeft" | "Alt" => Some(0xA4),
        "AltRight" => Some(0xA5),
        "ArrowLeft" => Some(0x25),
        "ArrowUp" => Some(0x26),
        "ArrowRight" => Some(0x27),
        "ArrowDown" => Some(0x28),
        "F1" => Some(0x70),
        "F2" => Some(0x71),
        "F3" => Some(0x72),
        "F4" => Some(0x73),
        "F5" => Some(0x74),
        "F6" => Some(0x75),
        "F7" => Some(0x76),
        "F8" => Some(0x77),
        "F9" => Some(0x78),
        "F10" => Some(0x79),
        "F11" => Some(0x7A),
        "F12" => Some(0x7B),
        "Minus" => Some(0xBD),
        "Equal" => Some(0xBB),
        "BracketLeft" => Some(0xDB),
        "BracketRight" => Some(0xDD),
        "Semicolon" => Some(0xBA),
        "Quote" => Some(0xDE),
        "Comma" => Some(0xBC),
        "Period" => Some(0xBE),
        "Slash" => Some(0xBF),
        "Backslash" => Some(0xDC),
        _ => None,
    }
}

#[cfg(target_os = "windows")]
fn send_vk(vk: u16, key_up: bool) {
    const INPUT_KEYBOARD: u32 = 1;
    const KEYEVENTF_KEYUP: u32 = 0x0002;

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

    let inp = Input {
        r#type: INPUT_KEYBOARD,
        u: InputUnion {
            ki: KeybdInput {
                w_vk: vk,
                w_scan: 0,
                dw_flags: if key_up { KEYEVENTF_KEYUP } else { 0 },
                time: 0,
                dw_extra_info: 0,
            },
        },
    };
    unsafe {
        SendInput(1, &inp, std::mem::size_of::<Input>() as i32);
    }
}

pub fn play_macro_steps(steps: Vec<MacroStep>) -> Result<String, String> {
    if steps.is_empty() {
        return Err("Macro has no steps to play".into());
    }
    let count = steps.len().min(128);

    #[cfg(target_os = "windows")]
    {
        thread::spawn(move || {
            for step in steps.into_iter().take(128) {
                if step.delay_ms > 0 {
                    thread::sleep(Duration::from_millis(step.delay_ms.min(2000) as u64));
                }
                if step.kind == "delay" {
                    continue;
                }
                if let Some(vk) = code_to_vk(&step.key) {
                    send_vk(vk, step.kind == "key_up");
                }
            }
        });
        return Ok(format!("Playing {} macro steps via Win32 SendInput", count));
    }

    #[cfg(target_os = "linux")]
    {
        thread::spawn(move || {
            for step in steps.into_iter().take(128) {
                if step.delay_ms > 0 {
                    thread::sleep(Duration::from_millis(step.delay_ms.min(2000) as u64));
                }
                if step.kind == "delay" {
                    continue;
                }
                let action = if step.kind == "key_up" { "keyup" } else { "keydown" };
                let clean: String = step
                    .key
                    .strip_prefix("Key")
                    .or_else(|| step.key.strip_prefix("Digit"))
                    .unwrap_or(&step.key)
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric())
                    .collect();
                if !clean.is_empty() {
                    let _ = std::process::Command::new("xdotool")
                        .args([action, &clean])
                        .status();
                }
            }
        });
        return Ok(format!("Playing {} macro steps via xdotool", count));
    }

    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        let _ = count;
        Err("Live macro playback is supported on Windows and Linux".into())
    }
}
