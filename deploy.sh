#!/usr/bin/env bash
# Build the site and publish it to the GCS bucket behind
# https://tracker.1thing.org (and hatecrimetracker.1thing.org) without a broken-page window.
#
# Why this order:
# - Files under build/static/ have a content hash in their name, so a new
#   build never overwrites an old one. They go up first, with gzip compression
#   and a 1-year immutable cache.
# - Everything else (locales, data/news JSON, manifest, images) keeps the
#   same name between builds. It goes up next with gzip compression and
#   "no-cache", so browsers and the CDN re-check it and new translations show
#   up at once.
# - index.html goes up last, also gzipped with "no-cache". Until it lands,
#   visitors get the old page, whose JS is still in the bucket; after, the
#   new page, whose JS is already there.
# - Nothing is deleted. Old hashed files stay so open tabs and any cached old
#   page keep working (a build adds roughly 10 MB). To clean them up later,
#   delete objects under static/ that are not in a recent build.
set -euo pipefail
cd "$(dirname "$0")"

BUCKET="${BUCKET:-gs://hatecrimetracker}"
PROJECT="hate-crime-tracker"
HASHED_CACHE="Cache-Control:public, max-age=31536000, immutable"
NO_CACHE="Cache-Control:no-cache"

yarn build

gcloud config set project "$PROJECT"

# Do not try -m for parallel deployment. It is not reliable and often stuck.

# 1. Hashed JS/CSS/media (gzipped + immutable 1-year cache).
gsutil -h "$HASHED_CACHE" cp -z js,css,svg,map,txt -R build/static "$BUCKET/"

# 2. Everything else except index.html (gzipped + no-cache).
for f in build/*; do
  name="$(basename "$f")"
  case "$name" in
    static | index.html) continue ;;
  esac
  gsutil -h "$NO_CACHE" cp -z html,js,css,json,svg,xml,txt,ico -R "$f" "$BUCKET/"
done

# 2b. Upload .well-known (Universal Links / App Links) explicitly since `build/*`
# skips dot-directories, and set Content-Type: application/json (required by iOS
# for extensionless apple-app-site-association).
if [ -d build/.well-known ]; then
  gsutil -h "$NO_CACHE" -h "Content-Type:application/json" cp -R build/.well-known "$BUCKET/"
fi

# 3. index.html last (gzipped + no-cache).
gsutil -h "$NO_CACHE" cp -z html build/index.html "$BUCKET/index.html"

echo "Deployed to $BUCKET"
