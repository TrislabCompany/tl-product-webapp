## What and why

<!-- What this PR changes, and why. -->

## Checklist

- [ ] `dotnet test src/App.slnx` and `pnpm --dir web test` pass locally
- [ ] Every breaking change (API, settings, migrations) is described above with what a product has to change, or there is none. In development mode they are allowed (`AGENTS.md`)
- [ ] The framework pins are a release, not a prerelease (no `-pr.` in `TrislabFrameworkVersion` or `@trislabcompany/framework-ui`; docs/getting-started.md, section 4)
- [ ] `platform.yaml` is unchanged, or the change is described above and stays within the stamp's caps
- [ ] Screenshots of the changed pages are attached, or nothing visible changed
