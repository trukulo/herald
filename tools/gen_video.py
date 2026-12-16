import os, sys, json, shutil

code = sys.argv[1]
setname = sys.argv[2]
title_upper = sys.argv[3] if len(sys.argv) > 3 else setname.upper()
guide_code = code

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EFFECT = os.path.join(ROOT, "effectcraft")
TEMPLATE = os.path.join(EFFECT, "duovideo")
VIDDIR = os.path.join(EFFECT, code + "video")
GUIDE = os.path.join(ROOT, "tools", "guide_" + guide_code)
CACHE = os.path.join(EFFECT, "cache", guide_code + ".json")
NOTES = os.path.join(GUIDE, "notes")

sys.path.insert(0, GUIDE)
src = open(os.path.join(GUIDE, "build.py"), encoding="utf-8").read()
src = src.replace('if __name__ == "__main__":\n    main()', '')
ns = {}
ns["__file__"] = os.path.join(GUIDE, "build.py")
exec(compile(src, "gb", "exec"), ns)

PAIR_DICT = ns["PAIR"]
CHAPTER = ns["CHAPTER"]
MECHANICS = ns["MECHANICS"]
STEPS = ns["STEPS"]
COLORS = ns["COLORS"]

notes_all = {}
for c in COLORS:
    notes_all.update(json.load(open(os.path.join(NOTES, c + ".json"), encoding="utf-8")))
picks = [n for n, info in notes_all.items() if info.get("h")]
if len(picks) < 6:
    extra = sorted([n for n in notes_all if n not in picks], key=lambda x: -notes_all[x]["s"])
    picks = (picks + extra)[:6]
picks = picks[:6]

raw = json.load(open(CACHE, encoding="utf-8"))
legal_count = sum(1 for c in raw if "Land" not in c["type_line"] and len(c.get("colors") or []) == 1 and len(c.get("color_identity") or []) == 1)
lands = sum(1 for c in raw if "Land" in c["type_line"])
nonland = [c for c in raw if "Land" not in c["type_line"]]
multi = sum(1 for c in nonland if len(c.get("color_identity") or []) > 1)
colorless = sum(1 for c in nonland if not c.get("colors") and len(c.get("color_identity") or []) <= 1)

os.makedirs(VIDDIR, exist_ok=True)
for sub in ["art", "audio", "cards", "frames"]:
    os.makedirs(os.path.join(VIDDIR, sub), exist_ok=True)

for f in ["build_frames.py", "render.py", "tts.py", "fetch_cards.py", "cut_chibi.py"]:
    shutil.copy2(os.path.join(TEMPLATE, f), os.path.join(VIDDIR, f))

runall = open(os.path.join(TEMPLATE, "run_all.sh"), encoding="utf-8").read()
runall = runall.replace("domvideo", code + "video").replace("Dominaria", setname)
open(os.path.join(VIDDIR, "run_all.sh"), "w", encoding="utf-8", newline="\n").write(runall)

# content file
content = "# -*- coding: utf-8 -*-\n"
content += '"""Text of the %s (%s) guide video, taken from the PDF guide."""\n\n' % (setname, code.upper())
content += "PAIR = [\n"
for k, v in PAIR_DICT.items():
    content += "    (%r, %r, %r),\n" % (k, v[0], v[1])
content += "]\n\nCHAPTER = {\n"
for c, ch in CHAPTER.items():
    content += "    %r: {\n" % c
    content += '        "line": %r,\n' % ch["line"]
    content += '        "does": %r,\n' % ch["does"]
    content += '        "creatures": %r,\n' % ch["creatures"]
    content += '        "answers": %r,\n' % ch["answers"]
    content += '        "value": %r,\n' % ch["value"]
    content += '        "pairs": %r,\n' % ch["pairs"]
    content += '        "traps": %r,\n' % ch["traps"]
    content += "    },\n"
content += "}\n\nMECHANICS = [\n"
for h, b in MECHANICS:
    content += "    (%r, %r),\n" % (h, b)
content += "]\n\nSTEPS = [\n"
for h, b in STEPS:
    content += "    (%r, %r),\n" % (h, b)
content += "]\n\n"
content += "PICKS = %r\n" % picks
content += 'PICK_LINES = [\n'
content += '    "%d cards in %s carry the crown: they can lead a forty from the command zone. Here are six of them.",\n' % (len(picks), setname)
content += '    "%s.",\n' % ", ".join(picks)
content += '    "Pick the herald after the forty, not before. The best herald is the one that makes your worst draw playable.",\n'
content += ']\n'
open(os.path.join(VIDDIR, "content_" + code + ".py"), "w", encoding="utf-8").write(content)

# script_build from neo template
tmpl = open(os.path.join(TEMPLATE, "script_build.py"), encoding="utf-8").read()
tmpl = tmpl.replace('CACHE = os.path.join(ROOT, "effectcraft", "cache", "neo.json")',
                    'CACHE = os.path.join(ROOT, "effectcraft", "cache", "%s.json")' % guide_code)
tmpl = tmpl.replace('NOTES = os.path.join(ROOT, "tools", "guide_neo", "notes")',
                    'NOTES = os.path.join(ROOT, "tools", "guide_%s", "notes")' % guide_code)
tmpl = tmpl.replace("from content_neo import", "from content_%s import" % code)
tmpl = tmpl.replace("NEON DYNASTY", title_upper)
tmpl = tmpl.replace("Neon Dynasty", setname)
tmpl = tmpl.replace('"set": "neo"', '"set": "%s"' % code)
# intro desc
tmpl = tmpl.replace(
    '"Neon Dynasty is the cyberpunk set of 2022: Ninjas and Samurai, Vehicles and Equipment, "\n                    "artifacts and enchantments side by side. Renown is gone. Ninjutsu and reconfigure take its "\n                    "place."',
    '"%s. One set, one collection, ten decks. This is the Herald guide for %s."' % (setname, setname))
# numbers sentence
tmpl = tmpl.replace(
    '"Two hundred and eighty-seven cards in the set. A hundred and eighty-nine of them are legal "\n                    "in Herald. Every one of them gets a line in this video, and an honest score out of five. "\n                    "%d of them carry the herald crown." % npicks',
    '"%d cards in the set. %d of them are legal in Herald. Every one of them gets a line in this video, and an "\n                    "honest score out of five. %%d of them carry the herald crown." %% npicks' % (len(raw), legal_count))
tmpl = tmpl.replace("Neon Dynasty has six ideas", "%s has six ideas" % setname)
tmpl = tmpl.replace("Neon Dynasty by the numbers", "%s by the numbers" % setname)
tmpl = tmpl.replace("That is Neon Dynasty. Ninjas, Vehicles, Samurai and a red deck that attacks on turn one.",
                    "That is %s. Build five packs, play the pairs that surprise you, and tell me which one won." % setname)
tmpl = tmpl.replace("Build your Neon Dynasty", "Build your %s" % setname)

open(os.path.join(VIDDIR, "script_build.py"), "w", encoding="utf-8").write(tmpl)
print("created", VIDDIR, "| picks:", len(picks), "| legal:", legal_count)
