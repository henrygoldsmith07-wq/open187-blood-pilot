# OPEN-187 — Blood pilot (archive-index)

Pilot evidence for OPEN-187: a Blood 0.0.25 rewrite of a zero-dependency Node archive-index tool (`tools/archive-index/build-index.mjs`), built and run on a GitHub-hosted Ubuntu 24.04 runner by `.github/workflows/pilot.yml`.

The tool walks a tree, maps extensions to kinds, canonicalises CRLF to LF for text kinds, hashes each file with SHA-256, derives descriptions (fixed map, directory rules, Markdown heading or first line, fallback), writes `index.json` and `INDEX.md`, and verifies them with `--check`.

The fixture and description map here are synthetic; the real archive's map and files stay in the private repository.

Not for publication. Evidence for reports/OPEN-187.md.
