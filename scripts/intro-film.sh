#!/usr/bin/env bash
set -euo pipefail

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
assets='site/assets'

still() {
  local asset="$1" frames="$2" move="$3" anchor="$4" output="$5"
  local filter="scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,zoompan=z='1.02+$move*on/$frames':x='(iw-iw/zoom)*$anchor':y='(ih-ih/zoom)/2':d=$frames:s=960x540:fps=24,setsar=1"
  ffmpeg -hide_banner -loglevel error -y -filter_threads 1 -i "$assets/$asset" \
    -vf "$filter" -an -frames:v "$frames" -c:v libx264 -threads 2 -preset fast -crf 22 -pix_fmt yuv420p "$work/$output.mp4"
}

still 'intro-arrival.webp' 36 .13 .73 '01'
if curl --fail --silent --show-error --location --max-time 12 --max-filesize 36000000 \
    'https://www.pexels.com/download/video/6873151/' -o "$work/wash-stock.mp4" &&
    ffmpeg -hide_banner -loglevel error -y -filter_threads 1 -i "$work/wash-stock.mp4" \
      -vf 'scale=960:540:force_original_aspect_ratio=increase,crop=960:540,setsar=1,fps=24,eq=saturation=0.78:contrast=1.05' \
      -an -frames:v 37 -c:v libx264 -threads 2 -preset fast -crf 22 -pix_fmt yuv420p "$work/02.mp4"; then
  echo 'Wash sequence uses licensed footage from Pexels / Tima Miroshnichenko.'
else
  echo 'Wash sequence uses the original campaign illustration.'
  still 'intro-wash.webp' 37 .105 .62 '02'
fi
still 'repair-before.webp' 34 .18 .53 '03'
still 'repair-during.webp' 46 .125 .57 '04'
still 'repair-after.webp' 33 .065 .51 '05'
still 'hero.webp' 57 .085 .73 '06'

for scene in 01 02 03 04 05 06; do
  printf "file '%s.mp4'\n" "$scene"
done > "$work/shots.txt"

ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$work/shots.txt" \
  -c copy -movflags +faststart "$assets/intro.mp4"
ffprobe -v error -show_entries format=duration,size -of compact "$assets/intro.mp4"
