# Contributing to @camcima/nestjs-memory-microservices

Thanks for your interest in contributing! This document covers the basics.

## Prerequisites

- Node.js 22, 24 or 26 for development, tests and builds; CI covers all three
- Node.js 24 to cut a release
- pnpm (the version is pinned by `packageManager`; use [Corepack](https://nodejs.org/api/corepack.html) or `npm i -g pnpm`)
- On Windows, use [WSL](https://learn.microsoft.com/windows/wsl/): the release scripts spawn
  `pnpm` and `npm` without a shell, and the git hooks run multi-line `sh` commands

## Setup

```bash
git clone https://github.com/camcima/nestjs-memory-microservices.git
cd nestjs-memory-microservices
pnpm install
```

`pnpm install` also installs the git hooks (`prepare` runs `lefthook install`).

## Development workflow

```bash
pnpm test              # run the tests
pnpm run test:watch    # watch mode
pnpm run lint          # type check, then oxlint
pnpm run format        # format with oxfmt
pnpm run format:check  # check formatting without writing
pnpm run build         # build
pnpm run test:coverage # tests with coverage
pnpm run test:package  # install the packed tarball into an empty project and import it
pnpm run verify:pack   # pack the tarballs and check them as a consumer would
```

CI and the release tooling rely on these scripts plus `test:coverage`, `release`, `release:tag`
and `prepare`; [RELEASING.md](./RELEASING.md#package-setup) lists all of them and the
devDependencies they need.

## Git hooks

[Lefthook](https://github.com/evilmartians/lefthook) runs these checks:

- **pre-commit** (in parallel): `oxlint --deny-warnings` and `oxfmt --check` on staged files, plus
  `gitleaks git --pre-commit --staged --redact` when [gitleaks](https://github.com/gitleaks/gitleaks) is installed
- **commit-msg**: commitlint validates the message against Conventional Commits
- **pre-push**: gitleaks over the commits being pushed (`@{u}..HEAD`), when installed

Install gitleaks if you can; CI scanning does not replace catching a secret before it is pushed.

## Lint and format

[oxlint](https://oxc.rs/docs/guide/usage/linter) lints with the shared rule set in
`.oxlint/standard.json`, including type-aware rules, and
[oxfmt](https://oxc.rs/docs/guide/usage/formatter) formats in the shared style from
`.oxfmtrc.json`. Both files are copied from the camcima library standard, so change neither here.
Repo-specific lint settings go in `.oxlintrc.json`: turn a rule off only as narrowly as possible,
with the reason in a comment. Format ignores go in `.prettierignore`.

## Conventional Commits

Commit messages and **pull request titles** must follow
[Conventional Commits](https://www.conventionalcommits.org/). Pull requests are squash-merged and
the squash title is what feeds `CHANGELOG.md`, so the `pr-title` check enforces it.

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

Common types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `build`, `ci`, `perf`.
`feat`, `fix`, `perf`, `revert`, `docs` and `refactor` appear in the changelog; the rest are hidden.
Type the title for what the change contains: a `fix:` that also adds public API undersells the release.

## Making changes

1. Create a feature branch from `main`.
2. Make your changes, with tests for any new or changed behavior.
3. Make sure `pnpm test`, `pnpm run lint` and `pnpm run format:check` pass.
4. Update the documentation if the public API changes.
5. Open a pull request. CI must pass (`ci-ok` is the required check, plus `pr-title`).

## Compatibility checks

The library supports NestJS 10, 11 and 12, while the development baseline is Nest 11. The
`nestjs-compat` CI job installs Nest 10.0.0, the latest Nest 10 and Nest 12 over the dev baseline
and runs lint and the test suite.
The `package-smoke-test` job packs the library, installs the tarball into an empty project and
imports it, which catches a runtime import that `package.json` does not declare.
`verify:pack` additionally checks the tarball with publint and Are the Types Wrong.

## Dependencies

- pnpm refuses packages published less than 7 days ago (`minimumReleaseAge`); Dependabot waits
  the same 7 days before opening a PR.
- Install scripts are denied by default. Allowing one means an `allowBuilds` entry in
  `pnpm-workspace.yaml` with a reason.
- Security advisories are scanned by OSV-Scanner and the scan blocks CI. Ignoring one needs a
  per-advisory `[[IgnoredVulns]]` entry in `osv-scanner.toml` with an `ignoreUntil` date at most
  90 days out and a reason.

## Releasing

Maintainers: see [RELEASING.md](./RELEASING.md). Releases are published by CI; nothing is
published from a laptop.

## License

By contributing, you agree that your contributions will be licensed under the project's license.
