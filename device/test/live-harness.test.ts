// The Live harness is Python run inside Live, so it can't be exercised here; this at least
// keeps it valid Python (Live 11 uses Python 3.7, Live 12 Python 3.11).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// A cold Windows CI runner can take a minute to start Python the first time (the antivirus
// scans its files), far past Vitest's 5 s default, and the check fails even though the
// harness is fine. So: give Python room to start, but still stop a Python that truly hangs.
const PYTHON_MS = 150_000;
const TEST_MS = PYTHON_MS + 30_000;

const harness = fileURLToPath(new URL('../../tests/live-harness/SeedRunnerHarness/__init__.py', import.meta.url));
const python = ['python3', 'python'].find(
  (cmd) => spawnSync(cmd, ['--version'], { timeout: PYTHON_MS }).status === 0,
);

describe('Live harness script', () => {
  it.skipIf(!python)(
    'compiles as Python 3',
    () => {
      const code = `import ast,sys; ast.parse(open(sys.argv[1], encoding="utf-8").read(), sys.argv[1])`;
      const r = spawnSync(python!, ['-c', code, harness], { encoding: 'utf8', timeout: PYTHON_MS });
      expect(r.error, `${python} didn't finish within ${PYTHON_MS / 1000} s`).toBeUndefined();
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
    },
    TEST_MS,
  );
});
