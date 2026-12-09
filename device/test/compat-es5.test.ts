// Max 8's [js] and [jsui] (and Max 9's, which keep the legacy engine) only run ES5.
// Every script the device embeds must parse as ES5, or it fails to load in Live.
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { describe, expect, it } from 'vitest';

const SRC = new URL('../src/', import.meta.url);
const UI = new URL('../src/ui/', import.meta.url);

const scripts = [
  { name: 'markov.js', url: new URL('markov.js', SRC) },
  ...readdirSync(UI)
    .filter((f) => f.endsWith('.js'))
    .map((f) => ({ name: `ui/${f}`, url: new URL(f, UI) })),
];

function parseEs5(source: string) {
  return parse(source, { ecmaVersion: 5, sourceType: 'script' });
}

describe('device scripts are ES5 only', () => {
  it('finds the scripts the device embeds', () => {
    expect(scripts.map((s) => s.name)).toEqual(
      expect.arrayContaining(['markov.js', 'ui/pattern_view.js', 'ui/chance_view.js', 'ui/rules_view.js', 'ui/drum_chips.js', 'ui/remove_marks.js']),
    );
  });

  it.each(scripts)('$name parses as ES5', ({ url }) => {
    expect(() => parseEs5(readFileSync(url, 'utf8'))).not.toThrow();
  });

  it('the check catches newer syntax', () => {
    for (const snippet of ['let a = 1;', 'const f = () => 1;', 'var s = `x`;', 'class A {}', 'var o = { ...p };']) {
      expect(() => parseEs5(snippet), snippet).toThrow();
    }
  });
});
