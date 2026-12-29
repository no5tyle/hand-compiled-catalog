#!/usr/bin/env node
/**
 * Validates every `recompilers/*.json` entry against Hand Compiled's contract
 * and builds the merged `catalog.json` index fetched by the launcher.
 *
 * Usage:
 *   node scripts/build-catalog.mjs          # validate + write catalog.json
 *   node scripts/build-catalog.mjs --check  # validate + fail if catalog.json is stale
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RECOMPILERS_DIR = path.join(ROOT, "recompilers");
const OUTPUT_PATH = path.join(ROOT, "catalog.json");
const CHECK_ONLY = process.argv.includes("--check");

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

const ALLOWED_INPUT_KINDS = new Set(["directory", "file", "text"]);
const SAFE_REPO_REGEX =
  /^https:\/\/(github\.com|gitlab\.com|codeberg\.org)\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
const SAFE_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,48}$/;

function validateEntry(entry, filename) {
  const errors = [];
  const err = (msg) => errors.push(`${filename}: ${msg}`);

  if (entry.schema_version !== 1) err("schema_version must be 1");
  if (typeof entry.id !== "string" || !SAFE_ID_REGEX.test(entry.id)) {
    err("id must match ^[a-z0-9][a-z0-9-]{1,48}$");
  }
  const expectedFilename = `${entry.id}.json`;
  if (filename !== expectedFilename) {
    err(`filename must match id (${expectedFilename})`);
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
    err("repo_url must be a valid https:// GitHub, GitLab, or Codeberg repository URL");
  }
  if (entry.mode !== "cli_recompiler") {
    err("mode must be 'cli_recompiler'");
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
  }

  // Verify every {placeholder} in args_template and expected_output_binary matches a declared input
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

  // Validate install spec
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
    if (
      Array.isArray(inst.post_install_commands) &&
      inst.post_install_commands.some((cmd) => /curl\s+.*\|\s*(sh|bash)/i.test(cmd))
    ) {
      err("piping remote scripts to sh/bash is prohibited in post_install_commands");
    }
  }

  return errors;
}

const files = fs
  .readdirSync(RECOMPILERS_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();

const entries = [];
const allErrors = [];
const seenIds = new Set();

for (const file of files) {
  const fullPath = path.join(RECOMPILERS_DIR, file);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  } catch (e) {
    allErrors.push(`${file}: invalid JSON (${e.message})`);
    continue;
  }

  const errs = validateEntry(parsed, file);
  if (errs.length > 0) {
    allErrors.push(...errs);
    continue;
  }
  if (seenIds.has(parsed.id)) {
    allErrors.push(`${file}: duplicate id '${parsed.id}'`);
    continue;
  }
  seenIds.add(parsed.id);
  entries.push(parsed);
}

if (allErrors.length > 0) {
  console.error("Catalog validation failed:\n");
  for (const e of allErrors) console.error(`  - ${e}`);
  process.exit(1);
}

// Sort deterministically by platform priority, then name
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

entries.sort((a, b) => {
  const pa = PLATFORM_PRIORITY.indexOf(a.platform);
  const pb = PLATFORM_PRIORITY.indexOf(b.platform);
  if (pa !== pb) return pa - pb;
  return a.name.localeCompare(b.name);
});

const catalog = {
  catalog_version: 1,
  repository: "https://github.com/no5tyle/hand-compiled-catalog",
  recompilers: entries,
};

const serialized = `${JSON.stringify(catalog, null, 2)}\n`;

if (CHECK_ONLY) {
  const current = fs.existsSync(OUTPUT_PATH)
    ? fs.readFileSync(OUTPUT_PATH, "utf8")
    : "";
  if (current !== serialized) {
    console.error(
      "catalog.json is out of date. Run `node scripts/build-catalog.mjs` and commit the updated catalog.json."
    );
    process.exit(1);
  }
  console.log(`Validated ${entries.length} recompilers; catalog.json is up to date.`);
} else {
  fs.writeFileSync(OUTPUT_PATH, serialized, "utf8");
  console.log(`Validated ${entries.length} recompilers and wrote catalog.json.`);
}
