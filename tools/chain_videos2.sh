#!/usr/bin/env bash
set -u
BASE="/d/AI Projects/Magic TCG/Herald/effectcraft"

echo "Waiting for RNA TTS (pid 7258)..."
while kill -0 7258 2>/dev/null; do sleep 15; done
echo "RNA TTS finished."

echo "Waiting for NEO TTS (pid 7285)..."
while kill -0 7285 2>/dev/null; do sleep 15; done
echo "NEO TTS finished."

# Render NEO
cd "$BASE/neovideo"
echo "=== NEO RENDER ==="
python render.py && echo "neo render ok" || echo "neo render FAILED"

# RNA: render (TTS done)
cd "$BASE/rnavideo"
echo "=== RNA RENDER ==="
python render.py && echo "rna render ok" || echo "rna render FAILED"

# GRN, ECL, M20, M21: full run_all
for code in grn ecl m20 m21; do
  cd "$BASE/${code}video"
  echo "=== ${code} run_all ==="
  bash run_all.sh && echo "${code} DONE" || echo "${code} FAILED"
done

# Battle video 1 (match index 1)
cd "/d/AI Projects/Magic TCG/Herald"
echo "=== BATTLE MATCH 01 RENDER ==="
"$BASE/.venv-tts/Scripts/python.exe" effectcraft/war/match_render.py --match=1 && echo "battle match 01 ok" || echo "battle match 01 FAILED"

echo "CHAIN DONE"
# Verify match 01
cd "/d/AI Projects/Magic TCG/Herald"
echo "=== VERIFY MATCH 01 ==="
python tools/verify_match01.py && echo "verify ok" || echo "verify FAILED"

# Chapter 0 (tournament intro)
cd "/d/AI Projects/Magic TCG/Herald"
echo "=== CHAPTER0 BUILD ==="
python effectcraft/war/chapter0_build.py && echo "build ok" || echo "build FAILED"
echo "=== CHAPTER0 TTS ==="
effectcraft/.venv-tts/Scripts/python.exe effectcraft/war/chapter0_tts.py && echo "tts ok" || echo "tts FAILED"
echo "=== CHAPTER0 RENDER ==="
effectcraft/.venv-tts/Scripts/python.exe effectcraft/war/chapter0_render.py && echo "render ok" || echo "render FAILED"

echo "ALL DONE"
