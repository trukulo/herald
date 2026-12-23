import os, subprocess, textwrap, wave
import numpy as np
import av
from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\AI Projects\Magic TCG\Herald"
WORK = os.path.join(ROOT, "video_work_en")
os.makedirs(WORK, exist_ok=True)
DOCS = os.path.join(ROOT, "docs")
W, H = 1920, 1080
FPS = 30
SR = 44100
TRANS = 12  # frames for fade

segments = [
 ("Hook", "Good morning, class. Today we talk about money. Not the money you earn, but the money you lose playing Magic. Specifically, the miracle that a format with rares and mythics costs less than a format of only commons. Yes, you heard right. Commons. More expensive. The world upside down, but with mana."),
 ("What is Herald", "Herald is a format played with a collection of one hundred cards from a single set. Not a deck. A collection. You pick two colours, form a pair, and play best of three. One veto per colour. A Herald that gives you a bonus. And singleton: one copy of each card. Like Highlander, but with cheap boosters and no crying over your wallet."),
 ("Cost comparison", "Pauper: only commons. Herald: rares and mythics. And still, Herald costs three to five times less. Because in Pauper you pay for bottlenecks: playsets of four copies of a common that appeared once in a Commander precon. In Herald, one copy is enough. Singleton is the great economic equaliser."),
 ("Why Pauper is expensive", "In Pauper, the sideboard sometimes costs almost as much as the deck. Eight loose cards represent half the budget. And every new set can print a common that breaks the meta and forces you to buy. It is the format where common means expensive. Pure financial irony."),
 ("Why Herald is cheap", "In Herald, with eighteen to twenty-six euros you have a whole world ready for best of three with vetoes. No non-basic lands. No artifacts. Only cards from the set. And because it is singleton, a mythic is worth the same as a common in slot terms: one copy."),
 ("Accessibility", "For the price of a Tier one Pauper deck, one hundred to one hundred fifty euros, you can build four to six Herald collections. That is a league at home. You rotate worlds, ban colours, choose your Herald. You do not buy a deck; you buy a format."),
 ("Replayability", "Simulation data says the top three, ori, fdn and blb, win eighty-one percent of titles in smart mode. But below, everyone has their star pair. Each world has its identity. And the veto forces adaptation every game."),
 ("Bo3 and vetoes", "The veto is the jewel. In games two and three, each player bans a colour from the opponent. It is not removing their best card; it is removing a whole colour. That forces synergy thinking, not staple thinking. And best of three with no repeated pairs makes depth real."),
 ("Netdecking", "In Pauper, you copy a list. In Herald, you cannot. The format is closed per set: one hundred cards, singleton. Exploration is mandatory. You find synergies you discovered yourself, not copied from the internet. And because each set is a world, the meta is local: your group, your discoveries."),
 ("Where Pauper wins", "Honesty: Pauper wins on liquidity. Its staples are reused in Commander, Modern and more. If you sell a Spellstutter Sprite, it sells. In Herald, once you pay twenty to thirty euros, many cards are set bulk. The money is amortised by playing, not reselling."),
 ("Closing", "The strong argument is not that Herald is cheaper than Pauper. It is: for less than a Tier one Pauper deck costs, you have a complete competitive format with three or four worlds to rotate in your group. And that is the best investment in Magic since someone said tap to add mana. Class dismissed. Chalk down."),
]

# per-segment background image (None = solid)
seg_images = [None, None, "cost_chart.jpg", None, None, None, None, "veto_diagram.jpg", None, None, None]

FONT_TITLE = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_BODY = r"C:\Windows\Fonts\segoeui.ttf"
try:
    font_title = ImageFont.truetype(FONT_TITLE, 64)
    font_body = ImageFont.truetype(FONT_BODY, 36)
    font_footer = ImageFont.truetype(FONT_BODY, 24)
except Exception:
    font_title = ImageFont.load_default()
    font_body = ImageFont.load_default()
    font_footer = ImageFont.load_default()

avatar = Image.open(os.path.join(DOCS, "avatar_professor.jpg")).convert("RGBA").resize((260, 260))

def make_slide(title, text, bg_name):
    if bg_name:
        bg = Image.open(os.path.join(DOCS, bg_name)).convert("RGB").resize((W, H))
        # darken
        bg = Image.blend(bg, Image.new("RGB", (W, H), (0, 0, 0)), 0.55)
    else:
        bg = Image.new("RGB", (W, H), (20, 24, 32))
    img = bg.convert("RGBA")
    d = ImageDraw.Draw(img)
    d.text((80, 60), title, fill=(255, 210, 80), font=font_title)
    lines = textwrap.wrap(text, width=70)
    y = 170
    for line in lines:
        d.text((80, y), line, fill=(235, 235, 235), font=font_body)
        y += 44
    d.text((80, H - 60), "MTG Herald: Cheaper than Pauper", fill=(150, 150, 150), font=font_footer)
    # avatar bottom-right
    img.paste(avatar, (W - 300, H - 300), avatar)
    return img.convert("RGB")

