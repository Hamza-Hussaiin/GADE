import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Phase 1 page guards (FR-P1-4): the Coming Soon page must carry the exact
 * copy from the client-approved design, as real HTML text, and no colour
 * outside the five locked tokens may appear in the page or its components.
 */

const root = process.cwd();
const pageSource = readFileSync(join(root, "src", "app", "page.tsx"), "utf8");

// The allowed tokens are read from tokens.css (the only file allowed to
// define colours) instead of being repeated here as literals.
const tokensCss = readFileSync(
  join(root, "src", "styles", "tokens.css"),
  "utf8",
);
const ALLOWED_HEX = new Set(
  [...tokensCss.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) =>
    m[0].toLowerCase(),
  ),
);

function collectSources(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSources(path));
    } else if ([".ts", ".tsx", ".css"].includes(extname(entry.name))) {
      files.push(path);
    }
  }
  return files;
}

describe("Coming Soon page copy (client-approved design)", () => {
  it("contains the exact copy, in the design's order", () => {
    const heading = pageSource.indexOf("COMING SOON");
    const tagline = pageSource.indexOf("MORE FOR LESS.");
    const supporting = pageSource.indexOf(
      "A new perspective on everyday fashion.",
    );
    const copyright = pageSource.indexOf("© 2026 GADE. All rights reserved.");

    for (const position of [heading, tagline, supporting, copyright]) {
      expect(position).toBeGreaterThan(-1);
    }
    expect(heading).toBeLessThan(tagline);
    expect(tagline).toBeLessThan(supporting);
    expect(supporting).toBeLessThan(copyright);
  });

  it("does not use the superseded PRD supporting line", () => {
    expect(pageSource).not.toContain(
      "Quality you'd expect. Prices you'll appreciate.",
    );
  });
});

describe("locked palette in page and component sources", () => {
  it("uses no hex colour outside the five locked tokens", () => {
    const sources = [
      ...collectSources(join(root, "src", "app")),
      ...collectSources(join(root, "src", "components")),
    ];
    const offenders: string[] = [];
    for (const file of sources) {
      const content = readFileSync(file, "utf8");
      for (const match of content.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
        if (!ALLOWED_HEX.has(match[0].toLowerCase())) {
          offenders.push(`${file}: ${match[0]}`);
        }
      }
      expect(content).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\s*\(/);
    }
    expect(offenders).toEqual([]);
  });
});
