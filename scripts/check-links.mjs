// Checks that every relative link in the repo's Markdown files points to a file
// or folder that exists. Exits 1 and lists the broken links if any are found.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.claude']);
const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

function markdownFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : markdownFiles(path);
    return name.endsWith('.md') ? [path] : [];
  });
}

function isExternal(target) {
  return /^[a-z]+:/i.test(target) || target.startsWith('#');
}

function brokenLinks(file) {
  const text = readFileSync(file, 'utf8');
  const broken = [];
  for (const match of text.matchAll(LINK)) {
    const target = match[1];
    if (isExternal(target)) continue;
    const pathPart = decodeURIComponent(target.split('#')[0]);
    if (!pathPart) continue;
    if (!existsSync(join(dirname(file), pathPart))) broken.push(target);
  }
  return broken.map((target) => `${relative(ROOT, file)} -> ${target}`);
}

const problems = markdownFiles(ROOT).flatMap(brokenLinks);
if (problems.length) {
  console.error(`Broken links (${problems.length}):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.info('All relative links resolve.');
