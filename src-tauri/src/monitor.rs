//! Cross-platform hardware telemetry dashboard backend (CPU, RAM, temperatures, uptime).

use serde::Serialize;
use sysinfo::{Components, System};

#[derive(Debug, Clone, Serialize)]
pub struct TempSensor {
    pub label: String,
    pub celsius: f32,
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
}

pub fn read_system_telemetry() -> SystemTelemetry {
    let mut sys = System::new_all();
    // Brief sample interval so CPU usage reflects real live load
    std::thread::sleep(std::time::Duration::from_millis(120));
    sys.refresh_cpu_usage();
    sys.refresh_memory();

    let cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "System CPU".into());

    let core_usages: Vec<f32> = sys
        .cpus()
        .iter()
        .map(|c| (c.cpu_usage() * 10.0).round() / 10.0)
        .collect();

    let cpu_usage = if core_usages.is_empty() {
        0.0
    } else {
        let sum: f32 = core_usages.iter().sum();
        ((sum / core_usages.len() as f32) * 10.0).round() / 10.0
    };

    let total_mem = sys.total_memory() as f64;
    let used_mem = sys.used_memory() as f64;
    let ram_total_gb = ((total_mem / 1_073_741_824.0) * 10.0).round() as f32 / 10.0;
    let ram_used_gb = ((used_mem / 1_073_741_824.0) * 10.0).round() as f32 / 10.0;
    let ram_percent = if total_mem > 0.0 {
        (((used_mem / total_mem) * 1000.0).round() / 10.0) as f32
    } else {
        0.0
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

    let os_label = System::long_os_version()
        .unwrap_or_else(|| std::env::consts::OS.to_string());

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
    }
}
