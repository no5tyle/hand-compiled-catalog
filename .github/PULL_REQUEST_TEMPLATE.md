## Summary
<!-- Describe the port, recompiler, dependency, or performance report change. -->

## Handheld Verification Evidence (Required for New Ports)
> Every new playable port PR must verify that the port installs and runs on at least one Linux handheld.

- **Handheld Tested:** <!-- e.g. Steam Deck OLED / Steam Deck LCD / ROG Ally / Legion Go -->
- **Linux OS / Distro:** <!-- e.g. Bazzite / SteamOS / CachyOS -->
- **Build / Launch Log Attached:** <!-- Export via Hand Compiled Console -> "Export PR Log" (saved in ~/HandCompiled/logs/) and attach the .log file here -->
- **Running Game Screenshot(s):** <!-- Drag and drop at least one screenshot of the game running on the handheld below -->

## Dependency & Catalog Checklist
- [ ] Tested on at least one Linux handheld with attached `.log` file and running-game screenshot(s).
- [ ] All build, runtime, and helper-tool dependencies are declared in the entry's `dependencies` object (`build`, `runtime`, `tools`).
- [ ] Every port declares `required_files` using standard folder tokens (`$ROMS/<platform>`, `$BIOS`, `$KEYS`, `$FIRMWARE`, `$SAVES`, `$MODS`) rather than hardcoded home paths.
- [ ] Every capability ID referenced exists in [`dependencies.json`](dependencies.json) (no raw `dnf`/`pacman`/`apt`/`sudo` calls inside `build_steps` or `post_install_commands`).
- [ ] Entry includes `"$schema"` and passes `node scripts/build-catalog.mjs --check` with updated `catalog.json` / `README.md`.
- [ ] No copyrighted ROMs, BIOS files, encryption keys, firmware, or compiled binaries are included.
