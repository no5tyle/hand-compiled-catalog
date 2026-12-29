<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-light.png">
    <img alt="Hand Compiled — Recompiler & Game Port Catalog" src="https://raw.githubusercontent.com/no5tyle/hand-compiled/main/assets/branding/readme-banner-dark.png" width="100%">
  </picture>
</p>

# Hand Compiled — Recompiler & Port Catalog

Community-maintained registry of static game recompilers consumed by [Hand Compiled](https://github.com/no5tyle/hand-compiled).

Keeping recompiler definitions in this standalone repository lets contributors add new console tools or update CLI flags via simple JSON pull requests—without requiring a new launcher release.

## How It Works

- **Generic CLI Recompilers** live in `recompilers/<id>.json` (validated against `schema/recompiler.schema.json`).
- **Playable Game Port Recipes** live in `ports/<id>.json` (validated against `schema/port.schema.json`), supporting official Linux GitHub Releases (`.zip`, `.tar.gz`, `.AppImage`), Flatpak release bundles, and multi-step source build recipes.
- `node scripts/build-catalog.mjs` validates both directories and generates the merged `catalog.json` at the repo root.
- Hand Compiled fetches `https://raw.githubusercontent.com/no5tyle/hand-compiled-catalog/main/catalog.json` on demand (and caches it locally for offline handheld use).

## Submitting a New Recompiler (PR Guide)

1. Fork this repository and add a new JSON file under `recompilers/<id>.json` (filename must match `"id"`).
2. Follow `schema/recompiler.schema.json`:
   - Use a real upstream `https://github.com/...` (or GitLab/Codeberg) `repo_url`.
   - Use one of the declarative install methods (`git_python`, `git_cmake`, `git_cargo`, `git_clone_only`).
   - Place `install.install_dir` under `~/.local/share/hand-compiled/tools/<id>`.
   - Ensure every `{placeholder}` in `args_template` and `expected_output_binary` has a matching entry in `inputs`.
3. Rebuild and validate `catalog.json`:
   ```bash
   node scripts/build-catalog.mjs
   ```
4. Commit both `recompilers/<id>.json` and the updated `catalog.json`, then open a Pull Request.

## Security Policy

Because catalog entries define build and execution commands run on users' machines:
- Pull requests require maintainer review before merging to `main`.
- Remote shell pipes (`curl ... | sh`) and untrusted binary downloads are rejected by CI.
- This repository contains metadata only—never commit ROMs, BIOS files, encryption keys, or compiled binaries.

## License

Catalog metadata and scripts are licensed under the [MIT License](LICENSE). Each listed upstream recompiler remains subject to its own repository license.
