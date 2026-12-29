#!/usr/bin/env node
/**
 * Validates every `recompilers/*.json` and `ports/*.json` entry against
 * Hand Compiled's contract and builds the merged `catalog.json` index.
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
const PORTS_DIR = path.join(ROOT, "ports");
const REPORTS_DIR = path.join(ROOT, "reports");
const OUTPUT_PATH = path.join(ROOT, "catalog.json");
const SCORES_OUTPUT_PATH = path.join(ROOT, "scores.json");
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
  "build_recipe",
]);

const ALLOWED_INPUT_KINDS = new Set(["directory", "file", "text"]);
const SAFE_REPO_REGEX =
  /^https:\/\/(github\.com|gitlab\.com|codeberg\.org)\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/;
const SAFE_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,48}$/;

function validateRecompiler(entry, filename) {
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
    if (
      Array.isArray(inst.post_install_commands) &&
      inst.post_install_commands.some((cmd) => /curl\s+.*\|\s*(sh|bash)/i.test(cmd))
    ) {
      err("piping remote scripts to sh/bash is prohibited");
    }
  }

  return errors;
}

function validatePort(entry, filename) {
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
  if (inst.strategy === "github_release" || inst.strategy === "github_release_flatpak") {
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
    if (
      Array.isArray(inst.build_steps) &&
      inst.build_steps.some((cmd) => /curl\s+.*\|\s*(sh|bash)/i.test(cmd))
    ) {
      err("piping remote scripts to sh/bash is prohibited in build_steps");
    }
  }

  return errors;
}

function loadDir(dirPath, validator) {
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
    const errs = validator(parsed, file);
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

const recompResult = loadDir(RECOMPILERS_DIR, validateRecompiler);
const portResult = loadDir(PORTS_DIR, validatePort);
const allErrors = [...recompResult.errors, ...portResult.errors];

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

const catalog = {
  catalog_version: 2,
  repository: "https://github.com/no5tyle/hand-compiled-catalog",
  recompilers: recompResult.entries,
  ports: portResult.entries,
};

const serialized = `${JSON.stringify(catalog, null, 2)}\n`;

// --- Aggregate community performance reports into scores.json ---
function scoreToTier(score) {
  if (score >= 92) return "platinum";
  if (score >= 78) return "gold";
  if (score >= 62) return "silver";
  if (score >= 35) return "bronze";
  return "borked";
}

function buildScores(validPortIds) {
  const portsScores = {};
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

      // Per-hardware breakdown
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

      portsScores[parsed.port_id] = {
        port_id: parsed.port_id,
        tier: scoreToTier(avgScore),
        score: avgScore,
        report_count: validReports.length,
        avg_fps: avgFps,
        avg_tdp_watts: avgTdp,
        by_hardware: hardwareSummary,
        reports: validReports,
      };
    }
  }

  return {
    scoresDoc: {
      scores_version: 1,
      portal_url: "https://no5tyle.github.io/hand-compiled-catalog/",
      ports: portsScores,
    },
    reportErrors,
  };
}

const validPortIds = new Set(portResult.entries.map((p) => p.id));
const { scoresDoc, reportErrors } = buildScores(validPortIds);
if (reportErrors.length > 0) {
  console.error("Performance report validation failed:\n");
  for (const e of reportErrors) console.error(`  - ${e}`);
  process.exit(1);
}

const serializedScores = `${JSON.stringify(scoresDoc, null, 2)}\n`;

if (CHECK_ONLY) {
  const current = fs.existsSync(OUTPUT_PATH)
    ? fs.readFileSync(OUTPUT_PATH, "utf8")
    : "";
  const currentScores = fs.existsSync(SCORES_OUTPUT_PATH)
    ? fs.readFileSync(SCORES_OUTPUT_PATH, "utf8")
    : "";
  if (current !== serialized || currentScores !== serializedScores) {
    console.error(
      "catalog.json or scores.json is out of date. Run `node scripts/build-catalog.mjs` and commit."
    );
    process.exit(1);
  }
  console.log(
    `Validated ${recompResult.entries.length} recompilers, ${portResult.entries.length} ports, and ${Object.keys(scoresDoc.ports).length} scored ports.`
  );
} else {
  fs.writeFileSync(OUTPUT_PATH, serialized, "utf8");
  fs.writeFileSync(SCORES_OUTPUT_PATH, serializedScores, "utf8");
  console.log(
    `Validated ${recompResult.entries.length} recompilers, ${portResult.entries.length} ports, and ${Object.keys(scoresDoc.ports).length} scored ports; wrote catalog.json and scores.json.`
  );
}
