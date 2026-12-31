# Template releases

For the template's maintainers. This page is `template-only`: product repositories never get it. How a product repository takes a release is in [upgrading/README.md](upgrading/README.md).

## Ownership of every path

`template-manifest.yaml` gives every path of the template one ownership: `platform`, `shared`, `product`, `template-only` or `sample`. The first rule whose pattern matches a path wins; `*` matches within one folder, `**` across folders. Its `skills` list names the template's skills and their ownership, and each skill's front matter repeats it (`metadata.owner: template-webapp`, `metadata.ownership`).

`pnpm --dir web test` runs `scripts/check-template-manifest.mjs`, so `ci / ci` fails when:

- a file matches no rule;
- a folder in `.agents/skills/` isn't listed under `skills`, or a listed skill has no `SKILL.md`;
- a skill's front matter doesn't match its ownership, or its path has another ownership;
- a skill has no pointer `.claude/skills/<name>/SKILL.md` with the same front matter and ownership, or a pointer has no skill;
- the template block of `AGENTS.md` doesn't list exactly the `platform` and `shared` skills;
- `AGENTS.md`, which is copied into every product, names the template's release tags (`<template>/v...`).

In a product repository there is no manifest, and the check passes at once.

When you add a file, give it a rule first. Choose by who changes it after the repository is created:

- `platform`: the platform team, and the product must take every change as it is;
- `shared`: a starting point the product team may adapt;
- `product`: the product's own from the first day;
- `template-only`: about maintaining the template, or only needed to make a repository from it (the init script and its input);
- `sample`: the template's sample content, which `init-repo-setup` deletes from every new product and an update never copies. None today: the sample feature, items, is the product's starting point and stays `product`.

The rules of `template-only` and `sample` come first in `template-manifest.yaml`, before the broad rules such as `scripts/**` and `src/**`, because the first matching rule wins. `init-repo-setup` finds what to delete by these classes and has no list of its own.

## The init script

`node scripts/init-repo-setup.mjs` (input: the options, and `scripts/init/choices.json`) turns a new copy of the template into a product: [modules.md](modules.md#2-choose-the-modules-of-a-product) says what it does. A change to the template must keep it working:

- A line that belongs to a framework module ends with `module:<name>` (a `using`, a `typeof` in the mediator's assemblies, the assembly in `moduleAssemblies`, a package reference, a package version), in `src/Api/Program.cs`, `src/Migrator/Program.cs`, `src/Api/Api.csproj` or `src/Directory.Packages.props`. A line of an optional feature ends with `feature:<name>`, also in `web/src/App.tsx`. Keep each tagged construct on one line. `init-repo-setup` edits only the files in `MARKED_FILES` (`scripts/init-repo-setup.mjs`); its test fails when a file with a marker is missing from the list.
- A new module, or a module's own file, is added to `scripts/init/choices.json`.
- A new path that only makes sense in the template gets the class `template-only` before the broad rules.

The workflow `template-init.yml` copies the repository on every PR and push to `main`, runs the script with each choice (only Identity; every module), then builds the result and runs its unit tests and the front end's checks. `scripts/init-repo-setup.test.mjs` tests the script itself.

## Changing the template

Every change is a PR to `main`, and `ci / ci` must pass. `update-from-template`, `scripts/update-from-template.mjs` (with its tests) and `docs/upgrading/README.md` have the same process in all three templates, apart from `metadata.owner` and the examples of the ownership table: change them in all three together. The `release` skill and `docs/deployment.md` of this template describe Container Apps and are its own.

How developers deploy and release is written in two places that must agree: `docs/deployment.md` (section 7, "Steps for developers") and the `release` skill, which links to those headings and to the workflows' names. Change them together, and keep the headings the skill links to: changing one is breaking. A product repository gets the change only through a template release and its `update-from-template` PR, the canary first ([Releasing](#releasing)).

A framework upgrade in the template is a pull request that raises `TrislabFrameworkVersion` in `src/Directory.Packages.props` to a published version, takes every MINOR in order, and passes `ci / ci` with the integration tests. That check is the gate before products take the release. The starter can also be deployed to the sandbox, for demos and to check the deploy process.

## Releasing

The template releases by itself through release-please ([.github/workflows/release-please.yml](../.github/workflows/release-please.yml), `release-please-config.json`, `.release-please-manifest.json`). Nobody tags by hand, and never a `v*` tag.

1. **Title every PR as a Conventional Commit** (`feat: …`, `fix: …`, `feat!: …` for a breaking change). A squash merge uses the title, and release-please reads it. Other titles are ignored, so nothing releases. Under `0.x` a feature and a breaking change are a minor version and a fix is a patch. **Breaking** means removing or renaming a path that products use, changing a `docs/` heading a skill links to, renaming a skill or a command, adding a skill name, or a new required variable or secret of the GitHub Environments.
2. When a change merges to `main`, release-please opens or updates one release PR `chore(main): release template-webapp X.Y.Z` with the new version and `CHANGELOG.md`. The app `trislab-release-please` opens it, so `ci / ci` runs on it.
3. **Add the upgrade notes to the release PR's branch** (`release-please--branches--main--components--template-webapp`): `docs/upgrading/template-vX.Y.Z.md` (Breaking, Requires, Changes by ownership, Upgrade steps) and a row in the table below. `update-from-template` reads the notes at the tag, so a release without them makes every update PR ask for an agent.
4. A person merges the release PR. release-please tags the merge commit `template-webapp/vX.Y.Z` and creates the GitHub Release. The app pushes the tag through the bypass of the tag ruleset `release-tag-creation`; if that is refused, check that the app is a bypass actor.
5. The canary `<repository>` takes the release first with `update-from-template`. The other `active` repositories of this template in `catalog/repos.yaml` follow once its update is merged and deployed.

## Releases

| Version | Breaking | Requires | Notes |
| --- | --- | --- | --- |
| `v0.1.0` | yes (first release: the starter on the framework packages) | `app-workflows >= v0.2.0`; `tl-framework` 0.2.0; read access to the framework's packages ([deployment.md](deployment.md#8-access-to-the-frameworks-packages)) | [template-v0.1.0.md](upgrading/template-v0.1.0.md) |
| `v0.3.1` | no | nothing new | [template-v0.3.1.md](upgrading/template-v0.3.1.md) |
