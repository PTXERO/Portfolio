# DEAD//AIR soundscape: every "gear" of the theme as a FamiStudio project (EPSM FM bank), one 8-bar section each.
# A minor, 150 bpm, 16 steps a bar (a step is 0.1 s), and the same eight chords in every gear so any gear can swap
# for any other on a bar line.   usage: gears.py <epsm bank .txt> <out dir>
import re, sys, os
NL = 6
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
def nn(m): return NAMES[m % 12] + str(m // 12 - 1)
def mid(s): return NAMES.index(s[:-1]) + 12 * (int(s[-1]) + 1)
bank = open(sys.argv[1]).read().split('\n')
idx = {re.search(r'Instrument Name="([^"]*)"', l).group(1): i for i, l in enumerate(bank) if l.startswith('\tInstrument Name=')}
def block(name):
    i = idx[name]; out = [bank[i]]; j = i + 1
    while j < len(bank) and bank[j].startswith('\t\t'): out.append(bank[j]); j += 1
    return out
LOCAL = {'Stab': ['\tInstrument Name="Stab"', '\t\tEnvelope Type="Volume" Length="6" Values="9,10,8,6,4,2"', '\t\tEnvelope Type="DutyCycle" Length="1" Values="2"'],
         'Sub': ['\tInstrument Name="Sub"', '\t\tEnvelope Type="Volume" Length="1" Values="15"'],
         'Hat': ['\tInstrument Name="Hat"', '\t\tEnvelope Type="Volume" Length="3" Values="9,4,0"']}
CHS = ('Square1', 'Square2', 'Triangle', 'Noise', 'EPSMFM1', 'EPSMFM2', 'EPSMFM3', 'EPSMFM4', 'EPSMFM5', 'EPSMFM6')
LEAD, HARM, BASS, KEYS, KICK, SNARE, CRASH = 'SynBrass 1', 'BrassSection (Greendog)', 'SlapBass 1', 'PolySynth', 'BassDrum', 'AcusticSnare (Action52)', 'Crash (Animatics)'
PROG = ['Am', 'F', 'G', 'Am', 'F', 'G', 'Em', 'Am']
ROOT = {'Am': mid('A2'), 'F': mid('F2'), 'G': mid('G2'), 'Em': mid('E2'), 'E': mid('E2')}
THIRD = {'Am': 3, 'F': 4, 'G': 4, 'Em': 3, 'E': 4}
TONES = {k: [mid(x) for x in v] for k, v in {'Am': ['A4', 'C5', 'E5', 'A5'], 'F': ['A4', 'C5', 'F5', 'A5'], 'G': ['B4', 'D5', 'G5', 'B5'], 'Em': ['B4', 'E5', 'G5', 'B5'], 'E': ['B4', 'E5', 'G#5', 'B5']}.items()}
PENTA = [mid(x) for x in ['E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6']]
HOOK = ['E5:0:2 E5:3:1 G5:4:2 A5:6:4 E5:12:1 G5:13:1 A5:14:2', 'C6:0:3 A5:3:3 G5:6:2 A5:8:6',
        'D5:0:2 D5:3:1 G5:4:2 B5:6:4 D5:12:1 G5:13:1 B5:14:2', 'C6:0:3 B5:3:3 G5:6:2 A5:8:7']
LIFT = ['A5:0:4 C6:4:4 F6:8:6 E6:14:2', 'D6:0:4 B5:4:4 G5:8:4 B5:12:2 D6:14:2', 'E6:0:6 D6:6:2 B5:8:4 G5:12:4', 'A5:0:2 C6:2:2 E6:4:2 A6:6:6']
def phrase(bars, start=0):
    out = []
    for b, s in enumerate(bars):
        for tok in s.split():
            n, st, ln = tok.split(':'); out.append(((start + b) * 16 + int(st), mid(n), int(ln)))
    return out
third_below = lambda m: m - (4 if (m % 12) in (4, 9, 11) else 3)

ENDS = False
class Song:
    def __init__(s, name, prog=PROG):
        s.name, s.prog, s.T = name, prog, {c: [] for c in CHS}
    def add(s, ch, step, m, ln, inst, vol): s.T[ch].append((step, m, ln, inst, vol))
    def mel(s, ch, notes, inst, vol, tr=0):
        for st, m, ln in notes: s.add(ch, st, m + tr, ln, inst, vol)
    def bars(s): return range(len(s.prog))
    def r(s, b): return ROOT[s.prog[b]]
    def th(s, b): return THIRD[s.prog[b]]
    # ── bass ──
    def slap(s, vol=14, inst=BASS):
        for b in s.bars():
            r = s.r(b)
            for st, m, ln in ((0, r, 2), (3, r, 1), (4, r + 12, 1), (6, r, 2), (8, r, 2), (10, r + 12, 1), (11, r, 1), (12, r + 7, 2), (14, r + 12, 1), (15, r + 10, 1)): s.add('EPSMFM3', b * 16 + st, m, ln, inst, vol)
    def walk(s, vol=13, inst='FingerBass (Sonic)'):
        for b in s.bars():
            r, t = s.r(b), s.th(b); line = (r, r + t, r + 7, r + 12) if b % 2 == 0 else (r + 12, r + 7, r + t, r)
            for k, m in enumerate(line): s.add('EPSMFM3', b * 16 + k * 4, m, 3, inst, vol)
    def pump(s, vol=14):
        for b in s.bars():
            for k in range(8): s.add('EPSMFM3', b * 16 + k * 2, s.r(b) + (12 if k % 2 else 0), 2, BASS, vol)
    def soft(s, vol=12, inst='FingerBass (Sonic)'):
        for b in s.bars(): s.add('EPSMFM3', b * 16, s.r(b), 10, inst, vol); s.add('EPSMFM3', b * 16 + 12, s.r(b) + 7, 4, inst, vol - 2)
    def sub(s, vol=15):
        for b in s.bars(): s.add('Triangle', b * 16, s.r(b) + 12, 14, 'Sub', vol)
    # ── drums ──
    def drums(s, kick=(0, 4, 8, 12), snare=(4, 12), hats=8, fills=(), crash=(0,), kick14=False, hatv=1.0):
        for b in s.bars():
            s0 = b * 16
            for st in kick: s.add('EPSMFM5', s0 + st, mid('C3'), 2, KICK, 15)
            if kick14: s.add('EPSMFM5', s0 + 14, mid('C3'), 2, KICK, 12)
            for st in snare:
                if not (b in fills and st == 12): s.add('EPSMFM6', s0 + st, mid('C3'), 2, SNARE, 15)
            if b in fills:
                for k in range(4): s.add('EPSMFM6', s0 + 12 + k, mid('C3'), 1, SNARE, 12 + k)
            if b in crash: s.add('EPSMFM6', s0, mid('C3'), 3, CRASH, 14)
            if hats == 4:
                for st in (0, 4, 8, 12): s.add('Noise', s0 + st, mid('E4'), 1, 'Hat', round(6 * hatv))
            else:
                for st in range(0, 16, 2): s.add('Noise', s0 + st, mid('E4'), 1, 'Hat', round((9 if st % 4 == 2 else 5) * hatv))
                if hats == 16:
                    for st in range(1, 16, 2): s.add('Noise', s0 + st, mid('E4'), 1, 'Hat', round(4 * hatv))
    # ── chords ──
    def stabs(s, vol=9, inst=KEYS, sq=7, at=(2, 6, 10, 14)):
        for b in s.bars():
            r, t = s.r(b), s.th(b)
            for e in at:
                s.add('EPSMFM4', b * 16 + e, r + 36, 2, inst, vol)
                if sq: s.add('Square1', b * 16 + e, r + 24 + t, 2, 'Stab', sq); s.add('Square2', b * 16 + e, r + 31, 2, 'Stab', sq)
    def shimmer(s, vol=5):
        for b in s.bars():
            for k in (1, 5, 9, 13): s.add('Square1', b * 16 + k, s.r(b) + 36 + s.th(b), 1, 'Stab', vol)
    def base(s, keys=8, fills=(3, 7)):        # the rhythm section the special nights share
        s.slap(); s.sub(); s.drums(fills=fills, crash=(0, 4)); s.stabs(vol=keys, sq=6)
    def end(s, inst, note='A5', vol=14):
        if not ENDS: return      # one hit on the bar after the section, so a sketch ends instead of stopping
        e = len(s.prog) * 16
        s.add('EPSMFM1', e, mid(note), 8, inst, vol); s.add('EPSMFM3', e, mid('A2'), 8, BASS, 15); s.add('EPSMFM5', e, mid('C3'), 2, KICK, 15); s.add('EPSMFM6', e, mid('C3'), 8, CRASH, 15)
        s.add('EPSMFM4', e, mid('A5'), 8, KEYS, 11); s.add('Triangle', e, mid('A3'), 8, 'Sub', 15)
    def rest(s, chs=('EPSMFM1', 'EPSMFM2'), bars=(0, 1, 4, 5)):      # the melody sits out these bars
        for c in chs: s.T[c] = [x for x in s.T[c] if x[0] // 16 not in bars]
        return s
    def write(s, path):
        BARS = len(s.prog) + 1; used_inst = []
        for c in CHS:
            for x in s.T[c]:
                if x[3] not in used_inst: used_inst.append(x[3])
        out = ['Project Version="4.5.4" TempoMode="FamiStudio" Name="DEAD//AIR %s" Author="DEAD//AIR" Expansions="EPSM"' % s.name]
        for n in used_inst: out += LOCAL[n] if n in LOCAL else block(n)
        out.append('\tSong Name="%s" Length="%d" LoopPoint="-1" PatternLength="16" BeatLength="4" NoteLength="%d" Groove="%d" GroovePaddingMode="Middle"' % (s.name, BARS, NL, NL))
        for ch in CHS:
            notes = sorted(set(s.T[ch])); out.append('\t\tChannel Type="%s"' % ch); used = []; seen = set()
            for b in range(BARS):
                mine = [x for x in notes if b * 16 <= x[0] < (b + 1) * 16]
                if not mine: continue
                used.append(b); out.append('\t\t\tPattern Name="P%d"' % b)
                for st, m, ln, inst, vol in mine:
                    if st in seen: continue
                    seen.add(st)
                    nxt = [x[0] for x in notes if x[0] > st]; ln = min(ln, (nxt[0] - st) if nxt else ln)
                    out.append('\t\t\t\tNote Time="%d" Value="%s" Duration="%d" Instrument="%s" Volume="%d"' % ((st - b * 16) * NL, nn(m), max(1, ln * NL - 1), inst, max(1, min(15, vol))))
            for b in used: out.append('\t\t\tPatternInstance Time="%d" Pattern="P%d"' % (b, b))
        open(path, 'w').write('\n'.join(out) + '\n')
        return sum(len(v) for v in s.T.values())

THEME = phrase(HOOK) + phrase(LIFT, 4)
ANSWERS = phrase(['A4:8:2 C5:10:2 E5:12:4'], 1) + phrase(['G5:8:2 E5:10:2 D5:12:4'], 3) + phrase(['A4:8:2 C5:10:2 E5:12:4'], 5) + phrase(['E5:8:2 D5:10:2 B4:12:4'], 6) + phrase(['A4:0:8'], 7)
def lobby(v='a'):
    s = Song('lobby'); s.mel('EPSMFM1', THEME if v == 'a' else ANSWERS, 'RhodesPiano', 12, -12)
    for b in s.bars():
        s.add('EPSMFM2', b * 16, s.r(b) + 24 + s.th(b), 16, 'Pad Warm (Ported from DMX)', 8); s.add('EPSMFM4', b * 16, s.r(b) + 31, 16, 'Pad Warm (Ported from DMX)', 8)
    s.soft(); s.drums(kick=(0,), snare=(), hats=4, crash=(), hatv=0.9); s.end('RhodesPiano', 'A4', 12); return s
def wheel(v='a'):
    s = Song('wheel'); s.walk()
    for b in s.bars():
        r, t = s.r(b), s.th(b)
        for e in (2, 7, 10): s.add('EPSMFM4', b * 16 + e, r + 24 + t, 2, 'RhodesPiano', 10); s.add('EPSMFM2', b * 16 + e, r + 31, 2, 'RhodesPiano', 10)
    s.mel('EPSMFM1', phrase(HOOK[:1], 0) + phrase(['A4:8:2 C5:10:2 E5:12:4'], 1) + phrase(HOOK[:1], 4) + phrase(['G5:8:2 E5:10:2 D5:12:4'], 5) + phrase(['E5:8:2 D5:10:2 B4:12:4'], 6) if v == 'a' else phrase(['E5:8:2 D5:10:2 B4:12:4'], 3) + phrase(['A4:8:2 C5:10:2 E5:12:4'], 7), 'Vibraphone (Nineko)', 12, -12)
    if v == 'b':
        for b in s.bars(): s.add('EPSMFM4', b * 16 + 14, s.r(b) + 24 + s.th(b), 2, 'RhodesPiano', 9); s.add('EPSMFM2', b * 16 + 14, s.r(b) + 31, 2, 'RhodesPiano', 9)
    s.drums(kick=(0, 10), snare=(4, 12), hats=8, crash=(), hatv=0.8)
    s.T['EPSMFM6'] = [(st, m, ln, i, 9) for st, m, ln, i, v in s.T['EPSMFM6']]      # brushed, not hit
    s.T['EPSMFM5'] = [(st, m, ln, i, 11) for st, m, ln, i, v in s.T['EPSMFM5']]
    s.end('Vibraphone (Nineko)', 'A4', 12); return s
def act(n, v='a'):
    s = Song('act%d' % n); s.slap(); s.sub(); s.stabs()
    lv = 13 if n == 1 else 14; thirds = lambda notes: s.mel('EPSMFM2', [(st, third_below(m) + 12, ln) for st, m, ln in notes], HARM, 11)
    if v == 'a':                                  # the theme
        s.mel('EPSMFM1', THEME, LEAD, lv)
        if n >= 2: thirds(THEME)
    elif v == 'b':                                # the groove: the lead rests and the keys riff on the chord
        for b in s.bars():
            t = TONES[s.prog[b]]
            for st, i, ln in ((0, 0, 2), (3, 1, 2), (6, 2, 2), (8, 1, 2), (11, 0, 2), (14, 1, 2)): s.add('EPSMFM1', b * 16 + st, t[i], ln, KEYS, 12)
            if n >= 2: s.add('EPSMFM2', b * 16, s.r(b) + 24 + s.th(b), 3, HARM, 11)
    else:                                         # call and answer: the lead asks, the band answers, then the lift
        s.mel('EPSMFM1', phrase(HOOK[:2]) + phrase(LIFT, 4), LEAD, lv)
        s.mel('EPSMFM2', phrase(HOOK[2:], 2), HARM if n >= 2 else KEYS, 12, -12)
        if n >= 2: thirds(phrase(LIFT, 4))
    s.drums(fills=(3, 7) if n >= 2 else (7,), crash=(0, 4) if n >= 2 else (0,), hats=16 if n == 3 else 8, kick14=n == 3)
    if n == 3: s.shimmer()
    s.end(LEAD); return s
def bonus():
    s = Song('bonus', ['Am', 'Am', 'F', 'E'] * 2); s.pump(); s.sub()
    lines = [[(k * 4, x, 2) for k, x in enumerate(['A4', 'C5', 'E5', 'A5'])], [(k * 4, x, 2) for k, x in enumerate(['C5', 'E5', 'A5', 'C6'])],
             [(k * 2, x, 1) for k, x in enumerate(['F5', 'A5', 'C6', 'A5', 'F5', 'A5', 'C6', 'C6'])], [(k * 2, x, 1) for k, x in enumerate(['E5', 'G#5', 'B5', 'D6', 'G#5', 'B5', 'D6', 'E6'])]]
    for b in s.bars():
        for st, x, ln in lines[b % 4]:
            s.add('EPSMFM1', b * 16 + st, mid(x), ln, LEAD, 13 + (b % 4 == 3)); s.add('EPSMFM2', b * 16 + st, mid(x) - 12, ln, HARM, 11)
        for st in (0, 4, 8, 12): s.add('EPSMFM5', b * 16 + st, mid('C3'), 2, KICK, 15)
        k = b % 4
        hits = (4, 12) if k == 0 else range(0, 16, 4) if k == 1 else range(0, 16, 2) if k == 2 else range(16)
        for j, st in enumerate(hits): s.add('EPSMFM6', b * 16 + st, mid('C3'), 1, SNARE, min(15, (14 if k == 0 else 9) + (j * 6) // max(1, len(list(hits)))))
        for st in range(0, 16, 2): s.add('Noise', b * 16 + st, mid('E4'), 1, 'Hat', 7)
        if k == 0: s.add('Square1', b * 16, s.r(b) + 36, 3, 'Stab', 7)
    s.end(LEAD); return s
# ── the special nights: the same band and chords, a tune and a lead of their own ──
def waterfall():        # prizes fall: a cascade down the chord, with a harp echoing it an eighth behind
    s = Song('waterfall'); s.soft(vol=13); s.sub(13); s.drums(kick=(0, 8), snare=(), hats=16, crash=(0,), hatv=0.8); s.stabs(vol=7, sq=5, at=(4, 12))
    for b in s.bars():
        t = TONES[s.prog[b]]
        for k, i in enumerate((3, 2, 1, 0, 3, 1, 2, 0)):
            s.add('EPSMFM1', b * 16 + k * 2, t[i], 2, 'Celesta', 13); s.add('EPSMFM2', b * 16 + k * 2 + 1, t[i] - 12, 2, 'OrchestralHarp', 10)
    s.end('Celesta'); return s
def auction():          # the auctioneer's patter climbing the chord; going once, going twice, and a gavel
    s = Song('auction'); s.base()
    for b in s.bars():
        t = TONES[s.prog[b]]
        if b in (3, 7):
            for st, i, ln in ((0, 2, 3), (4, 2, 3), (8, 3, 3)): s.add('EPSMFM1', b * 16 + st, t[i], ln, 'MutedTrumpet (Sonic)', 14)
            for st in (12, 14): s.add('EPSMFM2', b * 16 + st, mid('C4'), 1, 'WoodBlock', 15)
        else:
            for st, i, ln in ((0, 0, 2), (2, 0, 1), (3, 0, 1), (4, 1, 2), (6, 1, 1), (7, 1, 1), (8, 2, 2), (10, 2, 1), (11, 2, 1), (12, 3, 3)): s.add('EPSMFM1', b * 16 + st, t[i], ln, 'MutedTrumpet (Sonic)', 13)
    s.end('MutedTrumpet (Sonic)'); return s
def ring():             # round and round: a calliope circling the chord over an oom-pah
    s = Song('ring'); s.sub(13); s.drums(kick=(0, 8), snare=(4, 12), hats=8, crash=(0,))
    for b in s.bars():
        t, r, th = TONES[s.prog[b]], s.r(b), s.th(b)
        for k, i in enumerate((0, 1, 2, 3, 2, 1, 0, 1)): s.add('EPSMFM1', b * 16 + k * 2, t[i], 2, 'Calliope', 12)
        s.add('EPSMFM3', b * 16, r, 3, 'Tuba (Aladdin)', 14); s.add('EPSMFM3', b * 16 + 8, r + 7, 3, 'Tuba (Aladdin)', 14)
        for e in (4, 12): s.add('EPSMFM4', b * 16 + e, r + 24 + th, 2, 'Accordeon', 10); s.add('EPSMFM2', b * 16 + e, r + 31, 2, 'Accordeon', 10)
    s.end('Calliope'); return s
def match():            # pairs: a marimba says it, a glockenspiel says it back
    s = Song('match'); s.base(keys=7)
    for b in s.bars():
        t = TONES[s.prog[b]]; call = ((0, 1, 2), (2, 2, 1), (3, 1, 1), (4, 3, 3)) if b % 2 == 0 else ((0, 3, 2), (2, 2, 1), (3, 3, 1), (4, 1, 3))
        for st, i, ln in call:
            s.add('EPSMFM1', b * 16 + st, t[i], ln, 'Marimba (Aladdin)', 14); s.add('EPSMFM2', b * 16 + st + 8, t[i] + 12, ln, 'Glockenspiel', 11)
    s.end('Marimba (Aladdin)'); return s
def claw():             # the crane: down in steps, then the grab and the lift; half-time
    s = Song('claw'); s.soft(vol=13); s.sub(14); s.drums(kick=(0, 10), snare=(8,), hats=8, crash=(0,)); s.stabs(vol=8, sq=5, at=(4, 12))
    for b in s.bars():
        t = TONES[s.prog[b]]
        if b % 2 == 0:
            for k, i in enumerate((3, 2, 1, 0)): s.add('EPSMFM1', b * 16 + k * 4, t[i], 4, 'MusicBox', 13)
        else:
            for k, i in enumerate((0, 1, 2)): s.add('EPSMFM1', b * 16 + k * 2, t[i], 2, 'MusicBox', 13)
            s.add('EPSMFM1', b * 16 + 6, t[3], 8, 'MusicBox', 14)
        s.add('EPSMFM2', b * 16 + 8, t[0] - 12, 6, 'Vibraphone (Nineko)', 9)
    s.end('MusicBox'); return s
def reels():            # three of a kind: every bell rings three times, over a honky-tonk piano
    s = Song('reels'); s.slap(); s.sub(); s.drums(fills=(3, 7), crash=(0, 4))
    for b in s.bars():
        t, r, th = TONES[s.prog[b]], s.r(b), s.th(b); order = (1, 2, 3) if b % 2 == 0 else (3, 2, 1)
        for k, i in enumerate(order):
            for j in range(3): s.add('EPSMFM1', b * 16 + k * 4 + j, t[i], 1, 'Glockenspiel', 9 + j)
        s.add('EPSMFM1', b * 16 + 12, t[3 if b % 2 == 0 else 0], 3, 'TubularBells (Animatics)', 13)
        for e in (2, 6, 10, 14): s.add('EPSMFM4', b * 16 + e, r + 24 + th, 2, 'HonkyTonk_SonicModded', 8); s.add('EPSMFM2', b * 16 + e, r + 31, 2, 'HonkyTonk_SonicModded', 8)
    s.end('TubularBells (Animatics)'); return s
def stack():            # the tower: each bar adds one more note to the run, and a tom lands with it
    s = Song('stack'); s.base()
    run = [mid(x) for x in ['A4', 'C5', 'D5', 'E5', 'G5', 'A5']]
    for b in s.bars():
        n = b + 1 if b < 4 else b - 1
        for k in range(n):
            last = k == n - 1; s.add('EPSMFM1', b * 16 + k * 2, run[k], (14 - k * 2) if last else 2, 'SynBrass 2', 14 if last else 12)
        s.add('EPSMFM2', b * 16 + (n - 1) * 2, mid('C3'), 3, 'Low Tom', 14)
    s.end('SynBrass 2'); return s
def plinko():           # the ball: a zigzag down the pegs, a little bounce, and it lands
    s = Song('plinko'); s.base(keys=7)
    A = (8, 6, 7, 5, 6, 4, 5, 3); B = (4, 2, 3, 1, 2, 0)
    for b in s.bars():
        if b % 2 == 0:
            for k, i in enumerate(A): s.add('EPSMFM1', b * 16 + k * 2, PENTA[i], 1, 'Xylaphone (Aladdin)', 13); s.add('EPSMFM2', b * 16 + k * 2, PENTA[i] - 12, 1, 'PizzikatoStrings', 11)
        else:
            for k, i in enumerate(B): s.add('EPSMFM1', b * 16 + k * 2, PENTA[i], 1, 'Xylaphone (Aladdin)', 13); s.add('EPSMFM2', b * 16 + k * 2, PENTA[i] - 12, 1, 'PizzikatoStrings', 11)
            for j, st in enumerate((12, 13)): s.add('EPSMFM1', b * 16 + st, PENTA[0], 1, 'Xylaphone (Aladdin)', 10 - j * 2)
            s.add('EPSMFM1', b * 16 + 14, PENTA[2], 2, 'Xylaphone (Aladdin)', 14); s.add('EPSMFM2', b * 16 + 14, mid('C4'), 2, 'CowBell', 13)
    s.end('Xylaphone (Aladdin)'); return s

def onair():            # one bar: a snare roll that lands on the first bar of an episode
    s = Song('onair', ['Am'])
    for k in range(8): s.add('EPSMFM6', 8 + k, mid('C3'), 1, SNARE, 8 + k)
    for st in (0, 4): s.add('Noise', st, mid('E4'), 1, 'Hat', 7)
    s.add('EPSMFM3', 8, mid('A2'), 8, BASS, 12); return s
def won():              # the season is won: the hook, full band, played out to an ending
    global ENDS
    s = Song('won', ['Am', 'F', 'G', 'Am']); s.mel('EPSMFM1', phrase(HOOK), LEAD, 15); s.mel('EPSMFM2', [(st, third_below(m) + 12, ln) for st, m, ln in phrase(HOOK)], HARM, 12)
    s.slap(); s.sub(); s.stabs(); s.shimmer(); s.drums(fills=(3,), crash=(0, 2), hats=16, kick14=True)
    ENDS = True; s.end(LEAD, 'A5', 15); ENDS = False; return s
SPECIALS = [waterfall, auction, ring, match, claw, reels, stack, plinko]
MELODY = {'ring': ('EPSMFM1',), 'claw': ('EPSMFM1',), 'reels': ('EPSMFM1',)}      # where only the first FM channel carries the tune
SET = {'lobby': {'a': lambda: lobby('a'), 'b': lambda: lobby('b')}, 'wheel': {'a': lambda: wheel('a'), 'b': lambda: wheel('b')}, 'bonus': {'a': bonus}, 'sting': {'onair': onair, 'won': won}}
for n in (1, 2, 3): SET['act%d' % n] = {v: (lambda n=n, v=v: act(n, v)) for v in 'abc'}
for f in SPECIALS: SET[f.__name__] = {'a': f, 'b': (lambda f=f: f().rest(MELODY.get(f.__name__, ('EPSMFM1', 'EPSMFM2'))))}
if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True)
    ENDS = len(sys.argv) > 3 and sys.argv[3] == 'sketch'
    for gear, secs in SET.items():
        for v, f in secs.items():
            if ENDS and (v != 'a' or gear == 'sting'): continue
            s = f(); n = s.write(os.path.join(sys.argv[2], gear + ('' if ENDS else '.' + v) + '.txt')); print(gear, v, len(s.prog), 'bars', n, 'notes')
