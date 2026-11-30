# Renders every FamiStudio project in proj/ and packs each gear into audio/<gear>.json for the game.
#   usage: build.py <famistudio app dir> <dotnet> <proj dir> <work dir> <out dir>
import sys, os, subprocess, json, base64, re, concurrent.futures as cf
APP, DOTNET, PROJ, WORK, OUT = sys.argv[1:6]
BAR, TAIL = 1.6, 1.0
MIX = [('EPSMFM1', 0.8), ('EPSMFM2', 0.9), ('EPSMFM3', 0.95), ('EPSMFM4', 0.9), ('EPSMFM5', 1.1), ('EPSMFM6', 1.0), ('Triangle', 1.2), ('Square1', 3), ('Square2', 3), ('Noise', 7)]
def render(name):
    d = os.path.join(WORK, name); os.makedirs(d, exist_ok=True)
    src = os.path.join(PROJ, name + '.txt'); bars = int(re.search(r'Song Name="[^"]*" Length="(\d+)"', open(src).read()).group(1)) - 1
    subprocess.run([DOTNET, 'FamiStudio.dll', os.path.abspath(src), 'wav-export', os.path.abspath(os.path.join(d, 's.wav')), '-wav-export-rate:48000', '-wav-export-separate-channels'],
                   cwd=APP, env=dict(os.environ, DOTNET_ROOT=os.path.dirname(DOTNET)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    ins, g = [], ''
    for k, (ch, v) in enumerate(MIX): ins += ['-i', os.path.join(d, 's_%s.wav' % ch)]; g += '[%d:a]volume=%s[m%d];' % (k, v, k)
    ln = bars * BAR + TAIL
    # the console runs at 60.0988 frames a second; stretch a hair so a bar is exactly 1.6 s
    g += ''.join('[m%d]' % k for k in range(len(MIX))) + 'amix=inputs=%d:normalize=0,volume=0.42,atempo=0.99836,alimiter=limit=0.89:level=0,pan=mono|c0=0.5*c0+0.5*c1,apad=pad_dur=2,atrim=0:%.4f,afade=t=out:st=%.4f:d=0.3[a]' % (len(MIX), ln, ln - 0.3)
    wav, mp3 = os.path.join(d, 'mix.wav'), os.path.join(d, 'mix.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ins + ['-filter_complex', g, '-map', '[a]', '-ar', '32000', wav], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '64k', mp3], check=True)
    return name, bars, ln
names = sorted(f[:-4] for f in os.listdir(PROJ) if f.endswith('.txt'))
os.makedirs(OUT, exist_ok=True); gears = {}
with cf.ThreadPoolExecutor(4) as ex:
    for name, bars, ln in ex.map(render, names):
        gear, sec = name.split('.'); data = open(os.path.join(WORK, name, 'mix.mp3'), 'rb').read()
        gears.setdefault(gear, {})[sec] = {'bars': bars, 'len': round(ln, 4), 'mp3': base64.b64encode(data).decode()}
total = 0
for gear, secs in gears.items():
    p = os.path.join(OUT, gear + '.json'); json.dump({'bar': BAR, 'tail': TAIL, 'rate': 32000, 'sec': secs}, open(p, 'w'), separators=(',', ':')); total += os.path.getsize(p)
    print('%-10s %s  %d KB' % (gear, ' '.join('%s:%d' % (k, v['bars']) for k, v in sorted(secs.items())), os.path.getsize(p) // 1024))
print('total %d KB' % (total // 1024))
