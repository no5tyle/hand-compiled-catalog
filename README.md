<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-light.png">
  <img alt="Hand Compiled — Community Catalog" src="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-dark.png" width="100%">
</picture>

<br />
<br />

<p>
  <a href="https://github.com/no5tyle/hand-compiled-catalog/actions/workflows/ci.yml">
    <img alt="Catalog Validation CI" src="https://img.shields.io/github/actions/workflow/status/no5tyle/hand-compiled-catalog/ci.yml?branch=main&label=Catalog%20CI&style=flat-square&color=10b981">
  </a>
  <a href="https://github.com/no5tyle/hand-compiled">
    <img alt="Hand Compiled Launcher" src="https://img.shields.io/badge/Launcher-Hand%20Compiled-2563eb?style=flat-square">
  </a>
  <img alt="9 Ports" src="https://img.shields.io/badge/Ports-9-171717?style=flat-square">
  <img alt="9 Recompilers" src="https://img.shields.io/badge/Recompilers-9-171717?style=flat-square">
  <a href="LICENSE">
    <img alt="MIT License" src="https://img.shields.io/badge/License-MIT-525252?style=flat-square">
  </a>
</p>

<p>
  <strong>Community-maintained registry of playable game port recipes and generic CLI recompilers for <a href="https://github.com/no5tyle/hand-compiled">Hand Compiled</a>.</strong><br />
  Submit a single JSON pull request to add a new port or console recompiler — users receive updates immediately via <strong>Refresh Catalog</strong>.
</p>

</div>

---

## Catalog Contents

### Playable Game Ports (`ports/`)

| Port | Original Game | Console | Delivery | Upstream |
| :--- | :--- | :---: | :--- | :--- |
| **Zelda 64: Recompiled** | Majora's Mask | `N64` | Linux x64 Zip | [Zelda64Recomp/Zelda64Recomp](https://github.com/Zelda64Recomp/Zelda64Recomp) |
| **Banjo: Recompiled** | Banjo-Kazooie | `N64` | Linux x64 Tarball | [BanjoRecomp/BanjoRecomp](https://github.com/BanjoRecomp/BanjoRecomp) |
| **Star Fox 64: Recompiled** | Star Fox 64 | `N64` | Linux x64 Zip | [sonicdcer/Starfox64Recomp](https://github.com/sonicdcer/Starfox64Recomp) |
| **Goemon 64: Recompiled** | Mystical Ninja Starring Goemon | `N64` | Linux x64 Zip | [klorfmorf/Goemon64Recomp](https://github.com/klorfmorf/Goemon64Recomp) |
| **Unleashed Recompiled** | Sonic Unleashed | `Xbox 360` | Flatpak Bundle | [hedge-dev/UnleashedRecomp](https://github.com/hedge-dev/UnleashedRecomp) |
| **Ship of Harkinian** | Ocarina of Time | `N64` | AppImage | [HarbourMasters/Shipwright](https://github.com/HarbourMasters/Shipwright) |
| **2Ship2Harkinian** | Majora's Mask | `N64` | Linux Zip | [HarbourMasters/2ship2harkinian](https://github.com/HarbourMasters/2ship2harkinian) |
| **Starship** | Star Fox 64 | `N64` | Linux Zip | [HarbourMasters/Starship](https://github.com/HarbourMasters/Starship) |
| **SpaghettiKart** | Mario Kart 64 | `N64` | Linux Zip | [HarbourMasters/SpaghettiKart](https://github.com/HarbourMasters/SpaghettiKart) |

### Generic CLI Recompilers (`recompilers/`)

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

---

## Submitting a PR

1. Fork this repository and add a JSON file matching its `"id"`:
   - New playable game port → `ports/<id>.json` ([`schema/port.schema.json`](schema/port.schema.json))
   - New generic CLI recompiler → `recompilers/<id>.json` ([`schema/recompiler.schema.json`](schema/recompiler.schema.json))
2. Validate and rebuild the merged [`catalog.json`](catalog.json):
   ```bash
   node scripts/build-catalog.mjs
   ```
3. Commit your new JSON file alongside the updated `catalog.json` and open a Pull Request. CI verifies schema conformance and `catalog.json` sync automatically.

> [!IMPORTANT]
> **Security & Legal Policy:** All PRs require maintainer review before merging to `main`. Remote shell pipes (`curl ... | sh`), untrusted mirrors, ROMs, BIOS files, encryption keys, and compiled binaries are strictly prohibited.

---

## License

Catalog metadata and validation scripts are licensed under the **[MIT License](LICENSE)**. Upstream recompilers and game ports remain subject to their respective repository licenses.
