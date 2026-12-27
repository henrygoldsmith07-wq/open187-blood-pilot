// Builds INDEX.md and index.json for the archive, or verifies them with --check.
// Zero dependencies. Run: node tools/archive-index/build-index.mjs [--check]
//
// The archive is append-only: never delete archived content. After adding or
// changing files, re-run this script, then verify with --check.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const INDEX_JSON = join(ROOT, 'index.json');
const INDEX_MD = join(ROOT, 'INDEX.md');
const IGNORED = new Set(['.git', '.capy-managed.json', 'INDEX.md', 'index.json']);

const KINDS = {
  '.md': 'markdown',
  '.txt': 'text',
  '.json': 'json',
  '.yml': 'yaml',
  '.yaml': 'yaml',
  '.html': 'html',
  '.css': 'css',
  '.mjs': 'script',
  '.js': 'script',
  '.ps1': 'script',
  '.bat': 'script',
  '.cmd': 'script',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.png': 'image',
  '.gif': 'image',
  '.webp': 'image',
  '.mp4': 'video',
  '.mov': 'video',
  '.webm': 'video',
};

const DESCRIPTIONS = {
  'README.md': 'Project overview and contents',
  'docs/guide.md': 'Usage guide',
  'assets/logo.png': 'Project logo',
  'scripts/build.sh': 'Build script',
  'media/demo.mp4': 'Demo video',
  'notes/todo.txt': 'Release checklist',
};

const DIR_DESCRIPTIONS = [
  {
    prefix: 'assets/gallery/',
    describe: (name) => {
      const m = /^img-(\d+)\./.exec(name);
      return `Gallery image ${m ? Number(m[1]) : name} of 13`;
    },
  },
  {
    prefix: 'assets/ads/',
    describe: (name) => {
      const m = /^img-(\d+)\./.exec(name);
      return `Ad creative ${m ? Number(m[1]) : name} of 5`;
    },
  },
  {
    prefix: 'shared/photos/',
    describe: () => 'Team photo (29 Nov 2026)',
  },
];

const TEXT_KINDS = new Set(['markdown', 'text', 'script', 'html', 'json', 'yaml', 'css']);

const kindOf = (path) => KINDS[extname(path).toLowerCase()] ?? 'other';

// Git stores text files with LF line endings; Windows checkouts may have CRLF.
// Hash the canonical LF bytes so the manifest matches on every platform.
const canonical = (buffer, kind) => {
  if (!TEXT_KINDS.has(kind) || !buffer.includes(0x0d)) return buffer;
  const out = Buffer.allocUnsafe(buffer.length);
  let j = 0;
  for (let i = 0; i < buffer.length; i++) {
    if (buffer[i] === 0x0d && buffer[i + 1] === 0x0a) continue;
    out[j++] = buffer[i];
  }
  return out.subarray(0, j);
};

const cleanText = (s) =>
  String(s ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const truncate = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '\u2026' : s);

const headingOf = (abs) => {
  const text = readFileSync(abs, 'utf8').replace(/^\uFEFF/, '');
  const heading = /^#\s+(.+)$/m.exec(text);
  if (heading) return cleanText(heading[1]);
  const firstLine = text.split(/\r?\n/).find((line) => line.trim());
  return firstLine ? cleanText(firstLine) : '';
};

const describe = (rel, abs) => {
  if (DESCRIPTIONS[rel]) return DESCRIPTIONS[rel];
  for (const rule of DIR_DESCRIPTIONS) {
    if (rel.startsWith(rule.prefix)) return rule.describe(rel.slice(rule.prefix.length));
  }
  if (rel.endsWith('.md') || rel.endsWith('.txt')) {
    const heading = headingOf(abs);
    if (heading) return truncate(heading, 110);
  }
  return `${kindOf(rel)} file`;
};

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    const rel = relative(ROOT, abs).split(sep).join('/');
    if (entry.name === '.git' || IGNORED.has(rel)) continue;
    if (entry.isDirectory()) walk(abs, out);
    else if (entry.isFile()) out.push(rel);
  }
  return out;
};

const hashOf = (buffer) => createHash('sha256').update(buffer).digest('hex');

