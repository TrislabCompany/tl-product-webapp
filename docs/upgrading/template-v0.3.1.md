# template-webapp v0.3.1

The template is now released by release-please instead of the `template-release` workflow. This changes how the template is released, not what a webapp contains. Nothing a webapp has to do by hand.

## Breaking

No.

## Requires

Nothing new.

## Changes by ownership

### shared

- **`AGENTS.md`** (#101): the release rule names release-please and conventional titles, and the `release-template` skill is gone.

### template-only

- **`.github/workflows/release-please.yml`**, **`release-please-config.json`**, **`.release-please-manifest.json`**, **`version.txt`**, **`CHANGELOG.md`** (#101): the template's release. A webapp never receives them.
- **`.markdownlint-cli2.jsonc`** (#103): the lint config of the template; it ignores the generated `CHANGELOG.md`.
- **`.github/workflows/template-release.yml`** and **`.agents/skills/release-template/`** (#101): removed.
