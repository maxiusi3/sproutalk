#!/usr/bin/env node
// Executable architecture, seam, privacy, asset, and terminology invariant linter.
// Zero external dependencies: uses a JS/TS lexer to inspect imports, identifiers, and string literals accurately.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];

function fail(rule, file, detail) {
  errors.push(`[${rule}] ${file}: ${detail}`);
}

function walkFiles(dir, predicate) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
      results.push(...walkFiles(full, predicate));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

function rel(filePath) {
  return path.relative(ROOT, filePath);
}

const REGEX_PREV_KEYWORDS = new Set([
  'return', 'case', 'throw', 'in', 'of', 'typeof', 'void', 'delete', 'new', 'else', 'do', 'yield', 'await',
]);
const REGEX_PREV_PUNCTS = new Set([
  '(', '[', '{', ',', ';', ':', '=', '!', '?', '&', '|', '^', '~', '+', '-', '*', '%', '<', '>', '=>',
]);

/**
 * Lightweight JS/TS lexer producing identifiers, string/template chunks, numbers, and punctuation,
 * while accurately skipping comments and regex literals.
 */
function lexTs(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;

  function canStartRegex() {
    const prev = tokens[tokens.length - 1];
    if (!prev) return true;
    if (prev.type === 'ident') return REGEX_PREV_KEYWORDS.has(prev.value);
    if (prev.type === 'punct') return REGEX_PREV_PUNCTS.has(prev.value);
    return false;
  }

  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];

    // Whitespace
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i += 1;
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }

    // Regex literal
    if (ch === '/' && canStartRegex()) {
      i += 1;
      let inClass = false;
      while (i < n) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === '[') inClass = true;
        else if (src[i] === ']') inClass = false;
        else if (src[i] === '/' && !inClass) {
          i += 1;
          while (i < n && /[a-z]/i.test(src[i])) i += 1;
          break;
        }
        i += 1;
      }
      tokens.push({ type: 'regex', value: '' });
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i += 1;
      let val = '';
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\' && i + 1 < n) {
          val += src[i + 1];
          i += 2;
          continue;
        }
        val += src[i];
        i += 1;
      }
      i += 1;
      tokens.push({ type: 'string', value: val });
      continue;
    }

    // Template literal (emits static string chunks and lexes ${...} expressions)
    if (ch === '`') {
      i += 1;
      let val = '';
      while (i < n) {
        if (src[i] === '\\' && i + 1 < n) {
          val += src[i + 1];
          i += 2;
          continue;
        }
        if (src[i] === '`') {
          i += 1;
          tokens.push({ type: 'string', value: val });
          break;
        }
        if (src[i] === '$' && src[i + 1] === '{') {
          tokens.push({ type: 'string', value: val });
          val = '';
          i += 2;
          let depth = 1;
          let exprStart = i;
          while (i < n && depth > 0) {
            if (src[i] === '{') depth += 1;
            else if (src[i] === '}') depth -= 1;
            if (depth > 0) i += 1;
          }
          tokens.push(...lexTs(src.slice(exprStart, i)));
          i += 1; // consume closing }
          continue;
        }
        val += src[i];
        i += 1;
      }
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch)) {
      let start = i;
      while (i < n && /[0-9._xXa-fA-F]/.test(src[i])) i += 1;
      tokens.push({ type: 'number', value: src.slice(start, i) });
      continue;
    }

    // Identifier
    if (/[A-Za-z_$]/.test(ch)) {
      let start = i;
      while (i < n && /[A-Za-z0-9_$]/.test(src[i])) i += 1;
      tokens.push({ type: 'ident', value: src.slice(start, i) });
      continue;
    }

    // Multi-char punctuator (=>)
    if (ch === '=' && next === '>') {
      tokens.push({ type: 'punct', value: '=>' });
      i += 2;
      continue;
    }

    tokens.push({ type: 'punct', value: ch });
    i += 1;
  }

  return tokens;
}

const tsFiles = walkFiles(path.join(ROOT, 'src'), (f) => f.endsWith('.ts'));
const prodTsFiles = tsFiles.filter((f) => !f.endsWith('.test.ts'));
const sproutalkProdTsFiles = prodTsFiles.filter((f) => !rel(f).startsWith('src/christmas/'));

