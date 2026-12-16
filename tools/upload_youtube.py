#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Upload a video to YouTube with the official free API.

No paid service is used. Only Python and `requests` are needed.

Setup (one time, free):
  1. Go to https://console.cloud.google.com/ and create a project.
  2. Enable "YouTube Data API v3".
  3. Create an OAuth client of type "Desktop app".
  4. Download the JSON and save it as tools/.youtube_client.json.
  5. Run: python tools/upload_youtube.py auth

Usage:
  python tools/upload_youtube.py auth
  python tools/upload_youtube.py upload <video.mp4> --privacy unlisted
  python tools/upload_youtube.py upload <video.mp4> --title "..." \
      --description-file desc.txt --tags "Magic, Herald" --privacy private
  python tools/upload_youtube.py upload <video.mp4> --dry-run

If the folder of the video has a youtube.txt with TITLE (main), DESCRIPTION
and TAGS, the script reads the metadata from it. Arguments override the file.
"""
import argparse
import http.server
import json
import os
import secrets
import socketserver
import sys
import urllib.parse
import webbrowser

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
CLIENT_FILE = os.path.join(HERE, ".youtube_client.json")
TOKEN_FILE = os.path.join(HERE, ".youtube_token.json")
SCOPE = "https://www.googleapis.com/auth/youtube.upload"
AUTH_URI = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URI = "https://oauth2.googleapis.com/token"
API_URI = "https://www.googleapis.com/upload/youtube/v3/videos"


def load_client():
    cid = os.environ.get("YT_CLIENT_ID")
    secret = os.environ.get("YT_CLIENT_SECRET")
    if cid and secret:
        return cid, secret
    if not os.path.exists(CLIENT_FILE):
        sys.exit(
            "Missing %s.\n"
            "Create a free Google Cloud project, enable YouTube Data API v3, "
            "make a Desktop OAuth client and save its JSON there." % CLIENT_FILE
        )
    raw = json.load(open(CLIENT_FILE, encoding="utf-8"))
    if "installed" in raw:
        raw = raw["installed"]
    return raw["client_id"], raw["client_secret"]


def token_request(data):
    r = requests.post(TOKEN_URI, data=data, timeout=60)
    if r.status_code != 200:
        sys.exit("Token error: %s %s" % (r.status_code, r.text))
    return r.json()


def auth():
    cid, secret = load_client()
    state = secrets.token_urlsafe(16)
    redirect = "http://127.0.0.1:8765/"

    class Handler(http.server.BaseHTTPRequestHandler):
        code = None

        def do_GET(self):
            q = urllib.parse.urlparse(self.path).query
            p = urllib.parse.parse_qs(q)
            if "error" in p:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"Error. Close this tab.")
                Handler.error = p["error"][0]
                return
            if p.get("state", [""])[0] != state:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"State mismatch. Close this tab.")
                return
            Handler.code = p.get("code", [None])[0]
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"<h3>Listo. Ya puedes cerrar esta pestana.</h3>")

        def log_message(self, *args):
            pass

    Handler.error = None
    url = AUTH_URI + "?" + urllib.parse.urlencode({
        "client_id": cid,
        "redirect_uri": redirect,
        "response_type": "code",
        "scope": SCOPE,
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
    })
    print("Abriendo el navegador para dar permiso a YouTube...")
    print("Si no abre solo, entra aqui:\n" + url)
    webbrowser.open(url)

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", 8765), Handler) as srv:
        srv.timeout = 300
        while Handler.code is None and Handler.error is None:
            srv.handle_request()
    if Handler.error:
        sys.exit("Permiso cancelado: " + Handler.error)
    if not Handler.code:
        sys.exit("No llego el codigo de permiso.")

    tok = token_request({
        "client_id": cid,
        "client_secret": secret,
        "code": Handler.code,
        "grant_type": "authorization_code",
        "redirect_uri": redirect,
    })
    if "refresh_token" not in tok:
        sys.exit("Google no devolvio refresh_token. Revoca el acceso y repite auth.")
    json.dump(tok, open(TOKEN_FILE, "w", encoding="utf-8"), indent=1)
    print("Permiso guardado en %s" % TOKEN_FILE)


def access_token():
    cid, secret = load_client()
    if not os.path.exists(TOKEN_FILE):
        sys.exit("Falta el permiso. Ejecuta primero: python tools/upload_youtube.py auth")
    tok = json.load(open(TOKEN_FILE, encoding="utf-8"))
    r = requests.post(TOKEN_URI, data={
        "client_id": cid,
        "client_secret": secret,
        "refresh_token": tok["refresh_token"],
        "grant_type": "refresh_token",
    }, timeout=60)
    if r.status_code != 200:
        sys.exit("No se pudo renovar el permiso: %s %s" % (r.status_code, r.text))
    return r.json()["access_token"]


def read_youtube_txt(video_path):
    """Read TITLE (main), DESCRIPTION and TAGS from youtube.txt next to video."""
    p = os.path.join(os.path.dirname(os.path.abspath(video_path)), "youtube.txt")
    if not os.path.exists(p):
        return {}, []
    lines = open(p, encoding="utf-8").read().replace("\r\n", "\n").split("\n")
    sections = {}
    cur = None
    for ln in lines:
        s = ln.strip()
        if s in ("TITLE (main)", "TITLE (alternatives)", "DESCRIPTION", "TAGS"):
            cur = s
            sections[cur] = []
        elif cur is not None:
            sections[cur].append(ln)
    title = ""
    body = [x for x in sections.get("TITLE (main)", []) if x.strip()]
    if body:
        title = body[0].strip()
    description = "\n".join(sections.get("DESCRIPTION", [])).strip()
    tags_raw = " ".join(sections.get("TAGS", [])).strip()
    tags = [t.strip() for t in tags_raw.split(",") if t.strip()]
    return {"title": title, "description": description}, tags


def upload(args):
    video = os.path.abspath(args.video)
    if not os.path.isfile(video):
        sys.exit("No existe el video: " + video)
    meta, file_tags = read_youtube_txt(video)
    title = args.title or meta.get("title") or os.path.splitext(os.path.basename(video))[0]
    if args.description_file:
        description = open(args.description_file, encoding="utf-8").read()
    elif args.description is not None:
        description = args.description
    else:
        description = meta.get("description", "")
    tags = [t.strip() for t in args.tags.split(",") if t.strip()] if args.tags else file_tags
    privacy = args.privacy

    if args.dry_run:
        print("DRY RUN")
        print("video:", video)
        print("title:", title)
        print("privacy:", privacy)
        print("tags:", tags)
        print("description:\n" + description)
        return

    token = access_token()
    size = os.path.getsize(video)
    body = {
        "snippet": {
            "title": title[:100],
            "description": description[:5000],
            "tags": tags[:500],
            "categoryId": "20",
        },
        "status": {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": False,
        },
    }
    r = requests.post(
        API_URI + "?uploadType=resumable&part=snippet,status",
        headers={
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": "video/mp4",
            "X-Upload-Content-Length": str(size),
        },
        data=json.dumps(body).encode("utf-8"),
        timeout=60,
    )
    if r.status_code != 200:
        sys.exit("Error al iniciar la subida: %s %s" % (r.status_code, r.text))
    location = r.headers.get("Location")
    if not location:
        sys.exit("La API no devolvio la URL de subida.")

    print("Subiendo %s (%.1f MB)..." % (os.path.basename(video), size / 1048576.0))
    with open(video, "rb") as f:
        up = requests.put(
            location,
            headers={"Content-Type": "video/mp4"},
            data=f,
            timeout=3600,
        )
    if up.status_code not in (200, 201):
        sys.exit("Error en la subida: %s %s" % (up.status_code, up.text))
    data = up.json()
    vid = data.get("id")
    print("Listo. Video ID:", vid)
    print("URL: https://youtu.be/%s" % vid)
    print("Privacidad:", data.get("status", {}).get("privacyStatus"))


def main():
    ap = argparse.ArgumentParser(description="Sube videos a YouTube con la API oficial gratuita.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("auth", help="Dar permiso una sola vez")
    up = sub.add_parser("upload", help="Subir un video")
    up.add_argument("video")
    up.add_argument("--title")
    up.add_argument("--description")
    up.add_argument("--description-file")
    up.add_argument("--tags", help="Separadas por coma")
    up.add_argument("--privacy", choices=["private", "unlisted", "public"], default="private")
    up.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    if args.cmd == "auth":
        auth()
    else:
        upload(args)


if __name__ == "__main__":
    main()
