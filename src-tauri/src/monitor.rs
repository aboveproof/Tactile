//! Cross-platform hardware telemetry dashboard backend (CPU, RAM, temperatures, uptime, live processes).

use serde::Serialize;
use std::collections::BTreeSet;
use std::sync::{Mutex, OnceLock};
use sysinfo::{
    Components, CpuRefreshKind, MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate,
    RefreshKind, System,
};

#[derive(Debug, Clone, Serialize)]
pub struct TempSensor {
    pub label: String,
    pub celsius: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProcessMetric {
    pub pid: u32,
    pub name: String,
    pub cpu_percent: f32,
    pub memory_mb: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct GpuTelemetry {
    pub name: String,
    pub utilization_percent: Option<f32>,
    pub vram_used_mb: Option<f32>,
    pub vram_total_mb: Option<f32>,
    pub temp_celsius: Option<f32>,
    pub fan_percent: Option<u8>,
    pub power_watts: Option<f32>,
    pub backend: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct SystemTelemetry {
    pub cpu_brand: String,
    pub cpu_usage: f32,
    pub core_usages: Vec<f32>,
    pub ram_used_gb: f32,
    pub ram_total_gb: f32,
    pub ram_percent: f32,
    pub uptime_seconds: u64,
    pub os_label: String,
    pub sensors: Vec<TempSensor>,
    pub top_processes: Vec<ProcessMetric>,
    pub gpu: Option<GpuTelemetry>,
}

static SYS_STATE: OnceLock<Mutex<System>> = OnceLock::new();

fn get_system() -> &'static Mutex<System> {
    SYS_STATE.get_or_init(|| {
        let mut sys = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::everything())
                .with_processes(ProcessRefreshKind::nothing().with_cpu().with_memory()),
        );
        std::thread::sleep(std::time::Duration::from_millis(120));
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        sys.refresh_processes(ProcessesToUpdate::All, true);
        Mutex::new(sys)
    })
}

pub fn read_system_telemetry() -> SystemTelemetry {
    let mutex = get_system();

    let (
        cpu_brand,
        core_usages,
        cpu_usage,
        ram_total_gb,
        ram_used_gb,
        ram_percent,
        top_processes,
    ) = {
        let mut sys = mutex.lock().unwrap_or_else(|e| e.into_inner());
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        sys.refresh_processes(ProcessesToUpdate::All, true);

        let brand = sys
            .cpus()
            .first()
            .map(|c| c.brand().trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "System CPU".into());

        let cores: Vec<f32> = sys
            .cpus()
            .iter()
            .map(|c| (c.cpu_usage() * 10.0).round() / 10.0)
            .collect();

        let core_count = cores.len().max(1) as f32;
        let avg = if cores.is_empty() {
            0.0
        } else {
            let sum: f32 = cores.iter().sum();
            ((sum / core_count) * 10.0).round() / 10.0
        };

        let total_mem = sys.total_memory() as f64;
        let used_mem = sys.used_memory() as f64;
        let total_gb = ((total_mem / 1_073_741_824.0) * 10.0).round() as f32 / 10.0;
        let used_gb = ((used_mem / 1_073_741_824.0) * 10.0).round() as f32 / 10.0;
        let pct = if total_mem > 0.0 {
            (((used_mem / total_mem) * 1000.0).round() / 10.0) as f32
        } else {
            0.0
        };

        let mut procs: Vec<ProcessMetric> = sys
            .processes()
            .iter()
            .filter_map(|(pid, p)| {
                let name = p.name().to_string_lossy().trim().to_string();
                let lower = name.to_lowercase();
                if name.is_empty()
                    || lower == "system idle process"
                    || lower == "idle"
                    || lower == "memory compression"
                {
                    return None;
                }
                let cpu = ((p.cpu_usage() / core_count) * 10.0).round() / 10.0;
                let mem_mb = ((p.memory() as f64 / 1_048_576.0) * 10.0).round() as f32 / 10.0;
                Some(ProcessMetric {
                    pid: pid.as_u32(),
                    name,
                    cpu_percent: cpu.clamp(0.0, 100.0),
                    memory_mb: mem_mb,
                })
            })
            .collect();

        procs.sort_by(|a, b| {
            b.cpu_percent
                .partial_cmp(&a.cpu_percent)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then_with(|| {
                    b.memory_mb
                        .partial_cmp(&a.memory_mb)
                        .unwrap_or(std::cmp::Ordering::Equal)
                })
        });
        procs.truncate(8);

        (brand, cores, avg, total_gb, used_gb, pct, procs)
    };

    let components = Components::new_with_refreshed_list();
    let mut sensors: Vec<TempSensor> = components
        .iter()
        .filter_map(|c| {
            let t = c.temperature()?;
            if t > 0.0 && t < 130.0 {
                Some(TempSensor {
                    label: c.label().trim().to_string(),
                    celsius: (t * 10.0).round() / 10.0,
                })
            } else {
                None
            }
        })
        .take(12)
        .collect();
    sensors.sort_by(|a, b| a.label.cmp(&b.label));

    let os_label = System::long_os_version().unwrap_or_else(|| std::env::consts::OS.to_string());
    let gpu = read_gpu_telemetry();

    SystemTelemetry {
        cpu_brand,
        cpu_usage,
        core_usages,
        ram_used_gb,
        ram_total_gb,
        ram_percent,
        uptime_seconds: System::uptime(),
        os_label,
        sensors,
        top_processes,
        gpu,
    }
}

