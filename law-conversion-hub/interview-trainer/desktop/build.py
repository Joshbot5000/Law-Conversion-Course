"""Builds the Mac download: Interview-Trainer-Mac.zip

Run:  python3 desktop/build.py <output-folder>
The zip holds one folder, "Interview Trainer", containing the launcher, the
local helper (server.js), a read-me and the app itself in app/.
"""
import os
import shutil
import stat
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'dist'))
NAME = 'Interview Trainer'
APP_PARTS = ['index.html', 'manifest.webmanifest', 'sw.js', 'icons', 'data', 'js', 'vendor']
TOP = ['Start_Interview_Trainer_Mac.command', 'server.js', 'README.txt']

stage = os.path.join(OUT, 'stage')
if os.path.isdir(stage):
    shutil.rmtree(stage)
root = os.path.join(stage, NAME)
os.makedirs(os.path.join(root, 'app'))
for part in APP_PARTS:
    src = os.path.join(APP, part)
    dst = os.path.join(root, 'app', part)
    if os.path.isdir(src):
        shutil.copytree(src, dst)
    else:
        shutil.copy2(src, dst)
for f in TOP:
    shutil.copy2(os.path.join(HERE, f), os.path.join(root, f))

zpath = os.path.join(OUT, 'Interview-Trainer-Mac.zip')
if os.path.exists(zpath):
    os.remove(zpath)
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for dirpath, dirnames, filenames in os.walk(stage):
        dirnames.sort()
        for fn in sorted(filenames):
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, stage)
            info = zipfile.ZipInfo.from_file(full, rel)
            # Keep the launcher executable once unzipped on the Mac.
            mode = 0o755 if fn.endswith('.command') else 0o644
            info.external_attr = (stat.S_IFREG | mode) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            with open(full, 'rb') as fh:
                z.writestr(info, fh.read())
print('Built', zpath, round(os.path.getsize(zpath) / 1048576, 1), 'MB')
