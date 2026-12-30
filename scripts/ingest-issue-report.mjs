#!/usr/bin/env node
/**
 * Parses a structured GitHub Issue Form (`performance-report.yml` or `recompiler-report.yml`)
 * body, validates it against `ports/<port_id>.json` or `recompilers/<recompiler_id>.json`,
 * appends it to `reports/<port_id>.json` or `recompiler-reports/<recompiler_id>.json`,
 * and regenerates `scores.json`.
 *
 * Environment variables (set by `.github/workflows/approve-report.yml`):
 *   ISSUE_BODY    - Raw markdown body from GitHub Issue Form
 *   ISSUE_NUMBER  - GitHub issue number (used for idempotency)
 *   ISSUE_AUTHOR  - GitHub username of submitter (optional)
 *
 * Self-test mode (no repo mutations):
 *   node scripts/ingest-issue-report.mjs --self-test
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const PORTS_DIR = path.join(ROOT, "ports");
const RECOMPILERS_DIR = path.join(ROOT, "recompilers");
const REPORTS_DIR = path.join(ROOT, "reports");
const RECOMPILER_REPORTS_DIR = path.join(ROOT, "recompiler-reports");

const VALID_RATINGS = new Set(["platinum", "gold", "silver", "bronze", "borked"]);
const VALID_COMPILE_STATUSES = new Set([
  "compiled",
  "compiled_with_patches",
  "failed",
]);

/**
 * Parses GitHub Issue Form markdown (`### Heading\n\nValue`) into a map of
 * lowercase heading -> trimmed value (null when `_No response_` or empty).
 */
