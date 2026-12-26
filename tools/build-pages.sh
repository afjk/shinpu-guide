#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/prepare-vincent.mjs
node tools/prepare-en-asr.mjs
node tools/search-index.mjs
for check in check.cjs check-pins.cjs check-geo.mjs check-arrival.mjs check-field.mjs check-pages.mjs check-visit.mjs check-numbered.mjs \
  check-adaptive.mjs check-social.mjs check-conversation-app.mjs check-microphone.mjs check-continuous.mjs check-audio-routing.mjs \
  check-site-view.mjs check-feedback.mjs check-playback.mjs check-tts.mjs check-search-state.mjs check-search.mjs \
  check-rewrite.mjs check-qwen-stream.mjs check-en-conversation.mjs check-en-speech.mjs check-en-mic.mjs check-en-app.mjs check-vincent-words.mjs check-vincent.mjs check-en-asr.mjs; do
  echo "Running $check"
  node "tools/$check"
done
