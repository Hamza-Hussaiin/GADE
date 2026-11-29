#!/usr/bin/env node
/**
 * Palette check (slice S0.1).
 *
 * GADE's palette is locked to five tokens. Colour values may only be
 * defined in src/styles/tokens.css (which arrives in slice S0.2):
 *   - Any hex colour, rgb() or hsl() found in any other scanned file fails.
 *   - Inside src/styles/tokens.css, only the five allowed tokens may appear.
 * If src/styles/tokens.css does not exist yet, that is not a failure.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");

const ALLOWED_TOKENS = new Set([
  "#000000",
  "#252525",
  "#ffffff",
  "#f2f2f2",
  "#6b6b6b",
]);

const TOKENS_FILE = join("src", "styles", "tokens.css");
const SCAN_DIRS = ["src", "scripts", "tests"];
const SCAN_EXTENSIONS = new Set([
  ".css",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".mts",
]);

const HEX_PATTERN = /#[0-9a-fA-F]{3,8}\b/g;
const FUNCTION_PATTERN = /\b(?:rgb|rgba|hsl|hsla)\s*\(/gi;

function collectFiles(dir) {
  const absolute = join(root, dir);
  if (!existsSync(absolute)) return [];
  const files = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".next") continue;
      files.push(...collectFiles(path));
    } else if (SCAN_EXTENSIONS.has(extname(entry.name))) {
      files.push(path);
    }
  }
  return files;
}

const violations = [];

for (const dir of SCAN_DIRS) {
  for (const file of collectFiles(dir)) {
    // This script lists the allowed tokens itself; do not flag it.
    if (file === join("scripts", "check-palette.mjs")) continue;

    const content = readFileSync(join(root, file), "utf8");
    const isTokensFile = file === TOKENS_FILE;
    const lines = content.split("\n");

    lines.forEach((line, index) => {
      for (const match of line.matchAll(HEX_PATTERN)) {
        const value = match[0].toLowerCase();
        if (isTokensFile && ALLOWED_TOKENS.has(value)) continue;
        violations.push(
          `${relative(root, join(root, file))}:${index + 1}: hex colour ${match[0]}` +
            (isTokensFile
              ? " is not one of the five locked tokens"
              : " — colour values may only be defined in src/styles/tokens.css"),
        );
      }
      for (const match of line.matchAll(FUNCTION_PATTERN)) {
        violations.push(
          `${relative(root, join(root, file))}:${index + 1}: ${match[0]}…) colour functions are not allowed outside the locked tokens`,
        );
      }
    });
  }
}

if (violations.length > 0) {
  console.error("Palette check failed:");
  for (const violation of violations) console.error(`  ${violation}`);
  process.exit(1);
}

console.log(
  "Palette check passed: no colour values outside src/styles/tokens.css, and only the five locked tokens inside it.",
);
