#!/usr/bin/env node
/**
 * Clean-room container verifier for `dependencies.json`.
 *
 * Designed to run inside `fedora:42` or `archlinux:latest` containers in GitHub Actions:
 * 1. Installs all declared `system_package` dependencies for the target distro.
 * 2. Applies any declared distro shims (e.g. libshaderc_shared.so -> libshaderc.so on Fedora).
 * 3. Runs every declared probe (`binary`, `pkg_config` + `min_version`, `header`, `link_lib`, `fc_match`).
 * 4. Builds every declared `source_tool` (e.g. `hactool`) from source and checks its output binary.
 *
 * Usage:
 *   node scripts/verify-deps-container.mjs --distro fedora
 *   node scripts/verify-deps-container.mjs --distro arch
 *   node scripts/verify-deps-container.mjs --self-test
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync, spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DEPS_PATH = path.join(ROOT, "dependencies.json");
const SHIM_LIB_DIR = "/tmp/hand-compiled-shims";
const SHIM_INC_DIR = "/tmp/hand-compiled-shims/include";

function runSh(cmd, cwd = ROOT) {
  const res = spawnSync("sh", ["-c", cmd], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return res;
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  return null;
}

const SELF_TEST = process.argv.includes("--self-test");
const DISTRO = getArg("--distro");
const SKIP_INSTALL = process.argv.includes("--skip-install");

const doc = JSON.parse(fs.readFileSync(DEPS_PATH, "utf8"));
const registry = doc.dependencies;

if (SELF_TEST) {
  const ids = Object.keys(registry);
  if (ids.length === 0) {
    console.error("dependencies.json is empty");
    process.exit(1);
  }
  for (const distro of ["fedora", "arch", "debian"]) {
    const pkgs = Object.values(registry)
      .filter((d) => d.kind === "system_package")
      .flatMap((d) => d.packages?.[distro] || []);
    if (pkgs.length === 0) {
      console.error(`No packages found for distro '${distro}'`);
      process.exit(1);
    }
  }
  console.log(
    `verify-deps-container self-test passed (${ids.length} capabilities ready for container verification).`
  );
  process.exit(0);
}

if (!["fedora", "arch", "debian"].includes(DISTRO)) {
  console.error("Usage: node scripts/verify-deps-container.mjs --distro <fedora|arch|debian>");
  process.exit(1);
}

const systemPackages = [];
for (const def of Object.values(registry)) {
  if (def.kind === "system_package" && Array.isArray(def.packages?.[DISTRO])) {
    for (const pkg of def.packages[DISTRO]) {
      if (!systemPackages.includes(pkg)) systemPackages.push(pkg);
    }
  }
}

if (!SKIP_INSTALL) {
  console.log(`==> [${DISTRO}] Installing ${systemPackages.length} system packages...`);
  let installCmd;
  if (DISTRO === "fedora") {
    installCmd = `dnf install -y ${systemPackages.join(" ")}`;
  } else if (DISTRO === "arch") {
    installCmd = `pacman -Syu --noconfirm --needed ${systemPackages.join(" ")}`;
  } else {
    installCmd = `apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y ${systemPackages.join(" ")}`;
  }
  const res = spawnSync("sh", ["-c", installCmd], { stdio: "inherit" });
  if (res.status !== 0) {
    console.error(`Package installation failed for ${DISTRO}`);
    process.exit(res.status || 1);
  }
}

// Apply declared distro shims (e.g. libshaderc_shared.so -> libshaderc.so on Fedora, or header-only git fallback on Arch)
fs.mkdirSync(SHIM_LIB_DIR, { recursive: true });
fs.mkdirSync(SHIM_INC_DIR, { recursive: true });
for (const [id, def] of Object.entries(registry)) {
  const shim = def.shims?.[DISTRO]?.symlink_if_missing;
  if (shim) {
    console.log(`==> [${DISTRO}] Checking shim for '${id}' (${shim.alias} -> ${shim.target})...`);
    const probeDirs = ["/usr/lib64", "/usr/lib", "/usr/lib/x86_64-linux-gnu"];
    const hasAlias = probeDirs.some((d) => fs.existsSync(path.join(d, shim.alias)));
    if (!hasAlias) {
      const foundTarget = probeDirs
        .map((d) => path.join(d, shim.target))
        .find((p) => fs.existsSync(p));
      if (!foundTarget) {
        console.error(`Shim target '${shim.target}' for '${id}' not found in standard library dirs`);
        process.exit(1);
      }
      const linkPath = path.join(SHIM_LIB_DIR, shim.alias);
      if (fs.existsSync(linkPath)) fs.unlinkSync(linkPath);
      fs.symlinkSync(foundTarget, linkPath);
      console.log(`    Created shim symlink ${linkPath} -> ${foundTarget}`);
    }
  }

  const hdr = def.shims?.[DISTRO]?.install_header_from_git;
  if (hdr) {
    console.log(`==> [${DISTRO}] Installing header shim for '${id}' (${hdr.dest_name})...`);
    const cloneDir = `/tmp/hand-compiled-header-shims/${id}`;
    fs.rmSync(cloneDir, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(cloneDir), { recursive: true });
    const clone = runSh(`git clone --depth 1 '${hdr.repo_url}' '${cloneDir}'`);
    if (clone.status !== 0) {
      console.error(`Failed to clone header shim repo ${hdr.repo_url}: ${clone.stderr}`);
      process.exit(1);
    }
    const srcFile = path.join(cloneDir, hdr.source_path);
    const destFile = path.join(SHIM_INC_DIR, hdr.dest_name);
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    fs.copyFileSync(srcFile, destFile);
    console.log(`    Installed header shim: ${destFile}`);
  }
}

const failures = [];

for (const [id, def] of Object.entries(registry)) {
  if (def.kind !== "system_package") continue;
  const p = def.probe || {};

  if (p.binary) {
    const r = runSh(`command -v ${p.binary}`);
    if (r.status !== 0) {
      failures.push(`${id}: binary '${p.binary}' not found`);
    }
  }

  if (p.pkg_config) {
    const r = runSh(`pkg-config --exists '${p.pkg_config}'`);
    if (r.status !== 0) {
      failures.push(`${id}: pkg-config '${p.pkg_config}' not found`);
    } else if (p.min_version) {
      const rv = runSh(`pkg-config --atleast-version=${p.min_version} '${p.pkg_config}'`);
      if (rv.status !== 0) {
        const actual = runSh(`pkg-config --modversion '${p.pkg_config}'`).stdout.trim();
        failures.push(`${id}: pkg-config '${p.pkg_config}' version ${actual} < ${p.min_version}`);
      }
    }
  }

  if (p.header) {
    const cflags = p.pkg_config
      ? runSh(`pkg-config --cflags '${p.pkg_config}'`).stdout.trim()
      : "";
    const testCmd = `printf '#include <%s>\\nint main(){return 0;}\\n' '${p.header}' | g++ -x c++ -fsyntax-only -I${SHIM_INC_DIR} ${cflags} -`;
    const r = runSh(testCmd);
    if (r.status !== 0) {
      failures.push(`${id}: header '<${p.header}>' failed syntax check (${r.stderr.trim()})`);
    }
  }

  if (p.link_lib) {
    const testCmd = `printf 'int main(){return 0;}\\n' | g++ -x c++ - -L${SHIM_LIB_DIR} -l${p.link_lib} -o /tmp/hc-link-probe && rm -f /tmp/hc-link-probe`;
    const r = runSh(testCmd);
    if (r.status !== 0) {
      failures.push(`${id}: linker check '-l${p.link_lib}' failed (${r.stderr.trim()})`);
    }
  }

  if (p.shared_lib) {
    const testCmd = `(ldconfig -p 2>/dev/null | grep -Fq '${p.shared_lib}') || [ -e '/usr/lib64/${p.shared_lib}' ] || [ -e '/usr/lib/${p.shared_lib}' ] || [ -e '/usr/lib/x86_64-linux-gnu/${p.shared_lib}' ]`;
    const r = runSh(testCmd);
    if (r.status !== 0) {
      failures.push(`${id}: shared library '${p.shared_lib}' not found`);
    }
  }

  if (p.fc_match) {
    const r = runSh(`fc-match -f '%{file}' '${p.fc_match}'`);
    if (r.status !== 0 || !r.stdout.trim()) {
      failures.push(`${id}: fc-match '${p.fc_match}' returned no font`);
    }
  }
}

// Build and verify source_tool entries (e.g. hactool)
for (const [id, def] of Object.entries(registry)) {
  if (def.kind !== "source_tool" || !def.source_build) continue;
  const sb = def.source_build;
  console.log(`==> [${DISTRO}] Building source_tool '${id}' from ${sb.repo_url}...`);
  const buildDir = `/tmp/hand-compiled-verify-tools/${id}`;
  fs.rmSync(buildDir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(buildDir), { recursive: true });
  const clone = runSh(`git clone --depth 1 '${sb.repo_url}' '${buildDir}'`);
  if (clone.status !== 0) {
    failures.push(`${id}: git clone failed (${clone.stderr.trim()})`);
    continue;
  }
  const build = runSh(`set -e\n${sb.build_steps.join("\n")}`, buildDir);
  if (build.status !== 0) {
    failures.push(`${id}: source build failed (${build.stderr.trim()})`);
    continue;
  }
  const binPath = path.join(buildDir, sb.binary_name);
  if (!fs.existsSync(binPath)) {
    failures.push(`${id}: expected binary '${sb.binary_name}' not produced`);
  } else {
    console.log(`    Verified source_tool binary: ${binPath}`);
  }
}

if (failures.length > 0) {
  console.error(`\n[${DISTRO}] Dependency verification FAILED:\n`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`\n[${DISTRO}] All dependencies, shims, probes, and source tools verified cleanly!`);
