#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node_modules/.bin/esbuild src/bogor.js --bundle --minify --outfile=bogor.js
