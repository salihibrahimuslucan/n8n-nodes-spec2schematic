# Publishing — Salih's steps

Everything below is **prepared, not run**. Claude built, linted, and smoke-tested
the package locally; the two account-bound actions — **GitHub push** and
**npm publish** — are yours to run, because they use your credentials.

## State right now

- Local git repo initialized, one clean commit on `main`, correct author
  identity, no `Co-Authored-By`.
- `npm run build` → clean (tsc strict + gulp icons).
- `npm run lint` and the stricter prepublish lint → clean.
- `npm run smoke` → all checks pass against the live service.
- `npm pack --dry-run` → 8 files, ~7 kB (LICENSE, README, `dist/**`, package.json).
- npm name `n8n-nodes-spec2schematic` was free (HTTP 404 on the registry) as of
  2026-07-13 — re-check before publishing.

## 1. Create the GitHub repo and push

Create an **empty** public repo named `n8n-nodes-spec2schematic` under your
account (no README/license — the local repo already has them), then:

```bash
cd D:/n8n-nodes-spec2schematic
git remote add origin https://github.com/salihibrahimuslucan/n8n-nodes-spec2schematic.git
git push -u origin main
```

## 2. Publish to npm

You need an npm account (free) and to be logged in on this machine.

```bash
cd D:/n8n-nodes-spec2schematic
npm login                 # opens browser / prompts for your npm credentials
npm whoami                # confirm you're logged in

# dry run first — confirm the file list is only dist/ + README + LICENSE
npm pack --dry-run

# prepublishOnly re-runs build + the stricter lint automatically
npm publish --access public
```

After it publishes, it appears at
`https://www.npmjs.com/package/n8n-nodes-spec2schematic` and becomes installable
from **n8n → Settings → Community Nodes → Install → `n8n-nodes-spec2schematic`**.

## 3. Add the workflow screenshot (optional but worth it)

The README has a screenshot placeholder. Once installed in your own n8n:

1. Build the `Manual Trigger → spec2schematic (DXF) → Write Files` workflow.
2. Screenshot it, save as `docs/workflow.png`, and replace the placeholder line
   in `README.md`. Commit + push. (This is a docs-only follow-up; the package
   works without it.)

## Bumping a version later

```bash
npm version patch        # or minor / major — updates package.json + git tag
git push --follow-tags
npm publish --access public
```
