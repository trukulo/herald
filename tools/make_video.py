import os, subprocess, textwrap, wave
import numpy as np
import av
from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\AI Projects\Magic TCG\Herald"
WORK = os.path.join(ROOT, "video_work")
os.makedirs(WORK, exist_ok=True)
DOCS = os.path.join(ROOT, "docs")
W, H = 1920, 1080
FPS = 30
SR = 44100

segments = [
 ("Gancho", "Buenos dias, clase. Hoy vamos a hablar de dinero. No del dinero que ganais, sino del que perdeis jugando a Magic. Concretamente, del milagro de que un formato con raras y miticas cueste menos que un formato de solo comunes. Si, habeis oido bien. Comunes. Mas caros. El mundo al reves, pero con mana."),
 ("Que es Herald", "Herald es un formato que se juega con una coleccion de cien cartas de un solo set. No mazo. Coleccion. Eliges dos colores, formas pareja, y juegas mejor de tres. Un veto por color. Un Heraldo que te da un bonus. Y singleton: una sola copia de cada carta. Como Highlander, pero con sobres baratos y sin llorar por tu wallet."),
 ("Comparativa de costes", "Pauper: solo comunes. Herald: raras y miticas. Y aun asi, Herald cuesta entre tres y cinco veces menos. Porque en Pauper pagas por cuellos de botella: playsets de cuatro copias de una comun que salio una vez en un Commander precon. En Herald, una copia basta. Singleton es el gran igualador economico."),
 ("Por que Pauper es caro", "En Pauper, el sideboard a veces cuesta casi tanto como el mazo. Ocho cartas sueltas representan la mitad del presupuesto. Y cada set nuevo puede imprimir una comun que rompe el meta y te obliga a comprar. Es el formato donde comun significa cara. Ironia financiera pura."),
 ("Por que Herald es barato", "En Herald, con dieciocho a veintiseis euros tienes un mundo entero listo para mejor de tres con vetos. Sin tierras no basicas. Sin artefactos. Solo cartas del set. Y como es singleton, una mitica vale lo mismo que una comun en terminos de slots: una copia."),
 ("Accesibilidad", "Por el precio de un mazo Tier uno de Pauper, de cien a ciento cincuenta euros, te armas cuatro a seis colecciones de Herald. Eso es una liga en casa. Rotas mundos, vetas colores, eliges Heraldo. No compras un mazo; compras un formato."),
 ("Rejugabilidad", "Los datos de simulacion dicen que el top tres, ori, fdn y blb, gana el ochenta y uno por ciento de los titulos en modo smart. Pero por debajo, todos tienen su pareja estrella. Cada mundo tiene su identidad. Y el veto obliga a adaptarse cada partida."),
 ("Bo3 y vetos", "El veto es la joya. En juego dos y tres, cada jugador prohibe un color al rival. No es quitarle su mejor carta; es quitarle todo un color. Eso obliga a pensar en sinergias, no en staples. Y el mejor de tres con parejas sin repetir hace que la profundidad sea real."),
 ("Netdecking", "En Pauper, copias una lista. En Herald, no puedes. El formato es cerrado por set: cien cartas, singleton. La exploracion es obligatoria. Buscas sinergias que descubriste tu, no que copiaste de internet. Y como cada set es un mundo, el meta es local: tu grupo, tus descubrimientos."),
 ("Donde gana Pauper", "Honestidad: Pauper gana en liquidez. Sus staples se reutilizan en Commander, Modern y mas. Si vendes un Spellstutter Sprite, tiene salida. En Herald, una vez pagados los veinte a treinta euros, muchas cartas son bulk del set. El dinero se amortiza jugando, no revendiendolo."),
 ("Cierre", "El argumento fuerte no es que Herald es mas barato que Pauper. Es: por menos de lo que cuesta un mazo Tier uno de Pauper, tienes un formato competitivo completo con tres o cuatro mundos para rotar en tu grupo. Y eso es la mejor inversion en Magic desde que alguien dijo tap para anadir mana. Clase terminada. Tiza al suelo."),
]

FONT_TITLE = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_BODY = r"C:\Windows\Fonts\segoeui.ttf"
try:
    font_title = ImageFont.truetype(FONT_TITLE, 72)
    font_body = ImageFont.truetype(FONT_BODY, 40)
    font_footer = ImageFont.truetype(FONT_BODY, 28)
except Exception:
    font_title = ImageFont.load_default()
    font_body = ImageFont.load_default()
    font_footer = ImageFont.load_default()

# Generate audio
audio_files = []
for i,(title,text) in enumerate(segments):
    txt_path = os.path.join(WORK, f"seg{i:02d}.txt")
    wav_path = os.path.join(WORK, f"seg{i:02d}.wav")
    with open(txt_path, "w", encoding="utf-8") as f:
        f.write(text)
    subprocess.run(["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File", os.path.join(DOCS,"tts.ps1"),
                   "-textFile", txt_path, "-outFile", wav_path], check=True)
    audio_files.append(wav_path)
    print("audio", i, wav_path)

