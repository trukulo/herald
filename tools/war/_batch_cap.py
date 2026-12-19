# -*- coding: utf-8 -*-
"""Parallel board capture worker: captures matches first..last by stride,
one unique local port per worker, and writes a done/fail marker per match."""
import os
import subprocess
import sys
import time

ROOT = os.getcwd()
CAP = os.path.join(ROOT, 'effectcraft', 'war', 'board_capture.py')
TMP = os.environ.get('TEMP', '/tmp')
SYSTEM_PY = sys.executable


def marker(kind, idx):
    return os.path.join(TMP, '%s_m%02d' % (kind, idx))


def main():
    first = int(sys.argv[1])
    last = int(sys.argv[2])
    worker = int(sys.argv[3])
    workers = int(sys.argv[4])
    port = 8200 + worker
    for idx in range(first + worker, last + 1, workers):
        for kind in ('cap_done', 'cap_fail'):
            mp = marker(kind, idx)
            if os.path.exists(mp):
                os.remove(mp)
        path = os.path.join(TMP, 'cap_m%02d.log' % idx)
        with open(path, 'w', encoding='utf-8') as fh:
            rc = subprocess.run([SYSTEM_PY, CAP, '--match=%d' % idx,
                                 '--full', '--port=%d' % port],
                                stdout=fh, stderr=subprocess.STDOUT, cwd=ROOT).returncode
        if rc == 0:
            open(marker('cap_done', idx), 'w').write('ok')
            print('capture done', idx, time.strftime('%H:%M:%S'), flush=True)
        else:
            open(marker('cap_fail', idx), 'w').write(str(rc))
            print('capture FAIL', idx, 'rc', rc, time.strftime('%H:%M:%S'), flush=True)
            return


if __name__ == '__main__':
    main()
