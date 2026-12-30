# AGENTS.md — Contributing to Hand Compiled Catalog with AI Tools

This guide is for AI coding agents (Claude Code, Codex, Cursor, Antigravity, Copilot, etc.) and developers using AI tools to add or update **playable game ports**, **CLI recompilers**, and **cross-distro dependencies** in `no5tyle/hand-compiled-catalog`.

---

## Repository Map

| Path | Role | Edit directly? |
| :--- | :--- | :---: |
| `ports/<id>.json` | Playable Linux port / recomp recipes | **Yes** |
| `recompilers/<id>.json` | Generic CLI recompiler definitions | **Yes** |
| `dependencies.json` | Central cross-distro capability registry | **Yes** |
| `reports/<port_id>.json` | Community port performance reports | Only real user reports |
| `recompiler-reports/<id>.json` | Community CLI recompiler game reports | Only real user reports |
| `schema/*.schema.json` | JSON Schemas (dependency enums auto-synced) | Only for schema changes |
| `catalog.json`, `scores.json` | Generated indexes | **Never** — run `node scripts/build-catalog.mjs` |
| `README.md` port/recompiler tables | Auto-synced between `CATALOG:*` markers | **Never** — run `node scripts/build-catalog.mjs` |

---

## Non-Negotiable Rules

1. **Zero copyrighted assets or piracy links:** Never commit ROMs, ISOs, BIOS files, encryption keys (`prod.keys`), firmware, or compiled binaries. Only reference official upstream repositories on `github.com`, `gitlab.com`, or `codeberg.org`.
2. **Never fabricate data:** Never invent fake performance reports, unverified `cover_art` URLs, or guessed release asset filenames. Verify upstream repos, release assets, and cover art URLs (`HTTP 200`) before committing.
3. **Never put raw package managers or remote shell pipes in recipes:**
   - Prohibited in `build_steps` / `post_install_commands`: `dnf install`, `pacman -S`, `apt install`, `apt-get install`, `zypper install`, `sudo`, and `curl ... | sh`.
   - Always declare dependencies via capability IDs from `dependencies.json`.
4. **Always use `"$schema"` and folder tokens:**
   - Include `"$schema": "../schema/port.schema.json"` on `ports/*.json` and `"$schema": "../schema/recompiler.schema.json"` on `recompilers/*.json`.
   - In `required_files[].default_dir` and `inputs[].default_dir`, always use canonical tokens (`$ROMS/<console>`, `$BIOS`, `$KEYS`, `$FIRMWARE/<console>`, `$SAVES`, `$MODS`) — never hardcode `/home/deck/...` or `~/...`.
5. **Always rebuild generated files:** Run `node scripts/build-catalog.mjs && node scripts/build-catalog.mjs --check` before finishing.

---

## How to Add a Playable Game Port (`ports/<id>.json`)

### Step 1 — Inspect the Upstream Project
Check the upstream repository first:
1. Check `https://api.github.com/repos/<owner>/<repo>/releases/latest` for official Linux packages (`.zip`, `.tar.gz`, `.AppImage`, or Flatpak bundle).
   - If a Linux release archive/AppImage exists → prefer `strategy: "github_release"`.
   - If an official Flatpak bundle exists → use `strategy: "github_release_flatpak"` and include `"flatpak"` in `dependencies.runtime`.
   - If Linux users must compile from source (e.g. `smm2recomp`) → use `strategy: "build_recipe"`.
2. Read the upstream `README.md`, `CMakeLists.txt`, or `Makefile` to identify:
   - Exact build dependencies (`cmake`, `ninja`, `make`, `clang`, `lld`, `sdl3>=3.2.0`, `vma`, `shaderc`, `python3`, etc.)
   - Exact runtime dependencies (`vulkan`, `sdl2`, `sdl3>=3.2.0`, `opengl`, `system-fonts`, `fuse2`, `flatpak`)
   - Helper tools built from source (`hactool`)
   - Whether low-address mapping (`vm.mmap_min_addr = 0`) is required (common on Switch, Xbox 360, PS3, PS4)
   - Required user-supplied files (ROMs, extracted ExeFS/RomFS folders, `prod.keys`, firmware NCAs, BIOS)

