#!/usr/bin/env node
/**
 * Interactive zero-dependency CLI scaffolder for creating schema-valid
 * `ports/<id>.json` or `recompilers/<id>.json` catalog entries.
 *
 * Usage:
 *   node scripts/new-entry.mjs port
 *   node scripts/new-entry.mjs recompiler
 *   node scripts/new-entry.mjs --self-test
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import readline from "node:readline/promises";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DEPS_PATH = path.join(ROOT, "dependencies.json");
const PORTS_DIR = path.join(ROOT, "ports");
const RECOMPILERS_DIR = path.join(ROOT, "recompilers");

const PLATFORMS = [
  "Switch",
  "PSP",
  "PS1",
  "PS2",
  "PS3",
  "PS4",
  "N64",
  "GameCube",
  "Wii",
  "Xbox 360",
  "Multi",
];

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

function platformSlug(platform) {
  return String(platform || "multi").toLowerCase().replace(/\s+/g, "");
}

function extractGithubSlug(url) {
  const m = String(url || "").match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)\/?$/);
  return m ? m[1] : null;
}

function escapeRegexForSuffix(filename) {
  const m = filename.match(/(linux[^/]*\.(?:zip|tar\.gz|tar\.xz|appimage)|\.appimage|flatpak\.zip)$/i);
  const tail = m ? m[1] : filename;
  return `${tail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`;
}

async function fetchLatestReleaseAssets(repoUrl) {
  const slug = extractGithubSlug(repoUrl);
  if (!slug) return [];
  try {
    const res = await fetch(`https://api.github.com/repos/${slug}/releases/latest`, {
      headers: { "User-Agent": "Hand-Compiled-Catalog-CLI/1.0" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.assets || []).map((a) => a.name).filter(Boolean);
  } catch {
    return [];
  }
}

async function checkUrl200(url) {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      headers: { "User-Agent": "Hand-Compiled-Catalog-CLI/1.0" },
    });
    return res.ok;
  } catch {
    return false;
  }
}

function parseDepList(raw, validSet) {
  if (!raw.trim()) return [];
  const items = raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const invalid = items.filter((spec) => {
    const id = spec.split(">=")[0];
    return !validSet.has(id);
  });
  if (invalid.length > 0) {
    throw new Error(
      `Unknown dependency ID(s): ${invalid.join(", ")}. Register them in dependencies.json first.`
    );
  }
  return [...new Set(items)];
}

function runSelfTest() {
  if (slugify("Super Mario 64 Co-op DX!") !== "super-mario-64-co-op-dx") {
    throw new Error("slugify failed");
  }
  if (extractGithubSlug("https://github.com/smm2recomp/smm2recomp") !== "smm2recomp/smm2recomp") {
    throw new Error("extractGithubSlug failed");
  }
  const pat = escapeRegexForSuffix("Zelda64Recompiled-v1.2.2-Linux-X64.zip");
  if (!new RegExp(pat, "i").test("Zelda64Recompiled-v1.3.0-Linux-X64.zip")) {
    throw new Error(`escapeRegexForSuffix pattern '${pat}' failed to match`);
  }
  const depsDoc = JSON.parse(fs.readFileSync(DEPS_PATH, "utf8"));
  const validIds = new Set(Object.keys(depsDoc.dependencies));
  const parsed = parseDepList("sdl3>=3.2.0, vulkan, vma", validIds);
  if (parsed.length !== 3) throw new Error("parseDepList failed");
  console.log("new-entry self-test passed.");
}

if (process.argv.includes("--self-test")) {
  runSelfTest();
  process.exit(0);
}

const MODE = (process.argv[2] || "").toLowerCase();
if (MODE !== "port" && MODE !== "recompiler") {
  console.log("Usage:");
  console.log("  node scripts/new-entry.mjs port");
  console.log("  node scripts/new-entry.mjs recompiler");
  process.exit(1);
}

const depsDoc = JSON.parse(fs.readFileSync(DEPS_PATH, "utf8"));
const registry = depsDoc.dependencies;
const allDepIds = new Set(Object.keys(registry));
const sourceToolIds = new Set(
  Object.entries(registry)
    .filter(([, def]) => def.kind === "source_tool")
    .map(([id]) => id)
);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

async function ask(question, defaultVal = "") {
  const suffix = defaultVal ? ` [${defaultVal}]` : "";
  const ans = (await rl.question(`${question}${suffix}: `)).trim();
  return ans || defaultVal;
}

async function askYesNo(question, defaultYes = false) {
  const hint = defaultYes ? "Y/n" : "y/N";
  const ans = (await rl.question(`${question} (${hint}): `)).trim().toLowerCase();
  if (!ans) return defaultYes;
  return ans === "y" || ans === "yes";
}

async function createPort() {
  console.log("\n=== New Hand Compiled Playable Port ===\n");
  const name = await ask("Port display name (e.g. Zelda 64: Recompiled)");
  const id = await ask("Catalog ID (kebab-case)", slugify(name));
  const destPath = path.join(PORTS_DIR, `${id}.json`);
  if (fs.existsSync(destPath)) {
    throw new Error(`ports/${id}.json already exists.`);
  }

  const gameTitle = await ask("Original game title");
  console.log(`Platforms: ${PLATFORMS.join(", ")}`);
  const platform = await ask("Console platform", "N64");
  const author = await ask("Upstream author / org (optional)");
  const repoUrl = await ask("Upstream GitHub/GitLab/Codeberg URL");
  const description = await ask("Short description (10-320 chars)");
  const coverArt = await ask("HTTPS cover art URL (optional, Enter to skip)");
  if (coverArt) {
    process.stdout.write("Checking cover_art URL... ");
    const ok = await checkUrl200(coverArt);
    console.log(ok ? "HTTP 200 OK" : "WARNING: URL did not return HTTP 200");
  }

  const requiresMmap = await askYesNo("Requires vm.mmap_min_addr=0?", false);
  const strategy = await ask(
    "Install strategy (github_release | github_release_flatpak | build_recipe)",
    "github_release"
  );

  let assetPattern = null;
  let binaryHint = null;
  let flatpakAppId = null;
  let buildSteps = [];

  if (strategy === "github_release" || strategy === "github_release_flatpak") {
    const assets = await fetchLatestReleaseAssets(repoUrl);
    if (assets.length > 0) {
      console.log("\nLatest upstream release assets:");
      assets.forEach((a, i) => console.log(`  ${i + 1}. ${a}`));
      const pick = await ask("Pick asset number to auto-generate asset_pattern (or Enter to type regex)");
      const idx = Number.parseInt(pick, 10) - 1;
      if (Number.isInteger(idx) && assets[idx]) {
        assetPattern = escapeRegexForSuffix(assets[idx]);
        console.log(`Generated asset_pattern: ${assetPattern}`);
      }
    }
    assetPattern = await ask("Asset regex pattern", assetPattern || "Linux.*\\.zip$");
    if (strategy === "github_release_flatpak") {
      flatpakAppId = await ask("Flatpak App ID (e.g. io.github.org.app)");
    } else {
      binaryHint = await ask("Expected executable filename (binary_hint)", name.replace(/\s+/g, ""));
    }
  } else if (strategy === "build_recipe") {
    binaryHint = await ask("Expected compiled binary name (binary_hint)", id);
    console.log("Enter build_steps one per line (supports {output_dir}, {asset_path}, {file:<id>}). Empty line to finish:");
    while (true) {
      const step = (await rl.question("  step> ")).trim();
      if (!step) break;
      buildSteps.push(step);
    }
  }

  console.log(`\nAvailable capabilities: ${[...allDepIds].sort().join(", ")}`);
  const buildDeps = parseDepList(
    await ask("Build dependencies (comma-separated, empty for prebuilt)", strategy === "build_recipe" ? "git, cmake, ninja, clang" : ""),
    allDepIds
  );
  const runtimeDefault =
    strategy === "github_release_flatpak" ? "flatpak, vulkan" : "vulkan, sdl2";
  const runtimeDeps = parseDepList(
    await ask("Runtime dependencies (comma-separated)", runtimeDefault),
    allDepIds
  );
  const toolDeps = parseDepList(
    await ask(`Source tools (${[...sourceToolIds].join(", ") || "none"}, optional)`),
    sourceToolIds
  );

  const pSlug = platformSlug(platform);
  const reqKind = await ask("Primary user asset kind (file | directory)", "file");
  const reqLabel = await ask(
    "Primary user asset label",
    `${gameTitle} ${reqKind === "directory" ? "Dump Folder" : "ROM"}`
  );
  const reqDir = await ask("Default folder token", `$ROMS/${pSlug}`);
  const reqRequired = await askYesNo("Required before install (vs optional / first-launch)?", false);

  const requiredFiles = [
    {
      id: reqKind === "directory" ? "game_dump" : "game_rom",
      label: reqLabel,
      kind: reqKind,
      default_dir: reqDir,
      extensions: [],
      target_filename: null,
      required: reqRequired,
      help_text: `Place your legally dumped ${gameTitle} files in ${reqDir}.`,
    },
  ];

  const entry = {
    $schema: "../schema/port.schema.json",
    schema_version: 1,
    id,
    name,
    game_title: gameTitle,
    platform,
    author: author || null,
    description,
    repo_url: repoUrl,
    cover_art: coverArt || null,
    requires_mmap_min_addr_zero: requiresMmap,
    tags: [platform, strategy === "build_recipe" ? "Recomp" : "Port"],
    dependencies: {
      build: buildDeps,
      runtime: runtimeDeps,
      tools: toolDeps,
    },
    required_files: requiredFiles,
    asset_prompt: {
      label: reqLabel,
      kind: reqKind,
      extensions: [],
      target_filename: null,
      required: reqRequired,
      help_text: requiredFiles[0].help_text,
    },
    install: {
      strategy,
      asset_pattern: assetPattern,
      binary_hint: binaryHint,
      flatpak_app_id: flatpakAppId,
      build_steps: buildSteps,
      launch_args: [],
    },
  };

  fs.writeFileSync(destPath, `${JSON.stringify(entry, null, 2)}\n`, "utf8");
  console.log(`\nWrote ports/${id}.json`);
}

async function createRecompiler() {
  console.log("\n=== New Hand Compiled CLI Recompiler ===\n");
  const name = await ask("Recompiler name (e.g. N64Recomp)");
  const id = await ask("Catalog ID (kebab-case)", slugify(name));
  const destPath = path.join(RECOMPILERS_DIR, `${id}.json`);
  if (fs.existsSync(destPath)) {
    throw new Error(`recompilers/${id}.json already exists.`);
  }

  const gameTitle = await ask("Architecture subtitle (e.g. Nintendo 64 Static Recompiler)");
  console.log(`Platforms: ${PLATFORMS.join(", ")}`);
  const platform = await ask("Console platform", "N64");
  const version = await ask("Tracked version", "0.1.0");
  const author = await ask("Upstream author / org (optional)");
  const repoUrl = await ask("Upstream GitHub/GitLab/Codeberg URL");
  const description = await ask("Short description (10-300 chars)");
  const requiresMmap = await askYesNo("Compiled outputs typically need vm.mmap_min_addr=0?", false);
  const method = await ask("Install method (git_cmake | git_cargo | git_python | git_clone_only)", "git_cmake");

  const defaultBuild =
    method === "git_cargo"
      ? "git, rust"
      : method === "git_python"
      ? "git, python3, python3-pip"
      : "git, cmake, ninja, clang";

  console.log(`\nAvailable capabilities: ${[...allDepIds].sort().join(", ")}`);
  const buildDeps = parseDepList(
    await ask("Build dependencies (comma-separated)", defaultBuild),
    allDepIds
  );
  const runtimeDeps = parseDepList(
    await ask("Runtime dependencies (comma-separated)", method === "git_python" ? "python3" : ""),
    allDepIds
  );
  const toolDeps = parseDepList(
    await ask(`Source tools (${[...sourceToolIds].join(", ") || "none"}, optional)`),
    sourceToolIds
  );

  const command = await ask("CLI command to run", method === "git_python" ? "python3" : `./${id}`);
  const checkBinary = await ask(
    "Relative check_binary inside install_dir",
    method === "git_cmake" ? `build/${id}` : method === "git_cargo" ? `target/release/${id}` : `${id}.py`
  );
  const pSlug = platformSlug(platform);

  const entry = {
    $schema: "../schema/recompiler.schema.json",
    schema_version: 1,
    id,
    name,
    game_title: gameTitle || null,
    platform,
    version,
    description,
    author: author || null,
    repo_url: repoUrl,
    mode: "cli_recompiler",
    requires_mmap_min_addr_zero: requiresMmap,
    tags: [platform],
    dependencies: {
      build: buildDeps,
      runtime: runtimeDeps,
      tools: toolDeps,
    },
    recompiler: {
      command,
      args_template: ["{input_file}", "-o", "{output_dir}", "{extra_args}"],
      working_dir: `~/.local/share/hand-compiled/tools/${id}${method === "git_cmake" ? "/build" : ""}`,
      expected_output_binary: `{output_dir}/${id}_out`,
      prefer_distrobox: true,
      env: {},
      inputs: [
        {
          key: "input_file",
          label: `${platform} Game Input`,
          kind: "file",
          default_dir: `$ROMS/${pSlug}`,
          placeholder: `$ROMS/${pSlug}/game`,
          default_value: "",
          required: true,
          help_text: `Legally dumped ${platform} binary or image.`,
        },
        {
          key: "output_dir",
          label: "Output Directory",
          kind: "directory",
          placeholder: `~/.local/share/hand-compiled/compiled/${pSlug}-title`,
          default_value: `~/.local/share/hand-compiled/compiled/${pSlug}-title`,
          required: true,
          help_text: null,
        },
        {
          key: "extra_args",
          label: "Extra CLI Flags",
          kind: "text",
          placeholder: "",
          default_value: "",
          required: false,
          help_text: null,
        },
      ],
      install: {
        method,
        install_dir: `~/.local/share/hand-compiled/tools/${id}`,
        check_binary: checkBinary,
        post_install_commands: [],
      },
    },
  };

  fs.writeFileSync(destPath, `${JSON.stringify(entry, null, 2)}\n`, "utf8");
  console.log(`\nWrote recompilers/${id}.json`);
}

try {
  if (MODE === "port") {
    await createPort();
  } else {
    await createRecompiler();
  }
  rl.close();
  console.log("Running build-catalog.mjs to validate & update catalog.json...");
  execFileSync(process.execPath, [path.join(ROOT, "scripts/build-catalog.mjs")], {
    stdio: "inherit",
  });
  execFileSync(process.execPath, [path.join(ROOT, "scripts/build-catalog.mjs"), "--check"], {
    stdio: "inherit",
  });
  console.log("\nDone! Review your new JSON file, then commit and open a Pull Request.");
} catch (err) {
  rl.close();
  console.error(`\nError: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
