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
    }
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
