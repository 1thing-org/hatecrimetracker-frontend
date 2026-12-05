#!/usr/bin/env bash
set -euo pipefail

yarn build
gcloud config set project hate-crime-tracker

# Do not try -m for parallel deployment. It is not reliable and often stuck.
# 1) Upload content-hashed static bundles first with gzip compression and 1-year immutable cache.
gsutil -h "Cache-Control:public, max-age=31536000, immutable" \
  cp -z js,css,svg,map,txt -R build/static gs://hatecrimetracker/

# 2) Upload non-hashed assets (locales, images, icons, etc.) with gzip compression and short cache.
gsutil -h "Cache-Control:public, max-age=3600" \
  cp -z json,svg,xml,txt,ico -R build/locales build/images gs://hatecrimetracker/

# 3) Upload root entry files last with no-cache so clients immediately pick up new bundles.
for f in build/*; do
  if [ -f "$f" ]; then
    gsutil -h "Cache-Control:no-cache, max-age=0" \
      cp -z html,json,js,css,xml,txt "$f" gs://hatecrimetracker/
  fi
done