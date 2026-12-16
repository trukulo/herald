import os, sys, json, subprocess, numpy as np, soundfile as sf
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MP4 = os.path.join(ROOT, "effectcraft", "war", "herald-war-match-01.mp4")
REPORT = os.path.join(ROOT, "effectcraft", "war", "verify_match01.txt")
lines = []
def L(s): lines.append(s); print(s, flush=True)

L("=== VERIFY herald-war-match-01.mp4 ===")
if not os.path.exists(MP4):
    L("MISSING: " + MP4); open(REPORT,"w").write("\n".join(lines)); sys.exit(1)
L("size: %.1f MB" % (os.path.getsize(MP4)/1e6))

# ffprobe
try:
    out = subprocess.check_output(["ffprobe","-v","error","-show_format","-show_streams","-of","json",MP4], text=True)
    info = json.loads(out)
    dur = float(info["format"]["duration"])
    L("duration: %.1f s (%.1f min)" % (dur, dur/60))
    for s in info["streams"]:
        L("stream %s: %s %s" % (s["index"], s["codec_type"], s.get("codec_name")))
except Exception as e:
    L("ffprobe error: %s" % e)

# extract audio via ffmpeg
wav = os.path.join(ROOT, "effectcraft", "war", "_verify.wav")
try:
    subprocess.run(["ffmpeg","-y","-i",MP4,"-vn","-ac","1","-ar","24000",wav], check=True, capture_output=True)
    x, sr = sf.read(wav, dtype="float32")
    if x.ndim > 1: x = x.mean(axis=1)
    L("audio samples: %d (%.1f s)" % (len(x), len(x)/sr))
    peak = float(np.max(np.abs(x)))
    rms = float(np.sqrt(np.mean(x**2)))
    L("peak: %.3f  rms: %.3f" % (peak, rms))
    # leading silence
    thr = 0.005
    nz = np.where(np.abs(x) > thr)[0]
    if len(nz):
        L("first sound at: %.2f s" % (nz[0]/sr))
        L("last sound at: %.2f s" % (nz[-1]/sr))
        L("trailing silence: %.2f s" % ((len(x)-nz[-1])/sr))
    # clipping
    clip = int(np.sum(np.abs(x) > 0.99))
    L("clipped samples: %d" % clip)
    # check start has music (first 2s energy)
    first2 = x[:int(2*sr)]
    L("first 2s rms: %.4f (should be >0 if music starts)" % float(np.sqrt(np.mean(first2**2))))
except Exception as e:
    L("audio extract error: %s" % e)
finally:
    if os.path.exists(wav):
        os.remove(wav)

open(REPORT,"w",encoding="utf-8").write("\n".join(lines))
L("report written: " + REPORT)