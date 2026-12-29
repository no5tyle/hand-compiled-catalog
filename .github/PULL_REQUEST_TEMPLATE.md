## Summary
<!-- Describe the port, recompiler, dependency, or performance report change. -->

## Dependency & Catalog Checklist
- [ ] All build, runtime, and helper-tool dependencies are declared in the entry's `dependencies` object (`build`, `runtime`, `tools`).
- [ ] Every port declares `required_files` using standard folder tokens (`$ROMS/<platform>`, `$BIOS`, `$KEYS`, `$FIRMWARE`, `$SAVES`, `$MODS`) rather than hardcoded home paths.
- [ ] Every capability ID referenced exists in [`dependencies.json`](dependencies.json) (no raw `dnf`/`pacman`/`apt`/`sudo` calls inside `build_steps` or `post_install_commands`).
- [ ] If adding a new dependency to `dependencies.json`, per-distro packages (`fedora`, `arch`, `debian`), a verification `probe`, and any distro shims (e.g. `libshaderc_shared.so`) are included.
- [ ] Ran `node scripts/build-catalog.mjs` and committed the updated `catalog.json` / `scores.json`.
- [ ] No copyrighted ROMs, BIOS files, encryption keys, or compiled binaries are included.
