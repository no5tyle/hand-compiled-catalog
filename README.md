<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-light.png">
  <img alt="Hand Compiled — Community Catalog & Performance DB" src="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-dark.png" width="100%">
</picture>

<br />
<br />

<p>
  <a href="https://github.com/no5tyle/hand-compiled-catalog/actions/workflows/ci.yml">
    <img alt="Catalog Validation CI" src="https://img.shields.io/github/actions/workflow/status/no5tyle/hand-compiled-catalog/ci.yml?branch=main&label=Catalog%20CI&style=flat-square&color=10b981">
  </a>
  <a href="https://no5tyle.github.io/hand-compiled-catalog/">
    <img alt="Compatibility Portal" src="https://img.shields.io/badge/Web%20Portal-Hand%20Compiled%20DB-2563eb?style=flat-square">
  </a>
  <a href="https://discord.gg/7kH6V2SfUG">
    <img alt="Discord Community" src="https://img.shields.io/badge/Discord-Join%20Server-5865F2?style=flat-square">
  </a>
  <img alt="Ports count" src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fno5tyle%2Fhand-compiled-catalog%2Fmain%2Fcatalog.json&query=%24.ports.length&label=Ports&style=flat-square&color=171717">
  <img alt="Recompilers count" src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fno5tyle%2Fhand-compiled-catalog%2Fmain%2Fcatalog.json&query=%24.recompilers.length&label=Recompilers&style=flat-square&color=171717">
  <img alt="Dependencies count" src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fno5tyle%2Fhand-compiled-catalog%2Fmain%2Fcatalog.json&query=%24.counts.dependencies&label=Dependencies&style=flat-square&color=171717">
  <a href="LICENSE">
    <img alt="MIT License" src="https://img.shields.io/badge/License-MIT-525252?style=flat-square">
  </a>
</p>

<p>
  <strong>Community registry of playable game port recipes, generic CLI recompilers, cross-distro dependencies, and hardware/OS performance scores for <a href="https://github.com/no5tyle/hand-compiled">Hand Compiled</a>.</strong><br />
  Browse benchmarks live at <a href="https://no5tyle.github.io/hand-compiled-catalog/"><strong>no5tyle.github.io/hand-compiled-catalog</strong></a> or sync directly inside the launcher.
</p>

</div>

---

