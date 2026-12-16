#!/usr/bin/env bash
set -u
BASE="/d/AI Projects/Magic TCG/Herald/effectcraft"

echo "Waiting for RNA (pid 52244)..."
while kill -0 52244 2>/dev/null; do sleep 15; done
echo "RNA finished."

# neo: finish TTS + render
cd "$BASE/neovideo"
echo "=== NEO TTS ==="
../.venv-tts/Scripts/python.exe tts.py && echo "neo tts ok" || echo "neo tts FAILED"
echo "=== NEO RENDER ==="
python render.py && echo "neo render ok" || echo "neo render FAILED"

for code in grn ecl m20 m21; do
  cd "$BASE/${code}video"
  echo "=== ${code} run_all ==="
  bash run_all.sh && echo "${code} DONE" || echo "${code} FAILED"
done

echo "CHAIN DONE"