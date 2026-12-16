#!/usr/bin/env bash
set -u
BASE="/d/AI Projects/Magic TCG/Herald/effectcraft"

echo "Waiting for neo TTS (pid 40468) to finish..."
while kill -0 40468 2>/dev/null; do sleep 10; done
echo "neo TTS done."

cd "$BASE/neovideo"
echo "=== rendering neo ==="
python render.py && echo "neo rendered" || echo "neo render FAILED"

for code in rna grn ecl m20 m21; do
  cd "$BASE/${code}video"
  echo "=== running ${code}video ==="
  bash run_all.sh && echo "${code} DONE" || echo "${code} FAILED"
done

echo "ALL DONE"