### Step 2 — Check `dependencies.json`
Verify every required capability ID already exists in `dependencies.json`.
- If a capability is missing, add it to `dependencies.json` first (see below) before referencing it in the port JSON.
- Pay special attention to Fedora vs. Arch vs. Debian naming quirks (e.g. Fedora's capitalized `VulkanMemoryAllocator-devel` and `libshaderc_shared.so` → `libshaderc.so` linker shim).

### Step 3 — Verify Cover Art
Find a reliable HTTPS cover art image (prefer Libretro Thumbnails or official publisher CDN) and verify it returns **HTTP 200**:
```bash
curl -sI -L -o /dev/null -w "%{http_code}\n" "<cover_art_url>"
```
If no verified HTTP 200 image is available, set `"cover_art": null`.

### Step 4 — Author `ports/<id>.json`
Use `node scripts/new-entry.mjs port` or create `ports/<id>.json` directly following `schema/port.schema.json`:
- `id` must match the filename (`ports/<id>.json`) and match `^[a-z0-9][a-z0-9-]{1,48}$`.
- Populate `required_files` with at least one entry mapped to `$ROMS/<console>` (plus `$KEYS`, `$FIRMWARE/<console>`, or `$BIOS` when needed).
- For `build_recipe`, reference user files in `build_steps` via `{file:<required_file.id>}` and output path via `{output_dir}`.
- Keep `asset_prompt` populated for the primary asset so older launcher versions remain compatible.

---

## How to Add a Dependency to `dependencies.json`

Every entry in `dependencies.json` must include:
1. `label`: concise display name.
2. `kind`: `"system_package"` or `"source_tool"`.
3. `probe`: at least one real verification probe (`binary`, `pkg_config` + optional `min_version`, `header`, `link_lib`, `fc_match`).
4. For `"system_package"`: exact package names for **all three** distro families: `fedora`, `arch`, `debian`.
5. Optional `shims`: per-distro library symlinks when a distro packages a shared lib under a different soname (e.g. Fedora `libshaderc_shared.so` → `libshaderc.so`).
6. Optional `diagnostic_patterns`: compiler/linker/runtime error substrings so Hand Compiled's Build Console flags missing deps automatically.

> Note: Changes to `dependencies.json` trigger `.github/workflows/verify-deps.yml`, which installs and probes every package and shim inside clean `fedora:42` and `archlinux:latest` containers.

---

## How to Add a CLI Recompiler (`recompilers/<id>.json`)

1. Follow `schema/recompiler.schema.json` (or run `node scripts/new-entry.mjs recompiler`).
2. `install.install_dir` must reside under `~/.local/share/hand-compiled/tools/<id>`.
3. Every `{placeholder}` in `args_template` and `expected_output_binary` must match a declared `inputs[].key`.
4. `dependencies.build` must include `"git"` plus the matching toolchain (`"cmake"` for `git_cmake`, `"rust"` for `git_cargo`, `"python3"` for `git_python`).
5. Set `default_dir` on file/directory inputs (other than `output_dir`) to `$ROMS/<console>`, `$BIOS`, `$KEYS`, or `$FIRMWARE/<console>`.

---

## Required Verification Before Opening a PR

### 1. Automated Catalog & Script Checks
Run all checks from the repo root and make sure every command exits `0`:

```bash
node scripts/build-catalog.mjs
node scripts/build-catalog.mjs --check
node scripts/verify-deps-container.mjs --self-test
node scripts/ingest-issue-report.mjs --self-test
node scripts/new-entry.mjs --self-test
```

Confirm `git status` includes the updated `catalog.json`, `schema/*.schema.json` (if dependencies changed), and `README.md` alongside your new entry file.

### 2. Handheld Verification Evidence (Required for New Ports)
Every PR adding a playable port **must** include proof from a real Linux handheld (Steam Deck, ROG Ally, Legion Go, etc.):
- **Exported build/launch log (`.log`):** Run the install/recomp inside Hand Compiled and click **Export PR Log** (or enable **Auto-save logs**) in the **Build Console** — saved to `~/HandCompiled/logs/` with home paths and key/token material automatically redacted — and attach it to the PR.
- **Screenshot(s) of the game running** on the handheld, embedded directly in the PR description.
- **Hardware & Linux distro** used during testing (e.g., `Steam Deck OLED / SteamOS`, `ROG Ally / Bazzite`, `Steam Deck LCD / CachyOS`).

> If you are an AI agent preparing a PR on a workstation without a handheld attached, clearly mark the PR as **Draft** and instruct the human contributor to run the port on their handheld, export the `.log` file from Hand Compiled, and attach both the log and running-game screenshot(s) before requesting review.
