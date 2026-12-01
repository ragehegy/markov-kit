// Checks that every relative link in the repo's Markdown files points to a file
// or folder that exists. Exits 1 and lists the broken links if any are found.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.claude', 'coverage']);
const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

export function markdownFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : markdownFiles(path);
    return name.endsWith('.md') ? [path] : [];
  });
}

export function isExternal(target) {
  return /^[a-z]+:/i.test(target) || target.startsWith('#');
}

/** Broken relative link targets in one Markdown text, resolved against `baseDir`. */
export function brokenTargets(text, baseDir) {
  const broken = [];
  for (const match of text.matchAll(LINK)) {
    const target = match[1];
    if (isExternal(target)) continue;
    const pathPart = decodeURIComponent(target.split('#')[0]);
    if (!pathPart) continue;
    if (!existsSync(join(baseDir, pathPart))) broken.push(target);
  }
  return broken;
}

/** "file -> target" lines for every broken link under `root`. */
export function checkLinks(root) {
  return markdownFiles(root).flatMap((file) =>
    brokenTargets(readFileSync(file, 'utf8'), dirname(file)).map((target) => `${relative(root, file)} -> ${target}`),
  );
}

function main() {
  const problems = checkLinks(process.cwd());
  if (problems.length) {
    console.error(`Broken links (${problems.length}):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.info('All relative links resolve.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
