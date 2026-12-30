#!/usr/bin/env node
/**
 * Validates `dependencies.json`, every `recompilers/*.json`, `ports/*.json`, and
 * `reports/*.json` entry against Hand Compiled's contract and builds `catalog.json`
 * and `scores.json`.
 *
 * Usage:
 *   node scripts/build-catalog.mjs          # validate + write catalog.json & scores.json
 *   node scripts/build-catalog.mjs --check  # validate + fail if generated files are stale
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DEPENDENCIES_PATH = path.join(ROOT, "dependencies.json");
const RECOMPILERS_DIR = path.join(ROOT, "recompilers");
const PORTS_DIR = path.join(ROOT, "ports");
const REPORTS_DIR = path.join(ROOT, "reports");
const RECOMPILER_REPORTS_DIR = path.join(ROOT, "recompiler-reports");
const OUTPUT_PATH = path.join(ROOT, "catalog.json");
const SCORES_OUTPUT_PATH = path.join(ROOT, "scores.json");
const README_PATH = path.join(ROOT, "README.md");
const PORT_SCHEMA_PATH = path.join(ROOT, "schema", "port.schema.json");
const RECOMP_SCHEMA_PATH = path.join(ROOT, "schema", "recompiler.schema.json");
const CHECK_ONLY = process.argv.includes("--check");

const RATING_WEIGHTS = {
  platinum: 100,
  gold: 85,
  silver: 70,
  bronze: 50,
  borked: 15,
};

const ALLOWED_PLATFORMS = new Set([
  "Switch",
  "PSP",
  "PS1",
  "PS2",
  "PS3",
  "PS4",
  "PS Vita",
  "N64",
  "GameCube",
  "Wii",
  "Xbox",
  "Xbox 360",
  "Dreamcast",
  "3DS",
  "Multi",
]);

const ALLOWED_INSTALL_METHODS = new Set([
  "git_python",
  "git_cmake",
  "git_cargo",
  "git_clone_only",
]);

const ALLOWED_PORT_STRATEGIES = new Set([
  "github_release",
  "github_release_flatpak",
  "windows_proton",
  "build_recipe",
]);

const ALLOWED_UPDATE_STRATEGIES = new Set([
  "github_release",
  "github_release_flatpak",
  "build_recipe",
  "recompiler_command",
]);

function validateUpdateSpec(update, err, prefix = "update") {
  if (update === undefined || update === null) return;
  if (typeof update !== "object" || Array.isArray(update)) {
    err(`${prefix} must be an object or null`);
    return;
  }
  if (!ALLOWED_UPDATE_STRATEGIES.has(update.strategy)) {
    err(`invalid ${prefix}.strategy '${update.strategy}'`);
  }
  if (
    update.repo_url !== undefined &&
    update.repo_url !== null &&
    (typeof update.repo_url !== "string" || !SAFE_REPO_REGEX.test(update.repo_url))
  ) {
    err(`${prefix}.repo_url must be a valid https:// GitHub, GitLab, or Codeberg URL`);
  }
  if (
    update.asset_pattern !== undefined &&
    update.asset_pattern !== null &&
    typeof update.asset_pattern === "string" &&
    update.asset_pattern.trim()
  ) {
    try {
      new RegExp(update.asset_pattern, "i");
    } catch (e) {
      err(`invalid ${prefix}.asset_pattern regex: ${e.message}`);
    }
  }
  if (Array.isArray(update.build_steps)) {
    if (update.build_steps.some((cmd) => REMOTE_PIPE_REGEX.test(cmd))) {
      err(`piping remote scripts to sh/bash is prohibited in ${prefix}.build_steps`);
    }
    if (update.build_steps.some((cmd) => RAW_PKG_MGR_REGEX.test(cmd))) {
      err(`raw package-manager install commands are prohibited in ${prefix}.build_steps`);
    }
  }
}

const ALLOWED_INPUT_KINDS = new Set(["directory", "file", "text"]);
const ALLOWED_ARTWORK_PROVIDERS = new Set([
  "libretro_thumbnails",
  "gametdb",
  "x360db",
  "ps_store",
  "titledb",
  "steamgriddb",
]);
const SAFE_REPO_REGEX =
  /^https:\/\/(github\.com|gitlab\.com|codeberg\.org)\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
const SAFE_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,48}$/;
const DEP_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,40}$/;
const DEP_SPEC_REGEX = /^([a-z0-9][a-z0-9-]{1,40})(?:>=([0-9]+(?:\.[0-9]+){0,2}))?$/;
const FOLDER_TOKEN_REGEX =
  /^\$(ROMS|ROM|BIOS|KEYS|FIRMWARE|SAVES|MODS)(?:\/[A-Za-z0-9._-]+)*$/;
const RAW_PKG_MGR_REGEX =
  /(^|[;&|]\s*)(sudo\s+)?(dnf|yum|pacman|apt|apt-get|zypper|apk|brew)\s+(install|-S|-Sy|-Syu|add)\b/i;
const REMOTE_PIPE_REGEX = /curl\s+.*\|\s*(sh|bash)/i;

function parseDepSpec(spec) {
  if (typeof spec !== "string") return null;
  const match = DEP_SPEC_REGEX.exec(spec);
  if (!match) return null;
  return { id: match[1], minVersion: match[2] || null };
}

function loadAndValidateDependencies() {
  const errors = [];
  if (!fs.existsSync(DEPENDENCIES_PATH)) {
    return { registry: {}, errors: ["dependencies.json is missing"] };
  }
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(DEPENDENCIES_PATH, "utf8"));
  } catch (e) {
    return { registry: {}, errors: [`dependencies.json: invalid JSON (${e.message})`] };
  }

  if (doc.schema_version !== 1) {
    errors.push("dependencies.json: schema_version must be 1");
  }
  if (!doc.dependencies || typeof doc.dependencies !== "object") {
    errors.push("dependencies.json: missing 'dependencies' object");
    return { registry: {}, errors };
  }

  const registry = doc.dependencies;
  const allIds = new Set(Object.keys(registry));

  for (const [id, def] of Object.entries(registry)) {
    const err = (msg) => errors.push(`dependencies.json[${id}]: ${msg}`);
    if (!DEP_ID_REGEX.test(id)) {
      err("invalid dependency id format");
    }
    if (!def || typeof def !== "object") {
      err("definition must be an object");
      continue;
    }
    if (typeof def.label !== "string" || def.label.trim().length < 2) {
      err("label is required (min 2 chars)");
    }
    if (def.kind !== "system_package" && def.kind !== "source_tool") {
      err("kind must be 'system_package' or 'source_tool'");
    }
    if (!def.probe || typeof def.probe !== "object" || Object.keys(def.probe).length === 0) {
      err("probe object must specify at least one verification check");
    }

    if (def.kind === "system_package") {
      if (!def.packages || typeof def.packages !== "object") {
        err("system_package must declare 'packages'");
      } else {
        for (const distro of ["fedora", "arch", "debian"]) {
          const hasPackages = Array.isArray(def.packages[distro]) && def.packages[distro].length > 0;
          const hasShimFallback = Boolean(def.shims?.[distro]?.install_header_from_git);
          if (!hasPackages && !hasShimFallback) {
            err(`packages.${distro} must be a non-empty string array (or declare shims.${distro}.install_header_from_git)`);
          }
        }
      }
    }

    if (def.kind === "source_tool") {
      const sb = def.source_build;
      if (!sb || typeof sb !== "object") {
        err("source_tool must declare 'source_build'");
      } else {
        if (typeof sb.repo_url !== "string" || !SAFE_REPO_REGEX.test(sb.repo_url)) {
          err("source_build.repo_url must be a valid https:// GitHub, GitLab, or Codeberg URL");
        }
        if (!Array.isArray(sb.build_requires) || sb.build_requires.length === 0) {
          err("source_build.build_requires must be a non-empty array");
        } else {
          for (const reqId of sb.build_requires) {
            if (!allIds.has(reqId)) {
              err(`source_build.build_requires references unknown dependency '${reqId}'`);
            }
          }
        }
        if (!Array.isArray(sb.build_steps) || sb.build_steps.length === 0) {
          err("source_build.build_steps must be a non-empty array");
        } else {
          for (const step of sb.build_steps) {
            if (REMOTE_PIPE_REGEX.test(step)) {
              err("piping remote scripts to sh/bash is prohibited in source_build.build_steps");
            }
            if (RAW_PKG_MGR_REGEX.test(step)) {
              err("raw package-manager calls are prohibited in source_build.build_steps");
            }
          }
        }
        if (typeof sb.binary_name !== "string" || !sb.binary_name.trim()) {
          err("source_build.binary_name is required");
        }
      }
    }
  }

  return { registry, errors };
}

function validateDependenciesBlock(deps, registry, err, context) {
  if (!deps || typeof deps !== "object") {
    err("dependencies object is required (must declare 'build' and 'runtime' arrays)");
    return;
  }

  const checkSpecArray = (arr, fieldName, allowVersionConstraint = true) => {
    if (!Array.isArray(arr)) {
      err(`dependencies.${fieldName} must be an array`);
      return [];
    }
    const ids = [];
    const seen = new Set();
    for (const raw of arr) {
      const parsed = parseDepSpec(raw);
      if (!parsed) {
        err(`dependencies.${fieldName} contains invalid dependency spec '${raw}'`);
        continue;
      }
      if (!allowVersionConstraint && parsed.minVersion) {
        err(`dependencies.${fieldName} entry '${raw}' cannot include a version constraint`);
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(registry, parsed.id)) {
        err(
          `dependencies.${fieldName} references unknown dependency '${parsed.id}' (register it in dependencies.json first)`
        );
        continue;
      }
      if (fieldName === "tools" && registry[parsed.id].kind !== "source_tool") {
        err(`dependencies.tools entry '${parsed.id}' must reference a source_tool in dependencies.json`);
        continue;
      }
      if (seen.has(parsed.id)) {
        err(`dependencies.${fieldName} lists duplicate dependency '${parsed.id}'`);
      }
      seen.add(parsed.id);
      ids.push(parsed.id);
    }
    return ids;
  };

  const buildIds = checkSpecArray(deps.build, "build", true);
  const runtimeIds = checkSpecArray(deps.runtime, "runtime", true);
  if (deps.tools !== undefined) {
    checkSpecArray(deps.tools, "tools", false);
  }

  if (deps.system_data !== undefined) {
    if (!Array.isArray(deps.system_data)) {
      err("dependencies.system_data must be an array");
    } else {
      for (const sd of deps.system_data) {
        if (!sd || typeof sd !== "object") {
          err("dependencies.system_data entries must be objects");
          continue;
        }
        if (typeof sd.id !== "string" || sd.id.trim().length < 2) {
          err("dependencies.system_data entry missing id");
        }
        if (typeof sd.source !== "string" || sd.source.trim().length < 2) {
          err(`dependencies.system_data[${sd.id}] missing source`);
        }
        if (typeof sd.required !== "boolean") {
          err(`dependencies.system_data[${sd.id}] missing boolean required`);
        }
      }
    }
  }

  // Cross-field consistency checks so entries cannot omit obvious toolchain dependencies
  if (context.kind === "recompiler") {
    if (!buildIds.includes("git")) {
      err("recompiler dependencies.build must include 'git'");
    }
    if (context.method === "git_cmake" && !buildIds.includes("cmake")) {
      err("git_cmake recompiler dependencies.build must include 'cmake'");
    }
    if (context.method === "git_cargo" && !buildIds.includes("rust")) {
      err("git_cargo recompiler dependencies.build must include 'rust'");
    }
    if (context.method === "git_python" && !buildIds.includes("python3")) {
      err("git_python recompiler dependencies.build must include 'python3'");
    }
  } else if (context.kind === "port") {
    if (context.strategy === "build_recipe" && buildIds.length === 0) {
      err("build_recipe port must declare at least one entry in dependencies.build");
    }
    if (context.strategy === "github_release_flatpak" && !runtimeIds.includes("flatpak")) {
      err("github_release_flatpak port must include 'flatpak' in dependencies.runtime");
    }
  }
}

function validateRecompiler(entry, filename, registry) {
  const errors = [];
  const err = (msg) => errors.push(`recompilers/${filename}: ${msg}`);

  if (entry.schema_version !== 1) err("schema_version must be 1");
  if (typeof entry.id !== "string" || !SAFE_ID_REGEX.test(entry.id)) {
    err("id must match ^[a-z0-9][a-z0-9-]{1,48}$");
  }
  if (filename !== `${entry.id}.json`) {
    err(`filename must match id (${entry.id}.json)`);
  }
  if (typeof entry.name !== "string" || entry.name.trim().length < 2) {
    err("name is required (min 2 chars)");
  }
  if (!ALLOWED_PLATFORMS.has(entry.platform)) {
    err(`unsupported platform '${entry.platform}'`);
  }
  if (typeof entry.description !== "string" || entry.description.length < 10) {
    err("description must be at least 10 characters");
  }
  if (typeof entry.repo_url !== "string" || !SAFE_REPO_REGEX.test(entry.repo_url)) {
    err("repo_url must be a valid https:// GitHub, GitLab, or Codeberg URL");
  }
  if (
    entry.cover_art !== undefined &&
    entry.cover_art !== null &&
    (typeof entry.cover_art !== "string" || !entry.cover_art.startsWith("https://"))
  ) {
    err("cover_art must be an https:// URL or null");
  }
  if (entry.mode !== "cli_recompiler") {
    err("mode must be 'cli_recompiler'");
  }

  if (entry.artwork_source !== undefined && entry.artwork_source !== null) {
    const src = entry.artwork_source;
    if (typeof src !== "object" || Array.isArray(src)) {
      err("artwork_source must be an object or null");
    } else {
      if (!ALLOWED_ARTWORK_PROVIDERS.has(src.provider)) {
        err(`unsupported artwork_source.provider '${src.provider}'`);
      }
      if (typeof src.label !== "string" || src.label.trim().length < 2) {
        err("artwork_source.label is required (min 2 chars)");
      }
      for (const field of ["index_url", "base_url", "image_template", "search_url"]) {
        if (
          src[field] !== undefined &&
          src[field] !== null &&
          (typeof src[field] !== "string" || !src[field].startsWith("https://"))
        ) {
          err(`artwork_source.${field} must be an https:// URL or null`);
        }
      }
      if (src.provider === "libretro_thumbnails" && (!src.index_url || !src.base_url)) {
        err("libretro_thumbnails artwork_source requires index_url and base_url");
      }
      if (
        (src.provider === "gametdb" || src.provider === "x360db") &&
        (!src.index_url || !src.image_template)
      ) {
        err(`${src.provider} artwork_source requires index_url and image_template`);
      }
      if (
        src.provider === "ps_store" &&
        (!src.search_url || !src.search_url.includes("{query}"))
      ) {
        err("ps_store artwork_source requires search_url containing '{query}'");
      }
      if (src.provider === "titledb" && !src.index_url) {
        err("titledb artwork_source requires index_url");
      }
    }
  }

  const r = entry.recompiler;
  if (!r || typeof r !== "object") {
    err("missing recompiler object");
    return errors;
  }

  if (typeof r.command !== "string" || !r.command.trim()) {
    err("recompiler.command is required");
  }
  if (!Array.isArray(r.args_template) || r.args_template.length === 0) {
    err("recompiler.args_template must be a non-empty string array");
  }
  if (!Array.isArray(r.inputs) || r.inputs.length === 0) {
    err("recompiler.inputs must be a non-empty array");
  }

  const declaredKeys = new Set();
  for (const field of r.inputs || []) {
    if (typeof field.key !== "string" || !/^[a-z0-9_]+$/.test(field.key)) {
      err(`invalid input key '${field.key}'`);
    }
    if (declaredKeys.has(field.key)) {
      err(`duplicate input key '${field.key}'`);
    }
    declaredKeys.add(field.key);
    if (!ALLOWED_INPUT_KINDS.has(field.kind)) {
      err(`invalid input kind '${field.kind}' for '${field.key}'`);
    }
    if (
      field.default_dir !== undefined &&
      field.default_dir !== null &&
      (typeof field.default_dir !== "string" ||
        !FOLDER_TOKEN_REGEX.test(field.default_dir) ||
        field.default_dir.includes(".."))
    ) {
      err(
        `input '${field.key}' default_dir must start with a folder token ($ROMS, $BIOS, $KEYS, $FIRMWARE, $SAVES, $MODS)`
      );
    }
  }

  const placeholderRegex = /\{([a-zA-Z0-9_]+)\}/g;
  for (const arg of r.args_template || []) {
    for (const match of arg.matchAll(placeholderRegex)) {
      if (!declaredKeys.has(match[1])) {
        err(`args_template placeholder '{${match[1]}}' has no matching input definition`);
      }
    }
  }
  if (typeof r.expected_output_binary === "string") {
    for (const match of r.expected_output_binary.matchAll(placeholderRegex)) {
      if (!declaredKeys.has(match[1])) {
        err(`expected_output_binary placeholder '{${match[1]}}' has no matching input definition`);
      }
    }
  }

  const inst = r.install;
  if (!inst || typeof inst !== "object") {
    err("recompiler.install is required");
  } else {
    if (!ALLOWED_INSTALL_METHODS.has(inst.method)) {
      err(`invalid install.method '${inst.method}'`);
    }
    if (
      typeof inst.install_dir !== "string" ||
      !inst.install_dir.startsWith("~/.local/share/hand-compiled/tools/")
    ) {
      err("install.install_dir must reside under ~/.local/share/hand-compiled/tools/");
    }
    if (typeof inst.check_binary !== "string" || !inst.check_binary.trim()) {
      err("install.check_binary is required");
    }
    if (Array.isArray(inst.post_install_commands)) {
      if (inst.post_install_commands.some((cmd) => REMOTE_PIPE_REGEX.test(cmd))) {
        err("piping remote scripts to sh/bash is prohibited");
      }
      if (inst.post_install_commands.some((cmd) => RAW_PKG_MGR_REGEX.test(cmd))) {
        err(
          "raw package-manager install commands are prohibited in post_install_commands; declare them in 'dependencies' instead"
        );
      }
    }
  }

  validateDependenciesBlock(entry.dependencies, registry, err, {
    kind: "recompiler",
    method: inst?.method,
  });

  validateUpdateSpec(r.update, err, "recompiler.update");

  return errors;
}

function validatePort(entry, filename, registry) {
  const errors = [];
  const err = (msg) => errors.push(`ports/${filename}: ${msg}`);

  if (entry.schema_version !== 1) err("schema_version must be 1");
  if (typeof entry.id !== "string" || !SAFE_ID_REGEX.test(entry.id)) {
    err("id must match ^[a-z0-9][a-z0-9-]{1,48}$");
  }
  if (filename !== `${entry.id}.json`) {
    err(`filename must match id (${entry.id}.json)`);
  }
  if (typeof entry.name !== "string" || entry.name.trim().length < 2) {
    err("name is required");
  }
  if (typeof entry.game_title !== "string" || entry.game_title.trim().length < 2) {
    err("game_title is required");
  }
  if (!ALLOWED_PLATFORMS.has(entry.platform)) {
    err(`unsupported platform '${entry.platform}'`);
  }
  if (typeof entry.description !== "string" || entry.description.length < 10) {
    err("description must be at least 10 characters");
  }
  if (typeof entry.repo_url !== "string" || !SAFE_REPO_REGEX.test(entry.repo_url)) {
    err("repo_url must be a valid https:// GitHub, GitLab, or Codeberg URL");
  }
  if (
    entry.cover_art !== undefined &&
    entry.cover_art !== null &&
    (typeof entry.cover_art !== "string" || !entry.cover_art.startsWith("https://"))
  ) {
    err("cover_art must be an https:// URL or null");
  }

  const inst = entry.install;
  if (!inst || typeof inst !== "object") {
    err("install object is required");
    return errors;
  }
  if (!ALLOWED_PORT_STRATEGIES.has(inst.strategy)) {
    err(`invalid install.strategy '${inst.strategy}'`);
  }
  if (
    inst.strategy === "github_release" ||
    inst.strategy === "github_release_flatpak" ||
    inst.strategy === "windows_proton"
  ) {
    if (typeof inst.asset_pattern !== "string" || !inst.asset_pattern.trim()) {
      err("asset_pattern is required for GitHub release strategies");
    } else {
      try {
        new RegExp(inst.asset_pattern, "i");
      } catch (e) {
        err(`invalid asset_pattern regex: ${e.message}`);
      }
    }
  }
  if (inst.strategy === "github_release_flatpak") {
    if (typeof inst.flatpak_app_id !== "string" || !inst.flatpak_app_id.includes(".")) {
      err("flatpak_app_id is required for github_release_flatpak");
    }
  }
  if (inst.strategy === "build_recipe") {
    if (!Array.isArray(inst.build_steps) || inst.build_steps.length === 0) {
      err("build_steps must be non-empty for build_recipe");
    }
    if (Array.isArray(inst.build_steps)) {
      if (inst.build_steps.some((cmd) => REMOTE_PIPE_REGEX.test(cmd))) {
        err("piping remote scripts to sh/bash is prohibited in build_steps");
      }
      if (inst.build_steps.some((cmd) => RAW_PKG_MGR_REGEX.test(cmd))) {
        err(
          "raw package-manager install commands are prohibited in build_steps; declare them in 'dependencies' instead"
        );
      }
    }
  }

  validateDependenciesBlock(entry.dependencies, registry, err, {
    kind: "port",
    strategy: inst.strategy,
  });

  validateUpdateSpec(entry.update, err, "update");

  if (!Array.isArray(entry.required_files) || entry.required_files.length === 0) {
    err("required_files must be a non-empty array declaring expected user files and default_dir tokens");
  } else {
    const seenFileIds = new Set();
    for (const rf of entry.required_files) {
      if (!rf || typeof rf !== "object") {
        err("required_files entries must be objects");
        continue;
      }
      if (typeof rf.id !== "string" || !/^[a-z0-9_]+$/.test(rf.id)) {
        err(`invalid required_files id '${rf.id}'`);
      } else if (seenFileIds.has(rf.id)) {
        err(`duplicate required_files id '${rf.id}'`);
      } else {
        seenFileIds.add(rf.id);
      }
      if (typeof rf.label !== "string" || rf.label.trim().length < 2) {
        err(`required_files[${rf.id}] missing label`);
      }
      if (rf.kind !== "file" && rf.kind !== "directory") {
        err(`required_files[${rf.id}] kind must be 'file' or 'directory'`);
      }
      if (
        typeof rf.default_dir !== "string" ||
        !FOLDER_TOKEN_REGEX.test(rf.default_dir) ||
        rf.default_dir.includes("..")
      ) {
        err(
          `required_files[${rf.id}] default_dir '${rf.default_dir}' must start with a folder token ($ROMS, $BIOS, $KEYS, $FIRMWARE, $SAVES, $MODS)`
        );
      }
      if (typeof rf.required !== "boolean") {
        err(`required_files[${rf.id}] missing boolean 'required'`);
      }
    }
  }

  return errors;
}

function loadDir(dirPath, validator, registry) {
  if (!fs.existsSync(dirPath)) return { entries: [], errors: [] };
  const files = fs
    .readdirSync(dirPath)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const entries = [];
  const errors = [];
  const seenIds = new Set();

  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    } catch (e) {
      errors.push(`${path.basename(dirPath)}/${file}: invalid JSON (${e.message})`);
      continue;
    }
    const errs = validator(parsed, file, registry);
    if (errs.length > 0) {
      errors.push(...errs);
      continue;
    }
    if (seenIds.has(parsed.id)) {
      errors.push(`${path.basename(dirPath)}/${file}: duplicate id '${parsed.id}'`);
      continue;
    }
    seenIds.add(parsed.id);
    entries.push(parsed);
  }
  return { entries, errors };
}

const depResult = loadAndValidateDependencies();
const recompResult = loadDir(RECOMPILERS_DIR, validateRecompiler, depResult.registry);
const portResult = loadDir(PORTS_DIR, validatePort, depResult.registry);
const allErrors = [...depResult.errors, ...recompResult.errors, ...portResult.errors];

if (allErrors.length > 0) {
  console.error("Catalog validation failed:\n");
  for (const e of allErrors) console.error(`  - ${e}`);
  process.exit(1);
}

const PLATFORM_PRIORITY = [
  "Switch",
  "PSP",
  "PS1",
  "PS2",
  "PS3",
  "PS4",
  "PS Vita",
  "N64",
  "GameCube",
  "Wii",
  "Xbox",
  "Xbox 360",
  "Dreamcast",
  "3DS",
  "Multi",
];

const sortByPlatformThenName = (a, b) => {
  const pa = PLATFORM_PRIORITY.indexOf(a.platform);
  const pb = PLATFORM_PRIORITY.indexOf(b.platform);
  if (pa !== pb) return pa - pb;
  return a.name.localeCompare(b.name);
};

recompResult.entries.sort(sortByPlatformThenName);
portResult.entries.sort(sortByPlatformThenName);

const stripSchemaKey = (obj) => {
  const { $schema, ...rest } = obj;
  return rest;
};

const catalog = {
  catalog_version: 3,
  repository: "https://github.com/no5tyle/hand-compiled-catalog",
  counts: {
    ports: portResult.entries.length,
    recompilers: recompResult.entries.length,
    dependencies: Object.keys(depResult.registry).length,
  },
  dependencies: depResult.registry,
  recompilers: recompResult.entries.map(stripSchemaKey),
  ports: portResult.entries.map(stripSchemaKey),
};

const serialized = `${JSON.stringify(catalog, null, 2)}\n`;

function syncSchemaEnums(schemaPath, registry) {
  if (!fs.existsSync(schemaPath)) return { current: "", updated: "" };
  const current = fs.readFileSync(schemaPath, "utf8");
  const doc = JSON.parse(current);
  const allDepIds = Object.keys(registry).sort();
  const sourceToolIds = Object.entries(registry)
    .filter(([, def]) => def.kind === "source_tool")
    .map(([id]) => id)
    .sort();

  if (doc.$defs?.dep_spec?.anyOf?.[0]) {
    doc.$defs.dep_spec.anyOf[0].enum = allDepIds;
  }
  if (doc.$defs?.source_tool_id) {
    doc.$defs.source_tool_id.enum = sourceToolIds;
  }
  return { current, updated: `${JSON.stringify(doc, null, 2)}\n` };
}

function formatPortDelivery(port) {
  if (port.install.strategy === "build_recipe") return "Source Build Recipe";
  if (port.install.strategy === "github_release_flatpak") return "Flatpak Bundle";
  if (port.install.strategy === "windows_proton") return "Windows (Proton)";
  const pat = (port.install.asset_pattern || "").toLowerCase();
  if (pat.includes("appimage")) return "AppImage";
  if (pat.includes("tar")) return "Linux Tarball";
  return "Linux Zip";
}

function repoSlug(url) {
  return url.replace(/^https:\/\/(github|gitlab|codeberg)\.(com|org)\//, "").replace(/\/$/, "");
}

function renderCatalogReadme(existingReadme, ports, recompilers) {
  const portsBlock = [
    "<!-- CATALOG:PORTS:START -->",
    `## Playable Game Ports (\`ports/\` — ${ports.length} Entries)`,
    "",
    "| Port | Original Game | Console | Linux Delivery | Upstream |",
    "| :--- | :--- | :---: | :--- | :--- |",
    ...ports.map(
      (p) =>
        `| **${p.name}** | ${p.game_title} | \`${p.platform}\` | ${formatPortDelivery(p)} | [${repoSlug(p.repo_url)}](${p.repo_url}) |`
    ),
    "<!-- CATALOG:PORTS:END -->",
  ].join("\n");

  const recompBlock = [
    "<!-- CATALOG:RECOMPILERS:START -->",
    `## Generic CLI Recompilers (\`recompilers/\` — ${recompilers.length} Tools)`,
    "",
    "| Tool | Console | Install Method | Upstream |",
    "| :--- | :---: | :--- | :--- |",
    ...recompilers.map(
      (r) =>
        `| **${r.name}** | \`${r.platform}\` | \`${r.recompiler.install.method}\` | [${repoSlug(r.repo_url)}](${r.repo_url}) |`
    ),
    "<!-- CATALOG:RECOMPILERS:END -->",
  ].join("\n");

  let next = existingReadme;
  const portsRe = /<!-- CATALOG:PORTS:START -->[\s\S]*?<!-- CATALOG:PORTS:END -->/;
  const recompRe = /<!-- CATALOG:RECOMPILERS:START -->[\s\S]*?<!-- CATALOG:RECOMPILERS:END -->/;
  if (portsRe.test(next)) {
    next = next.replace(portsRe, portsBlock);
  }
  if (recompRe.test(next)) {
    next = next.replace(recompRe, recompBlock);
  }
  return next;
}

// --- Aggregate community performance reports into scores.json ---
function scoreToTier(score) {
  if (score >= 92) return "platinum";
  if (score >= 78) return "gold";
  if (score >= 62) return "silver";
  if (score >= 35) return "bronze";
  return "borked";
}

function slugifyGameName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

const VALID_COMPILE_STATUSES = new Set([
  "compiled",
  "compiled_with_patches",
  "failed",
]);

function aggregateReportList(validReports) {
  const avgScore = Math.round(
    validReports.reduce((acc, r) => acc + RATING_WEIGHTS[r.rating], 0) /
      validReports.length
  );
  const fpsValues = validReports
    .map((r) => r.fps_avg)
    .filter((v) => typeof v === "number" && v > 0);
  const avgFps =
    fpsValues.length > 0
      ? Math.round(fpsValues.reduce((a, b) => a + b, 0) / fpsValues.length)
      : null;
  const tdpValues = validReports
    .map((r) => r.tdp_watts)
    .filter((v) => typeof v === "number" && v > 0);
  const avgTdp =
    tdpValues.length > 0
      ? Math.round(tdpValues.reduce((a, b) => a + b, 0) / tdpValues.length)
      : null;

  const byHardware = {};
  for (const r of validReports) {
    if (!byHardware[r.hardware]) byHardware[r.hardware] = [];
    byHardware[r.hardware].push(r);
  }
  const hardwareSummary = {};
  for (const [hw, list] of Object.entries(byHardware)) {
    const hwScore = Math.round(
      list.reduce((a, r) => a + RATING_WEIGHTS[r.rating], 0) / list.length
    );
    const hwFps = list
      .map((r) => r.fps_avg)
      .filter((v) => typeof v === "number" && v > 0);
    const hwTdp = list
      .map((r) => r.tdp_watts)
      .filter((v) => typeof v === "number" && v > 0);
    hardwareSummary[hw] = {
      tier: scoreToTier(hwScore),
      score: hwScore,
      report_count: list.length,
      avg_fps:
        hwFps.length > 0
          ? Math.round(hwFps.reduce((a, b) => a + b, 0) / hwFps.length)
          : null,
      avg_tdp_watts:
        hwTdp.length > 0
          ? Math.round(hwTdp.reduce((a, b) => a + b, 0) / hwTdp.length)
          : null,
    };
  }

  return {
    tier: scoreToTier(avgScore),
    score: avgScore,
    report_count: validReports.length,
    avg_fps: avgFps,
    avg_tdp_watts: avgTdp,
    by_hardware: hardwareSummary,
    reports: validReports,
  };
}

function buildScores(validPortIds, validRecompilerIds) {
  const portsScores = {};
  const recompilersScores = {};
  const reportErrors = [];

  if (fs.existsSync(REPORTS_DIR)) {
    const files = fs
      .readdirSync(REPORTS_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort();

    for (const file of files) {
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(path.join(REPORTS_DIR, file), "utf8"));
      } catch (e) {
        reportErrors.push(`reports/${file}: invalid JSON (${e.message})`);
        continue;
      }
      if (!validPortIds.has(parsed.port_id)) {
        reportErrors.push(`reports/${file}: unknown port_id '${parsed.port_id}'`);
        continue;
      }
      if (file !== `${parsed.port_id}.json`) {
        reportErrors.push(`reports/${file}: filename must match port_id`);
        continue;
      }
      if (!Array.isArray(parsed.reports) || parsed.reports.length === 0) {
        reportErrors.push(`reports/${file}: reports must be a non-empty array`);
        continue;
      }

      const validReports = [];
      for (const r of parsed.reports) {
        if (!Object.prototype.hasOwnProperty.call(RATING_WEIGHTS, r.rating)) {
          reportErrors.push(`reports/${file}: invalid rating '${r.rating}'`);
          continue;
        }
        if (typeof r.hardware !== "string" || typeof r.os !== "string") {
          reportErrors.push(`reports/${file}: report missing hardware or os`);
          continue;
        }
        validReports.push(r);
      }

      if (validReports.length === 0) continue;

      portsScores[parsed.port_id] = {
        port_id: parsed.port_id,
        ...aggregateReportList(validReports),
      };
    }
  }

  if (fs.existsSync(RECOMPILER_REPORTS_DIR)) {
    const files = fs
      .readdirSync(RECOMPILER_REPORTS_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort();

    for (const file of files) {
      let parsed;
      try {
        parsed = JSON.parse(
          fs.readFileSync(path.join(RECOMPILER_REPORTS_DIR, file), "utf8")
        );
      } catch (e) {
        reportErrors.push(`recompiler-reports/${file}: invalid JSON (${e.message})`);
        continue;
      }
      if (!validRecompilerIds.has(parsed.recompiler_id)) {
        reportErrors.push(
          `recompiler-reports/${file}: unknown recompiler_id '${parsed.recompiler_id}'`
        );
        continue;
      }
      if (file !== `${parsed.recompiler_id}.json`) {
        reportErrors.push(
          `recompiler-reports/${file}: filename must match recompiler_id`
        );
        continue;
      }
      if (!Array.isArray(parsed.games)) {
        reportErrors.push(`recompiler-reports/${file}: games must be an array`);
        continue;
      }

      const gamesMap = {};
      let totalForCompiler = 0;
      for (const g of parsed.games) {
        if (!g || typeof g.game_name !== "string" || g.game_name.trim().length < 2) {
          reportErrors.push(`recompiler-reports/${file}: game entry missing game_name`);
          continue;
        }
        if (!Array.isArray(g.reports) || g.reports.length === 0) {
          reportErrors.push(
            `recompiler-reports/${file}: game '${g.game_name}' must have a non-empty reports array`
          );
          continue;
        }
        const validReports = [];
        for (const r of g.reports) {
          if (!Object.prototype.hasOwnProperty.call(RATING_WEIGHTS, r.rating)) {
            reportErrors.push(
              `recompiler-reports/${file} (${g.game_name}): invalid rating '${r.rating}'`
            );
            continue;
          }
          if (
            r.compile_status !== undefined &&
            r.compile_status !== null &&
            !VALID_COMPILE_STATUSES.has(r.compile_status)
          ) {
            reportErrors.push(
              `recompiler-reports/${file} (${g.game_name}): invalid compile_status '${r.compile_status}'`
            );
            continue;
          }
          if (typeof r.hardware !== "string" || typeof r.os !== "string") {
            reportErrors.push(
              `recompiler-reports/${file} (${g.game_name}): report missing hardware or os`
            );
            continue;
          }
          validReports.push(r);
        }
        if (validReports.length === 0) continue;

        const slug = slugifyGameName(g.game_name);
        gamesMap[slug] = {
          game_name: g.game_name.trim(),
          slug,
          ...aggregateReportList(validReports),
        };
        totalForCompiler += validReports.length;
      }

      if (Object.keys(gamesMap).length > 0) {
        recompilersScores[parsed.recompiler_id] = {
          recompiler_id: parsed.recompiler_id,
          game_count: Object.keys(gamesMap).length,
          report_count: totalForCompiler,
          games: gamesMap,
        };
      }
    }
  }

  return {
    scoresDoc: {
      scores_version: 1,
      portal_url: "https://no5tyle.github.io/hand-compiled-catalog/",
      ports: portsScores,
      recompilers: recompilersScores,
    },
    reportErrors,
  };
}

const validPortIds = new Set(portResult.entries.map((p) => p.id));
const validRecompilerIds = new Set(recompResult.entries.map((r) => r.id));
const { scoresDoc, reportErrors } = buildScores(validPortIds, validRecompilerIds);
if (reportErrors.length > 0) {
  console.error("Performance report validation failed:\n");
  for (const e of reportErrors) console.error(`  - ${e}`);
  process.exit(1);
}

const serializedScores = `${JSON.stringify(scoresDoc, null, 2)}\n`;
const currentReadme = fs.existsSync(README_PATH)
  ? fs.readFileSync(README_PATH, "utf8")
  : "";
const updatedReadme = renderCatalogReadme(
  currentReadme,
  portResult.entries,
  recompResult.entries
);
const portSchemaSync = syncSchemaEnums(PORT_SCHEMA_PATH, depResult.registry);
const recompSchemaSync = syncSchemaEnums(RECOMP_SCHEMA_PATH, depResult.registry);

if (CHECK_ONLY) {
  const current = fs.existsSync(OUTPUT_PATH)
    ? fs.readFileSync(OUTPUT_PATH, "utf8")
    : "";
  const currentScores = fs.existsSync(SCORES_OUTPUT_PATH)
    ? fs.readFileSync(SCORES_OUTPUT_PATH, "utf8")
    : "";
  if (
    current !== serialized ||
    currentScores !== serializedScores ||
    currentReadme !== updatedReadme ||
    portSchemaSync.current !== portSchemaSync.updated ||
    recompSchemaSync.current !== recompSchemaSync.updated
  ) {
    console.error(
      "catalog.json, scores.json, schema enums, or README.md tables are out of date. Run `node scripts/build-catalog.mjs` and commit."
    );
    process.exit(1);
  }
  console.log(
    `Validated ${Object.keys(depResult.registry).length} dependencies, ${recompResult.entries.length} recompilers, ${portResult.entries.length} ports, and ${Object.keys(scoresDoc.ports).length} scored ports.`
  );
} else {
  fs.writeFileSync(OUTPUT_PATH, serialized, "utf8");
  fs.writeFileSync(SCORES_OUTPUT_PATH, serializedScores, "utf8");
  if (updatedReadme !== currentReadme) {
    fs.writeFileSync(README_PATH, updatedReadme, "utf8");
  }
  if (portSchemaSync.updated && portSchemaSync.updated !== portSchemaSync.current) {
    fs.writeFileSync(PORT_SCHEMA_PATH, portSchemaSync.updated, "utf8");
  }
  if (recompSchemaSync.updated && recompSchemaSync.updated !== recompSchemaSync.current) {
    fs.writeFileSync(RECOMP_SCHEMA_PATH, recompSchemaSync.updated, "utf8");
  }
  console.log(
    `Validated ${Object.keys(depResult.registry).length} dependencies, ${recompResult.entries.length} recompilers, ${portResult.entries.length} ports, and ${Object.keys(scoresDoc.ports).length} scored ports; wrote catalog.json, scores.json, schemas, and README.md.`
  );
}
