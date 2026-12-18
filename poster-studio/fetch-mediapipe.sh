#!/usr/bin/env bash
# Download the MediaPipe files Poster Lab uses for face finding and background removal,
# so the page can serve them itself instead of loading them from the CDN.
set -euo pipefail
cd "$(dirname "$0")"
VER=0.10.21
mkdir -p mp/wasm mp/models
tmp=$(mktemp -d)
(cd "$tmp" && npm pack "@mediapipe/tasks-vision@$VER" >/dev/null && tar xzf mediapipe-tasks-vision-*.tgz)
cp "$tmp/package/vision_bundle.mjs" mp/
cp "$tmp/package/wasm/vision_wasm_internal.js" "$tmp/package/wasm/vision_wasm_internal.wasm" mp/wasm/
rm -rf "$tmp"
base=https://storage.googleapis.com/mediapipe-models
curl -fsSL -o mp/models/blaze_face_short_range.tflite "$base/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite"
curl -fsSL -o mp/models/selfie_multiclass_256x256.tflite "$base/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite"
echo "done: $(du -sh mp | cut -f1) in mp/"