# Generate slides
slides = []
for i,(title,text) in enumerate(segments):
    img = Image.new("RGB",(W,H),(20,24,32))
    d = ImageDraw.Draw(img)
    d.text((80,80), title, fill=(255,210,80), font=font_title)
    lines = textwrap.wrap(text, width=55)
    y = 220
    for line in lines:
        d.text((80,y), line, fill=(230,230,230), font=font_body)
        y += 52
    d.text((80, H-80), "MTG Herald: Cheaper than Pauper", fill=(120,120,120), font=font_footer)
    slide_path = os.path.join(WORK, f"slide{i:02d}.png")
    img.save(slide_path)
    slides.append(slide_path)

# Read audio durations and resampled arrays
durations = []
audio_arrays = []  # each: np.ndarray shape (2, samples) float32
for wav_path in audio_files:
    container_in = av.open(wav_path)
    stream = container_in.streams.audio[0]
    resampler = av.AudioResampler(format='fltp', layout='stereo', rate=SR)
    chunks = []
    for frame in container_in.decode(audio=0):
        for rf in resampler.resample(frame):
            chunks.append(rf.to_ndarray())  # (2, n)
    if chunks:
        arr = np.concatenate(chunks, axis=1)
    else:
        arr = np.zeros((2,0), dtype=np.float32)
    audio_arrays.append(arr)
    with wave.open(wav_path,'rb') as w:
        durations.append(w.getnframes()/w.getframerate())
    container_in.close()

# Build full audio timeline with 0.6s gaps
gap_samples = int(0.6*SR)
full_audio = []
seg_frame_ranges = []
cursor_frame = 0
for i,arr in enumerate(audio_arrays):
    dur = durations[i] + 0.6
    nframes = int(round(dur*FPS))
    seg_frame_ranges.append((cursor_frame, cursor_frame+nframes, i))
    cursor_frame += nframes
    full_audio.append(arr)
    full_audio.append(np.zeros((2,gap_samples), dtype=np.float32))
if full_audio:
    full_audio = np.concatenate(full_audio, axis=1)
else:
    full_audio = np.zeros((2,0), dtype=np.float32)

total_frames = sum(int(round((durations[i]+0.6)*FPS)) for i in range(len(durations)))
samples_per_frame = SR // FPS
expected_samples = total_frames * samples_per_frame
if full_audio.shape[1] < expected_samples:
    pad = expected_samples - full_audio.shape[1]
    full_audio = np.concatenate([full_audio, np.zeros((2,pad), dtype=np.float32)], axis=1)
elif full_audio.shape[1] > expected_samples:
    full_audio = full_audio[:, :expected_samples]

# Helper to find segment index for frame
def seg_for_frame(fi):
    for (s,e,i) in seg_frame_ranges:
        if s <= fi < e:
            return i
    return seg_frame_ranges[-1][2]

# Encode video
final = os.path.join(ROOT, "MTG_Herald_Cheaper_Than_Pauper.mp4")
container = av.open(final, mode='w')
vstream = container.add_stream('libx264', rate=FPS)
vstream.width = W
vstream.height = H
vstream.pix_fmt = 'yuv420p'
vstream.options = {'preset':'medium','crf':'23'}
astream = container.add_stream('aac', rate=SR)
astream.layout = 'stereo'

audio_cursor = 0
for fi in range(total_frames):
    si = seg_for_frame(fi)
    img = Image.open(slides[si]).convert('RGB')
    frame_arr = np.array(img)
    vframe = av.VideoFrame.from_ndarray(frame_arr, format='rgb24')
    vframe.pts = fi
    for pkt in vstream.encode(vframe):
        container.mux(pkt)
    # audio chunk
    chunk = full_audio[:, audio_cursor:audio_cursor+samples_per_frame]
    if chunk.shape[1] < samples_per_frame:
        pad = samples_per_frame - chunk.shape[1]
        chunk = np.concatenate([chunk, np.zeros((2,pad), dtype=np.float32)], axis=1)
    aframe = av.AudioFrame.from_ndarray(chunk, format='fltp', layout='stereo')
    aframe.sample_rate = SR
    aframe.pts = audio_cursor
    for pkt in astream.encode(aframe):
        container.mux(pkt)
    audio_cursor += samples_per_frame
    if fi % 50 == 0:
        print("frame", fi, "/", total_frames)

# flush
for pkt in vstream.encode(None):
    container.mux(pkt)
for pkt in astream.encode(None):
    container.mux(pkt)
container.close()
print("FINAL", final)
