#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
revision=20613678aef9880cef5d8555dbafc8e4b07cc90e
if [ ! -d indomap ]; then
  git init indomap
  git -C indomap remote add origin https://github.com/indomap/indomap.github.io.git
fi
cd indomap
if ! git rev-parse --verify HEAD >/dev/null 2>&1; then
  git fetch --depth=1 origin "$revision"
  git checkout --detach FETCH_HEAD
fi
if [ "$(git rev-parse HEAD)" != "$revision" ]; then
  echo "Versi IndoMap berbeda. Gunakan direktori instalasi baru." >&2
  exit 1
fi
if ! git apply --reverse --check ../src/indomap-bogor.patch 2>/dev/null; then
  git apply ../src/indomap-bogor.patch
fi
npm ci --no-audit --no-fund
npm run build