const formatBytes = (n) => {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

const formatSize = (n) => {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

const compute = () => {
  const files = walk(ROOT)
    .map((rel) => {
      const abs = join(ROOT, ...rel.split('/'));
      const kind = kindOf(rel);
      const buffer = canonical(readFileSync(abs), kind);
      return {
        path: rel,
        bytes: buffer.length,
        kind,
        sha256: hashOf(buffer),
        description: describe(rel, abs),
      };
    })
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const totals = {
    files: files.length,
    bytes: files.reduce((sum, f) => sum + f.bytes, 0),
  };

  const manifest = {
    schema: 1,
    generator: 'tools/archive-index/build-index.mjs',
    totals,
    files,
  };

  const groups = new Map();
  for (const file of files) {
    const slash = file.path.indexOf('/');
    const group = slash === -1 ? '' : file.path.slice(0, slash + 1);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(file);
  }

  const lines = [
    '# Archive index',
    '',
    'Generated by `node tools/archive-index/build-index.mjs` from the files in this repository. Do not edit by hand: re-run the script after adding or changing files, then verify with `node tools/archive-index/build-index.mjs --check`.',
    '',
    `- **Files:** ${totals.files}`,
    `- **Total size:** ${formatBytes(totals.bytes)} (${totals.bytes.toLocaleString('en-GB')} bytes)`,
    '- **Machine-readable manifest:** [index.json](index.json) (full SHA-256 per file)',
    '',
  ];

  for (const [group, rows] of groups) {
    lines.push(group ? `## ${group}` : '## Root files', '');
    lines.push('| File | Size | Kind | SHA-256 | Description |');
    lines.push('| --- | ---: | --- | --- | --- |');
    for (const row of rows) {
      const name = group ? row.path.slice(group.length) : row.path;
      const desc = row.description.replace(/\|/g, '\\|');
      lines.push(
        `| [${name}](${row.path}) | ${formatSize(row.bytes)} | ${row.kind} | \`${row.sha256.slice(0, 12)}\` | ${desc} |`,
      );
    }
    lines.push('');
  }

  return { manifest, markdown: lines.join('\n') };
};

const { manifest, markdown } = compute();

if (process.argv.includes('--check')) {
  const problems = [];

  if (!existsSync(INDEX_JSON)) {
    problems.push('index.json is missing');
  } else {
    let committed = null;
    try {
      committed = JSON.parse(readFileSync(INDEX_JSON, 'utf8'));
    } catch (error) {
      problems.push(`index.json is not valid JSON: ${error.message}`);
    }
    if (committed) {
      const committedByPath = new Map((committed.files ?? []).map((f) => [f.path, f]));
      const currentByPath = new Map(manifest.files.map((f) => [f.path, f]));

      for (const file of manifest.files) {
        const old = committedByPath.get(file.path);
        if (!old) {
          problems.push(`unlisted file: ${file.path}`);
        } else if (old.bytes !== file.bytes || old.sha256 !== file.sha256) {
          problems.push(
            `changed file: ${file.path} (${old.bytes} -> ${file.bytes} bytes, sha256 ${String(old.sha256).slice(0, 12)} -> ${file.sha256.slice(0, 12)})`,
          );
        } else if (old.kind !== file.kind || old.description !== file.description) {
          problems.push(`stale metadata: ${file.path}`);
        }
      }
      for (const old of committed.files ?? []) {
        if (!currentByPath.has(old.path)) problems.push(`missing file: ${old.path}`);
      }
      if (
        committed.totals?.files !== manifest.totals.files ||
        committed.totals?.bytes !== manifest.totals.bytes
      ) {
        problems.push(
          `totals differ: index.json says ${committed.totals?.files} files / ${committed.totals?.bytes} bytes, tree has ${manifest.totals.files} files / ${manifest.totals.bytes} bytes`,
        );
      }
    }
  }

  if (!existsSync(INDEX_MD)) {
    problems.push('INDEX.md is missing');
  } else if (readFileSync(INDEX_MD, 'utf8') !== markdown) {
    problems.push('INDEX.md is out of date with the files (re-run the script)');
  }

  if (problems.length) {
    console.error('Archive check failed:');
    for (const problem of problems) console.error(` - ${problem}`);
    process.exit(1);
  }
  console.log(
    `Archive check passed: ${manifest.totals.files} files, ${formatBytes(manifest.totals.bytes)}, all SHA-256 hashes match.`,
  );
  process.exit(0);
}

writeFileSync(INDEX_JSON, JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(INDEX_MD, markdown);
console.log(
  JSON.stringify({
    wrote: ['index.json', 'INDEX.md'],
    files: manifest.totals.files,
    bytes: manifest.totals.bytes,
  }),
);
