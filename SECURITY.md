# Security Policy

## Supported Versions

Tactile is in active pre-1.0 beta. Security fixes ship on the latest `v0.x` beta release.

| Version | Supported |
| :--- | :--- |
| Latest `v0.2.x` (Beta) | Yes |
| Older `v0.1.x` | No |

## Reporting a Vulnerability

Do not open a public GitHub issue for security vulnerabilities. Report them privately through [GitHub Security Advisories](https://github.com/aboveproof/Tactile/security/advisories/new).

Include:
- Tactile version and OS.
- Affected file or IPC command.
- Reproduction steps or proof of concept.

## Scope

Security reports cover:
- Command injection or path traversal in the auto-updater, Linux CLI helpers (`ratbagctl`, `easyeffects`, `hyprctl`, `xdotool`), or autostart writers.
- SSRF or untrusted network access in the OpenRGB TCP bridge or GitHub Gist sync.
- Privilege escalation across Tauri window capabilities (`main` vs `tray-popup`).
- Local secret exposure (such as GitHub tokens or private Gist IDs).