fn parse_opt_f32(raw: &str) -> Option<f32> {
    let s = raw.trim();
    if s.is_empty() || s.eq_ignore_ascii_case("[N/A]") || s.eq_ignore_ascii_case("N/A") {
        return None;
    }
    s.parse::<f32>().ok().filter(|v| v.is_finite())
}

fn read_gpu_telemetry() -> Option<GpuTelemetry> {
    // 1. NVIDIA nvidia-smi (Windows & Linux)
    let mut cmd = std::process::Command::new("nvidia-smi");
    cmd.args([
        "--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,fan.speed,power.draw",
        "--format=csv,noheader,nounits",
    ]);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            let line = String::from_utf8_lossy(&out.stdout)
                .lines()
                .next()
                .unwrap_or("")
                .trim()
                .to_string();
            let cols: Vec<&str> = line.split(',').collect();
            if cols.len() >= 7 {
                return Some(GpuTelemetry {
                    name: cols[0].trim().to_string(),
                    utilization_percent: parse_opt_f32(cols[1]),
                    vram_used_mb: parse_opt_f32(cols[2]),
                    vram_total_mb: parse_opt_f32(cols[3]),
                    temp_celsius: parse_opt_f32(cols[4]),
                    fan_percent: parse_opt_f32(cols[5]).map(|v| v.round().clamp(0.0, 100.0) as u8),
                    power_watts: parse_opt_f32(cols[6]),
                    backend: "nvidia-smi".into(),
                });
            }
        }
    }

    // 2. Linux AMD/Intel sysfs DRM hwmon
    #[cfg(target_os = "linux")]
    {
        if let Ok(entries) = std::fs::read_dir("/sys/class/drm") {
            for entry in entries.flatten() {
                let fname = entry.file_name().to_string_lossy().to_string();
                if !fname.starts_with("card") || fname.contains('-') {
                    continue;
                }
                let dev = entry.path().join("device");
                let busy = std::fs::read_to_string(dev.join("gpu_busy_percent"))
                    .ok()
                    .and_then(|s| s.trim().parse::<f32>().ok());
                let vram_used = std::fs::read_to_string(dev.join("mem_info_vram_used"))
                    .ok()
                    .and_then(|s| s.trim().parse::<f64>().ok())
                    .map(|b| (b / 1_048_576.0).round() as f32);
                let vram_total = std::fs::read_to_string(dev.join("mem_info_vram_total"))
                    .ok()
                    .and_then(|s| s.trim().parse::<f64>().ok())
                    .map(|b| (b / 1_048_576.0).round() as f32);
                let mut temp = None;
                let mut fan = None;
                if let Ok(hwmons) = std::fs::read_dir(dev.join("hwmon")) {
                    if let Some(hm) = hwmons.flatten().next() {
                        temp = std::fs::read_to_string(hm.path().join("temp1_input"))
                            .ok()
                            .and_then(|s| s.trim().parse::<f32>().ok())
                            .map(|mc| (mc / 1000.0 * 10.0).round() / 10.0);
                        fan = std::fs::read_to_string(hm.path().join("pwm1"))
                            .ok()
                            .and_then(|s| s.trim().parse::<f32>().ok())
                            .map(|p| ((p / 255.0) * 100.0).round().clamp(0.0, 100.0) as u8);
                    }
                }
                if busy.is_some() || temp.is_some() || vram_total.is_some() {
                    return Some(GpuTelemetry {
                        name: format!("Linux DRM GPU ({})", fname),
                        utilization_percent: busy,
                        vram_used_mb: vram_used,
                        vram_total_mb: vram_total,
                        temp_celsius: temp,
                        fan_percent: fan,
                        power_watts: None,
                        backend: "linux-drm".into(),
                    });
                }
            }
        }
    }

    None
}

/// Lists deduplicated currently-running user application executable names for 1-click profile binding.
pub fn list_running_apps() -> Vec<String> {
    let mutex = get_system();
    let mut sys = mutex.lock().unwrap_or_else(|e| e.into_inner());
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let ignore = [
        "system",
        "system idle process",
        "registry",
        "smss.exe",
        "csrss.exe",
        "wininit.exe",
        "services.exe",
        "lsass.exe",
        "svchost.exe",
        "fontdrvhost.exe",
        "dwm.exe",
        "conhost.exe",
        "sihost.exe",
        "taskhostw.exe",
        "ctfmon.exe",
        "runtimebroker.exe",
        "searchhost.exe",
        "memory compression",
        "tactile.exe",
        "tactile",
    ];

    let mut names = BTreeSet::new();
    for p in sys.processes().values() {
        let name = p.name().to_string_lossy().trim().to_string();
        if name.is_empty() || name.len() > 80 {
            continue;
        }
        let lower = name.to_lowercase();
        if ignore.contains(&lower.as_str()) {
            continue;
        }
        // Keep processes using at least 20 MB RAM so system micro-daemons don't clutter the picker
        if p.memory() >= 20 * 1_048_576 {
            names.insert(name);
        }
    }
    names.into_iter().take(64).collect()
}