export function parseIssueFormBody(markdown) {
  const fields = new Map();
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  let currentKey = null;
  let buffer = [];

  const flush = () => {
    if (!currentKey) return;
    const raw = buffer.join("\n").trim();
    const cleaned = !raw || raw === "_No response_" ? null : raw;
    fields.set(currentKey.toLowerCase(), cleaned);
  };

  for (const line of lines) {
    const headingMatch = line.match(/^###\s+(.+?)\s*$/);
    if (headingMatch) {
      flush();
      currentKey = headingMatch[1];
      buffer = [];
    } else if (currentKey) {
      buffer.push(line);
    }
  }
  flush();
  return fields;
}

function parsePositiveInt(raw, fieldName, required) {
  if (raw === null || raw === undefined || raw === "") {
    if (required) throw new Error(`Missing required numeric field: ${fieldName}`);
    return null;
  }
  const m = String(raw).match(/\d+/);
  if (!m) {
    if (required) throw new Error(`Invalid number for ${fieldName}: '${raw}'`);
    return null;
  }
  const val = Number.parseInt(m[0], 10);
  if (!Number.isFinite(val) || val <= 0) {
    if (required) throw new Error(`${fieldName} must be > 0 (got '${raw}')`);
    return null;
  }
  return val;
}

export function buildReportFromIssue({
  body,
  issueNumber,
  issueAuthor,
  portsDir = PORTS_DIR,
  recompilersDir = RECOMPILERS_DIR,
}) {
  const fields = parseIssueFormBody(body);

  const isRecompilerReport =
    fields.has("recompiler id") && !fields.has("port id");

  if (isRecompilerReport) {
    const recompilerId = (fields.get("recompiler id") || "").trim().toLowerCase();
    if (!recompilerId) throw new Error("Missing 'Recompiler ID' field.");
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(recompilerId)) {
      throw new Error(`Invalid Recompiler ID format: '${recompilerId}'.`);
    }
    const recompPath = path.join(recompilersDir, `${recompilerId}.json`);
    if (!fs.existsSync(recompPath)) {
      throw new Error(
        `Unknown Recompiler ID '${recompilerId}'. Expected recompilers/${recompilerId}.json.`
      );
    }

    const gameName = (fields.get("game name") || "").replace(/\s+/g, " ").trim();
    if (!gameName || gameName.length < 2 || gameName.length > 140) {
      throw new Error("Missing or invalid 'Game Name'.");
    }

    const compileStatus = (fields.get("compile status") || "compiled")
      .trim()
      .toLowerCase();
    if (!VALID_COMPILE_STATUSES.has(compileStatus)) {
      throw new Error(
        `Invalid Compile Status '${compileStatus}'. Expected: ${[...VALID_COMPILE_STATUSES].join(", ")}.`
      );
    }

    const rawHardware = fields.get("hardware profile");
    if (!rawHardware) throw new Error("Missing 'Hardware Profile'.");
    const otherHardware = (
      fields.get('other hardware profile (if "other" selected above)') || ""
    )
      .replace(/\s+/g, " ")
      .trim();
    if (rawHardware.toLowerCase() === "other" && otherHardware.length < 2) {
      throw new Error(
        "Hardware Profile is 'Other' — please specify your device in 'Other Hardware Profile'."
      );
    }
    const hardware =
      rawHardware.toLowerCase() === "other"
        ? otherHardware.slice(0, 64)
        : rawHardware;

    const osName = fields.get("linux distribution");
    if (!osName) throw new Error("Missing 'Linux Distribution'.");

    const rating = (fields.get("compatibility & performance rating") || "")
      .trim()
      .toLowerCase();
    if (!VALID_RATINGS.has(rating)) {
      throw new Error(
        `Invalid rating '${rating}'. Expected one of: ${[...VALID_RATINGS].join(", ")}.`
      );
    }

    const fpsAvg = parsePositiveInt(
      fields.get("average fps (optional)") ??
        fields.get("average fps (optional if build failed)") ??
        fields.get("average fps"),
      "Average FPS",
      false
    );
    if (fpsAvg && fpsAvg > 1000) {
      throw new Error(`Average FPS looks implausible (${fpsAvg}).`);
    }

    const tdpWatts = parsePositiveInt(
      fields.get("typical tdp (watts, optional for handhelds)"),
      "Typical TDP",
      false
    );

    const resolution = fields.get("resolution");
    const verifiedVersion =
      fields.get("recompiler version / commit") ?? fields.get("port release version");
    const notesRaw =
      fields.get("notes & cli flags") ?? fields.get("notes & recommended settings");
    if (!notesRaw || notesRaw.length < 4) {
      throw new Error("Missing 'Notes & CLI Flags'.");
    }
    const notes = notesRaw.replace(/\s+/g, " ").trim().slice(0, 500);

    const today = new Date().toISOString().slice(0, 10);
    const report = {
      hardware,
      os: osName,
      compile_status: compileStatus,
      rating,
      fps_avg: fpsAvg,
      resolution: resolution || null,
      tdp_watts: tdpWatts,
      notes,
      verified_version: verifiedVersion || null,
      date: today,
    };
    if (issueNumber) report.issue_number = Number(issueNumber);
    if (issueAuthor) report.submitted_by = String(issueAuthor);

    return {
      kind: "recompiler",
      recompilerId,
      gameName,
      report,
    };
  }

  // Port performance report
  const portId = (fields.get("port id") || "").trim().toLowerCase();
  if (!portId) {
    throw new Error("Missing 'Port ID' field.");
  }
  if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(portId)) {
    throw new Error(`Invalid Port ID format: '${portId}'.`);
  }
  const portManifestPath = path.join(portsDir, `${portId}.json`);
  if (!fs.existsSync(portManifestPath)) {
    throw new Error(
      `Unknown Port ID '${portId}'. Expected a matching file at ports/${portId}.json.`
    );
  }

  const rawHardware = fields.get("hardware profile");
  if (!rawHardware) throw new Error("Missing 'Hardware Profile'.");
  const otherHardware = (
    fields.get('other hardware profile (if "other" selected above)') || ""
  )
    .replace(/\s+/g, " ")
    .trim();
  if (rawHardware.toLowerCase() === "other" && otherHardware.length < 2) {
    throw new Error(
      "Hardware Profile is 'Other' — please specify your device in 'Other Hardware Profile'."
    );
  }
  const hardware =
    rawHardware.toLowerCase() === "other"
      ? otherHardware.slice(0, 64)
      : rawHardware;

  const osName = fields.get("linux distribution");
  if (!osName) throw new Error("Missing 'Linux Distribution'.");

  const rating = (fields.get("compatibility & performance rating") || "")
    .trim()
    .toLowerCase();
  if (!VALID_RATINGS.has(rating)) {
    throw new Error(
      `Invalid rating '${rating}'. Expected one of: ${[...VALID_RATINGS].join(", ")}.`
    );
  }

  const fpsAvg = parsePositiveInt(
    fields.get("average fps (optional)") ?? fields.get("average fps"),
    "Average FPS",
    false
  );
  if (fpsAvg && fpsAvg > 1000) {
    throw new Error(`Average FPS looks implausible (${fpsAvg}).`);
  }

  const tdpWatts = parsePositiveInt(
    fields.get("typical tdp (watts, optional for handhelds)"),
    "Typical TDP",
    false
  );

  const resolution = fields.get("resolution");
  const verifiedVersion = fields.get("port release version");
  const notesRaw = fields.get("notes & recommended settings");
  if (!notesRaw || notesRaw.length < 4) {
    throw new Error("Missing 'Notes & Recommended Settings'.");
  }
  const notes = notesRaw.replace(/\s+/g, " ").trim().slice(0, 500);

  const today = new Date().toISOString().slice(0, 10);
  const report = {
    hardware,
    os: osName,
    rating,
    fps_avg: fpsAvg,
    resolution: resolution || null,
    tdp_watts: tdpWatts,
    notes,
    verified_version: verifiedVersion || null,
    date: today,
  };

  if (issueNumber) report.issue_number = Number(issueNumber);
  if (issueAuthor) report.submitted_by = String(issueAuthor);

  return { kind: "port", portId, report };
}

