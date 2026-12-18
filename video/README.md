# Demo video

The 1-minute demo (`docs/demo.mp4`) is edited in code with [Remotion](https://www.remotion.dev): camera moves, close-ups and callouts are keyframes in `src/Demo.tsx`.

1. Serve the static site on port 4173 (`cd frontend && NEXT_PUBLIC_STATIC=1 npx next build && cd out && python3 -m http.server 4173`).
2. Capture the recorded demo in 2x resolution with its audio: `node capture.mjs <dir>` (needs Playwright), then assemble the frames into `public/source.mp4` and the call audio into `public/source.wav`.
3. Generate the music bed: `uv run python gen_music.py` (synthesised, no licensing).
4. `npm install && npm run render`.
