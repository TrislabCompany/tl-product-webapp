## What and why

<!-- What this PR changes, and why. -->

## Checklist

- [ ] `node scripts/precheck.mjs` and `node scripts/affected-tests.mjs` pass locally (CI runs the rest; never the whole suite)
- [ ] Every breaking change (API, settings, migrations) is described above with what a product has to change, or there is none. In development mode they are allowed (`AGENTS.md`)
- [ ] The framework pins are a release, or the prerelease of an already merged framework pull request (tl-product-ideas D-50; docs/getting-started.md, section 4)
- [ ] `platform.yaml` is unchanged, or the change is described above and stays within the stamp's caps
- [ ] Screenshots of the changed pages are attached, or nothing visible changed
