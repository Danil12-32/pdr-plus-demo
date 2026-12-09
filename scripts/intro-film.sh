#!/usr/bin/env bash
set -euo pipefail
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
out=site/assets
ff() { ffmpeg -nostdin -hide_banner -loglevel error -y -filter_threads 1 "$@"; }
clip() {
  local name=$1 size=$2 id
  shift 2
  for id in "$@"; do
    echo "Acquiring $name from Pexels $id"
    if curl -fsSL --retry 1 --max-time 75 "https://www.pexels.com/download/video/$id/" -o "$work/$name.mov" &&
      ff -i "$work/$name.mov" -t 8 -an -vf "fps=25,scale=$size:force_original_aspect_ratio=increase,crop=$size,setsar=1,eq=saturation=0.76:contrast=1.04" -c:v libx264 -threads 2 -preset fast -crf 23 -maxrate 2200k -bufsize 3200k -pix_fmt yuv420p -movflags +faststart "$out/$name.mp4"; then
      ff -ss 0.1 -i "$out/$name.mp4" -frames:v 1 -quality 76 "$out/$name.webp"
      echo "Used $id for $name"
      return 0
    fi
  done
  return 1
}
clip night 1440:810 29498826 30418730
clip finish 1440:810 6159208 6872070
clip machine 1440:810 6158135 6157779
clip pad 1280:720 6159183 6159147
clip cloth 720:1280 6872478 37614851
# Cut on motion. End on the start of the first take so the loop joins in camera.
ff -i "$out/night.mp4" -i "$out/machine.mp4" -i "$out/finish.mp4" -filter_complex_threads 1 -filter_complex '
[0:v]split=2[a][b];
[a]trim=start=1:end=5,setpts=PTS-STARTPTS[v0];
[1:v]trim=start=1:end=4.2,setpts=PTS-STARTPTS[v1];
[2:v]trim=start=0:end=3.6,setpts=PTS-STARTPTS[v2];
[b]trim=end=1,setpts=PTS-STARTPTS[v3];
[v0][v1][v2][v3]concat=n=4:v=1:a=0[v]' -map '[v]' -an -c:v libx264 -threads 2 -preset fast -crf 23 -maxrate 1550k -bufsize 1800k -pix_fmt yuv420p -movflags +faststart "$out/intro.mp4"
ff -i "$out/intro.mp4" -frames:v 1 -quality 78 "$out/intro.webp"
ffprobe -v error -show_entries format=duration,size -of compact "$out/intro.mp4"