const PURE_DIRS = ['src/language/', 'src/dialogue/', 'src/quests/', 'src/content/'];
const FORBIDDEN_UI_MODULE_RE = /(^phaser$|\/(game|woz|audio|share|speech-spike)(\/|$))/;
const FORBIDDEN_BROWSER_GLOBALS = new Set([
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'HTMLElement',
  'speechSynthesis',
  'AudioContext',
  'webkitAudioContext',
  'MediaRecorder',
]);
const FORBIDDEN_NET_GLOBALS = new Set(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']);
const FORBIDDEN_PENALTY_IDS = new Set([
  'gameOver',
  'loseLife',
  'deductHp',
  'healthPoints',
  'redCross',
  'scorePenalty',
]);
const HANZI_RE = /[\u4e00-\u9fff]/;
const BANNED_CODE_TERMS = [
  /\bjustalk\b/i,
  /\bNPC\b/,
  /僵尸/,
  /唱儿歌/,
  /防御塔/,
  /歌句/,
  /跟读打分/,
  /扣血/,
  /扣分/,
  /惩罚/,
  /打分/,
  /金币/,
  /关卡/,
  /做题/,
  /应试英语/,
  /背会/,
  /学生/,
  /成绩/,
  /分数/,
];
const HARDCODED_RENDERER_RESIDENTS = /\b(Baker Pip|Postman Leo)\b/;

function isEnglishOnlyModule(r) {
  return (
    r.startsWith('src/language/') ||
    r.startsWith('src/dialogue/') ||
    r.startsWith('src/quests/') ||
    r.startsWith('src/content/') ||
    r.startsWith('src/game/scenes/') ||
    r === 'src/woz/stage-renderers.ts' ||
    r === 'src/woz/svg-art.ts'
  );
}

// Enforce strict namespace isolation between Sproutalk and isolated src/christmas/ app.
for (const file of prodTsFiles) {
  const r = rel(file);
  const inChristmas = r.startsWith('src/christmas/');
  const tokens = lexTs(fs.readFileSync(file, 'utf8'));
  for (let idx = 0; idx < tokens.length; idx += 1) {
    if (tokens[idx].type === 'ident' && tokens[idx].value === 'from' && tokens[idx + 1]?.type === 'string') {
      const mod = tokens[idx + 1].value;
      if (!inChristmas && /(^|\/)christmas(\/|$)/.test(mod)) {
        fail('dual-app-isolation', r, `Sproutalk module must not import from src/christmas ("${mod}")`);
      }
      if (inChristmas && mod.startsWith('.')) {
        const resolved = rel(path.resolve(path.dirname(file), mod));
        if (!resolved.startsWith('src/christmas/')) {
          fail('dual-app-isolation', r, `src/christmas module must not import outside src/christmas ("${mod}")`);
        }
      }
    }
  }
}

for (const file of sproutalkProdTsFiles) {
  const r = rel(file);
  const raw = fs.readFileSync(file, 'utf8');
  const tokens = lexTs(raw);
  const isPure = PURE_DIRS.some((d) => r.startsWith(d));
  const isEnglishOnly = isEnglishOnlyModule(r);
  const isNoPenaltyDir = r.startsWith('src/quests/') || r.startsWith('src/dialogue/');

  for (let idx = 0; idx < tokens.length; idx += 1) {
    const tok = tokens[idx];
    const prev = tokens[idx - 1];
    const next = tokens[idx + 1];

    // 1. Pure-logic decoupling: check import/export ... from '...'
    if (isPure && tok.type === 'ident' && tok.value === 'from' && next?.type === 'string') {
      if (FORBIDDEN_UI_MODULE_RE.test(next.value)) {
        fail('pure-logic-boundary', r, `forbidden UI/Phaser import "${next.value}"`);
      }
    }

    // 2. Identifiers (skip property access `.foo` and object property keys `foo:`)
    if (tok.type === 'ident') {
      const isProperty = prev?.type === 'punct' && prev.value === '.';
      const isObjectKey =
        next?.type === 'punct' &&
        next.value === ':' &&
        (prev?.type === 'punct' && (prev.value === '{' || prev.value === ',' || prev.value === ';'));

      if (!isProperty && !isObjectKey) {
        if (isPure && FORBIDDEN_BROWSER_GLOBALS.has(tok.value)) {
          fail('pure-logic-no-dom', r, `references browser global "${tok.value}"`);
        }
        if (isPure && FORBIDDEN_NET_GLOBALS.has(tok.value)) {
          fail('deterministic-offline-core', r, `references network API "${tok.value}"`);
        }
        if (
          r !== 'src/speech/browser-recognition.ts' &&
          (tok.value === 'webkitSpeechRecognition' || tok.value === 'SpeechRecognition')
        ) {
          fail('speech-seam', r, `direct "${tok.value}" usage outside src/speech/browser-recognition.ts`);
        }
        if (isNoPenaltyDir && FORBIDDEN_PENALTY_IDS.has(tok.value)) {
          fail('no-penalty-mechanic', r, `forbidden penalty identifier "${tok.value}"`);
        }
      }

      // Math.random() check in pure deterministic modules
      if (
        isPure &&
        tok.value === 'random' &&
        prev?.type === 'punct' &&
        prev.value === '.' &&
        tokens[idx - 2]?.type === 'ident' &&
        tokens[idx - 2].value === 'Math'
      ) {
        fail('deterministic-offline-core', r, 'uses Math.random() in deterministic core');
      }

      // Audio gain cap in src/audio/sfx.ts
      if (r === 'src/audio/sfx.ts') {
        if (
          tok.value === 'MAX_SFX_GAIN' &&
          next?.type === 'punct' &&
          next.value === '=' &&
          tokens[idx + 2]?.type === 'number' &&
          Number(tokens[idx + 2].value) > 0.18
        ) {
          fail('sfx-gain-cap', r, `MAX_SFX_GAIN=${tokens[idx + 2].value} exceeds 0.18`);
        }
        if (
          tok.value === 'gain' &&
          next?.type === 'punct' &&
          next.value === ':' &&
          tokens[idx + 2]?.type === 'number' &&
          Number(tokens[idx + 2].value) > 0.18
        ) {
          fail('sfx-gain-cap', r, `note gain ${tokens[idx + 2].value} exceeds 0.18`);
        }
      }
    }

    // 3. String literals: zero-Chinese in game modules + banned legacy terms
    if (tok.type === 'string') {
      if (isEnglishOnly && HANZI_RE.test(tok.value)) {
        fail('zero-chinese-in-game', r, `Hanzi literal "${tok.value.slice(0, 30)}" in English-only module`);
      }
      for (const re of BANNED_CODE_TERMS) {
        if (re.test(tok.value)) {
          fail('banned-legacy-term', r, `string literal matched forbidden term ${re}`);
        }
      }
      if (r === 'src/woz/stage-renderers.ts' && HARDCODED_RENDERER_RESIDENTS.test(tok.value)) {
        fail(
          'data-driven-stage-renderer',
          r,
          `hardcoded resident name "${tok.value}" — read config.residentName instead`,
        );
      }
    }
  }

  // No dangling references to deleted docs/*.md inside src/ comments or code
  const danglingDoc = raw.match(/docs\/[a-z0-9_/-]+\.md/i);
  if (danglingDoc && !fs.existsSync(path.join(ROOT, danglingDoc[0]))) {
    fail('no-dangling-doc-ref', r, `references deleted doc "${danglingDoc[0]}"`);
  }
}

// 4. Ensure MAX_SFX_GAIN exists in src/audio/sfx.ts.
const sfxFile = path.join(ROOT, 'src/audio/sfx.ts');
if (fs.existsSync(sfxFile) && !fs.readFileSync(sfxFile, 'utf8').includes('MAX_SFX_GAIN')) {
  fail('sfx-gain-cap', 'src/audio/sfx.ts', 'missing exported MAX_SFX_GAIN constant');
}

// 5. Art asset dimensions cap: PNGs under public/assets/art must be landscape with width <= 1280px.
const artDir = path.join(ROOT, 'public/assets/art');
for (const file of walkFiles(artDir, (f) => f.endsWith('.png'))) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') {
    fail('art-asset-png', rel(file), 'invalid PNG header');
    continue;
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width > 1280) {
    fail('art-asset-width', rel(file), `width ${width}px exceeds 1280px cap`);
  }
  if (width <= height) {
    fail('art-asset-aspect', rel(file), `expected landscape art, got ${width}x${height}`);
  }
}

