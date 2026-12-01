import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { brokenTargets, checkLinks, isExternal } from '../../scripts/check-links.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'links-'));
  mkdirSync(join(root, 'docs'));
  mkdirSync(join(root, 'node_modules'));
  writeFileSync(join(root, 'docs', 'ok.md'), '# ok');
  writeFileSync(join(root, 'My File.md'), '# spaces');
  writeFileSync(
    join(root, 'README.md'),
    [
      '[good](docs/ok.md) [anchor](docs/ok.md#top) [space](My%20File.md) [folder](docs/)',
      '[web](https://example.com) [mail](mailto:a@b.c) [local anchor](#here)',
      '[bad](docs/missing.md) [titled](docs/ok.md "Title")',
    ].join('\n'),
  );
  writeFileSync(join(root, 'node_modules', 'skip.md'), '[ignored](nope.md)');
  return root;
}

describe('check-links', () => {
  it('treats URLs, mailto and in-page anchors as external', () => {
    expect(isExternal('https://x.y')).toBe(true);
    expect(isExternal('mailto:a@b.c')).toBe(true);
    expect(isExternal('#section')).toBe(true);
    expect(isExternal('docs/a.md')).toBe(false);
  });

  it('reports only missing relative targets, decoding spaces and ignoring anchors', () => {
    const root = fixture();
    expect(checkLinks(root)).toEqual(['README.md -> docs/missing.md']);
  });

  it('skips node_modules', () => {
    const root = fixture();
    expect(checkLinks(root).some((l) => l.includes('node_modules'))).toBe(false);
  });

  it('checks a single text against a base folder', () => {
    const root = fixture();
    expect(brokenTargets('[a](ok.md) [b](gone.md)', join(root, 'docs'))).toEqual(['gone.md']);
  });
});
