import {execFileSync} from 'node:child_process';
import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import ts from 'typescript';

const PROJECT = fileURLToPath(new URL('../../', import.meta.url));

const SCRIPT_FILE = /\.(js|mjs|cjs|ts|tsx|jsx)$/;
const COVERED_FILE = /\.(js|mjs|cjs|ts|tsx|jsx|css|html)$/;
const UNCOVERED = [
  /^node_modules\//,
  /^\.claude-plugin\/types\//,
  /^covers\//,
  /^hooks\/make-colors\.(js|d\.ts)$/,
];

export function isCovered(file) {
  return COVERED_FILE.test(file) && !UNCOVERED.some(path => path.test(file));
}

export function coveredFiles() {
  return execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard'],
    {cwd: PROJECT, encoding: 'utf8', maxBuffer: 1 << 26},
  )
    .split('\n')
    .filter(file => file && isCovered(file));
}

function scriptKindOf(file) {
  if (file.endsWith('.tsx')) {
    return ts.ScriptKind.TSX;
  }
  if (file.endsWith('.jsx')) {
    return ts.ScriptKind.JSX;
  }
  if (file.endsWith('.ts')) {
    return ts.ScriptKind.TS;
  }
  return ts.ScriptKind.JS;
}

function parse(file, text) {
  return ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKindOf(file),
  );
}

function isJsDocNode(node) {
  return (
    node.kind >= ts.SyntaxKind.FirstJSDocNode &&
    node.kind <= ts.SyntaxKind.LastJSDocNode
  );
}

function isEmptyJsxExpression(node) {
  return ts.isJsxExpression(node) && !node.expression && !node.dotDotDotToken;
}

function leafTokensOf(sourceFile) {
  const leaves = [];
  const visit = node => {
    if (isJsDocNode(node)) {
      return;
    }
    const children = node.getChildren(sourceFile);
    if (children.length === 0) {
      leaves.push(node);
      return;
    }
    children.forEach(visit);
  };
  visit(sourceFile);
  return leaves;
}

function emptyJsxExpressionsOf(sourceFile) {
  const found = [];
  const visit = node => {
    if (isEmptyJsxExpression(node)) {
      found.push([node.getStart(sourceFile), node.getEnd()]);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

export function scriptCommentRanges(file, text) {
  const sourceFile = parse(file, text);
  const shebangEnd = text.startsWith('#!') ? text.indexOf('\n') : -1;
  const ranges = new Map();
  const collect = pos => {
    for (const range of [
      ...(ts.getTrailingCommentRanges(text, pos) ?? []),
      ...(ts.getLeadingCommentRanges(text, pos) ?? []),
    ]) {
      if (range.pos >= shebangEnd) {
        ranges.set(range.pos, [range.pos, range.end]);
      }
    }
  };
  for (const token of leafTokensOf(sourceFile)) {
    if (token.kind === ts.SyntaxKind.JsxText) {
      continue;
    }
    collect(token.pos);
  }
  for (const [start, end] of emptyJsxExpressionsOf(sourceFile)) {
    for (const [pos] of [...ranges.values()]) {
      if (pos > start && pos < end) {
        ranges.delete(pos);
      }
    }
    ranges.set(start, [start, end]);
  }
  return [...ranges.values()].sort((a, b) => a[0] - b[0]);
}

function quotedEnd(text, at) {
  const quote = text[at];
  let i = at + 1;
  while (i < text.length && text[i] !== quote) {
    i += text[i] === '\\' ? 2 : 1;
  }
  return i + 1;
}

export function cssCommentRanges(text) {
  const ranges = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === '"' || text[i] === "'") {
      i = quotedEnd(text, i);
    } else if (text.startsWith('/*', i)) {
      const close = text.indexOf('*/', i + 2);
      const end = close < 0 ? text.length : close + 2;
      ranges.push([i, end]);
      i = end;
    } else {
      i += 1;
    }
  }
  return ranges;
}

export function htmlCommentRanges(text) {
  const ranges = [];
  const raw = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi;
  for (const match of text.matchAll(raw)) {
    if (match[0].startsWith('<!--')) {
      ranges.push([match.index, match.index + match[0].length]);
    } else if (match[1].toLowerCase() === 'style') {
      const open = match[0].indexOf('>') + 1;
      for (const [from, to] of cssCommentRanges(match[0].slice(open))) {
        ranges.push([match.index + open + from, match.index + open + to]);
      }
    }
  }
  return ranges;
}

export function commentRangesOf(file, text) {
  if (SCRIPT_FILE.test(file)) {
    return scriptCommentRanges(file, text);
  }
  if (file.endsWith('.css')) {
    return cssCommentRanges(text);
  }
  if (file.endsWith('.html')) {
    return htmlCommentRanges(text);
  }
  return [];
}

function isBlank(char) {
  return char === ' ' || char === '\t';
}

function isLineBreak(char) {
  return char === '\n' || char === '\r';
}

export function withoutRanges(text, ranges) {
  const isComment = new Uint8Array(text.length);
  const isInComment = new Uint8Array(text.length + 1);
  for (const [start, end] of ranges) {
    for (let i = start; i < end; i++) {
      isInComment[i] = 1;
      if (!isLineBreak(text[i])) {
        isComment[i] = 1;
      }
    }
  }
  const lines = [];
  const lineBreak = /\r\n|\n|\r/g;
  let from = 0;
  for (;;) {
    const match = lineBreak.exec(text);
    const to = match ? match.index : text.length;
    lines.push({from, to, eol: match ? match[0] : ''});
    if (!match) {
      break;
    }
    from = lineBreak.lastIndex;
  }
  let out = '';
  for (const {from, to, eol} of lines) {
    let touched = isInComment[from] === 1;
    let kept = '';
    let i = from;
    while (i < to) {
      if (!isComment[i]) {
        kept += text[i];
        i += 1;
        continue;
      }
      touched = true;
      while (i < to && isComment[i]) {
        i += 1;
      }
      const before = kept[kept.length - 1];
      const after = text[i];
      if (
        before !== undefined &&
        !isBlank(before) &&
        i < to &&
        !isBlank(after)
      ) {
        kept += ' ';
      }
    }
    if (!touched) {
      out += kept + eol;
    } else if (kept.trim() !== '') {
      out += kept.replace(/[ \t]+$/, '') + eol;
    }
  }
  return out;
}

export function stripComments(file, text) {
  return withoutRanges(text, commentRangesOf(file, text));
}

export function main(args) {
  const files = args.length > 0 ? args : coveredFiles();
  const changed = [];
  for (const file of files) {
    const path = resolve(PROJECT, file);
    const text = readFileSync(path, 'utf8');
    const stripped = stripComments(file, text);
    if (stripped !== text) {
      writeFileSync(path, stripped);
      changed.push(file);
    }
  }
  for (const file of changed) {
    console.log(file);
  }
  return changed;
}

if (
  process.argv[1] &&
  realpathSync(fileURLToPath(import.meta.url)) ===
    realpathSync(resolve(process.argv[1]))
) {
  main(process.argv.slice(2));
}
