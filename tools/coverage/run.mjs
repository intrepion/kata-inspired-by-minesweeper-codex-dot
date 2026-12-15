import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import libCoverage from 'istanbul-lib-coverage';
import { createInstrumenter } from 'istanbul-lib-instrument';
import ts from 'typescript';

const root = new URL('../../', import.meta.url);
const files = ['src/game.ts', 'src/main.ts'];
const sources = new Map();
const zeros = {};
for (const name of files) {
  const url = new URL(name, root);
  const instrumenter = createInstrumenter({
    esModules: true, parserPlugins: ['typescript'], compact: false,
    coverageGlobalScope: 'globalThis', coverageGlobalScopeFunc: false,
  });
  const counters = instrumenter.instrumentSync(fs.readFileSync(url, 'utf8'), name);
  zeros[name] = instrumenter.lastFileCoverage();
  sources.set(url.href, ts.transpileModule(counters, {
    fileName: name,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, strict: true },
  }).outputText);
}
const output = process.env.FIELDWORK_COVERAGE_DIR;
if (output) {
  registerHooks({
    load(url, context, next) {
      if (sources.has(url)) return { format: 'module', source: sources.get(url), shortCircuit: true };
      return next(url, context);
    },
  });
  process.on('exit', () => fs.writeFileSync(
    path.join(output, process.pid + '.json'), JSON.stringify(globalThis.__coverage__ ?? {}),
  ));
} else {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldwork-coverage-'));
  try {
    const coverageArgs = [
      '--import', fileURLToPath(import.meta.url),
      '--import', './tests/fieldwork/preload.mjs', '--test',
    ];
    const ui = './tests/fieldwork/ui-check.mjs';
    const runCases = (files, FIELDWORK_STARTUP = '') => {
      const run = spawnSync(process.execPath, [...coverageArgs, ...files], {
        cwd: root, stdio: 'inherit', env: {
          ...process.env, FIELDWORK_COVERAGE_DIR: out, FIELDWORK_STARTUP,
        },
      });
      if (run.error) throw run.error;
      if (run.status !== 0) throw new Error('Fieldwork coverage cases did not pass.');
    };
    runCases(['./tests/fieldwork/engine-check.mjs', ui]);
    // Each startup case loads a fresh main module so storage is read again.
    for (const state of ['restore', 'damaged', 'unavailable']) runCases([ui], state);
    const map = libCoverage.createCoverageMap(zeros);
    const exercised = new Set();
    for (const f of fs.readdirSync(out)) {
      const raw = JSON.parse(fs.readFileSync(path.join(out, f), 'utf8'));
      for (const name of Object.keys(raw)) {
        if (!Object.hasOwn(zeros, name)) throw new Error('Unexpected source: ' + name);
        exercised.add(name);
      }
      map.merge(raw);
    }
    if (exercised.size !== files.length) throw new Error('Expected observations in both app source files.');
    const summary = map.getCoverageSummary();
    for (const kind of ['lines', 'branches']) {
      const { covered, total } = summary[kind];
      console.log(`First-party app ${kind}: ${covered}/${total} (${(100 * covered / total).toFixed(2)}%)`);
    }
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}
