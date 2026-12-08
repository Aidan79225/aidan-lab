/**
 * @fileoverview Headless Chromium, as Playwright left it on this machine,
 * run from the command line: it loads a page and prints the document the
 * page ends as. Nothing is installed or downloaded.
 */

import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

/** Where each kind of build keeps its program, under its own folder, and
 * what it must be told to run with no window. The headless shell first. */
const BUILDS = [
  {
    folder: /^chromium_headless_shell-(\d+)$/,
    programs: [
      'chrome-headless-shell-win64/chrome-headless-shell.exe',
      'chrome-headless-shell-linux64/chrome-headless-shell',
      'chrome-headless-shell-mac-arm64/chrome-headless-shell',
      'chrome-headless-shell-mac-x64/chrome-headless-shell',
    ],
    flags: [],
  },
  {
    folder: /^chromium-(\d+)$/,
    programs: [
      'chrome-win64/chrome.exe',
      'chrome-linux64/chrome',
      'chrome-linux/chrome',
    ],
    flags: ['--headless=new'],
  },
];

/**
 * @return {!Array<string>} The folders Playwright may keep browsers in.
 */
function stores() {
  const home = homedir();
  return [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright'),
    join(home, '.cache', 'ms-playwright'),
    join(home, 'Library', 'Caches', 'ms-playwright'),
  ].filter(folder => folder && existsSync(folder));
}

/**
 * @return {{program: string, flags: !Array<string>}} The newest headless
 *     Chromium there is, and what it is run with. SHADER_CPU_CHROMIUM names
 *     another.
 */
export function findChromium() {
  if (process.env.SHADER_CPU_CHROMIUM) {
    return {program: process.env.SHADER_CPU_CHROMIUM, flags: ['--headless']};
  }
  for (const build of BUILDS) {
    const found = [];
    for (const store of stores()) {
      for (const name of readdirSync(store)) {
        const version = Number(build.folder.exec(name)?.[1]);
        for (const program of build.programs) {
          const path = join(store, name, program);
          if (!Number.isNaN(version) && existsSync(path)) {
            found.push({version, path});
          }
        }
      }
    }
    if (found.length > 0) {
      found.sort((a, b) => b.version - a.version);
      return {program: found[0].path, flags: build.flags};
    }
  }
  throw new Error(
    'no headless Chromium under ms-playwright; set SHADER_CPU_CHROMIUM',
  );
}

/**
 * Loads a page and waits for its `load` handlers to return, however long
 * they take: Chromium prints the document only after them.
 * @param {string} file An HTML file that needs nothing but itself.
 * @return {!Promise<string>} The document it ends as, as HTML.
 */
export function documentOf(file) {
  const {program, flags} = findChromium();
  const profile = mkdtempSync(join(tmpdir(), 'shader_cpu_'));
  const child = spawn(program, [
    ...flags,
    '--dump-dom',
    '--disable-gpu',
    '--no-first-run',
    `--user-data-dir=${profile}`,
    pathToFileURL(file).href,
  ]);
  return new Promise((resolve, reject) => {
    const out = [];
    const complaints = [];
    child.stdout.on('data', chunk => out.push(chunk));
    child.stderr.on('data', chunk => complaints.push(chunk));
    child.on('error', reject);
    child.on('close', code => {
      try {
        rmSync(profile, {recursive: true, force: true, maxRetries: 5});
      } catch {
        // the browser may still hold its profile: it is in the temp folder
      }
      const text = Buffer.concat(out).toString('utf8');
      if (text === '') {
        const said = Buffer.concat(complaints).toString('utf8').slice(-2000);
        reject(new Error(`Chromium (exit ${code}) printed nothing: ${said}`));
      } else {
        resolve(text);
      }
    });
  });
}