# Audio
audio_files = []
for i, (title, text) in enumerate(segments):
    txt_path = os.path.join(WORK, f"seg{i:02d}.txt")
    wav_path = os.path.join(WORK, f"seg{i:02d}.wav")
    with open(txt_path, "w", encoding="utf-8") as f:
        f.write(text)
    subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
                   os.path.join(DOCS, "tts.ps1"), "-textFile", txt_path, "-outFile", wav_path], check=True)
    audio_files.append(wav_path)
    print("audio", i)

# Slides
slides = []
for i, (title, text) in enumerate(segments):
    slide = make_slide(title, text, seg_images[i])
    path = os.path.join(WORK, f"slide{i:02d}.png")
    slide.save(path)
    slides.append(path)

# Durations + audio arrays
durations = []
audio_arrays = []
for wav_path in audio_files:
    container_in = av.open(wav_path)
    stream = container_in.streams.audio[0]
    resampler = av.AudioResampler(format='fltp', layout='stereo', rate=SR)
    chunks = []
    for frame in container_in.decode(audio=0):
        for rf in resampler.resample(frame):
            chunks.append(rf.to_ndarray())
    arr = np.concatenate(chunks, axis=1) if chunks else np.zeros((2, 0), dtype=np.float32)
    audio_arrays.append(arr)
    with wave.open(wav_path, 'rb') as w:
        durations.append(w.getnframes() / w.getframerate())
    container_in.close()

# Build timeline
gap_samples = int(0.6 * SR)
seg_frame_ranges = []
cursor = 0
for i in range(len(durations)):
    nframes = int(round((durations[i] + 0.6) * FPS))
    seg_frame_ranges.append((cursor, cursor + nframes, i))
    cursor += nframes
total_frames = cursor

full_audio = []
for i, arr in enumerate(audio_arrays):
    full_audio.append(arr)
    full_audio.append(np.zeros((2, gap_samples), dtype=np.float32))
full_audio = np.concatenate(full_audio, axis=1) if full_audio else np.zeros((2, 0), dtype=np.float32)
samples_per_frame = SR // FPS
expected = total_frames * samples_per_frame
if full_audio.shape[1] < expected:
    full_audio = np.concatenate([full_audio, np.zeros((2, expected - full_audio.shape[1]), dtype=np.float32)], axis=1)
else:
    full_audio = full_audio[:, :expected]

def seg_for_frame(fi):
    for s, e, i in seg_frame_ranges:
        if s <= fi < e:
            return i
    return seg_frame_ranges[-1][2]

# Load slide images as numpy
slide_imgs = [np.array(Image.open(p).convert("RGB")) for p in slides]
black = np.zeros((H, W, 3), dtype=np.uint8)

def blend(a, b, alpha):
    return (a.astype(np.float32) * (1 - alpha) + b.astype(np.float32) * alpha).astype(np.uint8)

# Encode
final = os.path.join(ROOT, "MTG_Herald_Cheaper_Than_Pauper_EN.mp4")
container = av.open(final, mode='w')
vstream = container.add_stream('libx264', rate=FPS)
vstream.width, vstream.height, vstream.pix_fmt = W, H, 'yuv420p'
vstream.options = {'preset': 'medium', 'crf': '23'}
astream = container.add_stream('aac', rate=SR)
astream.layout = 'stereo'

audio_cursor = 0
for fi in range(total_frames):
    si = seg_for_frame(fi)
    s, e, _ = seg_frame_ranges[si]
    local = fi - s
    nframes = e - s
    curr = slide_imgs[si]
    # fade in
    if local < TRANS:
        alpha = local / TRANS
        frame_arr = blend(black, curr, alpha)
    # fade out
    elif local >= nframes - TRANS:
        alpha = (nframes - 1 - local) / TRANS
        frame_arr = blend(black, curr, alpha)
    else:
        frame_arr = curr
    vframe = av.VideoFrame.from_ndarray(frame_arr, format='rgb24')
    vframe.pts = fi
    for pkt in vstream.encode(vframe):
        container.mux(pkt)
    chunk = full_audio[:, audio_cursor:audio_cursor + samples_per_frame]
    if chunk.shape[1] < samples_per_frame:
        chunk = np.concatenate([chunk, np.zeros((2, samples_per_frame - chunk.shape[1]), dtype=np.float32)], axis=1)
    aframe = av.AudioFrame.from_ndarray(chunk, format='fltp', layout='stereo')
    aframe.sample_rate = SR
    aframe.pts = audio_cursor
    for pkt in astream.encode(aframe):
        container.mux(pkt)
    audio_cursor += samples_per_frame
    if fi % 100 == 0:
        print("frame", fi, "/", total_frames)

for pkt in vstream.encode(None):
    container.mux(pkt)
for pkt in astream.encode(None):
    container.mux(pkt)
container.close()
print("FINAL", final)