// 6. Brand & legacy term guard on HTML entry points.
for (const htmlFile of ['index.html', 'speech-spike.html']) {
  const full = path.join(ROOT, htmlFile);
  if (!fs.existsSync(full)) continue;
  const raw = fs.readFileSync(full, 'utf8');
  for (const re of BANNED_CODE_TERMS) {
    if (re.test(raw)) {
      fail('banned-legacy-term', htmlFile, `matched forbidden legacy/brand pattern ${re}`);
    }
  }
}

// 7. No third-party ad or behavioral analytics SDKs in package.json dependencies.
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const BANNED_DEP_RE =
  /(analytics|mixpanel|amplitude|segment|posthog|sentry|firebase|umeng|growingio|sensorsdata|admob|gtag|facebook-pixel)/i;
for (const dep of Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) })) {
  if (BANNED_DEP_RE.test(dep)) {
    fail('no-tracking-sdk', 'package.json', `disallowed tracking/ad dependency "${dep}"`);
  }
}

// 8. Triage label vocabulary enforcement for any .scratch/*/issue.md files that exist.
const VALID_LABELS = new Set([
  'needs-triage',
  'needs-info',
  'ready-for-agent',
  'ready-for-human',
  'wontfix',
]);
for (const file of walkFiles(path.join(ROOT, '.scratch'), (f) => path.basename(f) === 'issue.md')) {
  const r = rel(file);
  const content = fs.readFileSync(file, 'utf8');
  const fm = content.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) {
    fail('issue-frontmatter', r, 'missing YAML frontmatter with labels');
    continue;
  }
  const labelsMatch = fm[1].match(/^labels:\s*\[([^\]]*)\]/m);
  if (!labelsMatch) {
    fail('issue-labels', r, 'missing labels: [...] field in frontmatter');
    continue;
  }
  const labels = labelsMatch[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const label of labels) {
    if (!VALID_LABELS.has(label)) {
      fail('issue-labels', r, `invalid triage label "${label}"`);
    }
  }
}

if (errors.length > 0) {
  console.error(
    `Invariant lint failed with ${errors.length} error(s):\n` +
      errors.map((e) => `  - ${e}`).join('\n'),
  );
  process.exit(1);
}

console.log('Invariant lint passed (8 rule groups checked, 0 violations).');
