#!/usr/bin/env node
/**
 * Parses a structured GitHub Issue Form (`performance-report.yml`) body,
 * validates it against `ports/<port_id>.json`, appends it to `reports/<port_id>.json`,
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
const REPORTS_DIR = path.join(ROOT, "reports");

const VALID_RATINGS = new Set(["platinum", "gold", "silver", "bronze", "borked"]);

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

export function buildReportFromIssue({ body, issueNumber, issueAuthor, portsDir = PORTS_DIR }) {
  const fields = parseIssueFormBody(body);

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

  const hardware = fields.get("hardware profile");
  if (!hardware) throw new Error("Missing 'Hardware Profile'.");

  const osName = fields.get("linux distribution");
  if (!osName) throw new Error("Missing 'Linux Distribution'.");

  const rating = (fields.get("compatibility & performance rating") || "").trim().toLowerCase();
  if (!VALID_RATINGS.has(rating)) {
    throw new Error(
      `Invalid rating '${rating}'. Expected one of: ${[...VALID_RATINGS].join(", ")}.`
    );
  }

  const fpsAvg = parsePositiveInt(fields.get("average fps"), "Average FPS", true);
  if (fpsAvg > 1000) {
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

  if (issueNumber) {
    report.issue_number = Number(issueNumber);
  }
  if (issueAuthor) {
    report.submitted_by = String(issueAuthor);
  }

  return { portId, report };
}

function runSelfTest() {
  const sampleBody = `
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

  const { portId, report } = buildReportFromIssue({
    body: sampleBody,
    issueNumber: 42,
    issueAuthor: "no5tyle",
  });
  if (portId !== "zelda64-recompiled") throw new Error("portId mismatch");
  if (report.fps_avg !== 60) throw new Error("fps_avg mismatch");
  if (report.tdp_watts !== 8) throw new Error("tdp_watts mismatch");
  if (report.rating !== "platinum") throw new Error("rating mismatch");
  if (report.issue_number !== 42) throw new Error("issue_number mismatch");

  // Verify unknown port is rejected
  let rejected = false;
  try {
    buildReportFromIssue({
      body: sampleBody.replace("zelda64-recompiled", "does-not-exist"),
      issueNumber: 43,
      issueAuthor: "tester",
    });
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error("Expected unknown port_id to throw");

  console.log("ingest-issue-report self-test passed.");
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

  const { portId, report } = buildReportFromIssue({
    body,
    issueNumber,
    issueAuthor,
  });

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const reportFile = path.join(REPORTS_DIR, `${portId}.json`);
  let doc = { port_id: portId, reports: [] };
  if (fs.existsSync(reportFile)) {
    doc = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  }

  // Upsert by issue_number for idempotency
  const existingIdx =
    report.issue_number != null
      ? doc.reports.findIndex((r) => r.issue_number === report.issue_number)
      : -1;
  if (existingIdx >= 0) {
    doc.reports[existingIdx] = report;
  } else {
    doc.reports.push(report);
  }

  fs.writeFileSync(reportFile, `${JSON.stringify(doc, null, 2)}\n`, "utf8");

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
      `port_id=${portId}\nrating=${report.rating}\nfps_avg=${report.fps_avg}\nhardware=${report.hardware}\nos=${report.os}\n`
    );
  }

  console.log(`Ingested issue #${issueNumber ?? "?"} into reports/${portId}.json`);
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
