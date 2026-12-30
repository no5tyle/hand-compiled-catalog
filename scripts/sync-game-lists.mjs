#!/usr/bin/env node
/**
 * Fetches clean, open-source game title catalogs for every console targeted by
 * Hand Compiled's CLI recompilers and writes compact deduplicated JSON arrays
 * to `site/games/<platform>.json` for instant browser autocomplete on the
 * CLI Recompiler Reports page.
 *
 * Sources:
 * - Libretro Database (No-Intro / Redump DATs): N64, PS1, PS2, PS3, PSP, GameCube, Xbox 360
 * - TitleDB (US.en.json): Nintendo Switch
 * - Sony PS4/PS5 BC Title Metadata (andshrew/supreme-enigma): PlayStation 4
 *
 * Usage:
 *   node scripts/sync-game-lists.mjs
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const GAMES_DIR = path.join(ROOT, "site", "games");

const LIBRETRO_SOURCES = {
  n64: {
    platform: "N64",
    source: "Libretro Database (No-Intro)",
    url: "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/no-intro/Nintendo%20-%20Nintendo%2064.dat",
  },
  ps1: {
    platform: "PS1",
    source: "Libretro Database (Redump)",
    url: "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/redump/Sony%20-%20PlayStation.dat",
  },
  ps2: {
    platform: "PS2",
    source: "Libretro Database (Redump)",
    url: "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/redump/Sony%20-%20PlayStation%202.dat",
  },
  ps3: {
    platform: "PS3",
    source: "Libretro Database (Redump)",
    url: "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/redump/Sony%20-%20PlayStation%203.dat",
  },
  psp: {
    platform: "PSP",
    source: "Libretro Database (Redump)",
    url: "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/redump/Sony%20-%20PlayStation%20Portable.dat",
  },
  gamecube: {
    platform: "GameCube",
    source: "Libretro Database (Redump)",
    url: "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/redump/Nintendo%20-%20GameCube.dat",
  },
  xbox360: {
    platform: "Xbox 360",
    source: "Libretro Database (Redump)",
    url: "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/redump/Microsoft%20-%20Xbox%20360.dat",
  },
};

const SWITCH_URL = "https://raw.githubusercontent.com/blawar/titledb/master/US.en.json";
const PS4_URL =
  "https://raw.githubusercontent.com/andshrew/supreme-enigma/master/docs/PS5-BC-Status.json";

function cleanTitle(raw) {
  let s = String(raw || "")
    .replace(/[™®©]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // Strip trailing region / language / disc / revision parentheticals from No-Intro & Redump names
  // Keep meaningful parentheticals only if they're not standard dump tags
  const dumpTagRe =
    /\s*\((?:USA|Europe|Japan|World|Australia|Asia|Korea|France|Germany|Spain|Italy|Brazil|Canada|UK|Netherlands|Sweden|Norway|Denmark|Finland|Russia|China|Taiwan|Hong Kong|En|Fr|De|Es|It|Ja|Ko|Zh|Pt|Nl|Sv|No|Da|Fi|Pl|Ru|Rev\s*[^)]*|Disc\s*[^)]*|Beta[^)]*|Proto[^)]*|Demo[^)]*|Sample[^)]*|Promo[^)]*|Unl|Alt[^)]*|v[0-9][^)]*|EDC|No EDC|LibCrypt|LodgeNet|Kiosk|Virtual Console|Switch Online|GameCube Edition|Player's Choice|Greatest Hits|Platinum|Best[^)]*|Special[^)]*|[A-Za-z]{2}(?:,[A-Za-z]{2})+)\)\s*$/i;

  let prev;
  do {
    prev = s;
    s = s.replace(dumpTagRe, "").trim();
  } while (s !== prev);

  // Strip trailing [b], [!], etc.
  s = s.replace(/\s*\[[^\]]+\]\s*$/g, "").trim();
  return s;
}

function dedupeAndSort(titles) {
  const byLower = new Map();
  for (const raw of titles) {
    const cleaned = cleanTitle(raw);
    if (!cleaned || cleaned.length < 2 || cleaned.length > 140) continue;
    // Skip obvious firmware/demo/system junk
    if (/^\[BIOS\]/i.test(cleaned)) continue;
    const key = cleaned.toLowerCase();
    if (!byLower.has(key)) {
      byLower.set(key, cleaned);
    }
  }
  return [...byLower.values()].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" })
  );
}

function parseLibretroDatTitles(datText) {
  const titles = [];
  const lines = datText.split(/\r?\n/);
  let inGame = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("game (")) {
      inGame = true;
      continue;
    }
    if (inGame && trimmed.startsWith('name "')) {
      const m = trimmed.match(/^name\s+"(.+)"$/);
      if (m) titles.push(m[1]);
      inGame = false;
    }
  }
  return titles;
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Hand-Compiled-Catalog/1.0" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

async function main() {
  fs.mkdirSync(GAMES_DIR, { recursive: true });
  const manifest = {
    generated_at: new Date().toISOString(),
    platforms: {},
  };

  for (const [slug, cfg] of Object.entries(LIBRETRO_SOURCES)) {
    process.stdout.write(`Fetching ${cfg.platform} (${cfg.source})... `);
    const text = await fetchText(cfg.url);
    const rawTitles = parseLibretroDatTitles(text);
    const list = dedupeAndSort(rawTitles);
    fs.writeFileSync(path.join(GAMES_DIR, `${slug}.json`), `${JSON.stringify(list)}\n`);
    manifest.platforms[slug] = {
      platform: cfg.platform,
      count: list.length,
      source: cfg.source,
    };
    console.log(`${list.length} titles`);
  }

  // Nintendo Switch (TitleDB US.en.json)
  process.stdout.write("Fetching Switch (TitleDB)... ");
  const switchJson = JSON.parse(await fetchText(SWITCH_URL));
  const switchTitles = Object.values(switchJson)
    .filter((entry) => entry && typeof entry.name === "string" && !entry.isDemo)
    .map((entry) => entry.name);
  const switchList = dedupeAndSort(switchTitles);
  fs.writeFileSync(path.join(GAMES_DIR, "switch.json"), `${JSON.stringify(switchList)}\n`);
  manifest.platforms.switch = {
    platform: "Switch",
    count: switchList.length,
    source: "TitleDB (Nintendo eShop US)",
  };
  console.log(`${switchList.length} titles`);

  // PlayStation 4 (Sony PS4 Title Metadata)
  process.stdout.write("Fetching PS4 (PS4 Title Metadata)... ");
  const ps4Json = JSON.parse(await fetchText(PS4_URL));
  const ps4Titles = (Array.isArray(ps4Json) ? ps4Json : [])
    .filter((entry) => entry && typeof entry.name === "string" && entry.category === "gd")
    .map((entry) => entry.name);
  const ps4List = dedupeAndSort(ps4Titles);
  fs.writeFileSync(path.join(GAMES_DIR, "ps4.json"), `${JSON.stringify(ps4List)}\n`);
  manifest.platforms.ps4 = {
    platform: "PS4",
    count: ps4List.length,
    source: "PS4 Title Metadata (CUSA)",
  };
  console.log(`${ps4List.length} titles`);

  fs.writeFileSync(
    path.join(GAMES_DIR, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`
  );
  const total = Object.values(manifest.platforms).reduce((a, p) => a + p.count, 0);
  console.log(`\nWrote ${Object.keys(manifest.platforms).length} platform lists (${total.toLocaleString()} total unique titles).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