function runSelfTest() {
  const samplePortBody = `
### Port ID

zelda64-recompiled

### Hardware Profile

Steam Deck LCD

### Linux Distribution

CachyOS

### Compatibility & Performance Rating

platinum

### Average FPS

60 FPS

### Resolution

1280x800

### Typical TDP (Watts, optional for handhelds)

8W

### Port Release Version

1.2.2

### Notes & Recommended Settings

Locked 60 FPS in Gaming Mode with native controller support.
`;

  const portParsed = buildReportFromIssue({
    body: samplePortBody,
    issueNumber: 42,
    issueAuthor: "no5tyle",
  });
  if (portParsed.kind !== "port" || portParsed.portId !== "zelda64-recompiled") {
    throw new Error("portId mismatch");
  }
  if (portParsed.report.fps_avg !== 60) throw new Error("fps_avg mismatch");

  const noFpsParsed = buildReportFromIssue({
    body: samplePortBody.replace("### Average FPS\n\n60 FPS", "### Average FPS (optional)\n\n_No response_"),
    issueNumber: 46,
    issueAuthor: "tester",
  });
  if (noFpsParsed.report.fps_avg !== null) {
    throw new Error("Expected omitted Average FPS to parse as null");
  }

  const otherHwParsed = buildReportFromIssue({
    body: samplePortBody.replace(
      "Steam Deck LCD",
      'Other\n\n### Other Hardware Profile (if "Other" selected above)\n\nGPD Win 4'
    ),
    issueNumber: 44,
    issueAuthor: "tester",
  });
  if (otherHwParsed.report.hardware !== "GPD Win 4") {
    throw new Error("Other hardware profile override failed");
  }

  let rejectedOtherEmpty = false;
  try {
    buildReportFromIssue({
      body: samplePortBody.replace("Steam Deck LCD", "Other"),
      issueNumber: 45,
      issueAuthor: "tester",
    });
  } catch {
    rejectedOtherEmpty = true;
  }
  if (!rejectedOtherEmpty) {
    throw new Error("Expected 'Other' hardware without custom device name to throw");
  }

  const sampleRecompBody = `
### Recompiler ID

n64recomp

### Game Name

Super Mario 64

### Compile Status

compiled

### Hardware Profile

ROG Ally

### Linux Distribution

Bazzite

### Compatibility & Performance Rating

gold

### Average FPS (optional if build failed)

60

### Resolution

1280x720

### Typical TDP (Watts, optional for handhelds)

10W

### Recompiler Version / Commit

1.1.0

### Notes & CLI Flags

Compiled cleanly inside Fedora 42 Distrobox with standard TOML config.
`;

  const hasN64Recomp = fs.existsSync(path.join(RECOMPILERS_DIR, "n64recomp.json"));
  if (hasN64Recomp) {
    const recompParsed = buildReportFromIssue({
      body: sampleRecompBody,
      issueNumber: 77,
      issueAuthor: "no5tyle",
    });
    if (
      recompParsed.kind !== "recompiler" ||
      recompParsed.recompilerId !== "n64recomp" ||
      recompParsed.gameName !== "Super Mario 64" ||
      recompParsed.report.compile_status !== "compiled"
    ) {
      throw new Error("recompiler report parse mismatch");
    }
  } else {
    let recompRejected = false;
    try {
      buildReportFromIssue({
        body: sampleRecompBody,
        issueNumber: 77,
        issueAuthor: "no5tyle",
      });
    } catch {
      recompRejected = true;
    }
    if (!recompRejected) {
      throw new Error("Expected removed recompiler_id to throw");
    }
  }

  let rejected = false;
  try {
    buildReportFromIssue({
      body: samplePortBody.replace("zelda64-recompiled", "does-not-exist"),
      issueNumber: 43,
      issueAuthor: "tester",
    });
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error("Expected unknown port_id to throw");

  console.log("ingest-issue-report self-test passed (ports + CLI recompilers).");
}

if (process.argv.includes("--self-test")) {
  runSelfTest();
  process.exit(0);
}

try {
  const body = process.env.ISSUE_BODY || "";
  const issueNumber = process.env.ISSUE_NUMBER
    ? Number.parseInt(process.env.ISSUE_NUMBER, 10)
    : null;
  const issueAuthor = process.env.ISSUE_AUTHOR || null;

  const parsed = buildReportFromIssue({ body, issueNumber, issueAuthor });

  let targetRelPath;
  let summaryLabel;

  if (parsed.kind === "recompiler") {
    fs.mkdirSync(RECOMPILER_REPORTS_DIR, { recursive: true });
    const reportFile = path.join(
      RECOMPILER_REPORTS_DIR,
      `${parsed.recompilerId}.json`
    );
    let doc = { recompiler_id: parsed.recompilerId, games: [] };
    if (fs.existsSync(reportFile)) {
      doc = JSON.parse(fs.readFileSync(reportFile, "utf8"));
    }

    let gameEntry = doc.games.find(
      (g) => g.game_name.toLowerCase() === parsed.gameName.toLowerCase()
    );
    if (!gameEntry) {
      gameEntry = { game_name: parsed.gameName, reports: [] };
      doc.games.push(gameEntry);
    }

    const existingIdx =
      parsed.report.issue_number != null
        ? gameEntry.reports.findIndex(
            (r) => r.issue_number === parsed.report.issue_number
          )
        : -1;
    if (existingIdx >= 0) {
      gameEntry.reports[existingIdx] = parsed.report;
    } else {
      gameEntry.reports.push(parsed.report);
    }

    doc.games.sort((a, b) => a.game_name.localeCompare(b.game_name));
    fs.writeFileSync(reportFile, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
    targetRelPath = `recompiler-reports/${parsed.recompilerId}.json`;
    summaryLabel = `${parsed.recompilerId} — ${parsed.gameName}`;
  } else {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
    const reportFile = path.join(REPORTS_DIR, `${parsed.portId}.json`);
    let doc = { port_id: parsed.portId, reports: [] };
    if (fs.existsSync(reportFile)) {
      doc = JSON.parse(fs.readFileSync(reportFile, "utf8"));
    }

    const existingIdx =
      parsed.report.issue_number != null
        ? doc.reports.findIndex(
            (r) => r.issue_number === parsed.report.issue_number
          )
        : -1;
    if (existingIdx >= 0) {
      doc.reports[existingIdx] = parsed.report;
    } else {
      doc.reports.push(parsed.report);
    }

    fs.writeFileSync(reportFile, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
    targetRelPath = `reports/${parsed.portId}.json`;
    summaryLabel = parsed.portId;
  }

  // Rebuild & verify catalog.json and scores.json
  execFileSync(process.execPath, [path.join(ROOT, "scripts/build-catalog.mjs")], {
    stdio: "inherit",
  });
  execFileSync(
    process.execPath,
    [path.join(ROOT, "scripts/build-catalog.mjs"), "--check"],
    { stdio: "inherit" }
  );

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `report_file=${targetRelPath}\nsummary_label=${summaryLabel}\nrating=${parsed.report.rating}\nfps_avg=${parsed.report.fps_avg ?? "N/A"}\nhardware=${parsed.report.hardware}\nos=${parsed.report.os}\n`
    );
  }

  console.log(`Ingested issue #${issueNumber ?? "?"} into ${targetRelPath}`);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Report ingestion error: ${message}`);
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `error_message=${message.replace(/\r?\n/g, " ")}\n`
    );
  }
  process.exit(1);
}