<table>
  <tr>
    <td width="50%" align="center">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/screenshots/ports-dark.png">
        <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/screenshots/ports-light.png">
        <img alt="Hand Compiled Playable Ports view" src="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/screenshots/ports-dark.png" width="100%">
      </picture>
      <sub><strong>Playable Ports</strong> synced from <code>ports/*.json</code></sub>
    </td>
    <td width="50%" align="center">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/screenshots/recompilers-dark.png">
        <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/screenshots/recompilers-light.png">
        <img alt="Hand Compiled CLI Recompilers view" src="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/screenshots/recompilers-dark.png" width="100%">
      </picture>
      <sub><strong>CLI Recompilers</strong> with declared dependencies &amp; artwork search</sub>
    </td>
  </tr>
</table>

---

<!-- CATALOG:PORTS:START -->
## Playable Game Ports (`ports/` — 23 Entries)

| Port | Original Game | Console | Linux Delivery | Upstream |
| :--- | :--- | :---: | :--- | :--- |
| **Savage Wind** | The Legend of Zelda: Breath of the Wild | `Switch` | AppImage | [Revivedx/SavageWindRecomp](https://github.com/Revivedx/SavageWindRecomp) |
| **SMM2 Recomp** | Super Mario Maker 2 | `Switch` | Source Build Recipe | [smm2recomp/smm2recomp](https://github.com/smm2recomp/smm2recomp) |
| **DevilutionX** | Diablo & Hellfire | `PS1` | AppImage | [diasurgical/devilutionX](https://github.com/diasurgical/devilutionX) |
| **REDRIVER2** | Driver 2 | `PS1` | Linux Tarball | [OpenDriver2/REDRIVER2](https://github.com/OpenDriver2/REDRIVER2) |
| **Severed Chains** | The Legend of Dragoon | `PS1` | Linux Tarball | [Legend-of-Dragoon-Modding/Severed-Chains](https://github.com/Legend-of-Dragoon-Modding/Severed-Chains) |
| **TRX (Tomb Raider I & II)** | Tomb Raider I & II | `PS1` | Linux Zip | [LostArtefacts/TRX](https://github.com/LostArtefacts/TRX) |
| **OpenGOAL (Jak Trilogy)** | Jak and Daxter / Jak II / Jak 3 | `PS2` | AppImage | [open-goal/launcher](https://github.com/open-goal/launcher) |
| **2Ship2Harkinian** | The Legend of Zelda: Majora's Mask | `N64` | Linux Zip | [HarbourMasters/2ship2harkinian](https://github.com/HarbourMasters/2ship2harkinian) |
| **Banjo: Recompiled** | Banjo-Kazooie | `N64` | Linux Tarball | [BanjoRecomp/BanjoRecomp](https://github.com/BanjoRecomp/BanjoRecomp) |
| **Dinosaur Planet: Recompiled** | Dinosaur Planet | `N64` | AppImage | [DinosaurPlanetRecomp/dino-recomp](https://github.com/DinosaurPlanetRecomp/dino-recomp) |
| **Ghostship** | Super Mario 64 | `N64` | Linux Zip | [HarbourMasters/Ghostship](https://github.com/HarbourMasters/Ghostship) |
| **Goemon 64: Recompiled** | Mystical Ninja Starring Goemon | `N64` | Linux Zip | [klorfmorf/Goemon64Recomp](https://github.com/klorfmorf/Goemon64Recomp) |
| **Mario Kart 64: Recompiled** | Mario Kart 64 | `N64` | Linux Zip | [sonicdcer/MarioKart64Recomp](https://github.com/sonicdcer/MarioKart64Recomp) |
| **Perfect Dark PC Port** | Perfect Dark | `N64` | Linux Tarball | [fgsfdsfgs/perfect_dark](https://github.com/fgsfdsfgs/perfect_dark) |
| **Ship of Harkinian** | The Legend of Zelda: Ocarina of Time | `N64` | AppImage | [HarbourMasters/Shipwright](https://github.com/HarbourMasters/Shipwright) |
| **sm64coopdx** | Super Mario 64 | `N64` | Linux Zip | [coop-deluxe/sm64coopdx](https://github.com/coop-deluxe/sm64coopdx) |
| **SpaghettiKart** | Mario Kart 64 | `N64` | Linux Zip | [HarbourMasters/SpaghettiKart](https://github.com/HarbourMasters/SpaghettiKart) |
| **Star Fox 64: Recompiled** | Star Fox 64 | `N64` | Linux Zip | [sonicdcer/Starfox64Recomp](https://github.com/sonicdcer/Starfox64Recomp) |
| **Starship** | Star Fox 64 | `N64` | Linux Zip | [HarbourMasters/Starship](https://github.com/HarbourMasters/Starship) |
| **Zelda 64: Recompiled** | The Legend of Zelda: Majora's Mask | `N64` | Linux Zip | [Zelda64Recomp/Zelda64Recomp](https://github.com/Zelda64Recomp/Zelda64Recomp) |
| **Unleashed Recompiled** | Sonic Unleashed | `Xbox 360` | Flatpak Bundle | [hedge-dev/UnleashedRecomp](https://github.com/hedge-dev/UnleashedRecomp) |
| **Sonic 3 A.I.R.** | Sonic the Hedgehog 3 & Knuckles | `Multi` | Linux Tarball | [Eukaryot/sonic3air](https://github.com/Eukaryot/sonic3air) |
| **Sonic Mania (RSDKv5)** | Sonic Mania | `Multi` | Linux Zip | [RSDKModding/Sonic-Mania-Decompilation](https://github.com/RSDKModding/Sonic-Mania-Decompilation) |
<!-- CATALOG:PORTS:END -->

---

<!-- CATALOG:RECOMPILERS:START -->
## Generic CLI Recompilers (`recompilers/` — 9 Tools)

| Tool | Console | Install Method | Upstream |
| :--- | :---: | :--- | :--- |
| **Switch2RECOMP** | `Switch` | `git_python` | [SwitchRECOMP-Dev/Switch2RECOMP](https://github.com/SwitchRECOMP-Dev/Switch2RECOMP) |
| **psprecomp** | `PSP` | `git_cmake` | [sp00nznet/psprecomp](https://github.com/sp00nznet/psprecomp) |
| **psxrecomp** | `PS1` | `git_cmake` | [RetroPortingToolKit/psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp) |
| **PS2Recomp** | `PS2` | `git_cmake` | [ran-j/PS2Recomp](https://github.com/ran-j/PS2Recomp) |
| **ps3recomp** | `PS3` | `git_cmake` | [sp00nznet/ps3recomp](https://github.com/sp00nznet/ps3recomp) |
| **PS4Recomp** | `PS4` | `git_cmake` | [wie-project/PS4Recomp](https://github.com/wie-project/PS4Recomp) |
| **N64Recomp** | `N64` | `git_cmake` | [N64Recomp/N64Recomp](https://github.com/N64Recomp/N64Recomp) |
| **GekkoRecomp** | `GameCube` | `git_cargo` | [Producdevity/gekko-recomp](https://github.com/Producdevity/gekko-recomp) |
| **XenonRecomp** | `Xbox 360` | `git_cmake` | [hedge-dev/XenonRecomp](https://github.com/hedge-dev/XenonRecomp) |
<!-- CATALOG:RECOMPILERS:END -->

---

## Dependencies & User File Tokens

### Cross-Distro Dependency Registry (`dependencies.json`)

Every port (`ports/*.json`) and recompiler (`recompilers/*.json`) declares a `dependencies` object (`build`, `runtime`, `tools`) referencing canonical capability IDs from [`dependencies.json`](dependencies.json) rather than raw package-manager commands.

- **Central mappings:** Per-distro packages (`fedora`, `arch`, `debian`), verification probes (`pkg-config`, headers, linker libs, `fc-match`), distro shims (e.g. Fedora's `libshaderc_shared.so` → `libshaderc.so`), and source-built helper tools (e.g. `hactool`) live in [`dependencies.json`](dependencies.json).
- **CI-enforced:** `scripts/build-catalog.mjs --check` validates every capability ID and blocks raw `dnf`/`pacman`/`apt`/`sudo` calls in build scripts. [`.github/workflows/verify-deps.yml`](.github/workflows/verify-deps.yml) installs and probes every package, shim, and source tool in clean `fedora:42` and `archlinux:latest` containers.

### Required User Files (`required_files`)

Ports declare user-supplied game dumps, keys, BIOS images, and firmware using standardized folder tokens resolved to Hand Compiled's scaffolded `~/HandCompiled/` directory:

- `$ROMS/<console>` (or `$ROM/<console>`) — ROMs, ISOs, and extracted game dumps
- `$BIOS` — console BIOS images
- `$KEYS` — encryption keys (e.g. `prod.keys`)
- `$FIRMWARE/<console>` — console firmware dumps (e.g. Switch `.nca` folders)
- `$SAVES` / `$MODS` — save data and mod packs

---

## Contributing Ports, Recompilers & Dependencies

- **IDE Autocomplete (`$schema`):** All entries include `"$schema"` and `.vscode/settings.json` binds `ports/*.json`, `recompilers/*.json`, and `dependencies.json` to [`schema/`](schema/) with live dependency enums synced from `dependencies.json`.
- **Interactive CLI Generator:** Run `node scripts/new-entry.mjs port` or `node scripts/new-entry.mjs recompiler` to scaffold and validate a new entry locally.
- **Browser JSON Generator:** Use the [Catalog Entry Generator](https://no5tyle.github.io/hand-compiled-catalog/contribute.html) to build a schema-valid entry and open a PR straight from GitHub.
- **Contributing with AI Tools:** Read [`AGENTS.md`](AGENTS.md) for machine-readable conventions, dependency rules, and verification commands.

---

## Community Performance Reports (`reports/` → `scores.json`)

Hardware and Linux distro benchmarks live in `reports/<port_id>.json` and are aggregated by `node scripts/build-catalog.mjs` into `scores.json` and the [Hand Compiled DB Web Portal](https://no5tyle.github.io/hand-compiled-catalog/).

- **Submit a benchmark:** Use the [Performance Report Form](https://github.com/no5tyle/hand-compiled-catalog/issues/new?template=performance-report.yml) or open a PR editing `reports/<port_id>.json` and running `node scripts/build-catalog.mjs`.
- **Rating tiers:** `platinum` (100) · `gold` (85) · `silver` (70) · `bronze` (50) · `borked` (15).

> [!IMPORTANT]
> **Security & Legal Policy:** All PRs require maintainer review before merging to `main`. Remote shell pipes (`curl ... | sh`), untrusted mirrors, ROMs, BIOS files, encryption keys, and compiled binaries are strictly prohibited.

## License

Catalog metadata, portal, and scripts are licensed under the **[MIT License](LICENSE)**. Upstream recompilers and game ports remain subject to their respective repository licenses.
