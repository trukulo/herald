# -*- coding: utf-8 -*-
"""Render matches first..last in order. Waits for each match's board capture
marker, renders it, and stops on the first failure."""
import os
import subprocess
import sys
import time

ROOT = os.getcwd()
REN = os.path.join(ROOT, 'effectcraft', 'war', 'match_full_render.py')
VENV_PY = os.path.join(ROOT, 'effectcraft', '.venv-tts', 'Scripts', 'python.exe')
TMP = os.environ.get('TEMP', '/tmp')


def marker(kind, idx):
    return os.path.join(TMP, '%s_m%02d' % (kind, idx))


def main():
    first = int(sys.argv[1])
    last = int(sys.argv[2])
    for idx in range(first, last + 1):
        t0 = time.time()
        while not os.path.exists(marker('cap_done', idx)):
            if os.path.exists(marker('cap_fail', idx)):
                raise SystemExit('capture failed for idx %d' % idx)
            time.sleep(5)
        path = os.path.join(TMP, 'render_m%02d.log' % idx)
        with open(path, 'w', encoding='utf-8') as fh:
            rc = subprocess.run([VENV_PY, REN, '--match=%d' % idx],
                                stdout=fh, stderr=subprocess.STDOUT, cwd=ROOT).returncode
        if rc != 0:
            raise SystemExit('render failed idx %d rc %d log %s' % (idx, rc, path))
        print('rendered', idx, time.strftime('%H:%M:%S'),
              '%.0fs' % (time.time() - t0), flush=True)
    print('ALL DONE', flush=True)


if __name__ == '__main__':
    main()
