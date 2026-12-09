#!/usr/bin/env bash
set -euo pipefail
# Shane West, Pexels 28471079. Serve an optimized copy from the published site.
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
curl -fsSL --retry 2 --max-time 60 'https://images.pexels.com/photos/28471079/pexels-photo-28471079.jpeg?auto=compress&cs=tinysrgb&w=1440' -o "$tmp" ||
  curl -fsSL --retry 2 --max-time 60 'https://www.pexels.com/download/28471079/' -o "$tmp"
ffmpeg -nostdin -loglevel error -y -i "$tmp" -vf 'scale=1200:-2' -frames:v 1 -quality 78 site/assets/silver-coupe.webp
