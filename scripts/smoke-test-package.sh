#!/usr/bin/env bash
# Installs the packed package into an empty project, the way a consumer would,
# and imports it. The repo's own node_modules always contains every NestJS
# package, so only a clean install can catch a runtime import that
# package.json does not declare.
set -euo pipefail

repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work_dir="$(mktemp -d)"
trap 'rm -rf "$work_dir"' EXIT

cd "$repo_dir"
pnpm run build
pnpm pack --pack-destination "$work_dir" >/dev/null
tarball="$(ls "$work_dir"/*.tgz)"

mkdir "$work_dir/consumer"
cd "$work_dir/consumer"
npm init -y >/dev/null
# npm 7+ installs declared peerDependencies automatically, so the package
# alone must be enough.
npm install --no-audit --no-fund --ignore-scripts "$tarball"

node -e "
  require('reflect-metadata');
  const pkg = require('@camcima/nestjs-memory-microservices');
  for (const name of ['MemoryServer', 'MemoryContext', 'createTestingMicroservice', 'MEMORY_TRANSPORT']) {
    if (!(name in pkg)) throw new Error('missing export: ' + name);
  }
  new pkg.MemoryServer();
  console.log('Package smoke test passed');
"
