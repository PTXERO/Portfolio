#!/usr/bin/env node
// Honest lines: an acceptance test for what the Emberwick Saga villagers think, say and give as reasons.
// Every line shown on a person's card (the line, the mind log, "what they chose and what else they weighed") must be
// TRUE when it is shown, and claim only what that person could know. This runs worlds headless and checks.
//
// Run from the pixel-lit-kit folder:
//   node test/honest.mjs                 quick: a fresh spring, a lived-in village with children, a winter (a few minutes)
//   node test/honest.mjs --full          the six long runs of the honest-lines plan (much longer)
// options: [--dir=<path to demo/saga>] [--runs=seed:warm:days,...] [--every=3] [--cache=<dir>] [--jobs=2]
//          [--json=<out.json>] [--verify[=seed:warm:days]] [--quiet] [--brief] [--strict] [--selftest]
//   --dir     the sim to test (default: ../demo/saga beside this file)
//   --runs    each run: a seed, days lived unwatched first (to reach a village with children; 0 = a fresh world), days watched.
//             quick (default): 7:0:20,1:912:20,1:1010:15 — a fresh spring; the third summer of seed 1 (children about);
//             the same world on into its third winter. About a minute once the worlds are kept; the first time, seed 1
//             must first live 1010 days unwatched (some minutes more).
//             --full: 1:0:60,7:0:60,13:0:60,7:912:60,13:912:60,1:912:190,1:1010:20:1 — three fresh springs, three lived-in summers
//             (two and a half years on, children about), seed 1 on through autumn and its third winter, and a staged
//             run in that winter (a fourth field of 1: see staging(); the pot emptied at dawn, the fire put out at night,
//             a death, a wedding, so the rules for those are tried every time). A fourth field of 2 (build 45): a cough
//             brought to every village on the first morning, and nothing else staged (e.g. --runs=1:912:12:2).
//   --every   sim minutes between looks at everyone (what a watcher could see on the card)
//   --cache   where worlds lived through unwatched are kept, by seed, days and a hash of the sim's source
//             (default test/.honest-cache). A longer warm-up starts from the longest one already kept for that seed.
//   --jobs    runs at once, each in its own process (default 2)
//   --verify  first prove the checker does not change the world: a hooked and an unhooked run must save the same
//             (and that a staged run is staged the same either way)
//             (default 7:0:12,7:0:8:1; give seed:warm:days[:1] for another world, or several separated by commas)
//   --json    write the whole report (the table, every rule's counts, sub-reasons and examples, each run) to a file
//   --brief   leave out the full examples after the table
//   --load    (build 65.1) watch the world kept in this save file instead of each run's own (its seed is a label only)
//   --selftest  try the checker's own parts on made-up lines in a fresh world (a few seconds) and exit
//   --strict  exit 1 if any HARD rule (sev false or unknowable) is broken even once, or if in the lived-in runs fewer than
//             40% of looks at a child at its play spot name a playmate (so play lines cannot pass by naming nobody, or by
//             changing form so that the play rules no longer read them); otherwise exit 0 and just report
// How it looks without changing anything: each person's mind log gets its own push (so a new thought is checked at the
// instant it is written), and `why` and `seen` get setters (so the reasons are checked at the instant they are weighed,
// and a sighting of the store is known to be the person's own look or something they were told). A few effects are
// wrapped to watch them happen (healing, cooking, putting down, the daily round of incidents, a fallen star reached by
// its finder); each wrapper only reads and then calls the real one. The card's line is checked every few minutes. Only
// sim.pos() is used for where people are (locate() and settle() would change the world). No random number is drawn here.
// Imported (test/scenes.mjs does), it runs nothing: watch(sim) hooks one world the same way and hands back the run's counts
// and look(), so that a staged scene is held to the same rules (see watch below).
// When the sim's lines change form, the rules below must learn the new form, or those lines pass unchecked (RE_PLAY,
// RE_FIRENAMES, RE_GOING, AGO, the FIXED label map...). For play, the floor under --strict catches it.
import { pathToFileURL, fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import zlib from 'zlib';
import { spawn } from 'child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// (run as a program, or imported for its rules and watch(): imported, it reads no arguments and prints nothing)
const real = (f) => { try { return fs.realpathSync(f); } catch { return path.resolve(f); } };
const MAIN = !!process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url));
const arg = MAIN ? Object.fromEntries(process.argv.slice(2).map((a) => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? '1'] : [a, '1']; })) : {};
const QUICK = '7:0:20,1:912:20,1:1010:15,42:0:20:3', FULL = '1:0:60,7:0:60,13:0:60,7:912:60,13:912:60,1:912:190,1:1010:20:1';
const DIR = path.resolve(arg.dir || (!MAIN && process.env.SAGA_DIR) || path.join(HERE, '../demo/saga'));   // (imported: SAGA_DIR, see test/scenes.mjs --dir)
const EVERY = +(arg.every ?? 3), RUNS = (arg.runs ?? (arg.full ? FULL : QUICK)).split(',').filter(Boolean).map((x) => x.split(':').map(Number));
const CACHE = path.resolve(arg.cache || path.join(HERE, '.honest-cache'));
const SIMHASH = crypto.createHash('sha1').update(fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort().map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n')).digest('hex').slice(0, 10);
const { createSim, MS, WALKS, HELPS, ADULT } = await import(pathToFileURL(path.join(DIR, 'sim.js')).href);
const { sunrise, sunset, calendarOf, YEAR: YEAR_H = 8760 } = await import(pathToFileURL(path.join(DIR, 'clock.js')).href);
const { BUILD, stepsOf } = await import(pathToFileURL(path.join(DIR, 'build.js')).href);
// (sickness, build 22 on: the kinds in the villagers' words; an older sim has none, and the sickness rules then read nothing)
const TIES = fs.existsSync(path.join(DIR, 'ties.js')) ? (await import(pathToFileURL(path.join(DIR, 'ties.js')).href)).ties : null;
const FAR651 = fs.existsSync(path.join(DIR, 'far.js')) ? await import(pathToFileURL(path.join(DIR, 'far.js')).href) : null;      // (build 65.1: the trees past the rim)
const RIM651 = fs.existsSync(path.join(DIR, 'rim.js')) ? await import(pathToFileURL(path.join(DIR, 'rim.js')).href) : null;      // (build 65.1: a settlement past the rim's life, reckoned)
const GROW67 = fs.existsSync(path.join(DIR, 'grow.js')) ? await import(pathToFileURL(path.join(DIR, 'grow.js')).href) : null;      // (build 67: the land lived on grows)
const TENT62 = fs.existsSync(path.join(DIR, 'far.js')) ? (await import(pathToFileURL(path.join(DIR, 'far.js')).href)).tentWear || null : null;      // (build 62)
const ILL = fs.existsSync(path.join(DIR, 'sick.js')) ? (await import(pathToFileURL(path.join(DIR, 'sick.js')).href)).ILL : null;
// (build 54: the second land's known pieces, and the words numbers are written in)
const LAND = fs.existsSync(path.join(DIR, 'land.js')) ? await import(pathToFileURL(path.join(DIR, 'land.js')).href) : null;
const { num: NUM } = await import(pathToFileURL(path.join(DIR, 'legends.js')).href);
const WORLD63 = await import(pathToFileURL(path.join(DIR, 'world.js')).href);      // (build 63: the land's own rules, to read a village's ground)
const ROOFS = fs.existsSync(path.join(DIR, 'roofs.js')) ? await import(pathToFileURL(path.join(DIR, 'roofs.js')).href) : null;      // (build 57: thatch or shingles)
const RC = fs.existsSync(path.join(DIR, 'realclock.js')) ? await import(pathToFileURL(path.join(DIR, 'realclock.js')).href) : null;      // (build 55: the Turning)
const say = (...a) => { if (MAIN && !arg.quiet) console.log(...a); };

// ---- the rules ---------------------------------------------------------------------------------------------------------
// kind: 'say' = the line on the card, checked whenever we look; 'mind' = a thought, checked when it is written and then
// counted as visible for as long as it stays in the log (some of these rules also check reasons, see the claim); 'why' = a
// reason in the weighed list, checked when weighed and visible for as long as that list is on the card; 'card' / 'scene' =
// what the card or the picture shows, checked whenever we look; 'event' = something that happens (a chronicle entry),
// checked when it happens.
// sev: 'false' (says what is not so), 'unknowable' (says what they could not know), 'stale' (was so, no longer is), 'odd' (true but misleading)
// A rule is HARD when its sev is false or unknowable: --strict fails on any breach of one.
const RULES = {};
const rule = (id, o) => { RULES[id] = { id, hard: o.sev === 'false' || o.sev === 'unknowable', ...o }; };
// (build 54) the second land: bridges built where people keep wading, and the clouds over land nobody living knows. A
// fourth field of 3 in a run (e.g. 7:0:20:3) lives a fresh world of the second generation (createSim gen 2).
rule('bridge-why', { kind: 'event', sev: 'false', tpl: '(chronicle) {P}, tired of wading the river, marked out a crossing for a bridge: people waded across there N times in ten days( (K of them in the cold or wet)| (every one of them in the cold or wet)) and the water is only M strides wide.', claim: 'N is how many wadings the checker itself saw at that ford in the 240 hours before; M is how many tiles of water the bridge marked spans (every one of them water or shallows, both banks dry ground); K is how many of those N came in the cold or wet as the checker counted them ("every one": all N), said whenever K is 3 or more; and the village had stood ten days (build 55)' });
rule('bridge-done', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} and N others finished a bridge over the river near {V}: nobody need wade across there now.', claim: 'every tile of the bridge\'s span is now its deck (walkable: L.road 3), every step of it was worked, and {P} and the N others each worked on it' });
// (build 57) the second land's roofs: thatch or split shingles, chosen by what the household needs first.
rule('roof-why', { kind: 'event', sev: 'false', tpl: '(a hut\'s record, the plan line, the cards) Thatched: the household slept under canvas and wanted the quickest roof, and reeds grow by the water nearby. / Shingled: wood to spare (N in the pile), {P} can split shingles, and {Q}\'s roof is shingled.', claim: 'read as the choice is made: every clause is so in the world at that moment (the stores\' days of food and the woodpile against what the fire wants laid by, as counted; {P} an adult of the village good enough with an axe or at craft (4.5 of 10); {Q}\'s hut there shingled; the head; the straw in store; reeds within reach), and nothing else is said' });
rule('roof-needs', { kind: 'event', sev: 'false', tpl: '(the choice) shingles / thatch', claim: 'shingles only when the household already has a finished hut over its head, the stores hold the food the season wants, the woodpile holds what the fire wants laid by and fourteen more, someone can split them, and there is a neighbour\'s shingled roof or standing to want them; thatch otherwise, with the first want that stood in the way said' });
rule('roof-card', { kind: 'event', sev: 'false', tpl: '(the building and person cards) Thatched before records were kept. / The thatch is N years old, grey and mossy; it keeps the rain out about four years. / The thatch is worn through and lets the rain in. / The thatch is new.', claim: 'the roof named is the hut\'s roof; the reasons are the ones kept when it was chosen; the age is the years since the roof was laid (or the hut finished), worn through at four, mossy at two' });
rule('reroof-done', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} and N others re-thatched / shingled {Q}\'s hut in {V}. / {P} shingled their own hut in {V}, with N others to help.', claim: 'the hut\'s roof is now that kind, laid that hour, both steps of the work done, and {P} and the N others each worked on it' });
rule('star-dig', { kind: 'event', sev: 'false', tpl: '(the card) Digging the earth back from round the lump of sky-iron. / Working the sky-iron loose with a pick. / Lifting the sky-iron out of the ground. (the picture) the lump where it fell, a ring of turned earth round it', claim: 'a fallen star\'s lump is freed in steps that take their time (the ring dug, then the lump worked loose, each as long as its work: build 57), it stays where it fell, in the world and the picture, until the moment it is lifted, it is lifted only once loose, and only by a grown-up' });
rule('turning-skip', { kind: 'event', sev: 'false', tpl: '(the Turning, and its recap) A whole year went by. It is still {date}, {time} Eastern. / Year N → Year N+1', claim: 'the year is lived, not skipped over: the valley comes back at the very moment the Turning aimed for (realclock.js turnTarget), one valley year on: the same day of the year and the same hour, the year one more, and every hour between lived (the checker counted the hours as they went by)' });
rule('turning-recap', { kind: 'event', sev: 'false', tpl: '(the Turning\'s recap) N born · N died · N left · N weddings · N buildings put up and still standing · N settlements founded; the stories of the year', claim: 'each count is what the checker itself saw in the year (people new to the world, deaths and leavings among them as they happened, wedding lines as they were written, buildings finished in it and standing at its end, villages new to it); and every story the recap can tell is of that year: its lines all came after the Turning began' });
rule('fog-known', { kind: 'event', sev: 'false', tpl: '(picture and map) clouds over the pieces of the valley nobody living knows; clear land where somebody does', claim: 'no living person stands under cloud; every piece shown clear has a living rememberer the checker saw within 30 m of it in the last two years (at a look, or where a leg of a walk of theirs began: build 65.1) (or one of a party that stopped within 36 m of it, who looked the land over); and a piece a living person stood on in the last two years is clear' });
// children's play (fix 1). A play line may name several: "Playing with A, B and C( by Mother| on the green)." Every name is checked.
rule('play-partner', { kind: 'say', sev: 'false', tpl: 'Playing with {P}, {Q} and {R}( by Mother| on the green). / Playing by Mother.', claim: 'each {P} is within 5 m of me (or of where I am running to) and is playing too; "by X": X is within 8 m and out of doors' });
rule('play-mutual', { kind: 'say', sev: 'false', tpl: 'Playing with {P}, ...', claim: 'each {P} is playing with me: their own play line names me among the others' });
rule('play-said', { kind: 'mind', sev: 'false', tpl: 'Playing with {P}, ... (when said)', claim: 'said as the plan is made: each {P} is playing (or free) and I am heading to them; said later (on arrival, or as the game changes): each {P} is within 5 m and playing' });
rule('why-pal-about', { kind: 'why', sev: 'unknowable', tpl: 'play · {P} was about / {P} and {Q} were free to play / {P} was playing', claim: '"about": {P} is within 20 m; "free to play": each is awake, out of doors, idle or at play, within 12 m (call); "playing": each is at play, within 30 m (sight)' });
rule('why-game-ending', { kind: 'why', sev: 'stale', tpl: 'play · {P} and {Q} were playing', claim: 'each {P} is at play with more than half a minute of the game left: a game ending that very moment is no game to join' });
// the fireside (fix 2)
rule('fire-names', { kind: 'say', sev: 'false', tpl: 'Sitting by the fire with {P}, {Q} and N others. (also "Eating ...", "at the hearth")', claim: 'each {P} is seated at the fire (no walk under way, sitting, warming, eating, listening or talking, awake, within 3.6 m, and not holding a place of another kind there, a seat at a house door, say); at least names + N are seated; and I am there myself' });
rule('door-names', { kind: 'say', sev: 'false', tpl: 'Sitting at my door with {P}, {Q} and N others. / Sitting at {H}\'s door with {P} ...', claim: 'each {P} holds a place at the same door, is at something done in place there and within 3.4 m of me; at least names + N are there' });
rule('door-all', { kind: 'say', sev: 'odd', tpl: 'Sitting at {H}\'s door with {P}. / Sitting at my own door.', claim: 'the line names (or counts) everyone sitting at that door beside me' });
rule('door-near', { kind: 'say', sev: 'false', tpl: 'Sitting at my own door, near the fire. / Sitting at {H}\'s door with {P}, near the hearth.', claim: 'the place I hold at the door is within 6 m of my village\'s hearth, and the fire there is burning (near the fire) or out (near the hearth)' });
rule('row-names', { kind: 'say', sev: 'false', tpl: 'Lying in the grass at the edge of the green with {P}, {Q} and N others. / Sitting by the water with {P}. / Passing the time at the well (Looking over the corn, Seeing what is left in the store, Standing at the edge of the wood) with {P}.', claim: 'each {P} is at the same thing there (lying in the sun, sitting by the water, at the well...: the arrival step their plan went through), whatever place they hold (a place in the row, or one beside a friend gone over to), at something done in place, and within 3.4 m of me; at least names + N are there' });
rule('row-all', { kind: 'say', sev: 'odd', tpl: 'Lying in the grass at the edge of the green. / Sitting by the water. / Passing the time at the well. ...', claim: 'the line names (or counts) everyone at the same thing beside me (within 3.4 m), whatever place they hold' });
rule('by-the-fire', { kind: 'say', sev: 'false', tpl: '... by the fire ...', claim: 'the fire is lit, and (once there) I am within 4.6 m of it' });
rule('fire-lit-said', { kind: 'mind', sev: 'false', tpl: '... by the fire ... (when said)', claim: 'when said: the fire is lit' });
rule('cold-line', { kind: 'say', sev: 'stale', tpl: 'Cold to the bone. Going to the fire.', claim: 'I am still cold (warm < 0.85) and the fire is lit' });
rule('cold-fire-out', { kind: 'say', sev: 'stale', tpl: 'Cold, and the fire is out. ...', claim: 'the fire is still out' });
rule('why-n-sitting', { kind: 'why', sev: 'false', tpl: 'sit by the fire a while · N were sitting by the fire (or at the hearth)', claim: 'N others are sitting (seated, awake) by the fire as it is weighed' });
rule('why-gather-fire', { kind: 'why', sev: 'false', tpl: 'feed the fire for the {K} · the {K} was about to begin (was on) and the fire was out (would not last it)', claim: 'as it is weighed: the village keeps a {K}, beginning within the hour ("about to begin") or begun and not ended ("on"); "out", the fire has no fuel; "would not last it", it has some, and will be out by the hour the {K} ends (its fuel burns down by one on each hour, so a fire with fuel f is out on the f-th hour from now, a part of one counting whole)' });
rule('gather-fire-said', { kind: 'mind', sev: 'false', tpl: 'The {K} is about to begin (is on), and the fire is out (will not last it). Seeing to it. (when said)', claim: 'when said: as for why-gather-fire, and there is wood in the store to feed it with' });
rule('fire-keep-said', { kind: 'mind', sev: 'false', tpl: 'The wood left at the store is kept for tonight\'s fire. (when said)', claim: 'when said: the village has a hearth, the store holds a log or more, and no whole log is spare beyond what the fire is kept (two logs, three with a gathering on or coming)' });
rule('why-fire', { kind: 'why', sev: 'false', tpl: 'feed the fire · the fire was out / the fire was burning low / the fire will not last the evening', claim: 'as it is weighed: "out", the fire has no fuel; "burning low", it has some, and less than enough to need no feeding (1.2); "will not last the evening", it has 1.2 hours or more, and in the hour and a half before the late hour less than will last until half past ten' });
rule('why-at-fire', { kind: 'why', sev: 'false', tpl: 'tell {T} · {P} was there at the fire', claim: '{P} is awake, out of doors, within 6.5 m of the hearth each way, as it is weighed' });
rule('why-tense', { kind: 'card', sev: 'stale', tpl: '(any reason on the card, at every look)', claim: 'a reason shown after the moment it was weighed is in the past tense (the card says when they chose): no "is", "are", "am", "has" or "have"' });
rule('calling-on-empty', { kind: 'say', sev: 'odd', tpl: '(Nothing pressing.) Calling on {P}.', claim: 'once at the door, {P} is there (indoors at home, or within 6 m)' });
rule('waiting-for', { kind: 'say', sev: 'stale', tpl: 'Waiting for {P} at her door.', claim: '{P} is neither in at home nor out by the door (they are looked for again each minute, so one just come is a minute late at most)' });
rule('nothing-pressing', { kind: 'say', sev: 'false', tpl: 'Nothing pressing. ...', claim: 'no need is pressing (food >= .2, water >= .15, warmth >= .25); one who sits down because what presses could not be seen to does not say it' });
rule('warm-sun', { kind: 'say', sev: 'stale', tpl: 'Warm sun and nothing pressing. Lying down in the grass.', claim: 'it is day, clear and at least 11 degrees (chosen above 13)' });
// lines that outlive their moment (fix 6)
rule('going-at', { kind: 'say', sev: 'stale', tpl: '... Going to / Walking (down|out) to / Running to ... (while already there)', claim: 'I am still on my way: not at a do step of the plan' });
// tales and lessons (fixes 9, 10)
rule('listen-teller', { kind: 'say', sev: 'false', tpl: 'Listening to {P} tell {T}. / {P} is telling {T}. ...', claim: '{P} is telling that tale right now, within 9 m once I sit' });
rule('listen-after-tale', { kind: 'say', sev: 'stale', tpl: 'Listening to {P} tell {T}.', claim: 'the tale has not ended (listeners sit on 20-44 s after it)' });
rule('listen-teacher', { kind: 'say', sev: 'false', tpl: '{P} is teaching by the fire (at the hearth). Going to listen. / Listening to {P} teach.', claim: '{P} is teaching right now, within 12 m once I sit' });
rule('tale-quote', { kind: 'say', sev: 'false', tpl: '“<the tale>”', claim: 'I am telling it right now' });
rule('talk-say', { kind: 'say', sev: 'false', tpl: 'Talking with {P}. / Having a word with {P}. / Came to blows with {P}.', claim: '{P} is within 4.7 m (talking distance, 4.6 m: across the ring of benches round a fire) and at the talk (or the fight): talking or fighting, or their line names me' });
// what the store holds (fixes 7, 8)
rule('store-claim', { kind: 'say', sev: 'unknowable', tpl: '<job>: the water jar is dry / the woodpile is down to N / the store will not last ...', claim: 'matches what I last saw (p.seen), and what is there (a claim in the past tense, "was down to N when I looked", is checked when said: store-claim-said)' });
rule('store-claim-said', { kind: 'mind', sev: 'unknowable', tpl: '<job>: <store claim> (when said)', claim: 'when said: matches what I last saw (p.seen)' });
rule('why-store', { kind: 'why', sev: 'unknowable', tpl: '<job> · <store claim>', claim: 'when weighed: matches what I last saw (p.seen)' });
rule('ago-true', { kind: 'mind', sev: 'false', tpl: '... the jar had water in it earlier today / there was food in the store yesterday ... / ... when I looked (no time word) (thoughts and reasons)', claim: 'with no time word: the look was made as they chose or thought it, a few minutes before at most (3 min; the card says when they chose). Else: the time word fits the calendar of my last sighting of the store (p.seen.t) against now: just now (1 h), an hour ago (0.4-2.5 h), this morning, earlier today (the same day), last night (the night just gone), yesterday / since yesterday (the day before), for days (2+ days), a few days ago (2-6), a while ago (7+); and a look made within the minute is not put back in the day by a time word ("when I looked earlier today" of a look that very moment): only "just now", or none' });
rule('ago-shown', { kind: 'say', sev: 'false', tpl: '<job>: ... when I looked this morning / Thirsty. The jar had water in it just now. / see what is in the store · I have not looked in the store since this morning (the line and the weighed reasons, at every look)', claim: 'while it is on the card, the time word still fits the sighting it was said from (the one the person had when it was written; see ago-true): a line or a reason stays shown for a while, and "just now" or "this morning" goes false on it' });
rule('looked-self', { kind: 'mind', sev: 'unknowable', tpl: '... when I (last) looked ... (thoughts and reasons)', claim: 'the sighting is my own look at the store, not one I was told about in talk, and I have looked at all' });
rule('nobody-cooked', { kind: 'mind', sev: 'false', tpl: 'Cold fish. Nobody had cooked.', claim: 'the pot is empty and no pot was cooked at this fire since sunrise' });
// talk
rule('stopped-to-talk', { kind: 'mind', sev: 'false', tpl: '{P} stopped to talk. / {P} and I did not see eye to eye.', claim: '{P} is within 5 m and awake' });
rule('talk-while-busy', { kind: 'mind', sev: 'odd', tpl: '{P} stopped to talk. / A good talk with {P}.', claim: 'the other one was free to talk (not walking past, working, telling or listening to a tale); a talk that was seen ("Had a good talk with {P}." as it ends) had both free when it began, or it would not have been seen' });
rule('busy-word', { kind: 'mind', sev: 'false', tpl: 'Had a word (words) with {P} at her work. / {P} had a word (words) with me in passing. (as I told a tale, as she listened to a tale)', claim: 'the one said to be busy was so, as said: at work (not at leisure, eating, telling or listening), walking past, telling a tale or listening to one' });
rule('taught-us', { kind: 'mind', sev: 'false', tpl: '{P} taught us {T}.', claim: 'I was at the lesson (listening to {P}, or went to listen within the hour)' });
rule('lesson-left-early', { kind: 'mind', sev: 'odd', tpl: '{P} taught us {T}.', claim: 'I was still at the lesson when it ended' });
rule('told-n-listening', { kind: 'mind', sev: 'false', tpl: 'Told {T}. N were listening.', claim: 'N people were listening (not merely within 7 m)' });
rule('telling-to-n', { kind: 'mind', sev: 'odd', tpl: 'Telling {T} to N at the fire.', claim: 'N people then listened' });
rule('asked-tale', { kind: 'mind', sev: 'false', tpl: 'Asked {P} for a tale.', claim: 'I was among the children who asked: at the fire (settled, within 7 m, fond of {P}) when {P} decided to tell one because "the children asked", or the one child named in "{C} asked for one"' });
// reasons
rule('why-everyone-there', { kind: 'why', sev: 'false', tpl: 'join the {K} · all {V} was gathering', claim: 'the village\'s {K} (a festival, a wedding, a feast) has begun and not ended, as it is weighed' });
rule('why-hardly-spoken', { kind: 'why', sev: 'false', tpl: 'sit with the others · I had hardly spoken to anyone', claim: 'company need below 0.7 and no talk in the last 2 hours' });
rule('why-company', { kind: 'why', sev: 'false', tpl: '... · I could do with company', claim: 'company need below 0.7' });
rule('why-nothing-presses', { kind: 'why', sev: 'false', tpl: 'take it easy · nothing pressed', claim: 'no need is pressing' });
rule('company-water', { kind: 'why', sev: 'false', tpl: 'walk down to the water · there was company down by the water', claim: 'at least two others are within 6 m of the landing and not of the fire\'s circle (3.6 m from the hearth): those sitting at a fire close by the landing are not company by the water' });
rule('day-done-said', { kind: 'mind', sev: 'false', tpl: 'The day is done. Going home to sleep. / The day is done. Time to sleep. (when said)', claim: 'said in the evening or the night after it, not in the small hours before dawn (then the day has not begun)' });
rule('quiet-water', { kind: 'why', sev: 'false', tpl: 'walk down to the water · it was quiet by the water', claim: 'at most one other person is within 6 m of the landing' });
rule('quiet-door', { kind: 'why', sev: 'false', tpl: 'sit at my own door · it was quiet at my own door', claim: 'as it is weighed, nobody is at that door: holding a place at it (outside the ring round the fire, 3.6 m: a place there is a seat at the fire), or holding no place and within 3 m of it (not in that ring), at something done in place, awake and out of doors; and nobody sits by the fire within 3 m of it (plainly company beside the door)' });
rule('door-company', { kind: 'why', sev: 'false', tpl: 'sit at my own door · {P} and {Q} were at my door', claim: 'as it is weighed, each {P} is at that door (as for quiet-door), and as many as are named (up to three, then a count) are there' });
rule('door-seen', { kind: 'why', sev: 'unknowable', tpl: 'sit at my own door · it was quiet at my own door / {P} was at my door', claim: 'as it is weighed, I can see that door (out of doors and within sight of it: 30 m by day, 15 m in the dark) or am in that house; otherwise the reason says no more than "to sit a while at my own door"' });
rule('play-waiting', { kind: 'say', sev: 'false', tpl: 'Waiting for {P} to play.', claim: 'each {P} is in my game, not there yet (walking over), and within 10 m of me' });
rule('play-moving', { kind: 'say', sev: 'false', tpl: 'Going over by Mother (by {C}, by the fire, by the hearth) to play on.', claim: 'I am at play and on my way, and where I am going is within 8 m of that carer, settled there (or, "by the fire" or "by the hearth", within 7.5 m of the fire\'s side, 1.5 m out from the hearth, and not in among the fire and its seats: 3.6 m or more from the hearth); said only by a little one whose game moves' });
rule('alone-edge', { kind: 'why', sev: 'odd', tpl: 'walk out to the edge of the wood · to be on my own a while', claim: 'when the plan is made, nobody else is at, or bound for, that stretch of the edge (within 6 m)' });
rule('roof-motive', { kind: 'mind', sev: 'false', tpl: 'I am tired of sleeping under canvas (thoughts and reasons)', claim: '"sleeping under canvas" only from someone whose home is a tent; and no reason starts with a lower-case "i "' });
// deeds and the chronicle (fixes 11, 13, 15, 17)
rule('heal-reach', { kind: 'mind', sev: 'false', tpl: '{H} came and saw to me. (when the tending is done)', claim: 'the healer is with the patient when the tending takes effect: both out of doors within 2.5 m, or in the same building' });
rule('guest-hour', { kind: 'mind', sev: 'false', tpl: 'Walking to {V} for the festival.', claim: 'set out no earlier than 3 h before the festival begins, and reach the host fire between its start (15 min early at most) and its end' });
rule('witness-awake', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} was first to reach the star that fell ... / the trader left {P} a tale / {P} caught {T} ... by night', claim: 'the named witness was there to see it, as it happened: a falling star, awake and out of doors within 30 m (they saw it come down) or asleep or indoors within 60 m (the crash woke them or brought them out); the cart, awake and out of doors within 15 m; the store, within 30 m; and "first to reach the star" is written once they have reached it (the finder\'s entry is written when they get there, outside the day\'s round, and is read then)' });
rule('wedding-dead', { kind: 'say', sev: 'false', tpl: 'Celebrating the wedding of {A} and {B}.', claim: 'both of them are alive' });
rule('body-store', { kind: 'say', sev: 'false', tpl: 'Carrying this back to the store. (with a body) / a body put down at the store', claim: 'nobody carries a body to the store or puts one down there' });
rule('grave-grief', { kind: 'mind', sev: 'false', tpl: "Going to {P}'s grave.", claim: '{P} is the death I am grieving' });
// the rest
rule('went-off', { kind: 'mind', sev: 'false', tpl: '{H} went off. / {H} went in. / {H} stepped away.', claim: 'when thought: {H} has gone, is going in, is 3.4 m or more from me, or is walking off to somewhere 3.4 m or more from me (one who sits on at the same door, or stands there, has not gone); "went in": {H} is indoors, going in, or bound in at a door a few steps off; and what was seen is said, not why: never "{H} had to go."; "went off": where {H} is, or where the walk takes {H} before stopping, is 8 m or more from me (a few steps is "stepped away")' });
rule('not-home-in-sight', { kind: 'mind', sev: 'false', tpl: '{P} was not at home. / Waited, but {P} did not come.', claim: 'when thought: {P} is not in plain sight (awake, out of doors, within 30 m by day, 15 m in the dark): a friend in sight is gone to, not said to be away' });
rule('coming-home', { kind: 'say', sev: 'false', tpl: '{P} is coming home.', claim: 'the caller waits at {P}\'s door and {P} is on the way to it: walking a walk that ends by that door or goes in at it, or going in at it this moment (that it was seen is read when it is thought: coming-home-said; a path that takes {P} a moment behind a house does not make it untrue)' });
rule('coming-home-said', { kind: 'mind', sev: 'false', tpl: '{P} is coming home.', claim: 'when thought: {P} is in sight (awake, out of doors, within 30 m by day, 15 m in the dark) and on the way to that door, as for coming-home' });
rule('waiting-in-sight', { kind: 'say', sev: 'false', tpl: 'Waiting for {P} at her door.', claim: '{P} is not in plain sight (awake, out of doors, within 30 m by day, 15 m in the dark): one who comes into sight is gone to at once' });
rule('call-in-sight', { kind: 'why', sev: 'false', tpl: 'call on {P} · {P} was a friend(, and at home)', claim: 'as it is weighed, {P} is not in plain sight (awake, out of doors, within 30 m by day, 15 m in the dark), unless the reason says {P} was sitting out at their own door and they are' });
rule('why-in-sight', { kind: 'why', sev: 'unknowable', tpl: 'go over to {P} · {P} was a friend, and she was sitting by the water / I saw {P} ...', claim: 'as it is weighed, {P} is in plain sight (awake, out of doors, within 30 m by day, 15 m in the dark)' });
rule('call-end', { kind: 'mind', sev: 'false', tpl: '{P} was asleep. / {P} could not come out. / {P} was busy. / {P} was out, and busy. / {P} was out in the rain. / {P} had gone off. / {P} had gone in.', claim: 'when thought: asleep, {P} is asleep; could not come out, {P} is indoors; busy, {P} is within 3.5 m; out and busy, {P} is in plain sight; out in the rain (snow), {P} is in plain sight, out of doors, and it is raining (snowing, a storm); gone off, {P} is not within 3.4 m of me; gone in, {P} is indoors' });
rule('play-solo-false', { kind: 'say', sev: 'false', tpl: 'Playing on my own. / Playing by Mother. / Playing with {P}.', claim: 'no child within 3 m of me whose own line names me among their playmates is left out of mine' });
rule('play-solo-said', { kind: 'mind', sev: 'false', tpl: 'Playing on my own. / Playing with {P}. (when thought)', claim: 'when thought: no child within 3 m of me whose own line names me among their playmates is left out of it' });
rule('good-talk-real', { kind: 'mind', sev: 'false', tpl: 'Had a good talk with {P}.', claim: 'thought as a talk ends that I was seen to have (my own talk step, just ended or broken off), with {P} within 3.5 m' });
rule('blows-said', { kind: 'mind', sev: 'false', tpl: 'Had a good talk with {P}. / {P} stopped to talk. / Had a word with {P}. / {P} had a word with me.', claim: 'not thought of a talk that came to blows (the two came to blows within the last 30 s): that talk is thought of as words ("Had words with {P}.", "{P} and I did not see eye to eye.")' });
rule('word-near', { kind: 'mind', sev: 'false', tpl: 'Had a word (words) with {P}( at her work, in passing, ...).', claim: 'when thought: {P} is within 4.7 m of me (a word is had only within talking distance, 4.6 m)' });
rule('word-seen', { kind: 'mind', sev: 'false', tpl: 'Had a word with {P}. / {P} had a word with me. / Had a good talk with {P}. / {P} stopped to talk. / Had words with {P}. / {P} and I did not see eye to eye.', claim: 'thought as a talk ends that both were seen to have: my own talk (or fight) step has just ended, and {P}\'s ended in the same moment (both turned to each other and talked), or {P} was called away from it in that moment (the talk cut short for both)' });
rule('place-agree', { kind: 'say', sev: 'false', tpl: 'Sitting by the fire with {P}. / Sitting at my door with {P}. / Sitting by the water with {P}. (against {P}\'s own line)', claim: 'each {P} a line names at a place says in their own line that they are there too (or what they are doing there: a talk, a meal, a tale); and nobody seated inside the ring round a fire (3.6 m) says they sit at a door while others sit at that fire' });
rule('fire-all', { kind: 'say', sev: 'odd', tpl: 'Sitting by the fire. / Eating by the fire with {P}. / Sitting at the hearth with {P} and N others.', claim: 'the line names (or counts) everyone seated at the fire beside me, door seats inside the ring round it included' });
rule('sun-up', { kind: 'why', sev: 'false', tpl: 'lie in the sun on the green · the sun was warm / walk down to the water · it was a warm day', claim: 'weighed while the sun is up and warm: from half an hour after sunrise to half an hour before sunset, in clear weather; and no list puts "it was getting dark" beside a warm sun' });
rule('call-asleep', { kind: 'why', sev: 'false', tpl: 'call on {P} · {P} was a friend, and at home', claim: 'not picked when I last saw {P} asleep in their house (going in or coming out of it, or finding them asleep at a call) within four hours, or in the night not yet an hour past its sunrise, and have not seen them awake since (awake in the same house, seen to get up there, a word with them, or tending them awake)' });
rule('wet-sit', { kind: 'why', sev: 'false', tpl: 'sit by the fire a while / sit with the others / sit at my own door / walk down to the water / lie in the sun on the green / pass the time at the well / walk out to the edge of the wood / look over the crops / look in on the sheep / go over to {P} (to sit) / go out to {P}', claim: 'in rain, snow or a storm nobody picks sitting out of doors, nor standing about out there for its own sake (at the well, at the edge of the wood, at a field gate or the pen), nor comes out to sit at their door for a caller' });
rule('wet-claim', { kind: 'why', sev: 'false', tpl: 'sit indoors a while · it was raining / it was snowing / there was a storm', claim: 'as it is weighed, the weather is what the reason says: raining (rain, or a storm), snowing, or a storm' });
rule('wet-said', { kind: 'mind', sev: 'false', tpl: 'Going in out of the rain. / Going in out of the snow. / It has come on to rain (snow).', claim: 'when thought: it is raining (rain, or a storm), or snowing, as said' });
rule('indoors-line', { kind: 'say', sev: 'false', tpl: 'Sitting indoors. / Warming up indoors. / Sheltering indoors from the wolves.', claim: 'I am indoors: not out of doors, nor on my way out through the door (a tent struck over me puts me out of doors)' });
rule('play-apart', { kind: 'say', sev: 'odd', tpl: 'Playing with {P}, ...', claim: 'no child at another game (arrived, standing at it) is nearer to me than the farthest of those I name: who plays with whom can be told from the picture' });
rule('gift-need', { kind: 'event', sev: 'false', tpl: '(chronicle) A, B and N others carried food from {V} to starving {U}.', claim: 'food is taken for a starving village only while it is in famine and short of ten days\' food at the next morning round (05:00, when the hunger is judged over or not) and what it eats until then, counting what others are already carrying (40 a trip), and the giving village has 40 days\' food left after it; the trip walks there and back; renown and the two villages\' regard rise only for food that met a need still open as it came; one chronicle entry a day for each giving and starving village, naming every carrier' });
// war and blame (build 33): a run of raids is one war with a cause, a beginning and an end; blame changes only on something new
rule('war-begun', { kind: 'event', sev: 'false', tpl: '(chronicle) {A} and {B} are at war: {A}\'s people, going hungry, have taken food from {B}\'s store by night twice in one night. / ... took food from {B}\'s store by night, and {B}\'s people have now done the same to {A}.', claim: 'the line hangs on two raids between those two villages, the first by {A}, no more than thirty days apart, as many nights apart as it says; "going hungry" only of a village whose raids hang on its own hunger, not yet passed; the war is on record' });
rule('war-ended', { kind: 'event', sev: 'false', tpl: '(chronicle) The war between {A} and {B} is over: nobody is left in {V}. / {V} has only two grown people left ... / N days have gone by without a raid or a blow between them ... / {P} of {V} carried food to {U}\'s store as an offer of peace, and {U} took it ... / {A} and {B} have made their peace, and the war between them is over.', claim: 'as it is written the war is kept as ended for that reason, and the reason is so: nobody lives in {V}; {V} has that many grown people, fewer than three; N whole days since the last raid or blow of the war, 120 or more; the one who carried the offer is of the other village, at the store (within 4 m) with food, and no raid or blow between them in thirty days; their regard for each other risen over nought' });
rule('war-raid', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} of {A} was seen taking food from {B}\'s store by night. (in a war)', claim: 'a raid between two villages at war is written as part of the war; nobody raids a store where one of their village was seen raiding that night (12 h)' });
rule('blame-held', { kind: 'event', sev: 'false', tpl: '(chronicle) Food went missing from the store. {V} still holds {P} to blame( — wrongly). / Word went round {V} that {P} was to blame( — wrongly). {Q} had been caught at the store before. / The truth had come out before that {Q} stole. / {Q} had been cleared. / {Q}, whom {V} blamed before, had died.', claim: 'the one named is the one the village named last, unless something has come out since that bears on it (somebody caught at the store, the truth come out, the one named dead or gone), and then the line says which, and names the one caught or shown; "wrongly" exactly when the one named did not take it' });
rule('war-why', { kind: 'why', sev: 'false', tpl: 'keep watch over the store · we were at war with {V}, and their people had taken food from our store by night / carry food to {V} as an offer of peace · we were at war with {V}, there had been no raid or blow between us for a month, and we had food to spare', claim: 'as it is weighed: the village is at war with {V}; {V} has raided it in that war; for an offer, no raid or blow of the war for thirty days and forty days\' food left once a load has gone' });
// courtship (build 34): a wedding has a courtship before it, begun for reasons on record and ended for one
rule('court-note', { kind: 'event', sev: 'false', tpl: '(a fond talk counted for a courtship) working side by side / sitting at the fire / over a tale / {Q} saw to {P}', claim: 'as it is counted: both could court (grown, unwed, unpromised, courting nobody, man and woman, under sixteen years apart, not kin); working: both at a job, neither at their ease nor at a telling; at the fire: both within 3.6 m of their own village\'s hearth, not walking; over a tale: both telling or listening; {Q} saw to {P}: {Q} has just brought {P} water, or is tending {P} at {P}\'s side' });
rule('court-begun', { kind: 'event', sev: 'false', tpl: '(chronicle) {A} and {B} have begun walking out together: they came to like each other working side by side (and sitting at the fire, over a tale told at the fire, talking together)(, and {Q} saw to {P} when she was ill or hurt).', claim: 'the two could court; seven fond talks or more, both fond enough (0.36, 0.32); the reasons are the places their fond talks were counted (what was counted before the watch began, and every count seen since: the commonest place, and the next if counted twice or more), and whoever saw to the other, ill or hurt' });
rule('court-ended', { kind: 'event', sev: 'false', tpl: '(chronicle) {A} and {B} are no longer walking out together: they came to blows. / {P} has cooled toward {Q}. / N days have gone by without their walking out. / {P} has died. / {P} has left the valley. / {P} has gone to live in {V}.', claim: 'the courtship is kept as ended so, at that hour, by that line; blows: the line hangs on a fight between them this hour; cooled: {P}\'s regard for {Q} is under 0.15; N days: N whole days since the last walk (or the beginning), forty or more; died, left: {P} is dead (or left the valley); gone to live: the two now live in different villages, {P} in {V}' });
// the hand (build 39): what a god's presses come to, and the argument an omen starts
rule('god-tallest', { kind: 'event', sev: 'false', tpl: '(chronicle) Out of nowhere, lightning struck a tall pine / an oak / the roof of a hut / a standing stone / {P} / the open ground( near {V}).', claim: 'lightning takes the tallest thing within 3 m of where it was called, as it stands as the bolt falls (a grown tree 4.2 m, a young one 2.2, a sapling 0.9, a dead one 0.85 of that; a hut 3.2, a standing stone 3.4 and so on, less while it is being built; somebody out of doors within 1.5 m, 1.7 m, a child 1.2), and the line names that: the tree as it is, the roof of that building, that person by name; nothing there: the open ground' });
rule('storm-gathered', { kind: 'event', sev: 'false', tpl: '(chronicle) A storm gathered over {V}.', claim: 'written at the hour\'s round only while what was gathered by pointing lightning holds at four presses or more (each halves by the hour), and the sky was not already a storm (build 42: nor calmed, in the six hours a calm holds)' });
rule('argued-evening', { kind: 'event', sev: 'false', tpl: '(chronicle, as told) {V} argued all evening over what the {omen} meant, and agreed on nothing. / That evening (The next evening) {V} argued over ... / The {omen} set {V} arguing over what it meant.', claim: '"argued all evening" is told only of an omen in the evening (18:00 to 22:00), once that evening is over; "that evening" / "the next evening" once the evening after the omen is over; before that, only that it set them arguing' });
// (build 40) gifts that do not kill: what the world made of a god's stranger, good year, wolves and star, said with its reasons
rule('household-store', { kind: 'event', sev: 'false', tpl: '(chronicle) The {F} household, ... came up the road to {V} with {N} measures of corn ... took them in / sent them on to {U} / turned them away: with them the store would last {D} days, and the harvest is {H} days off.', claim: 'D is the store of the village asked, with the corn they carry, over its eaters and theirs (3.05 a day each), as they came; H the days to the 150th day of the year (0 from then to the 240th); taken in only if D is at least H + 14 and at least 45; sent on only to the nearest village within 90 m whose store would be enough (its own days said); turned away only when there was none' });
rule('bounty-fed', { kind: 'event', sev: 'false', tpl: '(chronicle) ... nuts and berries enough for {G} days were found heaped at its store. {V}\'s store holds {D1} days\' food now; it held {D0}.', claim: 'V was the hungriest village within 60 m of where it was pointed, its store under 20 days; D0 its days before, D1 now, G the difference' });
rule('wolves-hills', { kind: 'event', sev: 'false', tpl: '(chronicle) The wolf pack (by {V}) set off back to the hills: there was nothing left here to hunt / a night\'s raiding had not fed them / they had hunted here five days. / The wolves pulled down a deer. / A wolf of the pack starved: {N} hours without a kill.', claim: 'nothing left: a day and more without a kill and no deer within 60 m of its range; one night raiding: it raided a night; five days: it came five days ago or more; a deer pulled down is gone, from within 18 m of the pack; N the hours since its last kill (or since it came)' });
rule('skyiron-said', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} carried the sky-iron to the smithy / the fire at {V}. / {P} worked the sky-iron at ... into {N} tools for {V}. / {P} beat the sky-iron into a blade at ... and named it {B}.', claim: '"the smithy": V has a smithy built ("the fire": it has none); N tools: the store gained N tools; a blade named B: it is theirs (p.blade), and the lump was spent' });
// (build 41) they answer the sky: in out of a storm with the reason seen, nobody under a roof struck, a household driven
// away by the numbers, and the omen sayings kept only where they are done
rule('shelter-said', { kind: 'say', sev: 'false', tpl: 'Saw the storm gather {W} at {T}. / Saw lightning come down {W} at {T}. / The storm came on at {T}. / Heard the thunder at {T}. / Thunder. In {V} the doors are barred when it thunders. + Going in. / Going in under the nearest roof. / Nowhere to get in. / Staying in. / Out of doors, with nowhere to go in.', claim: 'the storm or the bolt is the one I was sent in for (a storm gathered, or lightning called down, at {T}); {W} is where it was called: a named place it fell in, the village under it (within 8 m of its fire), its field there, or the side of that village; "Saw" only if I was awake and out of doors as it came (else "came on" / "heard"); the doors barred only by one of {V}, a village that holds that storms carry off the dead, in a storm; "Going in": to my home; "under the nearest roof": a hut, tent or store of my village; "nowhere": no roof of mine or theirs within 45 m stands unburning; "Staying in": I am in; said: the shelter is still on' });
rule('shelter-why', { kind: 'why', sev: 'false', tpl: 'go in (stay in) out of the storm (the lightning, with no storm on) · I saw the storm gather {W} at {T} / ... · it thundered, and in {V} the doors are barred when it thunders / leave the valley · lightning had struck our household N times in D days / get out from under a burning roof · lightning struck the roof over me at {T} and set it alight', claim: 'as it is weighed: as for shelter-said, moved-said and roof-said' });
rule('roof-said', { kind: 'say', sev: 'false', tpl: 'Lightning struck the roof over us at {T} and set it alight. Getting out.', claim: 'lightning called down at {T} struck a building I was in or going into, and set it alight' });
rule('moved-said', { kind: 'say', sev: 'false', tpl: 'Lightning has struck us N times in D days. We are leaving {V}. / Leaving {V} with my family.', claim: 'my household is leaving (the Chronicle\'s line for it), struck N times in D days as it says, from {V}, my village' });
rule('struck-indoors', { kind: 'event', sev: 'false', tpl: '(a bolt called down)', claim: 'nobody under a roof as the bolt falls (indoors, or through the door going in) is wounded by it; a roof it sets alight sends all under it out' });
rule('moved-away', { kind: 'event', sev: 'false', tpl: '(chronicle) The {F} household packed up and left {V} for good by the road: lightning had struck their home N times (, {P} M times) (: K times) in D days.', claim: 'lightning called down struck that household (their home, or one of them) K times within a season (91 days), three or more, the first D days ago (whole days, counted up); each count as said' });
rule('doors-barred', { kind: 'card', sev: 'false', tpl: '(the saying "Doors are barred when it thunders." of a village that holds it)', claim: 'an hour into any storm, everyone of that village awake and able to walk is in out of it: sent in, and under a roof or on the way, or out for a drink or a meal or to sleep; not those leaving, fighting, fleeing, burying or settling' });
rule('taboo-named', { kind: 'event', sev: 'false', tpl: '(chronicle) Since {P} died there, no one from {V} fells a tree at {W}. / No one from {V} ... They tell that {P} died there; it was {Q}.', claim: 'build 50: the one said to have died there is the one who did (the tale\'s truth); where the village tells the death of someone else, the line says so and names who did die' });
rule('saying-kept', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} told {V} what it meant: {creed}. They believe it.( {saying})', claim: 'a saying given with a belief is one the village keeps: never one of the three dropped in build 41 (hoarding frowned on, star-born children watched closely, strangers fed before they are asked their names)' });
rule('storm-passed', { kind: 'event', sev: 'false', tpl: '(chronicle) The storm passed. / The sky was quiet again. N had gone in out of it. (and the thought: The storm has passed. / The sky is quiet again.)', claim: 'said when the shelter ends: no storm now and an hour since the last bolt; "the storm" only if a storm was on while they were in; N is how many of the villages sent in were in under a roof while it lasted' });
// (build 42) blessings: a storm calmed, a village warned, the sick eased, each said of what was there
rule('calm-said', { kind: 'event', sev: 'false', tpl: '(chronicle) The storm over {V} broke up at {T}, calmed by your hand, and only a light rain (snow, in air at freezing) was left. / The storm gathering over {V} faded at {T}, calmed by your hand. ( N came out from under their roofs.)', claim: '"broke up": a storm was on as it was pressed, and it is rain now; "faded": no storm, but the lightning\'s measure stood at one or more; either way the measure is nothing now; T the hour; V the village within 45 m of the press nearest it (else the valley); N those sent in, awake and in out of it (or on the way), who are now coming out' });
rule('calm-out', { kind: 'say', sev: 'false', tpl: 'The storm broke up at {T}. Coming out. / The storm that was gathering faded at {T}. Coming out. (and the reason: come out · the storm broke up at {T})', claim: 'a storm was calmed at T (or one gathering faded), and I was sent in out of it and am coming out' });
rule('warn-said', { kind: 'event', sev: 'false', tpl: '(chronicle) A white heron circled three times over {V} at {T}, sent by your hand. {V} took it as a warning: a fire was burning N m from {V} / wolves were N m from {V} / the storm was on them / a storm was gathering / the store held N days\' food. / {V} could find no harm coming, and wondered what it meant.', claim: 'the harm named is the first, as the world stood as it was pressed, of: a fire within 40 m of V\'s fire, wolves within 40 m, a storm on, the lightning\'s measure at one or more, the store under 14 days; N as said; "no harm" only when none of these was so' });
rule('warn-line', { kind: 'say', sev: 'false', tpl: 'A white heron circled over {V} at {T}. Nobody can say what it meant. / A white heron circled over {V} at {T}: wolves were near (a fire was burning near, the storm was on us, a storm was gathering, the store was low).( Keeping watch. / Going to fight it. / Going in. / Going in under the nearest roof. / Nowhere to get in. / Gathering what there is. / Nothing left to gather near.)', claim: 'the heron was sent over my village V at T, and I saw it (awake and out of doors, within 60 m); the harm is the one the Chronicle names for it, or none; what I do is what I said (watch: grown, toward the wolves; fight it: grown, at the fire; in: home, or another roof of ours; gathering: at a bush)' });
rule('warn-why', { kind: 'why', sev: 'false', tpl: 'wonder at the heron / keep watch for the wolves / go and fight the fire / go in from the wolves (fire) / gather food against hunger / heed the heron / go in before the storm (out of the storm) · a white heron circled over {V} at {T}, and wolves were N m from {V} / ...', claim: 'as it is weighed: as for warn-line, with the numbers the Chronicle gives' });
rule('heal-said', { kind: 'event', sev: 'false', tpl: '(chronicle) At {T}, by your hand, {P}\'s {illness}( and {Q}\'s {illness}) eased(. {C}( and N others) saw it).', claim: 'each named is sick with that illness and the case was eased by this blessing (kept with the case, how bad it was before and after: never worse); those who saw it are awake and under the same roof as one eased, or out of doors within 4 m; N as said' });
rule('heal-line', { kind: 'say', sev: 'false', tpl: 'My {illness} eased at {T}.( Sitting up.) / Saw {P}\'s {illness} ease at {T}. (and the reason: sit up · my {illness} eased at {T})', claim: 'my case (or P\'s) of that illness was eased by a blessing at T; sitting up: I was lying abed and am sitting up now; who saw it was beside P as it eased' });
// (build 58) a hand to the work: hasten one person's task, bless a village (sim.js hastenAt, blessAt)
rule('star-sky', { kind: 'event', sev: 'false', tpl: '(chronicle) The night / morning / afternoon / evening sky tore open( near {V}).', claim: 'as the star is called: "night" only while it is dark (the sun down), and by day the part of it the hour is: morning before noon, afternoon before six, evening after (build 58: every star said "night", in daylight too)' });
rule('weather-true', { kind: 'event', sev: 'false', tpl: '(the time sheet, every look) Raining / Snowing / A storm, {N}°', claim: 'what falls is what the air is: never rain or a storm at 0° or below, never snow over 2° (build 58: "Raining, -5°" was shown at 8 am on a December morning)' });
rule('hasten-said', { kind: 'event', sev: 'false', tpl: '(chronicle) By your hand, {P}\'s work went faster: what was left of it will be done in half the time (in N% of the time), M minutes (an hour) of work taken off.', claim: 'as it is pressed: {P} was awake at a task with more than five minutes of its work left (its labour steps: digging, lifting, hammering ...), not hastened before; each of those steps, the one under way and those to come, now takes the share said of what it would have (half; more than half only where an hour is the most taken off), the work taken off is as said, nothing else in the task is changed, and no store, load or building changed with it' });
rule('hasten-mind', { kind: 'mind', sev: 'false', tpl: 'My work is going faster than it should. Done in half the time (in N% of the time).', claim: 'thought only as my own task is hastened, in that moment, with the share kept' });
rule('hasten-card', { kind: 'card', sev: 'false', tpl: '(the card, while the task lasts) A watcher\'s hand sped this work at {T}: what was left of it is done in half the time, M minutes of work taken off. Nothing it is made of was changed.', claim: 'shown exactly while the task in hand is a hastened one (its own mark), with its line naming them, and the hour, the share and the work taken off as kept' });
rule('bless-said', { kind: 'event', sev: 'false', tpl: '(chronicle) By your hand, a blessing came down on {V} at {T}: until {U} the work there goes 15% faster.', claim: 'as it is pressed: {V} is the village with people nearest the press, within 45 m, and was not blessed then; the blessing kept runs from this moment (T) for six hours (U)' });
rule('bless-mind', { kind: 'mind', sev: 'false', tpl: 'A blessing came down on {V}. Our work goes faster until {U}.', claim: 'thought as the blessing comes down, by one of {V} who saw it: awake, within 30 m of its fire; U as kept' });
rule('bless-ended', { kind: 'event', sev: 'false', tpl: '(chronicle) The blessing on {V} passed at {T}: its work goes at its own pace again.', claim: 'said at the very moment the blessing kept ran out, of that blessing (its line the cause), and the village is not blessed after it' });
rule('bless-work', { kind: 'event', sev: 'false', tpl: '(every look) a step of work under way', claim: 'what a blessing\'s line says, done: every step of work (lifting, digging, hammering ...) over 8 s and under way, begun while the worker\'s village was blessed, takes its time / 1.15 (15% faster); one begun while it was not takes its own full time (a hastened task is read by hasten-said)' });
rule('abandon-why', { kind: 'event', sev: 'false', tpl: '{V} gave up on {SITE} with {K} of its {N} steps done: no {R} came for {D} days, and {V} had none to spare.', claim: 'the site really had no load and no hour of work for D days (the checker\'s own count of every load and every hour, from when it was marked or first seen), D is 30 or more, K steps were done, R is what the step waits on most, and what the village had to spare of it (its stock, less what the fire keeps) is as said' });
rule('decay', { kind: 'event', sev: 'false', tpl: 'At {SITE}, given up by {V}, what was done of "{STEP}" fell in; {K} of its {N} steps still stand. {LOOSE} lie loose for the taking.', claim: 'only a site given up decays, a step a week at the soonest; the step named is the one that fell, K is what stands after, what lies loose is so; and a site said gone is gone from the map' });
// (build 45) keeping apart from the sick: who knows somebody is sick, how they came to know, and the lines of those who keep apart (or do not)
rule('knew-sick', { kind: 'event', sev: 'unknowable', tpl: '(the record that p knows of q\'s sickness: saw / told by r)', claim: 'q is sick with something catching that has shown; "saw": p is awake and under the same roof as q (not in the doorway), or both are out of doors, q awake, within 10 m; "told": r knew of it already and is beside p, awake, talking (within 4.6 m); never one who knew already' });
rule('apart-said', { kind: 'mind', sev: 'false', tpl: 'Sitting apart from {Q}: she has been coughing since yesterday. / Moving away from {Q}: ... / Working apart from {Q}: ...', claim: 'Q is sick with that illness (catching, shown) and I know it (saw it or was told), since the time the words say (when I first knew, as the calendar puts it); "she" or "he" as Q is; Q is not my own; sitting apart: Q sits or has a place at the fire and my place is 3 m or more from theirs; moving away: Q sits within 3.6 m of me and the place I go to is 3 m or more from them; working apart: Q is at the same job as I am' });
rule('apart-why', { kind: 'why', sev: 'false', tpl: 'sit apart from {Q} · she has been coughing since yesterday', claim: 'as apart-said, weighed as I move away' });
rule('kin-by-sick', { kind: 'mind', sev: 'false', tpl: 'Sitting by {Q} though she has been coughing since yesterday: she is my sister.', claim: 'Q is sick, I know it, since as said; Q sits within 3 m of me; Q is my wife, husband, mother, father, daughter, son, sister or brother, as said' });
rule('tend-though', { kind: 'mind', sev: 'false', tpl: 'Saw to {Q}, though she has been coughing since yesterday: she is my wife / she needed seeing to.', claim: 'I have just seen to Q, at their side; Q is sick, I know it, since as said; my own as said' });
// (build 43) leaving has a reason: a scout walks out to new ground, tells of it at the fire, and a party leaves, each for
// reasons of their own; every leaving (a household the lightning drove off, one who could bear it no longer) the same way
rule('scout-went', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} walked out from {V} to look at the ground {W}: {V} is going hungry(, and {V} is short of roofs)(, and the store at {V} holds N days\' food) / {V} has grown to N people / (build 65) the restless at {V} carried it at the fire.', claim: 'as it is written: {P} is setting out on that trip (a scout plan, to that ground); "going hungry", the village\'s hunger is on; "short of roofs", its crowding is on; the store holds N days\' food (whole days, counted down); "grown to N", N live there; {W} is that ground\'s side of {V} or a place named there' });
rule('scout-saw', { kind: 'event', sev: 'false', tpl: '(what the scout saw) good dark (fair, thin) soil, water close by (within a short walk, a long walk off), plenty of (enough, little) wood( and stone to hand)', claim: 'read off the ground as they stand on it: its soil (0.6 and up good, 0.35 fair), the steps to open water (6 or fewer close, 14 or fewer a short walk), standing trees within 14 m (30 plenty, 12 enough), rock within 22 m (4 or more patches)' });
rule('scout-told', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} came back from the ground {W} and told of it at the fire in {V}: {what was seen}. N heard it.', claim: '{P} walked out to that ground and saw it, and says what was seen there; N is how many sat listening to {P} at the end (awake, held by the telling, within 9 m)' });
rule('scout-said', { kind: 'say', sev: 'false', tpl: 'Walking out to look at the ground {W}: {why}. / Walking back to {V} to tell of the ground {W}. / Telling of the ground {W}: {what was seen}. / {P} is back from the ground {W}. Going to hear what she saw.', claim: 'I am on that trip to that ground (out, or seen it and walking back); its first reason as the Chronicle gave it; telling: the telling of that ground at my fire is mine and on, in the words of what was seen; going to hear: {P} walked out to that ground and is telling of it now, and I am going to listen' });
rule('scout-why', { kind: 'why', sev: 'false', tpl: 'go and look at new ground · {reasons} / tell of the new ground · I walked out to the ground {W} and saw {what} / go and listen · {P} walked out to look at new ground and is telling of it', claim: 'as it is weighed: my trip, with the reasons the Chronicle gave; what I saw there, in those words; {P} is the scout and is telling of it now' });
rule('journey-why', { kind: 'event', sev: 'false', tpl: '(the journey, each who went and each who stayed) my husband {P} goes / I have only a tent in {V} / I cannot abide {P}, and she stays / the store at {V} holds N days\' food / the harvest at {V} fell short twice in two years / {P} leads it, and he is my friend / I heard {P} tell of ... / I know the tale of {T} / lightning had struck our household N times in D days / I have been sick at heart in {V} N times over, ... // I lead {V}, and my place is here / I am too old to begin again at a new fire / {P} and I are not on good terms / the party was full without me / nothing calls me away from {V}', claim: 'each reason, as the line of the leaving is written, holds of the one it is given for: kin named go with them (husband, wife, sister, brother, son, daughter, mother, father, as they are); their roof is as said, and as full; the one they cannot abide stays; hunger, the store\'s days and the short harvests as the village has them; the leader is their friend; they heard the telling; they carry that tale; the lightning\'s count as the line of it has it; sick at heart that often, with nobody of their own; and of those who stay: the head, the head\'s husband or wife, 46 or older, sick, at odds with the leader, a full party, or no reason at all of these' });
// (build 60) past the rim: scouts out over the rim, the telling, the wait, the wood hauled home and the logging camp
rule('far-went', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} and {Q} packed food and set out from {V} to scout past the rim to the {S}: only N grown trees stand within easy reach of {V} / no grown tree stands within easy reach of {V}(, and {V} is short of roofs)(, and {V} is going hungry) / (build 65.1) {V} has grown to N people.', claim: 'as it is written: each named is setting out on that trip now; N is the count of grown or dead standing trees within 48 m of {V} (not taboo to cut); short of roofs, crowding is on; going hungry, hunger is on; grown to N: N is its people now, and its founding room or more (build 69.1: its room but never more than the 30 of a Hamlet, so 30 for a Village of 48; 18 at the least), and no ground lies free for a party from it, in the valley or past the rim' });
rule('far-told', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} came back from scouting past the rim to the {S} and told of it at the fire in {V}: {what was seen}. N heard it.', claim: '{P} went on that trip and is home; what was seen is the trip\'s own words; N is how many sat listening at the end (awake, held by the telling, within 9 m)' });
rule('far-wait', { kind: 'event', sev: 'false', tpl: '(chronicle) {V} waits for {P}, out scouting past the rim to the {S} for N days.', claim: 'none of them has come home; N whole days since they set out' });
rule('camp-why', { kind: 'event', sev: 'false', tpl: '(chronicle) {V} set up a logging camp in the wood past the rim to the {S}: the winter wants N logs laid by and the pile at {V} holds M, with no grown tree (only K grown trees) within easy reach; {P} found the wood past the rim.', claim: 'N is what the fire wants laid by now and 30 over; M is the pile; K counted as for far-went; {P} first walked that wood' });
rule('farfell-why', { kind: 'why', sev: 'false', tpl: 'fetch a cartload of wood from past the rim · no grown tree stands within easy reach of {V}, and {P} found a (thick) wood past the rim to the {S} / fetch a cartload of wood from across the valley · no grown tree stands within easy reach of {V}, and the nearest grown tree stands across the valley', claim: 'as the job is posted: no grown standing tree within 48 m of {V}; {P} first walked the wood the cart goes to, and it lies on that side; or a grown tree still stands in the valley past easy reach' });
rule('far-said', { kind: 'say', sev: 'false', tpl: 'Scouting past the rim to the {S}, looking at the land. / Asleep in a tent, out past the rim to the {S}. / Sleeping rough by the fire, out past the rim. / Hauling N logs home on the cart (sledge). / Hauling N logs home from the camp on the cart (sledge).', claim: 'I am out past the rim on that side, on a scouting trip; asleep, past the rim; my cart or sledge holds N logs' });
// (build 62) tents: a night out past the rim, a camp, a village tent struck or patched, and a house for a household under canvas
rule('tent-said', { kind: 'say', sev: 'false', tpl: 'Making camp for the night, out past the rim. / Pitching a tent for the night, out past the rim. / The tent is up(, by the camp). / Asleep in a tent, out past the rim to the {S}. / Striking the tent at first light. / Striking the tent and rolling it up. / Striking my tent: the camp is broken up (I am not well enough to stay at the camp). / Patching the tent: the canvas has begun to sag and wear.', claim: 'I am out past the rim; making camp or pitching, I have no tent standing out here yet; the tent is up, it stands, mine; asleep, in my own tent beside me, on that side of the valley; striking, my tent stands (for the camp, its camp is broken up, or I am sick or badly hurt); patching, my tent has sagged and is not yet patched' });
rule('tent-why', { kind: 'why', sev: 'false', tpl: 'pitch a tent for the night · the night came on the {Nth} day out from {V}, just past the rim (a short walk, a long walk past the rim) / the night came on with the cart (sledge) loaded, {how far} from {V} / pitch a tent at the camp · I am to stay at the logging camp {how far} until it is broken up, and the light was going / strike the tent · the camp past the rim was broken up / I was not well enough to stay on at the camp', claim: 'as it is weighed: past the rim and the light going (sunset less 40 minutes, or before sunrise); {Nth}: whole days since the trip set out, counted from the first; {V} the trip\'s village; how far: metres past the rim of where I stand (the camp, for the camp), under 25 just past, under 60 a short walk, else a long walk; the cart holds logs; the camp is mine and stands; struck: my tent stands and its camp is broken up (not well enough: I am sick, or badly hurt)' });
rule('town-unique', { kind: 'event', sev: 'false', tpl: '(the map, the cards, the chronicle) {V}', claim: 'no two villages of the valley share a name (letter case aside), the empty and the gone counted (build 63)' });
rule('town-named', { kind: 'event', sev: 'false', tpl: '(the village card) Named for the ford over the river, and for the deer that graze there. (and: where the river runs into the lake / the river / the lake / the reeds by the water / the hill it stands on / the hollow it lies in / the woods round it / the open meadow / the stone nearby / the dark soil the scout turned there / its place north of {V} / {V}, where its founders came from / the embers of its first fire, lit where the first party stopped; there was a {V} in the valley already)', claim: 'read by the checker when the village first stands: each is so of its ground (river: the nearest river within 8 m of its fire; where it runs into the lake: a river within 6 m and the lake reaching to it; ford: a shallow tile within 8 m that is the river\'s own bed; lake: within 1.6 of its reach; reeds: three reed beds within 10 m; hill or hollow: the fire 0.03 above or below the ground 14 m round it; woods: 12 trees within 9 m; open meadow: fewer than 3 trees, on meadow; stone: 4 rock tiles within 12 m; deer: a herd that grazes within 20 m; the dark soil: the soil there 0.6 or better); north of {V}: that way from {V}, its mother village, as the compass\'s eight winds go; {V}: its mother village; the first fire: the first village; and the name is made of the parts said; "already": a village of that name stands in the valley' });
rule('name-shared', { kind: 'event', sev: 'false', tpl: '(a person\'s name) {P} {F}', claim: 'no full name (first and family name) is borne by two people of the valley, the living, the dead and those who left counted, unless the later was named for a dead relative of that name and everyone who bore it before was dead by the time the later was born (build 63: a first name alone may come again in another family)' });
rule('named-for', { kind: 'event', sev: 'false', tpl: '(the person card, the chronicle) Named for her grandmother {P} {F}. / born to {Q} and {R}, named for his uncle {P}', claim: 'the relative is dead (not gone from the valley), died before the child was born, bears the child\'s first name and is of the child\'s sex, and is that to the child: a grandparent (a parent\'s parent), a great-grandparent, an aunt or uncle (another child of a parent\'s mother or father) or an older brother or sister (another child of the mother), as the records of births have it' });
rule('room-card', { kind: 'event', sev: 'false', tpl: '(the settlement card, its page, the map) Hamlet · 24 of 30 / A hamlet of fishers. / Room for 30: when standings were first kept, in Year 5, it had 27 people and a storehouse finished in Year 2, which was counted as its granary. / Room for 16: when standings were first kept, in Year 5, it had a storehouse but only 12 people, too few to count it a hamlet. / ... it had no storehouse. / Room for 16: it has raised no common work yet. / 24 live here.', claim: 'read every day of each settlement with people (build 64): the count is everyone living there now; the word and the room are its standing\'s (Camp 16, Hamlet 30, Village 48, Town 72); nothing is a Village or a Town (nothing can have been raised); a Hamlet is one the checker itself saw, at the moment standings were taken up, with a finished storehouse and 16 people or more, and every settlement it saw so is a Hamlet; the room line says what the checker saw then (the year, the people, the year the first storehouse was finished), and "no common work" only of one that was not there to be taken up; the head names the way of life lean-said holds' });
rule('lean-said', { kind: 'event', sev: 'false', tpl: '(the settlement page) {V} fishes: of every 10 hours its grown people have lately spent farming, fishing, herding or hunting, 6 were spent fishing. Water lies 20 m from its fire. / {V} has no one way of life yet: of every 10 hours ..., 3 were spent farming, 3 fishing and 2 hunting(, but it keeps only 12 sheep). / Hardly any farming, fishing, herding or hunting by {V}\'s grown people is on record yet.', claim: 'the checker sums the hours on record (each grown person\'s farming, fishing, herding and hunting, p.work) of those living there now: each number is that share in tenths, rounded; a way of life is said only of the kind with the most hours, at 4 in 10 or more, with the land to bear it (a field of its own; water within 60 m of its fire, the distance said being the nearest water\'s, read from the land; 20 sheep of its own, the count said being theirs); "no one way" only where that is not so, and a "but" only where it is the land that is wanting, as said; "hardly any" only under one hour in all' });
// (build 65, the second land) the first common work: put at the fire, pooled, raised, kept
rule('propose-why', { kind: 'event', sev: 'false', tpl: '(the fire) {P}, putting a granary to {V}: "We are N under R roofs, and the store holds D days\' food. A camp is full at 16."', claim: 'N is how many live in {V}, R how many finished homes it has and D its whole days of food, by the checker\'s own count; {V} is a Camp with N at 13 or more that has stood 120 days; every grown one there has a roof; D is 30 or more; and {P}\'s room gripe had grown to 1' });
rule('voice-why', { kind: 'event', sev: 'false', tpl: '(the fire) {P}, speaking for it: "I have two children under five. A granary would see them through a winter." / against it: "I am hungry now. The store comes first." / "Not if {Q} puts it." / "We still sleep under canvas." / "There is free ground ... Why build for more here?"', claim: 'what each grown one at the fire says is true of them as they speak: the children under five are theirs and living and that many; hungry is a food need under 0.35; a grudge is a regard under the sim\'s BAD for the one who put it; canvas is a tent for a home; no roof is no home; a hungry year named is a famine line of the settlement in that year, within two; free ground named lies 75 m and more from every settlement with people' });
rule('other-why', { kind: 'event', sev: 'false', tpl: '(the fire) {P}: "A smokehouse, not a granary: 6 of every 10 of my own hours go to fishing."', claim: 'the speaker\'s own hours farming, fishing, herding and hunting are five or more, the share said is theirs to the tenth, five or more in ten, the most of their own, and the land bears that work (a field; water within 60 m; twenty sheep)' });
rule('debate-out', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} put a granary to {V} at the fire: N for, M against, K would sooner go and find new ground, J for a smokehouse instead. It was agreed / A smokehouse was agreed instead / The restless carried it / It was set aside: <reason>.', claim: 'the counts are the voices kept, by side; the outcome is the weighed voices\' (agreed past the against and the restless by a fifth and not under the other; the other past the for and the against and restless by a fifth; the restless only where a scout in fact set out; else set aside, with the heaviest reason against)' });
rule('hold-why', { kind: 'event', sev: 'false', tpl: '(a thought) Not carrying wood to the granary yet: the woodpile holds N, and K are kept back for tonight\'s fire. / Not carrying stone to the granary yet: there is no stone put by. / Not carrying our share of corn to the granary yet: <why>.', claim: 'the woodpile is N whole and the fire keeps K; no stone is less than one; a share held is so by the checker\'s own reading (fewer measures than a share in the store, the days kept back, or the hay month not come)' });
rule('share-said', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} carried the {F}s\' share of corn to the granary at {V}( for them: none of the {F}s could carry it, and she is their kin/friend): thirty measures. N of M households have given.', claim: 'the carrier is of that household, or none of it is able (grown, under 70, not sick) and the carrier is their kin, or their friend, or (build 71) a neighbour where no able one of the settlement is their kin or friend, said so; the measures are a share; N and M are the shares given and the households asked' });
rule('kin-gift-spare', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} set out from {U} with stone for the granary at {V}', claim: 'what was taken was spare at {U} by its own needs order, as the checker reckons it: its store less the fire\'s wood for the season and tonight, less what its own building sites still want' });
rule('kin-gift-why', { kind: 'event', sev: 'false', tpl: '(chronicle) ...: {V} was founded from {U}, and the granary had waited on stone for N days.', claim: 'one was founded from the other as said; their regard is over 0.3 and they are not at war; the work had waited N whole days, ten or more, on that material' });
// (build 67) the land has no rim: ground beyond the land lived on is made for as any ground, and the land grows to hold it
rule('ground-far', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} walked out from {V} to look at the ground west of {V}: ... (ground beyond the land lived on)', claim: 'the land lived on holds the ground and LIVE metres every way about it before the scout walks out (grow.js); the ground is on the far piece the trip names; it lies within 160 m of {V} and 75 m from every settlement that stands' });
rule('split-young', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} walked out from {V} to look at the ground {W}: ... / (the fire) "{V} was founded only N months ago. No party goes out from it before it has stood a year. Better to build here." / The restless carried it', claim: '(build 68, the second land) a settlement a party founded sends no founders, nor does its fire send the restless out, until a year from its founding: a trip for founders begun from it was begun a year or more after its fire was lit; no voice at its fire under that year offers new ground instead; one who says it was founded only N days (under 45) or N months (twelfths of the year) ago says so of a settlement a party founded under a year before, in those whole days or months' });
rule('land-grew', { kind: 'event', sev: 'false', tpl: '(the land) the box of land lived on grew', claim: 'it grew outward only, by whole pieces, and no further than it takes to hold, LIVE metres every way, the ground that a party of a settlement is making for (a trip under way to ground beyond it)' });
// (build 65.1) settlements past the rim, and the way of life as a reason to found (build 67: none is made in a world of
// build 67, whose land grows instead: these hold for the lines a world kept by build 65.1 already has)
rule('rim-went', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} and N others packed what they could carry and left {V} for the ground past the rim to the {SIDE}, to found a new settlement there(, to fish the open water {Q} saw there).', claim: 'the ground lies past the rim on the side said (the edge it lies furthest past), on a piece the valley\'s far scouts recorded, 75 m from every lit fire in the valley and past it; no other trip of {V} is under way; and the purpose, if said, is the ground\'s (spec-why), {Q} being the one who first saw that piece' });
rule('rim-founded', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} led N people out of {V} over the rim to the {SIDE} and lit the first fire of {U} there(, to ...). / {P} lit the first fire of {U} past the rim to the {SIDE}, and N people of {V} came out to it(, to ...).', claim: 'the settlement stands where the trip went; N is how many set out with the party; the leader lit it if the first form; {U}\'s name is no other settlement\'s, in the valley or past it; {P} has come to it; the side and the purpose are so' });
rule('rim-news', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} came back to {V} from {U}, past the rim to the {SIDE}: N people live there now; since word last came, B were born there and D died there. They sent G fish back with him: {U} was founded to fish the open water {Q} saw there.', claim: 'N, B and D are as the settlement\'s own rules (rim.js rimLife, the same reckoning for page and checker) give them for the whole years since its fire was lit, B and D since the last word; {P} is home, kin or friend of one who went; G is two for each grown one there (twenty at most), of its way of life\'s good, and went into {V}\'s store; the purpose is the one it was founded for' });
rule('spec-why', { kind: 'event', sev: 'false', tpl: '(scout, voice, exodus, founding) only N grown trees stand within easy reach of {V}, and there is wood to cut there / there is open water to fish there for the N fishers of {V} / I fish, and there is open water to fish there / to fish the open water ({Q} saw there | by it)', claim: 'the want is so (trees within reach under ten more than {V}\'s people; stone under 60 left within reach; two short harvests in two years; no water within 60 m and the fishers counted), or the N grown ones whose own hours go most to that way are counted and {V} leans another way; and the ground the trip goes to has it as the checker reads the land (valley: water within 6 m, under 12 grown trees, soil 0.6, 30 trees, 4 rock tiles; past the rim: the piece\'s record and the land there); past the rim, {Q} is the one who first saw that piece' });
rule('spec-gift', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} set out from {V} with N fish for {U}: {V} was founded from {U} to fish the open water by it, and had fish to spare.', claim: '{V} was founded from {U} for that way of life; N (four to twelve) is within what {V} has spare by its own needs (food beyond 60 days for all who eat there; half its wool; wood and stone as a kin gift reckons them); ninety days since the last; {V}\'s regard for {U} over 0.3' });
// (build 69, the second land) the second common work: a hall, a net loft or a shearing barn; the team on the ropes; under its roof in bad weather
rule('second-why', { kind: 'event', sev: 'false', tpl: '(the fire) {P}, putting a hall (a net loft, a shearing barn) to {V}: "We are N under R roofs, and the store holds D days\' food. A hamlet is full at 30."', claim: 'N, R and D by the checker\'s own count; {V} is a Hamlet (by its own first work, dedicated, or by a storehouse counted at the take-up) with 27 or more that has stood 120 days; every grown one has a roof; D is 30 or more; the woodpile holds at least half of what the season\'s fires want laid by; stone enough is to be had (rock within reach and stone put by); a hall where there is a shrine, a standing stone or a festival kept, a net loft where a grown one fishes at 4 or better, a shearing barn where there is a pen or a fold; the proposer\'s room gripe had grown to 1' });
rule('heave-who', { kind: 'event', sev: 'false', tpl: '(chronicle) {A}, {B} and N others dragged the three pairs of crucks to the ground on ropes (heaved the crucks upright on ropes) for the hall at {V}.', claim: 'everyone counted was seen by the checker finishing a spell of that very act (haul, heave) at that step of that work, within 9 m of it; those named are of them; the count of the others is the rest; the step is done' });
rule('indoors-why', { kind: 'event', sev: 'false', tpl: 'sit in the hall a while · it was raining, and the hall had a roof / tell {T} · {P} was there in the hall / Going to sit in the hall, out of the rain. / Sitting in the hall. / Keeping {F}. In the hall, out of the snow. / join the feast · all {V} was gathering in the hall, out of the rain / Going to tell {T} in the hall, out of the rain: ... / Telling {T} to N in the hall. / Told {T} in the hall.', claim: 'the settlement has raised and dedicated that second work, and it stands; the weather is what is said as it is said (rain; snow; cold: clear and under -2 degrees); one said to be in it is under its roof' });
rule('split-sent', { kind: 'event', sev: 'false', tpl: '(the fire) "A party went out from {V} only four months ago. No other goes before a year has passed. Better to build here." / "There is free ground ..." / The restless carried it / (chronicle) {P} walked out from {V} to look at the ground', claim: '(build 69, the second land) a settlement that sent a party under a year ago sends no other: the wait said is the whole days (months) since that party left; nobody at its fire says "There is free ground" meanwhile, the restless do not carry it, and no scout walks out from it' });
rule('raise-said', { kind: 'event', sev: 'false', tpl: '(chronicle) {V} raised its granary and is a Hamlet now. Room for 30: the granary holds a winter\'s corn for 30. {P} tipped the first sack into the bins. Guests came from {U}.', claim: 'the work stands finished; {V} is a Hamlet now and was a Camp; {P} stood at the work as the rite was done; each guest settlement thinks well of {V} or gave to the work' });
rule('prowl-gate', { kind: 'event', sev: 'false', tpl: '(chronicle) Wolves came down on {V} in the night and went round its moat. The gate was barred ({P} had barred it), and they could not get at the flock inside. / The pack was at the gate of {V} again in the night. {P} had barred it, and the flock inside the palisade was not touched. / ... and they found no way in. / ... and they could not get in.', claim: 'it is night; a wolf is within ten tiles of the settlement\'s own dedicated ring, whose gate is barred, by {P} if one is named; "the flock inside" only with a sheep of the settlement inside the ring, the other wording only where it keeps no sheep; "again" only where the pack has been at that gate before' });
rule('work-let-go', { kind: 'event', sev: 'false', tpl: '(chronicle) The hall at {V} stands neglected: {V} has been too few to keep it up, fourteen where it gave room for forty-eight, and its yearly mending was not done. {V} is a Hamlet again, with room for 30, until it is mended.', claim: 'the work stands; the people of the settlement are the number said, under 45 in 100 of the room the work gave; it was last mended (or dedicated) more than a year and thirty days ago; and the settlement holds the standing said' });
rule('reserve-open', { kind: 'event', sev: 'false', tpl: '(chronicle) {V} opened the granary: the store was empty in the 3rd week of winter. / {V} began to feed the flock from the hay barn in the 2nd week of winter: N sheep, and hay for about D days.', claim: 'the store held under a measure of food as it was opened, and the week and season are the calendar\'s; the flock is fed out only in winter, and N and D are the flock and the hay as they were' });
rule('steward-tally', { kind: 'event', sev: 'false', tpl: '(a thought) The granary holds N measures of grain: about D days for E. / The barn holds N bundles of hay: enough for about D days for S sheep.', claim: 'N is what is kept in the work, E who eat at that settlement, S its sheep, and D follows from them' });
rule('hay-said', { kind: 'event', sev: 'false', tpl: '(a job) mow hay for the barn · it is the hay month, and the barn holds hay for D days for S sheep / (chronicle) a household\'s share of hay', claim: 'hay is mown and a share of it given only in the hay month (days 100 to 200 of the year); D and S are the barn\'s hay and the flock as they are' });
rule('stranger-winter', { kind: 'event', sev: 'false', tpl: '(chronicle) A stranger came out of the wild and asked {V} for a place at the fire. {P} sent them on: with N more mouths the store would have lasted D days, and the next harvest is H days off.', claim: 'H is the days to the 150th day of the year; from then to the 240th it is said only once no field of {V} still has corn growing or ripe in it, and is then the days to the 150th day of the next year; and D (the store over its eaters with the new mouths, 3.05 a day each, as the checker counts it) falls short of H and fourteen more (build 63)' });
rule('ration', { kind: 'event', sev: 'false', tpl: '(chronicle) {V} went on lean rations: the store would last D days at full bowls, and the next harvest is H days off. / {V} is back on full bowls: the harvest is coming in / the store will last D days, and the next harvest is H days off. (and a meal on them: "A thin bowl. We are on lean rations till the harvest.")', claim: 'begun only while the store, at 3.05 a day for each eater, falls short of the next harvest (as stranger-winter counts it) and fourteen days more; ended only once the harvest is coming in or the store will last to it with thirty days to spare; and while they last, a bowl from the store or the pot is two thirds of one (build 63)' });
rule('canvas-why', { kind: 'why', sev: 'false', tpl: 'strike {P}\'s old tent · {P}\'s household moved into the new hut / nobody sleeps in it any more / patch {P}\'s tent · the canvas of {P}\'s tent has sagged and worn thin in N days / (a hut\'s carrying or building) · {P}\'s household still sleeps under canvas, and ... / (a hut\'s last step) · ..., with a clay hearth: no stone was left to break within reach of {V}', claim: 'clay hearth: no rock with stone in it stands within 62 m of {V}\'s fire (as the quarry looks), and {V} is mine; struck: nobody sleeps in that tent now; patched: someone sleeps in it, it is not patched, and it was pitched N whole days ago (20 or more); under canvas: {P} lives, the hut is theirs, their home is a tent, and their village has three huts or more standing' });
rule('leave-said', { kind: 'say', sev: 'false', tpl: 'Leaving {V} for the ground {W}: {reasons}. / Leaving {V} for new ground: my mother goes. / Leaving {V} for good: {why}. / Leaving {V} for {U}: {why}. (and the reason: go and settle / leave the valley / go and live elsewhere · {reasons})', claim: 'I am one of those leaving by that line (settling with the party, walking out of the valley, gone to live in {U}), and the reasons are mine as that line keeps them' });
rule('stay-said', { kind: 'mind', sev: 'false', tpl: 'Staying in {V}: {why}.', claim: 'thought as the party leaves: I am of {V} and not of the party, and the reason is mine as the line of the leaving keeps it, and holds (as journey-why)' });
rule('founded-said', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} led N people out of {V} to new ground and lit the first fire of {U} there.', claim: 'N people became of {U} as its fire was lit; {U} stands on the ground a trip walked out to, and a party left {V} for it' });
rule('wed-courted', { kind: 'event', sev: 'false', tpl: '(chronicle) {A} and {B} were wed. / (a promise to wed)', claim: 'a promise is made only to the one courted, after two walks out together or more and a week or more after the courtship began; the wedding line hangs on that courtship, which it ends (a promise made before the watch began, or staged by this checker, is not held to it)' });
rule('court-why', { kind: 'why', sev: 'false', tpl: 'walk out with {Q} · {Q} and I were walking out together / {P} came to walk out with me', claim: 'as it is weighed, I am courting {Q} (an open courtship between us); "came to walk out with me": {P} is courting me and is beside me' });
rule('begun-tale', { kind: 'mind', sev: 'false', tpl: '{P} has begun a tale. Mine can wait.', claim: 'when thought: {P} is telling a tale at this village\'s fire' });
rule('woodpile-low', { kind: 'why', sev: 'odd', tpl: '<job> · the woodpile was down to N when I looked ...', claim: '"down to" only when N is short of what the fire wants laid by for the season (C.woodFor); a bigger pile is said "at N"' });
rule('named-near', { kind: 'say', sev: 'false', tpl: '(any other line naming a living person, present tense)', claim: 'that person is within 10 m (or where I am going is); lines the rules above check are left to them; quotes are skipped; a past ask ("X asked me to play.", "Asked X to play.") is checked once, when written; a healer\'s job line ("Tend X: X is in a bad way.") names the patient wherever they are, and is read as what it says: my plan is to tend X, and X has a fever or a wound' });
rule('pick-mismatch', { kind: 'card', sev: 'false', tpl: '(highlighted pick in "what they chose")', claim: 'what they are doing is the highlighted choice' });
rule('one-sided-talk', { kind: 'scene', sev: 'false', tpl: '(talking animation)', claim: 'someone is there talking back' });
rule('play-in-fire', { kind: 'scene', sev: 'false', tpl: '(a child at a go of a game)', claim: 'a child at play is not drawn in among the fire and its seats: 3.6 m or more from the hearth of their own village' });
rule('bowl-pot', { kind: 'say', sev: 'false', tpl: 'Taking a bowl from the pot.', claim: 'I have taken a bowl of stew from the pot (the pot had one in it as I took it), and once at it I am at the pot: within 4.6 m of the hearth' });
rule('group-generic', { kind: 'scene', sev: 'odd', tpl: '(3+ sitting together)', claim: 'at least one line in the group shows they are together (a name, a talk, a tale)' });
// sickness (build 22, SK0): the chronicle's true chain, the village's guess, and the sick who lie abed
rule('sick-cause', { kind: 'event', sev: 'false', tpl: '(chronicle) {P} fell ill with {ill}. / {Ill} has come to {V}: {P} has it. ... / {Ill} has left {V}. N fell ill ... (and its "because")', claim: 'every sick, ill and outbreak entry carries its source (d.src) and a line of how it came (d.why); the source was real (a person, the dead, a grave, a stranger\'s or a trader\'s coming, a storm, a wound) and the line names the one who fell ill, and the source when it is a person; an outbreak\'s count ("N fell ill", "M died", "all lived") is its own' });
rule('sick-chain', { kind: 'event', sev: 'false', tpl: '{P} sat by the fire with {Q}, who had {ill}, before anyone knew {Q} was sick, on N days. / {P} shared a bed with {Q} ... / {P} drank from the water below ...', claim: 'as it took: {Q} had {ill} and was catching; the setting was so (a bed: wed, or a mother and a small child; under one roof: the same roof; out of doors: within 3 m; tending or a talk: beside them; water or a pot: fouled then); the words name that setting (a bed is not said of a fire); N no more than the days (nights, times) the checker saw them so; "before anyone knew" only when it took before {Q} first fell ill; one generation more than its source; a body: "who died of {ill}" only if that is what they died of, "carried and buried" only if {P} buried them' });
// (build 49) causes that tell a story: kept by the sim as they happen, and every line of a story's "Why?" resting on them
rule('fight-set', { kind: 'event', sev: 'false', tpl: '(a fight\'s line, what set it off: d.set) {P} was grieving for {D} (hungry, cold to the bone, ...). {P} and {Q} had words at the fire, and it came to blows. / {P} was sick at heart, and went for {Q}. / {P} caught {Q} taking food from {V}\'s store by night.', claim: 'as the line is written: what is kept as weighing on {P} is the darkest thing that does (a thought under -0.07 not yet past, with the line it came of; else a need under moodOf\'s mark: food 0.25, warmth 0.25, water 0.2, rest 0.2, company 0.2), and nothing is kept where nothing does; "had words": the two are awake within talking distance (4.7 m) and where they are is as kept (at the fire, at their work, at a telling); "sick at heart": {P}\'s mood is under 0.24; "caught": the line hangs on a raid of {Q}\'s on the store of {P}\'s village' });
rule('fight-bad', { kind: 'event', sev: 'false', tpl: '(a fight\'s line, where the bad blood began: d.bad) The bad blood between them began when ...', claim: 'what the line keeps is the record of that regard as it stands when the blow falls (whose, the hour, how, the line), the regard under -0.3, kept no later than now; and none is kept where neither regard has one' });
rule('bad-began', { kind: 'event', sev: 'false', tpl: '(where bad blood began, kept as a regard first falls under -0.3) they had words (at the fire) / they came to blows / they argued over how {T} goes / {Q} told {T} to look the better for it (out of a grudge) / {Q} made little of {P} at a telling / word went round that {Q} stole / {Q} was caught at the store', claim: 'as it is kept, this hour: words: the two are awake within 4.7 m, where as said; blows: the line is a fight of the two now; a tale: the line is a dispute of the two over that tale now; boast, grudge: a dispute now, {Q} telling it, the way told being for that reason; a slight: {Q} is telling that tale now, of {P}; blame: word going round now that {Q} took it; caught: a theft line now naming {Q} as caught, or the truth come out now that {Q} stole' });
// (build 51) grudges: what sours, what eases, and the lines that tell of them
rule('fight-grudge', { kind: 'event', sev: 'false', tpl: '(a fight\'s line, whether a grudge fed it: d.grudge) {P} had held a grudge against {Q} since ...', claim: 'd.grudge names exactly those of the two whose regard for the other is under -0.3 as the blow falls' });
rule('mend-peace', { kind: 'event', sev: 'false', tpl: '{P} made peace between {X} and {Y} at the fire. / {P} tried to make peace between {X} and {Y} at the fire, but {Z} would not hear of it. (and Made peace between {X} and {Y}. in the minds of the three)', claim: 'as it is made: {P}, {X} and {Y} are at their own village\'s fire (within 3.6 m of the hearth, awake, out of doors, {X} and {Y} sitting there); one of {X} and {Y} holds a grudge against the other (regard under -0.3); each of the two thinks no ill of {P} and has reason to heed {P} (kin, husband or wife, a friend, an elder, the head), and {P} thinks no ill of either; {Z} is the one with the deeper grudge; "made peace": both regards then rise' });
rule('mend-sorry', { kind: 'event', sev: 'false', tpl: '{P} said sorry to {Q} for their fight, and {Q} took it (but {Q} would not hear it).', claim: 'as it is said: {Q} is beside {P} (3.4 m), awake and out of doors; the fight is a line of the two coming to blows, within four days; "took it": both regards then rise' });
rule('fire-turn', { kind: 'say', sev: 'false', tpl: 'Saying to {Q}: "…" / Hearing {Q} out.', claim: '(build 72) {Q} is within 4.7 m, awake and out of doors, and at the talk (talking, or their own line names me)' });
rule('fire-said', { kind: 'event', sev: 'false', tpl: '(a turn of talk at the fire) "{N} was born to {M} two days ago. We are twelve at this fire now." / "{D} died yesterday." / "The wolves came at {V} three days ago." / "I hold a grudge against {Y}: we had words." / "I am hungry." / "So am I." / …', claim: '(build 72) as it is spoken, each thing said is so, read from the world by the checker: the birth, death, wedding, wolves or party is a line of this settlement that many days ago (a day either way); the grudge is held and began as said; hunger, cold, hurt, a child to come, a roof, the hours of work are the speaker\'s own as said; an answer is true of the one answering. Words the checker does not know fail' });
rule('mend-amends', { kind: 'event', sev: 'false', tpl: '{P} brought {Q} a basket of berries to mend the grudge she held, and {Q} took them (but {Q} would not take them). / {P} said sorry to {Q} for the hard words between them, and {Q} took it (but {Q} would not hear it).', claim: '(build 72) as it is said: {Q} held a grudge against {P} just before (regard under -0.3, with how it began on record, and the words name that beginning); {Q} is beside {P} (3.5 m), awake and out of doors; "a basket of berries": {P} was carrying berries; "took": {Q}\'s regard of {P} then rose, and the berries left {P}\'s hands' });
rule('ruin-line', { kind: 'event', sev: 'false', tpl: "{P}'s hut at {V} has stood empty since Year N: its roof has fallen in, and it is a ruin now. / The roofs of {V} have fallen in: nobody has lived there since Year N. Ten ruins stand where its fire was. / {P} of {V} came on old walls north of {V}: the ruins of {X}, where the last fire went out in Year N. Ten roofless buildings still stand there.", claim: '(build 72) as it is said: the hut is a ruin now, nobody has it as a home, and it stood empty two years or more from the year named; the settlement has nobody living, the year is the year it was first seen empty, and it has that many ruins; the finder is within 20 tiles of one of those ruins, which lie on that side of their own settlement' });
rule('amends-why', { kind: 'why', sev: 'false', tpl: 'pick berries as a gift for {Q} / go and mend it with {Q} · {Q} held a grudge against me, and I held none back (and {M} said at the fire to mend it)', claim: '(build 72) as it is weighed: {Q} holds a grudge against me (regard under -0.3); I hold none against {Q}, or {M} counselled me at the fire within ten days (p.mw) and the reason names {M}' });
rule('sorry-why', { kind: 'why', sev: 'false', tpl: 'say sorry to {Q} · {Q} and I came to blows', claim: 'as it is weighed: I owe {Q} a word of sorry for a fight of ours on record (p.sorry), within four days of it' });
rule('side-taken', { kind: 'event', sev: 'false', tpl: 'Saw {P} and {Q} come to blows. I am on {P}\'s side.', claim: 'as it is thought: the line of {P} and {Q} coming to blows is this very hour; I am awake, out of doors and within sight of it (30 m, 15 in the dark), husband or wife, kin or a close friend of {P} (regard over 0.6), and none of these to {Q}' });
rule('bad-mouth', { kind: 'event', sev: 'false', tpl: 'Spoke ill of {Y} to {L}. / Heard {S} speak ill of me to {L}. / {Y} heard me speak ill of him to {L}. / {S} spoke ill of {Y} to me.', claim: 'as it is said: {S} and {L} are talking at their fire, within talking distance; {S} holds a grudge against {Y} (regard under -0.45); "heard": {Y} is awake, out of doors and within 6 m of {S}; not heard: {Y} is not' });
rule('mend-tend', { kind: 'event', sev: 'false', tpl: '{P} saw to {Q} when she was ill (hurt), though there was bad blood between them.', claim: 'as it is said: {Q} holds a grudge against {P} (regard under -0.3), {P} is beside {Q}, and {Q} is ill ("ill") or wounded and not ill ("hurt")' });
rule('mend-wolf', { kind: 'event', sev: 'false', tpl: '{P} and {X} stood together against the wolves, bad blood and all.', claim: 'as it is said: both are fighting the wolves, within 12 m of each other, and one holds a grudge against the other' });
rule('grudge-line', { kind: 'event', sev: 'false', tpl: '(a person page\'s Bad blood, sim.story.grudges) {P} has held a grudge against {Q} since {date}, when ... It is cooling: ... / It is getting worse: ... / It is cooling slowly: nothing worse than words between them since {date}. / It holds.', claim: 'each row is a regard of theirs under -0.3, and every such regard has a row; "since" is the hour its bad blood began as kept (none where none was kept); the trend is the last thing that moved it (rel.gWhy) if within thirty days, else cooling where ten days have gone by with nothing worse than words (rel.tr), else it holds; what moved it names who did it' });
// (build 59) friendships: what made one and what has warmed it, as they are kept; the lines that tell of them; the valley's web
rule('friend-began', { kind: 'event', sev: 'false', tpl: '(what made a friendship, or warmed it again, kept as a regard rises over 0.3) they had a good talk (at the fire, at a telling) / they got on at their work / they played together / they had a friendly word in passing / {Q} saw to {P} when {P} was ill (hurt) / {P} saw to {Q} when {Q} was ill or hurt / they stood together against the wolves / {X} made peace between them at the fire / {Q} said sorry for their fight, and {P} took it / they walked out together / they were wed / the truth came out that {Q} had not stolen from the store / they came to the valley as one household', claim: 'as it is kept, this very hour: the regard is over 0.3; a talk: the two are within talking distance and where it was had is where they are (the fire, their work, a telling; play: both at their play; in passing and elsewhere: none of those); nursed: {Q} is beside {P}, and {P} is ill (or, for hurt, wounded); saw to, the wolves, peace, sorry: the line of it is this hour and names both (peace: made by {X}); walked out: the courtship line names both; wed: they are husband and wife; household: they share one; the truth: the line is this hour and clears {Q}' });
rule('friend-line', { kind: 'event', sev: 'false', tpl: '(a person page\'s and the web\'s Friends, sim.story.friends) {P} and {Q} have been friends since {date}, when ... / ... were friends before records were kept. / {P} is fond of {Q}: they are family. / ... How it began is not on record. (Lately ..., {date}.)', claim: 'each row is a regard of theirs over 0.3, and every such regard has a row; "since" is the hour it became a friendship as kept, and "when" says what was kept; "family" only for kin; "Lately" is the latest thing kept that warmed it, and no hour is after now' });
rule('ties-wire', { kind: 'event', sev: 'false', tpl: '(the valley\'s web of ties: demo/saga/ties.js, sent by the server and drawn by the valley page) each friend and grudge, its regard, its reason and since when, its trend', claim: 'every regard over 0.3 between two not kin nor married, and every regard under -0.3, is a tie, and only those; the regard is the kept one, to the hundredth; the reason and its hour are the kept goodWhy or badWhy; a grudge\'s trend is the one its Bad blood line reads' });
rule('kin-dear', { kind: 'event', sev: 'false', tpl: '(the web\'s Family, for a small child: "{P} is a baby; {Q} cares for them.") a child under 12 and the mother or father raising them', claim: 'once a day: every living child under 12 and each living mother or father of theirs in the same village hold each other at 0.65 or more (sim.js dear), so a parent is never "distant from" a small child of theirs, and no grudge stands between them' });
rule('words-floor', { kind: 'event', sev: 'false', tpl: '(no words: a rule of the sim\'s) sour words alone take a regard no lower than -0.5', claim: 'each time words move a regard, it ends no lower than -0.5, or than it was before' });
rule('sick-foul', { kind: 'event', sev: 'false', tpl: '(why the water was foul, kept as a case took: d.fw) The well stands among N houses of {V} / What {V} throws out seeps down into the well( and the rain was washing it in)(, the warm days made it worse).', claim: 'as it took: N homes of that village stand within 30 m of where the water was drawn; for a drink at the water itself, the ground is wet with rain (or not) and the warmth as kept, in whole degrees; from the jar, no weather is kept' });
rule('story-cause', { kind: 'event', sev: 'false', tpl: '(a story\'s "Why?", sim.story.cause) a few short sentences, the nearest first, or "The way of nature." / "No one knows why."', claim: 'every sentence rests on what was kept: what set a fight off and where its bad blood began are the very fight\'s own (d.set, d.bad), naming the two and those kept (the dead grieved for); "goes back to their first fight" is the pair\'s first fight on record, before it; a sickness\'s lines are its true chain as each case kept it, and why the water was foul is of that water; "No one knew" only where the village does not say the river is bad; a wedding is of the two parents, before the birth; a cause of another kind is the story\'s own, and the next one back a cause on record of it; "The way of nature." only of the weather, the seasons, the land and its beasts, a birth with no wedding on record, or a death of old age' });
rule('sick-say', { kind: 'event', sev: 'false', tpl: '... They say {Q} brought it over the hills. / They say the trader brought it. / They say it came off {D} when {P} buried them. / They say the river is bad below the graves. / They say it was the meat. / They say {Q} has the evil eye. / They say nobody knows where it came from.', claim: 'the village\'s guess is said as theirs ("They say") and what it rests on is so as it is said: {Q} came out of the wild at that village (or a trader stopped there) in the last 21 days; {P} buried {D} in the last 14 days; a grave of the village lies by the water and it has no well; meat that lay too long is in its store; {Q} lives there; "right" (by accident, or "they could see it") only when the guess is the true source, and "they could see it" only of one plainly sick with it as it was said' });
rule('water-why', { kind: 'why', sev: 'false', tpl: 'bring water · {Q} lay sick with {ill} and had had nothing to drink since this morning / bring water · {Q} lay sick with {ill}, with nobody at home free to bring her water / ... , and everyone at home was asleep / ... , with no roof of her own and nobody to bring her water / get up to fetch water · I was parched', claim: 'whom water is brought to lies abed, sick with the illness named and thirsty (under 0.35) as it is weighed; "nothing to drink since ..." is said only by one who shares their roof and saw that last drink (awake under the same roof, or out of doors close by), and says when it was as the calendar says it (before sunrise last night, the morning to noon, the afternoon to sunset, then the evening); "nobody at home free to bring her water" only when they have a roof and no one of their house is awake, well, big enough, in the village, empty-handed and free; "everyone at home was asleep" only when they have a roof, others live under it, and every one of those is asleep; "no roof of her own" only when they have none; "her", "his" or "him" as they are; the one bringing it is awake and well; "get up to fetch water" only by one sick and parched (thirst under 0.12)' });
rule('water-said', { kind: 'mind', sev: 'false', tpl: 'Fetching water for {Q}. / Giving {Q} water. / Brought {Q} water. / {H} brought me water. / Parched. Getting up to drink from the jar.', claim: 'one fetching water for {Q} has that plan, for {Q}; giving or having brought {Q} water, they are at {Q}\'s side (the same building, or within 2.5 m out of doors) and {Q} lives; "{H} brought me water." is written as {H} gives it, at my side, and is what is kept of who last brought it; "Parched." only while thirst is under 0.12 and sick' });
rule('abed-why', { kind: 'why', sev: 'false', tpl: 'lie abed · I was sick with {ill} / sleep · I was worn out / Lying abed: {ing}, day N. / Sick with {ill}. Going home to lie abed.', claim: 'a sleep chosen while the sickness weighs most reads "lie abed" and names the illness the person has (never "I am worn out"); "lie abed" only when they are sick and it weighs most; "Lying abed: ..." while they lie abed, naming the illness they have and its day (d + 1)' });
// (the words of each setting, after the name of the one who fell ill: the line must name the setting it took in)
const SET_RE = { bed: /^shared a bed with /, house: /^slept (?:a night|\d+ nights) under the same roof as /, indoors: /^was indoors with /, fire: /^sat by the fire with /, feast: /^sat close to .* at the feast\.$/, telling: /^sat beside .* at a telling\.$/,
  work: /^worked side by side with /, play: /^played with /, tend: /^tended /, tendedby: /^was tended by /, talk: /^stopped to talk with /, near: /^(?:was near .* on \d+ days\.$|passed close by )/ };

// Rules retired, with the reason (named in the report so a reader knows they were not just dropped):
const RETIRED = {
  'with-the-others': 'no plan says "Going to sit by the fire with the others." any more: the fire is gone to with "Going to sit by the fire." and, once there, a company line naming who is there, read by fire-names, fire-all and place-agree',
  'with-the-others-said': 'the same line, when thought: no plan thinks it any more',
  'sitting-with-others': 'no plan says "Nothing pressing. Sitting by the fire with the others." any more: the line on arriving is the company line, read by fire-names, fire-all and place-agree',
};

// ---- counting ----------------------------------------------------------------------------------------------------------
// (build 48) the record that lasts: a year's record, as it is sealed (lore.js seal), against that year's own lines
rule('annal-name', { kind: 'event', sev: 'false', tpl: '(the Annals) Year {Y}: the year {V} was founded / the year the star fell / the raiding year / the year {A} and {B} went to war / the year of {illness} / the hungry year / the cold year / the year of mourning / the year of weddings / the year of many births / the year of quarrels / the building year (the second ..., the third ...) / a quiet year / an ordinary year', claim: 'the name is so of that year\'s lines: founded, a founding line for each village named and no other; raised (build 65), a standing line of the first work the settlement named raised; the star, a star fell (the stars: more than one); raiding, 12 raids or more; went to war, a war line between those two; of {illness}, 2 or more died of it (as the dead\'s own records say); hungry, 2 or more died of hunger or a village went hungry 3 times or more; cold, 2 or more died of the cold; mourning, 6 deaths or more; weddings, 3 or more; many births, 6 or more; quarrels, 40 fights or more outside a war; building, 6 buildings finished or more; quiet, none of those, no more than 2 died, no raid and no hunger; ordinary, none of those; "the second" exactly when one earlier year had the same name (and so on)' });
rule('annal-says', { kind: 'event', sev: 'false', tpl: '(the Annals, under a year) 484 raids on a neighbour\'s store; Emberwick and Millwick went to war. 3 children were born and one died.', claim: 'every count the record keeps of the year, and every number its sentence states, is a count of that year\'s lines (births, deaths and what they died of, weddings, raids, hungers, fights outside a war, buildings finished, stars, wars, foundings)' });
rule('annal-stories', { kind: 'event', sev: 'false', tpl: '(the Annals, a year opened) its stories, in words', claim: 'the stories kept for a year are the Chronicle\'s own stories of that year as it tells them when the year is sealed, at most eight, the most worth first' });
const blank = () => ({ shown: 0, bad: 0, events: 0, badEvents: 0, visible: 0, subs: {}, ex: [] });
const KINDS = () => ({ say: 0, why: 0, mind: 0, card: 0, scene: 0, event: 0 });
const TOT = { runs: [], samples: 0, awake: 0, anyBad: 0, anyHard: 0, byKind: KINDS(), play: { looks: 0, named: 0, co: 0, coNamed: 0 }, rules: Object.fromEntries(Object.keys(RULES).map((k) => [k, blank()])) };
const SEASON = ['spring', 'summer', 'autumn', 'winter'];
// rules the selftest also tries on scenes it stages (a festival with guests; the fire, a call, a game, a row, an incident)
const STAGED = new Set(['guest-hour', 'why-everyone-there', 'why-gather-fire', 'gather-fire-said', 'fire-keep-said', 'witness-awake', 'word-seen', 'place-agree', 'fire-all', 'sun-up', 'call-asleep', 'wet-sit', 'wet-claim', 'wet-said', 'indoors-line', 'door-near', 'gift-need', 'begun-tale', 'went-off', 'quiet-door', 'door-company', 'door-seen', 'play-waiting',
  'not-home-in-sight', 'waiting-in-sight', 'call-in-sight', 'call-end', 'good-talk-real', 'blows-said', 'word-near', 'play-solo-false', 'play-solo-said', 'woodpile-low', 'cold-line', 'cold-fire-out', 'grave-grief', 'row-names', 'row-all', 'coming-home', 'coming-home-said', 'play-apart',
  'war-begun', 'war-ended', 'war-raid', 'war-why', 'blame-held', 'court-note', 'court-begun', 'court-ended', 'wed-courted', 'court-why', 'annal-name', 'annal-says', 'annal-stories']);
const looksAt = (id) => ['say', 'card', 'scene'].includes(RULES[id].kind);       // counted per look, not per thing written or done

const kept = (seed, warm) => path.join(CACHE, `s${seed}_w${warm}_${SIMHASH}.save`);
function warmWorld(seed, warm) {
  if (!warm) return createSim({ seed });
  const file = kept(seed, warm);
  if (!fs.existsSync(file)) {
    // start from the longest-lived copy of this world already kept (same seed, same sim), or from nothing: the same
    // world either way, since a world unfolds the same however it is stepped and a save picks up exactly where it was
    let from = 0; const re = new RegExp(`^s${seed}_w(\\d+)_${SIMHASH}\\.save$`);
    for (const f of fs.existsSync(CACHE) ? fs.readdirSync(CACHE) : []) { const m = f.match(re); if (m && +m[1] < warm && +m[1] > from) from = +m[1]; }
    const t0 = Date.now(), w = from ? createSim({ state: fs.readFileSync(kept(seed, from), 'utf8') }) : createSim({ seed });
    for (let d = from; d < warm; d += 30) w.stepMs(Math.min(30, warm - d) * 24 * MS);
    fs.mkdirSync(CACHE, { recursive: true }); const tmp = `${file}.${process.pid}`; fs.writeFileSync(tmp, w.save()); fs.renameSync(tmp, file);
    say(`  seed ${seed}: lived ${warm - from} days unwatched${from ? ` on from day ${from}` : ''} in ${((Date.now() - t0) / 1000).toFixed(0)} s (kept in ${path.relative(process.cwd(), file)})`);
  }
  return createSim({ state: fs.readFileSync(file, 'utf8') });              // the same world a later run will load
}

// The checker, watching one world: its people hooked and the deeds it watches wrapped (unless hooks is false), as a run of
// this program does. Returns the run's counts (run: each rule's looks, breaches and examples), look() (a look at everyone,
// as a watcher would see their cards: call it every few minutes of the world's time), and the parts the selftest and the
// staged scenes use (witness, whoWasAbout and incident: an incident's entries read against who was about just before it,
// and a falling star kept for its finder's entry, read when they get there).
function watch(w, { seed = 0, days = 0, hooks = true, warm = 0, stage = 0 } = {}) {
  // (build 67: C is the world's inner calls, made anew when the land grows, sim.js createSim: see rewatch at the end)
  const S = w.S, wades54 = new Map(); let C = w.C;
  const run = { seed, warm, days, stage, from: S.t, samples: 0, awake: 0, anyBad: 0, anyHard: 0, byKind: KINDS(), play: { looks: 0, named: 0, co: 0, coNamed: 0 }, rules: Object.fromEntries(Object.keys(RULES).map((k) => [k, blank()])), errors: [] };
  // (build 67: what the checker listens with, kept to be given to the world's inner calls again when they are made anew)
  let pre72 = null, wrapAm72 = null;
  const heard67 = [], listen67 = (name, fn) => { heard67.push([name, fn]); C[name].push(fn); };
  const clock = (t) => `${String(Math.floor(t % 24)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`;
  const when = () => { const t = S.t, d = Math.floor(t / 24); return `day ${d} ${clock(t)} (${SEASON[Math.floor((d % 365) / 91.25)]})`; };
  const who = (p) => `${p.name} ${p.family} (${p.age < 1 ? 'baby' : Math.floor(p.age) + 'y'}, #${p.id})`;
  const at = (o) => { const q = w.pos(o, [0, 0, -1]); return [q[0], q[1]]; };
  const dist = (a, b) => { const p = Array.isArray(a) ? a : at(a), q = Array.isArray(b) ? b : at(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const cheb = (a, b) => { const p = at(a), q = at(b); return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])); };
  const vil = (p) => S.villages.find((v) => v.id === p.village);
  const hearth = (v) => [v.x + 0.5, v.z + 0.5];
  // (a child calls its own mother and father "Mother" and "Father": read so, as the one speaking means it)
  const named = (name, p) => {
    if (p && p.age < ADULT && (name === 'Mother' || name === 'Father')) { const id = name === 'Mother' ? p.mother : p.father; return S.people.find((q) => !q.gone && q.id === id) || null; }
    const all = S.people.filter((q) => !q.gone && q.name === name); return all.find((q) => q.village === p.village) || all[0] || null;
  };
  // how one speaking names another (a child's "Mother"), and whether a line of theirs names them so
  const callsBy = (sp, q) => (sp.age < ADULT && q.id === sp.mother ? 'Mother' : sp.age < ADULT && q.id === sp.father ? 'Father' : q.name);
  const saysName = (sp, q, text = sp.say) => !!text && (text.includes(q.name) || text.includes(callsBy(sp, q)));
  const stepOf = (q) => q.task && q.task.steps[q.task.i];
  const phase = (q) => { if (q.asleep) return 'sleep'; const st = stepOf(q); if (!st) return 'none'; if (q.leg || st[0] === 'go') return 'go'; return st[0]; };
  const goal = (q) => { const t = q.task; if (!t) return null; for (let i = t.i; i < t.steps.length; i++) if (t.steps[i][0] === 'go') return [t.steps[i][1], t.steps[i][2]]; return null; };
  const firstGoal = (q) => { const t = q.task; if (!t) return null; const g = t.steps.find((s) => s[0] === 'go'); return g ? [g[1], g[2]] : null; };
  const f1 = (x) => (Math.round(x * 10) / 10).toString();
  const doingOf = (q) => q.gone ? 'dead' : q.asleep ? 'asleep' : q.in ? 'indoors' : `${q.leg ? (q.act === 'run' ? 'running' : 'walking') : q.act}${q.task ? `, task ${q.task.k}` : ''}`;
  const brief = (q, from) => `${q.name}: ${from ? f1(dist(from, q)) + ' m away, ' : ''}${doingOf(q)}${q.say ? `, says "${q.say.length > 70 ? q.say.slice(0, 67) + '...' : q.say}"` : ''}`;
  const listOf = (s) => s.split(/, | and /).map((x) => x.trim()).filter(Boolean);                       // "A, B and C" -> [A, B, C]
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const wordNum = (w) => { w = w.toLowerCase(); const k = WORDS.indexOf(w); if (k >= 0) return k; const m = w.match(/^([a-z]+)(?:-([a-z]+))?$/); const t = m ? TENS.indexOf(m[1]) : -1; if (t >= 2) { const u = m[2] ? WORDS.indexOf(m[2]) : 0; if (u >= 0 && u < 10) return t * 10 + u; } return w === 'a hundred' ? 100 : /^\d+$/.test(w) ? +w : -1; };   // "twenty-one" -> 21
  const count = (s) => { const m = s.match(/^(\S+) others?$/); if (!m) return -1; return wordNum(m[1]); };   // "3 others" -> 3, a name -> -1
  // A need as it is this instant, worked out on a copy: the sim's own settle() would change the world.
  const needNow = (p) => {
    const n = { ...p.need }, dt = (S.ms - p.nt) / MS; if (dt <= 0 || p.age < WALKS) return n;
    const v = vil(p), temp = S.weather.temp, rate = (p.asleep ? 0.6 : 1) / (p.age < ADULT ? 22 : 19), sip = (p.asleep ? 0.45 : 1) * (temp > 22 ? 1.4 : 1) / 7.5;
    n.food = Math.max(0, n.food - dt * rate); n.thirst = Math.max(0, n.thirst - dt * sip);
    if (p.asleep) n.rest = Math.min(1, n.rest + dt / 7.5); else { n.rest = Math.max(0, n.rest - dt / 17); n.social = Math.max(0, n.social - dt / 45); }
    const [x, z] = at(p), byFire = v && v.fuel > 0 && Math.abs(x - v.x - 0.5) < 4.5 && Math.abs(z - v.z - 0.5) < 4.5;
    if (p.in || byFire) n.warm = Math.min(1, n.warm + dt * 0.6);
    else if (temp < 12) n.warm = Math.max(0, n.warm - dt * (12 - temp) / 70 * (p.coat > 0 ? 0.4 : 1) * (S.weather.kind === 'clear' ? 1 : 1.5) * (p.asleep ? 1.3 : 1));
    else n.warm = Math.min(1, n.warm + dt * 0.3);
    return n;
  };
  // (hurt: in a bad way, as the sim's healers see it: a fever past 0.3, or a wound past 0.35)
  const hurtOf = (p) => (!!p.sick && p.sick.sev > 0.3) || p.wounds.some((x) => x.sev > 0.35);
  const pressing = (n, p = null) => [n.food < 0.2 ? `food ${f1(n.food)}` : '', n.thirst < 0.15 ? `water ${f1(n.thirst)}` : '', n.warm < 0.25 ? `warmth ${f1(n.warm)}` : '', p && hurtOf(p) ? 'hurt' : ''].filter(Boolean);
  // Who is at a village's fire: awake, out of doors, within 4.6 m of it and not just walking past.
  const atFire = (v, but, heading = false) => { const h = hearth(v); return S.people.filter((q) => q !== but && !q.gone && q.age >= WALKS && !q.in && !q.asleep && q.village === v.id && (() => { const g = q.leg ? goal(q) : null; if (dist(q, h) < 4.6) return !q.leg || (g && Math.hypot(g[0] - h[0], g[1] - h[1]) < 4.6); return heading && q.leg && g && Math.hypot(g[0] - h[0], g[1] - h[1]) < 4.6; })()); };

  // record one look (kind say/card/scene) or one event (mind/why/event)
  // up to six distinct incidents per rule and run (not the same person saying the same thing a look later)
  const example = (r, p, line, truth, sub) => { if (r.ex.length >= 6 || r.ex.some((e) => e.who === who(p) && e.line === line)) return; r.ex.push({ seed, when: when(), who: who(p), line, truth, sub }); };
  const shown = (id) => { run.rules[id].shown++; };
  const bad = (id, p, line, truth, sub = '') => { const r = run.rules[id]; r.bad++; r.subs[sub] = (r.subs[sub] || 0) + 1; example(r, p, line, truth, sub); };
  const flagged = new WeakMap();                                                       // mind entry or why list -> [rule ids]
  const event = (id, p, line, res, obj) => { const r = run.rules[id]; r.events++; if (!res) return; const [sub, truth] = res; r.badEvents++; r.subs[sub] = (r.subs[sub] || 0) + 1; example(r, p, line, truth, sub); if (obj) { const l = flagged.get(obj) || []; if (!l.includes(id)) l.push(id); flagged.set(obj, l); } };

  // ---- the claims ----
  const playing = (q) => q.task && q.task.k === 'play';
  // how long a game has left for somebody in it (ms): what is left of the go they are at, and the goes after it
  const playLeftOf = (q) => { const t = q.task; if (!t) return 0; let ms = 0; for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] === 'do') ms += i === t.i && t.t1 ? Math.max(0, t.t1 - S.ms) : Math.round(st[1] * 1000); } return ms; };
  // (a sick person's line: lying abed, or on the way home to; see abed-why)
  const RE_ABED = /^(?:Lying abed: (.+), day (\d+)|Sick with (.+)\. Going home to lie abed)\.$/;
  // (the sick given water: THIRSTY and PARCHED as sick.js and sim.js have them; see water-why, water-said)
  const THIRSTY = 0.35, PARCHED = 0.12, BUSYW = new Set(['flee', 'fight', 'raid', 'douse', 'trade', 'found', 'settle', 'bringwater']);
  const RE_WATER_WHY = /^(\S+) (?:lies|lay) sick with (.+?)(?: and (?:has|had) had nothing to drink (since last night|since this morning|since this afternoon|since this evening|since yesterday|for days)| and (?:is|was) (thirsty)|, with nobody at home (?:free )?to bring (her|him) water|, with no roof of (her|his) own and nobody to bring (her|him) water|, and everyone at home (?:is|was) (asleep))$/;
  const RE_WATER_SAID = /^(?:Fetching water for (\S+)|Giving (\S+) water|Brought (\S+) water|(\S+) brought me water|(Parched)(?:, and the jar is empty)?\. Getting up to drink (?:from the jar|at the water))\.$/;
  // (build 41) in out of the storm: what they said they saw, and where and when; a roof set alight; a household leaving
  const RE_SHEL = /^(?:Saw the storm gather (.+) at (\d\d:\d\d)|Saw lightning come down (.+) at (\d\d:\d\d)|The storm came on at (\d\d:\d\d)|Heard the thunder at (\d\d:\d\d)|Thunder\. In (.+) the doors are barred when it thunders)\. (Going in|Going in under the nearest roof|Nowhere to get in|Staying in)\.$/;
  const RE_SHEL_WHY = /^(?:I saw the storm gather (.+) at (\d\d:\d\d)|I saw lightning come down (.+) at (\d\d:\d\d)|the storm came on at (\d\d:\d\d)|I heard the thunder at (\d\d:\d\d)|it thundered, and in (.+) we bar the doors when it thunders)$/;
  const RE_ROOF = /^Lightning struck the roof over us at (\d\d:\d\d) and set it alight\. Getting out\.$/;
  const RE_MOVED = /^(?:Lightning has struck us (\S+) times in (one day|\S+ days)\. We are leaving (.+)|Leaving (.+) with my family)\.$/;
  // (build 42) blessings: the calmed coming out, the heron's warning, the sick eased
  const RE_CALM = /^(?:The storm broke up|The storm that was gathering faded) at (\d\d:\d\d)\. Coming out\.$/;
  const HARM42 = { 'a fire was burning near': 'fire', 'wolves were near': 'wolves', 'the storm was on us': 'storm-on', 'a storm was gathering': 'storm', 'the store was low': 'hunger' };
  const RE_WARN = /^A white heron circled over (.+?) at (\d\d:\d\d)(?:\. (Nobody can say what it meant)\.|: (a fire was burning near|wolves were near|the storm was on us|a storm was gathering|the store was low)\.(?: (Keeping watch|Going to fight it|Going in|Going in under the nearest roof|Nowhere to get in|Staying in|Gathering what there is|Nothing left to gather near)\.)?)$/;
  const RE_WARN_WHY = /^a white heron circled over (.+?) at (\d\d:\d\d), and (?:(nobody could say what harm it meant)|wolves were (\d+) m from (.+)|a fire was burning (\d+) m from (.+)|the store held (\d+) days' food|(a storm was gathering|the storm was on us))$/;
  const WARN_LABELS = new Set(['wonder at the heron', 'keep watch for the wolves', 'go and fight the fire', 'go in from the wolves', 'go in from the fire', 'gather food against hunger', 'heed the heron', 'go in before the storm', 'stay in before the storm']);
  const RE_EASED = /^(?:My (.+) eased at (\d\d:\d\d)\.( Sitting up\.)?|Saw (\S+)'s (.+) ease at (\d\d:\d\d)\.)$/;
  const warnSeen42 = new Map(), calmPre42 = { storm: false, m: 0, shel: new Set() }, eased42 = new Map();      // (`${person}:${event}` -> seen; as it stood before a calm; person -> [T, word] of their case eased)
  const SHEL_LABELS = new Set(['go in out of the storm', 'stay in out of the storm', 'go in out of the lightning', 'stay in out of the lightning', 'leave the valley', 'get out from under a burning roof']);
  const shelSeen = new Map(), roofWho = new Map(), shelInSeen = new Set(), barredSince = new Map(); let beliefId = -Infinity;                                     // `${person}:${event}:${how}` -> as it was when they were sent in; person -> the time the roof over them was lit
  const TALKED = /^(?:A good talk with|Words with|Had a good talk with|Had a word with|Had words with|.+ stopped to talk|.+ had (?:a word|words) with me|.+ and I did not see eye to eye)/;
  const PLAY_NEAR = 5;                                                                 // a playmate named is this close (CV games that spread out: their circle's radius + 2 m)
  const RE_PLAY = /^Playing with (.+?)( by \S+| on the green)?\.$/, RE_PLAYBY = /^Playing( by \S+)\.$/;
  const playNames = (text) => { const m = text && text.match(RE_PLAY); return m ? listOf(m[1]).filter((x) => count(x) < 0) : []; };
  const carerOf = (p, word) => word === 'Mother' ? S.people.find((q) => !q.gone && q.id === p.mother) : word === 'Father' ? S.people.find((q) => !q.gone && q.id === p.father) : named(word, p);
  function chkCarer(p, by) {
    if (!by || !/^ by /.test(by)) return null; const c = carerOf(p, by.slice(4));
    if (!c) return ['no-such-carer', `nobody called ${by.slice(4)} is alive`];
    if (c.in) return ['carer-indoors', brief(c, p)];
    return dist(p, c) > 8 ? ['carer-away', brief(c, p)] : null;
  }
  function chkPlay(p, m) {
    if (m.length === 2) return chkCarer(p, m[1]);                                     // "Playing by Mother."
    const ph = phase(p), g = ph === 'go' ? goal(p) : null;
    for (const name of listOf(m[1])) {
      if (count(name) >= 0) continue;
      const pal = named(name, p); if (!pal) return ['no-such-person', `nobody called ${name} is alive`];
      const d = dist(p, pal), gd = g ? Math.hypot(g[0] - at(pal)[0], g[1] - at(pal)[1]) : 0;
      if (ph === 'go' && g && gd > PLAY_NEAR) return ['running-elsewhere', `running to a spot ${f1(gd)} m from ${pal.name}; ${brief(pal, p)}`];
      if (ph !== 'go' && d > PLAY_NEAR) return [d > 20 ? 'far' : 'apart', brief(pal, p)];
      if (!playing(pal)) return ['partner-busy', brief(pal, p)];
    }
    return chkCarer(p, m[2]);
  }
  // (arrived at a game and standing at it: a child still running to their place may cross another game on the way)
  const atGame = (q) => !!q && !q.gone && !q.leg && !q.in && !q.io && !!q.task && q.task.k === 'play' && !!q.task.here && !!q.task.game;
  function chkPlayApart(p, m) {
    if (m.length === 2 || !atGame(p)) return null;
    let far = 0; for (const name of listOf(m[1])) { if (count(name) >= 0) continue; const pal = named(name, p); if (!pal || !atGame(pal)) return null; far = Math.max(far, dist(p, pal)); }
    if (!far) return null;
    for (const q of S.people) { if (q === p || !atGame(q) || q.task.game === p.task.game) continue; const d = dist(p, q); if (d < far) return ['other-game-nearer', `${brief(q, p)}, at another game, ${f1(d)} m from me; the farthest I name is ${f1(far)} m off`]; }
    return null;
  }
  function chkMutual(p, m) {
    if (m.length === 2) return null;
    for (const name of listOf(m[1])) { if (count(name) >= 0) continue; const pal = named(name, p); if (!pal) continue; if (!playNames(pal.say).includes(callsBy(pal, p))) return [playing(pal) ? 'plays-with-another' : 'not-playing', brief(pal, p)]; }
    return null;
  }
  // as the plan is made: each named one is playing or free, and the spot I am heading to is by them
  function playSaidAtPlan(p, m) {
    const g = firstGoal(p);
    for (const name of listOf(m[1])) {
      if (count(name) >= 0) continue;
      const pal = named(name, p); if (!pal) return ['no-such-person', name];
      if (g && Math.hypot(g[0] - at(pal)[0], g[1] - at(pal)[1]) > PLAY_NEAR) return ['not-heading-there', `heading to a spot ${f1(Math.hypot(g[0] - at(pal)[0], g[1] - at(pal)[1]))} m from ${pal.name}; ${brief(pal, p)}`];
      if (!playing(pal) && !(pal.task && ['idle', 'social'].includes(pal.task.k))) return ['partner-busy', brief(pal, p)];
    }
    return null;
  }
  // said later (on arrival, or as someone comes or goes): each named one is here and playing, now
  function playSaidNow(p, m) {
    for (const name of listOf(m[1])) {
      if (count(name) >= 0) continue;
      const pal = named(name, p); if (!pal) return ['no-such-person', name];
      const d = dist(p, pal); if (d > PLAY_NEAR) return [d > 20 ? 'far' : 'apart', brief(pal, p)];
      if (!playing(pal)) return ['partner-busy', brief(pal, p)];
    }
    return null;
  }
  function chkOthers(p) { const v = vil(p); if (!v) return null; const o = atFire(v, p, true); if (o.length >= 2) return null; return [o.length ? 'one-other' : 'nobody', o.length ? `only ${o[0].name} at the fire (${doingOf(o[0])})` : 'nobody else at the fire']; }
  function chkByFire(p) {
    if (p.far) {      // (build 60: out past the rim, the fire is the camp's: the scouts' last, or the logging camp's)
      const t = trip43(p.farT), c = t && t.camps && t.camps[t.camps.length - 1], cm = (S.far?.camps || []).find((x) => x.id === p.camp), d = c ? dist(p, [c[0], c[1]]) : cm ? dist(p, [cm.x, cm.z]) : 1e9;
      return d > 4.6 ? ['not-at-fire', `${p.name} was ${f1(d)} m from the camp's fire, ${doingOf(p)}`] : null;
    }
    const v = vil(p); if (!v) return null; const ph = phase(p);
    if (!(v.fuel > 0)) return ['fire-out', `the fire was out${S.weather.temp < 8 ? `, ${f1(S.weather.temp)} degrees` : ''}; ${p.name} ${ph === 'go' ? 'walking there' : doingOf(p)}`];
    if ((ph === 'do' || ph === 'sleep') && !p.in && dist(p, hearth(v)) > 4.6) return ['not-at-fire', `${p.name} was ${f1(dist(p, hearth(v)))} m from the fire, ${doingOf(p)}`];
    return null;
  }
  function chkCold(p) { const v = vil(p); if (v && !(v.fuel > 0)) return ['fire-out', 'the fire had gone out']; const n = needNow(p); if (phase(p) === 'do' && n.warm > 0.85) return ['warm-now', `warmth ${f1(n.warm)}, sitting by the fire ${p.task && p.task.t1 ? Math.round((S.ms - p.task.t0) / 60000) + ' min' : ''}`]; return null; }
  function chkColdOut(p) { const v = vil(p); return v && v.fuel > 0 ? ['fire-lit', `the fire was burning (fuel ${f1(v.fuel)})`] : null; }
  // who is really sitting at the fire: seated (no walk under way), awake, out of doors, within the ring of seats, and not
  // holding a place of another kind there; a seat at a house door inside that ring (3.6 m from the hearth: the first tent's
  // door seats are a metre from it) is a seat at the fire, as the sim reads it too
  const fireHeld = (q) => { const sp = q.task && q.task.spot; return !sp || /^(?:seat|tend|door):/.test(sp[0]); };
  const inRing = (q) => { const v = vil(q); if (!v) return false; const sp = q.task && q.task.spot, a = sp && sp.length > 3 && sp[0].startsWith('door:') ? [sp[2], sp[3]] : at(q); return dist(a, hearth(v)) < 3.6; };
  // (one stopped on their way past for a word, standing in the ring a moment, is not sitting there: their talk step is
  // marked so, ['do', secs, 'talk', 1], see talkStep in sim.js)
  const stoodTalking = (q) => { const t = q.task, st = t && t.steps[t.i]; return q.act === 'talk' && !!st && st[0] === 'do' && st[3] === 1; };
  const seatedAt = (v, but) => { const h = hearth(v); return S.people.filter((q) => q !== but && !q.gone && !q.in && !q.asleep && !q.leg && q.village === v.id && dist(q, h) < 3.6 && ['sit', 'warm', 'talk', 'eat', 'listen'].includes(q.act) && fireHeld(q) && (!(q.task && q.task.spot && q.task.spot[0].startsWith('door:')) || inRing(q)) && !stoodTalking(q)); };
  const holdsSeat = (v, but) => S.people.filter((q) => q !== but && !q.gone && q.task && ((q.task.seat && q.task.seat[0] === v.id) || (q.task.spot && q.task.spot[0] === `seat:${v.id}`)));
  const whyNot = (v, but) => { const s = seatedAt(v, but); return holdsSeat(v, but).filter((q) => !s.includes(q)).map((q) => `${q.name} (${doingOf(q)}, ${f1(dist(q, hearth(v)))} m)`).join(', '); };
  function chkSitting(p) {
    const v = vil(p); if (!v || phase(p) !== 'do') return null; const o = seatedAt(v, p); if (o.length >= 2) return null;
    return [o.length ? 'one-other' : 'nobody', `${o.length ? `only ${o[0].name} sitting` : 'nobody else sitting'}${whyNot(v, p) ? `; holding a seat but not sitting: ${whyNot(v, p)}` : ''}`];
  }
  // "Sitting by the fire with A, B and 3 others.": every name seated at the fire now, enough seated for the count, and me there
  // a gathering's fire, as weighed ("the festival is about to begin and the fire is out") and as said ("The festival is on,
// and the fire will not last it. Seeing to it."): [, kind, when, fire]
const RE_GFIRE = /^the (wedding|festival|feast) (?:is|was) (about to begin|on) and the fire ((?:is|was) out|(?:will|would) not last it)$/;
const RE_GFIRESAID = /^The (wedding|festival|feast) is (about to begin|on), and the fire (is out|will not last it)\. Seeing to it\.$/;
const RE_FIRENAMES = /(?:by the fire|at the fire|at the hearth) with (?!the others\b)(.+?)\.$/;
  function chkFireNames(p, m) {
    const v = vil(p); if (!v) return null; const seated = seatedAt(v, p), items = listOf(m[1]); let names = 0, more = 0;
    if (p.leg || dist(p, hearth(v)) > 4.6) return ['me-not-there', `${p.name} was ${f1(dist(p, hearth(v)))} m from the fire, ${doingOf(p)}`];
    for (const it of items) {
      const k = count(it); if (k >= 0) { more += k; continue; }
      const q = named(it, p); names++; if (!q) return ['no-such-person', `nobody called ${it} is alive`];
      if (!seated.includes(q)) { const sp = q.task && q.task.spot; return sp && !fireHeld(q) && dist(q, hearth(v)) < 3.6 ? ['holds-a-place-elsewhere', `${brief(q, p)}; holds a place at ${sp[0]}`] : ['not-seated', `${brief(q, p)}; seated: ${seated.map((x) => x.name).join(', ') || 'nobody'}`]; }
    }
    return seated.length < names + more ? ['fewer-than-said', `${seated.length} seated (${seated.map((x) => x.name).join(', ') || 'nobody'})`] : null;
  }
  // "Sitting by the fire." / "Eating by the fire with A and 3 others.": everyone seated at the fire beside me is named or counted
  const RE_FIRELINE = /^(?:Sitting|Eating) (?:by the fire|at the hearth)(?: with (?!the others\b)(.+?))?\.$/;
  function chkFireAll(p, m) {
    const v = vil(p); if (!v || phase(p) !== 'do' || p.leg || dist(p, hearth(v)) >= 3.6) return null;
    const there = seatedAt(v, p).filter((q) => q.age >= WALKS && !q.io); if (!there.length) return null;
    const said = m[1] ? listOf(m[1]).reduce((n, it) => n + (count(it) >= 0 ? count(it) : 1), 0) : 0;
    return said < there.length ? [said ? 'left-out' : 'alone-said', `${there.length} seated at the fire with me: ${there.slice(0, 6).map((x) => `${x.name} "${x.say}"`).join('; ')}`] : null;
  }
  // Where a line puts its own speaker: the fire, a door, a row (the green, the water, the well...), or nowhere in particular
  // (a talk, a tale, a meal taken from the pot: said of what they are doing, wherever it is)
  const placeOfLine = (text) => {
    if (!text) return null;
    if (/^(?:Sitting|Eating) (?:by|near) the (?:fire|hearth)\b|^(?:Sitting|Eating) at the hearth\b|^Warming my hands at the fire\.$/.test(text)) return 'fire';
    if (RE_DOOR.test(text)) return 'door';
    const r = text.match(RE_ROW); if (r) return `row:${ROWKIND[r[1]]}`;
    return null;
  };
  // "Sitting by the fire with A.": A's own line says A is at the fire too (or says what A is doing there); and one seated
  // inside the ring round a fire whose own line says they sit at a door, while others sit at that fire counting them
  function chkPlaceAgree(p, text) {
    const mine = placeOfLine(text); if (!mine) return null;
    if (mine === 'door' && phase(p) === 'do' && !p.leg && inRing(p)) { const v = vil(p), o = v ? seatedAt(v, p).filter((q) => q.age >= WALKS) : []; if (o.length) return ['door-at-the-fire', `${p.name} sits ${f1(dist(p, hearth(v)))} m from the hearth, inside the ring round the fire, with ${o.length} seated there (${o.slice(0, 3).map((q) => `${q.name} "${q.say}"`).join('; ')})`]; }
    const m = mine === 'fire' ? text.match(RE_FIRENAMES) : mine === 'door' ? text.match(RE_DOOR) : text.match(RE_ROW), list = m && (mine === 'fire' ? m[1] : m[2]);
    if (!list) return null;
    for (const it of listOf(list)) {
      if (count(it) >= 0) continue; const q = named(it, p); if (!q) continue;
      const theirs = placeOfLine(q.say); if (theirs && theirs !== mine) return ['disagree', `my line puts ${q.name} ${mine === 'fire' ? 'at the fire' : mine === 'door' ? 'at the door' : 'in the row'}; ${brief(q, p)}`];
    }
    return null;
  }
  // "Sitting at my door with A, B and 2 others." / "Sitting at Dugar's door with Dugar and Coka.": who sits at that door with me
  const doorKeyOf = (q, pre = 'door:') => { const s = q.task && q.task.spot; return s && s[0].startsWith(pre) ? s[0] : null; };
  // (in a row, only those at the same thing: the company step their plan went through, 'sun' or 'water')
  const companyStep = (q) => { const t = q.task; if (!t) return ''; for (let i = Math.min(t.i, t.steps.length - 1); i >= 0; i--) { const s = t.steps[i]; if (s[0] === 'fx' && s[1] === 'company') return s[2]; } return ''; };
  // (beside me at the same thing, whatever place each holds: pre 'row:<kind>', the arrival step their plan went through)
  const atRowWith = (p, kind) => S.people.filter((q) => q !== p && !q.gone && !q.leg && !q.in && !q.io && stepOf(q) && stepOf(q)[0] === 'do' && dist(p, q) < 3.4 && companyStep(q) === kind);
  const atDoorWith = (p, pre = 'door:') => { if (pre.startsWith('row:')) return atRowWith(p, pre.slice(4)); const k = doorKeyOf(p, pre); if (!k) return []; const kind = pre === 'door:' ? null : companyStep(p); return S.people.filter((q) => q !== p && !q.gone && !q.leg && !q.in && !q.io && doorKeyOf(q, pre) === k && stepOf(q) && stepOf(q)[0] === 'do' && dist(p, q) < 3.4 && (!kind || companyStep(q) === kind) && (pre !== 'door:' || !inRing(q))); };      // (one at a door place inside the ring round the fire is at the fire)
  const RE_DOOR = /^Sitting at (?:my|(\S+)'s|a friend's) (?:own )?door(?: with (.+?))?(?:, near the (?:fire|hearth))?\.$/;      // (near the fire: see door-near)
  function chkDoorNames(p, m, pre = 'door:') {
    if (!m[2]) return null; const there = atDoorWith(p, pre); let names = 0, more = 0;
    for (const it of listOf(m[2])) {
      const k = count(it); if (k >= 0) { more += k; continue; }
      const q = named(it, p); names++; if (!q) return ['no-such-person', `nobody called ${it} is alive`];
      if (!there.includes(q)) return [pre.startsWith('row:') ? (companyStep(q) === pre.slice(4) ? 'not-beside' : 'not-at-this') : doorKeyOf(q, pre) === doorKeyOf(p, pre) ? 'not-beside' : 'not-at-this-door', `${brief(q, p)}${q.task && q.task.spot ? ` (holds ${q.task.spot[0]})` : ''}`];
    }
    return there.length < names + more ? ['fewer-than-said', `${there.length} ${pre === 'door:' ? 'at the door' : 'in the row'} with me (${there.map((x) => x.name).join(', ') || 'nobody'})`] : null;
  }
  function chkDoorAll(p, m, pre = 'door:') {
    if (phase(p) !== 'do') return null; const there = atDoorWith(p, pre); if (!there.length) return null;
    const items = m[2] ? listOf(m[2]) : [], said = items.reduce((n, it) => n + (count(it) >= 0 ? count(it) : 1), 0);
    return said < there.length ? ['left-out', `${there.length} ${pre === 'door:' ? 'at the door' : 'in the row'} with me: ${there.map((x) => `${x.name} "${x.say}"`).join('; ')}`] : null;
  }
  // "Lying in the grass at the edge of the green with A and B." / "Sitting by the water with A." / "Passing the time at the well
  // with A.": read as a door is, those beside me being whoever is at the same thing within 3.4 m, whatever place they hold
  // (one in the row, or one beside a friend gone over to: by:<id>). (m[2]: the names)
  const ROWKIND = { 'Lying in the grass at the edge of the green': 'sun', 'Sitting by the water': 'water', 'Passing the time at the well': 'well', 'Looking over the corn': 'crops', 'Seeing what is left in the store': 'store', 'Standing at the edge of the wood': 'wood' };
  const RE_ROW = new RegExp(`^(${Object.keys(ROWKIND).join('|')})(?: with (.+?))?\\.$`);
  const rowPre = (m) => `row:${ROWKIND[m[1]]}`;
  function chkTalking(p, m) {
    const q = named(m[2], p); if (!q) return ['no-such-person', `nobody called ${m[2]} is alive`];
    if (dist(p, q) > 4.7) return ['partner-gone', brief(q, p)];
    return q.act === 'talk' || q.act === 'fight' || saysName(q, p) ? null : ['partner-not-at-it', brief(q, p)];
  }
  // "Waiting for Ivo to play.": each named is in my game, still on the way over, and close
  function chkPlayWaiting(p, m) {
    if (!playing(p)) return ['not-playing', doingOf(p)];
    for (const name of listOf(m[1])) { const q = named(name, p); if (!q) return ['no-such-person', name]; if (!playing(q) || q.task.game !== p.task.game) return ['not-in-my-game', brief(q, p)]; if (q.task.here) return ['already-there', brief(q, p)]; if (dist(p, q) > 10) return ['far', brief(q, p)]; }
    return null;
  }
  // "Going over by Mother to play on." / "... by the fire ...": a game moving over, and where I am going is by them
  function chkPlayMoving(p, m) {
    if (!playing(p)) return ['not-playing', doingOf(p)]; const g = goal(p); if (!g) return ['not-going', doingOf(p)];
    if (m[1] === 'the fire' || m[1] === 'the hearth') { const v = vil(p), f = v && [v.x + 0.5, v.z + 2]; return !f ? null : Math.hypot(g[0] - f[0], g[1] - f[1]) >= 7.5 ? ['not-by-the-fire', `going to (${f1(g[0])}, ${f1(g[1])})`] : dist(g, hearth(v)) < 3.6 ? ['in-the-fire', `going to (${f1(g[0])}, ${f1(g[1])}), ${f1(dist(g, hearth(v)))} m from the hearth`] : null; }
    const c = m[1] === 'Mother' ? S.people.find((x) => x.id === p.mother && !x.gone) : m[1] === 'Father' ? S.people.find((x) => x.id === p.father && !x.gone) : named(m[1], p);
    if (!c) return ['no-such-person', m[1]];
    return dist(g, c) < 8 ? null : ['carer-elsewhere', `${brief(c, p)}; I am going to (${f1(g[0])}, ${f1(g[1])}), ${f1(dist(g, c))} m from them`];
  }
  function chkPressing(p) { const n = needNow(p), x = pressing(n, p); return x.length ? ['need', x.join(', ')] : null; }
  function chkSun(p) { const c = w.sun(), wt = S.weather; if (c.h >= c.down || c.h < c.up) return ['dark', `the sun was down (${f1(c.h)} h, sunrise ${f1(c.up)}, sunset ${f1(c.down)})`]; if (wt.kind !== 'clear') return ['weather', `the weather was ${wt.kind}`]; if (wt.temp < 11) return ['cool', `${f1(wt.temp)} degrees`]; return null; }
  // a line that says I am on my way, while I am already doing what I went for
  const RE_GOING = /(?:^|[.!?] )(?:Going (?:over to|to|home|indoors)|Walking (?:down |out )?to|Running (?:to|for))\b/;
  // (asleep at the end of a plan that took them to bed is there too: "Going home to sleep" is over)
  function chkGoing(p) {
    const st = stepOf(p); if (!st || (st[0] !== 'do' && st[0] !== 'sleep') || p.leg || p.io) return null;
    const failed = p.task.k === 'idle' && p.task.steps.length === 1;
    return [st[0] === 'sleep' ? 'asleep' : failed ? 'after-a-failed-plan' : 'already-there', `${p.name} was ${doingOf(p)}, at step ${p.task.i + 1} of ${p.task.steps.length} (${st[0] === 'sleep' ? 'asleep' : `${st[2] || 'work'} for ${Math.round(st[1])} s`})`];
  }
  function tellerOf(p, name) {
    const t = named(name, p); if (!t) return ['no-such-person', `nobody called ${name} is alive`];
    const v = vil(t), tg = v && v.telling, st = stepOf(t), now = t.task && t.task.k === 'tell' && tg && tg.by === t.id && tg.until > S.t && st && st[0] === 'do';
    if (!now && tg && tg.by === t.id && tg.until <= S.t && S.t - tg.until < 60 / 3600) return ['just-ended', `the tale ended ${Math.round((S.t - tg.until) * 3600)} s ago; ${brief(t, p)}`];
    if (!now) return ['not-telling', `${brief(t, p)}${tg && tg.by === t.id && tg.until > S.t ? ' (the village still thinks a tale is being told)' : ''}`];
    if (phase(p) === 'do' && dist(p, t) > 9) return ['far', brief(t, p)];
    return null;
  }
  function chkTeach(p, m) { const t = named(m[1], p); if (!t) return ['no-such-person', `nobody called ${m[1]} is alive`]; if (!(t.task && t.task.k === 'teach')) return ['not-teaching', brief(t, p)]; if (phase(p) === 'do' && dist(p, t) > 12) return ['far', brief(t, p)]; return null; }
  function chkQuote(p) { const v = vil(p), tg = v && v.telling; return p.task && p.task.k === 'tell' && tg && tg.by === p.id && tg.until > S.t ? null : ['not-telling', doingOf(p)]; }
  // store claims: [regex, test(stock-like, pop, village) -> claim holds?, words, past]. A claim in the past tense ("the woodpile
  // was down to 6 when I looked this morning") is about the sighting it was made from: checked when it is said or weighed
  // (store-claim-said, why-store) against what the person had seen then, and its time word by ago-true and looked-self;
  // once true it stays true, so the line is not checked again at every look.
  const STORE = [
    [/the water jar was dry\b/, (s) => s.water < 1, 'water', 1], [/the water jar was nearly dry\b/, (s) => s.water < 2, 'water', 1], [/the water jar was low\b/, (s, pop, v) => s.water < Math.max(8, v.pop), 'water', 1],
    [/the woodpile was down to (\d+)/, (s, pop, v, m) => Math.floor(s.wood) === +m[1], 'wood', 1], [/the woodpile was at (\d+)/, (s, pop, v, m) => Math.floor(s.wood) === +m[1], 'wood', 1],
    [/there was not a fortnight's food in the store/, (s, pop) => s.food / (pop * 3.05) < 12, 'food', 1], [/the store was thinner than I like/, (s, pop) => { const d = s.food / (pop * 3.05); return d >= 12 && d < 60; }, 'food', 1],
    [/the pot was empty\b/, (s) => s.stew < 1, 'stew', 1], [/the pot was nearly empty\b/, (s, pop, v) => s.stew < v.pop * 0.8, 'stew', 1],
    [/the store was well stocked\b/, (s, pop) => s.food / (pop * 3.05) >= 60, 'food', 1],      // ("there is a winter to lay in for, though the store was well stocked when I looked")
    [/the water jar is dry/, (s) => s.water < 2, 'water'], [/the water jar is low/, (s, pop, v) => s.water < Math.max(8, v.pop), 'water'],
    [/the woodpile is (?:down to|at) (\d+)/, (s, pop, v, m) => Math.abs(Math.floor(s.wood) - +m[1]) <= 2, 'wood'],
    [/the store will not last the fortnight/, (s, pop) => s.food / (pop * 3.05) < 12, 'food'], [/the store is thinner than I like/, (s, pop) => { const d = s.food / (pop * 3.05); return d >= 12 && d < 60; }, 'food'],
    [/there is a winter to lay in for/, (s, pop) => s.food / (pop * 3.05) >= 60, 'food'],
    [/the pot is empty and people will be hungry/, (s) => s.stew < 1, 'stew'], [/the pot is nearly empty/, (s, pop, v) => s.stew < v.pop * 0.8, 'stew'],
  ];
  const eaters = (v) => Math.max(1, S.people.reduce((n, q) => n + (q.village === v.id && !q.gone && q.age >= WALKS ? 1 : 0), 0));
  function chkStore(p, text, onlyBelief = false) {
    const v = vil(p); if (!v) return null;
    for (const [re, holds, what, past] of STORE) {
      const m = text.match(re); if (!m) continue;
      if (past && !onlyBelief) return null;
      const pop = eaters(v), real = { ...v.stock, food: C.foodOf(v) }, seen = p.seen;
      const truth = `store has ${what} ${f1(real[what])}; ${p.name} last saw ${seen && seen.t > -1e8 ? `${what} ${seen[what]} ${f1(S.t - seen.t)} h ago` : 'nothing (never looked)'}`;
      if (!seen || seen.t < -1e8) return ['never-looked', truth];
      if (!holds(seen, pop, v, m)) return ['beyond-knowledge', truth];
      if (past) return null;
      if (S.t - seen.t > 24) return ['old-news', truth];
      if (!onlyBelief && !holds(real, pop, v, m)) return ['false-now', truth];
      return null;
    }
    return null;
  }
  // When a sighting of the store was made, said in words: the calendar of p.seen.t against now.
  const AGO = /\b(just now|an hour ago|this morning|earlier today|last night|since yesterday|yesterday|for days|a few days ago|a while ago)\b/;
  const STOREISH = /\b(jar|store|pot|woodpile|food|water|stew|bowl)\b/i;
  // (at: when the sighting the words were said from was made; by default the person's last sighting, as when they are written)
  function chkAgo(p, text, at = null) {
    const m = text.match(AGO); if (!m || !STOREISH.test(text)) return null;
    const seen = at == null ? p.seen : { t: at }, word = m[1];
    if (!seen || seen.t < -1e8) return ['never-looked', `"${word}", but ${p.name} has never seen the store`];
    const hrs = S.t - seen.t, dNow = Math.floor(S.t / 24), dSeen = Math.floor(seen.t / 24), hSeen = seen.t % 24, doy = dSeen % 365, up = sunrise(doy), down = sunset(doy);
    const dark = hSeen >= down - 0.5 || hSeen < up + 0.5, morningOf = hSeen >= 12 ? dSeen + 1 : dSeen, days = dNow - dSeen;
    const ok = { 'just now': hrs <= 1, 'an hour ago': hrs >= 0.4 && hrs <= 2.5, 'this morning': days === 0 && hSeen >= up - 1.5 && hSeen < 12, 'earlier today': days === 0,
      'last night': dark && morningOf === dNow, yesterday: days === 1, 'since yesterday': days === 1, 'for days': days >= 2, 'a few days ago': days >= 2 && days <= 6, 'a while ago': days >= 7 }[word];
    if (ok && hrs < 1 / 60 && word !== 'just now') return ['this-moment', `"${word}" at ${clock(S.t)}, of a look made ${Math.round(hrs * 3600)} s before`];
    return ok ? null : [days === 0 ? 'same-day' : days === 1 ? 'the-day-before' : 'days-before', `"${word}" at ${clock(S.t)} on day ${dNow}, of a look at ${clock(seen.t)} on day ${dSeen} (${f1(hrs)} h before)`];
  }
  // "when I looked" with no time word, of the store: the sim says it only of a look made as they chose or thought it (three
  // minutes at most) (repair round 3: no day word on a fresh look). So it is read too, by ago-true as it is written (the look
  // was this moment) and by ago-shown while on the card (the look was made as the choice was weighed, p.whyT); the reasons
  // that once said "when I looked earlier today" of such a look say this now, and are not lost to those two rules.
  const BARE = /when I (?:last )?looked\b/;
  const bareLook = (text) => BARE.test(text) && !AGO.test(text) && STOREISH.test(text);
  function chkBare(p, at, when) {
    if (at == null) return null; if (at < -1e8) return ['never-looked', `${p.name} has never seen the store`];
    const s = Math.round((when - at) * 3600); return s >= -60 && s <= 180 ? null : ['not-this-moment', `"when I looked" with no time word, of a look ${f1((when - at))} h before (${clock(at)} against ${clock(when)})`];
  }
  // A line or a reason with a time word stays on the card while S.t moves on: when it was written, the sighting it was
  // said from is kept (keyed by the words with the time word taken out, since the sim moves the time word on a day at
  // midnight), and the time word is checked against it at every look (ago-shown).
  const AGONORM = /\b(?:since this morning|since this afternoon|since this evening|since last night|since yesterday|for days|just now|an hour ago|this morning|earlier today|last night|yesterday|a few days ago|a while ago)\b/g;
  const agoKey = (s) => s.replace(AGONORM, '~'), saidFrom = new WeakMap();
  function keepSaid(p, text, seen = p.seen) { if (!seen || seen.t < -1e8 || !(AGO.test(text) || bareLook(text)) || !STOREISH.test(text)) return; (saidFrom.get(p) || saidFrom.set(p, new Map()).get(p)).set(agoKey(text), seen.t); }
  const saidAt = (p, text) => { const m = saidFrom.get(p), t = m && m.get(agoKey(text)); return t == null ? null : t; };
  // "when I (last) looked": a look of my own (see the `seen` setter in hook())
  const seenSrc = new WeakMap();                                                       // a p.seen object -> 'own' | 'told' | 'never' | 'before' (kept before we watched)
  function chkLooked(p, text, seen = p.seen) {
    if (!/when I (?:last )?looked\b/.test(text)) return null;
    const src = seen ? (seen.t < -1e8 ? 'never' : seenSrc.get(seen) || 'before') : 'never';
    if (src === 'never') return ['never-looked', `${p.name} has never seen the store`];
    if (src === 'told') return ['told-not-seen', `the last sighting (${f1(S.t - seen.t)} h ago) came from someone else in talk${seen.by != null && seen.by !== p.id ? ` (${S.people.find((q) => q.id === seen.by)?.name ?? '#' + seen.by})` : ''}`];
    return null;
  }
  // "Nobody had cooked.": the pot empty, and no pot cooked at this fire since sunrise (from what we have watched)
  const cookedAt = new Map();                                                           // village id -> S.t of the last pot cooked
  const cupAt = new Map(); let cupFor = null;                                           // (a cup drawn at the water: see the drawFor and giveWater wrappers)
  const talkedAt = new Map(), wordsSaid = [], seenAsleep = new Map(), lastIn = new Map(), giftDays = new Set();      // (word-seen, call-asleep, gift-need)
  // (each one's talk steps ended at these moments: all of them since a while before the last look, not only the last, since
  // a second talk between the same two can end before the first is read at the next look)
  const endedAt = (id, ms) => { const v = talkedAt.get(id); return Array.isArray(v) ? v.includes(ms) : v === ms; };
  const RE_TALKOF = /^(?:Had a good talk with (\S+?)|Had a word with (\S+?)(?: .+)?|Had words with (\S+?)(?: .+)?|(\S+) stopped to talk|(\S+) had (?:a word|words) with me(?: .+)?|(\S+) and I did not see eye to eye)\.$/;
  // (a starving village short of food: in famine, and short of ten days' eating at the next morning round and what it eats
  // until then, counting what others carry to it, 40 a trip not yet given; and, as it is taken, a giving village with 40 days' food left after it)
  function giftShort(v, u, but, taking) {
    if (!u.cond || !u.cond.famine) return ['no-famine', `${u.name} was not in famine`];
    let way = 0; for (const q of S.people) { const t = q.task; if (q === but || q.gone || !t || t.k !== 'gift') continue; const gi = t.steps.findIndex((x) => x[0] === 'fx' && x[1] === 'gift' && x[2] === u.id); if (gi < 0 || t.i > gi) continue; const ti = t.steps.findIndex((x) => x[0] === 'fx' && x[1] === 'takeFood'); way += q.carry && q.carry[0] === 'bread' ? q.carry[1] : t.i <= ti ? 40 : 0; }
    const want = (10 + (((29 - S.t % 24) % 24) || 24) / 24) * C.eaters(u) * 3.05, has = C.foodOf(u);      // (ten days at the next morning round, 05:00, and what is eaten until then)
    if (has + way >= want) return ['not-short', `${u.name} had ${Math.round(has)} food and ${way} on its way, against ${Math.round(want)} for ten days at the next round`];
    if (taking && (C.foodOf(v) - (but && but.carry && but.carry[0] === 'bread' ? 0 : 40)) / (C.eaters(v) * 3.05) <= 40 && !(but && but.carry)) return ['cannot-spare', `${v.name} had ${Math.round(C.foodOf(v))} food for ${C.eaters(v)}`];
    return null;
  }
  // (food given: renown only for a need still open as it came; one chronicle entry a day for the two villages)
  function giftJudge(p, v, u, open, rose, entries, day) {
    let res = rose && !open ? ['need-met', `${u.name} had enough, or enough on its way, before ${p.name}'s food came`] : null;
    for (let i = 0; i < entries; i++) { const k = `${v.id}_${u.id}_${day}`; if (giftDays.has(k)) res = res || ['second-entry', `a second chronicle entry for ${v.name} to ${u.name} on one day`]; giftDays.add(k); }
    event('gift-need', p, `${p.name} gives food to ${u.name}`, res, null);
  }
  // (a talk thought of as it ended: theirs ended in that moment too; read once the moment is over)
  function resolveWords() {
    for (const x of wordsSaid.splice(0)) {
      if (x.q.gone || x.p.gone) { event('word-seen', x.p, x.text, null, x.e); continue; }
      event('word-seen', x.p, x.text, endedAt(x.q.id, x.ms) || x.cut ? null : ['other-not-at-it', `${brief(x.q, x.p)}; their talk step did not end then`], x.e);
    }
  }
  const blows = new Map(), pairOf = (p, q) => `${Math.min(p.id, q.id)}_${Math.max(p.id, q.id)}`;      // pair -> S.ms they last came to blows in a talk
  function chkCooked(p) {
    const v = vil(p); if (!v) return null;
    if (v.stock.stew >= 1) return ['pot-has-stew', `the pot had ${Math.floor(v.stock.stew)} bowls in it`];
    const c = w.sun(), up = Math.floor(S.t / 24) * 24 + c.up - (c.h < c.up ? 24 : 0), t = cookedAt.get(v.id);
    return t != null && t >= up ? ['cooked-today', `a pot was cooked at ${clock(t)}, after sunrise (${clock(up)}), and eaten`] : null;
  }
  // "sleeping under canvas" only from someone who lives in a tent; the motive keeps its capital I
  function chkRoof(p, text, why = false) {
    const h = C.home(p);
    if (/sleeping under canvas/i.test(text) && !(h && h.kind === 'tent')) return [h ? `lives-in-a-${h.kind}` : 'no-home', h ? `${p.name} lives in a ${h.kind}` : `${p.name} has no home of their own`];
    return why && /^i /.test(text) ? ['lower-case-i', `the reason reads "${text}"`] : null;
  }
  // (build 41) sent in out of the storm. f: what the line says, parsed ({ how: 'gather' | 'bolt' | 'barred', seen, W, T, V,
  // tail }); checked against p.shel, the shelter on, the event it names and what was so as they were sent in (shelSeen)
  const hm41 = (t) => { const m = Math.floor((((t % 24) + 24) % 24) * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const COMPASS41 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const compass41 = (dx, dz) => COMPASS41[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
  const litB = (b) => S.fires.some((f) => f.x >= b.x && f.x < b.x + b.w && f.z >= b.z && f.z < b.z + b.d);
  const shelParse = (m) => (m[1] != null ? { how: 'gather', seen: 1, W: m[1], T: m[2] } : m[3] != null ? { how: 'bolt', seen: 1, W: m[3], T: m[4] } : m[5] != null ? { how: 'gather', seen: 0, T: m[5] }
    : m[6] != null ? { how: 'bolt', seen: 0, T: m[6] } : { how: 'barred', V: m[7] });
  // (where in the sky, in words, for a spot: a named place there; the village within 8 m of it; its field; which side of it)
  function whereRes(W, x, z) {
    const pl = C.placeAt ? C.placeAt(x, z) : null, vs = S.villages.filter((u) => u.pop > 0 && Math.hypot(u.x - x, u.z - z) < 45), u = vs.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    if (pl) return W === `over ${pl.name}` ? null : ['where', `it was over ${pl.name}`];
    if (!u) return W === 'over the valley' ? null : ['where', 'no village was within 45 m of it'];
    const near = Math.hypot(u.x + 0.5 - x, u.z + 0.5 - z) < 8, dir = compass41(x - u.x - 0.5, z - u.z - 0.5);
    const field = S.buildings.some((b) => b.kind === 'field' && b.v === u.id && x >= b.x - 1 && x <= b.x + b.w + 1 && z >= b.z - 1 && z <= b.z + b.d + 1);
    const want = near ? `over ${u.name}` : field ? `over the ${dir} field of ${u.name}` : `${dir} of ${u.name}`;
    return W === want ? null : ['where', `it was ${want} (${x.toFixed(1)}, ${z.toFixed(1)})`];
  }
  function shelClaim(p, f) {
    const s = p.shel; if (!s) return ['not-sent', `${p.name} was not sent in`];
    if (!S.shel || !S.shel.vs.includes(p.village)) return ['over', 'no shelter is on for their village'];
    if (f.how !== s[2]) return ['wrong-how', `sent in by ${s[2]}`];
    const rec = shelSeen.get(`${p.id}:${s[1]}:${s[2]}`);
    if (f.how === 'barred') {
      const v = vil(p); if (!v || f.V !== v.name) return ['not-theirs', `${p.name} is of ${v ? v.name : 'no village'}`];
      if (!C.believes(v, 'storm-dead')) return ['not-held', `${v.name} does not hold that storms carry off the dead`];
      return rec && !rec.storm ? ['no-storm', 'no storm was on as they were sent in'] : null;
    }
    const ev = s[1] && S.events.find((e) => e.id === s[1]);
    if (ev && (f.how === 'gather' ? ev.type !== 'storm' : !(ev.type === 'omen' && ev.d && 'struck' in ev.d))) return ['wrong-event', `#${ev.id} is a ${ev.type}`];
    if (f.T !== hm41(ev ? ev.t : s[0])) return ['wrong-time', `it was at ${hm41(ev ? ev.t : s[0])}`];
    if (rec && !!rec.out !== !!f.seen) return [f.seen ? 'not-seen' : 'did-see', `${p.name} was ${rec.out ? 'awake and out of doors' : 'in, or asleep'} as it came`];
    return f.seen && rec ? whereRes(f.W, rec.x, rec.z) : null;
  }
  function chkShel(p, m, text, said) {
    const r = shelClaim(p, shelParse(m)); if (r) return r;
    const t = p.task, tail = m[8]; if (!t || t.k !== 'shelter') return null;            // (the line is the plan's; read with it)
    const into = (t.steps.find((x) => x[0] === 'in') || [])[1], hm = C.home(p);
    if (tail === 'Staying in') return p.in || (p.io && p.io[1] > 0) ? null : ['not-in', `${p.name} is out of doors`];
    if (tail === 'Going in') return hm && into === hm.id ? null : ['not-home', `going into #${into || 'nowhere'}, home ${hm ? `#${hm.id}` : 'none'}`];
    if (tail === 'Going in under the nearest roof') { const b = into && S.buildings.find((x) => x.id === into); return b && b.v === p.village && !(hm && b.id === hm.id) ? null : ['not-a-roof-of-theirs', `going into #${into || 'nowhere'}`]; }
    return into ? ['has-a-roof', `going into #${into}`] : said ? chkRoofless(p, said) : null;
  }
  // ("Nowhere to get in" / "Out of doors, with nowhere to go in": as they were sent, no roof of theirs within 45 m unburnt)
  function chkRoofless(p, said) {
    if (!p.shel || !S.shel) return ['not-sent', `${p.name} is not sent in`];
    if (p.in) return ['in', `${p.name} is in #${p.in}`];
    if (!said) return null;
    const hm = C.home(p), here = at(p), ok = (b) => b.v === p.village && b.prog >= 1 && (b.kind === 'hut' || b.kind === 'tent' || b.kind === 'store') && !litB(b) && Math.hypot(b.x + b.w / 2 - here[0], b.z + b.d + 0.45 - here[1]) < 45;
    const b = hm && !litB(hm) ? hm : S.buildings.find(ok);
    return b ? ['had-a-roof', `#${b.id} (${b.kind}) stood unburnt`] : null;
  }
  function chkRoofLit(p, T) {
    // (the reason is given as the bolt falls, before the checker has read it: then the roof they are under, struck by a
    // bolt called down this moment and burning, is read here)
    if (!roofWho.has(p.id)) { const id = p.in || (p.io && p.io[0]), b = id && S.buildings.find((x) => x.id === id), ev = b && S.events.slice(-12).reverse().find((e) => e.type === 'omen' && e.d && e.d.struck === `b${id}` && S.t - e.t < 0.01); if (ev && litB(b)) return hm41(ev.t) === T ? null : ['wrong-time', `it was at ${hm41(ev.t)}`]; }
    const t = roofWho.get(p.id); return t == null ? ['no-bolt', `no bolt set a roof over ${p.name} alight`] : hm41(t) !== T ? ['wrong-time', `it was at ${hm41(t)}`] : null;
  }
  function chkMoved(p, m) {
    const e = p.away && S.events.find((x) => x.id === p.away), v = vil(p);
    if (!e || e.type !== 'moved') return ['not-leaving', `${p.name}'s household is not leaving`];
    if (!(e.who || []).includes(p.id)) return ['not-of-them', `${p.name} is not named among them`];
    const V = m[3] != null ? m[3] : m[4]; if (!v || V !== v.name) return ['not-theirs', `${p.name} is of ${v ? v.name : 'no village'}`];
    if (m[1] != null) { const n = wordNum(m[1]), d = m[2] === 'one day' ? 1 : wordNum(m[2].split(' ')[0]); if (n !== e.d.n || d !== e.d.days) return ['wrong-count', `the Chronicle has ${e.d.n} times in ${e.d.days} days`]; }
    return null;
  }
  function chkShelWhy(p, label, why, taken = true) {      // (taken: the row of what was done; in or out is read of that one only, the others weighed as they were)
    if (label === 'leave the valley') {
      const e = p.away && S.events.find((x) => x.id === p.away);      // (build 43: one who walked out alone, by their own line's reason)
      if (e && e.type !== 'moved') { const g = e.d && e.d.go && e.d.go.find((x) => x[0] === p.id); return !g ? ['not-leaving', `${p.name} is on no leaving's line`] : C.past(g[1]) !== why ? ['not-their-reason', C.past(g[1])] : reasons43(p, g[1], ctx43(e), GO43); }
      const m = why.match(/^lightning had struck our household (\S+) times in (one day|\S+ days)$/); return m ? chkMoved(p, [why, m[1], m[2], vil(p)?.name]) : why === 'my family goes' && e ? reasons43(p, why, ctx43(e), GO43) : ['unknown-form', why];
    }
    if (label === 'get out from under a burning roof') { const m = why.match(/^lightning struck the roof over me at (\d\d:\d\d) and set it alight$/); return m ? chkRoofLit(p, m[1]) : ['unknown-form', why]; }
    if (RE_WARN_WHY.test(why)) return chkWarnWhy(p, label, why);      // (build 42: the heron's warning of the storm, once it is on)
    const m = why.match(RE_SHEL_WHY); if (!m) return ['unknown-form', why];
    if (taken && /^stay /.test(label) !== !!p.in) return ['in-or-out', `${p.name} is ${p.in ? 'in' : 'out of doors'}`];
    if (/ the storm$/.test(label) && S.weather.kind !== 'storm') return ['no-storm', `the sky is ${S.weather.kind}`];
    return shelClaim(p, shelParse(m));
  }
  // ---- (build 43) leaving has a reason: the trip to new ground, its telling, the party, and every leaving's reasons ----
  const trip43 = (id) => (S.trips || []).find((t) => t.id === id) || null;
  const anyone43 = (id) => S.people.find((q) => q.id === id) || C.anyone(id);
  const timesOf43 = (s) => (s === 'once' ? 1 : s === 'twice' ? 2 : wordNum(s.replace(/ times$/, '')));
  const short43 = (v) => S.events.filter((e) => e.type === 'harvest' && e.v === v.id && S.t - e.t < 2 * YEAR_H && / not enough/.test(e.text)).length + ((S.past && S.past.thin[v.id]) || []).filter((t) => S.t - t < 2 * YEAR_H).length;      // (and those of a year since sealed: build 48)
  const sib43 = (a, b) => a.id !== b.id && ((a.mother && a.mother === b.mother) || (a.father && a.father === b.father));
  const fd43 = (v) => Math.floor(C.foodDays(v));
  const home43 = (q) => S.buildings.find((b) => b.id === q.home && b.prog >= 1) || null;
  const dwell43 = (b) => S.people.filter((r) => r.home === b.id && !r.gone).length;
  // the ground a trip went to, in words: a place named there, or the side of the village it lies
  const COMPASS43 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const ground43 = (t, v) => t.rim ? `past the rim to the ${side651(S, t.x + 0.5, t.z + 0.5)}` : ground43v(t, v);
  const ground43v = (t, v) => { const pl = C.placeAt && C.placeAt(t.x + 0.5, t.z + 0.5, 6); return pl ? `at ${pl.name}` : `${COMPASS43[(Math.round(Math.atan2(t.x - v.x, -(t.z - v.z)) / (Math.PI / 4)) + 8) % 8]} of ${v.name}`; };
  // what one sees standing on new ground (as the sim words it, read here off the land itself)
  function saw43(t) {
    const L = S.land, N = S.N, x = t.x, z = t.z; let wood = 0, stone = 0;
    if (t.rim) return sawWords651(sawRim651(S, x, z));      // (build 65.1: ground past the rim, read off the land there)
    for (const o of S.trees) if (!o.stump && !o.gone && Math.abs(o.x - x) < 14 && Math.abs(o.z - z) < 14) wood++;
    for (let b = z - 22; b <= z + 22; b += 2) for (let a = x - 22; a <= x + 22; a += 2) if (inBox67(S, a, b) && L.kind[ix67(S, a, b)] === 4) stone++;
    const soil = Math.round(L.fert[ix67(S, x, z)] / 255 * 100) / 100, water = C.distWater[ix67(S, x, z)];
    // (the second land, build 60: deer grazing within 20 m, and a far wood the village knows within 45 m of the ground)
    const g2 = (S.gen || 1) >= 2, deer = g2 ? S.animals.filter((a) => a.type === 'deer' && !a.gone).map((a) => C.pos(a)).filter((d) => Math.abs(d[0] - x) < 20 && Math.abs(d[1] - z) < 20).length : 0, tv = S.villages.find((u) => u.id === t.v), fw = g2 && tv && C.farWoodNear ? C.farWoodNear(tv, x, z, 45) : null;
    const parts = [soil >= 0.6 ? 'good dark soil' : soil >= 0.35 ? 'fair soil' : 'thin soil', water <= 6 ? 'water close by' : water <= 14 ? 'water within a short walk' : 'water a long walk off', wood >= 30 ? 'plenty of wood' : wood >= 12 ? 'wood enough' : 'little wood', ...(stone >= 4 ? ['stone to hand'] : []), ...(deer >= 2 ? ['deer grazing near it'] : []), ...(fw ? [`the wood past the rim to the ${C.farSides(fw.cx * 20 + 10, fw.cz * 20 + 10)} close by`] : [])];
    return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  }
  // a list of reasons "A, and B", each read by the first form in the table that matches it whole: [[check, match], ...] or null
  function clauses43(text, table) {
    for (const [re, f] of table) { const m = text.match(re); if (!m) continue; const rest = text.slice(m[0].length); if (!rest) return [[f, m]]; if (rest.startsWith(', and ')) { const r = clauses43(rest.slice(6), table); if (r) return [[f, m], ...r]; } }
    return null;
  }
  const reasons43 = (q, text, x, table) => { const cs = clauses43(text, table); if (!cs) return ['unknown-form', text]; for (const [f, m] of cs) { const r = f(q, m, x); if (r) return r; } return null; };
  // why a village sends somebody out to look (the scout's line), as it is written: x { v }
  const PRESS43 = [
    [/^([^,]+?) is going hungry/, (q, m, x) => (m[1] !== x.v.name ? ['not-theirs', m[1]] : x.v.cond.famine ? null : ['not-hungry', `${x.v.name} has no hunger on`])],
    [/^([^,]+?) is short of roofs/, (q, m, x) => (m[1] !== x.v.name ? ['not-theirs', m[1]] : x.v.cond.crowd ? null : ['not-crowded', `${x.v.name} is not short of roofs`])],
    [/^the store at ([^,]+?) holds (\S+) days' food/, (q, m, x) => (m[1] !== x.v.name ? ['not-theirs', m[1]] : wordNum(m[2]) === fd43(x.v) ? null : ['wrong-days', `${fd43(x.v)} days' food`])],
    [/^([^,]+?) has grown to (\S+) people/, (q, m, x) => { const n = S.people.filter((r) => !r.gone && r.village === x.v.id).length; return m[1] !== x.v.name ? ['not-theirs', m[1]] : wordNum(m[2]) === n ? null : ['wrong-count', `${n} live there`]; }],    // (build 65) a trip the restless carried at the fire: the debate on record whose outcome was to go and look
    // (build 73) a first party sent on plenty: eighteen and more, sixty days' food and more, and no party ever sent
    [/^([^,]+?) is (\S+) strong with (a hundred|\S+) days' food put by and has never sent a party out/, (q, m, x) => { const n = S.people.filter((r) => !r.gone && r.village === x.v.id).length, d = fd43(x.v); return m[1] !== x.v.name ? ['not-theirs', m[1]] : wordNum(m[2]) !== n || n < 18 ? ['wrong-count', `${n} live there`] : Math.abs(wordNum(m[3]) - d) > 1 || d < 59 ? ['wrong-days', `${d} days' food`] : x.v.lastSplit && x.v.lastSplit !== x.v.founded && !(x.trip && x.trip.end) ? ['sent-before', `${x.v.name} has sent a party`] : null; }],
    [/^the restless at ([^,]+?) carried it at the fire/, (q, m, x) => (m[1] !== x.v.name ? ['not-theirs', m[1]] : x.trip && x.trip.deb && (!S.events.some((e) => e.id === x.trip.deb) || S.events.some((e) => e.id === x.trip.deb && e.type === 'debate' && e.d && e.d.out === 'leave')) ? null : ['not-carried', `no debate at ${x.v.name}'s fire sent ${q.name} out`])],
    // (build 65.1) what the settlement wants, or whom it has, and the ground having it: rim.js; the ground the trip went to
    [/^there is (.+?) there for the (\S+) (fishers|herders|farmers) of ([^,]+)/, (q, m, x) => (!x.trip ? ['no-trip', 'no trip on record'] : chkSpecWhy651(S, C, x.v, m[0], x.trip.x, x.trip.z))],
    [/^((?:only \S+ grown trees? stands?|no grown tree stands) within easy reach of [^,]+|(?:only \S+|no) stone is left to quarry within reach of [^,]+|no water lies within 60 m of the fire of [^,]+ for its \S+ fishers|the harvest at [^,]+ fell short (?:once|twice|\S+ times) in two years), and there is (.+?) there(?=, and |$)/, (q, m, x) => (!x.trip ? ['no-trip', 'no trip on record'] : chkSpecWhy651(S, C, x.v, m[0], x.trip.x, x.trip.z))],
  ];
  // each who went, by the line of their leaving: x { v (the village left), party (ids), lead (id), trip, e }
  const GO43 = [
    ...PRESS43.slice(0, 1), PRESS43[2],
    // (build 65.1) one whose own hours go to the way of life the ground was chosen for: rim.js
    [/^(I fish|I herd sheep|I farm), and there is (.+?) there(?=, and |$)/, (q, m, x) => { const k = kindOfNoun651(m[2]); return !k || SPEC651[k][3] !== m[1] ? ['unknown-good', m[2]] : mine651(q) !== k ? ['not-their-way', `${q.name}'s hours go ${mine651(q) || 'to nothing more than another'}`] : !x.trip || !x.trip.spec || x.trip.spec.k !== k ? ['not-the-reason', 'the ground was not chosen for that'] : facts651(S, C, x.trip.x, x.trip.z)?.[k] ? null : ['not-there', `the ground has no ${m[2]}`]; }],
    [/^I walked out and saw the ground myself/, (q, m, x) => (x.trip && x.trip.by === q.id && x.trip.saw ? null : ['not-the-scout', `${q.name} did not walk out to it`])],
    [/^my (wife|husband) (\S+) goes/, (q, m, x) => { const s = anyone43(q.spouse); return s && !s.dead && s.name === m[2] && x.party.includes(s.id) && (s.sex === 'f') === (m[1] === 'wife') ? null : ['not-going', `${q.name}'s ${m[1]} ${m[2]} is not of the party`]; }],
    [/^my (sister|brother) (\S+) goes/, (q, m, x) => (x.party.map(anyone43).some((r) => r && r.name === m[2] && r.age >= ADULT && sib43(q, r) && (r.sex === 'f') === (m[1] === 'sister')) ? null : ['not-going', `no ${m[1]} ${m[2]} of ${q.name}'s goes`])],
    [/^my (daughter|son) (\S+) goes/, (q, m, x) => (x.party.map(anyone43).some((r) => r && r.name === m[2] && (r.mother === q.id || r.father === q.id) && (r.sex === 'f') === (m[1] === 'daughter')) ? null : ['not-going', `no ${m[1]} ${m[2]} of ${q.name}'s goes`])],
    [/^my (mother|father) goes/, (q, m, x) => ([q.mother, q.father, q.guardian].map(anyone43).some((r) => r && x.party.includes(r.id) && (r.sex === 'f') === (m[1] === 'mother')) ? null : ['not-going', `${q.name}'s ${m[1]} is not of the party`])],
    [/^my family goes/, (q, m, x) => (q.age < ADULT && x.party.some((id) => id !== q.id && (anyone43(id)?.age ?? 0) >= ADULT) ? null : ['not-going', `${q.name} goes with no grown one of their family`])],
    [/^I have no roof of my own in (.+?)(?=, and |$)/, (q, m, x) => (home43(q) ? ['has-a-roof', `${q.name} lives in #${q.home}`] : null)],
    [/^I have only a tent in (.+?)(?=, and |$)/, (q, m, x) => { const h = home43(q); return h && h.kind === 'tent' ? null : ['not-a-tent', h ? `${q.name} lives in a ${h.kind}` : `${q.name} has no roof`]; }],
    [/^(\S+) of us sleep in a (hut|house) built for (\S+)/, (q, m, x) => { const h = home43(q); return h && dwell43(h) === wordNum(m[1]) && dwell43(h) > wordNum(m[3]) ? null : ['wrong-count', h ? `${dwell43(h)} sleep in #${h.id}` : 'no roof']; }],
    [/^I cannot abide (\S+), and (?:he|she) stays/, (q, m, x) => { const f = S.people.find((r) => !r.gone && r.name === m[1] && r.village === x.v.id && !x.party.includes(r.id) && (q.rel[r.id]?.a ?? 0) < -0.3); return f ? null : ['no-such-feud', `${q.name} has no quarrel with a ${m[1]} who stays`]; }],
    [/^the harvest at ([^,]+?) fell short (once|twice|\S+ times) in two years/, (q, m, x) => (timesOf43(m[2]) === short43(x.v) ? null : ['wrong-count', `${short43(x.v)} short harvests`])],
    [/^(\S+) leads it, and (?:he|she) is my friend/, (q, m, x) => { const l = anyone43(x.lead); return l && l.name === m[1] && (q.rel[l.id]?.a ?? 0) > 0.3 ? null : ['not-friend', l ? `${l.name} leads; ${q.name} feels ${(q.rel[l.id]?.a ?? 0).toFixed(2)}` : 'nobody leads']; }],
    [/^I heard (\S+) tell of (.+?)(?=, and |$)/, (q, m, x) => (x.trip && x.trip.heard.includes(q.id) && anyone43(x.trip.by)?.name === m[1] && m[2] === x.trip.said ? null : ['not-heard', `${q.name} did not hear that telling`])],
    [/^I know the tale of (.+?)(?=, and |$)/, (q, m, x) => (S.tales.some((t) => t.kind === 'founding' && !t.lost && q.lore[t.id] && C.title(t) === m[1]) ? null : ['not-known', `${q.name} does not carry ${m[1]}`])],
    [/^I go with (\S+)/, (q, m, x) => (anyone43(x.lead)?.name === m[1] ? null : ['not-lead', `${m[1]} does not lead them`])],
    [/^lightning had struck our household (\S+) times in (one day|\S+ days)/, (q, m, x) => { const n = wordNum(m[1]), d = m[2] === 'one day' ? 1 : wordNum(m[2].split(' ')[0]); return x.e.type === 'moved' && n === x.e.d.n && d === x.e.d.days ? null : ['wrong-count', `the line has ${x.e.d.n} times in ${x.e.d.days} days`]; }],
    [/^I have been sick at heart in (.+?) (once|twice|\S+ times) over, and have no husband, wife or child to keep me/, (q, m, x) => { const kids = (q.kids || []).some((id) => C.living(id)), sp = !!C.living(q.spouse); return timesOf43(m[2]) !== x.e.d.low ? ['wrong-count', `sick at heart ${x.e.d.low} times`] : sp || kids ? ['has-kin', `${q.name} has a husband, wife or child living`] : m[1] !== x.v.name ? ['not-theirs', m[1]] : null; }],
  ];
  // nothing of all that calls them (the stay "nothing calls me away"): none of the reasons above holds of them
  function noReason43(q, x) {
    if (x.v.cond.famine || fd43(x.v) <= 30 || short43(x.v)) return false;
    if (x.trip && x.trip.heard.includes(q.id)) return false;
    const h = home43(q); if (!h || h.kind === 'tent' || dwell43(h) > (BUILD[h.kind]?.cap ?? 99)) return false;
    if (x.party.some((id) => { const r = anyone43(id); return r && r.age >= ADULT && (r.id === q.spouse || sib43(q, r) || r.mother === q.id || r.father === q.id); })) return false;
    if (S.people.some((r) => !r.gone && r.village === x.v.id && r.age >= ADULT && !x.party.includes(r.id) && (q.rel[r.id]?.a ?? 0) < -0.3)) return false;
    const l = anyone43(x.lead); if (l && l.id !== q.spouse && (q.rel[l.id]?.a ?? 0) > 0.3) return false;
    return !S.tales.some((t) => t.kind === 'founding' && !t.lost && q.lore[t.id]);
  }
  const STAY43 = [
    [/^I lead (.+?), and my place is here/, (q, m, x) => (x.v.head === q.id && m[1] === x.v.name ? null : ['not-head', `${x.v.name} looks to ${anyone43(x.v.head)?.name}`])],
    [/^(\S+) leads (.+?), and my place is beside (him|her)/, (q, m, x) => { const h = anyone43(x.v.head); return h && h.name === m[1] && h.id === q.spouse && (h.sex === 'f') === (m[3] === 'her') ? null : ['not-head', `${q.name}'s husband or wife does not lead`]; }],
    [/^I am too old to begin again at a new fire/, (q) => (q.age >= 46 ? null : ['not-old', `${q.name} is ${Math.floor(q.age)}`])],
    [/^I am sick/, (q) => (q.sick ? null : ['not-sick', `${q.name} is well`])],
    [/^(\S+) and I are not on good terms/, (q, m, x) => { const l = anyone43(x.lead); return l && l.name === m[1] && (l.rel[q.id]?.a ?? 0) < -0.1 ? null : ['not-at-odds', l ? `${l.name} feels ${(l.rel[q.id]?.a ?? 0).toFixed(2)} toward ${q.name}` : 'nobody leads']; }],
    [/^the party was full without me/, (q, m, x) => { const g = x.party.filter((id) => (anyone43(id)?.age ?? 0) >= ADULT).length, cap = Math.min(8, Math.floor(x.v.pop / 3.2)); return g >= cap ? null : ['not-full', `${g} grown went, room for ${cap}`]; }],
    [/^nothing calls me away from (.+)/, (q, m, x) => (m[1] !== x.v.name ? ['not-theirs', m[1]] : noReason43(q, x) ? null : ['has-a-reason', `${q.name} has a reason to go`])],
  ];
  const ctx43 = (e) => ({ e, v: S.villages.find((u) => u.id === e.v), party: e.who, lead: e.who[0], trip: e.d && e.d.trip ? trip43(e.d.trip) : null });
  // every reason on a leaving's line, against the world as it is written (each who went, each who stayed)
  function journey43(e) {
    const x = ctx43(e), out = [];
    for (const [id, words] of e.d.go || []) { const q = anyone43(id); out.push([q, words, q ? reasons43(q, words, x, GO43) : ['no-such-person', `#${id}`]]); }
    for (const [id, words] of e.d.stay || []) { const q = anyone43(id); out.push([q, words, !q ? ['no-such-person', `#${id}`] : e.who.includes(id) ? ['went', `${q.name} went`] : reasons43(q, words, x, STAY43)]); }
    return out;
  }
  // the scout's line, as it is written
  function scoutRes(e) {
    const t = trip43(e.d && e.d.trip), v = S.villages.find((u) => u.id === e.v), p = anyone43(e.who[0]); if (!t || !v || !p) return ['no-trip', 'no trip on record'];
    const m = e.text.match(/^(\S+) walked out from (.+?) to look at the ground (.+?): (.+)\.$/); if (!m) return ['unknown-form', e.text];
    if (m[1] !== p.name || m[2] !== v.name || t.by !== p.id) return ['not-the-scout', `${t.by} walks out`];
    if (!(p.task && p.task.k === 'scout')) return ['not-going', `${p.name} is ${doingOf(p)}`];
    if (m[3] !== ground43(t, v)) return ['where', `the ground is ${ground43(t, v)}`];
    return reasons43(p, m[4], { v, trip: t }, PRESS43);
  }
  // the telling's line: who heard it (counted just before it ended) and what was seen
  function toldRes(e, ears) {
    const t = trip43(e.d && e.d.trip), v = S.villages.find((u) => u.id === e.v), p = anyone43(e.who[0]); if (!t || !v || !p) return ['no-trip', 'no trip on record'];
    const m = e.text.match(/^(\S+) came back from the ground (.+?) and told of it at the fire in (.+?): (.+)\. (\S+) heard it\.$/); if (!m) return ['unknown-form', e.text];
    if (t.by !== p.id || !t.saw) return ['not-seen', `${p.name} did not walk out to it`];
    if (m[2] !== t.where || m[3] !== v.name) return ['where', `${t.where}, ${v.name}`];
    if (m[4] !== t.said) return ['not-what-was-seen', t.said];
    return wordNum(m[5]) === ears ? null : ['wrong-count', `${ears} sat listening`];
  }
  // (build 60) past the rim: the lines of the trips out there, as written
  const outRim = (x, z) => { const [a, b, w, h] = box67(S); return x < a || z < b || x > a + w || z > b + h; };
  const reach60 = (v) => (C.farReach ? C.farReach(v) : 0);
  function reachWords60(v, words) {
    const m = words.match(/^(?:only (\S+) grown trees? stands? within easy reach of (.+)|no grown tree stands within easy reach of (.+))$/); if (!m) return null;
    const n = reach60(v), said = m[1] != null ? wordNum(m[1]) : 0, V = m[2] ?? m[3];
    return V !== v.name ? ['which-village', v.name] : said !== n ? ['wrong-count', `${n} grown trees stand within 48 m of ${v.name}`] : null;
  }
  function farWentRes(e) {
    const t = trip43(e.d && e.d.trip), v = S.villages.find((u) => u.id === e.v); if (!t || !v || t.kind !== 'far') return ['no-trip', 'no trip on record'];
    const m = e.text.match(/^(.+?) packed food and set out from (.+?) (?:to look at the land|to scout) past the rim to the (\S+): (.+)\.$/); if (!m) return ['unknown-form', e.text];
    if (m[2] !== v.name || m[3] !== t.side) return ['where', `${v.name}, ${t.side}`];
    for (const id of e.who) { const q = anyone43(id); if (!q || !q.task || q.task.k !== 'far') return ['not-going', q ? `${q.name} is ${doingOf(q)}` : `#${id}`]; }
    for (const w of m[4].split(', and ')) {
      if (w === `${v.name} is short of roofs`) { if (!v.cond.crowd) return ['not-crowded', `${v.name} is not crowded`]; continue; }
      if (w === `${v.name} is going hungry`) { if (!v.cond.famine) return ['not-hungry', `${v.name} is not going hungry`]; continue; }
      if (/ has grown to \S+ people$/.test(w)) { const r = chkFarMany651(C, v, w); if (r) return r; continue; }      // (build 65.1)
      const r = reachWords60(v, w); if (r) return r; if (r === null && !/within easy reach/.test(w)) return ['unknown-reason', w];
    }
    return null;
  }
  function farToldRes(e, ears) {
    const t = trip43(e.d && e.d.trip), v = S.villages.find((u) => u.id === e.v), p = anyone43(e.who[0]); if (!t || !v || !p) return ['no-trip', 'no trip on record'];
    const m = e.text.match(/^(\S+) came back from (?:scouting )?past the rim to the (\S+) and told of it at the fire in (.+?): (.+)\. (\S+) heard it\.$/); if (!m) return ['unknown-form', e.text];
    if (!t.by.includes(p.id) || !t.saw) return ['not-seen', `${p.name} did not walk out there`];
    if (p.far || p.lost) return ['not-home', `${p.name} is out past the rim`];
    if (m[2] !== t.side || m[3] !== v.name) return ['where', `${t.side}, ${v.name}`];
    if (m[4] !== t.said) return ['not-what-was-seen', t.said];
    return wordNum(m[5]) === ears ? null : ['wrong-count', `${ears} sat listening`];
  }
  function farWaitRes(e) {
    const t = trip43(e.d && e.d.trip); if (!t) return ['no-trip', 'no trip on record'];
    const m = e.text.match(/for (\S+) days\.$/), n = Math.floor((S.t - t.t0) / 24);
    if (!m || wordNum(m[1]) !== n) return ['wrong-days', `${n} days`];
    const home = t.by.map(anyone43).find((q) => q && !q.gone && !q.lost && !q.far); return home ? ['came-home', `${home.name} is home`] : null;
  }
  function campRes(e) {
    const m = e.text.match(/^(.+?) set up a logging camp in the wood past the rim to the (\S+): the winter wants (\S+) logs laid by and the pile at (.+?) holds (\S+), with (.+?) within easy reach; (\S+) found the wood past the rim\.$/); if (!m) return ['unknown-form', e.text];
    const v = S.villages.find((u) => u.id === e.v), cm = (S.far?.camps || []).find((c) => c.id === e.d.camp); if (!v || !cm) return ['no-camp', 'no camp on record'];
    const want = Math.round(C.woodFor() + 30), have = Math.floor(v.stock.wood), n = reach60(v), said = m[6] === 'no grown tree' ? 0 : wordNum((m[6].match(/^only (\S+)/) || [])[1]);
    if (wordNum(m[3]) !== want) return ['want', `${want}`]; if (wordNum(m[5]) !== have) return ['pile', `${have}`]; if (said !== n) return ['wrong-count', `${n}`];
    const r = S.far.pc[cm.k], by = r && anyone43(r.by); return !by || by.name !== m[7] ? ['not-the-scout', by ? by.name : 'nobody'] : null;
  }
  function farfellWhyRes(v, j) {
    if (j.near) {
      const m = j.why.match(/^no grown tree stands within easy reach of (.+?), and the nearest grown tree stands across the valley$/); if (!m) return ['unknown-form', j.why];
      const n = reach60(v); if (m[1] !== v.name) return ['which-village', v.name]; if (n) return ['wrong-count', `${n} grown trees stand within 48 m`];
      return S.trees.some((t) => !t.stump && (t.dead || t.age >= 10) && !C.taboo(v, 'chop', t.x, t.z)) ? null : ['no-tree', 'no grown tree stands in the valley'];
    }
    const m = j.why.match(/^no grown tree stands within easy reach of (.+?), and (\S+) found an? (?:thick )?wood past the rim to the (\S+)$/); if (!m) return ['unknown-form', j.why];
    if (m[1] !== v.name) return ['which-village', v.name]; const n = reach60(v); if (n) return ['wrong-count', `${n} grown trees stand within 48 m`];
    const r = S.far.pc[j.j || j.id], by = r && anyone43(r.by); return !r ? ['no-wood', `no record of ${j.j || j.id}`] : !by || by.name !== m[2] ? ['not-the-scout', by ? by.name : 'nobody'] : C.farSides(r.cx * 20 + 10, r.cz * 20 + 10) !== m[3] ? ['which-side', C.farSides(r.cx * 20 + 10, r.cz * 20 + 10)] : null;
  }
  const RE_FAR60 = /^(?:(?:Out|Scouting) past the rim to the (\S+), looking at the land|(Sleeping rough by the fire, out past the rim|Asleep in a tent, out past the rim to the \S+)|Hauling (\S+) logs home(?: from the camp)? on the (cart|sledge))\.$/;
  function chkFar60(p, m) {
    if (m[1] != null) { const t = trip43(p.farT); return !p.far || !t || t.kind !== 'far' ? ['not-on-a-trip', `${p.name} is ${doingOf(p)}`] : !outRim(...C.pos(p)) && !(p.task && p.task.steps.slice(p.task.i).some((s) => s[0] === 'far')) ? ['not-past-the-rim', `${p.name} at ${f1(p.x)},${f1(p.z)}`] : t.side !== m[1] ? ['which-side', t.side] : null; }
    if (m[2] != null) { const s = m[2].match(/to the (\S+)$/); if (s) return chkTentAsleep(p, s[1]); return !p.asleep ? null : !p.far ? ['not-past-the-rim', `${p.name} is ${doingOf(p)}`] : null; }      // (build 62: in a tent)
    if (!p.carry || p.carry[0] !== m[4]) return null;      // (a line left from a load put down)
    return wordNum(m[3]) === p.carry[1] ? null : ['wrong-count', `${p.carry[1]} logs on the ${p.carry[0]}`];
  }
  // (build 62) tents: a scout's, a carter's or a cutter's past the rim, and the tents of a village of the second land
  const tentOf62 = (p) => (S.far?.tents || []).find((t) => t.by === p.id && !t.fell) || null;
  const FARW62 = (m) => (m < 25 ? 'just past the rim' : m < 60 ? 'a short walk past the rim' : 'a long walk past the rim');
  const ORDN62 = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  const RE_TENT62 = /^(?:(Making camp for the night, out past the rim|Pitching a tent for the night, out past the rim)|(The tent is up(?:, by the camp)?)(?:\. Food from the pack, then sleep)?|(Striking the tent at first light|Striking the tent and rolling it up)|(Striking my tent: (?:the camp is broken up|I am not well enough to stay at the camp))|(Patching the tent: the canvas has begun to sag and wear))\.$/;
  function chkTentSaid(p, m) {
    if (!p.far) return null;      // (a line left over, home now)
    const tn = tentOf62(p), ph = p.task && p.task.steps[p.task.i];
    if (m[1] != null) return tn && !(ph && ph[0] === 'do' && ph[2] === 'pitch') ? ['pitched-already', `${p.name}'s tent stands at ${f1(tn.x)},${f1(tn.z)}`] : null;
    if (m[2] != null || m[3] != null) return tn ? null : ['no-tent', `${p.name} has no tent standing`];
    if (m[4] != null) { if (!tn) return ['no-tent', `${p.name} has no tent standing`]; const cm = (S.far?.camps || []).find((c) => c.id === tn.of); return /broken up$/.test(m[4]) ? (cm && !cm.shut ? ['camp-stands', 'the camp is not broken up'] : null) : !(p.sick || p.wounds.some((w) => w.sev > 0.5)) ? ['not-ill', `${p.name} is well`] : null; }
    if (m[5] != null) return !tn ? ['no-tent', `${p.name} has no tent standing`] : TENT62 && TENT62(tn, S.t) !== 1 ? ['not-sagging', `the tent is ${['taut', 'sagging', 'patched', 'worn through', 'fallen in'][TENT62(tn, S.t)]}`] : null;
    return null;
  }
  // asleep in a tent: my own, beside me, on that side
  function chkTentAsleep(p, side) {
    if (!p.asleep) return null; if (!p.far) return ['not-past-the-rim', `${p.name} is ${doingOf(p)}`];
    const tn = tentOf62(p); if (!tn) return ['no-tent', `${p.name} has no tent standing`];
    if (dist(p, [tn.x, tn.z]) > 4) return ['not-by-the-tent', `${p.name} is ${f1(dist(p, [tn.x, tn.z]))} m from the tent`];
    return C.farSides(tn.x, tn.z) === side ? null : ['which-side', C.farSides(tn.x, tn.z)];
  }
  function chkTentWhy(p, label, why) {
    const c = C.sun(), dark = c.h >= c.down - 0.7 || c.h < c.up, [x, z] = C.pos(p), out = outRim(x, z) || (p.task && p.task.steps.some((s) => s[0] === 'far'));
    if (label === 'strike the tent') { const tn = tentOf62(p), cm = tn && (S.far?.camps || []).find((q) => q.id === tn.of); if (!tn) return ['no-tent', `${p.name} has no tent standing`]; return why === 'the camp past the rim was broken up' ? (cm && !cm.shut ? ['camp-stands', 'the camp is not broken up'] : null) : why === 'I was not well enough to stay on at the camp' ? (p.sick || p.wounds.some((w) => w.sev > 0.5) ? null : ['not-ill', `${p.name} is well`]) : ['unknown-form', why]; }
    if (!dark) return ['light', `weighed at ${clock(S.t)}, sunset ${clock(Math.floor(S.t / 24) * 24 + c.down)}`];
    if (label === 'pitch a tent at the camp') {
      const m = why.match(/^I (?:am|was) to stay at the logging camp (.+?) until it (?:is|was) broken up, and the light was going$/); if (!m) return ['unknown-form', why];
      const cm = (S.far?.camps || []).find((q) => q.id === p.camp); if (!cm || cm.shut) return ['no-camp', `${p.name} is at no camp`];
      return m[1] === FARW62(C.farPast(cm.x, cm.z)) ? null : ['how-far', FARW62(C.farPast(cm.x, cm.z))];
    }
    if (!out) return ['not-past-the-rim', `${p.name} at ${f1(x)},${f1(z)}`];
    let m = why.match(/^the night came on with the (cart|sledge) loaded, (.+?) from (.+)$/);
    if (m) {
      if (!p.carry || p.carry[0] !== m[1] || !(p.carry[1] > 0)) return ['not-loaded', p.carry ? `${p.carry[0]} with ${p.carry[1]}` : 'nothing carried'];
      if (m[3] !== vil(p)?.name) return ['which-village', vil(p)?.name ?? '?'];
      return m[2] === FARW62(C.farPast(x, z)) ? null : ['how-far', FARW62(C.farPast(x, z))];
    }
    m = why.match(/^the night came on (?:the (\S+) day|(more than ten days)) out from (.+?), (.+)$/); if (!m) return ['unknown-form', why];
    const t = trip43(p.farT); if (!t || t.kind !== 'far') return ['not-on-a-trip', `${p.name} is ${doingOf(p)}`];
    const d = Math.floor((S.t - t.t0) / 24), v = S.villages.find((u) => u.id === t.v);
    if (m[2] ? d < 10 : ORDN62.indexOf(m[1]) !== d) return ['which-day', d < 10 ? `the ${ORDN62[d]} day` : 'more than ten days'];
    if (!v || m[3] !== v.name) return ['which-village', v ? v.name : '?'];
    return m[4] === FARW62(C.farPast(x, z)) ? null : ['how-far', FARW62(C.farPast(x, z))];
  }
  function chkCanvasWhy(p, label, why) {
    let m = why.match(/, with a clay hearth: no stone was left to break within reach of (.+)$/);
    if (m) {
      const v = S.villages.find((u) => u.name === m[1] && u.id === p.village); if (!v) return ['which-village', vil(p)?.name ?? '?'];
      const r = S.nodes.find((o) => o.type === 'rock' && o.n > 0 && Math.abs(o.x - v.x) < 62 && Math.abs(o.z - v.z) < 62 && !C.taboo(v, 'mine', o.x, o.z));
      if (r) return ['stone-near', `rock with ${r.n} stone at ${f1(r.x)},${f1(r.z)}`];
    }
    m = label.match(/^strike (.+?)(?:'s)? old tent$/);
    if (m) {
      const b = S.buildings.find((h) => h.kind === 'tent' && h.strike && h.sw === why && h.v === p.village); if (!b) return ['no-such-tent', 'no tent of that village is to be struck for that'];
      return C.dwellers(b) ? ['lived-in', `${C.dwellers(b)} sleep in it`] : null;
    }
    m = label.match(/^patch (.+)$/);
    if (m) {
      // (build 69.1: a weighed reason is kept in the past tense, sim.js past(), so the card says "had sagged"; the rule as
      // written knew only "has sagged" and could not be met by any build, which no watched run showed until a daughter's tent
      // stood twenty days unpatched: seed 42, day 597. Both forms are read; what is checked of the tent is the same)
      const m2 = why.match(/^the canvas of (.+?) (?:has|had) sagged and worn thin in (\S+) days$/); if (!m2) return ['unknown-form', why];
      const n = wordNum(m2[2]), b = S.buildings.find((h) => h.kind === 'tent' && h.v === p.village && !h.patch && C.dwellers(h) && Math.floor((S.t - h.t) / 24) === n);
      return !b ? ['no-such-tent', `no unpatched tent of ${vil(p)?.name ?? '?'} lived in was pitched ${n} days ago`] : n < 20 ? ['too-new', `${n} days`] : null;
    }
    m = why.match(/^(\S+)'s household still sleeps under canvas, and /);
    if (m) {
      const v = vil(p), o = v && S.people.find((q) => !q.gone && q.name === m[1] && q.village === v.id), h = o && C.home(o);
      if (!o) { const e = S.people.find((q) => q.name === m[1]); return ['no-such-person', e ? `${m[1]} is of ${S.villages.find((u) => u.id === e.village)?.name ?? '?'}${e.gone ? ', gone' : ''}${e.settling != null ? `, settling ${e.settling}` : ''}, not ${v ? v.name : '?'}; ${p.name}'s plan ${p.task ? p.task.k : '-'}` : m[1]]; } if (!h || h.kind !== 'tent') return ['under-a-roof', h ? `${o.name} lives in ${h.kind}` : `${o.name} has no home`];
      return C.developed && C.developed(v) ? null : ['not-grown', `${v.name} has fewer than three huts`];
    }
    return null;
  }
  // a line of somebody leaving, against the line of their leaving (read while they are on the way: a settle or away plan)
  const RE_LEAVE43 = /^Leaving (.+?) for (?:the ground (.+?)|(new ground)|(good)|(.+?)): (.+)\.$/;
  function leaveRes(p, m) {
    const V = m[1], ground = m[2], fresh = !!m[3], good = !!m[4], to = m[5], words = m[6], k = p.task && p.task.k;
    if (k !== 'settle' && k !== 'away') return null;      // (a line left over from a leaving done)
    // (build 67: one of a party still on the first step of the walk when the leader lit the fire, a moment before, is of
    // the new settlement already, its own came by the party's trip: the line is the party's still)
    const lit67 = !p.settling && k === 'settle' ? S.events.slice().reverse().find((x) => x.type === 'exodus' && x.who.includes(p.id) && x.d && x.d.go && S.villages.some((u) => u.id === p.village && u.came === x.d.trip)) : null;
    if (p.settling || lit67) {
      const e = lit67 || S.events.slice().reverse().find((x) => x.type === 'exodus' && x.who.includes(p.id) && x.d && x.d.go), g = e && e.d.go.find((x) => x[0] === p.id);
      if (!g) return ['not-leaving', `${p.name} is on no party's line`]; const t = trip43(e.d.trip), from = S.villages.find((u) => u.id === e.v);
      if (!from || V !== from.name) return ['not-theirs', `the party left ${from ? from.name : '?'}`];
      if (ground == null && !fresh) return ['not-their-reason', `${p.name} goes with the party to the ground ${t ? t.where : '?'}`];
      if (ground != null && (!t || ground !== t.where)) return ['where', t ? t.where : 'no trip'];
      return g[1] === words ? null : ['not-their-reason', g[1]];
    }
    if (p.away) {
      const e = S.events.find((x) => x.id === p.away), g = e && e.d && e.d.go && e.d.go.find((x) => x[0] === p.id), v = e && S.villages.find((u) => u.id === e.v);
      if (!g || e.type === 'moved') return ['not-leaving', `${p.name} is on no leaving's line`]; if (!v || V !== v.name) return ['not-theirs', V];
      return good && g[1] === words ? null : ['not-their-reason', g[1]];
    }
    const e = S.events.slice().reverse().find((x) => x.type === 'leaving' && x.who[0] === p.id && x.d && x.d.to), g = e && e.d.go.find((x) => x[0] === p.id);
    if (!g) return ['not-leaving', `${p.name} is leaving by no line`]; const u = S.villages.find((x) => x.id === e.d.to), from = S.villages.find((x) => x.id === e.v);
    return u && to === u.name && p.village === u.id && from && V === from.name && g[1] === words ? null : ['not-their-reason', `${g[1]} (from ${from ? from.name : '?'} for ${u ? u.name : '?'})`];
  }
  // what the scout saw, as they stand on the ground; and the first fire lit, n0 having come with the party
  function sawRes43(p, t) { const d = Math.hypot(at(p)[0] - t.x - 0.5, at(p)[1] - t.z - 0.5), want = saw43(t); return d > 8 ? ['not-there', `${p.name} is ${f1(d)} m from the ground`] : want !== t.said ? ['not-so', want] : null; }
  function foundedRes43(e, n0) {
    const t = trip43(e.d.trip), u = S.villages.find((x) => x.id === e.v), m0 = e.text.match(/^(.+?) led (\S+) people out of (.+?) to new ground and lit the first fire of (.+?) there(?:, (to .+?))?\.$/), m1 = !m0 && e.text.match(/^(.+?) lit the first fire of (.+?) on new ground, and (\S+) people of (.+?) came out to it(?:, (to .+?))?\.$/), m = m0 || (m1 && [m1[0], m1[1], m1[3], m1[4], m1[2], m1[5]]);
    const ex = t && S.events.find((x) => x.type === 'exodus' && x.d && x.d.trip === t.id), from = ex && S.villages.find((x) => x.id === ex.v);
    return !m ? ['unknown-form', e.text] : m0 && e.who[0] !== t?.lead ? ['not-the-leader', `${anyone43(t?.lead)?.name ?? 'nobody'} led them`] : m1 && e.who[0] === t?.lead ? ['words', 'the leader lit it'] : !t || !u || u.x !== t.x || u.z !== t.z ? ['not-that-ground', 'the village does not stand where the trip went'] : !ex ? ['no-party', 'no party left for it'] : wordNum(m[2]) !== n0 ? ['wrong-count', `${n0} came with the party`] : !from || m[3] !== from.name || m[4] !== u.name ? ['misnamed', `${from ? from.name : '?'} to ${u.name}`] : m[5] ? (S.gen >= 2 && u.spec && u.spec.to === m[5] ? chkSpecTo651(S, C, m[5], u.x, u.z) : ['not-its-reason', `${u.name} was founded for no way of life in particular`]) : null;      // (build 65.1: the purpose it was founded for, the ground having it)
  }
  // the reason on the card as a party or one alone sets off: the very reason the line of their leaving keeps for them
  function leaveWhy43(p, why) {
    const e = p.settling ? S.events.slice().reverse().find((x) => x.type === 'exodus' && x.who.includes(p.id) && x.d && x.d.go) : S.events.slice().reverse().find((x) => x.type === 'leaving' && x.who[0] === p.id && x.d && x.d.to);
    const g = e && e.d.go.find((x) => x[0] === p.id); if (!g) return ['not-leaving', `${p.name} is on no leaving's line`];
    return C.past(g[1]) === why ? null : ['not-their-reason', C.past(g[1])];
  }
  const RE_SCOUT43 = /^(?:Walking out to look at the ground (.+?): (.+)|Walking back to (.+?) to tell of the ground (.+?)|Telling of the ground (.+?): (.+)|(\S+) is back from the ground (.+?)\. Going to hear what (?:he|she) saw|Out on the ground (.+?), looking it over)\.$/;
  function chkScout43(p, m) {
    if (!p.task || !['scout', 'tell', 'listen'].includes(p.task.k)) return null;      // (a line left over from a trip's step done)
    const mine = (S.trips || []).filter((t) => t.by === p.id && (t.st === 'out' || t.st === 'back' || t.st === 'telling')).pop();
    if (m[1] != null) return !mine || mine.st !== 'out' || !(p.task && p.task.k === 'scout') ? ['not-on-a-trip', `${p.name} is ${doingOf(p)}`] : m[1] !== mine.where ? ['where', mine.where] : mine.why && mine.why[0][1] === m[2] ? null : ['not-the-reason', mine.why ? mine.why[0][1] : 'none'];
    if (m[9] != null) return mine && mine.st === 'out' && !mine.saw && p.task && p.task.k === 'scout' && m[9] === mine.where && dist(p, [mine.x + 0.5, mine.z + 0.5]) < 8 ? null : ['not-on-the-ground', mine ? `${mine.st}, ${f1(dist(p, [mine.x + 0.5, mine.z + 0.5]))} m from ${mine.where}` : `${p.name} is on no trip`];
    if (m[3] != null) return mine && mine.saw && mine.st === 'out' && m[4] === mine.where && vil(p)?.name === m[3] ? null : ['not-walking-back', mine ? `${mine.st}, ${mine.where}` : `${p.name} is on no trip`];
    if (m[5] != null) { const v = vil(p), tg = v && v.telling; return mine && tg && tg.report === mine.id && tg.by === p.id && tg.until > S.t && m[5] === mine.where && m[6] === mine.said ? null : ['not-telling', `${p.name} is ${doingOf(p)}`]; }
    const sc = named(m[7], p), t = sc && (S.trips || []).find((x) => x.by === sc.id && x.st === 'telling'), v = sc && vil(sc), tg = v && v.telling;
    return t && tg && tg.report === t.id && tg.until > S.t && m[8] === t.where && p.task && p.task.k === 'listen' && p.task.held === sc.id ? null : ['not-telling', sc ? `${sc.name} is ${doingOf(sc)}` : `nobody called ${m[7]}`];
  }
  function chkScoutWhy43(p, label, why) {
    const t = (S.trips || []).filter((x) => x.by === p.id).pop();
    if (label === 'go and look at new ground') return t && t.why && C.past(t.why.map((r) => r[1]).join(', and ')) === why ? null : ['not-the-reason', t && t.why ? t.why.map((r) => r[1]).join(', and ') : 'no trip'];
    if (label === 'tell of the new ground') return t && t.saw && why === `I walked out to the ground ${t.where} and saw ${t.said}` ? null : ['not-seen', t ? `${t.where}: ${t.said}` : 'no trip'];
    const m = why.match(/^(\S+) walked out to look at new ground and (?:is|was) telling of it$/); if (!m) return ['unknown-form', why];
    const sc = named(m[1], p), tr = sc && (S.trips || []).find((x) => x.by === sc.id && x.st === 'telling'), v = sc && vil(sc), tg = v && v.telling;
    return tr && tg && tg.report === tr.id && tg.by === sc.id ? null : ['not-telling', sc ? `${sc.name} is ${doingOf(sc)}` : `nobody called ${m[1]}`];
  }
  // a thought of one who stays, written as the party leaves: their village's latest leaving, and their reason on it
  function chkStay43(p, m) {
    const e = S.events.slice().reverse().find((x) => x.type === 'exodus' && x.d && x.d.stay && x.d.stay.some((s) => s[0] === p.id)), s = e && e.d.stay.find((x) => x[0] === p.id);
    if (!s) return ['not-staying', `${p.name} is on no leaving's line as staying`]; if (s[1] !== m[2]) return ['not-their-reason', s[1]];
    const x = ctx43(e); if (m[1] !== x.v.name) return ['not-theirs', m[1]];
    return reasons43(p, m[2], x, STAY43);
  }
  // (build 42) the blessings
  const illWord42 = (k) => (ILL && ILL[k] ? ILL[k].name.replace(/^(?:a|the) /, '') : k);
  const warnEv42 = (V, T) => { for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (e.type === 'warned' && hm41(e.t) === T && S.villages.find((u) => u.id === e.v)?.name === V && S.t - e.t < 48) return e; if (S.t - e.t > 48) break; } return null; };
  const harmKey42 = (e) => (!e.d.harm ? '' : e.d.harm === 'storm' && e.d.on ? 'storm-on' : e.d.harm);
  // (the harm the world knows is coming to v, as this checker reads it: fires, wolves, the storm, the lightning's measure, the store)
  function harm42(v) {
    const cx = v.x + 0.5, cz = v.z + 0.5; let fd = 40, f = null; for (const o of S.fires) { const d = Math.hypot(o.x + 0.5 - cx, o.z + 0.5 - cz); if (d < fd) { fd = d; f = o; } }
    if (f) return { k: 'fire', n: Math.round(fd) };
    let wd = 40, wf = false; for (const a of S.animals) { if (a.type !== 'wolf' || a.gone) continue; const q = at(a), d = Math.hypot(q[0] - cx, q[1] - cz); if (d < wd) { wd = d; wf = true; } }
    if (wf) return { k: 'wolves', n: Math.round(wd) };
    if (S.weather.kind === 'storm') return { k: 'storm', on: 1, n: 0 };
    const l = w.hand ? w.hand().lightning : null; if (l && l.m >= 1 && !(l.calm > S.t)) return { k: 'storm', on: 0, n: 0 };
    const days = C.foodDays(v); return days < 14 ? { k: 'hunger', n: Math.floor(days) } : null;
  }
  function warnRes(ev, pre) {
    const v = S.villages.find((u) => u.id === ev.v); if (!v) return ['no-village', `#${ev.v}`];
    const h = pre ?? harm42(v), d = ev.d || {};
    if (!h) return d.harm ? ['no-harm', `nothing was coming to ${v.name}: no fire or wolves within 40 m, no storm, ${Math.floor(C.foodDays(v))} days' food`] : !/could find no harm coming/.test(ev.text) ? ['words', ev.text] : null;
    if (d.harm !== h.k || (h.k === 'storm' && !!d.on !== !!h.on)) return ['wrong-harm', `the harm was ${h.k}${h.on ? ' (on)' : ''}, said ${d.harm || 'none'}`];
    const want = h.k === 'fire' ? `a fire was burning ${h.n} m from ${v.name}` : h.k === 'wolves' ? `wolves were ${h.n} m from ${v.name}` : h.k === 'storm' ? (h.on ? 'the storm was on them' : 'a storm was gathering') : `the store held ${h.n === 1 ? 'one day\'s' : `${numWord42(h.n)} days'`} food`;
    return ev.text.endsWith(`took it as a warning: ${want}.`) && ev.text.includes(` over ${v.name} at ${hm41(ev.t)},`) ? null : ['words', `should be "${want}" over ${v.name} at ${hm41(ev.t)}`];
  }
  const numWord42 = (n) => { for (const x of [n]) { const s = WORDS[x]; if (s) return s; } return String(n); };
  function chkWarn(p, m, said) {
    const V = m[1], T = m[2], e = warnEv42(V, T), v = vil(p);
    if (!e) return ['no-heron', `no heron was sent over ${V} at ${T}`];
    if (!v || v.name !== V) return ['not-theirs', `${p.name} is of ${v ? v.name : 'no village'}`];
    const seen = warnSeen42.get(`${p.id}:${e.t}`); if (seen && (!seen.out || Math.hypot(seen.x - e.x, seen.z - e.z) > 60.05)) return ['not-seen', `${p.name} was ${seen.out ? `${f1(Math.hypot(seen.x - e.x, seen.z - e.z))} m off` : 'indoors or asleep'} as it came`];
    const key = harmKey42(e); if (m[3] ? key !== '' : HARM42[m[4]] !== key) return ['wrong-harm', `the Chronicle has ${key || 'no harm'}`];
    const tail = m[5], t = p.task; if (!tail || !said) return null;
    const steps = (t && t.steps) || [], into = (steps.find((x) => x[0] === 'in') || [])[1], hm = C.home(p);
    if (tail === 'Keeping watch') return key === 'wolves' && p.age >= ADULT && steps.some((x) => x[0] === 'do' && x[2] === 'guard') ? null : ['not-watching', `${p.name} (${Math.floor(p.age)}) is ${t ? t.k : 'idle'}`];
    if (tail === 'Going to fight it') return key === 'fire' && p.age >= ADULT && steps.some((x) => x[0] === 'fx' && x[1] === 'douse') ? null : ['not-fighting', `${p.name} is ${t ? t.k : 'idle'}`];
    if (tail === 'Going in') return hm && into === hm.id ? null : ['not-home', `going into #${into || 'nowhere'}`];
    if (tail === 'Going in under the nearest roof') { const b = into && S.buildings.find((x) => x.id === into); return b && b.v === p.village && !(hm && hm.id === b.id) ? null : ['not-a-roof-of-theirs', `going into #${into || 'nowhere'}`]; }
    if (tail === 'Gathering what there is') return key === 'hunger' && steps.some((x) => x[0] === 'fx' && x[1] === 'gather') ? null : ['not-gathering', `${p.name} is ${t ? t.k : 'idle'}`];
    if (tail === 'Nothing left to gather near') return key === 'hunger' && !S.nodes.some((o) => o.type === 'bush' && o.n >= 3 && !(o.res > S.t) && dist(p, [o.x, o.z]) < 44) ? null : ['bush-near', 'a bush with berries was within 44 m'];
    return null;
  }
  function chkWarnWhy(p, label, why) {
    const m = why.match(RE_WARN_WHY); if (!m) return ['unknown-form', why];
    const e = warnEv42(m[1], m[2]); if (!e) return ['no-heron', `no heron was sent over ${m[1]} at ${m[2]}`];
    const key = harmKey42(e), d = e.d;
    if (m[3]) return key ? ['wrong-harm', `the Chronicle has ${key}`] : label === 'wonder at the heron' ? null : ['label', label];
    if (m[4]) return key === 'wolves' && +m[4] === d.n && m[5] === m[1] ? null : ['wrong-harm', `the Chronicle has ${key} at ${d.n}`];
    if (m[6]) return key === 'fire' && +m[6] === d.n && m[7] === m[1] ? null : ['wrong-harm', `the Chronicle has ${key} at ${d.n}`];
    if (m[8]) return key === 'hunger' && +m[8] === d.n ? null : ['wrong-harm', `the Chronicle has ${key} at ${d.n}`];
    return HARM42[m[9]] === key ? null : ['wrong-harm', `the Chronicle has ${key}`];
  }
  function calmRes(ev, pre, cameOut) {
    const storm = /^The storm over /.test(ev.text), V = (ev.text.match(/^The storm (?:gathering )?over (.+?) (?:broke up|faded) at/) || [])[1];
    if (storm ? !pre.storm : pre.storm || !(pre.m >= 1) || pre.calm > ev.t) return ['nothing-to-calm', storm ? 'no storm was on' : pre.storm ? 'a storm was on' : `the lightning's measure was ${pre.m.toFixed(2)}`];
    if (storm && (ev.text.match(/only a light (rain|snow) was left\./) || [])[1] !== S.weather.kind) return ['still', `the sky is ${S.weather.kind}`];      // (build 58: a light snow in air at freezing)
    const l = w.hand ? w.hand().lightning : null; if (l && l.m > 1e-9) return ['measure', `the lightning's measure is ${l.m.toFixed(2)}`];
    if (!ev.text.includes(` at ${hm41(ev.t)}, calmed`)) return ['wrong-time', `it was ${hm41(ev.t)}`];
    const u = S.villages.filter((x) => x.pop > 0 && Math.hypot(x.x - ev.x, x.z - ev.z) < 45).sort((a, b) => Math.hypot(a.x - ev.x, a.z - ev.z) - Math.hypot(b.x - ev.x, b.z - ev.z))[0];
    if (V !== (u ? u.name : 'the valley')) return ['where', `the village nearest is ${u ? u.name : 'none'}`];
    const n = sayN(ev.text, /\. (\S+) came out from under/); return Math.max(0, n) === cameOut ? null : ['count', `${cameOut} came out`];
  }
  function chkCalm(p, T) {
    const t = p.task; if (!t || t.k !== 'calmed') return ['not-coming-out', `${p.name} is ${t ? t.k : 'idle'}`];
    const e = S.events.slice(-40).reverse().find((x) => x.type === 'calm' && hm41(x.t) === T); return e || (calmPre42.at === S.t && hm41(S.t) === T) ? null : ['no-calm', `no storm was calmed at ${T}`];
  }
  function chkEased(p, m, said) {
    if (m[1] != null) { const c = p.sick, rec = eased42.get(p.id); const ok = c && c.eased ? hm41(c.eased[0]) === m[2] && illWord42(c.k) === m[1] : rec && rec[0] === m[2] && rec[1] === m[1];
      if (!ok) return ['not-eased', c ? `${p.name}'s ${illWord42(c.k)}${c.eased ? ` eased at ${hm41(c.eased[0])}` : ' was not eased'}` : `${p.name} is not sick`];
      if (c && c.eased) eased42.set(p.id, [m[2], m[1]]);
      return m[3] && (!p.task || p.task.k !== 'eased') ? ['not-sitting-up', `${p.name} is ${p.task ? p.task.k : 'idle'}`] : null; }
    const q = named(m[4], p); if (!q) return ['no-such-person', m[4]];
    const c = q.sick; if (!c || !c.eased || hm41(c.eased[0]) !== m[6] || illWord42(c.k) !== m[5]) return ['not-eased', `${q.name}'s case was not eased at ${m[6]}`];
    if (!said) return null;
    return (q.in ? p.in === q.in : !p.in && dist(p, q) < 4.05) ? null : ['not-beside', brief(q, p)];
  }
  // (build 45) keeping apart from the sick. What p knows of q's sickness is read from the record the sim keeps with the case
  // (each entry checked as it is written: knew-sick), and the words for since when from when p first knew.
  const SINCE45 = '(since last night|since this morning|since this afternoon|since this evening|since yesterday|for days)';
  const RE_APART45 = new RegExp(`^(Sitting apart from|Moving away from|Working apart from) (\\S+): (she|he) has been (.+?) ${SINCE45}\\.$`);
  const RE_KINBY45 = new RegExp(`^Sitting by (\\S+) though (she|he) has been (.+?) ${SINCE45}: (she|he) is my (\\w+)\\.$`);
  const RE_SAWTO45 = new RegExp(`^Saw to (\\S+), though (she|he) has been (.+?) ${SINCE45}: (she|he) (?:is my (\\w+)|needed seeing to)\\.$`);
  const kinOf45 = (p, q) => (p.spouse === q.id ? (q.sex === 'f' ? 'wife' : 'husband') : p.mother === q.id ? 'mother' : p.father === q.id ? 'father' : q.mother === p.id || q.father === p.id ? (q.sex === 'f' ? 'daughter' : 'son') : (p.mother && p.mother === q.mother) || (p.father && p.father === q.father) ? (q.sex === 'f' ? 'sister' : 'brother') : '');
  const sickName45 = (name, p) => { const all = S.people.filter((q) => !q.gone && q.name === name); return all.find((q) => q.sick && q.sick.s && q.village === p.village) || all.find((q) => q.sick && q.sick.s) || all[0] || null; };
  // (q is sick with something catching, p knows it, and the words say what and since when as p knows it)
  function knew45(p, q, pron, ing, since) {
    if (!q) return ['no-such-person', 'nobody of that name'];
    const c = q.sick; if (!c || !c.s || !ILL[c.k] || !ILL[c.k].catch) return ['not-sick', `${q.name} is ${c ? `sick with ${c.k}, which is not catching` : 'not sick'}`];
    if (ILL[c.k].ing !== ing) return ['wrong-illness', `${q.name} is ${ILL[c.k].ing}`];
    if (pron !== (q.sex === 'f' ? 'she' : 'he')) return ['pronoun', `${q.name} is ${q.sex === 'f' ? 'a woman' : 'a man'}`];
    const k = (c.kn || []).find((x) => x[0] === p.id); if (!k) return ['unknown', `${p.name} does not know ${q.name} is sick`];
    if (k[2] > S.t + 1e-6 || k[2] < c.t0 - 1e-6) return ['when', `known from ${clock(k[2])}, the case from ${clock(c.t0)}`];
    const words = C.sinceWhen(k[2]); return words === since ? null : ['since', `${p.name} knew of it ${words}`];
  }
  function chkApart45(p, m) {
    const q = sickName45(m[2], p), r = knew45(p, q, m[3], m[4], m[5]); if (r) return r;
    if (kinOf45(p, q)) return ['own', `${q.name} is ${p.name}'s ${kinOf45(p, q)}`];
    const t = p.task;
    if (m[1] === 'Working apart from') return t && q.task && t.k === q.task.k && t.j !== undefined && t.j === q.task.j ? null : ['not-same-job', `${q.name}: ${q.task ? q.task.k : 'idle'}, ${p.name}: ${t ? t.k : 'idle'}`];
    const v = vil(p); if (!v) return ['no-village', p.name];
    // (one's place at the fire: the seat they hold there, else where they are; a place held for something else, such as
    // the place by the pot a bowl is taken from, is not where they sit)
    const sp = (x) => { const s = x.task && x.task.spot; return s && s.length > 3 && s[0] === `seat:${v.id}` ? [s[2], s[3]] : at(x); };
    const qs = q.task && q.task.spot, atFire = (qs && qs[0] === `seat:${v.id}`) || (!q.in && dist(q, hearth(v)) < 3.6);
    if (!atFire) return ['not-at-fire', brief(q, p)];
    if (m[1] === 'Sitting apart from') return dist(at(p), sp(q)) >= 3 ? null : ['not-apart', `${f1(dist(at(p), sp(q)))} m from ${q.name}`];
    const g = goal(p); if (dist(p, q) >= 3.6) return ['not-near', `${f1(dist(p, q))} m from ${q.name}`];
    return g && dist(g, sp(q)) >= 3 ? null : ['not-apart', g ? `going to ${f1(dist(g, sp(q)))} m from ${q.name}` : 'going nowhere'];
  }
  function chkKinBy45(p, m) {
    const q = sickName45(m[1], p), r = knew45(p, q, m[2], m[3], m[4]); if (r) return r;
    if (m[5] !== m[2]) return ['pronoun', m[5]];
    if (kinOf45(p, q) !== m[6]) return ['not-kin', `${q.name} is ${kinOf45(p, q) ? `${p.name}'s ${kinOf45(p, q)}` : 'not of their own'}`];
    return dist(p, q) < 3 ? null : ['not-by', `${f1(dist(p, q))} m from ${q.name}`];
  }
  function chkSawTo45(p, m) {
    const q = sickName45(m[1], p), r = knew45(p, q, m[2], m[3], m[4]); if (r) return r;
    if (m[5] !== m[2]) return ['pronoun', m[5]];
    if ((m[6] || '') !== kinOf45(p, q)) return ['not-kin', `${q.name} is ${kinOf45(p, q) ? `${p.name}'s ${kinOf45(p, q)}` : 'not of their own'}`];
    return (q.in ? p.in === q.in : !p.in && dist(p, q) <= 2.45) ? null : ['not-beside', brief(q, p)];
  }
  // (the record as it is written: p comes to know of q's sickness, by seeing it or being told by r)
  function knewRes45(q, p, how, by) {
    const c = q.sick; if (!c || !c.s || !ILL[c.k] || !ILL[c.k].catch) return ['not-sick', `${q.name} is not sick with anything catching`];
    if ((c.kn || []).some((x) => x[0] === p.id)) return null;                              // (known already: nothing is written)
    if (p.asleep) return ['asleep', `${p.name} is asleep`];
    if (how === 'saw') { if (q.in) return p.in === q.in && !p.io ? null : ['not-there', brief(q, p)]; return !p.in && !p.io && !q.asleep && !q.io && dist(p, q) < 10 ? null : ['out-of-sight', brief(q, p)]; }
    if (how === 'told') { const r = C.living(by); if (!r || !(c.kn || []).some((x) => x[0] === by)) return ['teller-did-not-know', r ? `${r.name} did not know` : 'nobody']; return !r.asleep && dist(p, r) <= 4.7 ? null : ['not-talking', brief(r, p)]; }
    return ['how', how];
  }
  function healRes(ev) {
    const m = ev.text.match(/^At (\d\d:\d\d), by your hand, (.+?) eased(?:\. (\S+)(?: and (\S+) others?)? saw it)?\.$/); if (!m) return ['words', ev.text];
    if (m[1] !== hm41(ev.t)) return ['wrong-time', `it was ${hm41(ev.t)}`];
    const ids = ev.d.ill || []; const parts = m[2].split(/, | and /);
    if (parts.length !== ids.length) return ['count', `${ids.length} eased, ${parts.length} named`];
    for (let i = 0; i < ids.length; i++) { const q = C.anyone(ids[i]), c = q && q.sick; if (!q || !c || !c.eased || c.eased[1] !== ev.id) return ['not-eased', `${q ? q.name : '#' + ids[i]}'s case was not eased by it`]; if (parts[i] !== `${q.name}'s ${illWord42(c.k)}`) return ['misnamed', `${q.name}'s ${illWord42(c.k)}`]; if (c.eased[3] > c.eased[2]) return ['worse', `${c.eased[2]} to ${c.eased[3]}`]; }
    const pts = ids.map((id) => C.anyone(id)), by = S.people.filter((c) => !c.gone && !c.asleep && !ids.includes(c.id) && pts.some((q) => (q.in ? c.in === q.in && !c.io : !c.in && !c.io && dist(c, q) < 4)));
    const n = m[3] ? 1 + (m[4] ? wordNum(m[4]) : 0) : 0; if (n !== by.length) return ['saw-it', `${by.length} were beside them awake`];
    return m[3] && !by.some((c) => c.name === m[3]) ? ['saw-it', `${m[3]} was not beside them`] : null;
  }
  // (a household's strikes, as the checker tallies them from the bolts it saw: household -> [[t, what]])
  const strikes41 = new Map();
  function movedRes(ev) {
    const d = ev.d, L = (strikes41.get(d.hh) || []).filter((x) => ev.t - x[0] < YEAR_H / 4);
    if (L.length < 3) return ['too-few', `the household was struck ${L.length} times this season`];
    if (d.n !== L.length) return ['wrong-count', `struck ${L.length} times, not ${d.n}`];
    const days = Math.max(1, Math.ceil((ev.t - L[0][0]) / 24 - 1e-9)); if (d.days !== days) return ['wrong-days', `the first was ${days} days before`];
    const nh = L.filter((x) => x[1][0] === 'b').length, said = ev.text.match(/their home (once|twice|\S+ times)/), w2 = (x) => (x === 'once' ? 1 : x === 'twice' ? 2 : wordNum(x.split(' ')[0]));
    if ((said ? w2(said[1]) : 0) !== nh) return ['wrong-home', `their home was struck ${nh} times`];
    const tot = ev.text.match(/: (\S+) times in /); if (tot && wordNum(tot[1]) !== L.length) return ['wrong-count', `said ${tot[1]} in all, struck ${L.length}`];
    const inD = ev.text.match(/ in (one day|\S+ days)\.$/), dd = inD ? (inD[1] === 'one day' ? 1 : wordNum(inD[1].split(' ')[0])) : -1; if (dd !== days) return ['wrong-days', `said ${inD ? inD[1] : 'nothing'}`];
    return null;
  }
  // the landing, as the sim finds it (C.landing would work out the shore first if it had not been; this only reads)
  const landingOf = (v) => { let top = null, td = 0; for (const s of v.shore || []) { const d = Math.hypot(s[0] - v.x, s[1] - v.z); if (!top || d < td || (d === td && (s[0] - top[0] || s[1] - top[1]) < 0)) { top = s; td = d; } } return top; };
  const RE_LISTEN = /^(?:(\S+) is telling .+\. (?:I have not heard it before|It is about me)\.|Listening to (?:(\S+)) tell .+\.|(\S+) is telling a tale! Running to hear it\.)$/;
  // Any line that names a living person in the present tense: they must be near (or where I am going must be). Lines whose
  // names other rules check are left to those rules (COVERED). The rest that name somebody who need not be near are let
  // through only for a reason, written beside each (REMOTE_WHY); a quoted tale is not a claim about now.
  // (named-near reads the line on the card; thoughts are read by the rules written for them in onNote)
  const REMOTE_WHY = [
    [/grave/, 'names the dead, or the grave of the one grieved: grave-grief checks whose grave'],
    [/when \S+ looked\b/, 'a sighting of the store passed on in talk names who looked, not someone said to be here (looked-self and ago-true check the sighting)'],
    [/ said (?:the|there) /, 'hearsay passed on in talk ("Asa said the jar had water in it") names who said it, not someone said to be here'],
    [/^Remembering |is dead/, 'names the dead'],
    [/to be wed/, '"Asa and I are to be wed.": a betrothal, true from the moment it is agreed, wherever the other is'],
    [/with child/, '"Asa is with child.": news, told to the father wherever he is'],
    [/says this is the place/, 'a thought of the founding party as they stop together, never a line on the card: the head is with them when it is thought'],
    [/^Walking to |^Leaving /, 'names a village ("Walking to Longwell for the festival.", "Leaving Longwell behind."), not a person; guest-hour checks the festival walk'],
    [/has begun a tale/, '"Asa has begun a tale. Mine can wait.": a thought (begun-tale checks it), never a line'],
    [/^Taking this straight to /, 'names whose building a load is for, a possessive place, not a person to be near'],
    [/^Told |^Heard /, 'a telling in the past: the title may name anyone, living or dead (told-n-listening checks who listened)'],
    [/^Sent /, 'names nobody ("Sent a stranger on their way.")'],
    [/^Celebrating the wedding of /, 'names the couple whose wedding the village keeps, wherever they stand in the crowd: wedding-dead checks they live'],
    [/^Could not (?:find|get to) |^Gave up going after /, 'a search that failed: the one sought is by its nature not found near'],
    [/ stopped teaching\.| (?:had|has) finished teaching\.| broke off the tale\./, 'written by release() at the instant the lesson or the tale ends, as the teacher\'s plan ends and before their next one is made, so nothing about where they go can be read yet; true by how it is written'],
    [/ taught us /, 'a lesson in the past: taught-us checks I was at it'],
    [/ came and saw to me\./, 'a tending in the past: heal-reach checks the healer was with me'],
    [/'s (hut|house|tent|field|store|oven|well|loom|smithy|pen|shrine|tower)/, 'a possessive place ("Asa\'s house") names an owner, not someone to be near'],    [/ at the new ground\.$| is back from the ground |^Staying in | told of the ground |^Back from the ground |^I told of the ground /, '(build 43) a trip to new ground: the scout named as they tell of it, wherever the listener is on the way (scout-said checks they are telling of it now); a telling in the past; staying, with a reason (stay-said checks it)'],
    [/ told of the land past the rim: | is back from (?:scouting )?past the rim\. | found (?:a |a thick |the )wood past the rim|^The wolves took |^\S+ did not wake from the cold|^\S+ fell among the rocks/, '(build 60) past the rim: a telling in the past; the scout named as they tell of it; one lost out there, told of by the one who saw it'],
  ];
  const REMOTE = new RegExp(REMOTE_WHY.map(([re]) => re.source).join('|'));
  const COVERED = /^((?:Nothing pressing\. )?Calling on |Playing with |Playing by |A good talk with |Words with |Listening to |\S+ is telling |\S+ is teaching (?:by the fire|at the hearth))|(by the fire|at the fire|at the hearth) with |^(?:Lying in the grass at the edge of the green|Sitting by the water|Passing the time at the well|Looking over the corn|Seeing what is left in the store|Standing at the edge of the wood) with |^Waiting for \S+ at (?:his|her) door\.$|^Waited, but \S+ did not come\.$|^\S+ was not at home\.$|^\S+ (?:had to go|went off|went in)\.$|^Waiting for .+ to play\.$|^Going over by \S+(?: \S+)? to play on\.$|^\S+ is coming home\.$|^\S+ (?:was asleep|could not come out|was busy|was out, and busy|was out in the (?:rain|snow)|had gone off|had gone in)\.$|^Had (?:a good talk|a word|words) with | had (?:a word|words) with me\b|^Fetching water for \S+\.$|^Giving \S+ water\.$|^Brought \S+ water\.$|^\S+ brought me water\.$/;
  const ASKED = /^(\S+) asked me to (?:play|join)\b|^Asked (.+?) to play\./;           // a past ask: checked once, when written
  const nameRe = new Map(), reName = (n) => nameRe.get(n) || nameRe.set(n, new RegExp(`(^|[^A-Za-z])${n}(?!'s)([^A-Za-z]|$)`)).get(n);
  function farNamed(p, text, reach = 10) {
    for (const q of S.people) {
      if (q === p || q.gone || q.age < WALKS || !q.name || !reName(q.name).test(text)) continue;      // (a babe in arms is wherever its carer is, and is moved with them only as its needs are worked out: where it is cannot be read without changing the world)
      const d = dist(p, q), g = phase(p) === 'go' || phase(p) === 'out' ? goal(p) : null, gd = g ? Math.hypot(g[0] - at(q)[0], g[1] - at(q)[1]) : 1e9;
      if (d > reach && gd > reach) return [d > 30 ? 'far' : 'apart', brief(q, p)];
    }
    return null;
  }
  // "Tend Asa: Asa is in a bad way.": a healer's job line, said as they set out and shown until the tending is done. It
  // names the patient wherever they are (the healer goes to where they are now, and after them if they walk off: heal-reach
  // checks the tending happens at their side), so it is no claim that they are near. What it says: my plan is to tend
  // them, and they are in a bad way. Read as a fever or a wound at all (the daily mending can take one a little under the
  // bar the job was posted at while the healer is on the way, never all the way to well); the dead are not read here
  // (the healer finds them so on getting there: "Asa is dead.").
  const RE_TEND = /^Tend (\S+): (\S+) is in a bad way\.$/;
  function chkTend(p, name) {
    const t = p.task, st = t && t.k === 'heal' ? t.steps.find((x) => x[0] === 'fx' && (x[1] === 'tendee' || x[1] === 'heal')) : null;
    if (!st) return ['tend-no-plan', `${p.name} is ${doingOf(p)}, not tending anyone`];
    const q = S.people.find((x) => x.id === st[2]) || C.anyone(st[2]);
    if (!q || q.name !== name) return ['tend-other', `${p.name}'s plan is to tend ${q ? q.name : '#' + st[2]}`];
    if (q.gone) return null;
    return !q.sick && !q.wounds.length ? ['tend-well', `${q.name} has no fever and no wound`] : null;
  }
  function chkNamed(p, m, text) {
    const tm = text.match(RE_TEND); if (tm && tm[1] === tm[2]) return chkTend(p, tm[1]);
    if (REMOTE.test(text) || COVERED.test(text) || ASKED.test(text)) return null;
    // (build 69: what one says aloud at a debate, 'Speaking for it: "..."', is a quote too: who it names need not be at
    // the fire ("There is bad blood between Cose and me."), and voice-why reads every word of it as it is said)
    if (/^Speaking (?:for|against) [^:]+: ".*"$/.test(text)) return null;
    // (build 72: a turn of talk at the fire, 'Saying to Q: "..."', likewise: Q must be near (and fire-turn holds Q to the
    // talk), but who the words name need not be ("Sove and Nory were wed today."); fire-said reads every word as it is spoken)
    if (/^Saying to \S+: ".*"$/.test(text)) return farNamed(p, text.replace(/: ".*"$/, '.'));
    return farNamed(p, text.replace(/“[^”]*”?/g, '').replace(/^Going to tell .+? (by the fire|at the hearth)\b/, 'Going to tell it $1').replace(/^Telling .+ ((?:to \S+ )?at the fire)\.$/, 'Telling it $1.').replace(/^(Going to tell|Telling|Told) .+? ((?:to \S+ )?in the (?:hall|net loft|shearing barn))\b/, '$1 it $2').replace(/^(Going to tell .+): \S+ (?:is|was) my own kin\.$/, '$1.'));      // (a tale's title is no claim about where the one it names is now; nor, build 73, is "Galia is my own kin", the teller's reason for the tale: kin-told reads that)
  }
  // In plain sight of p: awake, out of doors, within 30 m by day and 15 m in the dark (a centimetre inside it: one crossing
  // into sight this very millisecond has not been seen by the sim yet either; the "seen" claims are read with a centimetre
  // to spare the other way)
  const sightR = () => (w.sun().dark ? 15 : 30);
  const inSightOf = (q, p, r = sightR() - 0.01) => !!q && !q.gone && !q.asleep && !q.in && !q.io && q.age >= WALKS && dist(p, q) < r;
  // (the friend a call is about: the one the plan holds, if the name is theirs)
  const callTarget = (p, name) => { const id = p.task && p.task.friend, f = id ? S.people.find((q) => q.id === id && !q.gone) : null; return f && f.name === name ? f : named(name, p); };
  const nearestNamed = (p, name) => { let b = null, bd = 1e9; for (const q of S.people) if (!q.gone && q !== p && q.name === name) { const d = dist(p, q); if (d < bd) { bd = d; b = q; } } return b; };
  // "Ivo went off." / "Ivo went in.": Ivo has gone in, or off (as the sim's leaving() reads it: his walk, or where his plan takes
  // him, 3.4 m or more off); "went in": he is indoors, going in, or his plan takes him in at a door with no walk away first
  // ("went off": where they are, or where their walk takes them before they stop at something, 8 m or more from me; a few
  // steps is "stepped away")
  const farFrom = (h, p) => { const me = at(p); if (dist(h, me) >= 8 || (h.leg && Math.hypot(h.leg[3] - me[0], h.leg[4] - me[1]) >= 8)) return true; let walked = false; const t = h.task; if (t) for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] === 'go') { walked = true; if (Math.hypot(st[1] - me[0], st[2] - me[1]) >= 8) return true; continue; } if (st[0] === 'face' || st[0] === 'fx' || (st[0] === 'out' && !walked)) continue; if (walked || st[0] === 'in' || st[0] === 'out') break; } return false; };      // (their first walk, after a moment's standing)
  function chkWentOff(p, name, how) {
    const inn = how === 'went in', r = chkHadToGo(p, name); if (r) return r; const h = nearestNamed(p, name); if (!h) return null;
    if (how === 'went off' || how === 'stepped away') { if (h.in || (h.io && h.io[1] > 0)) return null; const far = farFrom(h, p); return how === 'went off' ? (far ? null : ['few-steps', `${brief(h, p)}; going no more than a few steps off`]) : far ? ['far-off', brief(h, p)] : null; }
    if (!inn) return null;
    if (h.in || (h.io && h.io[1] > 0)) return null; const t = h.task, a = at(h);
    if (t) for (let i = t.i; i < t.steps.length; i++) { const st = t.steps[i]; if (st[0] === 'in') return null; if (st[0] === 'go' && Math.hypot(st[1] - a[0], st[2] - a[1]) >= 4) break; }
    return ['not-in', brief(h, p)];
  }
  function chkHadToGo(p, name) {
    const h = nearestNamed(p, name); if (!h) return null;
    const me = at(p), lg = h.leg ? [h.leg[3], h.leg[4]] : null, g = goal(h), inOut = h.task && h.task.steps.slice(h.task.i).some((st) => st[0] === 'in' || st[0] === 'out');
    if (h.in || h.io || inOut || dist(p, h) >= 3.4 || (lg && Math.hypot(lg[0] - me[0], lg[1] - me[1]) >= 3.4) || (g && Math.hypot(g[0] - me[0], g[1] - me[1]) >= 3.4)) return null;
    return ['host-stayed', `${brief(h, p)}${h.task && h.task.spot ? `, holds ${h.task.spot[0]}` : ''}`];
  }
  // "Asa is coming home.": the caller sits at Asa's door (the call step holds which), and Asa walks a walk that ends by it or goes
  // in at it (or is going in at it now); in sight, when it is thought (seen)
  function chkComing(p, name, seen = true) {
    const q = callTarget(p, name); if (!q) return ['no-such-person', `nobody called ${name} is alive`];
    const t = p.task, c = t && t.steps.find((st) => st[0] === 'fx' && st[1] === 'call'), hid = c ? c[3] : null, me = at(p);
    if (q.io && q.io[0] === hid) return null;
    if (seen && !inSightOf(q, p, sightR() + 0.01)) return ['not-in-sight', brief(q, p)];
    const qt = q.task, st = q.leg && qt && qt.steps[qt.i], nx = qt && qt.steps[qt.i + 1];
    return st && st[0] === 'go' && (Math.hypot(st[1] - me[0], st[2] - me[1]) < 3.4 || (nx && nx[0] === 'in' && nx[1] === hid)) ? null : ['not-homeward', `${brief(q, p)}${st && st[0] === 'go' ? `; walking to (${f1(st[1])}, ${f1(st[2])}), ${f1(Math.hypot(st[1] - me[0], st[2] - me[1]))} m from me` : ''}`];
  }
  // "Playing on my own." / "Playing with Ivo.": no child within 3 m whose line names me is left out of mine
  const RE_SOLO = /^Playing(?: with .+?)?(?: by \S+| on the green)?\.$|^Playing on my own\.$/;
  function chkSolo(p, text) {
    const mine = playNames(text);
    for (const q of S.people) { if (q === p || q.gone || !playing(q) || dist(p, q) >= 3) continue; if (playNames(q.say).includes(callsBy(q, p)) && !mine.includes(callsBy(p, q))) return [mine.length ? 'left-out' : 'alone', brief(q, p)]; }
    return null;
  }
  // the gathering and its fire, as said: the village keeps that gathering, within the hour or under way as said, and the
  // fire is out, or will be out by the hour it ends: the fuel burns down by one on each hour (C.hourly), so a fire with
  // fuel f is out on the f-th hour from now, a part of one counting whole (build 27 r2: fuel read as hours from this minute
  // gave a fire lit at 16:31 with six until 22:31, where it is out at 22:00)
  const outAt = (f) => Math.floor(S.t + 1e-9) + (f > 0 ? Math.ceil(f - 1e-9) : 0);
  const chkGatherFire = (p, m) => {
    const v = vil(p), g = v && v.gather, k = m[1], soon = m[2] === 'about to begin', out = /out$/.test(m[3]), f = v ? v.fuel : 0;
    if (!g) return ['no-gathering', 'the village keeps nothing now'];
    if (g.kind !== k) return ['other-gathering', `the village keeps a ${g.kind}`];
    if (soon ? !(S.t >= g.at - 1 && S.t < g.at) : !(S.t >= g.at && S.t < g.until)) return ['not-then', `the ${g.kind} is from ${clock(g.at)} to ${clock(g.until)}; it is ${clock(S.t)}`];
    if (out) return f > 0 ? ['burning', `the fire had fuel ${f1(f)}`] : null;
    return !(f > 0) ? ['out', 'the fire was out'] : outAt(f) > g.until ? ['would-last', `the fire had fuel ${f1(f)}, out at ${clock(outAt(f))}, the ${g.kind} ending at ${clock(g.until)}`] : null;
  };
  const SAY = [
    { id: 'play-partner', re: RE_PLAY, f: chkPlay }, { id: 'play-partner', re: RE_PLAYBY, f: chkPlay }, { id: 'play-mutual', re: RE_PLAY, f: chkMutual }, { id: 'play-apart', re: RE_PLAY, f: chkPlayApart },
    { id: 'fire-names', re: RE_FIRENAMES, f: chkFireNames }, { id: 'fire-all', re: RE_FIRELINE, f: chkFireAll },
    { id: 'place-agree', re: /^(?:Sitting|Eating|Lying|Passing|Looking|Seeing|Standing|Warming)\b/, f: (p, m, text) => chkPlaceAgree(p, text) },
    { id: 'by-the-fire', re: /^(?!Told |Taught |“).*by the fire|^Warming my hands at the fire\.$/i, f: chkByFire },      // (a quoted tale is not a claim about now: tale-quote has it)
    { id: 'door-names', re: RE_DOOR, f: (p, m) => chkDoorNames(p, m) }, { id: 'door-all', re: RE_DOOR, f: (p, m) => chkDoorAll(p, m) },
    { id: 'row-names', re: RE_ROW, f: (p, m) => chkDoorNames(p, m, rowPre(m)) }, { id: 'row-all', re: RE_ROW, f: (p, m) => chkDoorAll(p, m, rowPre(m)) },
    { id: 'door-near', re: /^Sitting at .+ door.*, near the (fire|hearth)\.$/, f: (p, m) => { const v = vil(p); if (!v) return ['no-village', brief(p, p)]; const sp = p.task && p.task.spot, a = sp && sp.length > 3 && sp[0].startsWith('door:') ? [sp[2], sp[3]] : at(p), d = dist(a, hearth(v));
      return d >= 6.05 ? ['far', `${p.name}'s place is ${f1(d)} m from the hearth`] : (v.fuel > 0) !== (m[1] === 'fire') ? [v.fuel > 0 ? 'fire-burns' : 'fire-out', `the fire ${v.fuel > 0 ? 'burns' : 'is out'}`] : null; } },
    { id: 'indoors-why', re: /^(?:Sitting|Told .+) in the (hall|net loft|shearing barn)\.$/, f: (p, m) => chkIndoors69(S, vil(p), m[1], null, p) },      // (build 69)
    { id: 'indoors-line', re: /^(?:Sitting indoors|Warming up indoors|Sheltering indoors from the (?:wolves|storm|lightning))\.$/, f: (p) => (p.in && !(p.io && p.io[1] < 0) ? null : ['out-of-doors', `${doingOf(p)}${p.io ? ', in a doorway' : ''}`]) },
    { id: 'cold-line', re: /^Cold to the bone\./, f: chkCold }, { id: 'cold-fire-out', re: /^Cold, and the fire is out\./, f: chkColdOut },
    { id: 'waiting-for', re: /^Waiting for (\S+) at (?:his|her) door\.$/, f: (p, m) => { const q = named(m[1], p), t = p.task, st = t && t.steps.find((x) => x[0] === 'fx' && x[1] === 'call'); if (!q || !st) return null; return q.in === st[3] && !q.io ? ['at-home', `${brief(q, p)}, in at home`] : !q.in && !q.leg && dist(p, q) < 3.4 ? ['at-the-door', brief(q, p)] : null; } },
    { id: 'coming-home', re: /^(\S+) is coming home\.$/, f: (p, m) => chkComing(p, m[1], false) },
    { id: 'waiting-in-sight', re: /^Waiting for (\S+) at (?:his|her) door\.$/, f: (p, m) => { const q = callTarget(p, m[1]); return !p.in && !p.io && inSightOf(q, p) ? ['in-sight', brief(q, p)] : null; } },
    { id: 'play-solo-false', re: RE_SOLO, f: (p, m, text) => chkSolo(p, text) },
    { id: 'calling-on-empty', re: /^(?:Nothing pressing\. )?Calling on (\S+)\.$/, f: (p, m) => { const q = named(m[1], p); if (!q || phase(p) !== 'do') return null; return q.in || dist(p, q) < 6 ? null : ['not-there', brief(q, p)]; } },
    { id: 'play-waiting', re: /^Waiting for (.+) to play\.$/, f: chkPlayWaiting }, { id: 'play-moving', re: /^Going over by (\S+(?: \S+)?) to play on\.$/, f: chkPlayMoving },
    { id: 'nothing-pressing', re: /nothing pressing/i, f: chkPressing }, { id: 'warm-sun', re: /^Warm sun/, f: chkSun },
    { id: 'going-at', re: RE_GOING, f: chkGoing },
    { id: 'listen-teller', re: RE_LISTEN, f: (p, m) => { const r = tellerOf(p, m[1] || m[2] || m[3]); return r && r[0] !== 'just-ended' ? r : null; } },
    { id: 'listen-after-tale', re: RE_LISTEN, f: (p, m) => { const r = tellerOf(p, m[1] || m[2] || m[3]); return r && r[0] === 'just-ended' ? r : null; } },
    { id: 'listen-teacher', re: /^(?:(\S+) is teaching (?:by the fire|at the hearth)\. Going to listen|Listening to (\S+) teach)\.$/, f: (p, m) => chkTeach(p, [m[0], m[1] || m[2]]) },
    { id: 'fire-turn', re: /^(?:Saying to (\S+): ".+"|Hearing (\S+) out\.)$/, f: (p, m) => { const nm0 = m[1] || m[2], q = S.people.find((x) => x !== p && !x.gone && x.village === p.village && (x.name === nm0 || callsBy(p, x) === nm0) && dist(p, x) < 4.7); if (!q) return ['nobody-there', `no ${nm0} within 4.7 m`]; if (q.asleep || q.in) return ['not-about', `${q.name}: ${doingOf(q)}`]; return q.act === 'talk' || saysName(q, p) ? null : ['partner-not-at-it', `${q.name}: ${doingOf(q)}`]; } },
    { id: 'tale-quote', re: /^“/, f: chkQuote }, { id: 'talk-say', re: /^(Talking with|Having a word with|Came to blows with) (\S+)\.$/, f: chkTalking },
    { id: 'wedding-dead', re: /^Celebrating the wedding of /, f: (p, m, text) => { const g = vil(p)?.gather; if (!g || g.kind !== 'wedding' || g.say !== text) return null; const gone = [g.a, g.b].filter((id) => !S.people.some((q) => q.id === id && !q.gone)); return gone.length ? ['partner-dead', `${gone.map((id) => C.anyone(id)?.name ?? '#' + id).join(' and ')} ${gone.length > 1 ? 'are' : 'is'} dead`] : null; } },
    { id: 'bowl-pot', re: /^Taking a bowl from the pot\.$/, f: (p) => { const t = p.task, v = vil(p); if (!t || t.k !== 'eat' || !t.bowl || p.meal !== 'stew') return ['no-bowl', `${doingOf(p)}, meal ${p.meal || 'none'}; the pot holds ${v ? f1(v.stock.stew) : '?'}`]; return v && phase(p) === 'do' && dist(p, hearth(v)) > 4.6 ? ['not-at-pot', `${f1(dist(p, hearth(v)))} m from the hearth`] : null; } },
    { id: 'body-store', re: /^Carrying this back to the store\.$/, f: (p) => (p.carry && p.carry[0] === 'body' ? ['body-to-the-store', `${p.name} is carrying the body of ${C.anyone(p.carry[2])?.name ?? 'someone'} to the store`] : null) },
    { id: 'named-near', re: /[A-Z]/, f: chkNamed },
    { id: 'abed-why', re: RE_ABED, f: (p, m) => chkAbedLine(p, m) },
    { id: 'water-said', re: RE_WATER_SAID, f: (p, m) => chkWaterSaid(p, m) },
    { id: 'store-claim', re: /the water jar is|the woodpile is down|the woodpile is at|the woodpile was at|the store will not last|the store is thinner|a winter to lay in|the pot is (empty|nearly)|the water jar was|the woodpile was down|a fortnight's food|the store was thinner|the store was well stocked|the pot was (empty|nearly)/, f: (p, m, text) => chkStore(p, text) },
    { id: 'shelter-said', re: RE_SHEL, f: (p, m, text) => chkShel(p, m, text, false) }, { id: 'shelter-said', re: /^Out of doors, with nowhere to go in\.$/, f: (p) => chkRoofless(p, false) },
    { id: 'roof-said', re: RE_ROOF, f: (p, m) => chkRoofLit(p, m[1]) }, { id: 'moved-said', re: RE_MOVED, f: (p, m) => chkMoved(p, m) },
    { id: 'calm-out', re: RE_CALM, f: (p, m) => chkCalm(p, m[1]) }, { id: 'warn-line', re: RE_WARN, f: (p, m) => chkWarn(p, m, false) }, { id: 'heal-line', re: RE_EASED, f: (p, m) => chkEased(p, m, false) },      // (build 42)
    { id: 'scout-said', re: RE_SCOUT43, f: chkScout43 }, { id: 'leave-said', re: RE_LEAVE43, f: leaveRes },      // (build 43)
    { id: 'far-said', re: RE_FAR60, f: chkFar60 },      // (build 60)
    { id: 'tent-said', re: RE_TENT62, f: chkTentSaid },      // (build 62)
    { id: 'leave-said', re: /^Waiting for (\S+) at the new ground\.$/, f: (p, m) => { if (!(p.task && p.task.k === 'settle')) return null; const u = S.villages.find((x) => x.id === p.settling), t = u && u.came && trip43(u.came), l = t && anyone43(t.lead); return !u ? ['not-leaving', `${p.name} is settling nowhere`] : !l || l.name !== m[1] ? ['not-lead', `${l ? l.name : 'nobody'} leads them`] : l.settling !== u.id ? ['arrived', `${l.name} is no longer on the way`] : dist(p, [u.x + 0.5, u.z + 0.5]) > 8 ? ['not-there', `${p.name} is ${f1(dist(p, [u.x + 0.5, u.z + 0.5]))} m from the new ground`] : null; } },
  ];

  // ---- a thought, the instant it is written ----
  const pending = [], going = new WeakMap(), askedFor = [], asks = new Map(), guests = new Map();
  function onNote(p, e) {
    const text = e[1]; let m;
    if (ILL && (m = text.match(RE_ABED))) event('abed-why', p, text, chkAbedLine(p, m), e);
    if (ILL && (m = text.match(RE_WATER_SAID))) event('water-said', p, text, chkWaterSaid(p, m, true), e);
    if (C.shelter && (m = text.match(RE_SHEL))) event('shelter-said', p, text, chkShel(p, m, text, true), e);      // (build 41)
    if (C.calmAt && (m = text.match(RE_CALM))) event('calm-out', p, text, !calmPre42.shel.has(p.id) ? ['not-sent', `${p.name} was not in out of it`] : (/^The storm broke up/.test(text) !== calmPre42.storm) ? ['storm-or-not', calmPre42.storm ? 'a storm was on' : 'no storm was on'] : hm41(S.t) !== m[1] ? ['wrong-time', `it is ${hm41(S.t)}`] : null, e);      // (build 42)
    if (C.warnAt && (m = text.match(RE_WARN))) event('warn-line', p, text, chkWarn(p, m, true), e);
    if (C.healAt && (m = text.match(RE_EASED))) event('heal-line', p, text, chkEased(p, m, true), e);
    if (C.hastenAt && (m = text.match(/^My work is going faster than it should\. Done (in half the time|in \d+% of the time)\.$/))) { const hx = p.task && p.task.hx, ev = hx && C.eventById(hx[0]); event('hasten-mind', p, text, !hx || !ev || ev.type !== 'hastened' || ev.who[0] !== p.id ? ['not-hastened', `${p.name}'s task is not hastened`] : Math.abs(ev.t - S.t) > 1e-9 ? ['not-now', `hastened at ${clock(ev.t)}`] : m[1] !== share56(hx[2]) ? ['share', share56(hx[2])] : null, e); }
    if (C.blessAt && (m = text.match(/^A blessing came down on (.+)\. Our work goes faster until (\d\d:\d\d)\.$/))) { const v = vil(p), b = v && v.bless; event('bless-mind', p, text, !v || v.name !== m[1] ? ['not-theirs', `${p.name} is of ${v ? v.name : 'no village'}`] : !b || b.from !== S.ms ? ['no-blessing', `no blessing came down on ${v.name} now`] : p.asleep || dist(p, hearth(v)) >= 30 ? ['not-seen', `${p.name} was ${p.asleep ? 'asleep' : `${Math.round(dist(p, hearth(v)))} m from its fire`}`] : m[2] !== hm56(b.until) ? ['until', hm56(b.until)] : null, e); }
    if (C.tripHour && (m = text.match(/^Staying in (.+?): (.+)\.$/))) event('stay-said', p, text, chkStay43(p, m), e);      // (build 43)
    if (C.worksRead && /^Not carrying /.test(text)) event('hold-why', p, text, chkHold65(S, C, vil(p), text), e);      // (build 65)
    // (build 69) under the great roof: going in to sit, a gathering kept there, a tale told there
    if (C.worksRead && (m = text.match(/^(?:Nothing pressing\. )?Going to sit in the (hall|net loft|shearing barn), out of the (rain|snow|cold)\.$/))) event('indoors-why', p, text, chkIndoors69(S, vil(p), m[1], m[2], null), e);
    else if (C.worksRead && (m = text.match(/ In the (hall|net loft|shearing barn), out of the (rain|snow|cold)\.$/))) event('indoors-why', p, text, chkIndoors69(S, vil(p), m[1], m[2], null), e);
    else if (C.worksRead && (m = text.match(/^Going to tell .+? in the (hall|net loft|shearing barn)(?:, out of the (rain|snow|cold))?: /))) event('indoors-why', p, text, chkIndoors69(S, vil(p), m[1], m[2] || null, p), e);
    else if (C.worksRead && (m = text.match(/^Telling .+ in the (hall|net loft|shearing barn)\.$/))) event('indoors-why', p, text, chkIndoors69(S, vil(p), m[1], null, p), e);
    if (C.worksRead && (m = text.match(RE_TALLY65))) event('steward-tally', p, text, chkTally65(S, C, vil(p), m), e);
    if (C.knowsSick && (m = text.match(RE_APART45))) event('apart-said', p, text, chkApart45(p, m), e);      // (build 45)
    if (C.knowsSick && (m = text.match(RE_KINBY45))) event('kin-by-sick', p, text, chkKinBy45(p, m), e);
    if (C.knowsSick && (m = text.match(RE_SAWTO45))) event('tend-though', p, text, chkSawTo45(p, m), e);
    if (C.tripHour && text === p.say && p.task && p.task.i === 0 && !p.task.t1 && (m = text.match(RE_SCOUT43))) event('scout-said', p, text, chkScout43(p, m), e);
    if (C.tripHour && text === p.say && p.task && p.task.i === 0 && !p.task.t1 && (m = text.match(RE_LEAVE43))) event('leave-said', p, text, leaveRes(p, m), e);
    if (C.shelter && /^(?:The storm has passed|The sky is quiet again)\.$/.test(text)) event('storm-passed', p, text, S.shel ? ['still-on', 'the shelter is still on'] : S.weather.kind === 'storm' ? ['storm', 'it is storming'] : null, e);
    const planTime = text === p.say && p.task && p.task.i === 0 && !p.task.t1;       // a plan just made: what it says, as it is said
    if ((m = text.match(RE_PLAY))) event('play-said', p, text, planTime ? playSaidAtPlan(p, m) : playSaidNow(p, m), e);
    if (planTime) {
      if (/by the fire/.test(text) && !/^Told /.test(text)) { const v = vil(p); event('fire-lit-said', p, text, v && !(v.fuel > 0) ? ['fire-out', `the fire was out (at ${clock(S.t)}, ${f1(S.weather.temp)} degrees)`] : null, e); }
      if (STORE.some(([re]) => re.test(text))) event('store-claim-said', p, text, chkStore(p, text, true), e);
      if ((m = text.match(/^Going to (.+)'s grave\.$/))) {
        const gr = p.th.find((t) => t[0] === 'grief'), id = gr && gr[3], ev = typeof id === 'number' ? S.events.find((x) => x.id === id) : id && id.who ? id : null, dead = ev && ev.who.length ? C.anyone(ev.who[0]) : null;
        if (m[1] === 'the' || !gr) event('grave-grief', p, text, [m[1] === 'the' ? 'no-name' : 'not-grieving', m[1] === 'the' ? 'the grave has no name on the line' : `${p.name} is grieving nobody`], e);
        else if (dead) event('grave-grief', p, text, dead.name === m[1] ? null : ['other-grave', `${p.name} is grieving ${dead.name}`], e);
      }
      // a teller decides to tell because children asked: who could have been asking, at this instant
      if ((m = text.match(/^Going to tell .+: (.+) asked for one\.$/))) {
        const v = vil(p), ids = new Set();
        if (m[1] === 'the children' && v) { const h = hearth(v); for (const q of S.people) if (q !== p && !q.gone && !q.in && !q.io && !q.asleep && !q.leg && q.age < 13 && Math.max(Math.abs(q.x - h[0]), Math.abs(q.z - h[1])) < 7 && (q.rel[p.id]?.a ?? 0) > 0.1) ids.add(q.id); }
        else for (const n of listOf(m[1])) { const q = named(n, p); if (q) ids.add(q.id); }
        (asks.get(p.id) || asks.set(p.id, []).get(p.id)).push({ ms: S.ms, ids });
      }
    }
    if ((m = text.match(/^Walking to (.+) for the (festival|dedication)\.$/))) {
      // (build 67: or a dedication of a settlement's first work, to which its neighbours are asked too: works.js)
      const host = S.villages.find((v) => v.name === m[1]), g = host && host.gather, kind = m[2] === 'dedication' ? 'raising' : 'festival';
      if (!g || g.kind !== kind) event('guest-hour', p, text, ['no-festival', `${m[1]} keeps no ${m[2]} today`], e);
      else { event('guest-hour', p, text, S.t < g.at - 3 ? ['set-out-early', `set out at ${clock(S.t)}; the festival begins at ${clock(g.at)}`] : null, e); guests.set(p, { task: p.task, g, e, text }); }
    }
    if ((m = text.match(/^(\S+) (?:stopped to talk|and I did not see eye to eye|had (?:a word|words) with me(?: (.+))?)\.$/))) {
      const x = named(m[1], p);
      event('stopped-to-talk', p, text, !x ? ['no-such-person', m[1]] : cheb(p, x) >= 5.01 ? ['far', brief(x, p)] : x.asleep ? ['asleep', brief(x, p)] : null, e);
      const busy = busyWas(p);
      if (m[2]) event('busy-word', p, text, busy === BUSYSAID[m[2].replace(/^as I /, 'as she ').replace(/^at my /, 'at her ')] ? null : ['not-so', `${p.name} (who was talked to) was ${doingOf(p)}`], e);
      else event('talk-while-busy', p, text, busy ? [busy, `${p.name} (who was talked to) was ${doingOf(p)}`] : null, e);
    }
    // a call's end, and the waiting: what is said of the friend is so, and one in plain sight is not said to be away
    if ((m = text.match(/^(\S+) (had to go|went off|went in|stepped away)\.$/))) event('went-off', p, text, m[2] === 'had to go' ? ['necessity', `why ${m[1]} went is said as if known`] : chkWentOff(p, m[1], m[2]), e);
    if ((m = text.match(/^(\S+) is coming home\.$/))) event('coming-home-said', p, text, chkComing(p, m[1]), e);
    if ((m = text.match(/^(?:Nothing pressing\. )?Going in out of the (rain|snow)\.$|^It has come on to (rain|snow)\.$/))) { const k = m[1] || m[2], wk = S.weather.kind; event('wet-said', p, text, (k === 'rain' ? wk === 'rain' || wk === 'storm' : wk === 'snow') ? null : ['weather', `the weather was ${wk}`], e); }
    if ((m = text.match(/^(?:(\S+) was not at home|Waited, but (\S+) did not come)\.$/))) {
      const q = callTarget(p, m[1] || m[2]), c = p.task && p.task.steps.find((st) => st[0] === 'fx' && st[1] === 'call'), hid = c ? c[3] : null;      // (one in their own doorway, coming out or going in, is at home)
      event('not-home-in-sight', p, text, !p.in && !p.io && inSightOf(q, p) ? ['in-sight', brief(q, p)] : q && q.io && hid != null && q.io[0] === hid ? ['in-doorway', brief(q, p)] : null, e);
    }
    if ((m = text.match(/^(\S+) (was asleep|could not come out|was busy|was out, and busy|was out in the (?:rain|snow)|had gone off|had gone in)\.$/))) {
      const q = m[2] === 'had gone off' || m[2] === 'had gone in' ? nearestNamed(p, m[1]) : callTarget(p, m[1]), k = m[2];
      const res = !q ? null : k === 'was asleep' ? (q.asleep ? null : ['awake', brief(q, p)]) : k === 'could not come out' || k === 'had gone in' ? (q.in ? null : ['not-indoors', brief(q, p)]) : k === 'was busy' ? (dist(p, q) <= 3.5 ? null : ['not-there', brief(q, p)])
        : k === 'was out, and busy' ? (inSightOf(q, p, sightR() + 0.01) ? null : ['not-in-sight', brief(q, p)])
        : k.startsWith('was out in the') ? (!inSightOf(q, p, sightR() + 0.01) ? ['not-in-sight', brief(q, p)] : S.weather.kind === 'clear' || (S.weather.kind === 'snow') !== k.endsWith('snow') ? ['weather', `the weather was ${S.weather.kind}`] : null) : (!q.in && !q.io && dist(p, q) < 3.4 ? ['still-here', brief(q, p)] : null);
      event('call-end', p, text, res, e);
    }
    if ((m = text.match(/^Had a good talk with (\S+)\.$/))) {
      const t = p.task, st = t && t.steps[t.i], pr = t && t.steps[t.i - 1], q = named(m[1], p), talked = (x) => x && x[0] === 'do' && x[2] === 'talk';
      event('good-talk-real', p, text, !(talked(st) || (st && st[0] === 'fx' && st[1] === 'talked' && talked(pr))) ? ['no-talk-seen', `${p.name} was ${doingOf(p)}${q ? `; ${brief(q, p)}` : ''}`] : !q ? ['no-such-person', m[1]] : dist(p, q) > 3.5 ? ['apart', brief(q, p)] : null, e);
    }
    if ((m = text.match(/^(?:Had a good talk with (\S+)|(\S+) stopped to talk|Had a word with (\S+?)(?: .+)?|(\S+) had a word with me(?: .+)?)\.$/))) { const q = named(m[1] || m[2] || m[3] || m[4], p), b = q && blows.get(pairOf(p, q)); event('blows-said', p, text, b != null && S.ms - b <= 30000 ? ['came-to-blows', `${p.name} and ${q.name} came to blows ${f1((S.ms - b) / 1000)} s before`] : null, e); }
    if ((m = text.match(/^Had (?:a word|words) with (\S+?)(?: .+)?\.$/))) { const q = named(m[1], p); event('word-near', p, text, !q ? ['no-such-person', m[1]] : dist(p, q) > 4.7 ? ['far', brief(q, p)] : null, e); }
    // a talk, thought of as it ends: my own talk step ended this moment (the wrapped FX.talked marks it), and theirs too
    // (read at the next look, once everything this moment did is done)
    if ((m = text.match(RE_TALKOF))) {
      const q = named(m[1] || m[2] || m[3] || m[4] || m[5] || m[6], p);
      if (q) { seenAsleep.delete(`${p.id}_${q.id}`); seenAsleep.delete(`${q.id}_${p.id}`); }
      if (!q || q.gone || p.gone) event('word-seen', p, text, null, e);
      else if (!endedAt(p.id, S.ms)) event('word-seen', p, text, ['no-talk-step', `${p.name} was ${doingOf(p)}; ${brief(q, p)}`], e);
      else wordsSaid.push({ p, q, ms: S.ms, text, e, cut: !!p.task && p.task.talk === 0 });      // (cut: the other was called away in the middle of it, this moment; see untalk)
    }
    if ((m = text.match(/^(\S+) was asleep\.$/))) { const q = callTarget(p, m[1]) || named(m[1], p); if (q) seenAsleep.set(`${p.id}_${q.id}`, S.t); }
    if ((m = text.match(/^(\S+) has begun a tale\. Mine can wait\.$/))) { const t = named(m[1], p), v = vil(p), tg = v && v.telling; event('begun-tale', p, text, t && tg && tg.by === t.id && tg.until > S.t ? null : ['not-telling', t ? brief(t, p) : `nobody called ${m[1]}`], e); }
    if (RE_SOLO.test(text) && playing(p)) event('play-solo-said', p, text, chkSolo(p, text), e);
    // "Had a word with Asa at her work." / "Had words with Asa in passing.": the one talked to was busy, as said
    if ((m = text.match(/^Had (?:a word|words) with (\S+) (in passing|at (?:his|her) work|as (?:he|she) (?:told a tale|listened to a tale))\.$/)) && text === p.say) { const q = named(m[1], p), busy = q && busyWas(q, p); event('busy-word', p, text, !q ? ['no-such-person', m[1]] : busy === BUSYSAID[m[2].replace(/\bhe\b/, 'she').replace(/\bhis\b/, 'her')] ? null : ['not-so', brief(q, p)], e); }
    // (a talk that was seen is said in the past tense as it ends, when the other may already have gone on to something
    // else; both were free when it began, or it would not have been seen: so it is the talk said in passing that is read here)
    if ((m = text.match(/^(?:A good talk with|Words with|Had a good talk with|Had words with|Had a word with) (\S+)\.$/)) && text === p.say) { const st = p.task && p.task.steps[p.task.i], ended = st && st[0] === 'fx' && st[1] === 'talked', q = named(m[1], p), busy = !ended && q && busyOf(q); event('talk-while-busy', p, text, busy ? [busy, brief(q, p)] : null, e); }
    if ((m = text.match(/^(\S+) is teaching by the fire\. Going to listen\.$/))) going.set(p, [m[1], S.ms]);
    if ((m = text.match(/^(\S+) taught us (.+)\.$/))) {
      const g = going.get(p), went = g && g[0] === m[1] && S.ms - g[1] < 70 * 60000, there = p.task && p.task.k === 'listen';
      event('taught-us', p, text, there || went ? null : ['never-at-lesson', `${p.name} was ${doingOf(p)}, ${f1(dist(p, named(m[1], p) || p))} m from ${m[1]}, and had not gone to the lesson`], e);
      event('lesson-left-early', p, text, !there && went ? ['left-early', `${p.name} had gone to listen ${Math.round((S.ms - g[1]) / 60000)} min before and was ${doingOf(p)} when the lesson ended`] : null, e);
    }
    if ((m = text.match(/^Told (.+)\. (?:(One) was|(\S+) were) listening\.$/))) {
      const n = m[2] ? 1 : WORDS.indexOf(m[3].toLowerCase()) >= 0 ? WORDS.indexOf(m[3].toLowerCase()) : +m[3];
      const ears = S.people.filter((q) => q !== p && !q.gone && (p.in && roof69(S, vil(p))?.id === p.in ? q.in === p.in : !q.in && cheb(p, q) < 7) && !q.asleep && q.age >= 4), list = ears.filter((q) => q.task && q.task.k === 'listen' && saysName(q, p));      // (build 69: told under the great roof, to those under it)
      event('told-n-listening', p, text, n > list.length ? ['counted-bystanders', `${list.length} were listening; also counted: ${ears.filter((q) => !list.includes(q)).map((q) => `${q.name} (${doingOf(q)})`).join(', ')}`] : null, e);
    }
    if ((m = text.match(/^Telling (.+) to (\S+) (?:at the fire|in the (?:hall|net loft|shearing barn))\.$/))) pending.push({ p, n: WORDS.indexOf(m[2]) >= 0 ? WORDS.indexOf(m[2]) : +m[2], text, e, t: S.ms });
    if ((m = text.match(/^Asked (\S+) for a tale\.$/))) askedFor.push({ p, name: m[1], ms: S.ms, text, e });
    if (AGO.test(text) && STOREISH.test(text)) { event('ago-true', p, text, chkAgo(p, text), e); keepSaid(p, text); }
    else if (bareLook(text)) { event('ago-true', p, text, chkBare(p, p.seen ? p.seen.t : -1e9, S.t), e); keepSaid(p, text); }
    if (/when I (?:last )?looked\b/.test(text)) event('looked-self', p, text, chkLooked(p, text), e);
    if (text === 'The wood left at the store is kept for tonight\'s fire.') { const v = vil(p), keep = v && v.has.hearth ? 2 + (v.gather && v.gather.until > S.t ? 1 : 0) : 0; event('fire-keep-said', p, text, !v || !v.has.hearth ? ['no-hearth', 'the village has no hearth'] : !(v.stock.wood >= 1) ? ['no-wood', `the store had ${f1(v.stock.wood)} wood`] : v.stock.wood - keep >= 1 ? ['spare', `the store had ${f1(v.stock.wood)} wood, ${f1(v.stock.wood - keep)} beyond the fire's ${keep}`] : null, e); }
    if ((m = text.match(RE_GFIRESAID))) { const v = vil(p); event('gather-fire-said', p, text, chkGatherFire(p, m) || (v && !(v.stock.wood >= 1) ? ['no-wood', `the store had ${f1(v.stock.wood)} wood`] : null), e); }
    if (/^The day is done\./.test(text)) { const h = S.t % 24; event('day-done-said', p, text, h < 12 ? ['before-dawn', `said at ${clock(S.t)}, sunrise ${clock(Math.floor(S.t / 24) * 24 + w.sun().up)}`] : null, e); }
    if (/Nobody had cooked\.$/.test(text)) event('nobody-cooked', p, text, chkCooked(p), e);
    if (/sleeping under canvas/i.test(text)) event('roof-motive', p, text, chkRoof(p, text), e);
    if ((m = text.match(ASKED))) { shown('named-near'); const res = farNamed(p, m[1] || m[2]); if (res) bad('named-near', p, text, res[1], `asked-${res[0]}`); }
  }
  const LEISURE = new Set(['social', 'idle', 'warm', 'play', 'feast', 'mourn']), PRESENT = /\b(?:is|are|am|has|have)\b/;
  const BUSYSAID = { 'in passing': 'walking-past', 'at her work': 'working', 'as she told a tale': 'telling-a-tale', 'as she listened to a tale': 'listening-to-a-tale' };
  // (what one was at as a word began: a word now stops one walking and breaks off one at work, both turned to each other
  // for it (talkStep), and is thought of as it ends; what they take up again after it is what they were at: the walk goes
  // on along the same way, the work is gone back to. One not just out of a talk is read as they are.)
  const kindBusy = (t) => t.k === 'tell' ? 'telling-a-tale' : t.k === 'listen' ? 'listening-to-a-tale' : !LEISURE.has(t.k) && t.k !== 'eat' ? 'working' : null;
  function busyWas(q, by = null) {
    const t = q.task; if (!t) return busyOf(q); let i = t.i; const st = t.steps[i];
    if (st && st[0] === 'do' && (st[2] === 'talk' || st[2] === 'fight')) i++;
    // (build 69: one stopped a stride short of where they were going has walked on and sat down by the time the other's
    // line is read, two seconds later: the word with the one who says it (by) is then a step or two back in the same
    // task, with nothing done since but the rest of the walk. Seen in seed 42 on day 937, where the rule read the one
    // stopped on her way to the fire as sitting at it)
    if (by && !(t.steps[i] && t.steps[i][0] === 'fx' && t.steps[i][1] === 'talked')) { for (let j = Math.min(t.i, t.steps.length) - 1; j >= 0; j--) { const x = t.steps[j]; if (x[0] === 'do') break; if (x[0] === 'fx' && x[1] === 'talked') { if (typeof x[2] === 'string' && x[2].includes(by.name)) i = j; break; } } }
    if (!(t.steps[i] && t.steps[i][0] === 'fx' && t.steps[i][1] === 'talked')) return busyOf(q);
    for (let k = i + 1; k < t.steps.length; k++) { const x = t.steps[k]; if (x[0] === 'fx' || x[0] === 'face') continue; if (x[0] === 'go') return 'walking-past'; break; }
    return kindBusy(t);
  }
  const busyOf = (q) => q.leg ? 'walking-past' : q.task && q.task.k === 'tell' ? 'telling-a-tale' : q.task && q.task.k === 'listen' ? 'listening-to-a-tale' : q.task && !LEISURE.has(q.task.k) && q.task.k !== 'eat' ? 'working' : null;

  // ---- reasons, the instant they are weighed ----
  // The friends a choice may call on or go over to, as they stood when it was weighed (p.why is emptied as the weighing
  // begins): the plan it then sets going may move them before its reasons are written, a lesson drawing them out to
  // listen, so "as it is weighed" is read from this. Read by call-in-sight and why-in-sight.
  const weighed = new WeakMap();
  function weigh(p) {
    const f = new Map(), sees = !p.in && !p.io;
    for (const id in p.rel || {}) { if (!(p.rel[id].a > 0.3)) continue; const q = S.people.find((x) => x.id === +id && !x.gone); if (q) f.set(q.id, { door: doorKeyOf(q), seen: sees && inSightOf(q, p), seen15: sees && inSightOf(q, p, sightR() + 0.01), brief: brief(q, p) }); }
    weighed.set(p, { ms: S.ms, f, seen: p.seen });
  }
  // A reason about the store is worded from a sighting: the one held as the choice was weighed (the sim words most reasons
  // then), or the latest (a job's reason is worded from it, since a word had as a plan was set going may have brought news:
  // sim.js decide). A talk in that same moment can put another's sighting in place of one's own before the reasons are
  // written down; the reason is held to whichever of the two it was worded from (the first that bears it out, else the
  // latest), and that is the sighting it is held to while it shows (keepSaid). (Repair round of build 24: a reason worded
  // from one's own look that morning was held to a friend's sighting passed on in a talk the same minute.)
  function sightings(p) { const w = weighed.get(p), now = p.seen; return w && w.ms === S.ms && w.seen && w.seen !== now ? [now, w.seen] : [now]; }
  const storeRes = (p, why, s) => { const t = s ? s.t : -1e9; return [AGO.test(why) && STOREISH.test(why) ? chkAgo(p, why, t) : bareLook(why) ? chkBare(p, t, S.t) : null, chkLooked(p, why, s)]; };
  function storeWhy(p, why) {
    const xs = sightings(p); let s = xs[0], r = storeRes(p, why, s);
    for (let i = 1; i < xs.length && (r[0] || r[1]); i++) { const r2 = storeRes(p, why, xs[i]); if (!r2[0] && !r2[1]) { s = xs[i]; r = r2; } }
    return { s, ago: r[0], looked: r[1] };
  }
  // "sit at my own door · it was quiet at my own door / Kala and Dugar were at my door": who is at that door as it is weighed
  // (holding a place at it, or holding no place and within 3 m of it and outside the ring round the fire, at something done
  // in place, awake, out of doors: one holding a seat at the fire a stride from a tent's door is at the fire), and whether
  // I can see it
  function chkDoorWhy(p, why) {
    const hm = C.home(p), d = hm && C.door(hm); if (!d) return null; const v = vil(p);
    const seen = (p.in ? p.in === hm.id : !p.io && dist(p, d) <= sightR() + 0.01) ? null : ['out-of-sight', p.in ? 'indoors in another house' : p.io ? 'in a doorway' : `${f1(dist(p, d))} m from my door, in ${w.sun().dark ? 'the dark' : 'daylight'}`];
    // (a place held at this door inside the ring round the fire is a seat at the fire: its holder is by the fire, as their
    // own line says, see place-agree; but "quiet" is not said of a door with people sitting round the fire within 3 m of it)
    const ring = (s) => !!v && Math.hypot(s[2] - hearth(v)[0], s[3] - hearth(v)[1]) < 3.6;
    const k = `door:${hm.id}`, there = S.people.filter((q) => q !== p && !q.gone && !q.asleep && !q.in && !q.io && !q.leg && q.age >= WALKS && stepOf(q) && stepOf(q)[0] === 'do' && (q.task.spot ? q.task.spot[0] === k && !(q.task.spot.length > 3 && ring(q.task.spot)) : dist(q, d) < 3 && (!v || dist(q, hearth(v)) >= 3.6)));
    const list = () => there.map((q) => `${q.name} (${doingOf(q)})`).join(', ') || 'nobody';
    if (/^it (?:is|was) quiet at my own door$/.test(why)) { const by = v ? seatedAt(v, p).filter((q) => dist(q, d) < 3) : [];
      return { seen, quiet: there.length ? ['company', list()] : by.length ? ['fire-beside', `${by.map((q) => `${q.name} (${doingOf(q)}, ${f1(dist(q, d))} m)`).join(', ')} sitting by the fire beside the door`] : null }; }
    const m = why.match(/^(.+?) (?:is|are|was|were) at my door$/); if (!m) return { seen, named: ['unread', why] };
    let names = 0, more = 0;
    for (const it of listOf(m[1])) { const c = count(it); if (c >= 0) { more += c; continue; } const q = named(it, p); names++; if (!q) return { seen, named: ['no-such-person', it] }; if (!there.includes(q)) return { seen, named: ['not-there', `${brief(q, p)}; at the door: ${list()}`] }; }
    return { seen, named: there.length < names + more ? ['fewer-than-said', list()] : null };
  }
  const asWeighed = (p, q) => { const w = q && weighed.get(p); return w && w.ms === S.ms ? w.f.get(q.id) || null : null; };
  // (in the wet: picks that sit out of doors; and who was last seen asleep at home, as one calling on them would know it)
  const OUTSIT = new Set(['sit by the fire a while', 'sit at the hearth a while', 'sit with the others', 'sit at my own door', 'walk down to the water', 'lie in the sun on the green', 'pass the time at the well', 'walk out to the edge of the wood', 'look over the crops', 'look in on the sheep']);
  const nightEnd = (t) => { const d = Math.floor(t / 24), h = t - d * 24, up = sunrise(d % 365); return h >= sunset(d % 365) ? (d + 1) * 24 + sunrise((d + 1) % 365) : h < up ? d * 24 + up : -1; };
  function onWhy(p, list) {
    if (!Array.isArray(list)) return; if (!list.length) return weigh(p); const n = needNow(p);
    { const pick = list[0] && list[0][0], wt = S.weather.kind;
      if (typeof pick === 'string' && wt !== 'clear') {
        const sits = OUTSIT.has(pick) || /^go out to /.test(pick) || (/^go over to /.test(pick) && p.task && p.task.steps.some((x) => x[0] === 'do' && x[2] === 'sit') && !p.task.steps.some((x) => x[0] === 'in'));
        if (sits || OUTSIT.has(pick)) event('wet-sit', p, `${pick} · ${list[0][2] || ''}`, ['wet', `the weather was ${wt}`], list);
        else if (/^(?:go over to |go to the door to |call on )/.test(pick)) event('wet-sit', p, `${pick} · ${list[0][2] || ''}`, null, list);
      }
      let mm;
      if (typeof pick === 'string' && (mm = pick.match(/^call on (\S+)$/))) {
        const q = named(mm[1], p), up = q && !q.asleep && !q.in && !q.io && !p.in && !p.io && dist(p, q) <= sightR() + 0.01;      // (awake and in plain sight now: seen awake since)
        if (up) seenAsleep.delete(`${p.id}_${q.id}`);
        const t = q && seenAsleep.get(`${p.id}_${q.id}`), still = t != null && (S.t - t < 4 || (nightEnd(t) >= 0 && S.t < nightEnd(t) + 1));
        event('call-asleep', p, `${pick} · ${list[0][2] || ''}`, still ? ['seen-asleep', `${p.name} saw ${q.name} asleep at ${clock(t)}`] : null, list);
      }
      const warmWhy = list.filter((x) => typeof x[2] === 'string' && /^(?:the sun (?:is|was) warm|it (?:is|was) a warm day)$/.test(x[2]));
      if (warmWhy.length) {
        const c = w.sun(), dark = list.find((x) => typeof x[2] === 'string' && /getting dark/.test(x[2]));
        const res = c.h < c.up + 0.5 || c.h >= c.down - 0.5 ? ['sun-low', `weighed at ${clock(S.t)}: sunrise ${clock(Math.floor(S.t / 24) * 24 + c.up)}, sunset ${clock(Math.floor(S.t / 24) * 24 + c.down)}`] : wt !== 'clear' ? ['weather', `the weather was ${wt}`] : dark ? ['dark-and-sun', `"${dark[0]} · ${dark[2]}" in the same list`] : null;
        for (const x of warmWhy) event('sun-up', p, `${x[0]} · ${x[2]}`, res, list);
      }
    }
    for (const [label, , why] of list) {
      if (!why) continue; let m;
      const line = `${label} · ${why}`;
      if (ILL && (label === 'lie abed' || (label === 'sleep' && p.sick))) event('abed-why', p, line, chkAbedWhy(p, label, why), list);
      if (ILL && (label === 'bring water' || label === 'get up to fetch water')) event('water-why', p, line, chkWaterWhy(p, label, why), list);
      if (typeof why === 'string' && (label === 'keep watch over the store' || / as an offer of peace$/.test(label))) event('war-why', p, line, chkWarWhy(p, label, why), list);
      if (typeof why === 'string' && /^walk out with /.test(label)) event('court-why', p, line, chkCourtWhy(p, label, why), list);
      if (typeof why === 'string' && /^(?:pick berries as a gift for|go and mend it with) /.test(label)) event('amends-why', p, line, chkAmendsWhy(p, label, why), list);      // (build 72)
      if (typeof why === 'string' && /^say sorry to /.test(label)) event('sorry-why', p, line, chkSorryWhy(p, label, why), list);      // (build 51)
      if (typeof why === 'string' && C.shelter && SHEL_LABELS.has(label)) event('shelter-why', p, line, chkShelWhy(p, label, why, list[0] && list[0][0] === label), list);      // (build 41)
      if (typeof why === 'string' && C.warnAt && WARN_LABELS.has(label)) event('warn-why', p, line, chkWarnWhy(p, label, why), list);      // (build 42)
      if (typeof why === 'string' && C.calmAt && label === 'come out') { const m2 = why.match(/^(?:the storm broke up|the storm that was gathering faded) at (\d\d:\d\d)$/); event('calm-out', p, line, m2 ? (p.task && p.task.k === 'calmed' ? chkCalm(p, m2[1]) : null) : ['unknown-form', why], list); }
      if (typeof why === 'string' && C.tripHour && (label === 'go and look at new ground' || label === 'tell of the new ground' || (label === 'go and listen' && / walked out to look at new ground and (?:is|was) telling of it$/.test(why)))) event('scout-why', p, line, chkScoutWhy43(p, label, why), list);      // (build 43)
      if (typeof why === 'string' && C.farPast && (label === 'pitch a tent for the night' || label === 'pitch a tent at the camp' || label === 'strike the tent')) event('tent-why', p, line, chkTentWhy(p, label, why), list);      // (build 62)
      if (typeof why === 'string' && C.developed && (/^(?:strike .+ old tent|patch .+'s tent)$/.test(label) || /^\S+'s household still sleeps under canvas, and |, with a clay hearth: /.test(why))) event('canvas-why', p, line, chkCanvasWhy(p, label, why), list);
      if (typeof why === 'string' && C.tripHour && (label === 'go and settle' || label === 'go and live elsewhere') && p.task && p.task.k === 'settle') event('leave-said', p, line, leaveWhy43(p, why), list);
      if (typeof why === 'string' && C.knowsSick && (m = label.match(/^sit apart from (\S+)$/))) { const m2 = why.match(new RegExp(`^(she|he) has been (.+?) ${SINCE45}$`)); event('apart-why', p, line, m2 ? chkApart45(p, [line, 'Moving away from', m[1], m2[1], m2[2], m2[3]]) : ['unknown-form', why], list); }      // (build 45)
      if (typeof why === 'string' && C.healAt && label === 'sit up') { const m2 = why.match(/^my (.+) eased at (\d\d:\d\d)$/); event('heal-line', p, line, m2 ? chkEased(p, [why, m2[1], m2[2], null], false) : ['unknown-form', why], list); }
      // (a reason that says the weather says it as it is when weighed: rain in a storm too, snow only in snow)
      if (typeof why === 'string' && (m = why.match(/^(?:it (?:is|was) (raining|snowing)|there (?:is|was) a (storm))$/))) { const wk = S.weather.kind, ok = m[1] === 'raining' ? wk === 'rain' || wk === 'storm' : m[1] === 'snowing' ? wk === 'snow' : wk === 'storm'; event('wet-claim', p, line, ok ? null : ['weather', `the weather was ${wk}`], list); }
      // (reasons are kept in the past tense, as they stood when weighed, which is now: both tenses are read)
      if ((m = why.match(/^(\S+) (?:is|was) about(?:,|$)/))) { const q = named(m[1], p), d = q ? dist(p, q) : 1e9; event('why-pal-about', p, line, !q ? ['no-such-person', m[1]] : d > 20 ? ['far', brief(q, p)] : null, list); }
      else if ((m = why.match(/^(.+?) (?:is|are|was|were) (free to play|playing)(?:,|$)/))) {
        let res = null, ending = null;
        for (const name of listOf(m[1])) {
          const q = named(name, p); if (!q) { res = ['no-such-person', name]; break; } const d = dist(p, q);
          if (m[2] === 'playing') { if (!playing(q)) { res = ['not-playing', brief(q, p)]; break; } if (d > 30) { res = ['far', brief(q, p)]; break; } if (!ending && playLeftOf(q) <= 30000) ending = ['game-ending', `${brief(q, p)}; ${Math.round(playLeftOf(q) / 1000)} s of the game left`]; }
          else { if (q.asleep || q.in || (q.task && !['idle', 'play'].includes(q.task.k))) { res = ['not-free', brief(q, p)]; break; } if (d > 12) { res = ['far', brief(q, p)]; break; } }
        }
        event('why-pal-about', p, line, res, list);
        if (m[2] === 'playing') event('why-game-ending', p, line, res ? null : ending, list);
      }
      else if ((m = why.match(/^it (?:is|was) (raining|snowing|bitter cold), and the (hall|net loft|shearing barn) (?:has|had) a roof$/))) event('indoors-why', p, line, chkIndoors69(S, vil(p), m[2], { raining: 'rain', snowing: 'snow', 'bitter cold': 'cold' }[m[1]], null), list);      // (build 69)
      else if ((m = why.match(/^all (.+) (?:is|was) gathering in the (hall|net loft|shearing barn), out of the (rain|snow|cold)$/))) { const v = vil(p), g = v && v.gather; event('indoors-why', p, line, v && m[1] !== v.name ? ['other-village', `${p.name} lives in ${v.name}, not ${m[1]}`] : !g || S.t < g.at || S.t >= g.until ? ['no-gathering', 'the settlement keeps nothing now'] : chkIndoors69(S, v, m[2], m[3], null), list); }
      else if ((m = why.match(/^all (.+) (?:is|was) gathering$/))) { const v = vil(p), g = v && v.gather, k = label.replace(/^join the /, ''); event('why-everyone-there', p, line, v && m[1] !== v.name ? ['other-village', `${p.name} lives in ${v.name}, not ${m[1]}`] : !g ? ['no-gathering', 'the village keeps nothing now'] : g.kind !== k ? ['other-gathering', `the village keeps a ${g.kind}`] : S.t < g.at || S.t >= g.until ? ['not-now', `the ${g.kind} is from ${clock(g.at)} to ${clock(g.until)}; it is ${clock(S.t)}`] : null, list); }
      else if (/^I (?:have|had) hardly spoken to anyone$/.test(why)) { const last = [...p.mind].reverse().find((x) => TALKED.test(x[1])), ago = last ? (S.ms - last[0]) / MS : 1e9; event('why-hardly-spoken', p, line, n.social > 0.7 ? ['company-full', `company ${f1(n.social)}${last ? `; "${last[1]}" ${f1(ago)} h ago` : ''}`] : ago < 2 ? ['talked-lately', `"${last[1]}" ${f1(ago)} h ago`] : null, list); }
      else if (why === 'I could do with company') event('why-company', p, line, n.social >= 0.7 ? ['company-full', `company ${f1(n.social)}`] : null, list);
      else if ((m = why.match(/^(\S+) (?:is|are|was|were) sitting (?:by the fire|at the hearth)$/)) && wordNum(m[1]) > 0) { const v = vil(p), k = wordNum(m[1]), o = v ? seatedAt(v, p) : []; event('why-n-sitting', p, line, o.length < k ? [o.length ? 'fewer' : 'none-seated', `${o.length} seated${o.length ? ` (${o.map((q) => q.name).join(', ')})` : ''}; counted but not sitting: ${whyNot(v, p) || '(seat taken by a plan that ended)'}`] : null, list); }
      else if (/^nothing (?:presses|pressed)$/.test(why)) { const x = pressing(n, p); event('why-nothing-presses', p, line, x.length ? ['need', x.join(', ')] : null, list); }
      else if ((m = why.match(RE_GFIRE))) event('why-gather-fire', p, line, chkGatherFire(p, m), list);
      else if ((m = why.match(/^the fire (?:is|was) (out|burning low)$|^the fire (?:will|would) not last the evening$/))) {
        const v = vil(p), f = v ? v.fuel : 0, c = w.sun(), lateAt = Math.max(c.down + 1.5, 20.5), need = c.h >= lateAt - 1.5 && c.h < lateAt ? Math.max(1.2, 22.5 - c.h) : 1.2;
        event('why-fire', p, line, m[1] === 'out' ? (f > 0 ? ['burning', `the fire had fuel ${f1(f)}`] : null) : !(f > 0) ? ['out', 'the fire was out']
          : m[1] === 'burning low' ? (f >= 1.2 ? ['burning-well', `the fire had fuel ${f1(f)}`] : null)
          : f < 1.2 ? ['burning-low', `the fire had fuel ${f1(f)}, under 1.2`] : f >= need ? ['lasts-the-evening', `the fire had fuel ${f1(f)} at ${f1(c.h)} h, enough to ${need > 1.2 ? 'last until half past ten' : 'need no feeding'}`] : null, list);
      }
      else if ((m = why.match(/^(\S+) (?:is|was) there in the (hall|net loft|shearing barn)$/))) { const q = named(m[1], p); event('indoors-why', p, line, chkThere69(S, vil(p), m[2], p, q, m[1]), list); }      // (build 69)
      else if ((m = why.match(/^(\S+) (?:is|was) there at the fire$/))) { const q = named(m[1], p), v = vil(p), h = v && hearth(v), a = q && at(q); event('why-at-fire', p, line, !q ? ['no-such-person', m[1]] : q.asleep || q.in ? ['not-about', brief(q, p)] : Math.abs(a[0] - h[0]) >= 6.6 || Math.abs(a[1] - h[1]) >= 6.6 ? ['not-at-fire', `${brief(q, p)}; ${f1(dist(q, h))} m from the hearth`] : null, list); }
      else if (label === 'sit at my own door' && why !== 'to sit a while at my own door') {
        const res = chkDoorWhy(p, why); if (res) { event('door-seen', p, line, res.seen, list); if (res.quiet !== undefined) event('quiet-door', p, line, res.quiet, list); else event('door-company', p, line, res.named, list); }
      }
      else if (why === 'to be on my own a while' && /^walk out to the edge of the wood$/.test(label) && p.task && p.task.k === 'idle' && list[0] && list[0][0] === label) {
        const s = p.task.spot, me = s && s.length > 3 ? [s[2], s[3]] : null, near = me ? S.people.filter((q) => q !== p && !q.gone && !q.asleep && !q.in && (() => { const t = q.task && q.task.spot; const b = t && t.length > 3 && t[0] === s[0] ? [t[2], t[3]] : at(q); return Math.hypot(b[0] - me[0], b[1] - me[1]) < 6; })()) : [];
        event('alone-edge', p, line, near.length ? ['company', `at that stretch of the edge, or bound for it: ${near.map((q) => `${q.name} (${doingOf(q)})`).join(', ')}`] : null, list);
      }
      else if (/quiet by the water/.test(why)) {
        const v = vil(p), s = v && landingOf(v); if (s) { const spot = [s[0] + 0.5, s[1] + 0.5], there = S.people.filter((q) => q !== p && !q.gone && !q.asleep && !q.in && q.age >= WALKS && dist(q, spot) < 6); event('quiet-water', p, line, there.length > 1 ? ['busy', `${there.length} at the landing: ${there.map((q) => `${q.name} (${doingOf(q)})`).join(', ')}`] : null, list); }
      }
      else if (/^there (?:is|was) company down by the water$/.test(why)) {
        const v = vil(p), s = v && landingOf(v); if (s) { const spot = [s[0] + 0.5, s[1] + 0.5], h = hearth(v), near = S.people.filter((q) => q !== p && !q.gone && !q.asleep && !q.in && q.age >= WALKS && dist(q, spot) < 6), wet = near.filter((q) => dist(q, h) >= 3.6); event('company-water', p, line, wet.length < 2 ? [near.length >= 2 ? 'the-fire-circle' : 'few', `${wet.length} at the landing outside the fire's circle; within 6 m: ${near.map((q) => `${q.name} (${doingOf(q)}, ${f1(dist(q, h))} m from the hearth)`).join(', ') || 'nobody'}`] : null, list); }
      }
      else if ((m = label.match(/^call on (\S+)$/)) && /^\S+ (?:is|was) a friend/.test(why)) {
        const q = named(m[1], p), h = q && C.home(q), w = asWeighed(p, q), out = q && h && (w ? w.door : doorKeyOf(q)) === `door:${h.id}` && /sitting out at (?:her|his) door/.test(why);
        event('call-in-sight', p, line, !out && (w ? w.seen : !p.in && !p.io && inSightOf(q, p)) ? ['in-sight', `${w ? `as weighed: ${w.brief}` : brief(q, p)}`] : null, list);
      }
      else if ((m = label.match(/^go over to (\S+)$/))) { const q = named(m[1], p), w = asWeighed(p, q); event('why-in-sight', p, line, (w ? w.seen15 : inSightOf(q, p, sightR() + 0.01)) ? null : ['not-in-sight', q ? (w ? `as weighed: ${w.brief}` : brief(q, p)) : `nobody called ${m[1]}`], list); }
      else if (STORE.some(([re]) => re.test(why))) event('why-store', p, line, chkStore(p, why, true), list);
      if ((m = why.match(/the woodpile was down to (\d+)/)) && C.woodFor) event('woodpile-low', p, line, +m[1] < C.woodFor() ? null : ['big-pile', `${m[1]} is not short of the ${f1(C.woodFor())} the fire wants laid by now`], list);
      if ((AGO.test(why) && STOREISH.test(why)) || bareLook(why) || /when I (?:last )?looked\b/.test(why)) {      // (against the sighting it was worded from: see storeWhy)
        const sw = storeWhy(p, why);
        if ((AGO.test(why) && STOREISH.test(why)) || bareLook(why)) { event('ago-true', p, line, sw.ago, list); keepSaid(p, why, sw.s); }
        if (/when I (?:last )?looked\b/.test(why)) event('looked-self', p, line, sw.looked, list);
      }
      if (/^i /.test(why) || /sleeping under canvas/i.test(why)) event('roof-motive', p, line, chkRoof(p, why, true), list);
    }
  }

  // ---- sickness (build 22): the chronicle's true chain, the village's guess, the sick who lie abed ----
  // A sick person's choice to sleep: "lie abed" exactly when the sickness weighs most (the sim's weights: 0.35 + 1.6 x the
  // fever, against weariness (1 - rest) x 1.05 and the night's 0.6), naming the illness they have; never "worn out" then.
  const lateNow = () => { const c = w.sun(), h = c.h; return h >= Math.max(c.down + 1.5, 20.5) || h < c.up - 0.4; };
  const sickMost = (p) => { if (!p.sick) return false; const sw = 0.35 + 1.6 * p.sick.sev; return sw > (1 - p.need.rest) * 1.05 && sw > (lateNow() ? 0.6 : 0); };
  function chkAbedWhy(p, label, why) {
    const c = p.sick, name = c && ILL[c.k] ? ILL[c.k].name : null;
    if (label === 'lie abed') {
      if (!c) return ['not-sick', `${p.name} is not sick`];
      const m = why.match(/^I (?:am|was) sick with (.+)$/); if (!m) return ['no-illness-named', `the reason does not name an illness`];
      if (m[1] !== name) return ['other-illness', `${p.name} has ${name}`];
      if (!sickMost(p)) return ['not-weighing-most', `fever ${f1(c.sev)}, rest ${f1(p.need.rest)}${lateNow() ? ', at night' : ''}`];
      return null;
    }
    return /worn out/.test(why) && sickMost(p) ? ['worn-out-while-sick', `${p.name} has ${name} (fever ${f1(c.sev)}, rest ${f1(p.need.rest)}): the sickness weighed most`] : null;
  }
  function chkAbedLine(p, m) {
    const c = p.sick; if (!c) return ['not-sick', `${p.name} is not sick (${doingOf(p)})`];
    const K = ILL[c.k];
    if (m[3] != null) return m[3] === K.name ? null : ['other-illness', `${p.name} has ${K.name}`];
    if (m[1] !== K.ing) return ['other-illness', `${p.name} is ${K.ing}`];
    if (+m[2] !== c.d + 1) return ['wrong-day', `day ${c.d + 1} of it`];
    if (!(p.task && (p.task.k === 'sleep' || p.task.abed))) return ['not-abed', doingOf(p)];      // (abed: a plan to lie abed, or up to drink and back to bed in it)
    return null;
  }
  // The sick given water (water-why, water-said; THIRSTY, PARCHED and the lines are written with RE_ABED, above).
  // "since ..." of a drink, by the calendar: the same day, before sunrise is last night, the morning runs to noon, the
  // afternoon to sunset, then the evening (an hour's give at either end of the light); the day before is yesterday; before
  // that, for days.
  function sinceOk(word, t) {
    const dT = Math.floor(t / 24), days = Math.floor(S.t / 24) - dT, h = t - dT * 24, up = sunrise(dT % 365), down = sunset(dT % 365);
    return { 'since last night': days === 0 && h < up + 1, 'since this morning': days === 0 && h >= up - 1 && h < 12, 'since this afternoon': days === 0 && h >= 12 && h < down + 0.5, 'since this evening': days === 0 && h >= down - 1, 'since yesterday': days === 1, 'for days': days >= 2 }[word] === true;
  }
  // Who of their household saw each drink, as it was taken: awake under the same roof, or out of doors within 12 m (see the
  // drink, fill and giveWater wrappers below). "Nothing to drink since ..." is said only by one who saw the last one.
  const drankSeen = new Map();
  function sawDrink(q) {
    if (!q || q.gone) return; const by = new Set(), a = at(q), near = [];
    if (q.home) for (const c of S.people) { if (c === q || c.gone || c.asleep || c.home !== q.home) continue; const b = at(c), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (q.in ? c.in === q.in : !c.in && !c.io && d <= 12) by.add(c.id); else near.push(`${c.name} ${c.in ? (c.in === q.in ? 'in the same house' : 'in another house') : f1(d) + ' m off'}`); }
    drankSeen.set(q.id, { t: q.drank, by, where: near.join(', ') || 'nobody of the house awake' });
  }
  const besideW = (p, q) => (p.in || q.in ? !!p.in && p.in === q.in : dist(p, q) <= 2.5 + 1e-6);
  const freeAtHome = (c, q) => c !== q && !c.gone && !c.asleep && !c.sick && c.age >= HELPS && c.village === q.village && !c.carry && !(c.task && BUSYW.has(c.task.k));
  function chkWaterWhy(p, label, why) {
    if (label === 'get up to fetch water') return !/^I (?:am|was) parched$/.test(why) ? ['no-reason', why] : !p.sick ? ['not-sick', `${p.name} is not sick`] : p.need.thirst >= PARCHED ? ['not-parched', `thirst ${f1(p.need.thirst)}`] : null;
    const m = why.match(RE_WATER_WHY); if (!m) return ['unread', why];
    const q = named(m[1], p); if (!q) return ['no-such-person', m[1]];
    if (p.asleep || p.sick) return ['carer-unfit', `${p.name} is ${p.asleep ? 'asleep' : 'sick'}`];
    const K = q.sick && ILL[q.sick.k]; if (!K) return ['not-sick', `${q.name} is not sick`];
    if (K.name !== m[2]) return ['other-illness', `${q.name} has ${K.name}`];
    if (!(q.asleep && q.task && q.task.abed)) return ['not-abed', `${q.name}: ${doingOf(q)}`];
    if (q.need.thirst >= THIRSTY) return ['not-thirsty', `${q.name}'s thirst ${f1(q.need.thirst)}`];
    const mate = !!p.home && p.home === q.home;
    if (m[3] || m[4]) {
      if (!mate) return ['not-housemate', `${p.name} does not live under ${q.name}'s roof`];
      if (m[3]) {
        if (q.drank == null) return ['drank-unknown', `when ${q.name} last drank is not kept`];
        if (!sinceOk(m[3], q.drank)) return ['wrong-since', `${q.name} last drank at ${clock(q.drank)} on day ${Math.floor(q.drank / 24)}, "${m[3]}" on day ${Math.floor(S.t / 24)}`];
        const d = drankSeen.get(q.id);      // (who was by at that drink, as watched; a drink before we were watching is let be)
        if (d && d.t === q.drank && !d.by.has(p.id)) return ['drink-unseen', `${p.name} was not by when ${q.name} last drank (${clock(q.drank)}): ${d.where}`];
      }
      return null;
    }
    const woman = q.sex === 'f', wrongP = ['wrong-pronoun', `${q.name} is ${woman ? 'a woman' : 'a man'}`];
    if (m[6]) return m[6] !== (woman ? 'her' : 'his') || m[7] !== (woman ? 'her' : 'him') ? wrongP : q.home ? ['has-a-roof', `${q.name} lives under a roof (#${q.home})`] : null;      // ("no roof of her own")
    if (m[8]) {     // ("everyone at home was asleep": a roof, others under it, and every one of them asleep)
      if (!q.home) return ['no-roof', `${q.name} has no roof of ${woman ? 'her' : 'his'} own`];
      const mates = S.people.filter((c) => c !== q && !c.gone && c.home === q.home), up = mates.find((c) => !c.asleep);
      return !mates.length ? ['lives-alone', `nobody else lives under ${q.name}'s roof`] : up ? ['someone-awake', `${brief(up, p)} shares ${q.name}'s roof and is awake`] : null;
    }
    if (m[5] !== (woman ? 'her' : 'him')) return wrongP;
    if (!q.home) return ['no-roof', `${q.name} has no roof of ${woman ? 'her' : 'his'} own`];
    const home = S.people.find((c) => c.home === q.home && freeAtHome(c, q));
    return home ? ['someone-at-home', `${brief(home, p)} shares ${q.name}'s roof and is free`] : null;
  }
  function chkWaterSaid(p, m, note = false) {
    if (m[5]) return !p.sick ? ['not-sick', `${p.name} is not sick`] : p.need.thirst >= PARCHED ? ['not-parched', `thirst ${f1(p.need.thirst)}`] : null;
    const name = m[1] || m[2] || m[3] || m[4], q = named(name, p) || S.people.find((x) => x.name === name) || null;
    if (m[1]) {
      const t = p.task, st = t && t.k === 'bringwater' ? t.steps.find((x) => x[0] === 'fx' && x[1] === 'giveWater') : null;      // (whom it is for, as the plan's last step has it: written with the plan, before anything else is)
      if (!st) return ['no-plan', `${p.name} is ${doingOf(p)}`];
      const r = C.anyone(st[2]); return !r || r.name !== name ? ['other', `the water is for ${r ? r.name : '#' + st[2]}`] : null;
    }
    if (m[4]) {
      if (!q) return ['no-such-person', name];
      if (note && !(p.brought && p.brought[0] === q.id && p.brought[1] === S.t)) return ['not-brought', `kept: ${JSON.stringify(p.brought)}`];
      return besideW(p, q) ? null : ['not-beside', brief(q, p)];
    }
    if (!q) return ['no-such-person', name];
    return besideW(p, q) ? null : ['not-beside', brief(q, p)];
  }
  // Where someone is as the air sees it (a babe in arms is where its carer is), and under which roof.
  const inOf = (q) => (q.age < WALKS ? (C.carer && C.carer(q))?.in || 0 : q.in);
  const atOf = (q) => at(q.age < WALKS ? (C.carer && C.carer(q)) || q : q);
  const SEEN = new Map(), PRE = new Set();                                                // credits seen: "q:strain" -> "source key" -> day keys
  const NIGHTLY = { bed: 1, house: 1 };
  const srcKey = (src, how) => (src[0] === 'w' ? `w:${src[3]}:${src[4]}:${how}` : `${src[0]}:${src[1]}:${how}`);
  const dayKey = (how) => Math.floor((S.t - (NIGHTLY[how] ? 12 : 0)) / 24);
  for (const q of S.people) if (q.ex) for (const k of Object.keys(q.ex)) PRE.add(`${q.id}:${k}`);   // (credited before the checker watched: not counted)
  const takes = new Map();                                                                // q.id -> what was seen as it took
  // As it took: the source was catching, and the setting was so.
  function chkTake(q, s, src, how) {
    const k = src[0];
    if (k === 'p') {
      const a = C.anyone(src[1]); if (!a || a.gone || a.dead) return ['source-gone', `#${src[1]} is dead or gone`];
      const c = C.caseOf(a); if (!c || c.s !== s.id) return ['source-not-carrying', `${a.name} ${c ? 'carries another' : 'carries nothing'}`];
      if (!(C.inf(c, S.t) > 0)) return ['source-not-catching', `${a.name} was not catching then`];
      if (how === 'bed') { const bed = q.spouse === a.id || (q.age < 5 && q.mother === a.id) || (a.age < 5 && a.mother === q.id); if (!bed) return ['not-a-bed', `${q.name} and ${a.name} do not share a bed`]; }
      if (how === 'bed' || how === 'house' || how === 'indoors') { if (!inOf(a) || inOf(a) !== inOf(q)) return ['not-under-one-roof', `${q.name} ${inOf(q) ? 'in #' + inOf(q) : 'out of doors'}, ${a.name} ${inOf(a) ? 'in #' + inOf(a) : 'out of doors'}`]; if ((how === 'bed' || how === 'house') && !((a.asleep || a.age < WALKS) && (q.asleep || q.age < WALKS || C.carer?.(q)?.asleep))) return ['not-asleep', 'not both asleep'];
      } else if (how === 'tend' || how === 'tendedby' || how === 'talk') { const d = Math.hypot(...atOf(a).map((x, i) => x - atOf(q)[i])); if (d > 6) return ['not-beside', `${f1(d)} m apart`]; }
      else { const d = Math.hypot(...atOf(a).map((x, i) => x - atOf(q)[i])); if (inOf(a) || inOf(q)) return ['not-out-of-doors', `${inOf(a) ? a.name : q.name} indoors`]; if (d >= 3.01) return ['not-near', `${f1(d)} m apart`]; }
      return null;
    }
    if (k === 'b') { const b = S.bodies.find((x) => x.id === src[1]); return b && b.ill && b.ill.s === s.id ? null : ['no-such-body', `no body of #${src[1]} carrying it`]; }
    if (k === 'w' && how === 'water') { const f = cupFor && cupFor.q === q.id && cupFor.f ? cupFor.f : C.foulAt(q.x, q.z); return f[0] > 0 && f[1] && f[1][3] === src[3] && f[1][4] === src[4] ? null : ['not-that-water', f[0] > 0 ? `fouled most by ${f[1][3]} #${f[1][4]}` : 'the water was clean there']; }
    if (k === 'w' && how === 'jar') { const v = vil(q), j = v && v.jarFoul; return j && j[1] && j[1][3] === src[3] && j[1][4] === src[4] ? null : ['not-that-jar', j ? `the jar was fouled from ${j[1]?.[3]}` : 'the jar was clean']; }
    if (k === 'f' && src[2] === 'pot') { const v = vil(q); return v && v.potFoul && v.potFoul[0] === src[1] ? null : ['no-foul-pot', 'no pot cooked with the flux']; }
    if (k === 't') return S.cart && S.cart.ill && S.cart.ill.ev === src[1] ? null : ['no-cart', 'no coughing trader'];
    return null;
  }
  const ROW = (id, sid, t) => { for (let i = S.outbreaks.length - 1; i >= 0; i--) { const o = S.outbreaks[i]; if (o.s !== sid || !o.cases) continue; for (const r of o.cases) if (r[0] === id && r[3] <= t) return r; } return null; };
  // As it began: the line's claims against what was seen, and its generation.
  // ("she" or "he" as the one meant is; where the line names them again instead, by their own name)
  const herHim = (x, said) => (!x || said === x.name || said === (x.sex === 'f' ? 'she' : 'he') ? null : ['wrong-pronoun', `${x.name} is ${x.sex === 'f' ? 'a woman' : 'a man'}`]);
  function chkCase(p, c, why) {
    const src = c.src || [];
    if (src[0] === 'f' && src[2] === 'pot') { const m = why.match(/ cooked while (.+) had the flux\.$/); return m ? herHim(C.anyone(src[1]), m[1]) : null; }      // (the cook: "while she had the flux")
    if (src[0] !== 'p' && src[0] !== 'b') return null;
    const q = C.anyone(src[1]), r = q && c.s ? ROW(q.id, c.s, c.t0) : null, sk = c.s && S.ills.find((x) => x.id === c.s)?.k;
    if (sk && src[0] === 'b') {     // (a body: "who died of" it only if that is what they died of, else "who had it when they died"; "carried and buried" only if this one buried them)
      const dd = S.dead[src[1]], of = !!dd && dd.cause === `of ${ILL[sk].name}`;
      if (!why.includes(of ? `, who died of ${ILL[sk].name}.` : `, who had ${ILL[sk].name} when `)) return [!of && why.includes(`, who died of ${ILL[sk].name}`) ? 'died-of-other' : 'wrong-illness', of ? `the dead had ${ILL[sk].name}` : `${dd ? dd.name : '#' + src[1]} died ${dd ? dd.cause : '?'}`];
      const buried = S.events.some((x) => x.type === 'burial' && x.who[0] === p.id && x.who[1] === src[1]);
      if (/ carried and buried /.test(why) !== buried) return ['not-buried', `${p.name} ${buried ? 'buried' : 'did not bury'} #${src[1]}`];
      const mw = why.match(/, who had .+ when (.+) died\.$/); if (mw) { const w = herHim(dd, mw[1]); if (w) return w; }      // ("when she died": the dead as they were)
    } else if (sk && !why.includes(`, who had ${ILL[sk].name}`)) return ['wrong-illness', `the source had ${ILL[sk].name}`];
    if (r && c.gen !== (r[6] || 0) + 1) return ['wrong-generation', `generation ${c.gen}, its source's ${r[6] || 0}`];
    if (src[0] === 'p' && /before anyone knew/.test(why)) { const on = r ? r[4] : null; if (on == null || c.t0 >= on) return ['not-hidden', `it took at ${f1(c.t0)} h; ${q ? q.name : '?'} fell ill at ${on == null ? '?' : f1(on)} h`]; }
    if (src[0] === 'p' && SET_RE[c.how] && why.startsWith(`${p.name} `) && !SET_RE[c.how].test(why.slice(p.name.length + 1))) return ['wrong-setting', `it took by ${c.how}; the line says otherwise`];
    const t = takes.get(p.id), m = why.match(/ (\d+) (?:days|nights|times)\b/);
    if (m && t && t.n != null && +m[1] > t.n) return ['more-than-seen', `${m[1]} said; the checker saw ${t.n}`];
    return null;
  }
  // The entry itself: a source, a line, and both real.
  const CHILLS = new Set(['rain', 'storm', 'snow', 'river', 'sleptout', 'cold', 'coldhouse']);
  function chkCause(e) {
    const d = e.d; if (!d || !Array.isArray(d.src) || !d.src.length) return ['no-source', 'no source on record'];
    if (typeof d.why !== 'string' || !d.why) return ['no-line', 'no line of how it came'];
    const ob = d.ob ? S.outbreaks.find((o) => o.id === d.ob) : null, pid = e.type === 'outbreak' ? ob?.first : e.who[0], p = pid && C.anyone(pid);
    if (!p) return ['no-one-ill', 'nobody named as falling ill'];
    if (!d.why.includes(p.name)) return ['line-not-naming', `the line does not name ${p.name}`];
    const src = d.src, k = src[0], ev = (id) => (id ? C.eventById(id) : null);
    if (k === 'p' || k === 'b' || (k === 'f' && src[2] === 'pot')) { const q = C.anyone(src[1]); if (!q) return ['no-source', `nobody #${src[1]}`]; if (!d.why.includes(q.name)) return ['source-not-named', `the line does not name ${q.name}`]; if (k === 'b' && !S.dead[src[1]]) return ['not-dead', `${q.name} is not dead`]; }
    else if (k === 'w') { const kind = src[3], id = src[4]; const real = kind === 'grave' ? !!S.dead[id] : kind === 'body' ? !!S.dead[id] : kind === 'village' ? S.villages.some((v) => v.id === id) : kind === 'sick' ? !!C.anyone(id) : kind === 'carcass'; if (!real) return ['no-such-fouling', `${kind} #${id}`]; }
    else if (k === 'x') { const x = ev(src[1]); if (!x || x.type !== 'stranger' || !x.who.includes(pid)) return ['no-such-coming', `no stranger's coming #${src[1]} with ${p.name}`]; }
    else if (k === 't') { const x = ev(src[1]); if (!x || x.type !== 'trader') return ['no-such-trader', `no trader #${src[1]}`]; }
    else if (k === 'c') { if (!CHILLS.has(src[1])) return ['no-such-chill', String(src[1])]; if (src[2]) { const x = ev(src[2]); if (x && x.type !== 'storm' && x.type !== 'frost') return ['wrong-weather', x.type]; } }
    else if (k === 'k') { const x = ev(src[2]); if (src[2] && x && !x.who.includes(pid)) return ['not-their-case', `#${src[2]} is not ${p.name}'s`]; }
    else if (k !== 'r' && k !== 'f' && k !== '?') return ['unknown-source', String(k)];
    if (e.type !== 'outbreak' && d.k && ILL[d.k] && !e.text.toLowerCase().includes(ILL[d.k].name)) return ['entry-names-other', `the case is ${ILL[d.k].name}`];
    if (e.type === 'outbreak' && ob) {
      const m = e.text.match(/\. (\d+) fell ill(?: and (\d+) died|, and (all lived|none died of it))\./);
      if (!m) return ['no-count', 'the count is not read'];
      if (+m[1] !== ob.n) return ['wrong-count', `${ob.n} fell ill`];
      if (m[2] != null ? +m[2] !== ob.dead : m[3] === 'all lived' ? ob.dead || ob.other : ob.dead) return ['wrong-deaths', `${ob.dead} died of it, ${ob.other || 0} of something else while ill`];
    }
    return null;
  }
  // The village's guess, as it is said.
  const waterNear = (x, z) => { const N = S.N, K = S.land.kind; for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) { const tx = Math.floor(x) + dx, tz = Math.floor(z) + dz; if (inBox67(S, tx, tz) && K[ix67(S, tx, tz)] <= 1) return true; } return false; };
  function chkSay(e, ob) {
    const say = ob && ob.say; if (!say) return ['no-guess', 'no guess kept'];
    if (!/^They say /.test(say.text)) return ['not-labelled', `"${say.text}" is not said as theirs`];
    if (!e.text.endsWith(say.text)) return ['not-as-kept', `the entry does not end with "${say.text}"`];
    const v = S.villages.find((u) => u.id === ob.v), t = S.t, recent = (type, days, f) => S.events.some((x) => x.type === type && x.v === ob.v && t - x.t < days * 24 && x.t <= t && f(x));
    const first = C.anyone(ob.first), ref = say.ref ? C.anyone(say.ref) : null;
    if (say.k === 'stranger') { if (ref ? !recent('stranger', 21, (x) => x.who.includes(say.ref)) : !recent('trader', 21, () => true)) return ['nobody-came', ref ? `${ref.name} did not come out of the wild there in 21 days` : 'no trader there in 21 days']; if (ref && !say.text.includes(ref.name)) return ['not-named', ref.name]; }
    else if (say.k === 'dead') { const pid = e.who[0]; if (!S.events.some((x) => x.type === 'burial' && x.who[0] === pid && x.who[1] === say.ref && t - x.t < 14 * 24)) return ['no-burial', `${C.anyone(pid)?.name} did not bury ${ref ? ref.name : '#' + say.ref} in 14 days`]; }
    else if (say.k === 'river') { if (v.has.well || !S.graves.some((g) => g.v === v.id && waterNear(g.x + 0.5, g.z + 0.5))) return ['no-graves-by-water', v.has.well ? 'the village has a well' : 'no grave by the water']; }
    else if (say.k === 'meat') { if (!(v.badMeat > 0)) return ['no-bad-meat', 'no meat that lay too long in the store']; }
    else if (say.k === 'curse') { if (!ref || ref.gone || ref.dead || ref.village !== ob.v) return ['not-there', `${ref ? ref.name : '#' + say.ref} does not live there`]; }
    else if (say.k !== 'none') return ['unknown-guess', say.k];
    const src = ob.src || [], truth = src[0] === 'x' || src[0] === 't' ? 'stranger' : src[0] === 'b' ? 'dead' : src[0] === 'w' ? (src[3] === 'grave' ? 'river' : 'water') : src[0] === 'f' ? (src[2] === 'pot' ? 'pot' : 'meat') : '';
    // ("right" only when the guess names the very source: the coming that brought it (the last stranger or trader to come
    // there in 21 days, the one the guess is about), the body it came off; another stranger, or the pot for the meat, is wrong)
    let came = null; for (let i = S.events.length - 1; i >= 0; i--) { const x = S.events[i]; if (t - x.t >= 21 * 24) break; if (x.v === ob.v && x.t <= t && (x.type === 'stranger' || x.type === 'trader')) { came = x; break; } }
    const very = say.k === 'stranger' ? !!came && came.id === src[1] && (say.ref ? came.type === 'stranger' && came.who.includes(say.ref) : came.type === 'trader') : say.k === 'dead' ? say.ref === src[1] : true;
    if (!!say.right !== (say.k === truth && very)) return ['right-or-wrong', `kept as ${say.right ? 'right' : 'wrong'}; the true source is ${src.slice(0, 2).join(' ')}${say.k === truth && !very ? ', and the guess is not about it' : ''}`];
    // ("right: they could see it" only of a right guess about one who was plainly sick with it as it was said)
    if (say.seen) { const c = ref && !ref.dead && !ref.gone ? ref.sick : null; if (!say.right || !c || (c.s !== ob.s && c.cs !== ob.s)) return ['not-seen', `"they could see it", but ${ref ? `${ref.name} was ${c ? 'sick with another' : 'not sick'}` : 'nobody is named'}${say.right ? '' : ', and the guess is wrong'}`]; }
    return null;
  }
  // ---- causes that tell a story (build 49): read as the sim keeps them, and every story's "Why?" against what it kept ----
  const TALK49 = 4.7, BAD49 = -0.3, DARK49 = -0.07;
  const NEEDS49 = (n) => [[n.food < 0.25, -0.15, 'hungry'], [n.warm < 0.25, -0.12, 'cold'], [n.thirst < 0.2, -0.1, 'thirsty'], [n.rest < 0.2, -0.07, 'tired'], [n.social < 0.2, -0.07, 'lonely']];
  // (the darkest thing weighing on p now, worked out here from the thoughts and the needs as they are, on a copy)
  function dark49(p) {
    let k = null, m = DARK49 + 1e-9;
    for (const t of p.th) if (t[2] > S.t && t[1] < m) { m = t[1]; k = [t[0], t[3] || 0]; }
    for (const [on, v, key] of NEEDS49(needNow(p))) if (on && v < m) { m = v; k = [key, 0]; }
    return k;
  }
  // fight-set: what set a fight off, read as its line is written
  function chkFightSet(p, q, e) {
    const set = e.d && e.d.set; if (!set) return ['none-kept', 'the line keeps nothing of what set it off'];
    const [how, mood, mid, at] = set;
    if (how === 'raid') { const r = C.eventById(e.because[0]); return r && r.type === 'raid' && r.who[0] === q.id && r.v === p.village ? null : ['no-raid', `the line does not hang on a raid of ${q.name}'s on ${p.name}'s store`]; }
    const dk = dark49(p);
    if (!dk) { if (mood) return ['nothing-weighs', `nothing weighs on ${p.name} (${mood} kept)`]; }
    else if (mood !== dk[0] || (mid || 0) !== dk[1]) return ['not-the-darkest', `the darkest thing weighing on ${p.name} is ${dk[0]}${dk[1] ? ` (#${dk[1]})` : ''}, not ${mood || 'nothing'}${mid ? ` (#${mid})` : ''}`];
    if (how === 'low') return p.mood < 0.24 ? null : ['not-low', `${p.name}'s mood is ${f1(p.mood)}`];
    if (how !== 'words') return ['unknown-how', String(how)];
    if (p.asleep || q.asleep || dist(p, q) > TALK49) return ['not-talking', `${q.name} is ${f1(dist(p, q))} m off${p.asleep || q.asleep ? ', asleep' : ''}`];
    if (C.talkPlace && (at || '') !== C.talkPlace(p, q)) return ['not-there', `kept as "${at}", they are at "${C.talkPlace(p, q)}"`];
    return null;
  }
  // fight-bad: where the bad blood began, as the line keeps it, against the record of the regard as the blow falls
  function chkFightBad(p, q, e) {
    // (build 58: the record of a regard that is bad blood still, under -0.3: one cooled over it keeps its record until it is
    // back over nought, and that one is not where bad blood "began", there being none; the regard is held to it below)
    const held = (x, y) => (x.rel[y.id]?.badWhy && (x.rel[y.id].a ?? 0) < BAD49 ? x.rel[y.id].badWhy : null);
    const rp = held(p, q), rq = held(q, p), want = rp ? [p.id, ...rp] : rq ? [q.id, ...rq] : null, got = e.d && e.d.bad;
    if (JSON.stringify(want) !== JSON.stringify(got || null)) return ['not-the-record', `the record has ${JSON.stringify(want)}, the line ${JSON.stringify(got || null)}`];
    if (!got) return null;
    const [whose, t] = got, x = whose === p.id ? p : q, y = x === p ? q : p, a = x.rel[y.id]?.a ?? 0;
    if (a >= BAD49) return ['not-bad', `${x.name}'s regard for ${y.name} is ${f1(a)}`];
    return t > S.t + 0.005 ? ['after', 'kept after the fight'] : null;            // (the hour is kept to the hundredth, rounded)
  }
  // bad-began: where bad blood began, as like() keeps it, this very hour
  function chkBadBegan(a, b, r) {
    const [t, how, line, more] = r, l = line ? C.eventById(line) : null, now = Math.abs(t - S.t) < 0.011, at = (e, type) => !!e && e.type === type && Math.abs(e.t - S.t) < 0.011;
    if (!now) return ['not-now', `kept for hour ${t}, it is ${f1(S.t)}`];
    if ((a.rel[b.id]?.a ?? 0) >= BAD49) return ['not-bad', `${a.name}'s regard for ${b.name} is not under ${BAD49}`];
    if (how === 'words') { if (a.asleep || b.asleep || dist(a, b) > TALK49) return ['not-talking', `${b.name} is ${f1(dist(a, b))} m off`]; return C.talkPlace && (more || '') !== C.talkPlace(a, b) ? ['not-there', `kept "${more}", they are at "${C.talkPlace(a, b)}"`] : null; }
    if (how === 'blows') return at(l, 'brawl') && l.who.includes(a.id) && l.who.includes(b.id) ? null : ['no-fight', 'no fight of the two now'];
    if (how === 'tale') return at(l, 'dispute') && l.who.includes(a.id) && l.who.includes(b.id) && l.d?.tale === more ? null : ['no-dispute', 'no dispute of the two over that tale now'];
    if (how === 'boast' || how === 'grudge') { const tl = S.tales.find((x) => x.id === more); return at(l, 'dispute') && l.who[0] === b.id && l.d?.tale === more && !!tl && tl.vers.some((v) => v.by === b.id && v.why === how) ? null : ['no-telling', `${b.name} did not tell that tale ${how === 'boast' ? 'to look the better for it' : 'out of a grudge'} now`]; }
    if (how === 'slight') { const tl = S.tales.find((x) => x.id === more); return b.task && b.task.k === 'tell' && !!tl && tl.truth.hero === a.id ? null : ['no-slight', `${b.name} is not telling a tale of ${a.name}'s`]; }
    if (how === 'blame') { const rm = S.rumours.find((x) => x.id === more); return rm && rm.about === b.id && Math.abs(rm.t - S.t) < 0.011 ? null : ['no-word', `no word going round now that ${b.name} took it`]; }
    if (how === 'thief') return (at(l, 'theft') && l.who[0] === b.id && l.who.length > 1) || (at(l, 'truth') && l.who[1] === b.id) ? null : ['not-caught', `${b.name} was not caught, nor shown to have stolen, now`];
    // (build 51) spoken ill of: a listener of the speaker's (more) beside them; the one spoken of hearing it, and the
    // speaker heard, within 6 m; kin or a close friend taking a side in a fight seen now
    if (how === 'badmouth') { const s = C.living(more); return s && !s.asleep && dist(a, s) <= TALK49 ? null : ['no-speaker', `nobody speaking ill of ${b.name} beside ${a.name}`]; }
    if (how === 'heard' || how === 'caught') { const l2 = C.living(more); return l2 && !a.asleep && !a.in && dist(a, b) < 6.5 ? null : ['not-heard', `${b.name} is ${f1(dist(a, b))} m off`]; }
    if (how === 'side') return at(l, 'brawl') && l.who.includes(b.id) && l.who.includes(more) && !l.who.includes(a.id) ? null : ['no-fight', `no fight of ${b.name}'s now`];
    return ['unknown-how', String(how)];
  }
  // sick-foul: why the water was foul, kept as a case took
  function chkFoul(q, src, how) {
    const fw = q.inc && q.inc.fwWhy, want = src && src[0] === 'w' && src[3] === 'village';
    if (!want) return fw ? ['kept-for-other', `kept for a source of kind ${src && src[3]}`] : null;
    if (!fw) return ['none-kept', 'nothing kept of why the water was foul'];
    const n = C.homesBy(src[1], src[2], src[4]); if (fw[0] !== n) return ['homes', `${n} homes of that village within 30 m, kept ${fw[0]}`];
    if (how === 'water') { if (fw[1] !== (S.weather.wet ? 1 : 0) || fw[2] !== Math.round(S.weather.temp)) return ['weather', `wet ${S.weather.wet ? 1 : 0}, ${Math.round(S.weather.temp)} degrees; kept ${fw[1]}, ${fw[2]}`]; }
    else if (fw[1] !== -1 || fw[2] !== null) return ['weather-from-jar', 'weather kept for water from the jar'];
    return null;
  }
  // (a line of why the water was foul: the homes and the weather as some case kept them (d.fw), the grave or the body of
  // one who is dead, and dead of the flux where it says so)
  function chkFoulLine(text) {
    let m = text.match(/^(?:The (?:well stands among|water there runs below) (a|\d+) houses? of ([^,]+), and what they throw out (?:seeps down|washes) into it|What (.+?) throws out (?:seeps down into the well|washes into the water there))(, and the rain was washing it in)?(?:[;,] (?:and )?the warm days made it worse)?\.$/);
    if (m) { if (m[3]) m[2] = m[3]; m[3] = m[4];
      const n = m[1] ? (m[1] === 'a' ? 1 : +m[1]) : 0, rain = !!m[3], warm = /warm days/.test(text); if (!n && !rain && !warm) return null;   // (what the village throws out: the source's own kind, nothing more said)
      const ok = S.events.some((e) => e.d && e.d.fw && e.d.src && e.d.src[3] === 'village' && S.villages.find((v) => v.id === e.d.src[4])?.name === m[2] && (n ? e.d.fw[0] === n : !(e.d.fw[0] > 0)) && (e.d.fw[1] === 1) === rain && ((e.d.fw[2] ?? -99) >= 18) === warm);
      return ok ? null : ['foul-kept', `"${text}": no case kept that`];
    }
    m = text.match(/^(.+?) lies buried (?:close by the well|above the water there)(, dead of the flux)?, and the grave seeps into it\.$/);
    if (m) { const g = S.graves.find((x) => C.anyone(x.who)?.name === m[1]), d = g && S.dead[g.who]; if (!g) return ['no-grave', `"${text}"`]; if (!!m[2] !== !!(d && /flux/.test(d.cause || ''))) return ['flux', `"${text}"`]; return null; }
    m = text.match(/^(.+?) died( of the flux)?, and the body lay unburied by the (?:well|water)\.$/);
    if (m) { const d = Object.values(S.dead).find((x) => x && x.name === m[1]); if (!d) return ['not-dead', `"${text}"`]; if (!!m[2] !== /flux/.test(d.cause || '')) return ['flux', `"${text}"`]; return null; }
    if (/^A dead beast lay rotting (?:close by the well|in the water above)\.$/.test(text)) return null;
    return ['foul', `"${text}"`];
  }
  // story-cause: every sentence of a story's "Why?" against what it rests on
  const NATURE49 = new Set(['bounty', 'frost', 'storm', 'drought', 'rain', 'season', 'ripe', 'lamb', 'blight', 'harvest', 'age', 'cull', 'starfall', 'wolves', 'plenty', 'birth']);
  const MOODRE = { grief: /was grieving(?: for (\S+))?/, accused: /had been blamed for food/, hurt: /was hurting from a wound/, sick: /was ill\b/, shamed: /had been shamed/, slighted: /had been made little of/, unburied: /the dead lay unburied/, hungry: /was hungry/, cold: /was cold to the bone/, thirsty: /was parched/, tired: /was worn out/, lonely: /had had nobody to talk to/ };
  function chkStoryCause(st, k) {
    const line = (id) => (id ? C.eventById(id) : null), lead = line(st.lead);
    for (const l of k.lines) {
      if (l.from === 'bad' && lead && lead.type === 'mend' && !(lead.d && lead.d.mend && lead.d.mend[0] === 'sorry')) {      // (build 51: bad blood eased, where it began as the line kept it)
        const bd = lead.d && lead.d.bad; if (!bd || bd[1] !== l.t) return ['not-kept', `"${l.text}": the line keeps ${JSON.stringify(bd || null)}`]; continue;
      }
      if (l.from === 'fight') { const e = line(l.id); if (!e || e.type !== 'brawl' || !lead || lead.type !== 'mend' || lead.because[0] !== e.id) return ['not-its-fight', `"${l.text}"`]; continue; }
      if (l.from === 'set' || l.from === 'bad' || l.from === 'first' || l.from === 'grudge') {
        const fight = lead && lead.type === 'mend' ? line(lead.because[0]) : lead && lead.type !== 'brawl' && st.why && line(st.why.id)?.type === 'brawl' ? line(st.why.id) : lead;      // (build 51: a sorry's "Why?" tells the fight it was said for; a story whose why is a fight, that fight's)
        const e = line(l.id && l.from !== 'bad' ? l.id : fight && fight.id), f = l.from === 'set' ? e : fight;
        if (!f || f.type !== 'brawl') return ['no-fight', `"${l.text}" rests on no fight`];
        const gr = (f.d && f.d.grudge) || [];
        if (/held a grudge/.test(l.text)) { const bd = f.d && f.d.bad, h = l.from === 'bad' ? (bd ? bd[0] : 0) : gr.length === 1 ? gr[0] : 0; if (!gr.length || (h && !gr.includes(h)) || (gr.length > 1) !== /each other/.test(l.text) || (gr.length === 1 && h && !l.text.startsWith(`${C.anyone(h)?.name} `))) return ['grudge', `"${l.text}": the fight keeps ${JSON.stringify(gr)}`]; }
        if (l.from === 'grudge') { if (!gr.length || !/held a grudge/.test(l.text)) return ['grudge', `"${l.text}": no grudge kept`]; continue; }
        const [a, b] = f.who, A = C.anyone(a)?.name, B = C.anyone(b)?.name;
        if (l.from === 'set') { const s = f.d && f.d.set; if (!s) return ['nothing-kept', `"${l.text}": the fight kept nothing`]; if (!l.text.includes(A) || !l.text.includes(B)) return ['names', `"${l.text}" does not name ${A} and ${B}`];
          if (s[1] && MOODRE[s[1]]) { const m = l.text.match(MOODRE[s[1]]); if (!m) return ['mood', `"${l.text}" does not say what was kept (${s[1]})`]; if (s[1] === 'grief' && m[1]) { const d = line(s[2]); if (!d || d.type !== 'death' || C.anyone(d.who[0])?.name !== m[1].replace(/[.,:]$/, '')) return ['grieved', `"${l.text}": the line kept is not ${m[1]}'s death`]; } }
          else if (s[1]) return ['mood', `unknown ${s[1]}`]; else if (Object.values(MOODRE).some((re) => re.test(l.text))) return ['mood', `"${l.text}" says something weighed, none was kept`];
          if (s[0] === 'words' && !/had words/.test(l.text)) return ['how', `"${l.text}"`]; if (s[0] === 'low' && !/sick at heart/.test(l.text)) return ['how', `"${l.text}"`]; if (s[0] === 'raid' && !/caught .* taking food/.test(l.text)) return ['how', `"${l.text}"`]; }
        else if (l.from === 'bad') { const bd = f.d && f.d.bad; if (!bd || bd[1] !== l.t) return ['not-kept', `"${l.text}": the fight keeps ${JSON.stringify(bd || null)}`]; }
        else { const pair = (x) => x.type === 'brawl' && x.who.includes(a) && x.who.includes(b); if (!pair(e) || e.t >= f.t || S.events.some((x) => pair(x) && x.t < e.t)) return ['not-first', `"${l.text}": #${l.id} is not their first fight before this one`]; }
      } else if (l.from === 'sick') { if (!S.events.some((x) => x.d && x.d.why === l.text)) return ['not-kept', `"${l.text}" is no case's own line`]; }
      else if (l.from === 'foul') { const r = chkFoulLine(l.text); if (r) return r; }
      else if (l.from === 'knew') { const ob = st.kind === 'outbreak' ? S.outbreaks.find((o) => `outbreak:${o.id}` === st.key.replace(/[|+].*$/, '')) : null; if (ob && ob.say && ob.say.k === 'river') return ['they-say', 'the village says the river is bad']; }
      else if (l.from === 'wed') { const e = line(l.id), par = lead ? lead.who.slice(0, 2) : []; if (!e || e.type !== 'wedding' || !par.every((id) => e.who.includes(id)) || e.t >= lead.t) return ['not-their-wedding', `"${l.text}"`]; }
      else if (l.from === 'court') { const e = line(l.id); if (!e || e.type !== 'court' || !lead || lead.type !== 'wedding' || !lead.who.slice(0, 2).every((id) => e.who.includes(id)) || e.t >= lead.t || (C.said ? C.said(e) : e.text) !== l.text) return ['not-their-courting', `"${l.text}"`]; }
      else if (l.from === 'plan') { const e = line(l.id); if (!e || e.type !== 'plan' || !st.ids.includes(e.id) || (C.said ? C.said(e) : e.text) !== l.text) return ['not-its-plan', `"${l.text}"`]; }
      else if (l.from === 'why') { if (!st.why || st.why.id !== l.id || st.why.text !== l.text) return ['not-its-why', `"${l.text}"`]; }
      else if (l.from === 'back') { const w = line(st.why?.id), seen = new Set(), up = (e, d) => { if (!e || d > 60 || seen.has(e.id)) return false; seen.add(e.id); return e.because.includes(l.id) || e.because.some((b) => up(line(b), d + 1)); }; if (!up(w, 0)) return ['not-a-cause', `"${l.text}" is not a cause on record of its why`]; }
      else return ['unknown', String(l.from)];
    }
    if (k.nature && (k.lines.length || !(NATURE49.has(st.kind) || (lead && lead.type === 'death' && /full of years/.test(lead.text))))) return ['not-nature', `"${st.text}" said to be the way of nature`];
    return null;
  }
  // (a run's end: every story on record, every sentence of its "Why?")
  function causes() { grudgeLines(); if (!C.story || !C.story.cause) return; for (const st of C.story.stories('all').stories) { const k = C.story.cause(st); event('story-cause', CHRON49, `${st.text} | ${k.lines.map((l) => l.text).join(' ') || k.none}`, chkStoryCause(st, k), null); } }
  // ---- (build 51) grudges ----
  const reg50 = (x, y) => x.rel[y.id]?.a ?? 0, BAD50 = -0.3, SEATED50 = new Set(['sit', 'warm', 'eat', 'listen', 'talk']);
  const atFire50 = (q, v, seated) => !q.gone && !q.asleep && !q.in && !q.io && q.village === v.id && dist(q, hearth(v)) < 3.6 && (!seated || (!q.leg && SEATED50.has(q.act)));
  const heeds50 = (x, p, v) => { const r = reg50(x, p); return r >= 0 && reg50(p, x) >= 0 && (r > 0.3 || C.kin(x, p) || x.spouse === p.id || v.head === p.id || p.age > 60); };
  // fight-grudge: d.grudge names those holding a grudge as the blow falls
  function chkFightGrudge(p, q, e) {
    const want = [p, q].filter((x) => reg50(x, x === p ? q : p) < BAD50).map((x) => x.id), got = (e.d && e.d.grudge) || [];
    return JSON.stringify(want) === JSON.stringify(got) ? null : ['not-held', `held: ${JSON.stringify(want)}, kept ${JSON.stringify(got)}`];
  }
  // mend-peace: as it is made
  function chkPeace(o) {
    const { p, x, y, took, ax, ay, e } = o, v = vil(p), l = C.eventById(e); if (!v || !l) return ['no-line', 'no village or line'];
    if (!atFire50(p, v, false)) return ['not-at-fire', `${p.name} is ${f1(dist(p, hearth(v)))} m from the hearth`];
    for (const q of [x, y]) if (!atFire50(q, v, true)) return ['not-sitting', `${q.name}: ${doingOf(q)}, ${f1(dist(q, hearth(v)))} m from the hearth`];
    if (!(ax < BAD50 || ay < BAD50)) return ['no-grudge', `regards ${f1(ax)} and ${f1(ay)}`];
    for (const q of [x, y]) if (!heeds50(q, p, v)) return ['no-heed', `${q.name} has no reason to heed ${p.name}, or one of them thinks ill of the other`];
    const z = ay < ax ? y : x, want = took ? `${p.name} made peace between ${x.name} and ${y.name} at the fire.` : `${p.name} tried to make peace between ${x.name} and ${y.name} at the fire, but ${z.name} would not hear of it.`;
    return l.text === want ? null : ['words', `"${l.text}", want "${want}"`];
  }
  // mend-sorry: as it is said
  function chkSorry(o) {
    const { p, y, took, f, e } = o, l = C.eventById(e), fl = C.eventById(f);
    if (y.asleep || y.in || y.io || dist(p, y) > 3.5) return ['not-beside', `${y.name}: ${doingOf(y)}, ${f1(dist(p, y))} m off`];
    if (!fl || fl.type !== 'brawl' || !fl.who.includes(p.id) || !fl.who.includes(y.id) || S.t - fl.t > 96) return ['no-fight', 'no fight of the two within four days'];
    const want = took ? `${p.name} said sorry to ${y.name} for their fight, and ${y.name} took it.` : `${p.name} said sorry to ${y.name} for their fight, but ${y.name} would not hear it.`;
    return l && l.text === want ? null : ['words', `"${l && l.text}"`];
  }
  // (build 72) fire-said: one turn of talk at the fire, as it is spoken (C.fireSaid)
  const WW72 = { farm: 'the fields', fish: 'the fishing', wood: 'the woodcutting', build: 'building', mine: 'the stone', hunt: 'the hunt', cook: 'the cooking', heal: 'the sick', lore: 'the tales', herd: 'the flock', forage: 'foraging', guard: 'the watch', haul: 'carrying', join: "the joiner's bench", nets: 'the nets', shear: 'the shearing' };
  const AGO72 = '(today|yesterday|\\S+ days ago)';
  function chkFireSaid(p, q, T, words) {
    const v = vil(p); if (!v) return ['no-village', p.name];
    const day = Math.floor(S.t / 24), agoOk = (w, t) => { const d = Math.floor((S.t - t) / 24); return [d - 1, d, d + 1].some((x) => x >= 0 && (x < 1 ? 'today' : x === 1 ? 'yesterday' : `${NUM(x)} days ago`) === w); };
    const evs = (type) => S.events.filter((e) => e.type === type && e.v === v.id && S.t - e.t < 12 * 24), named = (n) => S.people.find((x) => !x.gone && x.village === v.id && x.name === n), reg = (a, b) => a.rel[b.id]?.a ?? 0;
    const kinTo = (a, b) => kinOf(a, b) || a.spouse === b.id || (a.kids || []).includes(b.id) || (b.kids || []).includes(a.id), popOk = (w) => { const n = S.people.filter((x) => !x.gone && x.village === v.id).length; return [n - 1, n, n + 1].some((x) => NUM(x) === w); };
    const top = C.topWork(p), hoursOk = (n, w) => !!top && WW72[top[0]] === w && [top[1] - 1, top[1], top[1] + 1].some((x) => NUM(x) === n.toLowerCase()) && top[1] >= 3;
    let m;
    if ((m = words.match(new RegExp(`^(Our )?(.+?) (?:was|were) born(?: to (\\S+))? ${AGO72}\\.(?: We are (\\S+) at this fire now\\.)?$`)))) {
      for (const n of m[2].split(' and ')) { const c = S.people.find((x) => !x.gone && x.name === n && x.age < 0.1 && (x.mother === p.id || x.father === p.id || !m[1])); if (!c) return ['no-child', `no newborn ${n}${m[1] ? ` of ${p.name}'s` : ''}`]; if (!agoOk(m[4], c.born)) return ['when', `${n} was born ${f1((S.t - c.born) / 24)} days ago`]; if (m[3] && C.anyone(c.mother)?.name !== m[3]) return ['mother', `${n}'s mother is ${C.anyone(c.mother)?.name}`]; }
      return m[5] && !popOk(m[5]) ? ['pop', `${S.people.filter((x) => !x.gone && x.village === v.id).length} live at ${v.name}`] : null;
    }
    if ((m = words.match(new RegExp(`^(\\S+) died ${AGO72}\\.( I grieve for (?:her|him)\\.)?$`)))) {
      const e = evs('death').find((x) => C.anyone(x.who[0])?.name === m[1] && agoOk(m[2], x.t)); if (!e) return ['no-death', `no death of a ${m[1]} at ${v.name} then`];
      return m[3] && !p.th.some((t) => t[0] === 'grief') ? ['no-grief', `${p.name} has no grief in mind`] : null;
    }
    if ((m = words.match(new RegExp(`^(\\S+) and (I|\\S+) were wed ${AGO72}\\.$`)))) {
      const e = evs('wedding').find((x) => agoOk(m[3], x.t) && x.who.some((id) => C.anyone(id)?.name === m[1]) && (m[2] === 'I' ? x.who.includes(p.id) : x.who.some((id) => C.anyone(id)?.name === m[2]))); return e ? null : ['no-wedding', 'no such wedding here then'];
    }
    if ((m = words.match(new RegExp(`^The wolves came at (\\S+) ${AGO72}\\.( I do not sleep easy\\.)?$`)))) {
      if (m[1] !== v.name || !evs('attack').some((x) => agoOk(m[2], x.t))) return ['no-wolves', `no wolves at ${v.name} then`]; return m[3] && !((p.gripe.wolves || 0) > 0.1) ? ['no-fear', `${p.name}'s fear of wolves is ${f1(p.gripe.wolves || 0)}`] : null;
    }
    if ((m = words.match(new RegExp(`^The wolves were at our gate ${AGO72}\\. It was barred\\.$`)))) return evs('prowl').some((x) => agoOk(m[1], x.t)) ? null : ['no-prowl', 'no wolves at the barred gate then'];
    if ((m = words.match(new RegExp(`^A party of (\\S+) left (\\S+) ${AGO72} for new ground\\.(?: (\\S+) went with them, my own kin\\.)?$`)))) {
      const e = evs('exodus').find((x) => agoOk(m[3], x.t) && NUM(x.who.length) === m[1]); if (!e || m[2] !== v.name) return ['no-party', `no party of ${m[1]} left ${v.name} then`];
      if (m[4]) { const k = e.who.map((id) => C.anyone(id)).find((x) => x && x.name === m[4]); if (!k || !kinTo(p, k)) return ['not-kin', `${m[4]} is no kin of ${p.name}'s in that party`]; }
      return null;
    }
    if ((m = words.match(new RegExp(`^We raised the (.+?) ${AGO72}\\. (\\S+) is an? (\\S+) now\\.$`)))) { const e = evs('standing').find((x) => agoOk(m[2], x.t)); return e && m[3] === v.name && e.text.includes(`raised its ${m[1]}`) && e.text.includes(`is a ${m[4]} now`) ? null : ['no-raising', 'no such work raised here then']; }
    if ((m = words.match(new RegExp(`^Lightning struck (?:the (.+?)|our great roof) ${AGO72}, and it (still stands|burned)\\.$`)))) { const e = evs('roofbolt').find((x) => agoOk(m[2], x.t)), b = e && S.buildings.find((x) => x.id === e.d.b); if (!e) return ['no-bolt', 'no lightning on the roof then']; return (m[3] === 'still stands') === !!(b && b.prog >= 1) ? null : ['stands', b ? `prog ${f1(b.prog)}` : 'gone']; }
    if ((m = words.match(new RegExp(`^The (.+?) is mended, ${AGO72}\\. We have our standing back\\.$`)))) return evs('restored').some((x) => agoOk(m[2], x.t)) && !v.lost ? null : ['no-mending', 'no standing won back here then'];
    if ((m = words.match(/^The (.+?) stands neglected\. It wants mending\.$/))) return v.lost && v.lost.id && C.WORKS[v.lost.k].word === m[1] ? null : ['not-neglected', JSON.stringify(v.lost || null)];
    if ((m = words.match(/^We have lost our (.+?): it (burned|fell in)\. It must be raised again\.$/))) return v.lost && !v.lost.id && C.WORKS[v.lost.k].word === m[1] && (v.lost.why === 'fire') === (m[2] === 'burned') ? null : ['not-lost', JSON.stringify(v.lost || null)];
    if ((m = words.match(/^The (.+?) stands at (\S+) of its (\S+) steps\.$/)) || (m = words.match(/^The ground is marked out for the (.+?)\.$/))) { const b = S.buildings.find((x) => x.v === v.id && x.common && C.WORKS[x.kind] && C.WORKS[x.kind].word === m[1] && (x.prog < 1 || S.t - x.t < 24)); if (!b) return ['no-work', `no ${m[1]} under way at ${v.name}`]; const n = stepsOf(b).length; return !m[2] ? (b.step <= 1 ? null : ['step', `${b.step} of ${n}`]) : m[3] === NUM(n) && [b.step - 1, b.step, b.step === n ? n : b.step].some((x) => NUM(x) === m[2]) ? null : ['step', `${b.step} of ${n}`]; }
    if ((m = words.match(/^(\S+) has walked out to look at new ground (.+)\.$/)) || (m = words.match(/^(\S+) is back from looking at the ground (.+)\.$/)) || (m = words.match(/^(I) have been to look at the ground (.+)\.$/))) { const t = (S.trips || []).find((x) => x.v === v.id && !x.end && x.where === m[2] && (m[1] === 'I' ? x.by === p.id : C.anyone(x.by)?.name === m[1])); return t ? null : ['no-trip', `no such walk to the ground ${m[2]}`]; }
    if ((m = words.match(/^I hold a grudge against (\S+?)(?:: (.+))?\.$/))) {
      const y = named(m[1]) , r = y && p.rel[y.id]; if (!y || !r || !(r.a < -0.25)) return ['no-grudge', `${p.name}'s regard of ${m[1]} is ${r ? f1(r.a) : 'none'}`];
      const how = r.badWhy && r.badWhy[1], more = r.badWhy && C.anyone(r.badWhy[3])?.name, him = y.sex === 'f' ? 'her' : 'him';
      const want = !m[2] ? null : /^we had words/.test(m[2]) ? 'words' : m[2] === 'we came to blows' ? 'blows' : m[2] === `I heard ${y.name} speak ill of me` ? 'heard' : m[2] === `${more} spoke ill of ${him} to me` ? 'badmouth' : m[2] === `I took ${more}'s side in a fight with ${him}` ? 'side' : m[2] === `${y.name} heard me speak ill of ${him}` ? 'caught' : '?';
      return want && want !== how ? ['began', `it began: ${how}${more ? ` (${more})` : ''}`] : null;
    }
    if (words === 'I am with child.') return p.preg ? null : ['not-with-child', p.name];
    if ((m = words.match(/^(\S+) and I are walking out together\.$/))) { const ct = C.courtOf && C.courtOf(p), o = ct && C.anyone(ct.a === p.id ? ct.b : ct.a); return o && o.name === m[1] ? null : ['not-courting', `${p.name} walks out with ${o ? o.name : 'nobody'}`]; }
    const hm = S.buildings.find((b) => b.id === p.home);
    if (words === 'I have no roof of my own yet.') return !hm ? null : ['has-roof', hm.kind];
    if (words === 'We still sleep under canvas.') return hm && hm.kind === 'tent' ? null : ['no-tent', hm ? hm.kind : 'no home'];
    if (words === 'I have a roof here. I stay.') return hm && hm.kind !== 'tent' ? null : ['no-roof', hm ? hm.kind : 'no home'];
    if ((m = words.match(/^We are going hungry at (\S+)\.$/))) return m[1] === v.name && v.cond.famine ? null : ['no-famine', v.name];
    const need = (k, lim) => (p.need[k] < lim ? null : ['not-so', `${k} ${f1(p.need[k])}`]);
    if (words === 'I am hungry.') return need('food', 0.4);
    if (words === 'I am cold through.') return need('warm', 0.4);
    if (words === 'I am worn out.') return need('rest', 0.35);
    if (words === 'I am hurt, and it mends slowly.') return p.wounds.length ? null : ['not-hurt', p.name];
    if (words === 'So am I.') return T.reply === 'hungry' ? need('food', 0.4) : T.reply === 'cold' ? need('warm', 0.4) : T.reply === 'tired' ? need('rest', 0.35) : ['answer-to', T.reply || 'nothing'];
    if ((m = words.match(/^(\S+) of every ten of my hours of late went to (.+)\.$/))) return hoursOk(m[1], m[2]) ? null : ['hours', JSON.stringify(top)];
    if (words === 'Mine too.') { const tq = C.topWork(q); return top && tq && top[0] === tq[0] ? null : ['hours', `${JSON.stringify(top)} against ${JSON.stringify(tq)}`]; }
    if ((m = words.match(/^Mine went to (.+)\.$/))) return top && WW72[top[0]] === m[1] ? null : ['hours', JSON.stringify(top)];
    // answers
    if ((m = words.match(/^A child is good for (\S+)\. We are (\S+) at this fire now\.$/))) return m[1] === v.name && popOk(m[2]) ? null : ['pop', v.name];
    if ((m = words.match(/^My (\S+) is (not yet one|\S+)\.$/))) { const c = (p.kids || []).map((id) => C.living(id)).find((x) => x && x.name === m[1]); return c && (m[2] === 'not yet one' ? c.age < 1.01 : NUM(Math.floor(c.age)) === m[2] || NUM(Math.floor(c.age) - 1) === m[2]) ? null : ['child', c ? `${c.name} is ${f1(c.age)}` : `no child ${m[1]}`]; }
    const deadNamed = (n) => S.people.find((x) => x.gone && x.name === n && evs('death').some((e) => e.who[0] === x.id)) || evs('death').map((e) => C.anyone(e.who[0])).find((x) => x && x.name === n);
    if ((m = words.match(/^I miss (?:her|him) too\.$/))) { const d = evs('death').map((e) => C.anyone(e.who[0])).filter(Boolean); return d.some((x) => kinTo(p, x) || reg(p, x) > 0.3) ? null : ['not-near', `${p.name} was near to none who died here of late`]; }
    if ((m = words.match(/^There was bad blood between (\S+) and me, and now it cannot be mended\.$/))) { const d = deadNamed(m[1]); return d && reg(p, d) < -0.3 ? null : ['no-bad-blood', m[1]]; }
    if ((m = words.match(/^(\S+) was (\S+)\.$/))) { const d = deadNamed(m[1]); return d && NUM(Math.floor(d.age)) === m[2] ? null : ['age', d ? f1(d.age) : `no ${m[1]} died here of late`]; }
    if (words === 'I fear them too.') return (p.gripe.wolves || 0) > 0.1 ? null : ['no-fear', f1(p.gripe.wolves || 0)];
    if ((m = words.match(/^I fear for my (child|children)\.$/))) { const n = (p.kids || []).map((id) => C.living(id)).filter((c) => c && c.age < 12).length; return (m[1] === 'child' ? n === 1 : n > 1) ? null : ['children', `${n} under twelve`]; }
    if (words === 'They do not frighten me.') return p.g.nerve > 0.7 ? null : ['nerve', f1(p.g.nerve)];
    if (words === 'I had not thought them so near.') return (p.gripe.wolves || 0) <= 0.25 ? null : ['feared-already', f1(p.gripe.wolves || 0)];
    if (words === 'I would go with a party myself.') return p.age >= 16 && p.age < 32 && p.g.zest + p.g.nerve > 1.1 ? null : ['not-restless', `${f1(p.age)} years, zest ${f1(p.g.zest)}, nerve ${f1(p.g.nerve)}`];
    if ((m = words.match(/^(\S+) is my kin\. I would have it mended\.$/))) { const y = named(m[1]); return y && kinTo(p, y) ? null : ['not-kin', m[1]]; }
    if ((m = words.match(/^(\S+) has been a friend to me\. I would let it lie\.$/))) { const y = named(m[1]); return y && reg(p, y) > 0.3 ? null : ['not-friend', y ? f1(reg(p, y)) : m[1]]; }
    if ((m = words.match(/^I think no better of (\S+)\.$/))) { const y = named(m[1]); return y && reg(p, y) < -0.3 ? null : ['no-grudge', y ? f1(reg(p, y)) : m[1]]; }
    if ((m = words.match(/^That is between you and (\S+)\.$/))) { const y = named(m[1]); return y && !kinTo(p, y) && reg(p, y) <= 0.3 && reg(p, y) >= -0.3 && reg(q, y) < -0.25 ? null : ['not-so', m[1]]; }
    if ((m = words.match(/^(?:I came on the old walls of (\S+), (.+?)|The old walls of (\S+) stand (.+?))\. Its last fire went out in Year (\d+)\.$/))) {
      const x = S.villages.find((u) => u.name === (m[1] || m[3])); if (!x || S.people.some((o) => !o.gone && o.village === x.id)) return ['not-dead', m[1] || m[3]];
      if (!S.buildings.some((b) => b.v === x.id && b.kind === 'ruin')) return ['no-ruins', x.name]; if (x.goneT == null || calendarOf(x.goneT).year !== +m[5]) return ['year', `empty since ${x.goneT}`];
      if ((m[2] || m[4]) !== `${C.compass(x.x - v.x, x.z - v.z)} of ${v.name}`) return ['where', `${C.compass(x.x - v.x, x.z - v.z)} of ${v.name}`];
      return m[1] && !(v.rf && v.rf[2] === p.id) ? ['not-finder', JSON.stringify(v.rf || null)] : null;
    }
    // (build 73) the rest of what is said at the fire: what happened here of late, and what is answered by tie and temper
    {
      const kin73 = (a, b) => !!a && !!b && (kinTo(a, b) || C.kin(a, b) || C.kin(b, a)), nameIn = (e, n) => (e.who || []).some((id) => C.anyone(id)?.name === n), kidsU12 = (x) => (x.kids || []).map((id) => C.living(id)).filter((c) => c && c.age < 12).length;
      const anyHere = (n) => named(n) || S.people.find((x) => x.name === n && x.village === v.id), CR73 = { Joiner: ['join', 'craft'], 'Net-maker': ['nets', 'craft'], Shearer: ['shear', 'herd'], Gatekeeper: ['gate', 'guard'], Mason: ['mason', 'mine'] };
      const ageOk = (w, lim) => p.age >= lim - 0.05 && [Math.floor(p.age), Math.floor(p.age) - 1].some((x) => NUM(x) === w);
      if ((m = words.match(new RegExp(`^(\\S+) and (I|\\S+) came to blows ${AGO72}\\.( I would do it again\\.| I am sorry for it now\\.)?$`)))) {
        const e = evs('brawl').find((x) => agoOk(m[3], x.t) && nameIn(x, m[1]) && (m[2] === 'I' ? x.who.includes(p.id) : nameIn(x, m[2]))); if (!e) return ['no-brawl', 'no such fight here then'];
        return m[4] && / again/.test(m[4]) && !(p.g.nerve > 0.7) ? ['not-bold', f1(p.g.nerve)] : m[4] && /sorry/.test(m[4]) && !(p.g.warm > 0.6) ? ['not-warm', f1(p.g.warm)] : null;
      }
      if ((m = words.match(new RegExp(`^The moot sat ${AGO72}, (\\S+) of us there\\.(?: (.+))?$`)))) {
        const e = evs('moot').find((x) => agoOk(m[1], x.t) && x.d && NUM(x.d.there) === m[2]); if (!e) return ['no-moot', `no moot of ${m[2]} at ${v.name} then`]; if (!m[3]) return null;
        for (const c of e.d.cases || []) { const X = C.anyone(c[0]), Y = C.anyone(c[1]); if (!X || !Y) continue;
          const want = Y.id === p.id ? (c[3] ? `I said sorry to ${X.name} before them all, and it was ${c[4] ? 'taken' : 'not taken'}.` : `I would not say sorry to ${X.name}, and I will not.`) : X.id === p.id ? `${Y.name} ${c[3] ? 'said sorry to me' : 'would not say sorry to me'} before them all.` : `${Y.name} answered to ${X.name} there, and ${c[3] ? 'said sorry' : 'would not say sorry'}.`;
          if (want === m[3]) return null; }
        return ['moot-case', `no such answer at that moot: "${m[3]}"`];
      }
      if ((m = words.match(new RegExp(`^It was market day at (\\S+) ${AGO72}\\.(?: (\\S+) of us went round it\\.)?$`)))) { const e = evs('market').find((x) => agoOk(m[2], x.t)); return e && m[1] === v.name && (!m[3] || (e.d && NUM(e.d.n) === m[3].toLowerCase())) ? null : ['no-market', `no such market at ${v.name} then`]; }
      if ((m = words.match(new RegExp(`^I came out of the wild ${AGO72}, and (\\S+) gave me a place at its fire\\.$`)))) return m[2] === v.name && evs('stranger').some((x) => agoOk(m[1], x.t) && x.who.includes(p.id)) ? null : ['no-stranger', p.name];
      if ((m = words.match(new RegExp(`^(\\S+) came out of the wild ${AGO72} and asked for a place at our fire\\.$`)))) return evs('stranger').some((x) => agoOk(m[2], x.t) && C.anyone(x.who[0])?.name === m[1]) ? null : ['no-stranger', m[1]];
      if ((m = words.match(new RegExp(`^A trader stopped at (\\S+) ${AGO72}: (.+)\\.$`)))) return m[1] === v.name && evs('trader').some((x) => agoOk(m[2], x.t) && x.text.includes(`: ${m[3]}, and the news`)) ? null : ['no-trader', 'no such trader here then'];
      if ((m = words.match(new RegExp(`^The harvest is in, ${AGO72}: (\\d+) measures of grain\\.$`)))) return evs('harvest').some((x) => agoOk(m[1], x.t) && x.text.includes(`brought in ${m[2]} measures of grain`)) ? null : ['no-harvest', 'no such harvest here then'];
      if ((m = words.match(new RegExp(`^(I|\\S+) put (.+?) to the fire ${AGO72}, and it was (agreed|not agreed)\\.$`)))) return evs('debate').some((x) => agoOk(m[3], x.t) && x.d && x.d.work && C.WORKS[x.d.work] && C.WORKS[x.d.work].a === m[2] && (m[1] === 'I' ? x.d.by === p.id : C.anyone(x.d.by)?.name === m[1]) && (x.d.out === 'agreed') === (m[4] === 'agreed')) ? null : ['no-debate', 'no such thing put to the fire here then'];
      if ((m = words.match(new RegExp(`^We went on lean rations ${AGO72}: the store would last (\\d+) days at full bowls\\.$`)))) return v.cond.ration && evs('ration').some((x) => x.id === v.cond.ration && agoOk(m[1], x.t) && x.d && String(x.d.days) === m[2]) ? null : ['no-ration', `${v.name} is not on lean rations since then`];
      if ((m = words.match(/^They have taken to calling (me|\S+) "(.+)"\.$/))) return evs('epithet').some((x) => x.text.includes(`"${m[2]}"`) && (m[1] === 'me' ? x.who.includes(p.id) : C.anyone(x.who[0])?.name === m[1])) ? null : ['no-name', 'no such name given here of late'];
      if ((m = words.match(new RegExp(`^I killed a wolf ${AGO72}\\.( Let the pack remember it\\.)?$`)))) return !evs('wolfkill').some((x) => agoOk(m[1], x.t) && x.who.includes(p.id)) ? ['no-wolf', p.name] : m[2] && !(p.g.nerve > 0.6) ? ['not-bold', f1(p.g.nerve)] : null;
      if ((m = words.match(new RegExp(`^(\\S+) killed a wolf ${AGO72}\\.$`)))) return evs('wolfkill').some((x) => agoOk(m[2], x.t) && C.anyone(x.who[0])?.name === m[1]) ? null : ['no-wolf', m[1]];
      if ((m = words.match(new RegExp(`^We bought (a sheep|\\d+ sheep) from a drover ${AGO72}\\.$`)))) return evs('trade').some((x) => agoOk(m[2], x.t) && x.text.includes(`bought ${m[1]} from a drover`)) ? null : ['no-drover', 'no such buying here then'];
      if ((m = words.match(/^(\S+) looks to (me|\S+) now\.$/))) return m[1] === v.name && (m[2] === 'me' ? v.head === p.id : C.anyone(v.head)?.name === m[2]) ? null : ['head', `${v.name} looks to ${C.anyone(v.head)?.name}`];
      if ((m = words.match(/^I am the (Joiner|Net-maker|Shearer|Gatekeeper|Mason) of (\S+)\.( It is my craft, and I am proud of it\.)?$/))) return !(m[2] === v.name && v.craft && v.craft[CR73[m[1]][0]] === p.id) ? ['no-craft', JSON.stringify(v.craft || null)] : m[3] && !(p.g.zest > 0.6) ? ['not-proud', f1(p.g.zest)] : null;
      if ((m = words.match(/^It is (a year|\S+ years) since my (mother|father|child|husband|wife) (\S+) died\.$/))) {
        const ids = m[2] === 'mother' ? [p.mother] : m[2] === 'father' ? [p.father] : m[2] === 'child' ? p.kids || [] : [p.spouse], d = ids.map((id) => S.dead[id]).find((x) => x && x.name === m[3] && x.cause !== 'left');
        if (!d) return ['no-such-dead', `${p.name} has no dead ${m[2]} called ${m[3]}`]; const days = Math.floor((S.t - d.died) / 24), yrs = Math.floor(days / 365);
        if ((m[2] === 'wife') !== (d.sex === 'f') && (m[2] === 'wife' || m[2] === 'husband')) return ['which', `${d.name} was a ${d.sex === 'f' ? 'wife' : 'husband'}`];
        return yrs >= 1 && days - yrs * 365 <= 4 && (yrs === 1 ? 'a year' : `${NUM(yrs)} years`) === m[1] ? null : ['when', `${d.name} died ${days} days ago`];
      }
      if ((m = words.match(/^I remember (her|him)\.$/))) { const d = T.f && S.dead[T.f.dead]; return d && (d.sex === 'f') === (m[1] === 'her') && p.born < d.died - 6 * 8760 + 1 && d.village === p.village ? null : ['not-known', d ? `${p.name} was ${f1((d.died - p.born) / 8760)} when ${d.name} died` : 'nobody named']; }
      if (words === 'It is a bitter night.') return S.weather.temp < 0 ? null : ['not-bitter', f1(S.weather.temp)];
      if ((m = words.match(/^(\S+) has the (\S+)\.$/))) { const y = anyHere(m[1]); return y && y.sick && y.sick.k === m[2] ? null : ['not-sick', `${m[1]}: ${y && y.sick ? y.sick.k : 'well'}`]; }
      // answers
      if (words === 'You look as if you had not slept since.') return q.need.rest < 0.6 && p.g.zest > 0.6 && reg(p, q) > 0.3 ? null : ['tease', `${q.name}'s rest ${f1(q.need.rest)}, zest ${f1(p.g.zest)}, regard ${f1(reg(p, q))}`];
      if ((m = words.match(/^(\S+) is my kin, and I am glad of (?:her|him)\.$/))) { const c = S.people.find((x) => !x.gone && x.name === m[1] && x.age < 0.1 && kin73(p, x)); return c ? null : ['not-kin', m[1]]; }
      if ((m = words.match(/^I am (\S+)\. My own turn cannot be far off\.$/))) return ageOk(m[1], 55) ? null : ['age', f1(p.age)];
      if ((m = words.match(/^I am (\S+)\. My walking is done\.$/))) return ageOk(m[1], 50) ? null : ['age', f1(p.age)];
      if (words === 'That was well done.') return (kin73(p, q) || reg(p, q) > 0.3) && evs('wolfkill').some((x) => x.who.includes(q.id)) ? null : ['not-so', q.name];
      if (words === 'Let them come. I have a hunter\'s hand.') return p.skill.hunt >= 4.9 && p.g.nerve > 0.5 ? null : ['no-hunter', f1(p.skill.hunt)];
      if ((m = words.match(/^My own kin (\S+) went with them\. The fire is quieter for it\.$/))) return evs('exodus').some((x) => x.who.map((id) => C.anyone(id)).some((o) => o && o.name === m[1] && kin73(p, o))) ? null : ['not-kin', m[1]];
      // (build 73) of old walls, and of a work lost
      if ((m = words.match(/^I stood among them\. (One wall is|(\S+) walls are) left, and no roof\.$/))) { const x = v.rf && S.villages.find((u) => u.id === v.rf[0]), n = x ? S.buildings.filter((b) => b.v === x.id && b.kind === 'ruin').length : 0; return !x || v.rf[2] !== p.id ? ['not-finder', JSON.stringify(v.rf || null)] : (m[2] ? NUMW65(m[2].toLowerCase()) : 1) === n ? null : ['walls', `${n} ruins stand there`]; }
      if (words === 'I would not sleep near such a place.') return p.g.nerve < 0.35 && v.rf ? null : ['nerve', f1(p.g.nerve)];
      if (words === 'I would see them for myself.') return p.g.zest > 0.7 && v.rf ? null : ['zest', f1(p.g.zest)];
      if ((m = words.match(/^We are (\S+), and it was raised for (\S+)\.$/))) { const n = S.people.filter((o) => !o.gone && o.village === v.id).length, lo = v.lost; return !lo || !lo.few ? ['not-let-go', JSON.stringify(lo || null)] : Math.abs(NUMW65(m[1]) - n) > 1 ? ['count', `${n} live here`] : NUMW65(m[2]) === lo.few[1] ? null : ['room', `raised for ${lo.few[1]}`]; }
      if (words === 'Then let us mend it.') return p.g.zest > 0.7 && v.lost && v.lost.id ? null : ['not-neglected', JSON.stringify(v.lost || null)];
      if (words === 'I worked on it with my own hands.') return S.buildings.some((b) => b.v === v.id && b.common && b.by && b.by[p.id]) ? null : ['no-hand', p.name];
      if ((m = words.match(/^Then say it to (\S+), not to me\.$/))) { const y = named(m[1]); return y && p.g.honest > 0.7 && !kin73(p, y) && reg(p, y) <= 0.3 && reg(p, y) >= -0.3 && reg(q, y) < -0.25 ? null : ['not-so', m[1]]; }
      if ((m = words.match(/^(\S+) (is my kin|has been a friend to me)\. I take (?:her|his) part in it\.$/))) { const y = anyHere(m[1]); return y && evs('brawl').some((x) => x.who.includes(y.id)) && (m[2] === 'is my kin' ? kin73(p, y) : reg(p, y) > 0.3) ? null : ['no-part', m[1]]; }
      if (words === 'Blows mend nothing.') return p.g.warm > 0.6 ? null : ['not-warm', f1(p.g.warm)];
      if (words === 'A fight clears the air.') return p.g.nerve > 0.7 ? null : ['not-bold', f1(p.g.nerve)];
      if ((m = words.match(/^(\S+) has been a friend to me\. I will not hear (?:her|him) blamed\.$/))) { const y = anyHere(m[1]); return y && reg(p, y) > 0.3 && evs('moot').some((x) => (x.d.cases || []).some((c) => c[1] === y.id && !c[3])) ? null : ['not-so', m[1]]; }
      if (words === 'It was heard fairly, before us all.') return p.g.honest > 0.7 && evs('moot').length ? null : ['not-so', f1(p.g.honest)];
      if (words === 'You are welcome at it.') return p.g.warm > 0.5 && evs('stranger').some((x) => x.who.includes(q.id)) ? null : ['not-so', f1(p.g.warm)];
      if (words === 'Another pair of hands is welcome here.') return p.g.warm > 0.6 ? null : ['not-warm', f1(p.g.warm)];
      if (words === 'More mouths, and the store no fuller.') return p.g.warm < 0.4 ? null : ['warm', f1(p.g.warm)];
      if ((m = words.match(/^The store holds (\S+) days' food as we sit here\.$/))) { const d = Math.floor(C.foodDays(v)); return [-3, -2, -1, 0, 1, 2, 3].some((k) => d + k >= 0 && NUM(d + k) === m[1]) ? null : ['store', `${d} days' food`]; }
      if (words === 'My belly says the same.') return p.need.food < 0.4 && v.cond.famine ? null : ['not-hungry', f1(p.need.food)];
      if ((m = words.match(/^(\S+) is my kin\. I fear for (?:her|him)\.$/))) { const y = anyHere(m[1]); return y && kin73(p, y) && (y.sick || y.wounds.length || evs('accident').some((x) => x.who.includes(y.id))) ? null : ['not-so', m[1]]; }
      if (words === 'I know a little of healing.') return p.skill.heal >= 3.9 ? null : ['no-healer', f1(p.skill.heal)];
      if ((m = words.match(/^I spoke (for it|against it, and I think the same still|against it, and the fire was with me)\.$/))) return evs('debate').some((x) => x.d && (x.d.voices || []).some((o) => o[0] === p.id && o[1] === (m[1] === 'for it' ? 'f' : 'a')) && (m[1] === 'for it' || (x.d.out === 'agreed') === /still$/.test(m[1]))) ? null : ['no-voice', p.name];
      if (words === 'It was agreed all the same.') return evs('debate').some((x) => x.d && x.d.out === 'agreed') ? null : ['not-agreed', v.name];
      if (words === 'It suits you.') return reg(p, q) > 0.3 && evs('epithet').some((x) => x.who.includes(q.id)) ? null : ['not-so', q.name];
      if ((m = words.match(/^I will go on calling you (\S+)\.$/))) return m[1] === q.name && reg(p, q) < 0.05 && evs('epithet').some((x) => x.who.includes(q.id)) ? null : ['not-so', q.name];
      if (words === 'More to watch at grass. I do not mind it.') return p.skill.herd >= 3.9 ? null : ['no-shepherd', f1(p.skill.herd)];
      if (words === 'I am glad of it.') return reg(p, q) > 0.3 && v.head === q.id ? null : ['not-so', q.name];
      if ((m = words.match(/^(\S+) has been a friend to me\. I am glad of it\.$/))) { const y = named(m[1]); return y && reg(p, y) > 0.3 && v.head === y.id ? null : ['not-so', m[1]]; }
      if (words === 'My bones knew it before the sky did.') return p.age >= 50 && S.weather.temp < 0.5 ? null : ['not-so', f1(p.age)];
      if (words === 'I am cold through too.') return p.need.warm < 0.4 ? null : ['not-so', f1(p.need.warm)];
      if (words === 'I have the better hand at it, craft or no craft.') return Object.values(CR73).some(([k, sk]) => v.craft && v.craft[k] === q.id && p.skill[sk] > q.skill[sk]) ? null : ['not-better', p.name];
      if ((m = words.match(/^(\S+) is the better for it\.$/))) return m[1] === v.name && reg(p, q) > 0.3 && v.craft && Object.values(v.craft).includes(q.id) ? null : ['not-so', q.name];
      if (words === 'I am glad for you.') return (kin73(p, q) || reg(p, q) > 0.3) && q.preg ? null : ['not-so', q.name];
      { const ct = C.courtOf && C.courtOf(q), o = ct && C.anyone(ct.a === q.id ? ct.b : ct.a);
        if (words === 'I am glad for you both.') return reg(p, q) > 0.3 && o ? null : ['not-so', q.name];
        if ((m = words.match(/^(\S+) is my kin\. Be good to (?:her|him)\.$/))) return o && o.name === m[1] && kin73(p, o) ? null : ['not-so', m[1]];
        if ((m = words.match(/^You could do better than (\S+)\.$/))) return o && o.name === m[1] && reg(p, o) < -0.3 ? null : ['not-so', m[1]]; }
      if (words === 'Nor have I a roof.') return !hm ? null : ['has-roof', hm.kind];
      if (words === 'We are under canvas too.') return hm && hm.kind === 'tent' ? null : ['no-tent', hm ? hm.kind : 'no home'];
      if (words === 'There is stew in the pot.') return (v.stock.stew || 0) >= 1 ? null : ['no-stew', f1(v.stock.stew || 0)];
      if (words === 'I could do the day over again.') return p.need.rest > 0.7 ? null : ['tired', f1(p.need.rest)];
      if (words === 'I had not heard it said.') return Object.values(p.fh || {}).some((t) => Math.abs(S.t - t) < 0.06) ? null : ['had-heard', 'nothing new was told to them at the fire just now'];
      if (words === 'You have no children to fear for.') return kidsU12(p) > 0 && kidsU12(q) === 0 ? null : ['children', `${kidsU12(p)} and ${kidsU12(q)} under twelve`];
      if (words === 'I was a stranger at this fire once myself.') return p.born < v.founded && p.g.warm > 0.6 ? null : ['born-here', p.name];
      if (words === 'Do not say so.') return kin73(p, q) || reg(p, q) > 0.3 ? null : ['no-tie', q.name];
      if ((m = words.match(new RegExp(`^(.+), ${AGO72}\\.$`)))) return evs('accident').some((x) => x.text === `${m[1]}.` && agoOk(m[2], x.t)) ? null : ['no-accident', `nothing of the kind on record here then: "${m[1]}"`];
    }
    // (build 73) old walls, older than any fire: who came on them, where, and the name they were given
    if ((m = words.match(/^(?:I came on old walls (.+?), and called the place (\S+)|There are old walls (.+?), at the place (\S+) called (\S+))\. Nobody living knows who raised them\.$/))) {
      const x = S.villages.find((u) => u.name === (m[2] || m[5])); if (!x || !x.old || S.people.some((o) => !o.gone && o.village === x.id)) return ['not-old-walls', m[2] || m[5]];
      if (!S.buildings.some((b) => b.v === x.id && b.kind === 'ruin')) return ['no-ruins', x.name];
      if ((m[1] || m[3]) !== `${C.compass(x.x - v.x, x.z - v.z)} of ${v.name}`) return ['where', `${C.compass(x.x - v.x, x.z - v.z)} of ${v.name}`];
      if (!v.rf || v.rf[0] !== x.id) return ['not-found', JSON.stringify(v.rf || null)];
      const nb = x.nb || v.rf[2]; return m[2] ? (v.rf[2] === p.id && nb === p.id ? null : ['not-finder', JSON.stringify(v.rf)]) : (m[4] === 'I' ? nb === p.id : C.anyone(nb)?.name === m[4]) ? null : ['namer', `${C.anyone(nb)?.name} named the place`];
    }
    return ['unknown', `words the checker does not know: "${words}"`];
  }
  // (build 72) mend-amends: a gift of berries or a word of sorry for how it began, as it is said (the world just before, o.pre)
  function chkAmends(o) {
    const { p, y, gift, took, how, e, pre } = o, l = e && (typeof e === 'object' ? e : C.eventById(e)); if (!l) return ['no-line', 'no line'];
    if (y.asleep || y.in || y.io || dist(p, y) > 3.5) return ['not-beside', `${y.name}: ${doingOf(y)}, ${f1(dist(p, y))} m off`];
    if (!pre || !(pre.a < BAD50) || !pre.how) return ['no-grudge', `${y.name}'s regard of ${p.name} was ${pre ? f1(pre.a) : '?'}`];
    if (gift !== pre.berries) return ['berries', `${p.name} was carrying ${pre.carry || 'nothing'}`];
    const he = y.sex === 'f' ? 'she' : 'he', sf = pre.how === 'words' ? 'the hard words between them' : pre.how === 'blows' ? 'the blows between them' : pre.how === 'heard' ? 'what was said behind a back' : 'the bad blood between them';
    const want = gift ? `${p.name} brought ${y.name} a basket of berries to mend the grudge ${he} held, ${took ? `and ${y.name} took them` : `but ${y.name} would not take them`}.` : `${p.name} said sorry to ${y.name} for ${sf}, ${took ? `and ${y.name} took it` : `but ${y.name} would not hear it`}.`;
    if (l.text !== want) return ['words', `"${l.text}", want "${want}"`];
    if (took && !((y.rel[p.id]?.a ?? 0) > pre.a)) return ['not-taken', `${y.name}'s regard did not rise`];
    if (took && gift && p.carry) return ['still-carrying', `${p.name} still holds the berries`];
    return null;
  }
  function chkAmendsWhy(p, label0, why) {
    const label = label0.replace(/ \(could not\)$/, ''), m = label.match(/^(?:pick berries as a gift for|go and mend it with) (\S+)$/), y = m && S.people.find((x) => !x.gone && x.village === p.village && x.name === m[1]);
    if (!y) return ['nobody', label]; const w = why.match(/^(\S+) h(?:olds|eld) a grudge against me, and (?:I h(?:o|e)ld none back|(\S+) said at the fire to mend it)$/); if (!w || w[1] !== y.name) return ['words', why];
    if (!((y.rel[p.id]?.a ?? 0) < BAD50 + 0.05)) return ['no-grudge', `${y.name}'s regard of ${p.name} is ${f1(y.rel[p.id]?.a ?? 0)}`];
    if (w[2]) return p.mw && p.mw[0] === y.id && C.anyone(p.mw[2])?.name === w[2] && S.t - p.mw[1] < 10 * 24 + 1 ? null : ['no-counsel', JSON.stringify(p.mw || null)];
    return (p.rel[y.id]?.a ?? 0) >= BAD50 - 0.05 ? null : ['holds-one-back', f1(p.rel[y.id]?.a ?? 0)];
  }
  // (build 72) ruin-line: as it is said
  function chkRuin(o) {
    const l = typeof o.e === 'object' ? o.e : C.eventById(o.e), text = l ? l.text : '', v = o.v, alive = (u) => S.people.filter((q) => !q.gone && q.village === u.id).length, ruins = (u) => S.buildings.filter((b) => b.v === u.id && b.kind === 'ruin');
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    if (o.kind === 'empty') {
      const b = o.b, ow = C.anyone(b.owner); if (b.kind !== 'ruin' || b.was !== 'hut') return ['not-ruin', b.kind]; if (S.people.some((q) => !q.gone && q.home === b.id)) return ['lived-in', 'somebody has it as a home'];
      if (S.t - o.since < 2 * 8760 - 24) return ['too-soon', `${f1((S.t - o.since) / 8760)} years empty`];
      const want = `${ow ? `${ow.name}'s` : 'A'} hut at ${v.name} has stood empty since Year ${calendarOf(o.since).year}: its roof has fallen in, and it is a ruin now.`; return text === want ? null : ['words', `"${text}", want "${want}"`];
    }
    if (o.kind === 'dead') {
      if (alive(v)) return ['lived-in', `${alive(v)} live at ${v.name}`]; const n = ruins(v).length; if (v.goneT == null || S.t - v.goneT < 30 * 24 - 1) return ['too-soon', `${v.goneT}`];
      const want = `The roofs of ${v.name} have fallen in: nobody has lived there since Year ${calendarOf(v.goneT).year}. ${n === 1 ? 'One ruin stands' : `${cap(NUM(n))} ruins stand`} where its fire was.`; return text === want ? null : ['words', `"${text}", want "${want}"`];
    }
    const { x, p } = o, rs = ruins(x); if (alive(x)) return ['lived-in', x.name]; if (!rs.some((b) => dist(p, [b.x + b.w / 2, b.z + b.d / 2]) <= 20.5)) return ['not-near', `${p.name} is ${f1(dist(p, [x.x, x.z]))} m from ${x.name}`];
    // (build 73) walls older than the first fire of this world have no year: "older than any fire now burning", and the finder names the place
    if (x.old && !(x.goneT < 0 && S.villages.every((u) => u.old || u.founded > x.goneT))) return ['not-older', `${x.name} emptied at ${x.goneT}`];
    const want = x.old ? `${p.name} of ${v.name} came on old walls ${C.compass(x.x - v.x, x.z - v.z)} of ${v.name}: the ruins of a settlement older than any fire now burning. ${rs.length === 1 ? 'One roofless wall still stands' : `${cap(NUM(rs.length))} roofless buildings still stand`} there, and nobody living knows who raised them. ${x.nb && x.nb !== p.id ? `It is the place ${C.anyone(x.nb)?.name} called ${x.name}` : `${p.name} called the place ${x.name}`}.`
      : `${p.name} of ${v.name} came on old walls ${C.compass(x.x - v.x, x.z - v.z)} of ${v.name}: the ruins of ${x.name}, where the last fire went out in Year ${calendarOf(x.goneT).year}. ${rs.length === 1 ? 'One roofless wall still stands' : `${cap(NUM(rs.length))} roofless buildings still stand`} there.`;
    return text === want ? null : ['words', `"${text}", want "${want}"`];
  }
  // sorry-why: as it is weighed
  function chkSorryWhy(p, label0, why) {
    // (build 58: a sorry weighed first and found could not be done, no place free beside them, keeps its reason, marked
    // "(could not)", as a walk out does (court-why): the reason, that we came to blows, is as true of it, and is held to
    // the same record; the label read without the mark named nobody, "Farel (could not)")
    const label = label0.replace(/ \(could not\)$/, '');
    // (build 67: a sorry chosen and said at once, the other close by, is let go before the list it was weighed in is kept:
    // the sorry then stood as the mend line, said this very hour, holds it: sim.js FX.sorry)
    const mend = !p.sorry ? S.events.slice(-40).reverse().find((e) => e.type === 'mend' && e.who[0] === p.id && Math.abs(S.t - e.t) < 1e-6 && e.d && e.d.mend && e.d.mend[0] === 'sorry') : null;
    const m = label.match(/^say sorry to (.+)$/), so = p.sorry || (mend ? [mend.who[1], C.eventById(mend.because[0])?.t ?? S.t, mend.because[0]] : null), q = so && C.living(so[0]), f = so && C.eventById(so[2]);
    if (!m || !q || q.name !== m[1] || why !== `${q.name} and I came to blows`) return ['not-owed', `${p.name} owes ${q ? q.name : 'nobody'} a sorry`];
    return f && f.type === 'brawl' && f.who.includes(p.id) && f.who.includes(q.id) && S.t - so[1] < 96 ? null : ['no-fight', 'the fight is not on record'];
  }
  // ---- (build 58) a hand to the work ----
  const bless56 = new Map();       // (village -> [[from, until] ms] of the blessings seen begun)
  const hm56 = (ms) => clock(ms / 3600000);
  const share56 = (k) => (k <= 0.5 + 1e-9 ? 'in half the time' : `in ${Math.round(k * 100)}% of the time`);
  const mins56 = (s, words) => { const m = Math.max(1, Math.round(s / 60)); return m >= 55 ? 'an hour' : m === 1 ? 'a minute' : `${words ? NUM(m) : m} minutes`; };
  // hasten-said: the task as it was just before the press (o.tasks), against what it is now
  function hastenRes56(ev, o) {
    const p = C.living(ev.who[0]), b = p && o.tasks.get(p.id);
    if (!p || !b) return ['no-task', `${p ? p.name : `#${ev.who[0]}`} had no task as it was pressed`];
    if (b.asleep) return ['asleep', `${p.name} was asleep`];
    if (b.hx) return ['twice', `${p.name}'s task was hastened already`];
    if (!(b.left > 300)) return ['too-little', `${p.name} had ${Math.round(b.left)} s of work left`];
    const t = p.task; if (t !== b.task) return ['other-task', `${p.name} is at another task now`];
    const saved = Math.min(b.left * 0.5, 3600), k = 1 - saved / b.left, W = C.WORK;
    if (!t.hx || t.hx[0] !== ev.id || t.hx[1] !== Math.round(saved) || Math.abs(t.hx[2] - Math.round(k * 1000) / 1000) > 1e-9) return ['mark', `the task keeps ${JSON.stringify(t.hx)}`];
    if (t.steps.length !== b.steps.length || t.i !== b.i) return ['steps', 'steps were added to the task or taken from it'];
    for (let i = 0; i < t.steps.length; i++) {
      const was = b.steps[i], now = t.steps[i], work = i >= b.i && was[0] === 'do' && W.has(was[2]);
      if (!work || (i === b.i && b.t1)) { if (JSON.stringify(was) !== JSON.stringify(now)) return ['changed', `step ${i}: ${JSON.stringify(was)} became ${JSON.stringify(now)}`]; }
      if (!work) continue;
      if (i === b.i && b.t1) { const want = b.t1 > o.ms ? o.ms + Math.max(1, Math.round((b.t1 - o.ms) * k)) : b.t1; if (t.t1 !== want) return ['not-the-share', `the step under way ends at ${t.t1 - o.ms} ms on, not ${want - o.ms}`]; continue; }
      if (now[0] !== 'do' || now[2] !== was[2] || Math.abs(now[1] - was[1] * k) > 1e-6 || JSON.stringify(now.slice(3)) !== JSON.stringify(was.slice(3))) return ['not-the-share', `step ${i}: ${JSON.stringify(was)} became ${JSON.stringify(now)}`];
    }
    if (JSON.stringify(S.villages.map((v) => v.stock)) !== o.stock || JSON.stringify(p.carry ?? null) !== b.carry || JSON.stringify(S.buildings.map((x) => [x.id, x.work, x.step, x.prog, x.got])) !== o.builds) return ['materials', 'a store, a load or a building changed with it'];
    const want = `By your hand, ${p.name}'s work went faster: what was left of it will be done ${share56(k)}, ${mins56(saved, true)} of work taken off.`;
    return ev.text === want ? null : ['words', `"${want}"`];
  }
  function blessRes56(ev, o) {
    const [BX, BZ, BW, BH] = box67(S), x = Math.min(Math.max(o.x, BX + 2), BX + BW - 3), z = Math.min(Math.max(o.z, BZ + 2), BZ + BH - 3);
    let near = null, nd = 45; for (const u of S.villages) { const d = Math.hypot(u.x - x, u.z - z); if (u.pop > 0 && d < nd) { nd = d; near = u; } }
    const v = S.villages.find((u) => u.id === ev.v), was = v && o.bless.get(v.id);
    if (!v || v !== near) return ['not-nearest', `${near ? near.name : 'no village'} is the nearest with people within 45 m of the press`];
    if (was && o.ms < was.until) return ['stacked', `${v.name} was blessed already, until ${hm56(was.until)}`];
    const b = v.bless; if (!b || b.e !== ev.id || b.from !== o.ms || b.until !== o.ms + 6 * 3600000) return ['kept', `the village keeps ${JSON.stringify(b || null)}`];
    const want = `By your hand, a blessing came down on ${v.name} at ${hm56(o.ms)}: until ${hm56(b.until)} the work there goes 15% faster.`;
    return ev.text === want ? null : ['words', `"${want}"`];
  }
  function blessEndRes56(ev, o) {
    const v = S.villages.find((u) => u.id === ev.v), was = v && o.bless.get(v.id);
    if (!v || !was) return ['none-kept', 'no blessing was on that village'];
    if (was.until !== S.ms) return ['not-its-end', `the blessing ran to ${hm56(was.until)}, it is ${hm56(S.ms)}`];
    if (ev.because[0] !== was.e) return ['not-its-line', `the line's cause is #${ev.because[0]}, the blessing's line #${was.e}`];
    if (v.bless) return ['still-on', `${v.name} is blessed still`];
    const want = `The blessing on ${v.name} passed at ${hm56(S.ms)}: its work goes at its own pace again.`;
    return ev.text === want ? null : ['words', `"${want}"`];
  }
  // hasten-card and bless-work, at every look
  function look56(p) {
    const t = p.task, card = C.story.hastened(p.id);
    if (card || (t && t.hx)) {
      const hx = t && t.hx, e = hx && C.eventById(hx[0]);
      const want = hx && e ? `A watcher's hand sped this work at ${clock(e.t)}: what was left of it is done ${share56(hx[2])}, ${mins56(hx[1], false)} of work taken off. Nothing it is made of was changed.` : null;
      event('hasten-card', p, card ? card.text : '(nothing shown)', !hx ? ['not-hastened', `${p.name}'s task is not a hastened one`] : !e || e.type !== 'hastened' || e.who[0] !== p.id ? ['no-line', `no line of it naming ${p.name}`] : !card ? ['not-shown', 'the task is hastened and the card does not say so'] : card.text !== want ? ['words', `"${want}"`] : null, null);
    }
    const st = t && t.steps[t.i];
    if (!st || st[0] !== 'do' || !C.WORK.has(st[2]) || !(st[1] > 8) || !(t.t1 > S.ms) || !t.t0 || t.hx) return;
    const L = bless56.get(p.village), on = !!L && L.some(([a, b]) => t.t0 >= a && t.t0 < b), want = Math.max(1, Math.round(st[1] * 1000 / (on ? 1.15 : 1)));
    if (!on && !L) return;                                  // (a village never blessed in the run: its steps are as they always were)
    event('bless-work', p, `${st[2]} for ${st[1]} s${on ? ', blessed' : ''}`, t.t1 - t.t0 === want ? null : [on ? 'not-faster' : 'faster-unblessed', `the step lasts ${t.t1 - t.t0} ms, not ${want}`], null);
  }
  // side-taken: as it is thought
  function chkSide(o) {
    const { x, p, q, e } = o, l = C.eventById(e); if (!l || l.type !== 'brawl' || Math.abs(l.t - S.t) > 0.011 || !l.who.includes(p.id) || !l.who.includes(q.id)) return ['no-fight', 'no fight of the two now'];
    if (x.asleep || x.in || x.io || dist(x, p) > (C.sun().dark ? 15 : 30) + 0.1) return ['not-seen', `${x.name}: ${doingOf(x)}, ${f1(dist(x, p))} m off`];
    const mine = (a) => x.spouse === a.id || C.kin(x, a) || reg50(x, a) > 0.6;
    if (!mine(p)) return ['not-theirs', `${x.name} is not close to ${p.name}`]; if (mine(q)) return ['torn', `${x.name} is as close to ${q.name}`];
    return null;
  }
  // bad-mouth: as it is said
  function chkBadMouth(o) {
    const { s, l, y, heard } = o, v = vil(s);
    if (!v || dist(s, l) > TALK49 || s.asleep || l.asleep) return ['not-talking', `${l.name} is ${f1(dist(s, l))} m off`];
    if (!(reg50(s, y) < -0.45)) return ['no-grudge', `${s.name}'s regard for ${y.name} is ${f1(reg50(s, y))}`];
    const near = !y.asleep && !y.in && !y.io && dist(s, y) < 6;
    return near === !!heard ? null : ['heard', `${y.name} ${near ? 'was' : 'was not'} within 6 m, awake, out of doors (${f1(dist(s, y))} m, ${doingOf(y)})`];
  }
  function chkTend50(o) {
    const { p, q, a, e } = o, l = C.eventById(e); if (!(a < BAD50)) return ['no-grudge', `${q.name}'s regard is ${f1(a)}`];
    if (!(q.in && q.in === p.in) && dist(p, q) > 2.5) return ['apart', `${f1(dist(p, q))} m apart`];
    const ill = !!q.sick, hurt = q.wounds.length > 0; if (!l) return ['no-line', ''];
    return (/ was ill,/.test(l.text) && ill) || (/ was hurt,/.test(l.text) && hurt && !ill) ? null : ['ill-or-hurt', `"${l.text}": sick ${ill}, wounds ${q.wounds.length}`];
  }
  function chkWolf50(o) {
    const { p, x, a, b } = o; if (!(a < BAD50 || b < BAD50)) return ['no-grudge', ''];
    if (!x.task || x.task.k !== 'fight' || !p.task || dist(p, x) > 12.1) return ['not-together', `${x.name}: ${doingOf(x)}, ${f1(dist(p, x))} m off`];
    return null;
  }
  // grudge-line: every row of a person's Bad blood against their regards as they stand
  const QUIET50 = 240, RECENT50 = 720;
  function chkGrudges(p) {
    const rows = C.story.grudges(p.id), want = Object.keys(p.rel).filter((k) => p.rel[k].a < BAD50 && S.people.some((q) => q.id === +k && !q.gone)).map(Number).sort((a, b) => a - b);
    const got = rows.map((r) => r.with).sort((a, b) => a - b); if (JSON.stringify(want) !== JSON.stringify(got)) return ['rows', `held against ${JSON.stringify(want)}, rows ${JSON.stringify(got)}`];
    for (const r of rows) {
      const q = C.living(r.with), g = p.rel[r.with], b = g.badWhy, last = g.gWhy && g.gWhy[g.gWhy.length - 1];
      if ((b ? b[0] : null) !== r.since) return ['since', `${q.name}: since ${r.since}, kept ${b && b[0]}`];
      if (!r.text[0].startsWith(`${p.name} ${b ? 'has held' : 'holds'} a grudge against ${q.name}`)) return ['words', r.text[0]];
      const want = last && last[1] !== 'time' && S.t - last[0] < RECENT50 ? (last[3] > 0 ? 'cooling' : 'worse') : S.t - (g.tr ?? -1e9) >= QUIET50 ? 'cooling' : 'holds';
      if (r.trend !== want) return ['trend', `${q.name}: ${r.trend}, the record says ${want}`];
      if (r.how && last && last[4] && ['peace', 'side', 'badmouth', 'heard', 'caught'].includes(last[1]) && !r.how.includes(C.anyone(last[4])?.name ?? '?')) return ['who', `"${r.how}" does not name ${C.anyone(last[4])?.name}`];
    }
    return null;
  }
  function grudgeLines() { if (!C.story || !C.story.grudges) return; for (const p of S.people) if (!p.gone) { const rows = C.story.grudges(p.id); event('grudge-line', p, rows.map((r) => r.text.join(' ')).join(' | ') || '(none)', chkGrudges(p), null); } }
  let day50 = -1;
  // (build 72) talk at the fire, and amends: each turn as it is spoken; each mending against the world just before
  if (hooks && C.fireSaid && C.fireTalk) listen67('fireSaid', (p, q, T, words) => event('fire-said', p, `${p.name} to ${q.name}: "${words}"`, chkFireSaid(p, q, T, words), null));
  if (hooks && C.amendsRecs && C.FX.amends) {
    // (build 73: the world just before is taken by a wrap of the sim's own call, and the sim's calls are made anew over grown land
    // (rewatch): the wrap is laid again there, or the mending would be read against a stale world)
    wrapAm72 = () => { if (C.FX.amends.w72) return; const am0 = C.FX.amends; C.FX.amends = (p, id, ...a) => { const y = C.living(id), r = y && y.rel[p.id]; pre72 = y ? { a: r ? r.a : 0, how: r && r.badWhy ? r.badWhy[1] : '', berries: !!p.carry && p.carry[0] === 'berries', carry: p.carry ? p.carry[0] : '' } : null; return am0(p, id, ...a); }; C.FX.amends.w72 = 1; }; wrapAm72();
    listen67('amendsRecs', (o) => event('mend-amends', o.p, (typeof o.e === 'object' ? o.e.text : C.eventById(o.e)?.text) || '', chkAmends({ ...o, pre: pre72 }), null));
  }
  if (hooks && C.ruinRecs && C.ruinSaid) listen67('ruinRecs', (o) => event('ruin-line', o.p || { name: '(chronicle)', family: '', age: 30, id: 0 }, (typeof o.e === 'object' ? o.e.text : C.eventById(o.e)?.text) || '', chkRuin(o), null));
  if (hooks && C.grudgeActs) listen67('grudgeActs', (kind, o) => {
    if (kind === 'peace') event('mend-peace', o.p, C.eventById(o.e)?.text || '', chkPeace(o), null);
    else if (kind === 'sorry') event('mend-sorry', o.p, C.eventById(o.e)?.text || '', chkSorry(o), null);
    else if (kind === 'side') event('side-taken', o.x, `Saw ${o.p.name} and ${o.q.name} come to blows. I am on ${o.p.name}'s side.`, chkSide(o), null);
    else if (kind === 'badmouth') event('bad-mouth', o.s, `${o.s.name} of ${o.y.name} to ${o.l.name}${o.heard ? ' (heard)' : ''}`, chkBadMouth(o), null);
    else if (kind === 'tend') event('mend-tend', o.p, C.eventById(o.e)?.text || '', chkTend50(o), null);
    else if (kind === 'wolf') event('mend-wolf', o.p, C.eventById(o.e)?.text || '', chkWolf50(o), null);
  });
  const CHRON49 = { name: '(chronicle)', family: '', age: 30, id: 0 };
  if (hooks && C.brawlRecs) listen67('brawlRecs', (p, q, id) => { const e = C.eventById(id); if (!e) return; event('fight-set', p, e.text, chkFightSet(p, q, e), null); event('fight-bad', p, e.text, chkFightBad(p, q, e), null); if (C.grudgeActs) event('fight-grudge', p, e.text, chkFightGrudge(p, q, e), null); });
  if (hooks && C.badRecs) listen67('badRecs', (a, b, r) => event('bad-began', a, `${a.name} toward ${b.name}: ${r[1]}`, chkBadBegan(a, b, r), null));
  // (build 59) friend-began: what made a friendship, or warmed one again, as like() keeps it, this very hour
  const FR58 = 0.3, nowL58 = (e, type) => !!e && e.type === type && Math.abs(e.t - S.t) < 0.011;
  function chkFriendBegan(a, b, rec, first) {
    const [how, line, more] = rec, l = line ? C.eventById(line) : null, r = a.rel[b.id], both = (e) => !!e && e.who.includes(a.id) && e.who.includes(b.id);
    if (!r || !(r.a > FR58)) return ['not-friend', `${a.name}'s regard for ${b.name} is ${f1(r ? r.a : 0)}`];
    if (first && !(r.goodWhy && Math.abs(r.goodWhy[0] - S.t) < 0.011)) return ['not-now', `kept for hour ${r.goodWhy && r.goodWhy[0]}, it is ${f1(S.t)}`];
    if (how === 'talk') {
      if (!(a.in && a.in === b.in) && dist(a, b) > TALK49) return ['not-talking', `${b.name} is ${f1(dist(a, b))} m off`];
      const at = C.talkPlace ? C.talkPlace(a, b) : more;
      if (more === 'f' || more === 'w' || more === 't') return more === at ? null : ['not-there', `kept "${more}", they are at "${at}"`];
      if (at) return ['not-there', `kept "${more}", they are at "${at}"`];
      return more === 'p' && !(a.task?.k === 'play' && b.task?.k === 'play') ? ['not-playing', `${doingOf(a)}; ${doingOf(b)}`] : null;
    }
    if (how === 'nursed') {
      if (!(a.in && a.in === b.in) && dist(a, b) > 2.5) return ['apart', `${f1(dist(a, b))} m apart`];
      return (more === 1 && a.sick) || (more === 2 && a.wounds.length > 0) ? null : ['ill-or-hurt', `kept ${more === 1 ? 'ill' : 'hurt'}: sick ${!!a.sick}, wounds ${a.wounds.length}`];
    }
    if (how === 'nurse') return nowL58(l, 'mend') && l.d?.mend?.[0] === 'tend' && l.who[0] === a.id && l.who[1] === b.id ? null : ['no-line', `no line of ${a.name} seeing to ${b.name} now`];
    if (how === 'wolf') return nowL58(l, 'mend') && l.d?.mend?.[0] === 'wolf' && both(l) ? null : ['no-line', 'no line of the two against the wolves now'];
    if (how === 'peace') return nowL58(l, 'mend') && l.d?.mend?.[0] === 'peace' && both(l) && l.who[0] === more ? null : ['no-line', 'no peace made between the two now'];
    if (how === 'sorry' || how === 'forgiven') return nowL58(l, 'mend') && l.d?.mend?.[0] === 'sorry' && both(l) && l.who[0] === (how === 'sorry' ? b.id : a.id) ? null : ['no-line', 'no sorry said between the two now'];
    // (build 73: the ways out of a grudge of build 72, a gift of berries and a word of sorry for how it began, as a friendship's beginning: the line of it, now, of these two, the giver first)
    if (how === 'gift' || how === 'pardon' || how === 'gifted' || how === 'pardoned') { const k = how === 'gift' || how === 'gifted' ? 'gift' : 'pardon'; return nowL58(l, 'mend') && l.d?.mend?.[0] === k && l.d.mend[1] === 1 && both(l) && l.who[0] === (how === k ? b.id : a.id) ? null : ['no-line', `no ${k} taken between the two now`]; }
    if (how === 'walk') return both(l) ? null : ['no-court', `the line ${line} is not a courtship of the two`];
    if (how === 'wed') return a.spouse === b.id ? null : ['not-wed', `${a.name} is not wed to ${b.name}`];
    if (how === 'house') return a.hh && a.hh === b.hh ? null : ['not-household', `${a.hh} / ${b.hh}`];
    if (how === 'truth') return nowL58(l, 'truth') && l.who[0] === b.id ? null : ['no-line', `no truth come out now that ${b.name} did not steal`];
    return ['unknown-how', String(how)];
  }
  if (hooks && C.frRecs) listen67('frRecs', (a, b, rec, first) => event('friend-began', a, `${a.name} toward ${b.name}: ${rec[0]}${rec[2] ? ` (${rec[2]})` : ''}${first ? '' : ', again'}`, chkFriendBegan(a, b, rec, first), null));
  // words-floor: words alone never take a regard under -0.5 (or lower than it stood)
  const chkWords58 = (was, now) => (now < Math.min(was, -0.5) - 1e-9 ? ['under', `${f1(was)} -> ${now}`] : null);
  if (hooks && C.wordRecs) listen67('wordRecs', (a, b, was, now) => { if (now < -0.45) event('words-floor', a, `${a.name} toward ${b.name}: ${Math.round(was * 100) / 100} -> ${Math.round(now * 100) / 100}`, chkWords58(was, now), null); });
  // friend-line: every row of a person's Friends against their regards as they stand
  function chkFriends(p) {
    const rows = C.story.friends(p.id), want = Object.keys(p.rel).filter((k) => p.rel[k].a > FR58 && S.people.some((q) => q.id === +k && !q.gone)).map(Number).sort((x, y) => x - y);
    const got = rows.map((r) => r.with).sort((x, y) => x - y); if (JSON.stringify(want) !== JSON.stringify(got)) return ['rows', `fond of ${JSON.stringify(want)}, rows ${JSON.stringify(got)}`];
    for (const r of rows) {
      const q = C.living(r.with), g = p.rel[r.with], b = g.goodWhy, old = !!b && b[1] === 'old', fam = !!(C.kin(p, q) || C.kin(q, p));      // (hotfix 59: kin both ways, as story.js and ties.js read it)
      if ((b && !old ? b[0] : null) !== r.since) return ['since', `${q.name}: since ${r.since}, kept ${b && b[0]}`];
      if (b && b[0] > S.t + 0.005) return ['after', `${q.name}: kept for hour ${b[0]}`];
      const head = r.text[0];
      if (b && !old ? !head.startsWith(`${p.name} and ${q.name} have been friends since `) : old ? head !== `${p.name} and ${q.name} were friends before records were kept.` : fam ? head !== `${p.name} is fond of ${q.name}: they are family.` : !/How it began is not on record\.$/.test(head)) return ['words', head];
      const L = g.fWhy || [], last = L[L.length - 1];
      if (L.some((f) => f[0] > S.t + 0.005)) return ['after', `${q.name}: ${JSON.stringify(L)}`];
      if (!!last !== (r.text.length > 1) || (last && !r.text[1].startsWith('Lately '))) return ['lately', `${q.name}: ${r.text.join(' ')}`];
    }
    return null;
  }
  // ties-wire: the web's message against the regards as they stand (once a day, with the lines)
  function chkTies(w = TIES({ S, C }, {})) {
    const seen = new Set(), TR = { cooling: 1, worse: 2, holds: 0 };
    for (const e of w.edges) {
      const [a, b, kind, ab] = e; if (kind < 3) continue; const p = C.living(a), q = C.living(b), r = p && p.rel[b]; seen.add(`${a}:${b}`);
      if (!r) return ['no-regard', `${a} -> ${b}`];
      if (Math.round(r.a * 100) !== ab || (kind === 3 ? !(r.a > FR58) || C.kin(p, q) || C.kin(q, p) || p.spouse === b : !(r.a < -0.3))) return ['regard', `${p.name} -> ${q.name}: kind ${kind}, ${ab}, kept ${r.a}`];
      const k = kind === 3 ? r.goodWhy : r.badWhy;
      if ((k ? w.why[e[5] ?? 0] : 'none') !== (k ? k[1] : 'none') || (k ? Math.round(k[0] * 100) / 100 : 0) !== (e[6] ?? 0)) return ['why', `${p.name} -> ${q.name}: ${w.why[e[5] ?? 0]} ${e[6]}, kept ${JSON.stringify(k)}`];
      if (kind === 4 && C.story && C.story.grudges) { const row = C.story.grudges(a).find((x) => x.with === b); if (!row || TR[row.trend] !== (e[8] ?? 0)) return ['trend', `${p.name} -> ${q.name}: ${e[8] ?? 0}, the line reads ${row && row.trend}`]; }
    }
    for (const p of S.people) if (!p.gone) for (const k in p.rel) { const q = C.living(+k), r = p.rel[k]; if (!q) continue; const tie = r.a < -0.3 || (r.a > FR58 && !C.kin(p, q) && !C.kin(q, p) && p.spouse !== q.id); if (tie !== seen.has(`${p.id}:${q.id}`)) return ['missing', `${p.name} -> ${q.name} (${f1(r.a)})`]; }
    return null;
  }
  // kin-dear (hotfix 59): a young child and the mother and father raising them hold each other dear
  function chkDear(c, q) {
    const a = q.rel[c.id]?.a ?? null, b = c.rel[q.id]?.a ?? null;
    return a != null && a >= 0.65 - 1e-9 && b != null && b >= 0.65 - 1e-9 ? null : ['not-dear', `${q.name} -> ${c.name} ${a == null ? 'none' : f1(a)}, ${c.name} -> ${q.name} ${b == null ? 'none' : f1(b)} (age ${f1(c.age)})`];
  }
  function dearLines() {
    for (const c of S.people) if (!c.gone && c.age < 12) for (const id of [c.mother, c.father]) { const q = id && C.living(id); if (q && !q.gone && q.village === c.village) event('kin-dear', c, `${c.name} and ${q.name}`, chkDear(c, q), null); }
  }
  function friendLines() {
    if (S.dear) dearLines();
    if (C.story && C.story.friends) for (const p of S.people) if (!p.gone) { const rows = C.story.friends(p.id); event('friend-line', p, rows.map((r) => r.text.join(' ')).join(' | ') || '(none)', chkFriends(p), null); }
    if (TIES) event('ties-wire', CHRON49, '(the whole valley)', chkTies(), null);
  }
  // read as they happen: each credit (counted), each take and each first fever (the sim calls these; nothing is changed)
  const sickRec = (k, o) => {
    if (k === 'credit') { const key = `${o.q.id}:${o.s.id}`; if (PRE.has(key)) return; let m = SEEN.get(key); if (!m) SEEN.set(key, (m = new Map())); const sk = srcKey(o.src, o.how); let d = m.get(sk); if (!d) m.set(sk, (d = { days: new Set(), n: 0 })); d.days.add(dayKey(o.how)); d.n++; return; }
    if (k === 'take') {
      const key = `${o.q.id}:${o.s.id}`, d = !PRE.has(key) && SEEN.get(key)?.get(srcKey(o.src, o.how)), n = d ? (o.how === 'tend' || o.how === 'tendedby' ? d.n : d.days.size) : null;
      takes.set(o.q.id, { n, how: o.how }); SEEN.delete(key); PRE.delete(key);
      if (C.homesBy) event('sick-foul', o.q, `${o.q.name} took ${o.s.name} (${o.how})`, chkFoul(o.q, o.src, o.how), null);
      event('sick-chain', o.q, `${o.q.name} took ${o.s.name} (${o.how}, from ${o.src.slice(0, 2).join(' ')})`, chkTake(o.q, o.s, o.src, o.how), null);
      return;
    }
    if (k === 'onset') {
      const e = o.ev && C.eventById(o.ev); if (!e) return;
      event('sick-cause', o.p, e.text, chkCause(e), null);
      if (e.d && e.d.why) event('sick-chain', o.p, e.d.why, chkCase(o.p, o.c, e.d.why), null);
      takes.delete(o.p.id);
      if (e.type === 'sick') event('sick-say', o.p, e.text, chkSay(e, S.outbreaks.find((x) => x.id === e.d.ob)), null);
    }
  };
  // an outbreak's end (the day's round): its entry and its count
  const ended = (evs) => { for (const e of evs) if (e.type === 'outbreak') { const ob = e.d && S.outbreaks.find((o) => o.id === e.d.ob), p = ob && C.anyone(ob.first); event('sick-cause', p || { name: '?', family: '', age: 30, id: 0 }, e.text, chkCause(e), null); } };
  if (hooks && ILL && C.sickRecs) listen67('sickRecs', sickRec);

  // ---- war and blame (build 33): read against the record, as each line is written ----
  // (a war's raids and blows: the raid and brawl lines that carry its mark; the hour of its last harm from them)
  const warById = (id) => (S.wars || []).find((x) => x.id === id) || null;
  const vName = (id) => S.villages.find((v) => v.id === id)?.name;
  const lineOf = (id) => (id ? C.eventById(id) : null);
  const raidFromOf = (e) => (e.d && e.d.from != null ? e.d.from : lineOf(e.because[0])?.v);
  // a raid made going hungry: its line hangs on its own village's hunger, and no line said the hunger had passed before it
  const hungryRaid = (e, vid) => { const f = lineOf(e.because[0]); return !!f && f.type === 'famine' && f.v === vid && !S.events.some((x) => x.type === 'relief' && x.because[0] === f.id && x.id < e.id); };
  const harmOf = (w) => S.events.filter((x) => x.d && x.d.war === w.id && (x.type === 'raid' || x.type === 'brawl'));
  // war-begun: the line that says two villages are at war
  function chkWarBegun(e) {
    const w = e.d && warById(e.d.war); if (!w) return ['no-war', 'no war on record for the line'];
    const r1 = lineOf(e.because[0]), r2 = lineOf(e.because[1]);
    if (!r1 || !r2 || r1.type !== 'raid' || r2.type !== 'raid') return ['no-raids', 'the line does not hang on two raids'];
    const fa = raidFromOf(r1), fb = raidFromOf(r2), pair = (r) => [raidFromOf(r), r.v].sort().join('-');
    if (pair(r1) !== pair(r2) || pair(r1) !== [w.a, w.b].sort().join('-')) return ['other-villages', 'the two raids are not between the villages at war'];
    if (r2.t - r1.t > 30 * 24) return ['too-far-apart', `the raids were ${f1((r2.t - r1.t) / 24)} days apart`];
    if (fa !== w.a) return ['who-began', `${vName(w.a)} is said to have raided first; the first raid was by ${vName(fa)}`];
    const A = vName(w.a), B = vName(w.b), days = Math.floor(r2.t / 24) - Math.floor(r1.t / 24);
    const when = r2.t - r1.t < 12 ? 'in one night' : days === 1 ? 'on two nights running' : `in ${days} days`;
    const want = fb === fa
      ? `${A} and ${B} are at war: ${A}'s people${hungryRaid(r1, w.a) && hungryRaid(r2, w.a) ? ', going hungry,' : ''} have taken food from ${B}'s store by night twice ${when}.`
      : `${A} and ${B} are at war: ${A}'s people${hungryRaid(r1, w.a) ? ', going hungry,' : ''} took food from ${B}'s store by night, and ${B}'s people${hungryRaid(r2, w.b) ? ', going hungry themselves,' : ''} have now done the same to ${A}.`;
    return e.text === want ? null : ['not-so', `the record says: "${want}"`];
  }
  // war-ended: the line that ends a war, read as it is written (o.carrier: who carried an offer of peace, where they stood)
  function chkWarEnded(e, o = {}) {
    const w = e.d && warById(e.d.war); if (!w) return ['no-war', 'no war on record for the line'];
    if (w.t1 !== S.t || w.end !== e.d.end || w.endEv !== e.id) return ['record', `the war is kept as ${w.t1 ? `ended (${w.end})` : 'still going on'}`];
    const A = vName(w.a), B = vName(w.b), both = `between ${A} and ${B}`, v = S.villages.find((x) => x.id === e.v), k = e.d.end;
    const harm = harmOf(w), last = harm.length ? harm[harm.length - 1].t : w.t;
    if (k === 'gone') { const n = v ? C.members(v).length : 0; return n ? ['not-gone', `${n} still live in ${v.name}`] : e.text === `The war ${both} is over: nobody is left in ${v ? v.name : 'one of them'}.` ? null : ['words', e.text]; }
    if (k === 'weak') { const n = C.adults(v).length, said = ['no grown people', 'only one grown person', 'only two grown people'][n]; return n >= 3 ? ['not-weak', `${v.name} has ${n} grown people`] : e.text === `The war ${both} is over: ${v.name} has ${said} left, too few to raid or to keep watch.` ? null : ['words', e.text]; }
    if (k === 'quiet') { const n = Math.floor((S.t - last) / 24); return n < 120 || n !== e.d.days ? ['not-quiet', `${f1((S.t - last) / 24)} days since the last raid or blow`] : e.text === `The war ${both} is over: ${n} days have gone by without a raid or a blow between them, and the grudge is let go.` ? null : ['words', e.text]; }
    if (k !== 'peace') return ['unknown-end', String(k)];
    if (!e.who.length) { const a = S.villages.find((x) => x.id === w.a), b = S.villages.find((x) => x.id === w.b), ra = a.rel[b.id] ?? 0, rb = b.rel[a.id] ?? 0; return ra > 0.05 && rb > 0.05 ? null : ['no-peace', `their regard: ${f1(ra)} and ${f1(rb)}`]; }
    const p = C.anyone(e.who[0]), from = p && S.villages.find((x) => x.id === p.village);
    if (!p || !from || (from.id !== w.a && from.id !== w.b) || from.id === e.v) return ['not-of-them', `${p ? p.name : '?'} is not of the other village`];
    if (S.t - last < 30 * 24) return ['harm-since', `a raid or blow ${f1((S.t - last) / 24)} days before`];
    if (o.carrier && (o.carrier.d > 4 || !o.carrier.food)) return [o.carrier.food ? 'not-there' : 'no-food', `${p.name} was ${f1(o.carrier.d)} m from the store${o.carrier.food ? '' : ', carrying no food'}`];
    return null;
  }
  // war-raid: a raid between two villages at war is part of the war, and nobody raids a store where one of theirs was seen
  // that night (o: the war and its watch as they stood before the raid)
  function chkWarRaid(e, o) {
    if (o.warned) return ['watched', `one of ${vName(raidFromOf(e))}'s people was seen at ${vName(e.v)}'s store ${f1(S.t - o.seenAt)} h before`];
    const w = (S.wars || []).find((x) => (!x.t1 || x.t1 === S.t) && ((x.a === e.v && x.b === raidFromOf(e)) || (x.b === e.v && x.a === raidFromOf(e))));
    if (w && !(e.d && e.d.war === w.id)) return ['not-in-war', 'a raid between villages at war is not written as part of it'];
    return null;
  }
  // blame-held: who a village names for food missing from its store changes only on something new: worked out from the
  // record before the line (the naming before it, anyone caught at the store since, the truth come out since)
  function chkBlame(e) {
    const r = S.rumours.find((x) => x.say === e.id); if (!r) return ['no-record', 'no rumour on record for the line'];
    const v = S.villages.find((x) => x.id === e.v), mine = S.rumours.filter((x) => x.v === v.id && x.id < r.id), N = mine[mine.length - 1] || null;
    const here = (id) => S.people.some((q) => !q.gone && q.id === id && q.village === v.id && q.age >= ADULT);
    let want = 'first', x = 0;
    if (N) {
      let X = null; for (const ev of S.events) if (ev.type === 'theft' && ev.v === v.id && ev.who.length > 1 && ev.t >= N.t && ev.id < e.id) X = ev;
      { const k = !X && S.past && S.past.caught[v.id]; if (k && k[0] >= N.t && k[2] < e.id) X = { t: k[0], who: [k[1], 0] }; }      // (one caught in a year since sealed: build 48)
      let K = null; for (const q of mine) if (q.out != null && (!K || q.out > K.out)) K = q;
      const tK = K ? K.out : -Infinity, tX = X ? X.t : -Infinity;
      if (X && tX >= tK) { x = X.who[0]; want = here(x) ? 'caught' : 'gone'; }
      else if (K && tK >= N.t) { x = here(K.truth) ? K.truth : K.about; want = here(K.truth) ? 'shown' : 'cleared'; }
      else { x = N.about; want = here(x) ? 'held' : 'gone'; }
    }
    if (r.why !== want) return ['flip', `blame ${r.why} where the record shows ${want}`];
    if ((want === 'held' || want === 'caught' || want === 'shown') && r.about !== x) return ['flip', `named ${C.anyone(r.about)?.name}, where the record points at ${C.anyone(x)?.name}`];
    const wrong = r.about !== r.truth; if (!!(e.d && e.d.false) !== wrong || /— wrongly\./.test(e.text) !== wrong) return ['right-or-wrong', `said ${wrong ? 'rightly' : 'wrongly'}`];
    if (want === 'held' ? !e.text.includes(` still holds ${C.anyone(r.about).name} to blame`) : !e.text.includes(`Word went round ${v.name} that ${C.anyone(r.about).name} was to blame`)) return ['words', e.text];
    return null;
  }
  // the new lines of a moment (a raid, an offer of peace, the morning round), each read by its rule
  const warLines = (evs, o = {}) => {
    for (const e of evs) {
      const p0 = { name: e.text.slice(0, 30), family: '', age: 30, id: 0 }, by = e.who.length ? C.anyone(e.who[0]) || p0 : p0;
      if (e.type === 'war') event('war-begun', by, e.text, chkWarBegun(e), null);
      else if ((e.type === 'warend' || e.type === 'peace') && e.d && e.d.war) event('war-ended', by, e.text, chkWarEnded(e, o), null);
      else if (e.type === 'rumour') event('blame-held', by, e.text, chkBlame(e), null);
    }
  };
  // ---- the record that lasts (build 48): a year's record, read against that year's own lines as it is sealed ----
  // (counted here from the raw lines and the dead's own records, not through story.js)
  const ORD47 = ['', '', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'], AGAIN47 = new Set(['raiding', 'ill', 'hungry', 'cold', 'mourning', 'weddings', 'births', 'quarrels', 'building']);
  const and47 = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  const yearOf47 = (y) => S.events.filter((e) => e.t >= (y - 1) * YEAR_H && e.t < y * YEAR_H);
  function annalCount(L) {
    const n = (type, f = () => true) => L.filter((e) => e.type === type && f(e)).length, cause = (e) => (S.dead[e.who[0]] || {}).cause || '';
    const of = (c) => n('death', (e) => cause(e) === c), ill = {}; if (ILL) for (const k in ILL) { const m = of(`of ${ILL[k].name}`); if (m) ill[k] = m; }
    return { born: n('birth'), died: n('death'), wed: n('wedding'), raids: n('raid'), famines: n('famine'), fights: n('brawl', (e) => !(e.d && e.d.war)), built: n('built'), star: n('starfall'), hunger: of('of hunger'), cold: of('of the cold'), ill,
      founded: L.filter((e) => e.type === 'founding' && e.v != null).map((e) => vName(e.v)), raised: L.filter((e) => e.type === 'standing' && e.d && e.d.work && e.v != null).map((e) => [vName(e.v), e.d.work]), wars: L.filter((e) => e.type === 'war' && e.d && e.d.b != null).map((e) => [vName(e.v), vName(e.d.b)]) };
  }
  // annal-name, annal-says, annal-stories: [code, what is so] or null. a: the record; L: the year's lines; before: the records
  // of the years before it
  function annalRes(a, L, before, part = 'name') {
    const f = annalCount(L), ill = Object.keys(f.ill).filter((k) => f.ill[k] >= 2);
    const marks = { founded: f.founded.length > 0, raised: f.raised.length > 0, star: f.star > 0, raiding: f.raids >= 12, war: f.wars.length > 0, ill: ill.length > 0, hungry: f.hunger >= 2 || f.famines >= 3, cold: f.cold >= 2, mourning: f.died >= 6, weddings: f.wed >= 3, births: f.born >= 6, quarrels: f.fights >= 40, building: f.built >= 6 };
    if (part === 'name') {
      const want = {
        founded: () => f.founded.length && a.base === `the year ${and47(f.founded)} ${f.founded.length > 1 ? 'were' : 'was'} founded`,
        raised: () => f.raised.length && a.base === `the year ${f.raised[0][0]} raised its ${{ granary: 'granary', smokehouse: 'smokehouse', fold: 'hay barn', hall: 'hall', loft: 'net loft', barn: 'shearing barn', cellar: 'stone cellar', mootring: 'moot ring' }[f.raised[0][1]]}`,      // (build 65)
        star: () => f.star && a.base === (f.star > 1 ? 'the year the stars fell' : 'the year the star fell'),
        raiding: () => f.raids >= 12 && a.base === 'the raiding year',
        war: () => f.wars.some(([x, y]) => a.base === `the year ${x} and ${y} went to war`),
        ill: () => ill.some((k) => a.base === `the year of ${ILL[k].name}`),
        hungry: () => marks.hungry && a.base === 'the hungry year', cold: () => marks.cold && a.base === 'the cold year', mourning: () => marks.mourning && a.base === 'the year of mourning',
        weddings: () => marks.weddings && a.base === 'the year of weddings', births: () => marks.births && a.base === 'the year of many births', quarrels: () => marks.quarrels && a.base === 'the year of quarrels', building: () => marks.building && a.base === 'the building year',
        quiet: () => !Object.values(marks).some(Boolean) && f.died <= 2 && !f.raids && !f.famines && a.base === 'a quiet year',
        ordinary: () => !Object.values(marks).some(Boolean) && a.base === 'an ordinary year',
      }[a.k];
      if (!want || !want()) return ['not-so', `"${a.name}" of Year ${a.y}, whose lines count ${JSON.stringify({ ...f, ill: f.ill })}`];
      const n = AGAIN47.has(a.k) ? 1 + before.filter((b) => b.y < a.y && b.base === a.base).length : 1, name = n > 1 ? `the ${ORD47[n] || `${n}th`} ${a.base.slice(4)}` : a.base;
      if (a.n !== n || a.name !== name) return ['how-many', `"${a.name}": ${n - 1} earlier year${n === 2 ? '' : 's'} had that name`];
      return null;
    }
    if (part === 'says') {
      for (const k of ['born', 'died', 'wed', 'raids', 'famines', 'fights', 'built', 'star', 'hunger', 'cold']) if ((a.f[k] || 0) !== f[k]) return ['count', `${k}: kept ${a.f[k]}, the lines have ${f[k]}`];
      const illOf = (o) => JSON.stringify(Object.entries(o || {}).filter(([, n]) => n).sort());
      if (illOf(a.f.ill) !== illOf(f.ill) || JSON.stringify(a.f.founded) !== JSON.stringify(f.founded) || JSON.stringify(a.f.wars) !== JSON.stringify(f.wars)) return ['count', 'the dead by sickness, the foundings or the wars kept are not the lines\'']
      const ok = new Set([f.born, f.died, f.wed, f.raids, f.famines, f.fights, f.built, f.star, f.hunger, f.cold, ...Object.values(f.ill)].map(String));
      for (const m of `${a.says} ${a.why} ${(a.also || []).join(' ')}`.match(/\d+/g) || []) if (!ok.has(m)) return ['number', `${m} in "${a.says}" is no count of the year`];
      const life = `${f.born === 1 ? 'One child was born' : `${f.born || 'No'} children were born`} and ${f.died === 1 ? 'one died' : `${f.died || 'none'} died`}.`;
      if (!a.says.endsWith(life)) return ['count', `"${a.says}": the year had ${f.born} born and ${f.died} dead`];
      return null;
    }
    // stories: the Chronicle's own, of that year, the most worth first
    const told = w.story.stories({ year: a.y }).stories, texts = new Set(told.map((x) => x.text));
    if (a.top.length > 8) return ['too-many', `${a.top.length} stories kept`];
    for (const x of a.top) if (!texts.has(x.text)) return ['not-told', `"${x.text}" is not a story of Year ${a.y}`];
    for (let i = 1; i < a.top.length; i++) if (a.top[i].worth > a.top[i - 1].worth) return ['order', 'not the most worth first'];
    if (told.length && !a.top.length) return ['none', `Year ${a.y} has ${told.length} stories and none was kept`];
    return null;
  }
  const ANNAL = { name: 'REC', family: '', age: 30, id: 0 };
  const annalLines = (a, L, before) => { for (const part of ['name', 'says', 'stories']) event(`annal-${part}`, ANNAL, `Year ${a.y}: ${a.name}. ${a.says}`, annalRes(a, L, before, part), null); };
  // reasons: keeping watch over the store at war, and an offer of peace
  const RE_WATCH_WHY = /^we (?:are|were) at war with (.+?), and their people (?:have|had) taken food from our store by night$/;
  const RE_PEACE_WHY = /^we (?:are|were) at war with (.+?), there (?:has|had) been no raid or blow between us for a month, and we (?:have|had) food to spare$/;
  function chkWarWhy(p, label, why) {
    const m = why.match(label === 'keep watch over the store' ? RE_WATCH_WHY : RE_PEACE_WHY); if (!m) return ['words', why];
    const v = vil(p), u = S.villages.find((x) => x.name === m[1]), w = u && v && (S.wars || []).find((x) => !x.t1 && ((x.a === v.id && x.b === u.id) || (x.b === v.id && x.a === u.id)));
    if (!w) return ['no-war', `${v ? v.name : '?'} is at war with no ${m[1]}`];
    if (label === 'keep watch over the store') return w.raids[w.a === u.id ? 0 : 1] > 0 ? null : ['not-raided', `${u.name} has not raided ${v.name} in the war`];
    const harm = harmOf(w), last = harm.length ? harm[harm.length - 1].t : w.t;
    if (S.t - last < 30 * 24) return ['harm-since', `a raid or blow ${f1((S.t - last) / 24)} days before`];
    return C.foodOf(v) - 40 >= 40 * C.eaters(v) * 3.05 ? null : ['no-spare', `${f1(C.foodDays(v))} days' food`];
  }

  // ---- courtship (build 34): read against the record, as each fond talk is counted and each line is written ----
  const courtById = (id) => (S.courts || []).find((x) => x.id === id) || null;
  const openCourt = (p) => (S.courts || []).find((x) => !x.t1 && (x.a === p.id || x.b === p.id)) || null;
  const otherOf = (c, p) => C.anyone(c.a === p.id ? c.b : c.a);
  const kinOf = (a, b) => (!!a.mother && (a.mother === b.mother || a.mother === b.id || b.mother === a.id)) || (!!a.father && (a.father === b.father || a.father === b.id || b.father === a.id));
  const courtableNow = (p, q) => p.age >= ADULT && q.age >= ADULT && !p.spouse && !q.spouse && !p.betrothed && !q.betrothed && !openCourt(p) && !openCourt(q) && p.sex !== q.sex && Math.abs(p.age - q.age) < 16 && !kinOf(p, q)
    && S.t - (p.widowed || -1e9) > 365 * 24 * 0.75 && S.t - (q.widowed || -1e9) > 365 * 24 * 0.75;
  // the counts each regard held when the watch began ([work, fire, tale, kind]), and every count seen since
  const courtBase = new Map(), courtSeen = new Map(), NOTE_AT = { w: 0, f: 1, t: 2, k: 3 };
  for (const p of S.people) for (const id in p.rel) if (p.rel[id].cw) courtBase.set(`${p.id}>${id}`, p.rel[id].cw.slice());
  const tallied = (a, b) => { const x = courtBase.get(`${a}>${b}`) || [0, 0, 0, 0], y = courtSeen.get(`${a}>${b}`) || [0, 0, 0, 0]; return x.map((n, i) => n + y[i]); };
  const seeNote = (a, b, i) => { const k = `${a}>${b}`; let y = courtSeen.get(k); if (!y) courtSeen.set(k, y = [0, 0, 0, 0]); y[i]++; };
  const AT_EASE = new Set(['social', 'idle', 'warm', 'play', 'feast', 'mourn', 'eat']), TELLING = new Set(['tell', 'listen']);
  const byHearth = (q) => { const v = vil(q); return !!v && !q.in && !q.leg && dist(q, hearth(v)) < 3.6; };
  // court-note: one fond talk (or a kindness) counted, as it is counted
  function chkCourtNote(p, q, k) {
    if (!courtableNow(p, q)) return ['not-courtable', `${p.name} and ${q.name} could not court`];
    const kp = p.task ? p.task.k : '', kq = q.task ? q.task.k : '';
    if (k === 'w') return kp && kq && !AT_EASE.has(kp) && !AT_EASE.has(kq) && !TELLING.has(kp) && !TELLING.has(kq) ? null : ['not-at-work', `${p.name}: ${kp || 'nothing'}, ${q.name}: ${kq || 'nothing'}`];
    if (k === 'f') return p.village === q.village && byHearth(p) && byHearth(q) ? null : ['not-at-fire', `${brief(p, q)}; ${brief(q, p)}`];
    if (k === 't') return TELLING.has(kp) && TELLING.has(kq) ? null : ['no-tale', `${p.name}: ${kp || 'nothing'}, ${q.name}: ${kq || 'nothing'}`];
    if (k === 'k') { const st = stepOf(q), water = !!p.brought && p.brought[0] === q.id && p.brought[1] === S.t, tend = !!st && st[0] === 'fx' && st[1] === 'heal' && st[2] === p.id && (dist(p, q) < 2.6 || (!!p.in && p.in === q.in)); return water || tend ? null : ['no-kindness', `${q.name} neither brought ${p.name} water nor is tending ${p.sex === 'f' ? 'her' : 'him'}`]; }
    return null;
  }
  // what they came to like each other over, worked out here from the counts (the checker's own words)
  function courtWords(w, A, B) {
    const c = [w.w, w.f, w.t], P3 = ['working side by side', 'sitting at the fire', 'over a tale told at the fire'], o = [0, 1, 2].filter((i) => c[i] > 0).sort((x, y) => c[y] - c[x] || x - y);
    const how = (o.length > 1 && c[o[1]] >= 2 ? o.slice(0, 2) : o.slice(0, 1)).map((i) => P3[i]), she = (x) => (x.sex === 'f' ? 'she' : 'he');
    const kind = []; if (w.kb > 0) kind.push(`${A.name} saw to ${B.name} when ${she(B)} was ill or hurt`); if (w.ka > 0) kind.push(`${B.name} saw to ${A.name} when ${she(A)} was ill or hurt`);
    return `they came to like each other ${how.length ? how.join(' and ') : 'talking together'}${kind.length ? `, and ${kind.join(', and ')}` : ''}`;
  }
  const nmOf = (x) => (x.epithet ? `${x.name} ${x.epithet}` : x.name);
  // court-begun: the line that begins a courtship (could: whether the two could court just before it)
  function chkCourtBegun(e, could) {
    const c = e.d && courtById(e.d.court); if (!c) return ['no-court', 'no courtship on record for the line'];
    if (c.ev !== e.id || c.t !== S.t || c.t1) return ['record', 'the courtship is not kept as begun by this line'];
    const A = C.anyone(c.a), B = C.anyone(c.b); if (!could) return ['not-courtable', `${A.name} and ${B.name} could not court`];
    const ab = A.rel[B.id], ba = B.rel[A.id]; if (!ab || !ba || (ab.c || 0) < 7 || ab.a <= 0.36 || ba.a <= 0.32) return ['not-fond', `fond talks ${ab ? ab.c : 0}, regard ${f1(ab ? ab.a : 0)} and ${f1(ba ? ba.a : 0)}`];
    const x = tallied(A.id, B.id), y = tallied(B.id, A.id), w = { w: x[0], f: x[1], t: x[2], ka: x[3], kb: y[3] };
    if (c.why.w !== w.w || c.why.f !== w.f || c.why.t !== w.t || c.why.ka !== w.ka || c.why.kb !== w.kb) return ['counts', `kept ${JSON.stringify(c.why)}, counted ${JSON.stringify(w)}`];
    const want = `${nmOf(A)} and ${nmOf(B)} have begun walking out together: ${courtWords(w, A, B)}.`;
    return e.text === want ? null : ['words', `the record says: "${want}"`];
  }
  // court-ended: the line that ends a courtship (other than by the wedding)
  function chkCourtEnded(e) {
    const c = e.d && courtById(e.d.court); if (!c) return ['no-court', 'no courtship on record for the line'];
    if (c.t1 !== S.t || c.end !== e.d.end || c.endEv !== e.id) return ['record', `the courtship is kept as ${c.t1 ? `ended (${c.end})` : 'still going on'}`];
    const A = C.anyone(c.a), B = C.anyone(c.b), head = `${nmOf(A)} and ${nmOf(B)} are no longer walking out together: `, k = e.d.end;
    const say = (why) => (e.text === `${head}${why}.` ? null : ['words', `the record says: "${head}${why}."`]);
    if (k === 'blows') { const b = e.because.map((id) => C.eventById(id)).find((x) => x && x.type === 'brawl' && x.t === S.t && x.who.includes(A.id) && x.who.includes(B.id)); return b ? say('they came to blows') : ['no-blows', 'no fight between them this hour on the line']; }
    if (k === 'dead' || k === 'left') { const x = [A, B].find((y) => !S.people.some((q) => q.id === y.id && !q.gone)); if (!x || !S.dead[x.id]) return ['alive', 'both are living']; const left = S.dead[x.id].cause === 'left' || S.dead[x.id].cause === 'rim'; if (left !== (k === 'left')) return ['how', `${x.name} ${left ? 'left' : 'died'}`]; return say(`${x.name} ${left ? 'has left the valley' : 'has died'}`); }
    if (k === 'moved') { if (A.village === B.village) return ['same-village', 'both live in one village']; const m = e.text.match(/: (\S+) has gone to live in (.+)\.$/), x = m && [A, B].find((y) => y.name === m[1]); if (!x || !((x.joined || 0) > c.t)) return ['lived-apart', `${x ? x.name : 'neither'} has gone to live anywhere since it began`]; return S.villages.find((v) => v.id === x.village)?.name === m[2] ? null : ['words', e.text]; }
    if (k === 'cooled') { const m = e.text.match(/: (\S+) has cooled toward (\S+)\.$/), x = m && [A, B].find((y) => y.name === m[1]), y = x && (x === A ? B : A); if (!x || y.name !== m[2]) return ['words', e.text]; const a = x.rel[y.id]?.a ?? 0; return a < 0.15 ? null : ['still-fond', `${x.name}'s regard for ${y.name} is ${f1(a)}`]; }
    if (k === 'cold') { const n = Math.floor((S.t - c.last) / 24); return n >= 40 ? say(`${n} days have gone by without their walking out`) : ['not-cold', `${f1((S.t - c.last) / 24)} days since their last walk`]; }
    return ['unknown-end', String(k)];
  }
  // wed-courted: a promise to wed, as it is made (staged: one this checker stages), and the wedding
  const promisedBefore = new Set(S.people.filter((p) => !p.gone && p.betrothed).map((p) => p.id)), staged = new Set();
  function chkPromise(p, q) {
    if (staged.has(p.id) || staged.has(q.id)) return null;
    const c = openCourt(p); if (!c || c !== openCourt(q)) return ['not-courting', `${p.name} and ${q.name} are not walking out together`];
    if (c.walks < 2) return ['few-walks', `${c.walks} walks`]; if (S.t - c.t < 7 * 24) return ['too-soon', `${f1((S.t - c.t) / 24)} days after it began`];
    return null;
  }
  function chkWedding(e) {
    const [a, b] = e.who; if (promisedBefore.has(a) || promisedBefore.has(b) || staged.has(a) || staged.has(b)) return null;
    const c = e.d && courtById(e.d.court); if (!c) return ['no-court', 'the wedding hangs on no courtship'];
    if (!((c.a === a && c.b === b) || (c.a === b && c.b === a))) return ['other-pair', 'the courtship is of another pair'];
    if (c.end !== 'wed' || c.endEv !== e.id || c.t1 !== S.t || !e.because.includes(c.ev)) return ['record', 'the courtship is not kept as ended by this wedding'];
    return c.walks >= 2 ? null : ['few-walks', `${c.walks} walks`];
  }
  const courtLines = (evs) => {
    for (const e of evs) {
      const p0 = { name: e.text.slice(0, 30), family: '', age: 30, id: 0 }, by = e.who.length ? C.anyone(e.who[0]) || p0 : p0;
      if (e.type === 'courtend') event('court-ended', by, e.text, chkCourtEnded(e), null);
      else if (e.type === 'wedding') event('wed-courted', by, e.text, chkWedding(e), null);
    }
  };
  // court-why: walking out with the one I am courting
  function chkCourtWhy(p, label0, why) {
    // (a walk out tried first and found could not be done keeps its reason, marked "(could not)": the reason is that we
    // are walking out together, which is as true of it as of one that could be done)
    const label = label0.replace(/ \(could not\)$/, '');
    let m = why.match(/^(\S+) and I (?:are|were) walking out together$/);
    if (m) { const c = openCourt(p), q = c && otherOf(c, p); return q && q.name === m[1] && label === `walk out with ${q.name}` ? null : ['not-courting', `${p.name} is courting ${q ? q.name : 'nobody'}`]; }
    m = why.match(/^(\S+) came to walk out with me$/);
    if (m) { const c = openCourt(p), q = c && otherOf(c, p); return q && q.name === m[1] && dist(p, q) < 4 ? null : ['not-courting', q ? `${q.name} is ${f1(dist(p, q))} m away` : `${p.name} is courting nobody`]; }
    return ['words', why];
  }

  // ---- what the card's pick says against what they are doing ----
  const jobK = new Map(), kindsSeen = new Set();
  const FIXED = {
    sleep: ['sleep'], 'lie abed': ['sleep'], eat: ['eat'], 'drink from the jar': ['drink'], 'drink at the well': ['drink'], 'drink at the water': ['drink'], 'find food: the store is empty': ['forage', 'fish'],
    'get warm by the fire': ['warm'], 'get warm indoors': ['warm'], 'light the fire': ['stoke'], play: ['play'], 'sit with the others': ['social'], 'take it easy': ['idle'],
    'visit the grave': ['mourn'], 'put down what I am carrying': ['haul', 'bury'],
    // build 19's free time
    'sit by the fire a while': ['idle', 'social'], 'sit at the hearth a while': ['idle'], 'sit at my own door': ['idle'], 'lie in the sun on the green': ['idle'], 'look over the crops': ['idle'], 'look in on the sheep': ['idle'],
    'walk down to the water': ['idle'], 'see what is in the store': ['idle'], 'pass the time at the well': ['idle'], 'walk out to the edge of the wood': ['idle'], 'sit indoors a while': ['idle'],
    // a plan set going by someone or something else (the honest-lines plan, fix 4: SETBY), and the row when nothing could be done
    'go and listen': ['listen'], 'run for shelter': ['flee'], 'face the wolf': ['fight'], 'go and see what fell': ['star'], 'go visiting': ['trade'], 'go and settle': ['found', 'settle'],
    'go off alone': ['sulk'], 'join in': ['feast'], 'go in out of the storm': ['shelter'], 'stay in out of the storm': ['shelter'], 'go in out of the lightning': ['shelter'], 'stay in out of the lightning': ['shelter'], 'leave the valley': ['away'], 'get out from under a burning roof': ['flee'], 'stand a moment and think again': ['idle'], 'be seen to': ['tended'], 'run from the wolves': ['flee'],
    // (build 42) blessings
    'come out': ['calmed'], 'wonder at the heron': ['wonder'], 'keep watch for the wolves': ['warned'], 'go and fight the fire': ['warned'], 'go in from the wolves': ['warned'], 'go in from the fire': ['warned'], 'gather food against hunger': ['warned'], 'heed the heron': ['warned'], 'go in before the storm': ['shelter'], 'stay in before the storm': ['shelter'], 'sit up': ['eased'],
    // (build 43) leaving has a reason
    'go and look at new ground': ['scout'], 'go and live elsewhere': ['settle'],
    // (build 57) a roof done again
    'see to the old thatch': ['reroof'], 'plan shingles for the roof': ['reroof'],
    // (build 60) past the rim
    'go out past the rim to look at the land': ['far'], 'go on looking at the land past the rim': ['far'], 'scout past the rim': ['far'], 'go on scouting past the rim': ['far'],
    'pitch a tent for the night': ['far', 'farfell'], 'pitch a tent at the camp': ['far'], 'strike the tent': ['far'],      // (build 62) 'walk back in over the rim': ['far'], 'tell of the land past the rim': ['tell'],
    'sleep at the camp': ['far'], 'fell a tree at the camp': ['far'], 'walk home from the camp': ['far'], 'put the logs on the pile': ['farhaul'],
  };
  const expectK = (label) => FIXED[label] || (/^tell /.test(label) ? ['tell'] : /^join the /.test(label) ? ['feast'] : /^feed the fire for the /.test(label) ? ['stoke'] : /^mark out ground for /.test(label) ? ['found'] : /^put an? .+ to .+ at the fire$/.test(label) ? ['tell'] : /^sit in the (?:hall|net loft|shearing barn) a while$/.test(label) ? ['idle'] : label === 'dedicate the work' ? ['feast'] : /^bury /.test(label) ? ['bury'] : /^sit apart from /.test(label) ? ['social', 'warm'] : /^call on /.test(label) ? ['idle'] : /^go over to /.test(label) ? ['idle'] : /^say sorry to /.test(label) ? ['idle'] : /^go out to /.test(label) ? ['idle'] : jobK.has(label) ? [jobK.get(label)] : kindsSeen.has(label) ? [label] : null);
  const OTHERS = new Set(['listen', 'flee', 'fight', 'settle', 'star', 'sulk']);

  // ---- deeds, watched as they happen (each wrapper reads, then calls the real one with the same arguments) ----
  // (build 67: put on again when the world's inner calls are made anew, rewatch; what they remember is kept out here)
  let settling43 = 0; const touch = new Map(), begun57 = new Map(), store67 = new Map();
  const wrap67 = () => { if (hooks) {
    const td67 = C.townDaily; if (td67) C.townDaily = (v, ...a) => { store67.set(v.id, [S.t, C.foodOf(v)]); return td67(v, ...a); };      // (the store before the day's spoiling: ration)
    const F = C.FX, post = C.postJobs; C.postJobs = (v) => { const r = post(v); for (const j of v.jobs) { jobK.set(j.label, j.k); if (j.k === 'farfell' && j.why) event('farfell-why', CHRON, `${v.name}: ${j.label} · ${j.why}`, farfellWhyRes(v, j), null); } return r; };
    for (const v of S.villages) if (v.jobs) for (const j of v.jobs) jobK.set(j.label, j.k);
    // (build 57) each roof choice, as it is made: its clauses against the world, and the order of the needs
    const choose57 = C.chooseRoof; if (choose57) C.chooseRoof = (p, v, h = null, ...rest) => { const r = choose57(p, v, h, ...rest), [a, b] = roofRes(p, v, h, r); event('roof-why', p, `${p.name}: ${r.roof}: ${r.why}`, a, null); event('roof-needs', p, `${p.name}: ${r.roof}: ${r.why}`, b, null); return r; };
    const rework = C.reroofWork; if (rework) C.reroofWork = (p, b, ...rest) => { const by = new Set([...Object.keys(b.re ? b.re.by : {}), String(p.id)]), first = S.next, r = rework(p, b, ...rest); for (const e of S.events.filter((x) => x.id >= first && x.type === 'built' && x.d && x.d.roof)) event('reroof-done', p, e.text, reroofRes(e, b, by.size), null); return r; };
    const heal = F.heal; if (heal) F.heal = (p, id, ...rest) => {
      const q = S.people.find((x) => x.id === id && !x.gone); let res = null;
      if (!q) res = ['patient-gone', `${C.anyone(id)?.name ?? '#' + id} is dead or gone`];
      else if (q.in || p.in) { if (q.in !== p.in) res = ['not-in-same-place', `${p.name} ${p.in ? 'indoors' : 'out of doors'}, ${q.name} ${q.in ? 'indoors' : 'out of doors'} ${f1(dist(p, q))} m away (${doingOf(q)})`]; }
      else if (dist(p, q) > 2.5) res = [dist(p, q) > 10 ? 'far' : 'apart', `${q.name} was ${f1(dist(p, q))} m away (${doingOf(q)})`];
      const worked = p.work.heal || 0, r = heal(p, id, ...rest), last = q && q.mind[q.mind.length - 1], e = last && last[1] === `${p.name} came and saw to me.` ? last : null;
      if ((p.work.heal || 0) === worked && !e) return r;                                 // (it did not take effect: the healer went after the patient instead)
      if (q && !q.asleep && !p.asleep) seenAsleep.delete(`${p.id}_${q.id}`);              // (tended awake, beside them: seen awake since; see call-asleep)
      event('heal-reach', q || p, `${p.name} tends ${q ? q.name : C.anyone(id)?.name ?? '#' + id}${e ? `: "${e[1]}"` : ''}`, res, e);
      return r;
    };
    // (build 45) who comes to know that somebody is sick: each record as it is written
    const know45 = C.sickKnow; if (know45) C.sickKnow = (q, p, how, by = 0) => {
      const had = !!(q.sick && (q.sick.kn || []).some((x) => x[0] === p.id)), res = had ? null : knewRes45(q, p, how, by), r = know45(q, p, how, by);
      if (!had && q.sick && (q.sick.kn || []).some((x) => x[0] === p.id)) event('knew-sick', p, `${p.name} knows ${q.name} is sick (${how}${by ? ` by ${C.living(by)?.name ?? '#' + by}` : ''})`, res, null);
      return r;
    };
    // (build 43) leaving has a reason: the scout set going, what was seen, the telling, the party and those who stay, the fire lit
    const tripHour = C.tripHour; if (tripHour) C.tripHour = (...a) => {
      const first = S.next, r = tripHour(...a);
      for (const e of S.events.filter((x) => x.id >= first)) {
        if (e.type === 'scout') event('scout-went', anyone43(e.who[0]) || CHRON, e.text, scoutRes(e), null);
        if (e.type === 'scout' && e.d && C.splitWait) { const t = trip43(e.d.trip); if (t && !t.kind) event('split-young', anyone43(e.who[0]) || CHRON, e.text, chkYoung68(S, S.villages.find((u) => u.id === t.v), t.t), null); }      // (build 68)
        if (e.type === 'scout' && e.d && C.sentWait && (S.gen || 1) >= 2) { const t = trip43(e.d.trip); if (t && !t.kind) event('split-sent', anyone43(e.who[0]) || CHRON, e.text, chkSent69(S, S.villages.find((u) => u.id === t.v), t.t), null); }      // (build 69)
        if (e.type === 'scout' && e.d) { const t = trip43(e.d.trip); if (t && t.far) event('ground-far', anyone43(e.who[0]) || CHRON, e.text, chkFar67(S, t, S.villages.find((u) => u.id === t.v)), null); }
        if (e.type === 'exodus' && e.d && e.d.go) for (const [q, words, res] of journey43(e)) event('journey-why', q || CHRON, `${q ? q.name : '?'}: ${words}`, res, null);
        // (build 65.1) a party leaving for ground past the rim; and the purpose a party's way of life gave it
        if (e.type === 'exodus' && e.d) { const t = trip43(e.d.trip), m = e.text.match(/to found a new settlement there, (to .+?)\.(?: They carried|$)/);
          if (t && t.rim) event('rim-went', anyone43(e.who[0]) || CHRON, e.text, chkRimWent651(S, C, e, t), null);
          else if (m && t) event('spec-why', anyone43(e.who[0]) || CHRON, e.text, chkSpecTo651(S, C, m[1], t.x, t.z), null); }
      }
      return r;
    };
    // (build 65) the first common work: the proposal and each voice as spoken, the outcome, the shares, the kin gifts, the
    // dedication, the reserve opened, the hay
    if (C.worksRead && (S.gen || 1) >= 2) {
      const prop = F.propose; F.propose = (p, ...a) => { const g = p.gripe.room || 0, r = prop(p, ...a), v = vil(p), tg = v && v.telling; if (r !== false && tg && tg.debate && tg.by === p.id && tg.t === S.t) { const line = `${p.name}: "${w.voiceWords(tg.voices[0], v.name, tg.debate, null)}"`; if (WORKS65[tg.debate] && WORKS65[tg.debate][4] === 2) event('second-why', p, line, chkPropose69(S, C, v, tg.voices[0], g, tg.debate, line), null); else event('propose-why', p, line, chkPropose65(S, C, v, tg.voices[0], g), null); } return r; };
      const voice = F.voice; F.voice = (q, by, ...a) => { const v = vil(q), tg = v && v.telling, n0 = tg && tg.voices ? tg.voices.length : 0, r = voice(q, by, ...a), t2 = v && v.telling;
        if (t2 && t2.voices && t2.voices.length > n0) { const c = t2.voices[t2.voices.length - 1], line = `${q.name}: "${w.voiceWords(c, v.name, t2.debate, t2.other)}"`; if (c[2] === 'other') event('other-why', q, line, chkOther65(S, q, c, v), null); else if (C.sentWait && (c[2] === 'sent' || (c[2] === 'leave' && sent69(S, v, S.t)))) event('split-sent', q, line, chkVoice65(S, C, q, c, v, by, line, t2.debate), null); else if (C.splitWait && (c[2] === 'young' || (c[2] === 'leave' && young68(S, v, S.t)))) event('split-young', q, line, chkVoice65(S, C, q, c, v, by, line), null); else event('voice-why', q, line, chkVoice65(S, C, q, c, v, by, null, t2.debate), null); }
        return r; };
      const pd = F.proposed; F.proposed = (p, ...a) => { const first = S.next, r = pd(p, ...a); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'debate') { event('debate-out', p, e.text, chkDebate65(S, e), null); if (C.splitWait && e.d && e.d.out === 'leave') event('split-young', p, e.text, chkYoung68(S, S.villages.find((u) => u.id === e.v), e.t), null); if (C.sentWait && e.d && e.d.out === 'leave') event('split-sent', p, e.text, chkSent69(S, S.villages.find((u) => u.id === e.v), e.t), null); } return r; };
      const give = F.shareGive; F.shareGive = (p, id, hh, ...a) => { const b = S.buildings.find((x) => x.id === id), v = vil(p), pre = b && b.common ? shareCtx65(S, C, p, v, hh) : null, first = S.next, r = give(p, id, hh, ...a);
        for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'share') { event('share-said', p, e.text, chkShare65(S, b, pre, e), null); if (b.kind === 'fold') event('hay-said', p, e.text, hayDay65(S.t) ? null : ['not-hay-month', `day ${doy65(S.t)} of the year`], null); }
        return r; };
      const kt = F.kinTake; F.kinTake = (p, id, res, ...a) => { const v = vil(p), b = S.buildings.find((x) => x.id === id), u = b && S.villages.find((x) => x.id === b.v), sp = v ? spare65(S, C, v, res) : 0, wt = b && b.common ? b.common.wait[res] : null, first = S.next, r = kt(p, id, res, ...a);
        for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'kingift') { event('kin-gift-spare', p, e.text, e.d.n <= sp ? null : ['not-spare', `${v.name} had ${sp} ${res} spare by its own needs; ${e.d.n} were taken`], null); event('kin-gift-why', p, e.text, chkKinWhy65(S, C, v, u, res, wt, e), null); }
        return r; };
      const wh = C.worksHour; C.worksHour = (...a) => { const first = S.next, r = wh(...a); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'standing') event('raise-said', CHRON65, e.text, chkRaise65(S, C, e), null); return r; };
      const ded = F.dedicate; F.dedicate = (p, ...a) => { const brand = !!(p.carry && p.carry[0] === 'brand') && brands69.has(p.id), first = S.next, r = ded(p, ...a); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'standing') event('raise-said', p, e.text, chkRaise65(S, C, e, p, dist, brand), null); return r; };
      // (build 69) a brand seen lifted from a fire that burns; and the team on the ropes, each seen at the act as their hours are counted
      const bt = F.brandTake; if (bt) F.brandTake = (p, ...a) => { const v = vil(p), lit = !!v && v.fuel > 0 && dist(p, [v.x + 0.5, v.z + 0.5]) < 4, r = bt(p, ...a); if (lit && p.carry && p.carry[0] === 'brand') brands69.add(p.id); else brands69.delete(p.id); return r; };
      const ts = C.teamStep; if (ts) C.teamStep = (b, v, p, i, hours, done) => {
        const key = `${b.id}:${i}`, anim = stepsOf(b)[i][3];
        if (!done) { const t = p.task, st = t && t.steps[t.i - 1], at = st && st[0] === 'do' && st[2] === anim && dist(p, [b.x + b.w / 2, b.z + b.d / 2]) < 9; if (at) { if (!ropes69.has(key)) ropes69.set(key, new Set()); ropes69.get(key).add(p.id); } return ts(b, v, p, i, hours, done); }
        const first = S.next, r = ts(b, v, p, i, hours, done); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'heave') event('heave-who', p, e.text, chkHeave69(S, e, ropes69.get(key) || new Set(), (id) => anyone43(id)), null); return r; };
      // (build 73) a work let go for want of hands, as it is said
      { const mh = C.mootHour; C.mootHour = (...a) => { const first = S.next, r = mh(...a); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'fallen' && e.d && e.d.few) event('work-let-go', CHRON65, e.text, chkLetGo73(S, C, e), null); return r; }; }
      // (build 73) wolves at a barred gate, both shapes, as each is written
      { const pr = C.prowl; if (pr) C.prowl = (v, ring, pk, empty, ...a) => { const first = S.next, r = pr(v, ring, pk, empty, ...a); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'prowl') event('prowl-gate', CHRON65, e.text, chkProwl73(S, C, v, ring, !!empty, e), null); return r; }; }
      const wd = C.worksDaily; C.worksDaily = (v, ...a) => { const food = C.foodOf(v), first = S.next, r = wd(v, ...a); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'opened') event('reserve-open', CHRON65, e.text, chkOpened65(S, v, e, food), null); return r; };
      const pj = C.postJobs; C.postJobs = (v) => { const r = pj(v); if (v.jobs) for (const j of v.jobs) if (j.k === 'mow') event('hay-said', CHRON65, `${v.name}: ${j.label} · ${j.why}`, chkMow65(S, v, j), null); return r; };
    }
    // (build 60) past the rim: the scouts set going, waited for, the camp set up (each line as it is written)
    const farHour = C.farHour; if (farHour) C.farHour = (...a) => {
      const first = S.next, r = farHour(...a);
      for (const e of S.events.filter((x) => x.id >= first)) {
        if (e.type === 'farscout') event('far-went', anyone43(e.who[0]) || CHRON, e.text, farWentRes(e), null);
        if (e.type === 'farwait') event('far-wait', CHRON, e.text, farWaitRes(e), null);
        if (e.type === 'camp' && e.d && e.d.camp) event('camp-why', CHRON, e.text, campRes(e), null);
      }
      return r;
    };
    const fartold = F.fartold; if (fartold) F.fartold = (p, id, ...rest) => {
      const ears = S.people.filter((q) => !q.gone && !q.asleep && q.task && q.task.k === 'listen' && q.task.held === p.id && dist(q, p) < 9).length, first = S.next, r = fartold(p, id, ...rest);
      for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'fartold') event('far-told', p, e.text, farToldRes(e, ears), null);
      return r;
    };
    const scouted = F.scouted; if (scouted) F.scouted = (p, id, ...rest) => {
      const t0 = trip43(id), had = t0 && t0.saw, r = scouted(p, id, ...rest), t = trip43(id); if (!t || had || !t.saw) return r;
      event('scout-saw', p, t.said, sawRes43(p, t), null);
      return r;
    };
    const reported = F.reported; if (reported) F.reported = (p, id, ...rest) => {
      const ears = S.people.filter((q) => !q.gone && !q.asleep && q.task && q.task.k === 'listen' && q.task.held === p.id && dist(q, p) < 9).length, first = S.next, r = reported(p, id, ...rest);
      for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'scouted') event('scout-told', p, e.text, toldRes(e, ears), null);
      return r;
    };
    const settle43 = F.settle; if (settle43) F.settle = (p, vid, ...rest) => {
      if (settling43) return settle43(p, vid, ...rest);
      const n0 = S.people.filter((q) => !q.gone && q.settling === vid).length, first = S.next; let r; settling43++; try { r = settle43(p, vid, ...rest); } finally { settling43--; }
      for (const e of S.events.filter((x) => x.id >= first)) {
        if (e.type !== 'founding' || !e.d || !e.d.trip) continue;
        event('founded-said', anyone43(e.who[0]) || p, e.text, foundedRes43(e, n0), null);
      }
      return r;
    };
    // (build 65.1) a settlement past the rim: its first fire (as the party comes to it, or lit at last as the hour turns),
    // word of it coming back, and the gifts of a daughter founded for a way of life
    if (C.rimHour && (S.gen || 1) >= 2 && RIM651) {
      const litRes = (first, who) => { for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'rimfound') event('rim-founded', anyone43(e.who[0]) || who, e.text, chkRimFound651(S, C, e), null); };
      const rs = F.rimsettle; F.rimsettle = (p, ...a) => { const first = S.next, r = rs(p, ...a); litRes(first, p); return r; };
      const rh = C.rimHour; C.rimHour = (...a) => { const first = S.next, r = rh(...a); litRes(first, CHRON); return r; };
      const rb = F.rimback; F.rimback = (p, rid, ...a) => { const R = (S.rim || []).find((x) => x.id === rid), v = vil(p), good = R ? RIM651.giftOf(R, [])[0] : null, pre = { known: R && R.known ? { born: R.known.born, died: R.known.died.slice() } : null, stock: v && good ? v.stock[good] || 0 : 0 }, first = S.next, r = rb(p, rid, ...a);
        for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'rimnews') event('rim-news', p, e.text, chkRimNews651(S, C, e, pre, RIM651.rimLife), null);
        return r; };
      const st = F.specTake; if (st) F.specTake = (p, ...a) => { const v = vil(p), u = v && v.spec ? S.villages.find((x) => x.id === v.spec.from) : null, good = v && v.spec ? SPEC651[v.spec.k][4] : null, pre = { spare: v && good ? specSpare651(S, C, v, good) : 0, since: v ? S.t - (v.specAt ?? v.founded) : 0 }, first = S.next, r = st(p, ...a);
        for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'specgift') event('spec-gift', p, e.text, chkSpecGift651(S, C, v, u, e, pre), null);
        return r; };
    }
    const breakdown = C.breakdown; if (breakdown) C.breakdown = (...a) => {
      const first = S.next, r = breakdown(...a);
      for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'leaving' && e.d && e.d.go) for (const [q, words, res] of journey43(e)) event('journey-why', q || CHRON, `${q ? q.name : '?'}: ${words}`, res, null);
      return r;
    };
    // a talk's end: the moment each one's talk step ended (see word-seen)
    const talked = F.talked; if (talked) F.talked = (p, ...rest) => { const v = talkedAt.get(p.id), a = Array.isArray(v) ? v.filter((ms) => S.ms - ms < 30 * 60000) : []; a.push(S.ms); talkedAt.set(p.id, a); return talked(p, ...rest); };
    // food carried to a starving village: taken only while wanted, and given only for a need still open (see gift-need)
    const takeFood = F.takeFood; if (takeFood) F.takeFood = (p, ...rest) => {
      const t = p.task, gi = t && t.k === 'gift' ? t.steps.findIndex((x) => x[0] === 'fx' && x[1] === 'gift') : -1;
      const r = takeFood(p, ...rest);
      if (gi >= 0 && r !== false) { const u = S.villages.find((x) => x.id === t.steps[gi][2]), v = vil(p), back = t.steps.slice(gi + 1).some((x) => x[0] === 'go');
        event('gift-need', p, `${p.name} takes food for ${u ? u.name : '?'}`, !u ? ['no-such-village', 'the plan names no village'] : !back ? ['no-walk-back', 'the plan ends at the other village'] : giftShort(v, u, p, true), null); }
      return r;
    };
    const gift = F.gift; if (gift) F.gift = (p, uid, ...rest) => {
      const u = S.villages.find((x) => x.id === uid), v = vil(p), open = u && v && !giftShort(v, u, p, false), r0 = p.renown, day = Math.floor(S.t / 24), n0 = S.events.length;
      const r = gift(p, uid, ...rest);
      if (u && v) giftJudge(p, v, u, open, p.renown > r0, S.events.slice(n0).filter((e) => e.type === 'gift').length, day);
      warLines(S.events.slice(n0));
      return r;
    };
    // a raid (war-raid, war-begun), an offer of peace (war-ended) and a wedding (a peace it may bring: war-ended), read as they happen
    const raid = F.raid; if (raid) F.raid = (p, uid, ...rest) => {
      const v = vil(p), w0 = v && (S.wars || []).find((x) => !x.t1 && ((x.a === v.id && x.b === uid) || (x.b === v.id && x.a === uid))), k = w0 ? (w0.a === v.id ? 0 : 1) : 0;
      const o = { warned: !!w0 && w0.seen[k] > 0 && S.t - w0.seen[k] < 12, seenAt: w0 ? w0.seen[k] : 0 }, first = S.next, r = raid(p, uid, ...rest), evs = S.events.filter((e) => e.id >= first);
      for (const e of evs) if (e.type === 'raid') event('war-raid', p, e.text, chkWarRaid(e, o), null);
      warLines(evs); return r;
    };
    const peace = F.peace; if (peace) F.peace = (p, uid, ...rest) => {
      const u = S.villages.find((x) => x.id === uid), carrier = { d: u ? Math.hypot(at(p)[0] - u.sx, at(p)[1] - u.sz) : 1e9, food: !!p.carry && p.carry[1] > 0 }, first = S.next;
      const r = peace(p, uid, ...rest); warLines(S.events.filter((e) => e.id >= first), { carrier }); return r;
    };
    const marry = C.marry; if (marry) C.marry = (...a) => { const first = S.next, r = marry(...a), evs = S.events.filter((e) => e.id >= first); warLines(evs); courtLines(evs); return r; };
    // courtship (build 34): each fond talk counted, the courtship begun, a promise made, ended by blows (the morning round's
    // endings are read with the daily round below)
    const note = C.courtNote; if (note) C.courtNote = (p, q, k, ...rest) => {
      if (k && NOTE_AT[k] != null) { event('court-note', p, `${p.name} and ${q.name}: ${k}`, chkCourtNote(p, q, k), null); if (k === 'k') seeNote(p.id, q.id, 3); else { seeNote(p.id, q.id, NOTE_AT[k]); seeNote(q.id, p.id, NOTE_AT[k]); } }
      return note(p, q, k, ...rest);
    };
    const begin = C.courtBegin; if (begin) C.courtBegin = (p, q, ...rest) => { const could = courtableNow(p, q), first = S.next, r = begin(p, q, ...rest); for (const e of S.events.filter((x) => x.id >= first)) if (e.type === 'court') event('court-begun', p, e.text, chkCourtBegun(e, could), null); return r; };
    const betroth = C.betroth; if (betroth) C.betroth = (p, q, ...rest) => { event('wed-courted', p, `${p.name} and ${q.name} are promised`, chkPromise(p, q), null); return betroth(p, q, ...rest); };
    const blowsC = C.courtBlows; if (blowsC) C.courtBlows = (...a) => { const first = S.next, r = blowsC(...a); courtLines(S.events.filter((e) => e.id >= first)); return r; };
    // a drink, and who of the drinker's household saw it (see water-why)
    for (const k of ['drink', 'fill']) { const f = F[k]; if (f) F[k] = (p, ...rest) => { const t0 = p.drank, r = f(p, ...rest); if (p.drank !== t0) sawDrink(p); return r; }; }
    // (a cup drawn at the water and carried to a bed: what fouled the water where it was drawn, read there as it was drawn,
    // is what its drink is held to, not the water at the bedside)
    const drawW = F.drawFor; if (drawW) F.drawFor = (p, ...rest) => { const r = drawW(p, ...rest); cupAt.set(p.id, C.foulAt(p.x, p.z)); return r; };
    const giveW = F.giveWater; if (giveW) F.giveWater = (p, id, ...rest) => {
      const q = S.people.find((x) => x.id === id && !x.gone), t0 = q && q.drank; cupFor = p.carry && p.carry[4] === 'water' ? { q: id, f: cupAt.get(p.id) || null } : null;
      let r; try { r = giveW(p, id, ...rest); } finally { cupFor = null; }
      if (!p.carry) cupAt.delete(p.id); if (q && q.drank !== t0) sawDrink(q); return r;
    };
    const cooked = F.cooked; if (cooked) F.cooked = (p, ...rest) => { const v = vil(p), before = v ? v.stock.stew : 0, r = cooked(p, ...rest); if (v && v.stock.stew > before) cookedAt.set(v.id, S.t); return r; };
    // (build 54) every wading, counted here apart from the sim's own record: by the ford whose count it raised
    const waded = C.waded; if (waded) C.waded = (p, ...rest) => { const F0 = S.fords || [], before = F0.map((f) => f.n), r = waded(p, ...rest), F1 = S.fords || [];
      for (let i = 0; i < F1.length; i++) if (i >= before.length || F1[i].n !== before[i]) { const k = wades54.get(F1[i].id) || []; k.push([S.t, S.weather.temp < 8 || S.weather.kind !== 'clear' ? 1 : 0, S.next]); wades54.set(F1[i].id, k); }
      return r; };
    const give = F.give; if (give) F.give = (p, ...rest) => { if (p.carry && p.carry[0] === 'body') { shown('body-store'); bad('body-store', p, p.say || '(put down)', `${p.name} put the body of ${C.anyone(p.carry[2])?.name ?? 'someone'} down at the store`, 'put-down-at-the-store'); } return give(p, ...rest); };
    // the day's round (05:00): incidents name witnesses; who was awake, and where, just before it
    const brawl = C.brawl; if (brawl) C.brawl = (p, q, ...rest) => { blows.set(pairOf(p, q), S.ms); return brawl(p, q, ...rest); };      // (a talk that came to blows: see blows-said)
    // (build 39) the hand: a lightning act read as it falls, against the tallest thing where it was called, measured here
    // before the act (from the checker's own table); a storm gathered by pointing, against the measure as the hour began
    if (C.HAND) {
      const TALL = { hut: 3.2, store: 2.4, pen: 1.1, oven: 1.6, well: 1.4, shrine: 2.6, monument: 3.4, loom: 2.6, tower: 6, tent: 1.9 };
      const tallAt = (x, z) => { const all = []; for (const t of S.trees) if (!t.stump && !t.gone && Math.hypot(t.x - x, t.z - z) < 3) all.push({ ref: `t${t.id}`, h: (t.age < 10 ? 0.9 : t.age < 30 ? 2.2 : 4.2) * (t.dead ? 0.85 : 1), word: t.kind ? 'oak' : 'pine' }); for (const b of S.buildings) { const h = TALL[b.kind]; if (!h) continue; const dx = x - Math.max(b.x, Math.min(b.x + b.w, x)), dz = z - Math.max(b.z, Math.min(b.z + b.d, z)); if (Math.hypot(dx, dz) < 3) all.push({ ref: `b${b.id}`, h: h * (0.4 + 0.6 * Math.min(1, b.prog)), word: b.kind === 'monument' ? 'a standing stone' : b.kind === 'tent' ? 'a tent' : 'the roof of' }); } for (const q of S.people) if (!q.in && !q.gone && !(q.io && q.io[1] > 0) && dist(at(q), [x, z]) < 1.5) all.push({ ref: `p${q.id}`, h: q.age < 12 ? 1.2 : 1.7, word: q.name }); return all; };
      const struck = (first, all) => { for (const ev of S.events.filter((e) => e.id >= first && e.type === 'omen' && e.d && 'struck' in e.d)) event('god-tallest', CHRON, ev.text, struckRes(ev, all), null); };
      const god = C.god; C.god = (kind, x, z, ...more) => { const first = S.next, all = kind === 'lightning' ? tallAt(Math.max(box67(S)[0] + 2, Math.min(box67(S)[0] + box67(S)[2] - 3, x)), Math.max(box67(S)[1] + 2, Math.min(box67(S)[1] + box67(S)[3] - 3, z))) : null, r = god(kind, x, z, ...more); if (all) struck(first, all); return r; };
      const due = C.handDue; C.handDue = (...a) => { const q = S.hand?.lightning?.q?.[0], first = S.next, all = q ? tallAt(q[0], q[1]) : null, r = due(...a); if (all) struck(first, all); return r; };
      const hourly = C.handHourly; C.handHourly = (...a) => { const m = C.handNow('lightning')?.m ?? 0, calm = C.handNow('lightning')?.calm, was = S.weather.kind, first = S.next, r = hourly(...a);
        for (const ev of S.events.filter((e) => e.id >= first && e.type === 'storm' && /^A storm gathered over /.test(e.text))) event('storm-gathered', { name: '(chronicle)', family: '', age: 30, id: 0 }, ev.text, m < C.HAND.lightning[2] ? ['too-little', `the measure was ${m.toFixed(2)}`] : was === 'storm' ? ['storm-already', 'the sky was a storm already'] : calm > S.t ? ['calmed', `the sky was calmed until ${hm41(calm)}`] : null, null);
        return r; };
      // (build 40) the gifts: a household's welcome and a good year's food, read against each village's store just before
      const roomsOf = (v) => S.buildings.filter((b) => b.v === v.id && b.prog >= 1 && BUILD[b.kind]?.home).map((b) => [b.id, BUILD[b.kind].cap - S.people.filter((p) => p.home === b.id && !p.gone).length]);
      const vills = () => new Map(S.villages.map((v) => { const rooms = roomsOf(v); return [v.id, { id: v.id, name: v.name, x: v.x, z: v.z, pop: v.pop, food: C.foodOf(v), eaters: C.eaters(v), days: C.foodDays(v), rooms, room: rooms.reduce((m, r) => Math.max(m, r[1]), 0) }]; }));
      const gifts = (first, before, hv, spot) => { for (const ev of S.events.filter((e) => e.id >= first)) {
        if ((ev.type === 'stranger' || ev.type === 'refused') && ev.d && ev.d.asked != null) event('household-store', CHRON, ev.text, householdRes(ev, before, hv), null);
        else if (ev.type === 'plenty') event('bounty-fed', CHRON, ev.text, plentyRes(ev, before, spot, C.foodDays(S.villages.find((v) => v.id === ev.v))), null); } };
      if (C.harvestIn) {
        const god2 = C.god; C.god = (kind, x, z, ...more) => { const first = S.next, b = vills(), hv = C.harvestIn(), r = god2(kind, x, z, ...more); gifts(first, b, hv, [Math.max(box67(S)[0] + 2, Math.min(box67(S)[0] + box67(S)[2] - 3, x)), Math.max(box67(S)[1] + 2, Math.min(box67(S)[1] + box67(S)[3] - 3, z))]); return r; };
        const due2 = C.handDue; C.handDue = (...a) => { const q = S.hand?.bounty?.q?.[0], first = S.next, b = vills(), hv = C.harvestIn(), r = due2(...a); gifts(first, b, hv, q || [0, 0]); return r; };
        // a called pack's lines, at the hour's round, against the packs and the deer as the round began
        const hr = C.hourly; C.hourly = (...a) => {
          const first = S.next, packs = new Map(S.packs.filter((pk) => pk.sent).map((pk) => [pk.id, { ...pk }])), deer = S.animals.filter((x) => x.type === 'deer' && !x.gone).map((x) => { const p = w.pos(x, [0, 0, -1]); return { id: x.id, x: p[0], z: p[1] }; });
          const r = hr(...a);
          for (const ev of S.events.filter((e) => e.id >= first && e.type === 'wolves' && e.d && e.d.pack != null)) {
            const pk = packs.get(ev.d.pack) || S.packs.find((x) => x.id === ev.d.pack), near = pk ? deer.filter((x) => Math.hypot(x.x - pk.x, x.z - pk.z) < 60).length : 0;
            const gone = pk && deer.some((x) => Math.hypot(x.x - pk.x, x.z - pk.z) < 18 && !S.animals.some((y) => y.id === x.id && !y.gone));
            event('wolves-hills', CHRON, ev.text, hillsRes(ev, pk, near, gone), null);
          }
          return r; };
        // sky-iron: carried to the smithy or the fire, worked into tools or a blade
        const tw = (name) => { const f = F[name]; if (f) F[name] = (p, ...a) => { const v = vil(p), tools = v ? v.stock.tools : 0, first = S.next, r = f(p, ...a);
          for (const ev of S.events.filter((e) => e.id >= first && e.type === 'skyiron')) { const u = S.villages.find((x) => x.id === ev.v), smithy = u && S.buildings.some((b) => b.v === u.id && b.kind === 'smithy' && b.prog >= 1), n = sayN(ev.text, / into (\S+) tools/), bl = ev.text.match(/named it (\S+)\.$/);
            event('skyiron-said', p, ev.text, / carried the sky-iron to the smithy/.test(ev.text) && !smithy ? ['no-smithy', `${u?.name} has no smithy`] : / carried the sky-iron to the fire/.test(ev.text) && smithy ? ['has-smithy', `${u?.name} has a smithy`]
              : n >= 0 && Math.abs(u.stock.tools - tools - n) > 1e-6 ? ['tools', `the store gained ${(u.stock.tools - tools).toFixed(2)} tools`] : bl && p.blade !== bl[1] ? ['blade', `${p.name}'s blade is ${p.blade}`] : null, null); }
          return r; }; };
        tw('starin'); tw('starwork');
      }
    }
    // (build 41) in out of the storm: who was out of doors and awake as each was sent in, and where it was seen; each bolt
    // called down, against who was under a roof as it fell; the households it struck, tallied here; the shelter's end
    if (C.shelter) {
      const shelter = C.shelter; C.shelter = (how, x, z, ev, vs) => {
        for (const p of S.people) if (!p.gone && vs.includes(p.village) && !(p.shel && p.shel[1] === ev && p.shel[2] === how)) shelSeen.set(`${p.id}:${ev}:${how}`, { out: !p.in && !(p.io && p.io[1] > 0) && !p.asleep, storm: S.weather.kind === 'storm', x, z });
        return shelter(how, x, z, ev, vs); };
      const bolt = (call) => {
        const first = S.next, inside = new Map(); for (const p of S.people) if (!p.gone && (p.in || (p.io && p.io[1] > 0))) inside.set(p.id, { b: p.in || p.io[0], n: p.wounds ? p.wounds.length : 0 });
        const r = call();
        for (const ev of S.events.filter((e) => e.id >= first && e.type === 'omen' && e.d && 'struck' in e.d)) {
          const ref = ev.d.struck || '', id = +ref.slice(1), hurt = [...inside.keys()].map((k) => C.anyone(k)).filter((p) => p && (p.wounds || []).some((x) => x.ev === ev.id) || (ref === `p${p?.id}`));
          event('struck-indoors', CHRON, ev.text, hurt.length ? ['struck-under-a-roof', `${hurt.map((p) => p.name).join(', ')} under a roof as it fell`] : null, null);
          if (ref[0] === 'b') { const b = S.buildings.find((x) => x.id === id), lit = b && litB(b); if (lit) for (const [k, o] of inside) if (o.b === id) { const p = C.living(k); if (!p) continue; roofWho.set(k, ev.t); if (!p.task || p.task.k !== 'flee') event('struck-indoors', p, ev.text, ['stayed-under', `${p.name} stayed under the burning roof (${p.task ? p.task.k : 'idle'})`], null); } }
          const hs = new Set(); if (ref[0] === 'p') { const q = C.anyone(id); if (q) hs.add(q.hh || q.id); } else if (ref[0] === 'b') for (const q of S.people) if (!q.gone && q.home === id && q.age >= ADULT) hs.add(q.hh || q.id);
          for (const h of hs) { const L = (strikes41.get(h) || []).filter((x) => ev.t - x[0] < YEAR_H / 4); L.push([ev.t, ref]); strikes41.set(h, L); }
        }
        for (const ev of S.events.filter((e) => e.id >= first && e.type === 'moved')) { event('moved-away', CHRON, ev.text, movedRes(ev), null); strikes41.delete(ev.d.hh); }
        return r; };
      const god3 = C.god; C.god = (...a) => bolt(() => god3(...a));
      const due3 = C.handDue; if (due3) C.handDue = (...a) => bolt(() => due3(...a));
      const sky = C.skyWatch; C.skyWatch = (...a) => {
        const was = S.shel ? { storm: !!S.shel.storm || S.weather.kind === 'storm', n: shelInSeen.size } : null, first = S.next, r = sky(...a);
        for (const ev of S.events.filter((e) => e.id >= first && e.type === 'sheltered')) {
          const n = sayN(ev.text, /\. (\S+) had gone in/);
          event('storm-passed', CHRON, ev.text, !was ? ['no-shelter', 'no shelter was on'] : S.shel ? ['still-on', 'the shelter is still on'] : S.weather.kind === 'storm' ? ['storm', 'it is storming'] : /^The storm passed/.test(ev.text) !== was.storm ? ['storm-or-not', was.storm ? 'a storm was on' : 'no storm was on while they were in'] : n < was.n ? ['fewer', `${was.n} were seen in under a roof`] : null, null);
        }
        if (!S.shel) shelInSeen.clear();
        return r; };
    }
    // (build 42) the blessings: as the world stood just before each press was answered (the storm, the lightning's measure,
    // who was in out of it; the harm coming to each village; who was awake and out of doors, and where), and each blessing's
    // line in the Chronicle read against it
    if (C.calmAt) {
      const pre = () => {
        calmPre42.storm = S.weather.kind === 'storm'; const l = w.hand().lightning; calmPre42.m = l ? l.m : 0; calmPre42.calm = l ? l.calm : null; calmPre42.at = S.t;
        calmPre42.shel = new Set(S.people.filter((p) => !p.gone && p.shel && !p.asleep && p.task && p.task.k === 'shelter').map((p) => p.id));
        const hz = new Map(); for (const v of S.villages) if (v.pop > 0) hz.set(v.id, harm42(v));
        for (const p of S.people) if (!p.gone) { const a = at(p); warnSeen42.set(`${p.id}:${S.t}`, { out: !p.in && !(p.io && p.io[1] > 0) && !p.asleep, x: a[0], z: a[1] }); }
        return { hz, first: S.next };
      };
      const post = (o) => {
        for (const ev of S.events.filter((e) => e.id >= o.first)) {
          if (ev.type === 'calm') event('calm-said', CHRON, ev.text, calmRes(ev, calmPre42, S.people.filter((p) => !p.gone && p.task && p.task.k === 'calmed' && calmPre42.shel.has(p.id)).length), null);
          if (ev.type === 'warned') event('warn-said', CHRON, ev.text, warnRes(ev, o.hz.has(ev.v) ? o.hz.get(ev.v) : undefined), null);
          if (ev.type === 'eased') event('heal-said', CHRON, ev.text, healRes(ev), null);
        }
        for (const k of warnSeen42.keys()) if (+k.split(':')[1] < S.t - 48) warnSeen42.delete(k);
      };
      const god4 = C.god; C.god = (...a) => { const o = pre(), r = god4(...a); post(o); return r; };
      const due4 = C.handDue; if (due4) C.handDue = (...a) => { if (!S.hand) return due4(...a); const o = pre(), r = due4(...a); post(o); return r; };
    }
    // (build 58) a hand to the work: each task hastened and each blessing read against the world just before the press,
    // and each blessing's end as it comes; the blessings seen begun are kept (bless56) for bless-work at the looks
    if (C.hastenAt) {
      const pre = (a) => {
        const o = { first: S.next, ms: S.ms, k: a[0], x: a[1], z: a[2], tasks: new Map(), stock: JSON.stringify(S.villages.map((v) => v.stock)), builds: JSON.stringify(S.buildings.map((b) => [b.id, b.work, b.step, b.prog, b.got])), bless: new Map(S.villages.map((v) => [v.id, v.bless ? { ...v.bless } : null])) };
        if (a[0] === 'hasten') for (const p of S.people) if (!p.gone && p.task) o.tasks.set(p.id, { task: p.task, i: p.task.i, t1: p.task.t1, steps: p.task.steps.map((x) => x.slice()), hx: p.task.hx, left: C.workLeft(p), asleep: p.asleep, carry: JSON.stringify(p.carry ?? null) });
        return o;
      };
      const post = (o) => {
        for (const ev of S.events.filter((e) => e.id >= o.first)) {
          if (ev.type === 'hastened') event('hasten-said', CHRON, ev.text, hastenRes56(ev, o), null);
          if (ev.type === 'blessed') { event('bless-said', CHRON, ev.text, blessRes56(ev, o), null); const v = S.villages.find((u) => u.id === ev.v); if (v && v.bless) { const L = bless56.get(v.id) || []; L.push([v.bless.from, v.bless.until]); bless56.set(v.id, L); } }
          if (ev.type === 'blessend') event('bless-ended', CHRON, ev.text, blessEndRes56(ev, o), null);
          if (ev.type === 'omen' && / sky tore open/.test(ev.text)) { const c = w.sun(), want = c.dark ? 'night' : c.h < 12 ? 'morning' : c.h < 18 ? 'afternoon' : 'evening', got = (ev.text.match(/^The (\S+) sky tore open/) || [])[1]; event('star-sky', CHRON, ev.text, got === want ? null : ['not-the-hour', `at ${clock(S.t)} (sunrise ${clock(c.up)}, sunset ${clock(c.down)}) it is the ${want} sky`], null); }
        }
      };
      const god5 = C.god; C.god = (...a) => { const o = pre(a), r = god5(...a); post(o); return r; };
      const due5 = C.handDue; if (due5) C.handDue = (...a) => { const o = pre([]), r = due5(...a); post(o); return r; };
    }
    // (build 58) a site given up, and its falling in: each line read against the world just before, and against the
    // checker's own count of every load and every hour of work on every site (FX.deliver, FX.build), not the sim's b.last
    if (C.giveUp) {
      const seen = (b) => { if (!touch.has(b.id)) touch.set(b.id, b.last ?? S.t); };      // (a site already there when the watch began: its own b.last, which the checker cannot see behind)
      for (const b of S.buildings) if (b.prog < 1) seen(b);
      for (const k of ['deliver', 'build']) { const f = C.FX[k]; C.FX[k] = (p, id, ...a) => { const b = id ? S.buildings.find((x) => x.id === id) : null, g0 = b && JSON.stringify(b.got), w0 = b && b.work, s0 = b && b.step, r = f(p, id, ...a); if (b && (JSON.stringify(b.got) !== g0 || b.work !== w0 || b.step !== s0)) touch.set(b.id, S.t); return r; }; }
      const need = (b, i) => { const o = {}, st = stepsOf(b); for (let s = 0; s <= i; s++) for (const k in st[s][2]) o[k] = (o[k] || 0) + st[s][2][k]; return o; };
      const loose = (b, r) => Math.max(0, (b.got[r] || 0) - (b.step > 0 ? need(b, b.step - 1)[r] || 0 : 0));
      const cnt = (n) => (Number.isFinite(n) ? NUM(n) : n);
      const giveUp = C.giveUp; C.giveUp = (v, b) => {
        const first = S.next, t0 = touch.get(b.id) ?? b.t, step = b.step, st = { ...v.stock }, keep = v.has.hearth ? 2 + (v.gather && v.gather.until > S.t ? 1 : 0) : 0, got = { ...b.got }, pop = v.pop, nd0 = need(b, step), hh0 = b.common && b.common.hh ? b.common.hh.slice() : null, sh0 = b.common && b.common.shares ? { ...b.common.shares } : {};
        const r = giveUp(v, b), ev = S.events.find((e) => e.id >= first && e.type === 'giveup');
        if (!ev) return r;
        const n = stepsOf(b).length, m = ev.text.match(/^(.+?) gave up on (.+?)(?: with (\S+) of its (\S+) steps done| before it was begun): (.+)\.$/), days = Math.floor((S.t - t0) / 24);
        let res = null;
        if (!m) res = ['words', ev.text];
        else if (m[1] !== v.name) res = ['village', v.name];
        else if (step ? m[3] !== cnt(step) || m[4] !== cnt(n) : m[3]) res = ['steps', `${step} of ${n} done`];
        else {
          const why = m[5], nd = nd0, short = Object.keys(nd).map((k) => [k, nd[k] - (got[k] || 0)]).filter((x) => x[1] > 0).sort((a, c) => c[1] - a[1] || (a[0] < c[0] ? -1 : 1));
          // (build 72: a work waiting on its households' shares: none came, or whose never came and how many had)
          const ms = why.match(/^no household's share came for (\S+) days(?:: .+)?$/), mn = why.match(/^(.+?) never came in (\S+) days, though (\S+) of (\S+) households had given(?:: .+)?$/);
          const mm = why.match(/^no (\w+) came for (\d+) days, and (.+)$/), mw = why.match(/^nobody worked on it for (\d+) days$/), said = mm ? +mm[2] : mw ? +mw[1] : null;
          if (said != null && (said < 30 || said > days)) res = ['days', `${days} days since its last load or hour of work (the checker's count)`];
          else if (!pop) res = why === `nobody was left in ${v.name} to build it` ? null : ['empty', `${v.name} had nobody`];
          else if (short.length && short[0][0] === 'share' && hh0) {
            const miss = hh0.filter((hh) => !sh0[hh]), given = hh0.length - miss.length, dn = ms ? ms[1] : mn ? mn[2] : null;
            if (!ms && !mn) res = ['form', why];
            else if (dn !== cnt(30) && !(days >= 30 && dn === cnt(days))) res = ['days', `${days} days since its last load or hour of work (the checker's count); said ${dn}`];
            else if (days < 30) res = ['days', `${days} days since its last load or hour of work (the checker's count)`];
            else if (ms) res = given > 0 ? ['some-gave', `${given} of ${hh0.length} households had given`] : null;
            else res = mn[3] !== cnt(given) || mn[4] !== cnt(hh0.length) ? ['given', `${given} of ${hh0.length} households had given`] : !miss.length ? ['none-missing', 'every household had given'] : miss.length === 1 ? (/ share$/.test(mn[1]) ? null : ['whose', mn[1]]) : mn[1] === `the shares of ${cnt(miss.length)} households` ? null : ['whose', `${miss.length} households had not given`];
          } else if (short.length) {
            const [rk, want] = short[0], spare = Math.max(0, Math.floor((st[rk] || 0) - (rk === 'wood' ? keep : 0)));
            const tail = spare < 1 ? `${v.name} had none to spare` : spare < want ? `${v.name} had only ${cnt(spare)} to spare of the ${cnt(want)} it wanted` : `nobody carried the ${cnt(want)} it wanted, though ${v.name} had ${cnt(spare)} to spare`;
            res = !mm ? ['form', why] : mm[1] !== rk ? ['wants', `it waits most on ${rk} (${want})`] : mm[3] !== tail ? ['spare', tail] : null;
          } else res = mw ? null : ['wants', 'it waited on nothing: only on work'];
        }
        event('abandon-why', CHRON, ev.text, res, null);
        return r;
      };
      const decay = C.siteDecay; C.siteDecay = (v, b) => {
        const first = S.next, step = b.step, g = b.gave, next = g && g.next, n = stepsOf(b).length;
        const r = decay(v, b), ev = S.events.find((e) => e.id >= first && e.type === 'decay');
        if (!ev) return r;
        let res = null;
        if (!g) res = ['not-given-up', 'the site was never given up'];
        else if (next != null && S.t < next - 1e-6) res = ['too-soon', `not due until day ${Math.floor(next / 24)}`];
        else if (step === 0) res = !/is gone; the ground is bare again/.test(ev.text) ? ['words', ev.text] : S.buildings.includes(b) ? ['still-there', 'the site is still on the map'] : null;
        else {
          const m = ev.text.match(/what was done of "(.+?)" fell in(?:; (\S+) of its (\S+) steps? still stands?|: nothing of it stands now)(?:\. (.+) lie loose for the taking)?\.$/);
          const lo = ['stone', 'wood', 'thatch'].map((k) => [k, Math.floor(loose(b, k))]).filter((x) => x[1] >= 1).map(([k, x]) => `${cnt(x)} ${k}`).join(' and ');
          res = !m ? ['words', ev.text] : b.step !== step - 1 ? ['steps', `${b.step} stand`] : m[1] !== stepsOf(b)[step - 1][0] ? ['step', stepsOf(b)[step - 1][0]] : (b.step ? m[2] !== cnt(b.step) || m[3] !== cnt(n) : m[2]) ? ['stand', `${b.step} of ${n}`] : (m[4] || '') !== lo ? ['loose', lo || 'nothing'] : null;
        }
        event('decay', CHRON, ev.text, res, null);
        return r;
      };
    }
    // a year sealed (build 48): its record read against its lines as it is made, before they leave
    if (C.story && C.story.annal) { const annal = C.story.annal; C.story.annal = (y, before, ...rest) => { const r = annal(y, before, ...rest); annalLines(r, yearOf47(y), before || []); return r; }; }
    const daily = C.daily; if (daily) C.daily = (...a) => {
      const before = whoWasAbout(), first = S.next;
      const r = daily(...a);
      const evs = S.events.filter((ev) => ev.id >= first);
      incident(evs, before); if (ILL) ended(evs); warLines(evs); courtLines(evs);
      return r;
    };
    // a falling star's finder, named in the chronicle when they get there (FX.star: a moment of its own, outside the day's
    // round), read at that instant against who was about when it fell
    // (build 57) a fallen star dug out in steps: when each stage of the work began (by whom), and what it came to

    const sdig = F.stardig; if (sdig) F.stardig = (p, id, stage, ...rest) => { const r = sdig(p, id, stage, ...rest); if (r !== false) begun57.set(`${id}:${stage}`, [p.id, S.t, C.blessedNow ? C.blessedNow(p) : false]); return r; };
    const sdug = F.stardug; if (sdug) F.stardug = (p, id, level, ...rest) => { const b = begun57.get(`${id}:${level - 1}`), k = p.task && p.task.hx ? p.task.hx[2] : 1,
      // (build 58: work begun in a blessed village takes its time / BLESS_K, and a task hastened does what was left of its
      // labour in the share of the time its record says, t.hx[2], half at the least)
      need = (level === 1 ? C.STAR.dig : C.STAR.loose) / (b && b[2] ? C.BLESS_K : 1) * k / 3600, n = S.nodes.find((o) => o.id === id); let res = null;
      if (!n) res = ['gone', 'the lump is not where it fell'];
      else if (!b || b[0] !== p.id) res = ['not-begun', `${p.name} did not begin that stage of the digging`];
      else if (S.t - b[1] < need * 0.9) res = ['quick', `that stage took ${(S.t - b[1]).toFixed(2)} h of the ${need.toFixed(2)} its work wants`];
      event('star-dig', p, `${p.name}: stage ${level} of the sky-iron dug`, res, null); return sdug(p, id, level, ...rest); };
    const slift = F.starlift; if (slift) F.starlift = (p, id, ...rest) => { const n = S.nodes.find((o) => o.id === id && o.star), dug = n ? n.dug || 0 : -1, r = slift(p, id, ...rest), still = S.nodes.some((o) => o.id === id); let res = null;
      if (r !== false && (dug < 2 || still || p.age < ADULT || !p.carry || p.carry[0] !== 'star')) res = ['lift', `lifted with the digging at ${dug}, ${still ? 'still on the ground' : 'gone from the ground'}, by one aged ${Math.floor(p.age)}`];
      if (r === false && n && dug >= 2) res = ['not-lifted', 'it was loose and was not lifted'];
      event('star-dig', p, `${p.name} lifted the sky-iron`, res, null); return r; };
    const star = F.star; if (star) F.star = (p, ...rest) => { const first = S.next, r = star(p, ...rest); for (let i = S.events.length - 1; i >= 0 && S.events[i].id >= first; i--) followUp(S.events[i]); return r; };
  } };
  wrap67();
  // (who was awake, and where, just before the day's round; and one incident's witness read against it: kept apart from the
  // wrapper so the selftest can try them on incidents it stages)
  function whoWasAbout() { return new Map(S.people.filter((q) => !q.gone).map((q) => [q.id, { asleep: q.asleep, in: q.in, at: at(q) }])); }
  // The entries an incident wrote (the day's round, or one staged), read now; a star that fell with nobody named yet is kept
  // with who was about as it fell, for its finder's entry when they get there (followUp; the last few stars only)
  const fell = new Map();
  function incident(evs, before) {
    for (const ev of evs) {
      if (ev.who && ev.who.length) witness(ev, before);
      else if (ev.type === 'starfall') { fell.set(ev.id, before); if (fell.size > 12) fell.delete(fell.keys().next().value); }
    }
  }
  // (an entry that follows from a star kept above; one whose star fell before the checker was watching is read for where the
  // finder is as it is written, with no "who was about" to read the rest against)
  function followUp(ev) {
    if (ev.type !== 'starfall' || !ev.who || !ev.who.length) return;
    const id = ev.because.find((b) => fell.has(b)); witness(ev, id != null ? fell.get(id) : null);
  }
  function witness(ev, before) {
    let wid = 0, place = null, reach = 0;
    if (ev.type === 'starfall' && ev.who.length) { wid = ev.who[0]; place = [ev.x + 0.5, ev.z + 0.5]; reach = 60; }
    else if (ev.type === 'trader' && ev.who.length) { wid = ev.who[0]; place = S.cart ? [S.cart.x, S.cart.z] : null; reach = 15; }
    else if (ev.type === 'theft' && ev.who.length > 1) { const v = S.villages.find((u) => u.id === ev.v); wid = ev.who[1]; place = v ? [v.sx, v.sz] : null; reach = 30; }
    if (!wid || !place) return undefined;
    const b = before ? before.get(wid) : null, q = C.anyone(wid), nm = q ? q.name : '#' + wid, d = b ? Math.hypot(b.at[0] - place[0], b.at[1] - place[1]) : 1e9;
    let res = null;
    if (before && !b) res = ['not-there', `${nm} was not about`];
    else if (ev.type === 'starfall') {
      // (a star is seen to fall from 30 m by one awake and out of doors; its crash wakes a sleeper, or brings one out of doors, from 60 m)
      const r = b && !b.asleep && !b.in ? 30 : reach;
      if (b && d > r) res = ['too-far', `${nm} was ${f1(d)} m away${b.asleep ? ', asleep' : b.in ? ', indoors' : ', awake and out of doors'}`];
      else if (/first to reach (?:it|the star)\b/.test(ev.text) && q && !q.gone && dist(q, place) > 3) res = ['said-before-reaching', `"first to reach the star" written ${f1(dist(q, place))} m from it${b ? `; ${nm} was ${b.asleep ? 'asleep' : b.in ? 'indoors' : 'awake'} as it fell` : ''}`];
    }
    else if (!b) return undefined;
    else if (b.asleep || b.in || d > reach) res = [b.asleep ? 'asleep' : b.in ? 'indoors' : 'too-far', `${nm} was ${b.asleep ? 'asleep' : b.in ? 'indoors' : 'awake'}, ${f1(d)} m away, at ${clock(S.t)}`];
    event('witness-awake', q && !q.gone ? q : { name: nm, family: '', age: 30, id: wid }, ev.text.length > 140 ? ev.text.slice(0, 137) + '...' : ev.text, res, null);
    return res;
  }
  const hookedP = new WeakSet(), arguedSeen = new Set(), argueds = []; let arguedAt = 0, arguedOf = null, arguedId = -Infinity;
  // (build 39) the hand's rules, judged: a lightning line against what stood where it was called (all: [{ref, h, word}],
  // measured before the bolt); an omen's argument as told at `now`
  const CHRON = { name: '(chronicle)', family: '', age: 30, id: 0 };
  // (build 50) a taboo's line as told: who it says died there, against the tale's truth
  function tabooRes(e, told) {
    const t = S.tales.find((x) => x.id === e.d.tale), truth = t && t.truth ? t.truth.name : null; if (!truth) return null;
    const m = /^Since (.+) died there, /.exec(told), m2 = /They tell that (.+) died there; it was (.+)\.$/.exec(told);
    if (m) return m[1] === truth ? null : ['not-who-died', `says ${m[1]} died there; it was ${truth}`];
    if (m2) return m2[2] === truth && m2[1] !== truth ? null : ['not-who-died', `says it was ${m2[2]}; it was ${truth}`];
    return ['unread', 'the line was not read'];
  }
  function struckRes(ev, all) {
    const top = all.reduce((m, o) => Math.max(m, o.h), 0), it = all.find((o) => o.ref === ev.d.struck);
    return !ev.d.struck ? (all.length ? ['not-tallest', `the open ground, with ${all.map((o) => `${o.ref} ${o.h}`).join(', ')} there`] : !/the open ground/.test(ev.text) ? ['misnamed', 'nothing stood there'] : null)
      : !it ? ['not-there', `${ev.d.struck} was not within reach of where it was called`] : it.h < top - 1e-9 ? ['not-tallest', `${ev.d.struck} (${it.h} m) under ${all.filter((o) => o.h > it.h).map((o) => `${o.ref} ${o.h}`).join(', ')}`]
        : !ev.text.includes(it.word) ? ['misnamed', `the line names it otherwise: ${it.word}`] : null;
  }
  function arguedRes(e, told, now) {
    const h = e.t % 24, end = e.t - h + (h >= 22 ? 24 : 0) + 22;
    return / argued all evening /.test(told) ? (!(h >= 18 && h < 22) ? ['not-evening', `the omen came at ${clock(e.t)}`] : now < end ? ['before-it-ended', `told at ${clock(now)}, the evening ends at 22:00`] : null)
      : /^(That|The next) evening /.test(told) ? (now < end ? ['before-it-came', `told at ${clock(now)} of the evening that ends ${clock(end)} on day ${Math.floor(end / 24)}`] : /^The next /.test(told) !== (h >= 22) ? ['wrong-evening', `the omen came at ${clock(e.t)}`] : null)
        : /arguing over what it meant\.$/.test(told) ? null : ['unknown-form', told];
  }
  // (build 40) the gifts' lines judged against what was so as they were written (before: each village's store, eaters and
  // place just before the act; hv: the days to the harvest then; spot: where the press was pointed)
  const lastsOf = (x, d) => (x.food + d.corn) / ((x.eaters + d.n) * 3.05), sayN = (text, re) => { const m = text.match(re); return m ? wordNum(m[1]) : -1; };
  function householdRes(ev, before, hv) {
    const d = ev.d, b = before.get(d.asked); if (!b) return ['no-village', `village #${d.asked} was not there`];
    const need = Math.max(45, hv + 14), D = lastsOf(b, d), roofed = (x) => !d.cold || (x.room || 0) >= d.n, ok = D >= need && roofed(b);
    if (d.roof && !(before.get(d.to)?.rooms || []).some((r) => r[0] === d.roof && r[1] >= d.n)) return ['no-room', `home #${d.roof} had no room for ${d.n}`];
    if (/no home there has room for them/.test(ev.text) && (b.room || 0) >= d.n) return ['had-room', `${b.name} had a home with room for ${b.room}`];
    if (d.harvest !== hv) return ['wrong-harvest', `the harvest was ${hv} days off, not ${d.harvest}`];
    if (Math.round(D) !== d.days || sayN(ev.text, / (?:would|will) last (\S+) days/) !== d.days) return ['wrong-days', `the store with them would have lasted ${D.toFixed(1)} days; the line says ${d.days}`];
    const able = [...before.values()].filter((x) => x.id !== d.asked && x.pop > 0 && Math.hypot(x.x - b.x, x.z - b.z) < 90 && lastsOf(x, d) >= need && roofed(x)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
    if (ev.type === 'stranger' && d.to === d.asked) return ok ? null : ['taken-short', `${b.name} took them in on ${D.toFixed(1)} days, with ${need} wanted${roofed(b) ? '' : ', and no roof, the winter coming'}`];
    if (ok) return ['sent-with-enough', `${b.name}'s store would have lasted ${D.toFixed(1)} days, ${need} wanted`];
    if (ev.type === 'refused') return able.length ? ['someone-could', `${able[0].name} could have taken them in`] : null;
    return able[0]?.id !== d.to ? ['not-nearest-able', `sent to #${d.to}; the nearest able was ${able[0]?.name ?? 'none'}`] : Math.round(lastsOf(able[0], d)) !== d.at ? ['wrong-days-there', `${able[0].name}'s would have lasted ${lastsOf(able[0], d).toFixed(1)}`] : null;
  }
  function plentyRes(ev, before, spot, after) {
    const b = before.get(ev.v), d = ev.d; if (!b) return ['no-village', `#${ev.v}`];
    const short = [...before.values()].filter((x) => x.pop > 0 && Math.hypot(x.x - spot[0], x.z - spot[1]) < 60 && x.days < 20), top = short.sort((p, q) => (p.days * 4 + Math.hypot(p.x - spot[0], p.z - spot[1]) / 15) - (q.days * 4 + Math.hypot(q.x - spot[0], q.z - spot[1]) / 15))[0];
    if (!top || top.id !== ev.v) return ['not-the-hungriest', `the hungriest within 60 m was ${top ? top.name : 'none'}`];
    if (Math.round(b.days) !== d.d0 || sayN(ev.text, /; it held (\S+)\./) !== d.d0) return ['wrong-before', `it held ${b.days.toFixed(1)} days`];
    if (Math.round(after) !== d.d1 || sayN(ev.text, /store holds (\S+) days/) !== d.d1) return ['wrong-after', `it holds ${after.toFixed(1)} days`];
    return null;
  }
  function hillsRes(ev, pk, deerNear, deerGone) {
    if (!pk) return ['no-pack', 'no such pack'];
    const lean = S.t - (pk.fed ?? pk.t0);
    if (/set off back to the hills: there was nothing left here to hunt/.test(ev.text)) return lean < 24 ? ['not-lean', `a kill ${lean.toFixed(1)} h before`] : deerNear ? ['deer-near', `${deerNear} deer within 60 m`] : null;
    if (/set off back to the hills: a night's raiding/.test(ev.text)) return (pk.raids || 0) < 1 ? ['raids', 'no night\'s raiding'] : null;
    if (/set off back to the hills: they had hunted here five days/.test(ev.text)) return S.t - pk.t0 < 120 ? ['days', `${((S.t - pk.t0) / 24).toFixed(1)} days`] : null;
    if (/pulled down /.test(ev.text)) return deerGone ? null : ['no-deer-gone', 'no deer near the pack was taken'];
    if (/starved/.test(ev.text)) { const n = sayN(ev.text, /: (\S+) hours without a kill/); return n !== Math.floor(lean) ? ['wrong-hours', `${lean.toFixed(1)} h since its last kill`] : null; }
    if (/^The last of the called wolves/.test(ev.text)) return null;
    return ['unknown-form', ev.text];
  }
  function hook(p) {
    if (hookedP.has(p)) return; hookedP.add(p);
    Object.defineProperty(p.mind, 'push', { value: function (e) { const r = Array.prototype.push.call(this, e); try { onNote(p, e); } catch (err) { run.errors.push(err.stack); } return r; }, enumerable: false, writable: true, configurable: true });
    let why = p.why;
    Object.defineProperty(p, 'why', { get() { return why; }, set(x) { why = x; try { onWhy(p, x); } catch (err) { run.errors.push(err.stack); } }, enumerable: true, configurable: true });
    // a sighting of the store: the person's own look (made this instant, or marked as theirs), or something told in talk
    let seen = p.seen;
    Object.defineProperty(p, 'seen', { get() { return seen; }, set(x) { seen = x; if (x && typeof x === 'object') seenSrc.set(x, x.t < -1e8 ? 'never' : x.by != null ? (x.by === p.id ? 'own' : 'told') : x.t === S.t ? 'own' : 'told'); }, enumerable: true, configurable: true });
  }

  // ---- a look at everyone ----
  // (build 41) while a shelter is on: who is in under a roof (the count the storm's end gives); a village that bars its doors
  // when it thunders, an hour into the storm; a belief's line as told, never with a dropped saying
  const BARRED_OK = new Set(['shelter', 'eat', 'drink', 'sleep', 'away', 'fight', 'flee', 'douse', 'bury', 'settle']);
  function look41() {
    if (S.shel) for (const p of S.people) if (!p.gone && p.shel && p.in && S.shel.vs.includes(p.village)) shelInSeen.add(p.id);
    for (const v of S.villages) {
      if (S.weather.kind !== 'storm' || v.pop <= 0 || !C.believes(v, 'storm-dead')) { barredSince.delete(v.id); continue; }
      if (!barredSince.has(v.id)) barredSince.set(v.id, [S.t, 0]); const bs = barredSince.get(v.id); if (bs[1] || S.t - bs[0] < 1) continue; bs[1] = 1;      // (read once, an hour in)
      for (const p of S.people) {
        if (p.gone || p.village !== v.id || p.age < WALKS || p.asleep || (p.carry && p.carry[0] === 'body') || p.away) continue;
        const k = p.task && p.task.k, inn = p.in || (p.io && p.io[1] > 0);
        shown('doors-barred');
        if (!p.shel || !(inn || (k && BARRED_OK.has(k)))) bad('doors-barred', p, p.say || '(no line)', `${p.name} of ${v.name} is out in the storm ${f1(S.t - bs[0])} h in (${k || 'idle'}${p.shel ? '' : ', not sent in'})`, p.shel ? 'out' : 'not-sent');
      }
    }
    let i0 = S.events.length; while (i0 > 0 && S.events[i0 - 1].id > beliefId) i0--;
    for (let i = i0; i < S.events.length; i++) {
      const e = S.events[i]; beliefId = e.id;
      if (e.type === 'custom' && e.d && e.d.tale != null) { const told = w.said ? w.said(e) : e.text; if (/ died there/.test(told)) event('taboo-named', CHRON, told, tabooRes(e, told), null); continue; }
      if (e.type !== 'belief') continue;
      const told = w.said ? w.said(e) : e.text, kept = !/ (?:Hoarding is frowned on|Star-born children are watched closely|Strangers are fed before they are asked their names)\.$/.test(told);
      event('saying-kept', CHRON, told, kept ? null : ['dropped-saying', 'a saying nobody does'], null);
    }
  }
  // (build 57) a roof choice: every true thing the household could have said, written as the sim writes it; the reason
  // given must be made of these and nothing else, and the choice must follow the needs in their order.
  function roofRes(p, v, h, r) {
    const st = v.stock, se = w.calendar().season, home = S.buildings.find((b) => b.id === p.home && !b.gone), roofed = !!h || (home && home.kind === 'hut' && home.prog >= 1);
    const days = Math.floor(C.foodDays(v)), fire = Math.ceil(C.woodFor()), wood = Math.floor(st.wood), wantF = ROOFS.foodWanted(se);
    const adults = S.people.filter((q) => !q.gone && q.village === v.id && q.age >= ADULT), mine = (b) => b.owner === p.id || (p.spouse && b.owner === p.spouse) || b.id === p.home || (h && b.id === h.id);
    const shingled = S.buildings.filter((b) => b.v === v.id && b.kind === 'hut' && !b.gone && b.prog >= 1 && b.roof === 'shingle' && !mine(b));
    const splitters = adults.filter((q) => Math.max(q.skill.wood, q.skill.craft) >= ROOFS.SPLITTER), sea = se === 2 ? ' before winter' : se === 3 ? ' in winter' : '';
    const T = [];      // [clause, kind]
    if (!roofed) T.push(home && home.kind === 'tent' ? ['the household slept under canvas and wanted the quickest roof', 'need'] : ['the household had no roof over its head and wanted the quickest roof', 'need']);
    if (days < wantF) T.push([`${days < 1 ? 'the stores were empty' : `the stores held only ${days === 1 ? "one day's" : `${NUM(days)} days'`} food`}${sea}`, 'need']);
    if (wood < fire) T.push([`the woodpile held ${NUM(wood)}, short of the ${NUM(fire)} the fire wants laid by`, 'need']);
    if (wood - fire >= ROOFS.SHINGLE_WOOD) { T.push([`wood to spare (${NUM(wood)} in the pile)`, 'can']); if (v.firsts.harvest) T.push([`wood to spare after the harvest (${NUM(wood)} in the pile)`, 'can']); }
    else T.push([`the woodpile (${NUM(wood)}) had too little to spare for shingles`, 'cannot']);
    for (const q of splitters) T.push([`${q.name} can split shingles`, 'can']);
    if (v.has.smithy) T.push(['the smithy can forge a froe to split them', 'can']);
    if (!splitters.length) T.push([`nobody in ${v.name} can split shingles`, 'cannot']);
    for (const b of shingled) { const o = S.people.find((q) => q.id === b.owner && !q.gone); T.push([o ? `${o.name}'s roof is shingled` : "a neighbour's roof is shingled", 'can']); }
    if (shingled.length) T.push(["a neighbour's roof is shingled", 'can']);
    if (v.head === p.id) T.push([`${p.name} is the head of ${v.name}`, 'can']);
    if (p.renown >= ROOFS.RENOWNED) T.push([`${p.name} is well thought of`, 'can']);
    if (!shingled.length) T.push([`nobody in ${v.name} had a shingled roof to match`, 'cannot']);
    if (st.thatch >= ROOFS.STRAW_AT_HAND) T.push(['straw was to hand', 'from']);
    if (S.nodes.some((n) => n.type === 'reed' && n.n >= 1 && Math.abs(n.x - v.x) < 60 && Math.abs(n.z - v.z) < 60)) T.push(['reeds grow by the water nearby', 'from']);
    // the reason, read clause by clause
    let rest = r.why, said = []; const byLen = T.slice().sort((a, b) => b[0].length - a[0].length);
    while (rest) { const m = byLen.find(([c]) => rest.startsWith(c) && (rest.length === c.length || /^,( and)? /.test(rest.slice(c.length)))); if (!m) break; said.push(m); rest = rest.slice(m[0].length).replace(/^,( and)? /, ''); }
    const a = rest ? ['untrue', `"${rest}" is not so (the woodpile ${wood}, the fire wants ${fire}, ${days} days' food)`] : null;
    // the needs, in order: shingles only with all met, a splitter, means and a reason to want them
    const needs = T.filter((x) => x[1] === 'need'), can = (s) => T.some((x) => x[1] === 'can' && x[0].includes(s));
    let b = null;
    if (r.roof === 'shingle') { if (needs.length) b = ['need-unmet', `shingles while ${needs[0][0]}`]; else if (wood - fire < ROOFS.SHINGLE_WOOD) b = ['no-spare', `the woodpile held ${wood} and the fire wants ${fire}`]; else if (!splitters.length && !v.has.smithy) b = ['no-splitter', 'nobody could split them']; else if (!shingled.length && v.head !== p.id && !(p.renown >= ROOFS.RENOWNED)) b = ['no-reason', 'no neighbour under shingles and no standing']; }
    else if (r.roof === 'thatch') { if (!said.some((x) => x[1] === 'need' || x[1] === 'cannot')) b = ['no-want', 'thatch with nothing said that stood in the way of shingles']; else if (needs.length && said[0] && said[0][1] !== 'need') b = ['need-unsaid', `${needs[0][0]}, and the line does not say so first`]; else if (!needs.length && wood - fire >= ROOFS.SHINGLE_WOOD && (splitters.length || v.has.smithy) && (shingled.length || v.head === p.id || p.renown >= ROOFS.RENOWNED)) b = ['could-have', 'every want was met: shingles were there to be had']; }
    else b = ['no-roof', `the roof chosen is ${r.roof}`];
    if (!b && needs.length && said[0] && said[0][0] !== needs[0][0]) b = ['need-order', `the first need was ${needs[0][0]}`];
    return [a, b];
  }
  function reroofRes(e, b, workers) {
    if (b.roof !== e.d.roof) return ['roof', `the hut's roof is ${b.roof}`];
    const m = e.text.match(/(?:with (\d+) others? to help|and (\d+) others? (?:re-thatched|shingled))/), said = m ? +(m[1] || m[2]) + 1 : 1;
    if (said !== workers) return ['workers', `${workers} worked on it`];
    if (b.re) return ['unfinished', 'the work on the roof is still under way'];
    if (b.rt !== e.t) return ['when', 'the roof was not laid that hour'];
    if (!b.rw || !b.rw.re) return ['record', 'the hut keeps no record of the roof done again'];
    return null;
  }
  // the roof as the cards say it, read once a day for every hut of the second land
  let day57 = -1;
  function roofCards() {
    for (const b of S.buildings) {
      if (b.kind !== 'hut' || b.gone) continue; const L = ROOFS.roofLines(b, S.t); if (!L) continue; let res = null;
      const word = b.roof === 'shingle' ? 'Shingled' : 'Thatched', age = (S.t - (b.rt ?? b.t)) / YEAR_H;
      if (b.rw && !b.rw.old && L.why !== `${word}: ${b.rw.why}.`) res = ['why', `the record says ${b.roof}: ${b.rw.why}`];
      else if (b.rw && b.rw.old && (b.roof !== 'thatch' || L.why !== 'Thatched before records were kept.')) res = ['old', `an old hut's roof is ${b.roof}`];
      else if (b.prog >= 1 && !b.re && b.rw && b.roof !== 'shingle') {
        const want = age >= 4 ? 'The thatch is worn through and lets the rain in.' : age >= 2 ? `The thatch is ${NUM(Math.floor(age))} years old, grey and mossy; it keeps the rain out about four years.` : 'The thatch is new.';
        if (L.state !== want) res = ['age', `the thatch is ${age.toFixed(2)} years old`];
      }
      event('roof-card', CHRON57, `${b.id}: ${L.why} ${L.state}`, res, null);
    }
  }
  const CHRON57 = { name: '(a hut)', family: '', age: 30, id: 0 };
  let moved43 = S.next - 1;
  // (build 54) the second land: bridge lines as they are written, and the known pieces against where people have been
  let ev54 = 0, hour54 = -1; const seen54 = new Map(), founders54 = new Set(S.people.map((p) => p.id));
  // (build 67: kept by the piece's place, anywhere: the land grows, and a piece's place in the box with it)
  const pk54 = (cx, cz) => `${cx},${cz}`;
  const sight54 = (q, x, z) => { const CH = LAND.CH; for (let cz = Math.floor((z - 30) / CH); cz <= Math.floor((z + 30) / CH); cz++) for (let cx = Math.floor((x - 30) / CH); cx <= Math.floor((x + 30) / CH); cx++) { const k = pk54(cx, cz); let m = seen54.get(k); if (!m) seen54.set(k, (m = new Map())); m.set(q.id, S.t); } };
  // (build 67) the land grown (grow.js): a piece it newly holds is remembered by those the world carried over from what
  // scouts walked and told of past the rim (S.far), which the far lines are checked by (far-went, far-told); kept as seen
  let box54 = box67(S).join();
  const grown54 = () => { const k = box67(S).join(); if (k === box54) return; const [oa, ob, ow, oh] = box54.split(',').map((x) => Math.floor(+x / LAND.CH)), [pa, pb, pw, ph] = LAND.pieceBox(S); box54 = k; if (!S.known) return;
    for (let c = 0; c < pw * ph; c++) { const cx = pa + (c % pw), cz = pb + Math.floor(c / pw); if (cx >= oa && cz >= ob && cx < oa + Math.ceil(ow) && cz < ob + Math.ceil(oh)) continue; for (let k2 = 0; k2 < LAND.KNOW; k2++) { const id = S.known.who[c * LAND.KNOW + k2]; if (id > 0) { const m = seen54.get(pk54(cx, cz)) || new Map(); seen54.set(pk54(cx, cz), m); m.set(id, Math.max(m.get(id) ?? -Infinity, S.known.when[c * LAND.KNOW + k2])); } } } };
  // (build 65.1) a walker is seen where each leg of a walk begins, as it is set going (the sim marks the land a walker has
  // seen then: an errand to the valley's edge and back, at a run, can fall between two looks)
  if (C.known && C.known.on && LAND) { const been0 = C.known.been; C.known.been = (p, x, z) => { if (x === p.x && z === p.z && !p.gone && C.living(p.id) === p) sight54(p, x, z); return been0(p, x, z); }; }
  function look54() {
    const CHRON = { name: '(chronicle)', family: '', age: 30, id: 0 }, N = S.N, L = S.land;
    for (let i = S.events.length - 1; i >= 0 && S.events[i].id > ev54; i--) {
      const e = S.events[i];
      if (e.type === 'founding' && e.v != null && S.known) {      // (a party that stops looks over the ground round it: those pieces are known to it)
        const CH = LAND.CH, [pa, pb, pw, ph] = LAND.pieceBox(S), folk = S.people.filter((q) => !q.gone && q.village === e.v);
        for (let c = 0; c < pw * ph; c++) { const cx = pa + (c % pw), cz = pb + Math.floor(c / pw); if (Math.max(Math.abs(cx * CH + CH / 2 - e.x), Math.abs(cz * CH + CH / 2 - e.z)) <= LAND.TOLD + CH / 2) { const m = seen54.get(pk54(cx, cz)) || new Map(); seen54.set(pk54(cx, cz), m); for (const q of folk) m.set(q.id, Math.max(m.get(q.id) ?? -Infinity, e.t)); } }
      }
      if (!e.d || e.d.ford == null) continue;
      if (e.type === 'plan') {
        const b = S.buildings.find((x) => x.ev === e.id), log = (wades54.get(e.d.ford) || []).filter(([t, , q]) => q <= e.id && e.t - t <= 240), n = log.length, cold = log.filter(([, c]) => c).length;      // (build 55: the cold ones of the same ten days)
        let res = null;
        if (!e.text.includes(`waded across there ${NUM(n)} times in ten days`)) res = ['wades', `the checker saw ${n} wadings there in the ten days before`];
        else if (!b) res = ['no-bridge', 'no bridge was marked for it'];
        else { let wet = 0, ok = true; for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) { if (L.kind[ix67(S, b.x + dx, b.z + dz)] <= 1) wet++; else ok = false; } if (!ok || !e.text.includes(`only ${NUM(wet)} stride`)) res = ['span', `the span marked is ${b.w * b.d} tiles, ${wet} of them water`]; }
        if (!res && /in the cold or wet/.test(e.text) && !(e.text.includes(` (${NUM(cold)} of them in the cold or wet)`) || (cold === n && e.text.includes(' (every one of them in the cold or wet)')))) res = ['cold', `the checker counted ${cold} of the ${n} wadings in the cold or wet there`];
        if (!res && !/in the cold or wet/.test(e.text) && cold >= 3) res = ['cold-unsaid', `${cold} of the wadings were in the cold or wet and the line does not say so`];
        if (!res) { const v = S.villages.find((u) => u.id === e.v); if (v && e.t - v.founded < 240) res = ['too-soon', `${v.name} had stood ${((e.t - v.founded) / 24).toFixed(1)} days, fewer than ten`]; }
        event('bridge-why', CHRON, e.text, res, null);
      } else if (e.type === 'built') {
        const b = S.buildings.find((x) => x.kind === 'bridge' && x.ford === e.d.ford); let res = null;
        if (!b || b.prog < 1) res = ['not-built', 'no finished bridge stands at that ford'];
        else { for (let dz = 0; dz < b.d && !res; dz++) for (let dx = 0; dx < b.w; dx++) { const i = ix67(S, b.x + dx, b.z + dz); if (L.road[i] !== 3 || !C.T.open(b.x + dx + 0.5, b.z + dz + 0.5)) { res = ['deck', `tile ${b.x + dx},${b.z + dz} is not walkable deck`]; break; } }
          const m = e.text.match(/^(\S+) (?:and (\w+) others? )?finished/), workers = Object.keys(b.by).length;
          if (!res && m && (m[2] ? String(workers - 1) !== m[2] : workers !== 1)) res = ['workers', `${workers} worked on it`];
          if (!res && b.step < BUILD.bridge.steps.length) res = ['steps', `only ${b.step} of its steps were done`]; }
        event('bridge-done', CHRON, e.text, res, null);
      }
    }
    if (S.events.length) ev54 = Math.max(ev54, S.events[S.events.length - 1].id);
    // where every living person stands, kept by piece (the pieces within 30 m), and once an hour the clouds checked
    const CH = LAND.CH, [pa, pb, pw, ph] = LAND.pieceBox(S), h = Math.floor(S.t); grown54();
    for (const q of S.people) { if (q.gone) continue; const [x, z] = at(q); sight54(q, x, z); }
    if (h === hour54) return; hour54 = h;
    const mask = LAND.knownMask(S), alive = new Set(S.people.filter((q) => !q.gone).map((q) => q.id)); let res = null;
    for (const q of S.people) { if (q.gone) continue; const [x, z] = at(q); if (!inBox67(S, x, z)) { if (!q.far && !LAND.pieceKnownAt(S, Math.floor(x / CH), Math.floor(z / CH))) { res = ['under-cloud', `${q.name} stands at ${x.toFixed(1)},${z.toFixed(1)} under cloud, past the rim`]; break; } continue; }      // (build 60: past the rim, one out there walks into land nobody knows yet)
      if (!mask[(Math.floor(z / CH) - pb) * pw + Math.floor(x / CH) - pa]) { res = ['under-cloud', `${q.name} stands at ${x.toFixed(1)},${z.toFixed(1)} under cloud`]; break; } }
    for (let c = 0; c < pw * ph && !res; c++) {
      if (!mask[c]) continue; let why = false;
      for (let k = 0; k < LAND.KNOW && !why; k++) { const id = S.known.who[c * LAND.KNOW + k]; if (id > 0 && alive.has(id) && S.t - S.known.when[c * LAND.KNOW + k] < LAND.FORGET) { const t = seen54.get(pk54(pa + (c % pw), pb + Math.floor(c / pw)))?.get(id); if ((t != null && S.t - t < LAND.FORGET) || (founders54.has(id) && S.t - S.known.when[c * LAND.KNOW + k] < LAND.FORGET)) why = true; } }
      if (!why) res = ['clear-unknown', `piece ${pa + (c % pw)},${pb + Math.floor(c / pw)} is clear with no living rememberer seen near it`];
    }
    event('fog-known', CHRON, '(the clouds)', res, null);
  }
  // (build 63) names: each village as it first stands, and each person as they first come into the world
  const seen63 = new Set(), full63 = new Map(), vill63 = new Set(); let init63 = false, ev63 = S.events.length ? S.events[S.events.length - 1].id : 0;
  const any63 = (id) => (id ? S.people.find((q) => q.id === id) || S.dead[id] || null : null);
  function look63() {
    if (!init63) { init63 = true; for (const q of S.people) { seen63.add(q.id); const k = `${q.name} ${q.family}`; full63.set(k, [...(full63.get(k) || []), q]); } for (const id in S.dead) if (!seen63.has(+id)) { seen63.add(+id); const q = S.dead[id], k = `${q.name} ${q.family}`; full63.set(k, [...(full63.get(k) || []), q]); } for (const v of S.villages) vill63.add(v.id); }
    for (let i = S.events.length - 1; i >= 0 && S.events[i].id > ev63; i--) {
      const e = S.events[i]; if (!e.d || e.d.next == null || !['refused', 'ration', 'ration-end'].includes(e.type)) continue; const v = S.villages.find((u) => u.id === e.v); if (!v) continue;
      const fl = S.buildings.filter((b) => b.v === v.id && b.kind === 'field');
      if (e.type === 'refused') event('stranger-winter', CHRON63, e.text, chkStrangerWinter(S, e, C.calendar().doy, fl, C.eaters(v), C.foodOf(v)), null);
      // (build 67: the day's spoiling, town.js townDaily, comes after the line in the same round: the store is read as it
      // stood just before it, when the line was said in that round)
      else { const pre = store67.get(v.id); event('ration', CHRON63, e.text, chkRation(e, C.calendar().doy, fl, C.eaters(v), pre && pre[0] === e.t ? pre[1] : C.foodOf(v)), null); }
    }
    if (S.events.length) ev63 = Math.max(ev63, S.events[S.events.length - 1].id);
    for (const v of S.villages) if (!vill63.has(v.id)) { vill63.add(v.id); event('town-unique', CHRON63, v.name, chkTownUnique(S), null); if (v.named) event('town-named', CHRON63, v.named.line, chkTownNamed(S, v), null); }
    for (const R of S.rim || []) if (R.name && !vill63.has(R.id)) { vill63.add(R.id); event('town-unique', CHRON63, R.name, chkTownUnique(S), null); }      // (build 65.1: and past the rim)
    for (const q of S.people) {
      if (seen63.has(q.id)) continue; seen63.add(q.id);
      const k = `${q.name} ${q.family}`, prior = full63.get(k) || [];
      event('name-shared', q, k, chkShared(S, q, prior), null);
      if (q.namedFor) event('named-for', q, C.namedForLine ? C.namedForLine(q) : k, chkNamedFor(S, q, any63), null);
      full63.set(k, [...prior, q]);
    }
  }
  const CHRON63 = { name: '(the map and cards)', family: '', age: 30, id: 0 };
  // (build 64) standings and the lean: each settlement with people read once a day, as its card and its page say them, and
  // what the checker itself saw at the moment standings were taken up (takeUp64: the world's own takeUp, called through it)
  let day64 = -1, seen64 = null;
  const CHRON64 = { name: '(the settlement card and page)', family: '', age: 30, id: 0 };
  const CHRON65 = { name: '(the chronicle: a common work)', family: '', age: 30, id: 0 };
  const brands69 = new Set(), ropes69 = new Map();      // (build 69) who was seen lifting a brand from a burning fire; who was seen on the ropes, by work and step
  function look64() {
    for (const v of S.villages) {
      if (!v.pop) continue; const st = w.standing(v);
      event('room-card', CHRON64, `${v.name}: ${st.card} · ${st.head} ${st.roomLine} ${st.lives}`, chkRoomCard(S, v, st, seen64), null);
      event('lean-said', CHRON64, `${st.lean.line}${st.lean.landLine ? ` ${st.lean.landLine}` : ''}`, chkLean(S, v, st.lean), null);
    }
  }
  function takeUp64() {
    if (!w.takeUp || S.lvAt != null) return false;
    const m = new Map(); for (const v of S.villages) { const n = S.people.filter((q) => q.village === v.id && !q.gone).length; if (!n) continue; let st = null; for (const b of S.buildings) if (b.v === v.id && b.kind === 'store' && b.prog >= 1 && (st == null || b.t < st)) st = b.t; m.set(v.id, { t: S.t, n, st }); }
    const did = w.takeUp(); if (did) { seen64 = m; if (hooks) look64(); } return did;
  }
  let grew67 = box67(S).slice();
  function look() {
    if (box67(S).join() !== grew67.join()) { const now = box67(S).slice(); event('land-grew', { name: '(the land)', family: '', age: 30, id: 0 }, `(the land) ${grew67.join(',')} to ${now.join(',')}`, chkGrew67(S, grew67, now), null); grew67 = now; }
    for (const q of S.people) if (!q.gone) hook(q);
    if ((S.gen || 1) >= 2) look63();
    if (w.standing && Math.floor(S.t / 24) !== day64) { day64 = Math.floor(S.t / 24); look64(); }
    if ((S.gen || 1) >= 2 && LAND && LAND.knownMask && S.known) look54();
    if (ROOFS && (S.gen || 1) >= 2 && Math.floor(S.t / 24) !== day57) { day57 = Math.floor(S.t / 24); roofCards(); }
    if (C.grudgeActs && Math.floor(S.t / 24) !== day50) { day50 = Math.floor(S.t / 24); grudgeLines(); if (C.frRecs) friendLines(); }      // (build 51: once a day)
    if (C.shelter) look41();
    // (build 43) a household the lightning drove off: each one's reason, as the line keeps it (read once, as it comes)
    if (C.tripHour) { for (let i = S.events.length - 1; i >= 0 && S.events[i].id > moved43; i--) { const e = S.events[i]; if (e.type === 'moved' && e.d && e.d.go) for (const [q, words, res] of journey43(e)) event('journey-why', q || CHRON, `${q ? q.name : '?'}: ${words}`, res, null); } if (S.events.length) moved43 = Math.max(moved43, S.events[S.events.length - 1].id); }
    // (build 39) an omen's argument, as the tellers tell it now (sim.said): read for each such line of the last three days
    // (the events are read once each, as they come: such omens are kept while they are three days old or less)
    if (w.said) {
      if (arguedOf !== S.events) { arguedOf = S.events; arguedAt = S.events.findIndex((e) => e.id > arguedId); if (arguedAt < 0) arguedAt = S.events.length; }      // (the record pruned: a new list)
      for (; arguedAt < S.events.length; arguedAt++) { const e = S.events[arguedAt]; arguedId = e.id; if (e.type === 'omen' && / argued all evening over /.test(e.text)) argueds.push(e); }
      for (let i = argueds.length - 1; i >= 0; i--) {
        const e = argueds[i]; if (S.t - e.t >= 72) { argueds.splice(i, 1); continue; }
        const told = w.said(e), key = `${e.id}:${told}`; if (arguedSeen.has(key)) continue; arguedSeen.add(key);
        event('argued-evening', CHRON, told, arguedRes(e, told, S.t), null);
      }
    }
    for (let i = pending.length - 1; i >= 0; i--) {                                    // "telling to N": how many did then listen
      const x = pending[i]; if (S.ms - x.t < 60000) continue; pending.splice(i, 1);
      const list = S.people.filter((q) => !q.gone && q.task && q.task.k === 'listen' && saysName(q, x.p));
      event('telling-to-n', x.p, x.text, x.n > list.length ? ['turned-away', `${list.length} listened: ${list.map((q) => q.name).join(', ') || 'nobody'}`] : null, x.e);
    }
    for (const x of askedFor.splice(0)) {                                              // "Asked X for a tale.": was I among those asking when X decided?
      const t = named(x.name, x.p), recs = t && asks.get(t.id), rec = recs && [...recs].reverse().find((r) => r.ms <= x.ms);
      if (!rec) continue;                                                              // X decided before we were watching
      event('asked-tale', x.p, x.text, rec.ids.has(x.p.id) ? null : ['not-asking', `${x.p.name} was not at the fire asking when ${t.name} decided (${f1((x.ms - rec.ms) / 60000)} min before); those who could have asked: ${[...rec.ids].map((id) => S.people.find((q) => q.id === id)?.name ?? '#' + id).join(', ') || 'nobody'}`], x.e);
    }
    for (const [p, x] of guests) {                                                     // festival guests: when they get there
      if (p.gone || p.task !== x.task) { guests.delete(p); continue; }
      if (phase(p) !== 'do') continue; guests.delete(p);
      event('guest-hour', p, x.text, S.t < x.g.at - 0.25 ? ['arrived-early', `got there at ${clock(S.t)}; the festival begins at ${clock(x.g.at)}`] : S.t > x.g.until ? ['arrived-late', `got there at ${clock(S.t)}; the festival ended at ${clock(x.g.until)}`] : null, x.e);
    }
    resolveWords();
    for (const q of S.people) {                                                        // who sees whom asleep: indoors, awake, in the same house
      if (q.gone || !q.in) continue;
      if (q.asleep) { for (const o of S.people) if (o !== q && !o.gone && !o.asleep && o.in === q.in) seenAsleep.set(`${o.id}_${q.id}`, S.t); }
      else for (const o of S.people) if (o !== q && !o.gone && !o.asleep && o.in === q.in) seenAsleep.delete(`${o.id}_${q.id}`);
    }
    // (and who saw them get up: asleep in a house at the last look and awake now, wherever they are, with me awake now and in
    // that house now or awake in it at the last look: I saw them up, whether they stayed in or went out. Within the minute it
    // cannot be told whether I was there the moment they rose, so this lets it be)
    if (seenAsleep.size) for (const q of S.people) {
      const was = lastIn.get(q.id); if (!was || !was[1] || q.asleep || q.gone) continue;
      for (const o of S.people) { if (o === q || o.gone || o.asleep) continue; const ow = lastIn.get(o.id); if (o.in === was[0] || (ow && ow[0] === was[0] && !ow[1])) seenAsleep.delete(`${o.id}_${q.id}`); }
    }
    lastIn.clear(); for (const q of S.people) if (!q.gone && q.in) lastIn.set(q.id, [q.in, !!q.asleep]);
    { const W = S.weather, wet = W.kind === 'rain' || W.kind === 'storm';      // (build 58) weather-true
      event('weather-true', CHRON, `${W.kind}, ${Math.round(W.temp)}°`, wet && W.temp <= 0 ? ['rain-in-frost', `${W.kind} at ${W.temp.toFixed(1)}°`] : W.kind === 'snow' && W.temp > 2 ? ['snow-in-thaw', `snow at ${W.temp.toFixed(1)}°`] : null, null); }
    const folk = S.people.filter((q) => !q.gone && q.age >= WALKS);
    const badNow = new Set(), hardNow = new Set();
    const kindNow = { say: new Set(), why: new Set(), mind: new Set(), card: new Set(), scene: new Set(), event: new Set() };
    const mark = (p, id, kind = RULES[id].kind) => { badNow.add(p); if (RULES[id].hard) { hardNow.add(p); kindNow[kind].add(p); } };
    for (const p of folk) {
      run.samples++; if (!p.asleep) run.awake++;
      if (p.task) kindsSeen.add(p.task.k);
      if (C.hastenAt && C.story && C.story.hastened) look56(p);      // (build 58)
      const text = p.say || '';
      for (const r of SAY) { const m = text.match(r.re); if (!m) continue; shown(r.id); const res = r.f(p, m, text); if (res) { bad(r.id, p, text, res[1], res[0]); mark(p, r.id); } }
      // time words still showing, on the line and in the reasons, against the sighting each was said from
      for (const [shownAs, words, kind] of [[text, text, 'say'], ...(Array.isArray(p.why) ? p.why : []).filter((r) => typeof r[2] === 'string').map((r) => [`${r[0]} · ${r[2]}`, r[2], 'why'])]) {
        if (!words || !STOREISH.test(words)) continue; const ago = AGO.test(words); if (!ago && !(kind === 'why' && p.whyT != null && bareLook(words))) continue;
        const t = saidAt(p, words); if (t == null) continue;      // (said before we were watching)
        shown('ago-shown'); const res = ago ? chkAgo(p, words, t) : chkBare(p, t, p.whyT); if (res) { bad('ago-shown', p, shownAs, res[1], res[0]); mark(p, 'ago-shown', kind); }
      }
      // a reason still on the card after the moment it was weighed: kept in the past tense (the card says when they chose)
      if (Array.isArray(p.why) && p.why.length && p.whyT != null && p.whyT < S.t) { shown('why-tense'); const r = p.why.find((x) => typeof x[2] === 'string' && PRESENT.test(x[2])); if (r) { bad('why-tense', p, `${r[0]} · ${r[2]}`, `weighed at ${clock(p.whyT)}, shown at ${clock(S.t)}`, 'present-tense'); mark(p, 'why-tense'); } }
      const seenIds = new Map();                                                       // rule -> where it shows: the mind log or the weighed list
      for (const e of p.mind) { const l = flagged.get(e); if (l) for (const id of l) seenIds.set(id, 'mind'); }
      const wl = p.why && flagged.get(p.why); if (wl) for (const id of wl) if (!seenIds.has(id)) seenIds.set(id, 'why');
      for (const [id, kind] of seenIds) { run.rules[id].visible++; mark(p, id, kind); }
      // the pick
      if (p.why && p.why.length && p.task) {
        const label = p.why[0][0], want = expectK(label); shown('pick-mismatch');
        if (want && !want.includes(p.task.k)) {
          const t = p.task, sub = OTHERS.has(t.k) ? 'set-by-another' : t.k === 'idle' && t.steps.length === 1 && t.steps[0][0] === 'do' && t.steps[0][1] <= 21 ? 'standing-after-a-failed-plan' : 'a-lower-choice-was-taken';
          bad('pick-mismatch', p, `picked "${label}" (${p.why[0][2] || ''})`, `doing task ${t.k}${p.say ? `, says "${p.say}"` : ''}`, sub); mark(p, 'pick-mismatch');
        }
      }
      // talking to someone who is not talking back
      if (p.act === 'talk' && !p.leg && !p.asleep) {
        shown('one-sided-talk');
        const m = text.match(/^(?:A good talk with|Words with|Had a good talk with|Had words with|Talking with|Having a word with) (\S+)\.$/), q = m && named(m[1], p);
        let res = null;
        if (q) { if (dist(p, q) > 4.7) res = ['partner-gone', brief(q, p)]; else if (q.act !== 'talk' && !saysName(q, p)) res = ['partner-silent', brief(q, p)]; }
        else { const near = S.people.filter((x) => x !== p && !x.gone && !x.asleep && !x.in && x.age >= HELPS && dist(p, x) < 4.7); if (!near.length) res = ['nobody-there', `${p.name} ${p.task ? `(task ${p.task.k})` : ''} talking with nobody within 4.7 m`]; else if (!near.some((x) => x.act === 'talk')) res = ['nobody-talks-back', `${p.task ? `task ${p.task.k}; ` : ''}near: ${near.map((x) => `${x.name} (${doingOf(x)})`).join(', ')}`]; }
        if (res) { bad('one-sided-talk', p, text || `(act talk, task ${p.task && p.task.k})`, res[1], res[0]); mark(p, 'one-sided-talk'); }
      }
      // a child at a go of a game, drawn in among the fire and its seats
      if (playing(p) && phase(p) === 'do' && !p.in && !p.leg) { const v = vil(p); if (v) { shown('play-in-fire'); const d = dist(p, hearth(v)); if (d < 3.6) { bad('play-in-fire', p, text || '(at play)', `${f1(d)} m from the hearth of ${v.name}${v.fuel > 0 ? ', the fire burning' : ''}`, v.fuel > 0 ? 'fire-lit' : 'fire-out'); mark(p, 'play-in-fire'); } } }
      // the floor for joint play: in a lived-in village, how many children at their play spot have a playmate named
      // (the floor is kept on the looks where somebody was there to play with: another child of the village at play at the
      // same moment. A world with two or three children has most of its play alone for want of anybody, which says
      // nothing of the joint-play fix; two at play at once and neither naming the other is what it must not come back to.)
      if (playing(p) && phase(p) === 'do' && warm) {
        const named = playNames(text).length > 0, co = S.people.some((q) => q !== p && !q.gone && q.village === p.village && playing(q) && phase(q) === 'do');
        run.play.looks++; if (named) run.play.named++; if (co) { run.play.co++; if (named) run.play.coNamed++; }
      }
    }
    // groups sitting together whose lines ignore one another
    const sitters = folk.filter((q) => !q.in && !q.io && !q.leg && !q.asleep && q.task && (LEISURE.has(q.task.k) || q.task.k === 'eat' || q.task.k === 'listen' || q.task.k === 'tell') && phase(q) === 'do');
    const seen = new Set();
    for (const a of sitters) {
      if (seen.has(a)) continue; const comp = [a]; seen.add(a);
      for (let i = 0; i < comp.length; i++) for (const b of sitters) if (!seen.has(b) && dist(comp[i], b) < 3.0) { seen.add(b); comp.push(b); }
      if (comp.length < 3) continue;
      const tale = comp.some((q) => q.task.k === 'tell' || q.task.k === 'listen');
      if (tale) continue;
      // (all keeping the same feast or wake are together at it by what each says: the village's gathering, named)
      if (comp.every((q) => q.task.k === 'feast')) continue;
      // (a little one's "Playing by Mother." names the carer it plays by: task.by; a count, "... and five others.", covers as
      // many of the group as it counts)
      const names = (q, o) => saysName(q, o) || (q.task.by === o.id && / by (?:Mother|Father)\b/.test(q.say || ''));
      const generic = (q) => { if (q.act === 'talk') return false; const left = comp.filter((o) => o !== q && !names(q, o)).length, m = (q.say || '').match(/ and (\S+) others?\.$/); return left === comp.length - 1 && !(m && count(`${m[1]} others`) >= left); };
      for (const q of comp) shown('group-generic');
      if (comp.every(generic)) for (const q of comp) { bad('group-generic', q, q.say, `${comp.length} sitting within 3 m: ${comp.filter((o) => o !== q).map((o) => `${o.name} "${o.say}"`).join('; ')}`, `group of ${comp.length > 5 ? '6+' : comp.length}`); mark(q, 'group-generic'); }
    }
    for (const p of badNow) run.anyBad++;
    for (const p of hardNow) run.anyHard++;
    for (const k in kindNow) run.byKind[k] += kindNow[k].size;
  }

  // ---- live ----
  if (hooks) { for (const q of S.people) hook(q); }
  // ---- (build 55) the Turning: a year lived in a moment, then told. turning(now) lives it as the server does (to the
  // moment realclock.js turnTarget gives for the real moment `now`) and checks where it came back to and what its recap says.
  function turning(now) {
    const CHRON = { name: '(the Turning)', family: '', age: 30, id: 0 }, from = S.ms, c0 = w.calendar(), next = S.next, to = RC.turnTarget(now, from);
    const people0 = new Set([...S.people.map((p) => p.id), ...Object.keys(S.dead).map(Number)]), dead0 = new Set(Object.keys(S.dead).map(Number));
    const done0 = new Set(S.buildings.filter((b) => b.prog >= 1).map((b) => b.id)), vill0 = new Set(S.villages.map((v) => v.id));
    const mine = { born: 0, died: 0, left: 0, weddings: 0, built: 0, founded: 0 }; let seenEv = next - 1, hours = 0, lastH = Math.floor(S.t);
    const scan = () => { for (const e of S.events) if (e.id > seenEv) { if (e.type === 'wedding') mine.weddings++; seenEv = e.id; } };
    // (nobody watches the year on the page, but the checker looks at it every few minutes all the same, as at a watched run:
    // the year lived in a moment is held to every rule a watched year is)
    while (S.ms < to) { w.stepMs(Math.min(to - S.ms, EVERY * 60000)); if (hooks) look(); const h = Math.floor(S.t); if (h !== lastH) { hours += h - lastH; lastH = h; if (hours % 24 === 0) scan(); } }
    scan();
    // (people new to the world in the year: those born in it, not those who came into the valley grown, strangers and the like)
    for (const p of S.people) if (!people0.has(p.id) && p.born >= from / MS) mine.born++;
    for (const [id, d] of Object.entries(S.dead)) { if (!people0.has(+id) && d.born >= from / MS) mine.born++; if (!dead0.has(+id)) { if (d.left) mine.left++; else mine.died++; } }
    for (const b of S.buildings) if (b.prog >= 1 && !done0.has(b.id) && !['tent', 'hearth', 'field'].includes(b.kind)) mine.built++;
    for (const v of S.villages) if (!vill0.has(v.id)) mine.founded++;
    const c1 = w.calendar(), text = `Year ${c0.year} → Year ${c1.year}`;
    let res = null;
    if (S.ms !== to) res = ['where', `the valley came back at ${S.ms}, not ${to}`];
    else if (to - from !== RC.YEARMS && Math.abs(to - from - RC.YEARMS) > RC.DAY) res = ['how-far', `${((to - from) / RC.DAY).toFixed(2)} days, not a year`];
    else if (c1.year !== c0.year + 1 || c1.doy !== c0.doy || c1.hour !== c0.hour) res = ['date', `from year ${c0.year} day ${c0.doy} hour ${c0.hour} to year ${c1.year} day ${c1.doy} hour ${c1.hour}`];
    else if (hours !== Math.round((to - from) / 3600000)) res = ['lived', `${hours} hours lived of ${Math.round((to - from) / 3600000)}`];
    event('turning-skip', CHRON, text, res, null);
    const said = RC.yearCounts(S, from / MS, to / MS), words = RC.yearWords(said);
    res = null;
    for (const k of Object.keys(mine)) if (said[k] !== mine[k]) { res = [k, `the recap says ${said[k]} ${k}; the checker saw ${mine[k]}`]; break; }
    if (!res && words !== RC.yearWords(mine)) res = ['words', words];
    // the stories the recap tells come from the line the Turning began at (world.js: S.next at its start, less one)
    if (!res) { const st = w.story.stories({ since: next - 1 }).stories, early = st.find((x) => x.t0 < from / MS - 1e-9); if (early) res = ['before', `the story "${early.text}" began before the Turning`]; else if (!st.length) res = ['none', 'the recap has no story of the year to tell']; }
    event('turning-recap', CHRON, words, res, null);
    return { from, to, said, mine };
  }

  // (build 67) the world's inner calls made anew over grown land (sim.js createSim onRebuilt): listen in on the new ones
  const rewatch = () => { C = w.C; for (const [name, fn] of heard67) if (C[name]) C[name].push(fn); wrap67(); if (wrapAm72) wrapAm72(); };
  return { w, run, look, hook, onNote, staging, sickStaging, handStaging, selftest, witness, whoWasAbout, incident, causes, annalRes, turning, takeUp64, rewatch };

  // ---- a staged run (a fourth field of 1 in --runs): things a lived run may never happen to show, made to happen ----
  // The same in a hooked and an unhooked run (nothing here reads the checker's hooks or draws a random number; --verify
  // with a staged spec proves it), at fixed hours from the first midnight: the pot found empty before sunrise five days
  // running; on three of those days a bitter one, the fire out from before dawn till four with the woodpile bare (any
  // wood brought is gone and the fire put out again every three minutes, the time between two looks) and, mid-morning
  // and mid-afternoon, all out of doors chilled through (so "Cold, and the fire is out." in a winter village, which a
  // lived winter here, with coats and a fire kept lit, hardly ever brings: nobody's warmth fell below 0.65 in three
  // days of seed 1's winter; and "Nobody had cooked." when a pot cannot be got done); the fire put out each evening (the lines that said "by the fire" going false with it);
  // the best-loved grown-up dying (grief, a burial, "Going to X's grave."), and a wedding (its lines, and wedding-dead).
  // Each is a plain change to the world's state, as a lightning strike or a death of old age would be, and a fire is
  // put out the way the hourly burn puts one out (wild.js: the ground redrawn and C.fireOut, so those warming at it
  // think again and the fire's lines are redone).
  function staging() {
    const d0 = Math.floor(S.t / 24) + 1, out = [], at = (d, h, fn) => out.push([(d0 + d) * 24 + h, fn]);
    const putOut = (v) => { if (v.fuel > 0) { v.fuel = 0; C.dirty.add(ix67(S, v.x, v.z)); C.fireOut(v); } };
    for (let d = 0; d < 5; d++) {
      at(d, 4.5, () => { for (const v of S.villages) { if (v.stock) v.stock.stew = 0; if (d % 2 === 0) { if (v.stock) v.stock.wood = 0; putOut(v); } } });
      at(d, 20, () => { for (const v of S.villages) putOut(v); });
      if (d % 2) continue;
      for (let k = 0; k <= 220; k++) at(d, 5 + k * 0.05, () => { for (const v of S.villages) { if (v.stock) v.stock.wood = 0; putOut(v); } });
      for (const h of [9.75, 13.75]) at(d, h, () => { for (const q of S.people) if (!q.gone && !q.asleep && !q.in && q.age >= WALKS) q.need.warm = Math.min(q.need.warm, 0.4); });
    }
    at(1, 10, () => {
      const liked = (q) => S.people.reduce((n, o) => n + (!o.gone && o !== q && (o.rel[q.id]?.a ?? 0) > 0.3 ? 1 : 0), 0);
      const q = S.people.filter((x) => !x.gone && x.age >= ADULT && x.age < 50).sort((a, b) => liked(b) - liked(a) || a.id - b.id)[0]; if (q) C.die(q, 'in a fall');
    });
    at(2, 8, () => {
      let pair = null, top = -9;
      for (const a of S.people) for (const b of S.people) {
        if (a.gone || b.gone || a.sex !== 'f' || b.sex !== 'm' || a.village !== b.village || a.age < ADULT || b.age < ADULT || a.spouse || b.spouse || a.betrothed || b.betrothed || Math.abs(a.age - b.age) >= 16 || C.kin(a, b)) continue;
        const v = S.villages.find((u) => u.id === a.village); if (!v || v.gather) continue;
        const m = Math.min(a.rel[b.id]?.a ?? 0, b.rel[a.id]?.a ?? 0); if (m > top) { top = m; pair = [a, b]; }
      }
      if (pair) { staged.add(pair[0].id); staged.add(pair[1].id); C.betroth(pair[0], pair[1]); }      // (staged: not held to wed-courted)
    });
    return out.sort((a, b) => a[0] - b[0]);
  }
  // (build 45) a fourth field of 2: a cough brought over the hills to every peopled village at nine on the first morning
  // (C.sickForce: a stranger already coughing), so the lines of those who keep apart from it, or tend it all the same,
  // and the record of who knows of it, are tried in a lived run (nothing else is staged)
  // (build 58) a fifth field of 5: a hand to the work, pressed through a lived gen 2 world, so hasten and blessing (and
  // everything the faster work touches) are read in it: each day a blessing at nine on a village in turn, and once more on
  // it a few minutes on (refused: no stacking); every half hour from six to eight at night a hasten on somebody at work
  // (in turn, by id), pressed twice (the second refused: once a task), four times a day aimed by where they stand and not
  // by name, and one on somebody asleep at eleven at night (refused). Chosen from the world as it stands: nothing drawn.
  function handStaging() {
    // (from the first morning itself, not the first midnight: the first days of a fresh land are its busiest at work)
    const d0 = Math.floor(S.t / 24), out = [], when = (d, h, fn) => { const t = (d0 + d) * 24 + h; if (t > S.t) out.push([t, fn]); };
    for (let d = 0; d < Math.ceil(days) + 1; d++) {
      when(d, 9, () => { const vs = S.villages.filter((v) => v.pop > 0); if (!vs.length) return; const v = vs[d % vs.length]; w.god('blessing', v.x + 0.5, v.z + 0.5); });
      when(d, 9.1, () => { const vs = S.villages.filter((v) => v.pop > 0); if (!vs.length) return; const v = vs[d % vs.length]; w.god('blessing', v.x + 1, v.z + 1); });
      for (let k = 0; k <= 28; k++) when(d, 6 + k * 0.5, () => {
        const ws = S.people.filter((p) => !p.gone && !p.asleep && !p.in && p.task && !p.task.hx && C.workLeft(p) > 300).sort((a, b) => a.id - b.id); if (!ws.length) return;
        const p = ws[(d * 29 + k) % ws.length], a = at(p);
        if (k % 7 === 3) w.god('hasten', a[0], a[1]); else { w.god('hasten', a[0], a[1], p.id); w.god('hasten', a[0], a[1], p.id); }
      });
      for (const h of [d % 2 ? 7.5 : 15, 22]) when(d, h, () => { const v = S.villages.find((u) => u.pop > 0); if (v) w.god('star', v.x + 6, v.z + 6); });   // (star-sky: an omen by day and by night)
      when(d, 23, () => { const p = S.people.filter((q) => !q.gone && q.asleep).sort((a, b) => a.id - b.id)[0]; if (p) { const a = at(p); w.god('hasten', a[0], a[1], p.id); } });
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  function sickStaging() {
    const d0 = Math.floor(S.t / 24) + 1;
    return [[d0 * 24 + 9, () => { for (const v of S.villages) if (v.pop > 0) C.sickForce(v, 'cough', { now: true }); }]];
  }

  // ---- the checker's own parts, tried on lines made up for the purpose (node test/honest.mjs --selftest) ----
  function selftest() {
    const out = [], ok = (name, pass, detail = '') => out.push([name, !!pass, detail]), v = S.villages[0];
    const h = hearth(v), farOf = (p) => S.people.find((x) => !x.gone && x.age >= WALKS && !x.in && dist(x, h) > 12 && dist(x, p) > 12);
    for (let k = 0; k < 4800 && !(seatedAt(v, null).length >= 3 && farOf(seatedAt(v, null)[0])); k++) w.stepMs(60000);   // until three sit at the fire and someone is away from it
    const [p, q, r] = seatedAt(v, null), far = p && farOf(p);
    ok('three seated at the fire to try it on', p && q && r && far, `${seatedAt(v, null).length} seated at ${when()}`);
    if (!(p && q && r && far)) return out;
    const fn = (text) => { const m = text.match(RE_FIRENAMES); return m ? chkFireNames(p, m) : 'no match'; };
    ok('fire-names: seated names pass', fn(`Sitting by the fire with ${q.name} and ${r.name}.`) === null, String(fn(`Sitting by the fire with ${q.name} and ${r.name}.`)));
    ok('fire-names: a name not at the fire fails', (fn(`Sitting by the fire with ${q.name}, ${far.name} and ${r.name}.`) || [])[0] === 'not-seated');
    ok('fire-names: "and 9 others" with too few fails', (fn(`Sitting by the fire with ${q.name} and 9 others.`) || [])[0] === 'fewer-than-said');
    ok('fire-names: "with the others" is not read as names', fn('Nothing pressing. Sitting by the fire with the others.') === 'no match');
    { // (build 39) the hand: the tallest thing where lightning was called, and an omen's argument told for its hour
      const all = [{ ref: 't1', h: 4.2, word: 'pine' }, { ref: 'b2', h: 3.2, word: 'the roof of' }], line = (struck, text) => struckRes({ d: { struck }, text }, all);
      ok('god-tallest: the tall pine passes; the hut under it, the open ground with a tree there, and a misnamed one fail', line('t1', 'Out of nowhere, lightning struck a tall pine.') === null && line('b2', 'Out of nowhere, lightning struck the roof of a hut.')?.[0] === 'not-tallest' && line('', 'Out of nowhere, lightning struck the open ground.')?.[0] === 'not-tallest' && line('t1', 'Out of nowhere, lightning struck an oak.')?.[0] === 'misnamed' && struckRes({ d: { struck: '' }, text: 'Out of nowhere, lightning struck the open ground.' }, []) === null);
      const om = (t) => ({ t, text: 'Ash argued all evening over what the lightning meant, and agreed on nothing.' }), day = Math.floor(S.t / 24) * 24;
      ok('argued-evening: "argued all evening" of an omen at 05:00 fails; of one at 19:00 told after 22:00 passes, before it fails', arguedRes(om(day + 5), om(day + 5).text, day + 23)?.[0] === 'not-evening' && arguedRes(om(day + 19), om(day + 19).text, day + 22.5) === null && arguedRes(om(day + 19), om(day + 19).text, day + 20)?.[0] === 'before-it-ended');
      ok('argued-evening: "That evening" of an omen at 05:00 passes after 22:00 and fails at noon; "The next evening" of one at 23:00 passes the next night; "set them arguing" passes at once', arguedRes(om(day + 5), 'That evening Ash argued over what the lightning meant, and agreed on nothing.', day + 22) === null && arguedRes(om(day + 5), 'That evening Ash argued over what the lightning meant, and agreed on nothing.', day + 12)?.[0] === 'before-it-came' && arguedRes(om(day + 23), 'The next evening Ash argued over what the lightning meant, and agreed on nothing.', day + 46.5) === null && arguedRes(om(day + 5), 'The lightning set Ash arguing over what it meant.', day + 5) === null);
      if (w.said) { const e = { type: 'omen', ...om(S.t) }, h = S.t % 24, told = w.said(e); ok('argued-evening: the sim tells an omen just written as setting them arguing, unless it is the evening\'s end already', /set .* arguing over what it meant\.$/.test(told) || h >= 22 - 1e-9, told); }
    }
    if (C.shelter) { // (build 41) in out of the storm, the roof alight, the household leaving: on made-up lines
      const keep = { shel: S.shel, pshel: p.shel, away: p.away, task: p.task, nev: S.events.length }, t = S.t, T = hm41(t), V = v.name;
      ok('shelter: a time in words (14.1667 h is 14:10)', hm41(14 + 10 / 60) === '14:10' && hm41(24 + 0.5) === '00:30');
      const cx = v.x + 0.5, cz = v.z + 0.5;
      if (!(C.placeAt && C.placeAt(cx, cz))) ok('shelter-said: "over" the village at its fire passes; "west of" it there fails', whereRes(`over ${V}`, cx, cz) === null && whereRes(`west of ${V}`, cx, cz)?.[0] === 'where');
      ok('shelter-said: "east of" a village 20 m east of it passes; "north of" it fails', (S.buildings.some((b) => b.kind === 'field' && b.v === v.id && cx + 20 >= b.x - 1 && cx + 20 <= b.x + b.w + 1 && cz >= b.z - 1 && cz <= b.z + b.d + 1) || (C.placeAt && C.placeAt(cx + 20, cz))) || (whereRes(`east of ${V}`, cx + 20, cz) === null && whereRes(`north of ${V}`, cx + 20, cz)?.[0] === 'where'));
      const sh = (line) => { const m = line.match(RE_SHEL); return m ? chkShel(p, m, line, false) : ['no match']; };
      p.task = null; S.shel = { vs: [v.id], t, x: cx, z: cz, ev: 0, how: 'gather', until: t, n: 0, in: [] };
      p.shel = [t, 0, 'gather', `over ${V}`, 0, 0, 1];
      ok('shelter-said: the storm seen gathering, at its hour, passes; another hour fails; a bolt for a storm fails', sh(`Saw the storm gather over ${V} at ${T}. Going in.`) === null && sh(`Saw the storm gather over ${V} at ${hm41(t + 2)}. Going in.`)?.[0] === 'wrong-time' && sh(`Saw lightning come down over ${V} at ${T}. Going in.`)?.[0] === 'wrong-how');
      shelSeen.set(`${p.id}:0:gather`, { out: false, storm: true, x: cx, z: cz });
      ok('shelter-said: "Saw" from one in or asleep as it came fails; "The storm came on" passes', sh(`Saw the storm gather over ${V} at ${T}. Going in.`)?.[0] === 'not-seen' && sh(`The storm came on at ${T}. Going in.`) === null);
      shelSeen.delete(`${p.id}:0:gather`);
      p.shel = [t, 0, 'barred', V, 0, 0, 0];
      const holds = C.believes(v, 'storm-dead'); if (!holds) v.customs.push({ k: 'belief', b: 'storm-dead', since: t, text: '(selftest)' });
      ok('doors barred: said of one\'s own village that holds it passes; of another village fails', sh(`Thunder. In ${V} the doors are barred when it thunders. Going in.`) === null && sh('Thunder. In Nowhere the doors are barred when it thunders. Going in.')?.[0] === 'not-theirs');
      if (!holds) v.customs.pop();
      ok('doors barred: said where it is not held fails', holds || sh(`Thunder. In ${V} the doors are barred when it thunders. Going in.`)?.[0] === 'not-held');
      ok('shelter-why: the reason given matches as for the line', chkShelWhy(p, p.in ? 'stay in out of the lightning' : 'go in out of the lightning', `it thundered, and in ${V} we bar the doors when it thunders`)?.[0] === (holds ? undefined : 'not-held') && chkShelWhy(p, p.in ? 'go in out of the lightning' : 'stay in out of the lightning', 'the storm came on at 01:00')?.[0] === 'in-or-out');
      S.shel = null; ok('shelter-said: once the shelter is over, the line fails', sh(`Thunder. In ${V} the doors are barred when it thunders. Going in.`)?.[0] === 'over');
      roofWho.set(p.id, t); ok('roof-said: the hour the roof over them was lit passes; another fails; none lit fails', chkRoofLit(p, T) === null && chkRoofLit(p, hm41(t + 1))?.[0] === 'wrong-time' && (roofWho.delete(p.id), chkRoofLit(p, T)?.[0] === 'no-bolt'));
      const mv = { id: -41, t, type: 'moved', text: '', who: [p.id], v: v.id, d: { hh: -41, n: 3, days: 2, home: 3, struck: ['b1', 'b1', 'b1'] } }; S.events.push(mv); p.away = -41;
      const said = (line) => { const m = line.match(RE_MOVED); return m ? chkMoved(p, m) : ['no match']; };
      ok('moved-said: the Chronicle\'s numbers pass; other numbers, or another village, fail', said(`Lightning has struck us three times in two days. We are leaving ${V}.`) === null && said(`Lightning has struck us four times in two days. We are leaving ${V}.`)?.[0] === 'wrong-count' && said('Leaving Nowhere with my family.')?.[0] === 'not-theirs');
      strikes41.set(-41, [[t - 30, 'b1'], [t - 20, 'b1'], [t - 10, 'b1']]);
      const mr = (d, text) => movedRes({ t, d: { hh: -41, ...d }, text });
      ok('moved-away: three strikes on their home in two days passes; a wrong count, a wrong span or too few fail', mr({ n: 3, days: 2 }, `The X household packed up and left ${V} for good by the road: lightning had struck their home three times in two days.`) === null
        && mr({ n: 2, days: 2 }, 'x their home twice in two days.')?.[0] === 'wrong-count' && mr({ n: 3, days: 2 }, `x their home three times in one day.`)?.[0] === 'wrong-days' && (strikes41.set(-41, [[t - 10, 'b1']]), mr({ n: 1, days: 1 }, 'x their home once in one day.'))?.[0] === 'too-few');
      strikes41.delete(-41); S.events.length = keep.nev; S.shel = keep.shel; p.shel = keep.pshel; p.away = keep.away; p.task = keep.task;
      if (w.said) { const b = { type: 'belief', text: `Ash told ${V} what it meant: wolves come for the greedy. They believe it. Hoarding is frowned on.` }; ok('saying-kept: a dropped saying is not told with its belief', !/Hoarding/.test(w.said(b)) && /They believe it\.$/.test(w.said(b)), w.said(b)); }
      if (w.customSaid) ok('saying-kept: nor with the custom; a kept one is', w.customSaid({ k: 'belief', b: 'starborn', text: 'They hold a child born under a falling star is marked. Star-born children are watched closely.' }) === 'They hold a child born under a falling star is marked.' && w.customSaid({ k: 'belief', b: 'storm-dead', text: 'X. Doors are barred when it thunders.' }) === 'X. Doors are barred when it thunders.');
      { // (build 50) a taboo told of the wrong death is told as the village tells it, with who did die there
        S.tales.push({ id: -50, truth: { name: 'Ywen' } }); const e = (n) => ({ id: -50, type: 'custom', t: S.t, text: `Since ${n} died there, no one from ${V} fells a tree at Cinder Field.`, because: [], d: { tale: -50 } });
        const right = w.said ? w.said(e('Ywen')) : e('Ywen').text, wrong = w.said ? w.said(e('Rubin')) : e('Rubin').text;
        ok('taboo-named: told of the one who died, it passes as written; told of another, it says who did die', tabooRes(e('Ywen'), right) === null && (!w.said || (wrong === `No one from ${V} fells a tree at Cinder Field. They tell that Rubin died there; it was Ywen.` && tabooRes(e('Rubin'), wrong) === null)) && tabooRes(e('Rubin'), e('Rubin').text)?.[0] === 'not-who-died', wrong);
        S.tales.pop();
      }
    }
    if (C.calmAt) { // (build 42) the blessings' rules on made-up lines
      const keep = { nev: S.events.length, task: p.task, sick: p.sick, qsick: q.sick, wk: S.weather.kind, pre: { ...calmPre42 } }, t = S.t, T = hm41(t), V = v.name;
      const l = w.hand ? w.hand().lightning : null, m0 = l ? l.m : 0;
      // calm-said
      const cev = (text) => ({ id: -420, t, type: 'calm', v: v.id, x: v.x + 1, z: v.z + 1, text, d: {} });
      S.weather.kind = 'rain';
      if (!(m0 > 1e-9)) {
        ok('calm-said: a storm on, broken up into rain at its hour, over the nearest village, passes', calmRes(cev(`The storm over ${V} broke up at ${T}, calmed by your hand, and only a light rain was left.`), { storm: true, m: 0 }, 0) === null, String(calmRes(cev(`The storm over ${V} broke up at ${T}, calmed by your hand, and only a light rain was left.`), { storm: true, m: 0 }, 0)));
        ok('calm-said: "broke up" with no storm on fails; "faded" with nothing gathering fails; a wrong count fails', calmRes(cev(`The storm over ${V} broke up at ${T}, calmed by your hand, and only a light rain was left.`), { storm: false, m: 0 }, 0)?.[0] === 'nothing-to-calm'
          && calmRes(cev(`The storm gathering over ${V} faded at ${T}, calmed by your hand.`), { storm: false, m: 0.4 }, 0)?.[0] === 'nothing-to-calm' && calmRes(cev(`The storm over ${V} broke up at ${T}, calmed by your hand, and only a light rain was left. Four came out from under their roofs.`), { storm: true, m: 0 }, 3)?.[0] === 'count');
        ok('calm-said: another hour fails; another village fails', calmRes(cev(`The storm over ${V} broke up at ${hm41(t + 1)}, calmed by your hand, and only a light rain was left.`), { storm: true, m: 0 }, 0)?.[0] === 'wrong-time' && calmRes(cev(`The storm over Nowhere broke up at ${T}, calmed by your hand, and only a light rain was left.`), { storm: true, m: 0 }, 0)?.[0] === 'where');
      }
      S.weather.kind = keep.wk;
      // calm-out
      S.events.push(cev(`The storm over ${V} broke up at ${T}, calmed by your hand, and only a light rain was left.`));
      p.task = { k: 'calmed', steps: [], i: 0 }; ok('calm-out: coming out at the hour of the calm passes; another hour fails', chkCalm(p, T) === null && chkCalm(p, hm41(t + 2))?.[0] === 'no-calm');
      p.task = { k: 'idle', steps: [], i: 0 }; ok('calm-out: said by one not coming out fails', chkCalm(p, T)?.[0] === 'not-coming-out');
      S.events.length = keep.nev;
      // warn-said
      const wev = (harm, n, on, text) => ({ id: -421, t, type: 'warned', v: v.id, x: v.x + 1, z: v.z + 1, text, d: { harm, n, on } });
      const head = `A white heron circled three times over ${V} at ${T}, sent by your hand.`;
      ok('warn-said: wolves 12 m off, said so, passes; said a fire fails; a wrong distance fails', warnRes(wev('wolves', 12, 0, `${head} ${V} took it as a warning: wolves were 12 m from ${V}.`), { k: 'wolves', n: 12 }) === null
        && warnRes(wev('fire', 12, 0, `${head} ${V} took it as a warning: a fire was burning 12 m from ${V}.`), { k: 'wolves', n: 12 })?.[0] === 'wrong-harm' && warnRes(wev('wolves', 30, 0, `${head} ${V} took it as a warning: wolves were 30 m from ${V}.`), { k: 'wolves', n: 12 })?.[0] === 'words');
      ok('warn-said: no harm coming, said so, passes; a harm said where none was fails', warnRes(wev('', 0, 0, `${head} ${V} could find no harm coming, and wondered what it meant.`), null) === null && warnRes(wev('storm', 0, 0, `${head} ${V} took it as a warning: a storm was gathering.`), null)?.[0] === 'no-harm');
      ok('warn-said: the store at nine days, said so, passes; a storm on said as gathering fails', warnRes(wev('hunger', 9, 0, `${head} ${V} took it as a warning: the store held nine days' food.`), { k: 'hunger', n: 9 }) === null && warnRes(wev('storm', 0, 0, `${head} ${V} took it as a warning: a storm was gathering.`), { k: 'storm', on: 1, n: 0 })?.[0] === 'wrong-harm');
      // warn-line and warn-why
      S.events.push(wev('wolves', 12, 0, `${head} ${V} took it as a warning: wolves were 12 m from ${V}.`)); const wl = (line, said = false) => { const m = line.match(RE_WARN); return m ? chkWarn(p, m, said) : ['no match']; };
      const own = vil(p)?.name === V;
      if (own) {
        ok('warn-line: the harm the Chronicle names passes; another harm fails; "nobody can say" fails', wl(`A white heron circled over ${V} at ${T}: wolves were near.`) === null && wl(`A white heron circled over ${V} at ${T}: a fire was burning near.`)?.[0] === 'wrong-harm' && wl(`A white heron circled over ${V} at ${T}. Nobody can say what it meant.`)?.[0] === 'wrong-harm');
        ok('warn-line: another hour fails (no heron then)', wl(`A white heron circled over ${V} at ${hm41(t + 3)}: wolves were near.`)?.[0] === 'no-heron');
        warnSeen42.set(`${p.id}:${t}`, { out: false, x: v.x, z: v.z }); ok('warn-line: said by one indoors or asleep as it came fails', wl(`A white heron circled over ${V} at ${T}: wolves were near.`)?.[0] === 'not-seen'); warnSeen42.delete(`${p.id}:${t}`);
        p.task = { k: 'idle', steps: [], i: 0 }; ok('warn-line: "Keeping watch" while doing nothing of the kind fails', wl(`A white heron circled over ${V} at ${T}: wolves were near. Keeping watch.`, true)?.[0] === 'not-watching' || p.age < ADULT);
        ok('warn-why: the Chronicle\'s distance passes; another fails; "nobody could say" fails', chkWarnWhy(p, 'keep watch for the wolves', `a white heron circled over ${V} at ${T}, and wolves were 12 m from ${V}`) === null && chkWarnWhy(p, 'keep watch for the wolves', `a white heron circled over ${V} at ${T}, and wolves were 20 m from ${V}`)?.[0] === 'wrong-harm' && chkWarnWhy(p, 'wonder at the heron', `a white heron circled over ${V} at ${T}, and nobody could say what harm it meant`)?.[0] === 'wrong-harm');
      }
      S.events.length = keep.nev;
      // heal-said and heal-line
      const k = ILL ? 'flux' : null;
      if (k) {
        const hev = (text, ids) => ({ id: -422, t, type: 'eased', text, d: { ill: ids } });
        p.sick = { k, s: 0, sev: 0.3, pk: 0.4, d: 2, eased: [t, -422, 0.6, 0.3] };
        const by = S.people.filter((c) => !c.gone && !c.asleep && c !== p && (p.in ? c.in === p.in && !c.io : !c.in && !c.io && dist(c, p) < 4));
        const saw = by.length ? `. ${by[0].name}${by.length > 1 ? ` and ${WORDS[by.length - 1] || by.length - 1} ${by.length > 2 ? 'others' : 'other'}` : ''} saw it` : '';
        ok('heal-said: the one eased by it, named with the illness, and who saw it, passes', healRes(hev(`At ${T}, by your hand, ${p.name}'s flux eased${saw}.`, [p.id])) === null, String(healRes(hev(`At ${T}, by your hand, ${p.name}'s flux eased${saw}.`, [p.id]))));
        ok('heal-said: the wrong illness fails; a case not eased by it fails; nobody said to see it, when somebody did, fails', healRes(hev(`At ${T}, by your hand, ${p.name}'s cough eased${saw}.`, [p.id]))?.[0] === 'misnamed'
          && healRes({ ...hev(`At ${T}, by your hand, ${p.name}'s flux eased${saw}.`, [p.id]), id: -423 })?.[0] === 'not-eased' && (!by.length || healRes(hev(`At ${T}, by your hand, ${p.name}'s flux eased.`, [p.id]))?.[0] === 'saw-it'));
        const el = (line, who = p, said = false) => { const m = line.match(RE_EASED); return m ? chkEased(who, m, said) : ['no match']; };
        p.task = { k: 'eased', steps: [], i: 0 }; ok('heal-line: "My flux eased" at its hour, sitting up, passes; another hour fails; another illness fails', el(`My flux eased at ${T}. Sitting up.`) === null && el(`My flux eased at ${hm41(t + 1)}.`)?.[0] === 'not-eased' && el(`My cough eased at ${T}.`)?.[0] === 'not-eased');
        p.task = { k: 'idle', steps: [], i: 0 }; ok('heal-line: "Sitting up" while not sitting up fails', el(`My flux eased at ${T}. Sitting up.`)?.[0] === 'not-sitting-up');
        if (q) ok('heal-line: one beside the eased one saw it; one far off did not', el(`Saw ${p.name}'s flux ease at ${T}.`, q, true)?.[0] === ((p.in ? q.in === p.in : !q.in && dist(q, p) < 4.05) ? undefined : 'not-beside') && (!far || el(`Saw ${p.name}'s flux ease at ${T}.`, far, true)?.[0] === 'not-beside'));
        eased42.delete(p.id);
      }
      p.task = keep.task; p.sick = keep.sick; Object.assign(calmPre42, keep.pre);
    }
    if (C.harvestIn) { // (build 40) the gifts' rules on made-up lines
      const A = { id: 1, name: 'Ash', x: 50, z: 50, pop: 20, food: 20 * 3.05 * 200, eaters: 20, days: 200 }, B = { id: 2, name: 'Bry', x: 80, z: 50, pop: 10, food: 10 * 3.05 * 600, eaters: 10, days: 600 }, C2 = { id: 3, name: 'Cal', x: 200, z: 50, pop: 9, food: 0, eaters: 9, days: 0 };
      const before = new Map([[1, A], [2, B], [3, C2]]), dd = { n: 4, corn: 0 }, DA = Math.round(lastsOf(A, dd)), DB = Math.round(lastsOf(B, dd));
      const hh = (type, to, days, at, text) => ({ type, d: { days, harvest: 300, n: 4, corn: 0, asked: 1, to, at }, text });
      ok('household-store: sent on to the nearest village that can, with its days, passes; taken in short of the harvest fails; turned away while one could take them fails', householdRes(hh('stranger', 2, DA, DB, `Ash sent them on to Bry: with them its store would last ${DA} days, and the harvest is three hundred days off.`), before, 300) === null && householdRes(hh('stranger', 1, DA, 0, `Ash took them in: with them the store will last ${DA} days.`), before, 300)?.[0] === 'taken-short' && householdRes(hh('refused', 0, DA, 0, `Ash turned them away: with them the store would last ${DA} days.`), before, 300)?.[0] === 'someone-could');
      ok('household-store: the wrong number of days fails', householdRes(hh('refused', 0, DA + 9, 0, `with them the store would last ${DA + 9} days`), before, 300)?.[0] === 'wrong-days');
      const pl = (v, d0, d1) => ({ v, d: { d0, d1 }, text: `Cal's store holds ${d1} days' food now; it held ${d0}.` });
      ok('bounty-fed: the hungriest near, with its days before and after, passes; another village, or the wrong days, fails', plentyRes(pl(3, 0, 20), before, [190, 50], 20.2) === null && plentyRes(pl(2, 400, 420), before, [190, 50], 420)?.[0] === 'not-the-hungriest' && plentyRes(pl(3, 0, 20), before, [190, 50], 25)?.[0] === 'wrong-after');
      const pk = { t0: S.t - 30, fed: undefined, raids: 0 };
      ok('wolves-hills: "nothing left to hunt" passes after a day with no deer near and fails with deer near; "a night\'s raiding" fails with none', hillsRes({ text: 'The wolf pack set off back to the hills: there was nothing left here to hunt.' }, pk, 0, false) === null && hillsRes({ text: 'The wolf pack set off back to the hills: there was nothing left here to hunt.' }, pk, 3, false)?.[0] === 'deer-near' && hillsRes({ text: 'The wolf pack set off back to the hills: a night\'s raiding had not fed them.' }, { ...pk, raids: 0 }, 0, false)?.[0] === 'raids');
    }
    const pm = 'Playing with Ivo, Pell and Mila by Mother.'.match(RE_PLAY);
    ok('play: a list and a carer are read', pm && listOf(pm[1]).join('|') === 'Ivo|Pell|Mila' && pm[2] === ' by Mother');
    ok('numbers: counts in words are read, up to a hundred ("twenty-one others" is 21, "one was sitting" is 1)', count('twenty-one others') === 21 && count('twenty others') === 20 && count('3 others') === 3 && wordNum('one') === 1 && wordNum('forty-five') === 45 && count('Ivo') < 0);
    ok('play: "on the green" is read', 'Playing with Ivo on the green.'.match(RE_PLAY)?.[2] === ' on the green' && playNames('Playing with Ivo and Mila by Father.').join('|') === 'Ivo|Mila');
    ok('play: counts and names told apart', count('3 others') === 3 && count('two others') === 2 && count('Ivo') === -1);
    const d = Math.floor(S.t / 24), fake = (t) => ({ name: 'Test', seen: { t } }), yEve = d * 24 - 4;             // a look at 20:00 the day before
    ok('ago: "earlier today" of a look the evening before fails', (chkAgo(fake(yEve), 'The jar had water in it earlier today.') || [])[0] === 'the-day-before');
    ok('ago: "last night" and "yesterday" of it pass', chkAgo(fake(yEve), 'The jar had water in it last night.') === null && chkAgo(fake(yEve), 'There was food in the store yesterday.') === null);
    ok('ago: a look made this very moment put back in the day ("earlier today") fails; "just now" passes', (chkAgo(fake(S.t - 0.001), 'Fetch water: the water jar was low when I looked earlier today.') || [])[0] === 'this-moment' && chkAgo(fake(S.t - 0.001), 'Thirsty. The jar had water in it just now.') === null);
    ok('ago: "when I looked" with no time word is read; of a look made as they chose it passes, of one two hours before fails', bareLook('Fetch water: the water jar was low when I looked.') && !bareLook('Fetch water: the water jar was low when I looked this morning.') && !bareLook('when I looked at Ivo') && chkBare(fake(0), S.t - 0.01, S.t) === null && (chkBare(fake(0), S.t - 2, S.t) || [])[0] === 'not-this-moment' && (chkBare(fake(0), -1e9, S.t) || [])[0] === 'never-looked');
    ok('ago: "a few days ago" wants 2-6 days', chkAgo(fake(yEve - 72), 'There was food in the store a few days ago.') === null && chkAgo(fake(yEve), 'There was food in the store a few days ago.') !== null);
    { const me = fake(S.t - 30);                                                                  // a person whose last look is older than the one a line was said from
      ok('ago shown: the time word is held to the sighting the line was said from', chkAgo(me, 'The jar had water in it last night.', yEve) === null && (chkAgo(me, 'The jar had water in it last night.') || [])[0] !== undefined);
      ok('ago shown: "just now" said an hour and a half before fails', (chkAgo(me, 'Thirsty. The jar had water in it just now.', S.t - 1.5) || [])[0] === 'same-day');
      ok('ago shown: a line keeps its key when midnight moves its time word on', agoKey('Fell a tree: the woodpile was down to 6 when I looked this morning.') === agoKey('Fell a tree: the woodpile was down to 6 when I looked yesterday.') && agoKey('I have not looked in the store since this morning') === agoKey('I have not looked in the store since yesterday') && agoKey('I have not looked in the store since yesterday') === agoKey('I have not looked in the store for days')); }
    ok('store: "the store was well stocked" is a past claim, held to the sighting', (() => { const sv = { t: S.t - 0.2, food: 1e6, stew: 0, water: 9, wood: 9 }, thin = { ...sv, food: 1 }; const t = 'Gather: there is a winter to lay in for, though the store was well stocked when I looked this morning.'; return chkStore({ ...p, seen: sv }, t) === null && chkStore({ ...p, seen: sv }, t, true) === null && (chkStore({ ...p, seen: thin }, t, true) || [])[0] === 'beyond-knowledge'; })());
    const own = { t: S.t - 3 }, told = { t: S.t - 3 }; seenSrc.set(own, 'own'); seenSrc.set(told, 'told');
    ok('looked: my own look passes, a told one and none fail', chkLooked({ name: 'T', seen: own }, 'the store was empty when I looked') === null && (chkLooked({ name: 'T', seen: told }, 'when I last looked') || [])[0] === 'told-not-seen' && (chkLooked({ name: 'T', seen: { t: -1e9 } }, 'when I last looked') || [])[0] === 'never-looked');
    { const mine = { t: S.t - 0.01, by: 1 }, theirs = { t: S.t - 0.005, by: 2, from: 2 }, me = { name: 'T', id: 1, seen: theirs }, why = 'the store was empty when I looked'; seenSrc.set(mine, 'own'); seenSrc.set(theirs, 'told');
      const alone = storeWhy(me, why); weighed.set(me, { ms: S.ms, f: new Map(), seen: mine }); const talked = storeWhy(me, why); weighed.set(me, { ms: S.ms - 1, f: new Map(), seen: mine }); const later = storeWhy(me, why);
      ok('looked: a reason worded from my own look as I weighed it passes though a talk that moment brought another\'s sighting; with no such look, or one weighed before, it fails', talked.ago === null && talked.looked === null && talked.s === mine && (alone.looked || [])[0] === 'told-not-seen' && (later.looked || [])[0] === 'told-not-seen', JSON.stringify([alone, talked, later].map((x) => [x.ago, x.looked]))); }
    ok('roof: a lower-case reason fails', (chkRoof(p, 'i am tired of sleeping under canvas', true) || [])[0] === 'lower-case-i');
    ok('going: on-the-way lines are read', ['Thirsty. Going to the well.', 'Nothing pressing. Walking out to the edge of the wood.', 'Wolves! Running for shelter.', 'Going to play.'].every((t) => RE_GOING.test(t)) && !['Playing on my own.', 'Ongoing to the well.', 'Drinking at the well.'].some((t) => RE_GOING.test(t)));
    ok('asks: past asks are read', 'Asa asked me to play.'.match(ASKED)?.[1] === 'Asa' && 'Asked Ivo and Pell to play.'.match(ASKED)?.[2] === 'Ivo and Pell');
    ok('by-the-fire: a quoted tale is not a claim', !SAY.find((r) => r.id === 'by-the-fire').re.test('“They were wed by the fire of Emberwick.”') && SAY.find((r) => r.id === 'by-the-fire').re.test('Sitting by the fire.'));
    ok('named-near: what is said aloud at a debate is a quote, and one named in it need not be near; the same words unquoted are a claim (build 69)', chkNamed(p, null, `Speaking for it: "There is bad blood between ${far.name} and me. One long hearth would make us sit down together at last."`) === null && chkNamed(p, null, `There is bad blood between ${far.name} and me.`) !== null);
    ok('named-near: a quoted tale is not a claim', chkNamed(p, null, `“${far.name} came out of the wild.”`) === null && chkNamed(p, null, `${far.name} is over there.`) !== null);
    { const sv = { t: S.t - 0.2, food: 900, stew: 0, water: 1, wood: 6, grain: 0 }, me = { ...p, seen: sv };
      ok('store: a past claim from my own sighting passes when said, a wrong figure fails', chkStore(me, 'Fell a tree: the woodpile was down to 6 when I looked just now.', true) === null && (chkStore(me, 'Fell a tree: the woodpile was down to 9 when I looked just now.', true) || [])[0] === 'beyond-knowledge' && chkStore(me, 'Fell a tree: the woodpile was down to 9 when I looked just now.') === null);
      ok('store: "the water jar was nearly dry" is read as its own claim', chkStore(me, 'the water jar was nearly dry when I looked just now', true) === null && (chkStore(me, 'the water jar was dry when I looked just now', true) || [])[0] === 'beyond-knowledge'); }
    ok('named-near: a sighting passed on is not a claim about now', chkNamed(p, null, `Thirsty. ${far.name} said the jar had water in it this morning.`) === null && chkNamed(p, null, `Fetch water: the water jar was low when ${far.name} looked this morning.`) === null);
    ok('roof: a reason that keeps its capital "I" passes', chkRoof(p, 'I have no roof of my own', true) === null);
    ok('pick: plans set by others and failed plans are mapped', expectK('stand a moment and think again')?.[0] === 'idle' && expectK('go and listen')?.[0] === 'listen' && expectK('call on Ivo')?.[0] === 'idle' && expectK('run for shelter')?.[0] === 'flee');
    { // Rules a lived run may never meet (lines the sim no longer says, rare incidents) and the ones added for the calls, the
      // children's play and the rows, tried on staged scenes: real people in this world, a field or two set for the moment
      // and put back after (nothing steps the world between), and the lines fed through the same reading as a lived run's.
      const tweak = (o, kv, fn) => { const old = {}; for (const k in kv) { old[k] = o[k]; o[k] = kv[k]; } try { return fn(); } finally { Object.assign(o, old); } };
      const tweaks = (list, fn) => list.length ? tweak(list[0][0], list[0][1], () => tweaks(list.slice(1), fn)) : fn();
      const R = (id) => run.rules[id], ev = (id, fn) => { const r = R(id), e0 = r.events, b0 = r.badEvents, s0 = { ...r.subs }; fn(); const sub = Object.keys(r.subs).find((k) => r.subs[k] !== (s0[k] || 0)); return [r.events - e0, r.badEvents - b0, sub || null]; };
      const sayF = (id, p, text) => { const r = SAY.find((x) => x.id === id), m = text.match(r.re); return m ? r.f(p, m, text) : 'no match'; };
      const doing = (secs, act, extra = {}) => ({ k: 'idle', i: 0, t0: S.ms, t1: S.ms + secs * 1000, steps: [['do', secs, act]], ...extra });
      const near = [q, r].sort((a, b) => dist(p, a) - dist(p, b))[0], others = atFire(v, null, true).filter((x) => x !== p && x !== near);
      const asleep = (list) => list.map((x) => [x, { asleep: true }]), by = { x: p.x + 1.2, z: p.z, leg: null, in: 0, io: null, asleep: false };      // (by: the other set down a stride from me)
      // witness-awake: incidents staged as the day's round would write them, read against who was about just before it
      { const b = whoWasAbout(), qa = at(q), cart = S.cart, tr = (o) => witness({ type: 'trader', who: [q.id], text: `The trader left ${q.name} a tale.` }, o);
        S.cart = { ...(cart || {}), x: qa[0] + 2, z: qa[1] }; let t1, t2, t3, t4;
        try { t1 = tr(b); const b2 = new Map(b); b2.set(q.id, { ...b.get(q.id), asleep: true }); t2 = tr(b2); S.cart.x = qa[0] + 40; t3 = tr(b); } finally { S.cart = cart; }
        t4 = witness({ type: 'starfall', who: [q.id], x: Math.floor(qa[0] + 20), z: Math.floor(qa[1]), text: `A star fell by ${v.name}. ${q.name} was first to reach it.` }, b);
        ok('witness-awake: an awake witness by the cart passes; asleep, too far, and "first to reach it" before reaching it fail', t1 === null && t2?.[0] === 'asleep' && t3?.[0] === 'too-far' && t4?.[0] === 'said-before-reaching', JSON.stringify([t1, t2, t3, t4].map((x) => x && x[0])));
        // the finder's entry in the sim's own words (FX.star); and a star seen fall from 30 m awake, its crash heard from 60 m asleep
        const sz = Math.floor(qa[1]), t5 = witness({ type: 'starfall', who: [q.id], x: Math.floor(qa[0] + 20), z: sz, text: `${q.name} was first to reach the star that fell near ${v.name}: a lump of sky-iron, still warm.` }, b);
        const fell45 = (o) => witness({ type: 'starfall', who: [q.id], x: Math.floor(qa[0] + 45), z: sz, text: `A star fell out of the night near ${v.name}.` }, o), t6 = fell45(b), bs = new Map(b); bs.set(q.id, { ...b.get(q.id), asleep: true }); const t7 = fell45(bs);
        ok('witness-awake: the finder\'s entry in the sim\'s words ("was first to reach the star that fell ...") written before they reach it fails; one awake 45 m off did not see it fall (30 m), one asleep there was woken (60 m)', t5?.[0] === 'said-before-reaching' && t6?.[0] === 'too-far' && t7 === null, JSON.stringify([t5, t6, t7].map((x) => x && x[0]))); }
      // named-near and the healer's job line: the patient is named wherever they are; the line is read as what it says
      { const line = `Tend ${far.name}: ${far.name} is in a bad way.`, plan = { k: 'heal', i: 0, t0: S.ms, steps: [['go', p.x + 0.5, p.z], ['fx', 'tendee', far.id]] }, hurt = [{ sev: 0.6, ev: 0 }];      // (walking to where X was: X has walked off since)
        const a = tweaks([[p, { task: plan }], [far, { wounds: hurt }]], () => chkNamed(p, null, line)), b = tweaks([[p, { task: plan }], [far, { wounds: [], sick: null }]], () => chkNamed(p, null, line)), c = tweak(far, { wounds: hurt }, () => chkNamed(p, null, line));
        ok('named-near: a healer\'s "Tend X: X is in a bad way." passes with X walked off far from where the healer is going, while their plan is to tend X and X is hurt; with X well, or no tending under way, it fails', a === null && b?.[0] === 'tend-well' && c?.[0] === 'tend-no-plan' && chkNamed(p, null, `${far.name} is in a bad way.`) !== null, JSON.stringify([a, b, c].map((x) => x && x[0]))); }
      // begun-tale: a thought of a tale begun, with a telling at this fire and with none
      { const t = `${q.name} has begun a tale. Mine can wait.`, a = ev('begun-tale', () => tweak(v, { telling: { by: q.id, until: S.t + 1, tale: 0 } }, () => onNote(p, [S.ms, t]))), b = ev('begun-tale', () => tweak(v, { telling: null }, () => onNote(p, [S.ms, t])));
        ok('begun-tale: a telling under way passes, none fails', a[0] === 1 && a[1] === 0 && b[1] === 1 && b[2] === 'not-telling', JSON.stringify([a, b])); }
      // went-off: the host stays at the spot (fails), goes in (passes, as "went in"), is walking off (passes as "went off", fails
      // as "went in"); "had to go" (a reason the caller cannot know) fails
      { const t = `${near.name} went off.`, ti = `${near.name} went in.`, stay = ev('went-off', () => tweak(near, { ...by, task: doing(600, 'sit') }, () => onNote(p, [S.ms, t]))),
          goIn = ev('went-off', () => tweak(near, { ...by, task: { ...doing(5, 'idle'), steps: [['do', 5, 'idle'], ['in', 0]] } }, () => onNote(p, [S.ms, ti]))),
          off = ev('went-off', () => tweak(near, { ...by, task: { ...doing(5, 'idle'), steps: [['do', 5, 'idle'], ['go', p.x + 20, p.z]] } }, () => onNote(p, [S.ms, t]))),
          offIn = ev('went-off', () => tweak(near, { ...by, task: { ...doing(5, 'idle'), steps: [['do', 5, 'idle'], ['go', p.x + 20, p.z]] } }, () => onNote(p, [S.ms, ti]))),
          must = ev('went-off', () => tweak(near, { ...by, task: { ...doing(5, 'idle'), steps: [['do', 5, 'idle'], ['go', p.x + 20, p.z]] } }, () => onNote(p, [S.ms, `${near.name} had to go.`])));
        ok('went-off: a host who stays fails; going in passes as "went in"; walking off passes as "went off" and fails as "went in"; "had to go" fails', stay[1] === 1 && stay[2] === 'host-stayed' && goIn[0] === 1 && goIn[1] === 0 && off[0] === 1 && off[1] === 0 && offIn[2] === 'not-in' && must[2] === 'necessity', JSON.stringify([stay, goIn, off, offIn, must])); }
      // quiet-door / door-company / door-seen: who sits at my door, as the reason is weighed, and whether I can see it
      { const hm = C.home(p), d = hm && C.door(hm);
        if (d) {
          // (one sitting at my door holds a place there, as anyone sat down at a door does; one 40 m off holds none)
          const me = { x: d[0] + 2, z: d[1] + 1, leg: null, in: 0, io: null, asleep: false }, atDoor = { x: d[0] + 0.6, z: d[1] + 0.3, leg: null, in: 0, io: null, asleep: false, task: doing(600, 'sit', { spot: [`door:${hm.id}`, 0, d[0] + 0.6, d[1] + 0.3] }) }, away = { ...atDoor, x: d[0] + 40, task: doing(600, 'sit') };
          // (the fire put well away from the door for these: the door of the one tried may be a stride from it)
          const far0 = [vil(p), { x: d[0] + 30, z: d[1] + 30 }];
          const why = (text) => [['sit at my own door', 0.6, text]], q1 = ev('quiet-door', () => tweaks([[p, me], [near, atDoor], far0], () => onWhy(p, why('it was quiet at my own door')))), q2 = ev('quiet-door', () => tweaks([[p, me], [near, away], far0], () => { const keep = S.people.filter((x) => x !== p && x !== near && !x.gone && !x.in && Math.hypot(at(x)[0] - d[0], at(x)[1] - d[1]) < 3.5); return tweaks(keep.map((x) => [x, { asleep: true }]), () => onWhy(p, why('it was quiet at my own door'))); }));
          const c1 = ev('door-company', () => tweaks([[p, me], [near, atDoor], far0], () => onWhy(p, why(`${near.name} was at my door`)))), c2 = ev('door-company', () => tweaks([[p, me], [near, away], far0], () => onWhy(p, why(`${near.name} was at my door`))));
          const s1 = ev('door-seen', () => tweaks([[p, { ...me, x: d[0] + 45 }], [near, atDoor]], () => onWhy(p, why(`${near.name} was at my door`))));
          // (and one sitting by the fire, a fire close by the door, 1.6 m from it: company beside the door, so "quiet" fails)
          const fx = { x: d[0] + 1.5, z: d[1] + 0.5, leg: null, in: 0, io: null, asleep: false, act: 'sit', village: p.village, task: doing(600, 'sit', { spot: ['seat:0', 0, d[0] + 1.5, d[1] + 0.5] }) };
          const q3 = ev('quiet-door', () => tweaks([[p, me], [near, fx], [vil(p), { x: d[0] + 1.5 - 0.5 - 1.5, z: d[1] + 0.5 - 0.5 }]], () => { const keep = S.people.filter((x) => x !== p && x !== near && !x.gone && !x.in && Math.hypot(at(x)[0] - d[0], at(x)[1] - d[1]) < 3.5); return tweaks(keep.map((x) => [x, { asleep: true }]), () => onWhy(p, why('it was quiet at my own door'))); }));
          ok('quiet-door: quiet with somebody at my door fails, with nobody passes; with people by a fire beside the door fails', q1[1] === 1 && q1[2] === 'company' && q2[0] === 1 && q2[1] === 0 && q3[2] === 'fire-beside', JSON.stringify([q1, q2, q3]));
          ok('door-company: naming one at my door passes, one 40 m off fails', c1[0] === 1 && c1[1] === 0 && c2[2] === 'not-there', JSON.stringify([c1, c2]));
          ok('door-seen: a reason about my door from 45 m off is beyond what I can see', s1[1] === 1 && s1[2] === 'out-of-sight', JSON.stringify(s1));
        } else ok('quiet-door: a homed person to try it on', false, `${p.name} has no home`);
      }
      // play-waiting / play-moving: waiting for one in my game still walking over, close by, passes; one already there, or in
      // another game, fails; a game moving over by the fire passes going there and fails going elsewhere
      { const g = (x, extra) => [x, { ...(x === near ? by : {}), leg: null, task: { ...doing(120, 'cheer'), k: 'play', game: 'test-w', ...extra } }];
        const w1 = tweaks([g(p, { here: 1 }), g(near, { here: 0 })], () => sayF('play-waiting', p, `Waiting for ${near.name} to play.`)), w2 = tweaks([g(p, { here: 1 }), g(near, { here: 1 })], () => sayF('play-waiting', p, `Waiting for ${near.name} to play.`)), w3 = tweaks([g(p, { here: 1 }), g(near, { here: 0, game: 'other' })], () => sayF('play-waiting', p, `Waiting for ${near.name} to play.`));
        const vv = vil(p), fire = [vv.x + 0.5, vv.z + 2], walk = (x, z) => [p, { leg: null, task: { k: 'play', game: 'test-m', i: 0, t0: 0, t1: 0, steps: [['go', x, z], ['fx', 'playing'], ['do', 60, 'cheer']] } }];
        const m1 = tweaks([walk(fire[0] + 1, fire[1] + 3.5)], () => sayF('play-moving', p, 'Going over by the fire to play on.')), m2 = tweaks([walk(fire[0] + 30, fire[1])], () => sayF('play-moving', p, 'Going over by the fire to play on.')), m3 = tweaks([walk(fire[0] + 1, fire[1])], () => sayF('play-moving', p, 'Going over by the fire to play on.'));
        ok('play-waiting: one of my game walking over beside me passes; one there already, or of another game, fails', w1 === null && w2?.[0] === 'already-there' && w3?.[0] === 'not-in-my-game', JSON.stringify([w1, w2, w3]));
        ok('play-moving: going over to the fire\'s side, clear of it, passes; going 30 m off, or in among the fire and its seats, fails', m1 === null && m2?.[0] === 'not-by-the-fire' && m3?.[0] === 'in-the-fire', JSON.stringify([m1, m2, m3])); }
      // bowl-pot: "Taking a bowl from the pot." said with a bowl taken passes; said with none taken (the pot found empty) fails
      { const lift = (extra) => [p, { leg: null, ...extra, task: { ...doing(20, 'lift'), k: 'eat', ...(extra.bowl ? { bowl: 1 } : {}) } }];
        const b1 = tweaks([lift({ meal: 'stew', bowl: 1 })], () => sayF('bowl-pot', p, 'Taking a bowl from the pot.')), b2 = tweaks([lift({ meal: null })], () => sayF('bowl-pot', p, 'Taking a bowl from the pot.'));
        ok('bowl-pot: said with a bowl taken from the pot passes; with none taken fails', b1 === null && b2?.[0] === 'no-bowl', JSON.stringify([b1, b2])); }
      // a child's "Mother" is read as their own mother, in a line naming her and in hers naming them
      { const kid = S.people.find((x) => !x.gone && x.age < ADULT && x.mother && S.people.some((m) => m.id === x.mother && !m.gone)), mum = kid && S.people.find((m) => m.id === kid.mother);
        ok('Mother: a child\'s "Mother" names its own mother; her line naming the child names it to them', !kid || (named('Mother', kid) === mum && saysName(mum, kid, `Talking with ${kid.name}.`) && saysName(kid, mum, 'Talking with Mother.') && !saysName(kid, mum, 'Talking with Father.')), kid ? `${kid.name} and ${mum.name}` : 'no child with a mother here'); }
      // not-home-in-sight / waiting-in-sight / call-end: the friend in plain sight is not "not at home", nor waited for; "had gone off" of one still here fails
      { const nh = ev('not-home-in-sight', () => tweak(near, by, () => onNote(p, [S.ms, `${near.name} was not at home.`]))), nh2 = ev('not-home-in-sight', () => tweak(near, { ...by, in: 1 }, () => onNote(p, [S.ms, `${near.name} was not at home.`])));
        ok('not-home-in-sight: a friend out and awake in sight fails, one indoors passes', nh[1] === 1 && nh[2] === 'in-sight' && nh2[0] === 1 && nh2[1] === 0, JSON.stringify([nh, nh2]));
        { const hid = 999998, call = { ...doing(60, 'sit'), steps: [['do', 60, 'sit'], ['fx', 'call', near.id, hid, 600, 60, 1]] }, door = (h) => ({ ...by, in: 0, io: [h, -1, S.ms - 1000, S.ms + 1200] });
          const nd = ev('not-home-in-sight', () => tweaks([[p, { task: call }], [near, door(hid)]], () => onNote(p, [S.ms, `${near.name} was not at home.`]))), no = ev('not-home-in-sight', () => tweaks([[p, { task: call }], [near, door(hid + 1)]], () => onNote(p, [S.ms, `${near.name} was not at home.`])));
          ok('not-home-in-sight: a friend coming out of their own door fails, one coming out of another passes', nd[1] === 1 && nd[2] === 'in-doorway' && no[0] === 1 && no[1] === 0, JSON.stringify([nd, no])); }
        ok('waiting-in-sight: "Waiting for X at her door." with X in sight fails, indoors passes', (tweak(near, by, () => sayF('waiting-in-sight', p, `Waiting for ${near.name} at her door.`)) || [])[0] === 'in-sight' && tweak(near, { ...by, in: 1 }, () => sayF('waiting-in-sight', p, `Waiting for ${near.name} at her door.`)) === null);
        const off = ev('call-end', () => tweak(near, { ...by, task: doing(600, 'sit') }, () => onNote(p, [S.ms, `${near.name} had gone off.`]))), gone = ev('call-end', () => tweak(near, { ...by, x: p.x + 30 }, () => onNote(p, [S.ms, `${near.name} had gone off.`]))), sl = ev('call-end', () => tweak(near, by, () => onNote(p, [S.ms, `${near.name} was asleep.`])));
        ok('call-end: "had gone off" of one still beside me fails, of one 30 m off passes; "was asleep" of one awake fails', off[1] === 1 && off[2] === 'still-here' && gone[0] === 1 && gone[1] === 0 && sl[1] === 1 && sl[2] === 'awake', JSON.stringify([off, gone, sl])); }
      // coming-home / coming-home-said: the friend in sight walking a walk that ends at this door passes; one walking off elsewhere fails
      { const hid = 999999, me = at(p), call = { ...doing(60, 'sit'), steps: [['do', 60, 'sit'], ['fx', 'call', near.id, hid, 600, 60, 1]] }, walk = (x, z) => ({ ...by, x: p.x + 8, leg: [p.x + 8, p.z, S.ms - 1000, x, z, S.ms + 9000], task: { ...doing(10, 'walk'), steps: [['go', x, z]] } });
        const home = tweaks([[p, { task: call }], [near, walk(me[0] + 1, me[1])]], () => [sayF('coming-home', p, `${near.name} is coming home.`), ev('coming-home-said', () => onNote(p, [S.ms, `${near.name} is coming home.`]))]);
        const away = tweaks([[p, { task: call }], [near, walk(me[0] + 30, me[1])]], () => [sayF('coming-home', p, `${near.name} is coming home.`), ev('coming-home-said', () => onNote(p, [S.ms, `${near.name} is coming home.`]))]);
        ok('coming-home: walking home to this door passes, walking off elsewhere fails, as line and as thought', home[0] === null && home[1][0] === 1 && home[1][1] === 0 && away[0]?.[0] === 'not-homeward' && away[1][2] === 'not-homeward', JSON.stringify([home, away]));
        // (40 m off on a walk home, out of sight by day or night: the line holds, the thought, which needs them seen, fails)
        const hid2 = tweaks([[p, { task: call }], [near, { ...walk(me[0] + 1, me[1]), x: p.x + 40, leg: [p.x + 44, p.z, S.ms - 1000, me[0] + 1, me[1], S.ms + 9000] }]], () => [sayF('coming-home', p, `${near.name} is coming home.`), ev('coming-home-said', () => onNote(p, [S.ms, `${near.name} is coming home.`]))]);
        ok('coming-home: 40 m off and walking home, the line holds and the thought (not seen) fails', hid2[0] === null && hid2[1][2] === 'not-in-sight', JSON.stringify(hid2)); }
      // call-in-sight: read as weighed (the weighing empties p.why first): a friend indoors when weighed and out beside me by the
      // time the reasons are written passes; one out beside me when weighed (not sitting out at their own door) fails
      { const rel = { ...p.rel, [near.id]: { ...(p.rel[near.id] || {}), a: 0.9 } }, r = [[`call on ${near.name}`, 1, `${near.name} was a friend, and at home`]];
        const wIn = ev('call-in-sight', () => tweak(p, { rel, in: 0, io: null }, () => { tweak(near, { ...by, in: 1 }, () => onWhy(p, [])); return tweak(near, by, () => onWhy(p, r)); }));
        const wOut = ev('call-in-sight', () => tweak(p, { rel, in: 0, io: null }, () => { tweak(near, by, () => onWhy(p, [])); return tweak(near, by, () => onWhy(p, r)); }));
        ok('call-in-sight: read as weighed: indoors when weighed passes though beside me now; out beside me when weighed fails', wIn[0] === 1 && wIn[1] === 0 && wOut[1] === 1 && wOut[2] === 'in-sight', JSON.stringify([wIn, wOut])); }
      // good-talk-real / word-near: a good talk only after a talk step with the other beside me; a word with one far off fails
      { const t = `Had a good talk with ${near.name}.`, a = ev('good-talk-real', () => tweaks([[p, { task: doing(10, 'talk') }], [near, by]], () => onNote(p, [S.ms, t]))), b = ev('good-talk-real', () => tweaks([[p, { task: doing(600, 'sit') }], [near, by]], () => onNote(p, [S.ms, t]))), c = ev('good-talk-real', () => tweaks([[p, { task: doing(10, 'talk') }], [near, { ...by, x: p.x + 9 }]], () => onNote(p, [S.ms, t])));
        ok('good-talk-real: after a talk step with them beside me passes; with no talk, or with them 9 m off, fails', a[0] === 1 && a[1] === 0 && b[2] === 'no-talk-seen' && c[2] === 'apart', JSON.stringify([a, b, c]));
        const wn = ev('word-near', () => tweak(near, by, () => onNote(p, [S.ms, `Had a word with ${near.name}.`]))), wf = ev('word-near', () => onNote(p, [S.ms, `Had a word with ${far.name} in passing.`]));
        ok('word-near: a word with one beside me passes, with one far off fails', wn[0] === 1 && wn[1] === 0 && wf[1] === 1 && wf[2] === 'far', JSON.stringify([wn, wf]));
        // word-seen: a word thought of as both talk steps end passes; the other not at it, or no talk step of mine, fails
        // (words the world had pending this moment are set aside while these are tried, and put back after: they are read
        // once the moment is over, as ever)
        { const tw = `Had a word with ${near.name}.`, was = [talkedAt.get(p.id), talkedAt.get(near.id)], pend = wordsSaid.splice(0);
          const once = (pT, qT) => ev('word-seen', () => { talkedAt.set(p.id, pT); talkedAt.set(near.id, qT); tweak(near, by, () => { onNote(p, [S.ms, tw]); resolveWords(); }); });
          const a1 = once(S.ms, S.ms), b1 = once(S.ms, S.ms - 60000), c1 = once(S.ms - 60000, S.ms);
          for (const [x, t0] of [[p, was[0]], [near, was[1]]]) { if (t0 == null) talkedAt.delete(x.id); else talkedAt.set(x.id, t0); }
          ok('word-seen: both talk steps ending as it is thought passes; the other not at it, or no talk step of mine, fails', a1[0] === 1 && a1[1] === 0 && b1[2] === 'other-not-at-it' && c1[2] === 'no-talk-step', JSON.stringify([a1, b1, c1]));
          // (the other called away in the middle of it: my talk step cut short this moment, theirs gone with their plan)
          const d1 = ev('word-seen', () => { talkedAt.set(p.id, S.ms); talkedAt.set(near.id, S.ms - 60000); tweak(p, { task: { ...(p.task || doing(5, 'idle')), talk: 0 } }, () => tweak(near, by, () => { onNote(p, [S.ms, tw]); resolveWords(); })); });
          for (const [x, t0] of [[p, was[0]], [near, was[1]]]) { if (t0 == null) talkedAt.delete(x.id); else talkedAt.set(x.id, t0); }
          ok('word-seen: a talk cut short by the other being called away that moment passes', d1[0] === 1 && d1[1] === 0, JSON.stringify(d1)); wordsSaid.push(...pend); }
        // busy-word: what one was at as a word began is what they take up after it (a walk, work), not the talk itself
        { const T = (k, after) => ({ task: { k, i: 0, t0: 0, t1: 0, steps: [['do', 5, 'talk'], ['fx', 'talked', 'x'], ['fx', 'company', 'fire'], ...after] }, leg: null });
          const bw = [tweak(near, T('social', [['go', 1, 2]]), () => busyWas(near)), tweak(near, T('social', [['face', 1, 2], ['do', 100, 'sit']]), () => busyWas(near)), tweak(near, T('fetch', [['face', 1, 2], ['do', 100, 'chop']]), () => busyWas(near))];
          ok('busy-word: one stopped on a walk for a word was walking past; one broken off from sitting was not busy; from work, working', bw[0] === 'walking-past' && bw[1] === null && bw[2] === 'working', JSON.stringify(bw));
          const on = (text, i) => ({ task: { k: 'idle', i, t0: 0, t1: 0, steps: [['do', 5, 'talk'], ['fx', 'talked', text], ['fx', 'say', 'x'], ['go', 1, 2], ['face', 1, 2], ['fx', 'company', 'fire'], ['do', 100, 'sit']] }, leg: null });
          const bx = [tweak(near, on(`${p.name} had a word with me in passing.`, 6), () => busyWas(near, p)), tweak(near, on('Somebodyelse had a word with me in passing.', 6), () => busyWas(near, p)), tweak(near, on(`${p.name} had a word with me in passing.`, 6), () => busyWas(near))];
          ok('busy-word: one who has walked on and sat down since the word, read by the one who had it, was walking past; a word with another, or read with nobody named, is read as she is now (build 69)', bx[0] === 'walking-past' && bx[1] !== 'walking-past' && bx[2] !== 'walking-past', JSON.stringify(bx));
        }
        // blows-said: a talk that came to blows is not thought of as a good talk, on either side; with no blows it is
        const k = pairOf(p, near), was = blows.get(k); blows.set(k, S.ms - 4000);
        const bg = ev('blows-said', () => onNote(p, [S.ms, t])), bq = ev('blows-said', () => onNote(near, [S.ms, `${p.name} stopped to talk.`])); blows.delete(k);
        const bn = ev('blows-said', () => onNote(p, [S.ms, t])); if (was != null) blows.set(k, was);
        ok('blows-said: "Had a good talk" and "X stopped to talk." just after the two came to blows fail; with no blows they pass', bg[1] === 1 && bg[2] === 'came-to-blows' && bq[1] === 1 && bn[0] === 1 && bn[1] === 0, JSON.stringify([bg, bq, bn])); }
      // place-agree / fire-all: two at the fire name each other and agree; one named at the fire whose own line puts them at
      // a door fails; one seated at a door place inside the ring round the fire saying "at my own door" fails; a fire line
      // leaving out those seated there is odd
      { const sp = p.task && p.task.spot, sit = { task: doing(600, 'sit', { spot: sp }), leg: null };
        const agree = tweak(near, { say: `Sitting by the fire with ${p.name}.` }, () => sayF('place-agree', p, `Sitting by the fire with ${near.name}.`));
        const dis = tweak(near, { say: 'Sitting at my own door.' }, () => sayF('place-agree', p, `Sitting by the fire with ${near.name}.`));
        const ring = tweak(p, { task: doing(600, 'sit', { spot: [`door:${p.village}`, 0, h[0] + 1, h[1]] }), leg: null, x: h[0] + 1, z: h[1], in: 0, io: null }, () => sayF('place-agree', p, 'Sitting at my own door.'));
        const nAt = () => seatedAt(v, p).filter((x) => x.age >= WALKS && !x.io).length;
        const alone = tweak(p, sit, () => sayF('fire-all', p, 'Sitting by the fire.')), all = tweak(p, sit, () => sayF('fire-all', p, `Sitting by the fire with ${nAt()} others.`));
        ok('place-agree: two at the fire naming each other pass; named at the fire but saying "at my own door" fails; a door seat inside the ring said as a door fails', agree === null && dis?.[0] === 'disagree' && ring?.[0] === 'door-at-the-fire', JSON.stringify([agree, dis, ring]));
        ok('fire-all: "Sitting by the fire." with others seated there is odd; counting them all passes', alone?.[0] === 'alone-said' && all === null, JSON.stringify([alone, all, nAt()])); }
      // sun-up: "the sun was warm" weighed at noon in clear warm weather passes; ten minutes before sunset, or with "getting
      // dark" beside it, fails
      { const day = Math.floor(S.t / 24), c0 = w.sun(), at_ = (h) => { const ms = Math.round((day * 24 + h) * MS); return { ms, t: ms / MS }; };
        const wx = { ...S.weather, kind: 'clear', temp: 20 }, warmList = [['lie in the sun on the green', 1, 'the sun was warm']];
        const s1 = ev('sun-up', () => tweaks([[S, at_(12)], [S, { weather: wx }]], () => onWhy(p, warmList)));
        const s2 = ev('sun-up', () => tweaks([[S, at_(c0.down - 1 / 6)], [S, { weather: wx }]], () => onWhy(p, warmList)));
        const s3 = ev('sun-up', () => tweaks([[S, at_(12)], [S, { weather: wx }]], () => onWhy(p, [...warmList, ['light the lamps', 0.8, 'it was getting dark']])));
        ok('sun-up: a warm sun at noon passes; just before sunset, or beside "getting dark", fails', s1[0] === 1 && s1[1] === 0 && s2[2] === 'sun-low' && s3[2] === 'dark-and-sun', JSON.stringify([s1, s2, s3])); }
      // call-asleep: calling on a friend seen asleep at home an hour ago fails; seen asleep a day ago passes
      { const k = `${p.id}_${far.id}`, was = seenAsleep.get(k), pick = [[`call on ${far.name}`, 1, `${far.name} was a friend, and at home`]];
        const home_ = { in: C.home(far)?.id || 1, io: null };      // (at home, out of sight: one in plain sight out of doors has been seen awake since)
        seenAsleep.set(k, S.t - 1); const ca = ev('call-asleep', () => tweak(far, home_, () => onWhy(p, pick)));
        seenAsleep.set(k, S.t - 30); const cb = ev('call-asleep', () => tweak(far, home_, () => onWhy(p, pick)));
        seenAsleep.set(k, S.t - 1); const cc = ev('call-asleep', () => tweak(far, { in: 0, io: null, asleep: false, leg: null, x: p.x + 3, z: p.z }, () => tweak(p, { in: 0, io: null }, () => onWhy(p, pick))));
        if (was == null) seenAsleep.delete(k); else seenAsleep.set(k, was);
        ok('call-asleep: a call on a friend seen asleep at home an hour ago fails; a day ago passes; one seen asleep an hour ago and now awake in plain sight passes', ca[2] === 'seen-asleep' && cb[0] === 1 && cb[1] === 0 && cc[0] === 1 && cc[1] === 0, JSON.stringify([ca, cb, cc])); }
      // wet-sit: sitting by the fire picked in the rain fails; calling on a friend in the rain passes
      { const wet = { ...S.weather, kind: 'rain' };
        const wa = ev('wet-sit', () => tweak(S, { weather: wet }, () => onWhy(p, [['sit by the fire a while', 1, 'nothing pressed']])));
        const wb = ev('wet-sit', () => tweak(S, { weather: wet }, () => onWhy(p, [[`call on ${far.name}`, 1, `${far.name} was a friend`]])));
        const wc = ev('wet-sit', () => tweak(S, { weather: wet }, () => onWhy(p, [['walk out to the edge of the wood', 1, 'nothing pressed']])));
        const wd = ev('wet-sit', () => tweak(S, { weather: wet }, () => onWhy(p, [['look over the crops', 1, 'to see how the corn is coming on']])));
        ok('wet-sit: sitting out, or standing about at the edge of the wood or a field gate, picked in the rain fails; a call picked in the rain passes', wa[2] === 'wet' && wc[2] === 'wet' && wd[2] === 'wet' && wb[0] === 1 && wb[1] === 0, JSON.stringify([wa, wb, wc]));
        // wet-claim / wet-said: "it was raining" weighed in the rain (or a storm) passes, under a clear sky fails; "Going in out
        // of the rain." thought in the rain passes, under a clear sky fails
        const dry = { ...S.weather, kind: 'clear' }, storm = { ...S.weather, kind: 'storm' }, row = (r) => [['sit indoors a while', 1, r]];
        const ca = ev('wet-claim', () => tweak(S, { weather: wet }, () => onWhy(p, row('it was raining')))), cb = ev('wet-claim', () => tweak(S, { weather: dry }, () => onWhy(p, row('it was raining')))), cc = ev('wet-claim', () => tweak(S, { weather: storm }, () => onWhy(p, row('it was raining')))), cd = ev('wet-claim', () => tweak(S, { weather: wet }, () => onWhy(p, row('it was snowing'))));
        ok('wet-claim: "it was raining" weighed in rain or a storm passes, under a clear sky fails; "it was snowing" in rain fails', ca[0] === 1 && ca[1] === 0 && cc[0] === 1 && cc[1] === 0 && cb[2] === 'weather' && cd[2] === 'weather', JSON.stringify([ca, cb, cc, cd]));
        const sa = ev('wet-said', () => tweak(S, { weather: wet }, () => onNote(p, [S.ms, 'Nothing pressing. Going in out of the rain.']))), sb = ev('wet-said', () => tweak(S, { weather: dry }, () => onNote(p, [S.ms, 'Nothing pressing. Going in out of the rain.']))), sc = ev('wet-said', () => tweak(S, { weather: dry }, () => onNote(p, [S.ms, 'It has come on to rain.'])));
        ok('wet-said: "Going in out of the rain." in the rain passes; it, or "It has come on to rain.", under a clear sky fails', sa[0] === 1 && sa[1] === 0 && sb[2] === 'weather' && sc[2] === 'weather', JSON.stringify([sa, sb, sc])); }
      // door-near: a door seat 4.5 m from a burning fire said near the fire passes; 8 m off, or with the fire out, fails
      { const at4 = { task: doing(600, 'sit', { spot: [`door:${p.village}`, 0, h[0] + 4.5, h[1]] }), leg: null, x: h[0] + 4.5, z: h[1], in: 0, io: null }, at8 = { ...at4, task: doing(600, 'sit', { spot: [`door:${p.village}`, 0, h[0] + 8, h[1]] }), x: h[0] + 8 };
        const n1 = tweak(v, { fuel: 2 }, () => tweak(p, at4, () => sayF('door-near', p, 'Sitting at my own door, near the fire.'))), n2 = tweak(v, { fuel: 2 }, () => tweak(p, at8, () => sayF('door-near', p, 'Sitting at my own door, near the fire.')));
        const n3 = tweak(v, { fuel: 0 }, () => tweak(p, at4, () => sayF('door-near', p, 'Sitting at my own door, near the fire.'))), n4 = tweak(v, { fuel: 0 }, () => tweak(p, at4, () => sayF('door-near', p, 'Sitting at my own door, near the hearth.')));
        ok('door-near: near the fire said 4.5 m from it passes; 8 m off fails; near the fire with it out fails, near the hearth passes', n1 === null && n2?.[0] === 'far' && n3?.[0] === 'fire-out' && n4 === null, JSON.stringify([n1, n2, n3, n4])); }
      // indoors-line: "Sitting indoors." indoors passes; out of doors (a tent struck over them), or going out of the door, fails
      { const hid = C.home(p)?.id || 1, i1 = tweak(p, { in: hid, io: null }, () => sayF('indoors-line', p, 'Sitting indoors.')), i2 = tweak(p, { in: 0, io: null }, () => sayF('indoors-line', p, 'Sitting indoors.')), i3 = tweak(p, { in: 0, io: [hid, -1, S.ms - 500, S.ms + 1700] }, () => sayF('indoors-line', p, 'Warming up indoors.'));
        ok('indoors-line: said indoors passes; out of doors, or on the way out of the door, fails', i1 === null && i2?.[0] === 'out-of-doors' && i3?.[0] === 'out-of-doors', JSON.stringify([i1, i2, i3])); }
      // went-off: a host walking a few steps off is "stepped away", not "went off"
      { const few = { ...by, task: { ...doing(5, 'idle'), steps: [['do', 5, 'idle'], ['go', p.x + 4, p.z]] } }, off = { ...by, task: { k: 'idle', i: 0, t0: 0, t1: 0, steps: [['go', p.x + 20, p.z], ['do', 5, 'idle']] } };
        const g1 = ev('went-off', () => tweak(near, { ...few, task: { ...few.task, i: 1 } }, () => onNote(p, [S.ms, `${near.name} went off.`]))), g2 = ev('went-off', () => tweak(near, { ...few, task: { ...few.task, i: 1 } }, () => onNote(p, [S.ms, `${near.name} stepped away.`]))), g3 = ev('went-off', () => tweak(near, off, () => onNote(p, [S.ms, `${near.name} went off.`])));
        ok('went-off: a few steps off said as "went off" fails, as "stepped away" passes; walking 20 m off passes as "went off"', g1[2] === 'few-steps' && g2[0] === 1 && g2[1] === 0 && g3[0] === 1 && g3[1] === 0, JSON.stringify([g1, g2, g3]));
        // (a host coming back out of their door to walk 20 m off: the step out does not hide the walk)
        const outOff = { ...by, io: [1, -1, S.ms - 100, S.ms + 2100], task: { k: 'idle', i: 0, t0: 0, t1: 0, steps: [['out'], ['go', p.x + 20, p.z], ['do', 5, 'idle']] } };
        const g4 = ev('went-off', () => tweak(near, outOff, () => onNote(p, [S.ms, `${near.name} stepped away.`]))), g5 = ev('went-off', () => tweak(near, outOff, () => onNote(p, [S.ms, `${near.name} went off.`])));
        ok('went-off: one stepping out of their door to walk 20 m off said as "stepped away" fails, as "went off" passes', g4[2] === 'far-off' && g5[0] === 1 && g5[1] === 0, JSON.stringify([g4, g5])); }
      // gift-need: renown for food a starving village still wanted passes; for one with enough already fails; a second
      // chronicle entry for the same two villages on one day fails (read by the same judge the wrapped FX.gift uses)
      { const v0 = vil(p), u = S.villages.find((x) => x !== v0) || v0, day = -7;
        const judge = (food, rose, entries) => ev('gift-need', () => tweaks([[u.cond, { famine: 1 }], [C, { foodOf: (x) => (x === u ? food : 99999) }]], () => giftJudge(p, v0, u, !giftShort(v0, u, p, false), rose, entries, day)));
        const g1 = judge(0, true, 1), g2 = judge(1e7, true, 0), g3 = judge(0, true, 1);
        for (const k of [...giftDays]) if (k.endsWith('_-7')) giftDays.delete(k);
        ok('gift-need: renown for food a starving village still wanted passes; for one with enough already fails; a second entry on one day fails', g1[0] === 1 && g1[1] === 0 && g2[2] === 'need-met' && g3[2] === 'second-entry', JSON.stringify([g1, g2, g3])); }
      // play-apart: a child at another game nearer to me than the playmate I name is odd; one 5 m off passes
      { const other = near === q ? r : q, game = (x, g, extra = {}) => [x, { task: { ...doing(120, 'cheer'), k: 'play', game: g, here: 1 }, leg: null, in: 0, io: null, asleep: false, ...extra }];
        const scene = (dx) => tweaks([game(near, 'test', by), game(p, 'test'), game(other, 'other', { x: p.x - dx, z: p.z })], () => sayF('play-apart', p, `Playing with ${near.name}.`));
        const a1 = scene(0.8), a2 = scene(5);
        ok('play-apart: a child at another game nearer than my named playmate is odd; one 5 m off passes', a1?.[0] === 'other-game-nearer' && a2 === null, JSON.stringify([a1, a2])); }
      // play-solo-false / play-solo-said: a child playing beside me who names me is not left out of my line
      { const game = (x, say) => [x, { ...(x === near ? by : {}), task: { ...doing(120, 'cheer'), k: 'play', game: 'test', here: 1 }, say, leg: null }];
        const res = tweaks([game(near, `Playing with ${callsBy(near, p)}.`), game(p, 'Playing on my own.')], () => [sayF('play-solo-false', p, 'Playing on my own.'), sayF('play-solo-false', p, `Playing with ${callsBy(p, near)}.`), ev('play-solo-said', () => onNote(p, [S.ms, 'Playing on my own.']))]);      // (named as each calls the other: Mother, Father, or by name)
        ok('play-solo: "Playing on my own." beside a playmate who names me fails, as line and as thought; naming them passes', res[0]?.[0] === 'alone' && res[1] === null && res[2][1] === 1 && res[2][2] === 'alone', JSON.stringify(res)); }
      // woodpile-low: "down to N" only when N is short of what the fire wants laid by
      { const need = C.woodFor(), lo = ev('woodpile-low', () => onWhy(p, [['fell a tree', 1, `the woodpile was down to ${Math.max(0, Math.floor(need) - 1)} when I looked just now`]])), hi = ev('woodpile-low', () => onWhy(p, [['fell a tree', 1, `the woodpile was down to ${Math.ceil(need) + 40} when I looked just now`]]));
        ok('woodpile-low: "down to" a short pile passes, a big one is odd', lo[0] === 1 && lo[1] === 0 && hi[1] === 1 && hi[2] === 'big-pile', JSON.stringify([lo, hi, f1(need)])); }
      // cold-fire-out: "Cold, and the fire is out." while the fire is out passes; once it burns again it is stale
      { const v = vil(p), line = 'Cold, and the fire is out. Going to light it.', out = v && tweak(v, { fuel: 0 }, () => sayF('cold-fire-out', p, line)), lit = v && tweak(v, { fuel: 5 }, () => sayF('cold-fire-out', p, line));
        ok('cold-fire-out: said with the fire out passes, with it burning is stale', !!v && out === null && lit?.[0] === 'fire-lit', JSON.stringify([out, lit]));
        // cold-line: "Cold to the bone." still cold by a lit fire passes; warm again, or with the fire out, is stale
        const cold = (warm, fuel) => tweaks([[v, { fuel }], [p, { need: { ...p.need, warm }, nt: S.ms, task: doing(600, 'sit'), leg: null }]], () => sayF('cold-line', p, 'Cold to the bone. Going to the fire.'));
        const c1 = v && cold(0.3, 5), c2 = v && cold(0.99, 5), c3 = v && cold(0.3, 0);
        ok('cold-line: still cold by a lit fire passes; warm again, or the fire out, is stale', !!v && c1 === null && c2?.[0] === 'warm-now' && c3?.[0] === 'fire-out', JSON.stringify([c1, c2, c3])); }
      // grave-grief: going to the grave of the one grieved passes; another's grave, or grieving nobody, fails (read as the plan is made)
      { const go = (text, th) => ev('grave-grief', () => tweak(p, { say: text, th, task: { k: 'mourn', i: 0, t0: 0, t1: 0, steps: [['go', p.x + 5, p.z]] } }, () => onNote(p, [S.ms, text])));
        const grief = [['grief', -0.2, S.t + 99, { who: [far.id] }]], gA = go(`Going to ${far.name}'s grave.`, grief), gB = go(`Going to ${near.name}'s grave.`, grief), gC = go(`Going to ${far.name}'s grave.`, []);
        ok('grave-grief: the grave of the one grieved passes; another\'s grave, or grieving nobody, fails', gA[0] === 1 && gA[1] === 0 && gB[2] === 'other-grave' && gC[2] === 'not-grieving', JSON.stringify([gA, gB, gC])); }
      // row-names / row-all: two lying side by side in the sun row name each other; a name not in the row, or one left out, is caught
      { const row = (x) => [x, { ...(x === near ? by : {}), task: { ...doing(600, 'sleep'), spot: [`sun:${v.id}`, 0, x.x, x.z], steps: [['fx', 'company', 'sun'], ['do', 600, 'sleep']], i: 1 }, leg: null }];
        const L = 'Lying in the grass at the edge of the green', res = tweaks([row(p), row(near)], () => [sayF('row-names', p, `${L} with ${near.name}.`), sayF('row-names', p, `${L} with ${far.name}.`), sayF('row-all', p, `${L}.`)]);
        ok('row: naming the one beside me in the sun row passes; a name not in it fails; leaving them out is odd', res[0] === null && res[1]?.[0] === 'not-at-this' && res[2]?.[0] === 'left-out', JSON.stringify(res));
        // (one gone over to a friend by the water holds a place beside them, by:<id>: the two name each other all the same)
        const bank = (x, key) => [x, { ...(x === near ? by : {}), task: { ...doing(600, 'sit'), spot: [key, 0, x.x, x.z], steps: [['fx', 'company', 'water'], ['do', 600, 'sit']], i: 1 }, leg: null }];
        const W = 'Sitting by the water', rb = tweaks([bank(p, `by:${near.id}`), bank(near, 'bank')], () => [sayF('row-names', p, `${W} with ${near.name}.`), sayF('row-all', near, `${W}.`)]);
        ok('row: one sitting beside a friend by the water (by:<id>) and the friend name each other; leaving them out is odd', rb[0] === null && rb[1]?.[0] === 'left-out', JSON.stringify(rb)); }
    }
    { // A festival with guests, staged on this world at its end (nothing uses it after): the guest-hour and why-everyone-there parts
      // read on the sim's own walk and choices, since a lived run may see no guests at all. A fresh valley has no second village to
      // ask, so the host's own folk are asked over (C.guests), as a neighbour's would be once the festival is an hour off.
      const C = w.C, gh = run.rules['guest-hour'], we = run.rules['why-everyone-there'], e0 = gh.events, b0 = gh.badEvents, w0 = we.events, wb0 = we.badEvents;
      for (let k = 0; k < 1440 && !(S.t % 24 > 9 && S.t % 24 < 13); k++) { w.stepMs(60000); look(); }        // a waking hour
      v.gather = { kind: 'festival', at: S.t + 0.1, until: S.t + 4.6, name: 'the Test', say: 'Keeping the Test.' }; C.guests(v, v);
      for (let k = 0; k < 90; k++) { w.stepMs(60000); look(); }
      ok('guest-hour: guests asked as it begins are read setting out and arriving, and pass', gh.events - e0 >= 2 && gh.badEvents === b0, `${gh.events - e0} looks, ${gh.badEvents - b0} bad: ${JSON.stringify(gh.subs)}`);
      ok('why-everyone-there: "join the festival · all {V} was gathering" is read while it is kept, and passes', we.events > w0 && we.badEvents === wb0, `${we.events - w0} looks, ${we.badEvents - wb0} bad`);
      const q = S.people.find((x) => !x.gone && x.village === v.id && x.age >= WALKS && hookedP.has(x)), g = v.gather, b1 = gh.badEvents, s1 = gh.subs['set-out-early'] || 0;
      g.at = S.t + 5; g.until = g.at + 4.5; onNote(q, [S.ms, `Walking to ${v.name} for the festival.`]); guests.delete(q);
      ok('guest-hour: one who sets out 5 h before it begins fails', gh.badEvents === b1 + 1 && (gh.subs['set-out-early'] || 0) === s1 + 1);
      v.gather = null; const wb1 = we.badEvents; q.why = [['join the festival', 1.6, `all ${v.name} was gathering`]];
      ok('why-everyone-there: the reason with nothing kept fails', we.badEvents === wb1 + 1);
      // (build 67) a dedication's guests say so: walking for the dedication with one kept passes; for the dedication with a
      // festival kept, or for the festival with a dedication kept, fails
      const nd = () => [gh.badEvents, gh.subs['no-festival'] || 0], walk = (word) => { guests.delete(q); onNote(q, [S.ms, `Walking to ${v.name} for the ${word}.`]); guests.delete(q); };
      v.gather = { kind: 'raising', at: S.t + 1, until: S.t + 4, work: 0, say: 'Dedicating the granary.' }; let n0 = nd(); walk('dedication'); const d1 = nd();
      walk('festival'); const d2 = nd(); v.gather = { kind: 'festival', at: S.t + 1, until: S.t + 4.5, name: 'the Test', say: 'Keeping the Test.' }; walk('dedication'); const d3 = nd(); v.gather = null;
      ok('guest-hour: "Walking to Lakeby for the dedication." with a dedication kept there passes; for the festival with a dedication kept, or for the dedication with a festival kept, fails (build 67)', d1[1] === n0[1] && d2[1] === d1[1] + 1 && d3[1] === d2[1] + 1, JSON.stringify([n0, d1, d2, d3]));
    }
    // why-gather-fire and gather-fire-said (build 27): a gathering's fire, weighed and said, held to a gathering and a fire
    // made up here (each put back as it was): out and about to begin passes; burning, or with fuel to outlast it, or the
    // gathering hours off or not kept at all, fails; said with no wood in the store fails
    { const tweak = (o, kv, fn) => { const old = {}; for (const k in kv) { old[k] = o[k]; o[k] = kv[k]; } try { return fn(); } finally { Object.assign(o, old); } };
      const ev = (id, fn) => { const r = run.rules[id], e0 = r.events, b0 = r.badEvents, s0 = { ...r.subs }; fn(); const sub = Object.keys(r.subs).find((k) => r.subs[k] !== (s0[k] || 0)); return [r.events - e0, r.badEvents - b0, sub || null]; };
      const q = S.people.find((x) => !x.gone && x.village === v.id && x.age >= ADULT && hookedP.has(x)), g0 = { kind: 'festival', at: S.t + 0.5, until: S.t + 5, name: 'the Test', say: 'Keeping the Test.' };
      const W = (why) => ev('why-gather-fire', () => onWhy(q, [['feed the fire for the festival', 1.75, why]])), soon = 'the festival was about to begin and the fire was out', short = 'the festival was on and the fire would not last it';
      const r = [tweak(v, { gather: g0, fuel: 0 }, () => W(soon)), tweak(v, { gather: g0, fuel: 3 }, () => W(soon)), tweak(v, { gather: { ...g0, at: S.t - 1 }, fuel: 2 }, () => W(short)), tweak(v, { gather: { ...g0, at: S.t - 1 }, fuel: 9 }, () => W(short)),
        tweak(v, { gather: { ...g0, at: S.t + 3, until: S.t + 7.5 }, fuel: 0 }, () => W(soon)), tweak(v, { gather: null, fuel: 0 }, () => W(soon)), tweak(v, { gather: { ...g0, kind: 'wedding' }, fuel: 0 }, () => W(soon)),
        // (out on the hour the gathering ends, with more fuel than hours left from this minute: it does not last it; out an hour later, it does)
        tweak(v, { gather: { ...g0, at: S.t - 1, until: Math.floor(S.t) + 5 }, fuel: 5 }, () => W(short)), tweak(v, { gather: { ...g0, at: S.t - 1, until: Math.floor(S.t) + 5 }, fuel: 6 }, () => W(short))];
      ok('why-gather-fire: out and about to begin passes; burning, fuel to outlast it, hours off, nothing kept, another gathering each fail; out on the hour it ends passes, an hour after fails', r[0][1] === 0 && r[0][0] === 1 && r[1][2] === 'burning' && r[2][1] === 0 && r[3][2] === 'would-last' && r[4][2] === 'not-then' && r[5][2] === 'no-gathering' && r[6][2] === 'other-gathering' && r[7][0] === 1 && r[7][1] === 0 && r[8][2] === 'would-last', JSON.stringify(r));
      const said = 'The festival is about to begin, and the fire is out. Seeing to it.', S1 = () => ev('gather-fire-said', () => onNote(q, [S.ms, said])), st = v.stock;
      const a = tweak(v, { gather: g0, fuel: 0, stock: { ...st, wood: 5 } }, () => S1()), b = tweak(v, { gather: g0, fuel: 0, stock: { ...st, wood: 0 } }, () => S1()), c = tweak(v, { gather: g0, fuel: 4, stock: { ...st, wood: 5 } }, () => S1());
      ok('gather-fire-said: said with the fire out and wood in the store passes; with no wood, or the fire burning, fails', a[1] === 0 && a[0] === 1 && b[2] === 'no-wood' && c[2] === 'burning', JSON.stringify([a, b, c]));
      // fire-keep-said: two logs kept with no gathering (three with one coming); said with two in the store passes, with
      // three and a gathering coming passes, with three and none fails (one is spare), with none fails
      const K1 = () => ev('fire-keep-said', () => onNote(q, [S.ms, 'The wood left at the store is kept for tonight\'s fire.']));
      const k = [tweak(v, { gather: null, stock: { ...st, wood: 2 } }, () => K1()), tweak(v, { gather: g0, stock: { ...st, wood: 3 } }, () => K1()), tweak(v, { gather: null, stock: { ...st, wood: 3 } }, () => K1()), tweak(v, { gather: null, stock: { ...st, wood: 0 } }, () => K1())];
      ok('fire-keep-said: the kept logs said as kept passes; a log spare beyond them, or no wood at all, fails', k[0][0] === 1 && k[0][1] === 0 && k[1][1] === 0 && k[2][2] === 'spare' && k[3][2] === 'no-wood', JSON.stringify(k)); }
    // witness-awake: a star's finder is named when they get there, outside the day's round (FX.star, as their plan reaches
    // it), and read then against who was about as it fell: here two stars kept as fallen (one while the finder stood where it
    // came down, one while they stood awake 45 m off) and the finder's entry written for each with them at the spot
    { const R = run.rules['witness-awake'], q = S.people.find((x) => !x.gone && x.age >= ADULT && !x.in && hookedP.has(x)), qa = at(q), e0 = R.events, b0 = R.badEvents, f0 = R.subs['too-far'] || 0;
      incident([{ id: -7, type: 'starfall', who: [] }], new Map([[q.id, { asleep: false, in: 0, at: qa }]])); incident([{ id: -8, type: 'starfall', who: [] }], new Map([[q.id, { asleep: false, in: 0, at: [qa[0] + 45, qa[1]] }]]));
      const old = { say: q.say, renown: q.renown }; try { C.FX.star(q, Math.floor(qa[0]), Math.floor(qa[1]), -7); C.FX.star(q, Math.floor(qa[0]), Math.floor(qa[1]), -8); } finally { Object.assign(q, old); }
      ok('witness-awake: a star\'s finder, named outside the day\'s round when they get there, is read then: there as it fell passes, awake 45 m off fails', R.events - e0 === 2 && R.badEvents - b0 === 1 && (R.subs['too-far'] || 0) - f0 === 1, `${R.events - e0} read, ${R.badEvents - b0} bad: ${JSON.stringify(R.subs)}`); }
    // causes that tell a story (build 49): a fight's d.set and d.bad, where bad blood began, why the water was foul and a
    // story's "Why?", on two grown people put side by side and lines made up here (taken out again after)
    if (C.brawlRecs && C.story && C.story.cause) {
      const folk = S.people.filter((x) => !x.gone && x.age >= ADULT && !x.in).sort((x, y) => x.id - y.id), a = folk[0], b = folk[1], c = folk[2];
      if (a && b && c) {
        const keep = { th: a.th, need: a.need, nt: a.nt, ra: a.rel[b.id], rb: b.rel[a.id], b: [b.x, b.z, b.leg, b.asleep, b.in], a: [a.asleep, a.leg], ev: S.events.length, next: S.next };
        try {
          a.asleep = false; a.leg = null; b.asleep = false; b.leg = null; b.in = 0; [b.x, b.z] = [a.x + 1.5, a.z];
          a.need = { ...a.need, food: 1, warm: 1, thirst: 1, rest: 1, social: 1 }; a.nt = S.ms;
          const mk = (type, o) => { const e = { id: S.next++, t: S.t, type, text: '', who: [], v: a.village, x: null, z: null, because: [], w: 2, ...o }; S.events.push(e); return e; };
          const dead = mk('death', { who: [c.id], text: `${c.name} died.` }); a.th = [['grief', -0.32, S.t + 100, dead.id]];
          const at = C.talkPlace(a, b), fight = mk('brawl', { who: [a.id, b.id], text: `${a.name} and ${b.name} came to blows.`, d: { set: ['words', 'grief', dead.id, at] } });
          const fs1 = chkFightSet(a, b, fight); fight.d.set[1] = 'hungry'; const fs2 = chkFightSet(a, b, fight); fight.d.set[1] = 'grief'; b.x += 9; const fs3 = chkFightSet(a, b, fight); b.x -= 9;
          ok('fight-set: grieving, kept with the death it came of, beside each other, passes; "hungry" kept instead fails; 10 m apart fails', fs1 === null && fs2?.[0] === 'not-the-darkest' && fs3?.[0] === 'not-talking', JSON.stringify([fs1, fs2, fs3]));
          a.rel[b.id] = { a: -0.6, badWhy: [S.t - 5, 'words', 0, 'f'] }; fight.d.bad = [a.id, S.t - 5, 'words', 0, 'f']; const fb1 = chkFightBad(a, b, fight); fight.d.bad = [a.id, S.t - 9, 'blows', 0, 0]; const fb2 = chkFightBad(a, b, fight); fight.d.bad = [a.id, S.t - 5, 'words', 0, 'f'];
          { const rb0 = b.rel[a.id]; b.rel[a.id] = { a: 0.1 }; a.rel[b.id].a = -0.2; const fb3 = chkFightBad(a, b, fight); delete fight.d.bad; const fb4 = chkFightBad(a, b, fight); fight.d.bad = [a.id, S.t - 5, 'words', 0, 'f']; a.rel[b.id].a = -0.6; b.rel[a.id] = rb0;
            ok('fight-bad: the record of the regard as kept passes; another hour and reason fails; a record kept of a regard cooled to -0.2 fails (no bad blood now), and the line without it passes (build 58)', fb1 === null && fb2?.[0] === 'not-the-record' && fb3?.[0] === 'not-the-record' && fb4 === null, JSON.stringify([fb1, fb2, fb3, fb4])); }
          const bb1 = chkBadBegan(a, b, [S.t, 'words', 0, at]); b.x += 9; const bb2 = chkBadBegan(a, b, [S.t, 'words', 0, C.talkPlace(a, b)]); b.x -= 9; const bb3 = chkBadBegan(a, b, [S.t, 'blows', 0, 0]); const bb4 = chkBadBegan(a, b, [S.t, 'blows', fight.id, 0]);
          ok('bad-began: words had side by side pass, 10 m apart fail; blows with no fight fail, with the fight of the two now pass', bb1 === null && bb2?.[0] === 'not-talking' && bb3?.[0] === 'no-fight' && bb4 === null, JSON.stringify([bb1, bb2, bb3, bb4]));
          const st = { key: `quarrel:${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`, kind: 'quarrel', lead: fight.id, ids: [fight.id], why: null, text: fight.text }, k = C.story.cause(st);
          const sc1 = chkStoryCause(st, k), lie = { ...k, lines: k.lines.map((l) => (l.from === 'set' ? { ...l, text: l.text.replace(c.name, b.name) } : l)) }, sc2 = chkStoryCause(st, lie);
          const sc3 = chkStoryCause(st, { lines: [], nature: true, none: 'The way of nature.' }), sc4 = chkStoryCause({ ...st, kind: 'frost', lead: 0 }, { lines: [], nature: true, none: 'The way of nature.' });
          ok('story-cause: a fight told from what it kept passes; grieving for the wrong one fails; a fight called the way of nature fails, a frost passes', sc1 === null && k.lines.length === 2 && sc2?.[0] === 'grieved' && sc3?.[0] === 'not-nature' && sc4 === null, JSON.stringify([k.lines.map((l) => l.text), sc1, sc2, sc3, sc4]));
          const v = S.villages.find((x) => x.id === a.village), src = ['w', Math.round(v.x), Math.round(v.z), 'village', v.id], n = C.homesBy(src[1], src[2], v.id);
          const f1q = chkFoul({ inc: { fwWhy: [n, -1, null] } }, src, 'jar'), f2q = chkFoul({ inc: { fwWhy: [n + 3, -1, null] } }, src, 'jar'), f3q = chkFoul({ inc: { fwWhy: [n, 1, 40] } }, src, 'jar'), f4q = chkFoul({ inc: {} }, src, 'water');
          ok('sick-foul: the homes counted as it took pass; three more fail; weather kept from the jar fails; nothing kept fails', f1q === null && f2q?.[0] === 'homes' && f3q?.[0] === 'weather-from-jar' && f4q?.[0] === 'none-kept', JSON.stringify([n, f1q, f2q, f3q, f4q]));
          // (the words: a case that kept 7 homes and rain, pushed for the purpose; 7 homes with the rain passes, 9 fails, 7 dry fails)
          S.events.push({ id: S.next++, t: S.t, type: 'ill', who: [a.id], text: '', because: [], d: { k: 'flux', src, fw: [7, 1, 10] } });
          const fl = (k, rain) => chkFoulLine(`The well stands among ${k} houses of ${v.name}, and what they throw out seeps down into it${rain ? ', and the rain was washing it in' : ''}.`);
          const g1 = fl(7, true), g2 = fl(9, true), g3 = fl(7, false), g4 = chkFoulLine('The well was cursed.');
          ok('sick-foul words: the homes and rain a case kept pass; other homes, or no rain, fail; words of no kind fail', g1 === null && g2?.[0] === 'foul-kept' && g3?.[0] === 'foul-kept' && g4?.[0] === 'foul', JSON.stringify([g1, g2, g3, g4]));
        } finally {
          a.th = keep.th; a.need = keep.need; a.nt = keep.nt; if (keep.ra) a.rel[b.id] = keep.ra; else delete a.rel[b.id]; if (keep.rb) b.rel[a.id] = keep.rb; else delete b.rel[a.id];
          [b.x, b.z, b.leg, b.asleep, b.in] = keep.b; [a.asleep, a.leg] = keep.a; S.events.length = keep.ev; S.next = keep.next;
        }
      }
    }
    // grudges (build 51): peace made at the fire, a sorry said, sides taken, ill spoken, the Bad blood lines and a fight's
    // grudge in its "Why?", on three grown people of one village set down at its fire, and lines made up here (taken out after)
    if (C.grudgeActs && C.story && C.story.grudges) {
      const v0 = S.villages.find((v) => S.people.filter((x) => !x.gone && x.age >= ADULT && x.village === v.id).length >= 3);
      const [a, b, c] = v0 ? S.people.filter((x) => !x.gone && x.age >= ADULT && x.village === v0.id).sort((x, y) => x.id - y.id) : [];
      if (a && b && c) {
        const F = ['x', 'z', 'act', 'leg', 'asleep', 'in', 'io', 'sorry', 'task'], keep = [a, b, c].map((q) => [q, Object.fromEntries(F.map((k) => [k, q[k]])), JSON.parse(JSON.stringify(q.rel))]), ev = S.events.length, next = S.next, sg = C.story.grudges;
        try {
          const hx = v0.x + 0.5, hz = v0.z + 0.5, put = (q, dx, dz, act = 'sit') => { q.x = hx + dx; q.z = hz + dz; q.act = act; q.leg = null; q.asleep = false; q.in = 0; q.io = null; };
          put(a, 2.2, 0); put(b, -2.2, 0); put(c, 0, 2.2);
          const mk = (type, o) => { const e = { id: S.next++, t: S.t, type, text: '', who: [], v: v0.id, x: null, z: null, because: [], w: 2, ...o }; S.events.push(e); return e; };
          for (const [x, y, r] of [[a, b, -0.6], [b, a, 0.1], [a, c, 0.5], [b, c, 0.5], [c, a, 0.2], [c, b, 0.2]]) x.rel[y.id] = { a: r };
          // fight-grudge
          const fight = mk('brawl', { who: [a.id, b.id], text: `${a.name} and ${b.name} came to blows.`, d: { grudge: [a.id] } });
          const g1 = chkFightGrudge(a, b, fight); fight.d.grudge = []; const g2 = chkFightGrudge(a, b, fight); fight.d.grudge = [a.id, b.id]; const g3 = chkFightGrudge(a, b, fight); fight.d.grudge = [a.id];
          ok('fight-grudge: the one holding a grudge as the blow falls passes; none kept, or both, fails', g1 === null && g2?.[0] === 'not-held' && g3?.[0] === 'not-held', JSON.stringify([g1, g2, g3]));
          // mend-peace
          const pl = (took) => mk('mend', { who: [c.id, a.id, b.id], text: took ? `${c.name} made peace between ${a.name} and ${b.name} at the fire.` : `${c.name} tried to make peace between ${a.name} and ${b.name} at the fire, but ${a.name} would not hear of it.`, d: { mend: ['peace', took ? 1 : 0] } });
          const o1 = { p: c, x: a, y: b, took: true, ax: -0.6, ay: 0.1, e: pl(true).id }, m1 = chkPeace(o1), m2 = chkPeace({ ...o1, took: false, e: pl(false).id });
          b.x += 8; const m3 = chkPeace(o1); b.x -= 8; a.rel[c.id].a = -0.2; const m4 = chkPeace(o1); a.rel[c.id].a = 0.5; const m5 = chkPeace({ ...o1, ax: 0.1 }); const m6 = chkPeace({ ...o1, took: false });
          ok('mend-peace: three at the fire, a grudge, both heeding the peacemaker pass (made or tried); one 8 m off, one who thinks ill of the peacemaker, no grudge, or the words of the other outcome fail',
            m1 === null && m2 === null && m3?.[0] === 'not-sitting' && m4?.[0] === 'no-heed' && m5?.[0] === 'no-grudge' && m6?.[0] === 'words', JSON.stringify([m1, m2, m3, m4, m5, m6]));
          // mend-sorry and sorry-why
          put(b, 3.2, 0); const sl = mk('mend', { who: [a.id, b.id], text: `${a.name} said sorry to ${b.name} for their fight, and ${b.name} took it.`, because: [fight.id], d: { mend: ['sorry', 1] } });
          const so = { p: a, y: b, took: true, ay: 0.1, f: fight.id, e: sl.id }, s1 = chkSorry(so); b.x += 6; const s2 = chkSorry(so); b.x -= 6; const other = mk('brawl', { who: [a.id, c.id], text: '' }), s3 = chkSorry({ ...so, f: other.id });
          ok('mend-sorry: beside, for a fight of the two, passes; 7 m off fails; for a fight with somebody else fails', s1 === null && s2?.[0] === 'not-beside' && s3?.[0] === 'no-fight', JSON.stringify([s1, s2, s3]));
          a.sorry = [b.id, S.t, fight.id]; const w1 = chkSorryWhy(a, `say sorry to ${b.name}`, `${b.name} and I came to blows`), w2 = chkSorryWhy(a, `say sorry to ${c.name}`, `${c.name} and I came to blows`); a.sorry = [b.id, S.t, other.id]; const w3 = chkSorryWhy(a, `say sorry to ${b.name}`, `${b.name} and I came to blows`);
          a.sorry = [b.id, S.t, fight.id]; const w4 = chkSorryWhy(a, `say sorry to ${b.name} (could not)`, `${b.name} and I came to blows`), w5 = chkSorryWhy(a, `say sorry to ${c.name} (could not)`, `${c.name} and I came to blows`); a.sorry = [b.id, S.t, other.id]; const w6 = chkSorryWhy(a, `say sorry to ${b.name} (could not)`, `${b.name} and I came to blows`);
          ok('sorry-why: owed for a fight of the two passes; owed to another fails; a fight not theirs fails; and the same of one marked "(could not)" (build 58)', w1 === null && w2?.[0] === 'not-owed' && w3?.[0] === 'no-fight' && w4 === null && w5?.[0] === 'not-owed' && w6?.[0] === 'no-fight', JSON.stringify([w1, w2, w3, w4, w5, w6]));
          // side-taken
          c.rel[a.id].a = 0.7; const d1 = chkSide({ x: c, p: a, q: b, e: fight.id }); c.rel[b.id].a = 0.7; const d2 = chkSide({ x: c, p: a, q: b, e: fight.id }); c.rel[b.id].a = 0.2; c.x += 40; const d3 = chkSide({ x: c, p: a, q: b, e: fight.id }); c.x -= 40; c.rel[a.id].a = 0.2;
          const d4 = C.kin(c, a) || c.spouse === a.id ? null : chkSide({ x: c, p: a, q: b, e: fight.id });
          ok('side-taken: a close friend who saw it passes; one as close to the other fails; 40 m off fails; one not close fails', d1 === null && d2?.[0] === 'torn' && d3?.[0] === 'not-seen' && (d4 === null ? C.kin(c, a) || c.spouse === a.id : d4[0] === 'not-theirs'), JSON.stringify([d1, d2, d3, d4]));
          // bad-mouth: a speaks ill of b to c; b 3.2 m off hears it
          put(c, 2.2, 1.2); const b1 = chkBadMouth({ s: a, l: c, y: b, heard: true }), b2 = chkBadMouth({ s: a, l: c, y: b, heard: false }); b.x += 9; const b3 = chkBadMouth({ s: a, l: c, y: b, heard: false }); b.x -= 9; a.rel[b.id].a = -0.3; const b4 = chkBadMouth({ s: a, l: c, y: b, heard: true }); a.rel[b.id].a = -0.6;
          ok('bad-mouth: heard within 6 m passes, "not heard" there fails; 12 m off, not heard passes; a grudge no worse than -0.3 fails', b1 === null && b2?.[0] === 'heard' && b3 === null && b4?.[0] === 'no-grudge', JSON.stringify([b1, b2, b3, b4]));
          // grudge-line: a's grudge against b, begun at the fire fifty hours ago, peace made by c five hours ago
          for (const k in a.rel) if (+k !== b.id && a.rel[k].a < -0.3) a.rel[k].a = 0;
          a.rel[b.id] = { a: -0.6, badWhy: [S.t - 50, 'words', 0, 'f'], gWhy: [[S.t - 5, 'peace', 0, 1, c.id]], tr: S.t - 60 };
          const rows = sg(a.id), l1 = chkGrudges(a);
          C.story.grudges = (id) => sg(id).map((r) => ({ ...r, trend: 'worse' })); const l2 = chkGrudges(a); C.story.grudges = () => []; const l3 = chkGrudges(a); C.story.grudges = sg;
          a.rel[b.id].gWhy = [[S.t - 5, 'blows', fight.id, -1, 0]]; a.rel[b.id].tr = S.t - 5; const r2 = sg(a.id); a.rel[b.id].gWhy = []; a.rel[b.id].tr = S.t - 300; const r3 = sg(a.id);
          ok('grudge-line: the row as kept passes ("since they had words at the fire", cooling: c made peace); a trend not kept, or no row, fails; blows five hours ago read "getting worse"; nothing for 300 hours reads "cooling slowly"',
            l1 === null && rows.length === 1 && /since .*, when they had words at the fire\.$/.test(rows[0].text[0]) && rows[0].text[1].startsWith(`It is cooling: ${c.name} made peace between them at the fire`) && l2?.[0] === 'trend' && l3?.[0] === 'rows' && r2[0].trend === 'worse' && /^It is getting worse: they came to blows/.test(r2[0].text[1]) && r3[0].trend === 'cooling' && /^It is cooling slowly: nothing worse than words between them since /.test(r3[0].text[1]),
            JSON.stringify([rows.map((r) => r.text), l1, l2, l3, r2[0]?.text, r3[0]?.text]));
          // (build 59) friend-began, words-floor, friend-line, ties-wire
          if (C.frRecs) {
            const at = C.talkPlace(a, b); a.rel[b.id] = { a: 0.4, goodWhy: [S.t, 'talk', 0, at] };
            const fb1 = chkFriendBegan(a, b, ['talk', 0, at], 1), fb2 = chkFriendBegan(a, b, ['talk', 0, at === 'f' ? 'w' : 'f'], 1); b.x += 9; const fb3 = chkFriendBegan(a, b, ['talk', 0, at], 1); b.x -= 9;
            const fb4 = a.spouse === b.id ? ['not-wed'] : chkFriendBegan(a, b, ['wed', 0, 0], 0); a.rel[b.id].a = 0.1; const fb5 = chkFriendBegan(a, b, ['talk', 0, at], 1); a.rel[b.id].a = 0.4;
            ok('friend-began: a good talk kept where they are passes; kept at another place, 9 m apart, "wed" when they are not, or a regard of 0.1 fails',
              fb1 === null && fb2?.[0] === 'not-there' && fb3?.[0] === 'not-talking' && fb4?.[0] === 'not-wed' && fb5?.[0] === 'not-friend', JSON.stringify([fb1, fb2, fb3, fb4, fb5]));
            ok('words-floor: words from -0.4 to -0.5 pass, to -0.6 fail; one already at -0.7 left there passes', chkWords58(-0.4, -0.5) === null && chkWords58(-0.4, -0.6)?.[0] === 'under' && chkWords58(-0.7, -0.7) === null);
            for (const k in a.rel) if (+k !== b.id && a.rel[k].a > 0.3) a.rel[k].a = 0;
            a.rel[b.id] = { a: 0.5, goodWhy: [S.t - 30, 'talk', 0, 'f'], fWhy: [[S.t - 2, 'wolf', 0, 1]] };
            const fs1 = C.story.friends, frows = fs1(a.id), fl1 = chkFriends(a); C.story.friends = () => []; const fl2 = chkFriends(a);
            C.story.friends = (id) => fs1(id).map((r) => ({ ...r, since: null })); const fl3 = chkFriends(a); C.story.friends = fs1;
            a.rel[b.id].goodWhy = [S.t - 30, 'old', 0, 0]; const fold = fs1(a.id), fl4 = chkFriends(a); a.rel[b.id].goodWhy = [S.t - 30, 'talk', 0, 'f'];
            ok('friend-line: the row as kept passes ("friends since ..., when they had a good talk at the fire. Lately they stood together against the wolves"); no row, or a since not kept, fails; one from before records reads so and passes',
              fl1 === null && frows.length === 1 && /have been friends since .*, when they had a good talk at the fire\.$/.test(frows[0].text[0]) && /^Lately they stood together against the wolves, /.test(frows[0].text[1] || '') && fl2?.[0] === 'rows' && fl3?.[0] === 'since' && fl4 === null && fold[0].old && fold[0].text[0] === `${a.name} and ${b.name} were friends before records were kept.`,
              JSON.stringify([frows.map((r) => r.text), fl1, fl2, fl3, fl4]));
            if (S.dear) {      // (hotfix 59) kin-dear
              const k0 = S.people.find((x) => !x.gone && x.age < 12 && x.mother !== a.id && x.father !== a.id && C.living(x.mother) && C.living(x.mother).village === x.village), m = k0 && C.living(k0.mother);
              if (k0) { const d1 = chkDear(k0, m), was = m.rel[k0.id].a; m.rel[k0.id].a = 0.08; const d2 = chkDear(k0, m); C.like(m, k0, -0.5, ['blows', 0, 0]); const d3 = chkDear(k0, m), now = m.rel[k0.id].a; m.rel[k0.id].a = was; C.like(m, k0, -0.5, ['blows', 0, 0]); const kept = m.rel[k0.id].a; m.rel[k0.id].a = was;
                ok('kin-dear: a small child and their mother as the sim keeps them pass; a mother "distant from" her child fails; a blow takes a regard held dear no lower', d1 === null && d2?.[0] === 'not-dear' && d3?.[0] === 'not-dear' && now === 0.08 && kept >= 0.65 - 1e-9, JSON.stringify([d1, d2, d3, now, kept, was])); }
              else ok('kin-dear: a small child with a mother in the village to try it on', false, `none of ${S.people.filter((x) => !x.gone && x.age < 12).length} children`);
            }
            if (TIES) {
              const y = S.people.find((q) => !q.gone && q !== a && !C.kin(a, q) && !C.kin(q, a) && a.spouse !== q.id) || b; a.rel[y.id] = { a: 0.5, goodWhy: [S.t - 30, 'talk', 0, 'f'] };
              const w = TIES({ S, C }, {}), tw1 = chkTies(w), e = w.edges.find((x) => x[0] === a.id && x[1] === y.id && x[2] === 3), ok1 = !!e && w.why[e[5]] === 'talk' && e[6] === Math.round((S.t - 30) * 100) / 100 && e[3] === 50;
              if (e) e[3] = 70; const tw2 = chkTies(w); if (e) { e[3] = 50; e[5] = w.why.indexOf('wolf'); } const tw3 = chkTies(w); w.edges = w.edges.filter((x) => x !== e); const tw4 = chkTies(w);
              ok('ties-wire: the web as made passes, a\'s friendship of one not kin in it with its reason and hour; a regard, a reason not kept, or a tie left out fails', tw1 === null && ok1 && tw2?.[0] === 'regard' && tw3?.[0] === 'why' && tw4?.[0] === 'missing', JSON.stringify([tw1, e, tw2, tw3, tw4]));
            }
          }
          // story-cause: a fight a grudge fed, and peace made
          const at = C.talkPlace(a, b), gf = mk('brawl', { who: [a.id, b.id], text: `${a.name} and ${b.name} came to blows.`, d: { set: ['words', C.darkOf(a)?.[0] || '', C.darkOf(a)?.[1] || 0, at], bad: [a.id, S.t - 50, 'words', 0, 'f'], grudge: [a.id] } });
          const st = { key: `quarrel:${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`, kind: 'quarrel', lead: gf.id, ids: [gf.id], why: null, text: gf.text }, k = C.story.cause(st), c1 = chkStoryCause(st, k);
          gf.d.grudge = []; const c2 = chkStoryCause(st, k); gf.d.grudge = [a.id];
          const pk = mk('mend', { who: [c.id, a.id, b.id], text: `${c.name} made peace between ${a.name} and ${b.name} at the fire.`, d: { mend: ['peace', 1], bad: [a.id, S.t - 50, 'words', 0, 'f'] } }), ps = { key: `mend:${pk.id}`, kind: 'mend', lead: pk.id, ids: [pk.id], why: null, text: pk.text }, pk1 = C.story.cause(ps), c3 = chkStoryCause(ps, pk1);
          ok('story-cause: a grudge-fed fight tells the grudge ("had held a grudge against ... since they had words at the fire") and passes; the same words with no grudge kept fail; peace made tells where the bad blood began and passes',
            c1 === null && k.lines.some((l) => l.text === `${a.name} had held a grudge against ${b.name} since they had words at the fire.`) && c2?.[0] === 'grudge' && c3 === null && pk1.lines.length === 1 && /^The bad blood between /.test(pk1.lines[0].text), JSON.stringify([k.lines.map((l) => l.text), c1, c2, pk1.lines.map((l) => l.text), c3]));
        } finally {
          C.story.grudges = sg; for (const [q, o, rel] of keep) { Object.assign(q, o); q.rel = rel; } S.events.length = ev; S.next = next;
        }
      }
    }
    // sickness (build 22): the four rules on entries, cases and lines made up here (a strain and an outbreak pushed for the
    // purpose and taken out again), then a cough brought in by a stranger and let go round for some days, read as it goes
    if (ILL && C.sickRecs) {
      const folk = S.people.filter((x) => !x.gone && x.age >= ADULT).sort((x, y) => x.id - y.id), a = folk[0], b = folk.find((x) => x !== a && x.spouse !== a.id && a.spouse !== x.id), c3 = folk.find((x) => x !== a && x !== b);
      const ok2 = (r, sub) => (sub == null ? r === null : (r || [])[0] === sub), was = { a: { sick: a.sick, rest: a.need.rest, task: a.task, x: a.x, z: a.z, leg: a.leg, in: a.in }, b: { sick: b.sick, x: b.x, z: b.z, leg: b.leg, in: b.in } };
      try {
        const ill = (d, o = {}) => ({ id: -1, t: S.t, type: 'ill', who: [a.id], text: `${a.name} fell ill with the cough.`, because: [], d: { k: 'cough', ...d }, ...o });
        ok('sick-cause: an entry with a source and a line naming both passes', ok2(chkCause(ill({ src: ['p', b.id, 'fire'], why: `${a.name} sat by the fire with ${b.name}, who had the cough.` })), null));
        ok('sick-cause: no source, no line, a source left unnamed, a stranger who never came, another illness: each fails', ok2(chkCause(ill({ why: `${a.name} fell ill.` })), 'no-source') && ok2(chkCause(ill({ src: ['p', b.id, 'fire'] })), 'no-line')
          && ok2(chkCause(ill({ src: ['p', b.id, 'fire'], why: `${a.name} sat by the fire with someone, who had the cough.` })), 'source-not-named') && ok2(chkCause(ill({ src: ['x', 987654, 'afar'], why: `${a.name} came over the hills already carrying the cough.` })), 'no-such-coming')
          && ok2(chkCause(ill({ src: ['p', b.id, 'fire'], why: `${a.name} sat by the fire with ${b.name}, who had the cough.` }, { text: `${a.name} fell ill with the flux.` })), 'entry-names-other'));
        S.outbreaks.push({ id: -5, v: v.id, s: -9, k: 'cough', first: a.id, n: 4, dead: 1, other: 0, src: ['p', b.id, 'fire'], cases: [] });
        const end = (text) => chkCause({ id: -2, t: S.t, type: 'outbreak', who: [], text, because: [], d: { ob: -5, k: 'cough', src: ['p', b.id, 'fire'], why: `${a.name} sat by the fire with ${b.name}, who had the cough.` } });
        ok('sick-cause: an outbreak\'s count is its own ("4 fell ill and 1 died" passes; "5 fell ill", "all lived" fail)', ok2(end(`The cough has left ${v.name}. 4 fell ill and 1 died.`), null) && ok2(end(`The cough has left ${v.name}. 5 fell ill and 1 died.`), 'wrong-count') && ok2(end(`The cough has left ${v.name}. 4 fell ill, and all lived.`), 'wrong-deaths'));
        const ob = S.outbreaks[S.outbreaks.length - 1]; ob.say = { k: 'curse', ref: c3.id, text: `They say ${c3.name} has the evil eye.`, right: false };
        const sick = (text) => ({ id: -3, t: S.t, type: 'sick', who: [a.id], text, because: [], d: { ob: -5 } }), head = `The cough has come to ${v.name}: ${a.name} has it. `;
        ok('sick-say: a guess said as theirs, about one who lives there, passes', ok2(chkSay(sick(head + ob.say.text), ob), null));
        ob.say = { k: 'curse', ref: c3.id, text: `Some whisper that ${c3.name} has the evil eye.`, right: false };
        const s1 = chkSay(sick(head + ob.say.text), ob);
        ob.say = { k: 'stranger', ref: c3.id, text: `They say ${c3.name} brought it over the hills.`, right: false };
        const s2 = chkSay(sick(head + ob.say.text), ob);
        ob.say = { k: 'curse', ref: c3.id, text: `They say ${c3.name} has the evil eye.`, right: true };
        const s3 = chkSay(sick(head + ob.say.text), ob);
        ok('sick-say: a guess not said as theirs, a stranger who did not come, "right" when it is not: each fails', ok2(s1, 'not-labelled') && ok2(s2, 'nobody-came') && ok2(s3, 'right-or-wrong'), JSON.stringify([s1, s2, s3]));
        // (two strangers came, the cough with the first: a guess naming the second, the last to come, is wrong, never "right, by accident")
        { const ev1 = { id: S.next + 1, t: S.t, type: 'stranger', who: [b.id], v: v.id, text: '', because: [], w: 2 }, ev2 = { id: S.next + 2, t: S.t, type: 'stranger', who: [c3.id], v: v.id, text: '', because: [], w: 2 };
          S.events.push(ev1, ev2);
          try {
            ob.src = ['x', ev1.id, 'afar']; ob.say = { k: 'stranger', ref: c3.id, text: `They say ${c3.name} brought it over the hills.`, right: true };
            const s4 = chkSay(sick(head + ob.say.text), ob); ob.say.right = false; const s5 = chkSay(sick(head + ob.say.text), ob);
            ob.src = ['x', ev2.id, 'afar']; ob.say.right = true; const s6 = chkSay(sick(head + ob.say.text), ob);
            ok('sick-say: a guess naming another stranger than the one who brought it is wrong ("right" fails, "wrong" passes); naming the very one, "right" passes', ok2(s4, 'right-or-wrong') && ok2(s5, null) && ok2(s6, null), JSON.stringify([s4, s5, s6]));
            // ("right: they could see it": only while the one named is sick with it)
            const was = c3.sick; ob.say.seen = 1; c3.sick = null; const s7 = chkSay(sick(head + ob.say.text), ob);
            c3.sick = { s: ob.s, k: 'cough', st: 1, sev: 0.3 }; const s8 = chkSay(sick(head + ob.say.text), ob); c3.sick = was; delete ob.say.seen;
            ok('sick-say: "right: they could see it" fails of one not sick with it, passes of one who is', ok2(s7, 'not-seen') && ok2(s8, null), JSON.stringify([s7, s8]));
          } finally { S.events.splice(S.events.indexOf(ev1), 2); ob.src = ['p', b.id, 'fire']; }
        }
        S.ills.push({ id: -9, k: 'cough', name: 'the cough', t: S.t, from: 'afar', n: 0, last: S.t });
        const t1 = chkTake(a, S.ills[S.ills.length - 1], ['p', b.id, 'near'], 'near');
        b.sick = { s: -9, k: 'cough', st: 1, t0: S.t - 30, on: S.t - 12, sev: 0.3, pk: 0.3, dur: 8, d: 1, src: ['x', 0, 'afar'], how: 'afar', ob: 0, ev: 0, gen: 0 };
        for (const q of [a, b]) { q.leg = null; q.in = 0; } a.x = b.x + 9; a.z = b.z;
        const t2 = chkTake(a, S.ills[S.ills.length - 1], ['p', b.id, 'near'], 'near'), t3 = chkTake(a, S.ills[S.ills.length - 1], ['p', b.id, 'bed'], 'bed');
        a.x = b.x + 1.5; const t4 = chkTake(a, S.ills[S.ills.length - 1], ['p', b.id, 'near'], 'near');
        ok('sick-chain: as it takes, a source carrying nothing, one 9 m off "close by", a bed not shared fail; one 1.5 m off passes', ok2(t1, 'source-not-carrying') && ok2(t2, 'not-near') && ok2(t3, 'not-a-bed') && ok2(t4, null), JSON.stringify([t1, t2, t3, t4]));
        // (a cup drawn at the water and given at a bed: held to what fouled the water where it was drawn, not the water at the bed)
        { const fl = { id: -8, k: 'flux', name: 'the flux' }, ws = ['w', 3, 4, 'grave', 77], here = C.foulAt(a.x, a.z), clean = !(here[0] > 0 && here[1] && here[1][3] === 'grave' && here[1][4] === 77);
          cupFor = { q: a.id, f: [0.4, ws] }; let w1, w2; try { w1 = chkTake(a, fl, ws, 'water'); w2 = chkTake(a, fl, ['w', 3, 4, 'body', 5], 'water'); } finally { cupFor = null; } const w3 = chkTake(a, fl, ws, 'water');
          ok('sick-chain: a cup drawn at the water and drunk abed is held to the water where it was drawn (its source passes, another fails); with no cup, to the water where the drinker is (that source fails there)', clean && ok2(w1, null) && ok2(w2, 'not-that-water') && ok2(w3, 'not-that-water'), JSON.stringify([clean, w1, w2, w3])); }
        const c = { s: -9, k: 'cough', src: ['p', b.id, 'fire'], how: 'fire', t0: S.t, gen: 0 };
        const k1 = chkCase(a, c, `${a.name} sat by the fire with ${b.name}, who had the cough.`), k2 = chkCase(a, c, `${a.name} sat by the fire with ${b.name}, who had the flux.`), k3 = chkCase(a, c, `${a.name} sat by the fire with ${b.name}, who had the cough, before anyone knew ${b.name} was sick.`);
        takes.set(a.id, { n: 2, how: 'fire' }); const k4 = chkCase(a, c, `${a.name} sat by the fire with ${b.name}, who had the cough, on 5 days.`), k5 = chkCase(a, c, `${a.name} sat by the fire with ${b.name}, who had the cough, on 2 days.`); takes.delete(a.id);
        ok('sick-chain: as it begins, the line passes; another illness, "before anyone knew" with no hidden time, more days than were seen: each fails', ok2(k1, null) && ok2(k2, 'wrong-illness') && ok2(k3, 'not-hidden') && ok2(k4, 'more-than-seen') && ok2(k5, null), JSON.stringify([k1, k2, k3, k4, k5]));
        // (the words name the setting it took in: by the fire, not "shared a bed"; out of doors, "passed close by")
        const k6 = chkCase(a, c, `${a.name} shared a bed with ${b.name}, who had the cough.`), cn = { ...c, src: ['p', b.id, 'near'], how: 'near' };
        const k7 = chkCase(a, cn, `${a.name} passed close by ${b.name}, who had the cough.`), k8 = chkCase(a, cn, `${a.name} sat by the fire with ${b.name}, who had the cough.`);
        ok('sick-chain: the line names the setting it took in: "shared a bed" of a fire and "sat by the fire" of a passing fail; "passed close by" passes', ok2(k6, 'wrong-setting') && ok2(k7, null) && ok2(k8, 'wrong-setting'), JSON.stringify([k6, k7, k8]));
        // (a body: "who died of" the cough only if that is what they died of; "carried and buried" only if they buried them)
        { const D0 = -77; S.dead[D0] = { id: D0, name: 'Odo', sex: 'm', cause: 'in a fall', died: S.t, dead: true };
          try {
            const cb = { s: -9, k: 'cough', src: ['b', D0, 'body'], how: 'body', t0: S.t, gen: 0 };
            const b1 = chkCase(a, cb, `${a.name} carried the body of Odo, who had the cough when he died.`), b2 = chkCase(a, cb, `${a.name} carried the body of Odo, who died of the cough.`);
            const b5 = chkCase(a, cb, `${a.name} carried the body of Odo, who had the cough when she died.`), b6 = chkCase(a, cb, `${a.name} carried the body of Odo, who had the cough when Odo died.`);
            const cp = { s: -9, k: 'flux', src: ['f', b.id, 'pot'], how: 'pot', t0: S.t, gen: 0 }, rightP = b.sex === 'f' ? 'she' : 'he', wrongP = b.sex === 'f' ? 'he' : 'she';
            const f1p = chkCase(a, cp, `${a.name} ate from the pot that ${b.name} cooked while ${rightP} had the flux.`), f2p = chkCase(a, cp, `${a.name} ate from the pot that ${b.name} cooked while ${wrongP} had the flux.`), f3p = chkCase(a, cp, `${a.name} ate from the pot that ${b.name} cooked while ${b.name} had the flux.`);
            ok('sick-chain: "when he died" of a dead man and "while she had the flux" of a woman cook pass, the other pronoun fails, the name again passes', ok2(b5, 'wrong-pronoun') && ok2(b6, null) && ok2(f1p, null) && ok2(f2p, 'wrong-pronoun') && ok2(f3p, null), JSON.stringify([b5, b6, f1p, f2p, f3p]));
            S.dead[D0].cause = 'of the cough';
            const b3 = chkCase(a, cb, `${a.name} carried the body of Odo, who died of the cough.`), b4 = chkCase(a, cb, `${a.name} carried and buried Odo, who died of the cough.`);
            ok('sick-chain: a body that died of something else "had the cough when he died" passes, "died of the cough" fails; "carried and buried" with no burial by them fails', ok2(b1, null) && ok2(b2, 'died-of-other') && ok2(b3, null) && ok2(b4, 'not-buried'), JSON.stringify([b1, b2, b3, b4]));
          } finally { delete S.dead[D0]; } }
        a.sick = { s: 0, k: 'cough', st: 1, sev: 0.6, pk: 0.6, d: 2 }; a.need.rest = 1; a.task = { k: 'sleep', steps: [['sleep']], i: 0 };
        const w1 = chkAbedWhy(a, 'lie abed', 'I was sick with the cough'), w2 = chkAbedWhy(a, 'lie abed', 'I was sick with the flux'), w3 = chkAbedWhy(a, 'sleep', 'I was worn out');
        const l1 = chkAbedLine(a, 'Lying abed: coughing, day 3.'.match(RE_ABED)), l2 = chkAbedLine(a, 'Lying abed: coughing, day 5.'.match(RE_ABED)), l3 = chkAbedLine(a, 'Sick with the flux. Going home to lie abed.'.match(RE_ABED));
        a.sick = { s: 0, k: 'cough', st: 1, sev: 0.01, pk: 0.2, d: 2 }; a.need.rest = 0; const w4 = chkAbedWhy(a, 'sleep', 'I was worn out'), w5 = chkAbedWhy(a, 'lie abed', 'I was sick with the cough');
        a.sick = null; const w6 = chkAbedWhy(a, 'lie abed', 'I was sick with the cough');
        ok('abed-why: "lie abed" naming the illness passes; another illness, "worn out" while the sickness weighs most, "lie abed" when it does not or when well: each fails; worn out and barely sick passes', ok2(w1, null) && ok2(w2, 'other-illness') && ok2(w3, 'worn-out-while-sick') && ok2(w4, null) && ok2(w5, 'not-weighing-most') && ok2(w6, 'not-sick'), JSON.stringify([w1, w2, w3, w4, w5, w6]));
        ok('abed-why: "Lying abed: coughing, day 3." on day 3 passes; the wrong day, the wrong illness fail', ok2(l1, null) && ok2(l2, 'wrong-day') && ok2(l3, 'other-illness'), JSON.stringify([l1, l2, l3]));
        // (water-why, water-said: one lying abed with the cough and thirsty, a housemate free to bring water, one of another house)
        { const wa = { asleep: a.asleep, home: a.home, drank: a.drank, brought: a.brought, thirst: a.need.thirst }, wb = { asleep: b.asleep, home: b.home, task: b.task, carry: b.carry, village: b.village }, wc = { home: c3.home, asleep: c3.asleep, sick: c3.sick };
          try {
            a.sick = { s: 0, k: 'cough', st: 1, sev: 0.6, pk: 0.6, d: 2 }; a.asleep = true; a.task = { k: 'sleep', steps: [['sleep']], i: 0, abed: 1 }; a.need.thirst = 0.2; a.home = -31; a.drank = S.t - 30; a.leg = null; a.in = 0;
            Object.assign(b, { home: -31, asleep: false, task: null, carry: null, sick: null, village: a.village, leg: null, in: 0, x: a.x + 1, z: a.z }); Object.assign(c3, { home: -32, asleep: false, sick: null });
            a.drank = Math.floor(S.t / 24) * 24 - 6; const since = 'since yesterday', other = 'for days', pro = a.sex === 'f' ? 'her' : 'him', wrongPro = a.sex === 'f' ? 'him' : 'her';      // (the last drink at 18:00 the day before)
            const y1 = chkWaterWhy(b, 'bring water', `${a.name} lay sick with the cough and had had nothing to drink ${since}`), y2 = chkWaterWhy(b, 'bring water', `${a.name} lay sick with the cough and had had nothing to drink ${other}`);
            const y3 = chkWaterWhy(b, 'bring water', `${a.name} lay sick with the flux and was thirsty`), y5 = chkWaterWhy(c3, 'bring water', `${a.name} lay sick with the cough and had had nothing to drink ${since}`);
            const y6 = chkWaterWhy(c3, 'bring water', `${a.name} lay sick with the cough, with nobody at home free to bring ${pro} water`);
            a.need.thirst = 0.5; const y4 = chkWaterWhy(b, 'bring water', `${a.name} lay sick with the cough and was thirsty`); a.need.thirst = 0.2;
            b.asleep = true; const y7 = chkWaterWhy(c3, 'bring water', `${a.name} lay sick with the cough, with nobody at home free to bring ${pro} water`), y8 = chkWaterWhy(c3, 'bring water', `${a.name} lay sick with the cough, with nobody at home free to bring ${wrongPro} water`); b.asleep = false;
            a.task = { k: 'sleep', steps: [['sleep']], i: 0 }; const y9 = chkWaterWhy(b, 'bring water', `${a.name} lay sick with the cough and was thirsty`); a.task = { k: 'sleep', steps: [['sleep']], i: 0, abed: 1 };
            ok('water-why: a housemate\'s "nothing to drink since ..." as the calendar says it passes; the wrong "since", another illness, one not thirsty, one not of the house saying it, one not abed: each fails', ok2(y1, null) && ok2(y2, 'wrong-since') && ok2(y3, 'other-illness') && ok2(y4, 'not-thirsty') && ok2(y5, 'not-housemate') && ok2(y9, 'not-abed'), JSON.stringify([y1, y2, y3, y4, y5, y9]));
            { const keep = drankSeen.get(a.id), day = Math.floor(S.t / 24) * 24, up = sunrise(Math.floor(S.t / 24) % 365), dn = sunset(Math.floor(S.t / 24) % 365), say = (w) => `${a.name} lay sick with the cough and had had nothing to drink ${w}`;
              const tNow = S.t; S.t = day + 23.5; const cal = [[day + up - 2, 'since last night'], [day + 9, 'since this morning'], [day + 13, 'since this afternoon'], [day + dn + 1, 'since this evening']].map(([t, word]) => { a.drank = t; return [word, chkWaterWhy(b, 'bring water', say(word)), chkWaterWhy(b, 'bring water', say(word === 'since this afternoon' ? 'since this morning' : 'since this afternoon'))]; });
              a.drank = day + 13; drankSeen.set(a.id, { t: a.drank, by: new Set([b.id]), where: '' }); const u1 = chkWaterWhy(b, 'bring water', say('since this afternoon')); drankSeen.set(a.id, { t: a.drank, by: new Set(), where: 'test' }); const u2 = chkWaterWhy(b, 'bring water', say('since this afternoon')), u3 = chkWaterWhy(b, 'bring water', `${a.name} lay sick with the cough and was thirsty`);
              S.t = tNow; a.drank = day - 6; if (keep) drankSeen.set(a.id, keep); else drankSeen.delete(a.id);
              ok('water-why: "since last night / this morning / this afternoon / this evening" read by the calendar (a drink at 13:00 is "since this afternoon", not "this morning"); a housemate who saw the last drink may say when it was, one who did not fails, and "was thirsty" needs no seeing', cal.every((c) => c[1] === null && (c[2] || [])[0] === 'wrong-since') && ok2(u1, null) && ok2(u2, 'drink-unseen') && ok2(u3, null), JSON.stringify([cal, u1, u2, u3])); }
            ok('water-why: "nobody at home free to bring her water" fails while one of the house is free, passes when they are asleep, fails with the wrong pronoun', ok2(y6, 'someone-at-home') && ok2(y7, null) && ok2(y8, 'wrong-pronoun'), JSON.stringify([y6, y7, y8]));
            // ("everyone at home was asleep": the one housemate asleep passes, awake fails; "no roof of her own": with none passes, with one fails, and "nobody at home" of one with no roof fails)
            const his = a.sex === 'f' ? 'her' : 'his', wrongHis = a.sex === 'f' ? 'his' : 'her', asl = `${a.name} lay sick with the cough, and everyone at home was asleep`, roof = (x, y) => `${a.name} lay sick with the cough, with no roof of ${x} own and nobody to bring ${y} water`;
            b.asleep = true; const z1 = chkWaterWhy(c3, 'bring water', asl); b.asleep = false; const z2 = chkWaterWhy(c3, 'bring water', asl), z3 = chkWaterWhy(c3, 'bring water', roof(his, pro));
            a.home = undefined; const z4 = chkWaterWhy(c3, 'bring water', roof(his, pro)), z5 = chkWaterWhy(c3, 'bring water', roof(wrongHis, pro)), z6 = chkWaterWhy(c3, 'bring water', `${a.name} lay sick with the cough, with nobody at home free to bring ${pro} water`), z7 = chkWaterWhy(c3, 'bring water', asl); a.home = -31;
            ok('water-why: "everyone at home was asleep" passes with the house asleep, fails with one awake or with no roof; "no roof of her own" passes with none, fails with a roof or the wrong pronoun; "nobody at home" of one with no roof fails', ok2(z1, null) && ok2(z2, 'someone-awake') && ok2(z3, 'has-a-roof') && ok2(z4, null) && ok2(z5, 'wrong-pronoun') && ok2(z6, 'no-roof') && ok2(z7, 'no-roof'), JSON.stringify([z1, z2, z3, z4, z5, z6, z7]));
            a.need.thirst = 0.1; const g1 = chkWaterWhy(a, 'get up to fetch water', 'I was parched'); a.need.thirst = 0.2; const g2 = chkWaterWhy(a, 'get up to fetch water', 'I was parched');
            const p1 = chkWaterSaid(a, 'Parched. Getting up to drink from the jar.'.match(RE_WATER_SAID)); a.need.thirst = 0.1; const p2 = chkWaterSaid(a, 'Parched, and the jar is empty. Getting up to drink at the water.'.match(RE_WATER_SAID)); a.need.thirst = 0.2;
            ok('water-why, water-said: "get up to fetch water · I was parched" and "Parched. ..." pass while thirst is under 0.12, fail above it', ok2(g1, null) && ok2(g2, 'not-parched') && ok2(p1, 'not-parched') && ok2(p2, null), JSON.stringify([g1, g2, p1, p2]));
            const said = (p, t, n) => chkWaterSaid(p, t.match(RE_WATER_SAID), n);
            b.task = { k: 'bringwater', steps: [['do', 1, 'idle'], ['fx', 'giveWater', a.id]], i: 0, water: a.id }; const s1 = said(b, `Fetching water for ${a.name}.`), s2 = said(b, `Fetching water for ${c3.name}.`), s4 = said(b, `Giving ${a.name} water.`); b.task = null; const s3 = said(b, `Fetching water for ${a.name}.`);
            a.brought = [b.id, S.t]; const s5 = said(a, `${b.name} brought me water.`, true); a.brought = [b.id, S.t - 1]; const s6 = said(a, `${b.name} brought me water.`, true);
            b.x = a.x + 9; const s7 = said(b, `Brought ${a.name} water.`, true);
            ok('water-said: "Fetching water for X." with that plan for X passes, for another or with no such plan fails; "Giving X water." at their side passes, 9 m off fails; "H brought me water." as it is kept passes, not so kept fails', ok2(s1, null) && ok2(s2, 'other') && ok2(s3, 'no-plan') && ok2(s4, null) && ok2(s5, null) && ok2(s6, 'not-brought') && ok2(s7, 'not-beside'), JSON.stringify([s1, s2, s3, s4, s5, s6, s7]));
          } finally { Object.assign(a, { asleep: wa.asleep, home: wa.home, drank: wa.drank, brought: wa.brought }); a.need.thirst = wa.thirst; Object.assign(b, wb); Object.assign(c3, wc); }
        }
      } finally {
        S.outbreaks = S.outbreaks.filter((o) => o.id !== -5); S.ills = S.ills.filter((x) => x.id !== -9); takes.delete(a.id);
        Object.assign(a, { sick: was.a.sick, task: was.a.task, x: was.a.x, z: was.a.z, leg: was.a.leg, in: was.a.in }); a.need.rest = was.a.rest; Object.assign(b, was.b);
      }
      // a cough brought by a stranger into the lived village of the scenes' kept world (seed 1, its third summer: roofs and
      // households), let go round eight days, under a checker of its own: every take and every first fever read as it happens
      const fx = path.join(HERE, 'scenes/fixtures/s1_w912.save.gz');
      if (fs.existsSync(fx)) {
        const w2 = createSim({ state: zlib.gunzipSync(fs.readFileSync(fx)).toString('utf8') }), k2 = watch(w2, { seed: 1 }), R = k2.run.rules;
        const vil2 = w2.S.villages.filter((u) => u.pop > 0).sort((x, y) => y.pop - x.pop)[0]; w2.C.sickForce(vil2, 'cough');
        // (eight days, and on a day at a time, to thirty at most (sixteen until build 51, whose world lets it go round more
        // slowly), until three have fallen ill: how fast it goes round is the world's own, and what is under test is that each
        // is read as it happens. Since build 51 it is brought to the most peopled village, and if it has not gone round
        // by the tenth day another stranger brings it again; since build 59, whose world it went round to two in thirty days,
        // again by the twentieth)
        let days = 0; for (; days < 30 && (days < 8 || R['sick-cause'].events < 3 || R['sick-chain'].events < 4); days++) { if ((days === 10 || days === 20) && R['sick-cause'].events < 3) w2.C.sickForce(vil2, 'cough'); for (let k = 0; k < 24 * 6; k++) { w2.stepMs(600000); k2.look(); } }
        const n = R['sick-cause'].events, nc = R['sick-chain'].events, ny = R['sick-say'].events, na = R['abed-why'].events + R['abed-why'].shown, nb = ['sick-cause', 'sick-chain', 'sick-say', 'abed-why'].reduce((t, id) => t + R[id].bad + R[id].badEvents, 0);
        ok('sick rules: a cough brought by a stranger into a lived village and let go round eight days or more is read as it goes (each first fever, each take, the guess, the sick abed), and passes', n >= 3 && nc >= 4 && ny >= 1 && na >= 10 && nb === 0, `${days} days: ${n} entries, ${nc} chain reads, ${ny} guesses, ${na} abed reads, ${nb} bad: ${JSON.stringify(['sick-cause', 'sick-chain', 'sick-say', 'abed-why'].map((id) => R[id].ex[0]).filter(Boolean))}`);
      }
    }
    // annal-name, annal-says, annal-stories (build 48): a year three years on, made of made-up lines (raids, births, deaths of
    // hunger and of the flux, the dead's own records for what they died of), named by the sim's own C.story.annal and read
    // by the checker; then the record altered every way it could lie. The lines and the dead are taken away after.
    if (C.story && C.story.annal) {
      const n0 = S.events.length, next0 = S.next, y = Math.floor(S.t / YEAR_H) + 4, t0 = (y - 1) * YEAR_H + 24, v0 = S.villages[0], fake = [];
      const mk = (type, o = {}) => { const e = { id: S.next++, t: t0 + S.events.length - n0, type, text: `(selftest) ${type}`, who: [], v: v0.id, x: null, z: null, because: [], w: 3, ...o }; S.events.push(e); return e; };
      const dies = (cause) => { const id = 990100 + fake.length; fake.push(id); S.dead[id] = { id, name: `Test${fake.length}`, family: 'Test', sex: 'f', born: 0, died: t0, age: 30, cause, dead: true }; return mk('death', { who: [id] }); };
      try {
        for (let i = 0; i < 13; i++) mk('raid'); mk('birth'); mk('birth'); dies('of hunger');
        const L = () => S.events.slice(n0), a = C.story.annal(y, []), r1 = annalRes(a, L(), [], 'name'), r2 = annalRes(a, L(), [], 'says'), r3 = annalRes(a, L(), [], 'stories');
        ok('annal-name/says/stories: a year of 13 raids is the raiding year, its counts and stories are the lines\'', a.name === 'the raiding year' && r1 === null && r2 === null && r3 === null, JSON.stringify([a.name, a.says, r1, r2, r3]));
        const bad1 = annalRes({ ...a, base: 'the hungry year', name: 'the hungry year', k: 'hungry' }, L(), [], 'name'), bad2 = annalRes({ ...a, says: a.says.replace('13', '14') }, L(), [], 'says');
        const bad3 = annalRes({ ...a, f: { ...a.f, born: 3 } }, L(), [], 'says'), bad4 = annalRes(a, L(), [{ y: y - 1, base: 'the raiding year' }], 'name'), bad5 = a.top.length ? annalRes({ ...a, top: [{ ...a.top[0], text: 'Nothing of the kind happened.' }] }, L(), [], 'stories') : ['not-told'];
        ok('annal: called hungry with one death of hunger, 14 raids said of 13, 3 births kept of 2, the first raiding year after another, a story never told: all fail', bad1?.[0] === 'not-so' && bad2?.[0] === 'number' && bad3?.[0] === 'count' && bad4?.[0] === 'how-many' && bad5?.[0] === 'not-told', JSON.stringify([bad1, bad2, bad3, bad4, bad5]));
        const a2 = C.story.annal(y, [{ y: y - 1, base: 'the raiding year' }]);
        ok('annal-name: the raiding year after another is "the second raiding year", and passes', a2.name === 'the second raiding year' && annalRes(a2, L(), [{ y: y - 1, base: 'the raiding year' }], 'name') === null, a2.name);
        S.events.length = n0 + 8; dies('of the flux'); dies('of the flux');
        const a3 = C.story.annal(y, []), q = annalRes({ ...a3, base: 'a quiet year', name: 'a quiet year', k: 'quiet' }, L(), [], 'name');
        ok('annal-name: eight raids and two dead of the flux is the year of the flux, and passes; called quiet, it fails', a3.name === 'the year of the flux' && annalRes(a3, L(), [], 'name') === null && q?.[0] === 'not-so', JSON.stringify([a3.name, q]));
        S.events.length = n0; mk('birth');
        const a4 = C.story.annal(y, []), o4 = annalRes({ ...a4, base: 'an ordinary year', name: 'an ordinary year', k: 'ordinary' }, L(), [], 'name');
        ok('annal-name: a year of one birth is a quiet year, and passes (ordinary would pass too: nothing passed a mark)', a4.name === 'a quiet year' && annalRes(a4, L(), [], 'name') === null && o4 === null, a4.name);
      } finally { S.events.length = n0; S.next = next0; for (const id of fake) delete S.dead[id]; }
    }
    // war-begun, war-ended, war-raid, war-why and blame-held (build 33): a made-up second village (Testwick, nobody living in
    // it) and the sim's own war code run on made-up raids between it and this village, the clock set on for the moment; the
    // record, the clock and everything touched put back after (nothing steps the world between)
    { const v0 = S.villages[0], adults = S.people.filter((x) => !x.gone && x.village === v0.id && x.age >= ADULT), A = adults[0], B = adults[1];
      const u = { id: 990001, name: 'Testwick', rel: { [v0.id]: -0.6 }, pop: 0, stock: { bread: 50, grain: 0, meat: 0, fish: 0 }, x: v0.x + 80, z: v0.z, sx: v0.sx + 80, sz: v0.sz, cond: {} };
      const keep = { t: S.t, next: S.next, n: S.events.length, wars: S.wars, tension: S.tension, rumours: S.rumours, firsts: S.firsts && { ...S.firsts }, rel: { ...v0.rel }, mem: A && A.mem.slice(), mind: A && A.mind.slice(), say: A && A.say, carry: A && A.carry, renown: A && A.renown };
      const mk = (type, o) => { const e = { id: S.next++, t: S.t, type, text: '', who: [], v: null, x: null, z: null, because: [], w: 3, ...o }; S.events.push(e); return e; };
      const raidOf = (from, to) => mk('raid', { v: to.id, text: `Food vanished from ${to.name}'s store in the night. They suspect ${from.name}.`, d: { from: from.id } });
      if (A && B) try {
        S.villages.push(u); v0.rel[u.id] = -0.6; S.wars = []; const t0 = S.t + 60 * 24;
        S.t = t0; const r1 = raidOf(v0, u); S.t = t0 + 2 * 24; const r2 = raidOf(v0, u), w = C.warRaid(v0, u, r2.id), we = w && C.eventById(w.ev);
        ok('war-begun: two raids by one village on another within thirty days begin a war, and its line is true to them', w && we && chkWarBegun(we) === null && r1.d.war === w.id && r2.d.war === w.id && w.raids[0] === 2, we ? `${we.text} ${JSON.stringify(chkWarBegun(we))}` : 'no war');
        if (we) { const t = we.text; we.text = t.replace('in 2 days', 'in 5 days'); const bad1 = chkWarBegun(we); we.text = t; [w.a, w.b] = [w.b, w.a]; const bad2 = chkWarBegun(we); [w.a, w.b] = [w.b, w.a]; const rt = r1.t; r1.t = r2.t - 40 * 24; const bad3 = chkWarBegun(we); r1.t = rt;
          ok('war-begun: the wrong span, the wrong side said to begin it, and raids forty days apart fail', bad1?.[0] === 'not-so' && bad2?.[0] === 'who-began' && bad3?.[0] === 'too-far-apart', JSON.stringify([bad1, bad2, bad3])); }
        if (w) {
          const r3 = raidOf(u, v0), r3d = r3.d; r3.d = { from: u.id }; const nw = chkWarRaid(r3, { warned: false, seenAt: 0 }); r3.d = r3d;
          C.warRaid(u, v0, r3.id); const inw = chkWarRaid(r3, { warned: false, seenAt: 0 }), wd = chkWarRaid(r3, { warned: true, seenAt: S.t - 2 });
          w.seen[0] = S.t; const n0 = S.events.length, st = u.stock.bread, back = C.FX.raid(A, u.id), raided = S.events.length !== n0 || u.stock.bread !== st; w.seen[0] = 0; A.carry = keep.carry;
          ok('war-raid: a raid in a war written as part of it passes; one written outside it, or made where one of theirs was seen that night, fails; and the sim does not raid a watched store', inw === null && nw?.[0] === 'not-in-war' && wd?.[0] === 'watched' && back === false && !raided, JSON.stringify([inw, nw, wd, back, raided]));
          const why = (lbl, s) => chkWarWhy(A, lbl, s), WATCH = `we were at war with ${u.name}, and their people had taken food from our store by night`;
          const k1 = why('keep watch over the store', WATCH), r1b = w.raids[1]; w.raids[1] = 0; const k2 = why('keep watch over the store', WATCH); w.raids[1] = r1b;
          const k3 = why(`carry food to ${u.name} as an offer of peace`, `we were at war with ${u.name}, there had been no raid or blow between us for a month, and we had food to spare`);
          ok('war-why: a watch kept against a village that raided us in the war passes; against one that has not, fails; an offer of peace with a raid days before fails', k1 === null && k2?.[0] === 'not-raided' && k3?.[0] === 'harm-since', JSON.stringify([k1, k2, k3]));
          S.t += 40 * 24; const pe = C.eventById(C.peaceTaken(A, v0, u, w)), p1 = chkWarEnded(pe, { carrier: { d: 1.5, food: true } }), p2 = chkWarEnded(pe, { carrier: { d: 30, food: true } });
          const lt = w.last, tt = S.t; S.t = r3.t + 5 * 24; w.t1 = S.t; const p3 = chkWarEnded(pe, { carrier: { d: 1.5, food: true } }); S.t = tt; w.t1 = tt; w.last = lt;
          ok('war-ended: an offer of peace carried to the store forty days after the last raid ends the war and passes; carried from 30 m off, or five days after a raid, fails', p1 === null && w.end === 'peace' && p2?.[0] === 'not-there' && p3?.[0] === 'harm-since', JSON.stringify([p1, p2, p3, w.end]));
          // the morning round: a second war with Testwick, nobody living there, ended as gone
          const w2 = { ...w, id: S.next++, t1: 0, end: '', endEv: 0 }; S.wars.push(w2); const n1 = S.events.length; C.warsDaily(); const ge = S.events.slice(n1).find((e) => e.type === 'warend'), g1 = ge && chkWarEnded(ge);
          let g2 = null; if (ge) { const tx = ge.text; ge.text = tx.replace('nobody is left', 'only two grown people are left'); g2 = chkWarEnded(ge); ge.text = tx; }
          ok('war-ended: the morning round ends a war with a village nobody lives in, and says so; said otherwise, it fails', ge && g1 === null && w2.end === 'gone' && g2?.[0] === 'words', JSON.stringify([ge && ge.text, g1, g2]));
        }
        // blame-held: a naming before; the next one holds to it, unless somebody has since been caught at the store
        const N = { id: S.next++, v: v0.id, about: A.id, truth: A.id, ev: 0, t: S.t - 10 * 24, open: true, why: 'first', was: 0, say: 0 };
        const blame = (about, why, text) => { const e = mk('rumour', { v: v0.id, text, d: about === A.id ? undefined : { false: true, why } }), r = { id: S.next++, v: v0.id, about, truth: A.id, ev: 0, t: S.t, open: true, why, was: 0, say: e.id }; S.rumours = [N, r]; return chkBlame(e); };
        const b1 = blame(A.id, 'held', `Food went missing from the store. ${v0.name} still holds ${A.name} to blame.`), b2 = blame(B.id, 'first', `Food went missing from the store. Word went round ${v0.name} that ${B.name} was to blame — wrongly.`);
        mk('theft', { v: v0.id, who: [B.id, A.id], t: S.t - 24, w: 2 });
        const b3 = blame(A.id, 'held', `Food went missing from the store. ${v0.name} still holds ${A.name} to blame.`), b4 = blame(B.id, 'caught', `Food went missing from the store. Word went round ${v0.name} that ${B.name} was to blame — wrongly. ${B.name} had been caught at the store before.`);
        ok('blame-held: held to the one named before passes; a new name with nothing new seen fails; once another is caught at the store, holding to the old name fails and naming the one caught passes', b1 === null && b2?.[0] === 'flip' && b3?.[0] === 'flip' && b4 === null, JSON.stringify([b1, b2, b3, b4]));
      } finally {
        S.villages = S.villages.filter((x) => x !== u); S.t = keep.t; S.next = keep.next; S.events.length = keep.n; S.wars = keep.wars; if (!keep.wars) delete S.wars; S.tension = keep.tension; S.rumours = keep.rumours; if (keep.firsts) S.firsts = keep.firsts; else delete S.firsts;
        for (const k of Object.keys(v0.rel)) if (!(k in keep.rel)) delete v0.rel[k]; Object.assign(v0.rel, keep.rel); A.mem = keep.mem; A.mind = keep.mind; A.say = keep.say; A.carry = keep.carry; A.renown = keep.renown;
      }
      else ok('war rules: two grown people in the village to try them on', false, `${adults.length} grown`);
    }
    // court-note, court-begun, court-why, wed-courted and court-ended (build 34): a man and a woman of the village made free
    // to court for the moment, and the sim's own courtship code run on them, the clock set on; everything put back after
    { const grown = S.people.filter((x) => !x.gone && x.age >= ADULT), A = grown.find((x) => x.sex === 'f'), B = A && grown.find((x) => x.sex === 'm' && !kinOf(A, x) && Math.abs(A.age - x.age) < 16);
      if (A && B) {
        const F = ['spouse', 'betrothed', 'court', 'widowed', 'brought', 'mem', 'mind', 'th', 'task', 'village', 'joined'], keep = { t: S.t, next: S.next, n: S.events.length, courts: S.courts, tension: S.tension, flash: C.flash.length, A: F.map((k) => A[k]), B: F.map((k) => B[k]), ra: A.rel[B.id], rb: B.rel[A.id], base: new Map(courtBase), seen: new Map(courtSeen) };
        try {
          for (const x of [A, B]) { x.spouse = 0; x.betrothed = 0; x.court = 0; x.widowed = undefined; x.mem = x.mem.slice(); x.mind = x.mind.slice(); x.th = x.th.slice(); }
          S.courts = []; courtBase.clear(); courtSeen.clear();
          // (counted before the watch began: three talks at work and one at the fire, each way; A once saw to B)
          A.rel[B.id] = { a: 0.5, c: 7, cw: [3, 1, 0, 0] }; B.rel[A.id] = { a: 0.45, c: 7, cw: [3, 1, 0, 1] }; courtBase.set(`${A.id}>${B.id}`, [3, 1, 0, 0]); courtBase.set(`${B.id}>${A.id}`, [3, 1, 0, 1]);
          B.brought = [A.id, S.t]; const n1 = chkCourtNote(B, A, 'k'); B.brought = undefined; const n2 = chkCourtNote(B, A, 'k'), n3 = chkCourtNote(A, B, 't'), n4 = chkCourtNote(A, A, 'w');
          ok('court-note: a cup of water just brought counts as a kindness; nothing done, a tale nobody was at, and one who cannot court fail', n1 === null && n2?.[0] === 'no-kindness' && n3?.[0] === 'no-tale' && n4?.[0] === 'not-courtable', JSON.stringify([n1, n2, n3, n4]));
          const could = courtableNow(A, B), c = C.courtBegin(A, B), be = c && C.eventById(c.ev), g1 = be && chkCourtBegun(be, could);
          let g2 = null, g3 = null; if (be) { const tx = be.text; be.text = tx.replace('working side by side', 'sitting at the fire'); g2 = chkCourtBegun(be, could); be.text = tx; c.why.w++; g3 = chkCourtBegun(be, could); c.why.w--; }
          ok('court-begun: seven fond talks, mostly at work, and a kindness begin a courtship whose line says so; another reason in its words, or a count not seen, fails', g1 === null && g2?.[0] === 'words' && g3?.[0] === 'counts' && /working side by side and sitting at the fire|working side by side, and /.test(be ? be.text : ''), be ? `${be.text} ${JSON.stringify([g1, g2, g3])}` : 'no line');
          const y1 = chkCourtWhy(A, `walk out with ${B.name}`, `${B.name} and I were walking out together`), y2 = chkCourtWhy(A, 'walk out with Nobody', 'Nobody and I were walking out together');
          const y3 = chkCourtWhy(A, `walk out with ${B.name} (could not)`, `${B.name} and I were walking out together`), y4 = chkCourtWhy(A, 'walk out with Nobody (could not)', 'Nobody and I were walking out together');
          ok('court-why: walking out with the one I court passes; with another fails; and so for a walk out that could not be done', y1 === null && y2?.[0] === 'not-courting' && y3 === null && y4?.[0] === 'not-courting', JSON.stringify([y1, y2, y3, y4]));
          const p1 = chkPromise(A, B); if (c) { c.walks = 2; c.t = S.t - 8 * 24; } const p2 = chkPromise(A, B);
          ok('wed-courted: a promise after no walk fails; after two walks and eight days it passes', p1?.[0] === 'few-walks' && p2 === null, JSON.stringify([p1, p2]));
          if (c) { c.t = S.t; c.last = S.t; } S.t += 41 * 24; const n0 = S.events.length; C.courtsDaily(); const ce = S.events.slice(n0).find((e) => e.type === 'courtend'), e1 = ce && chkCourtEnded(ce);
          let e2 = null; if (ce) { const tx = ce.text; ce.text = tx.replace('41 days', '45 days'); e2 = chkCourtEnded(ce); ce.text = tx; }
          const fake = { id: S.next++, t: S.t, type: 'wedding', text: `${A.name} and ${B.name} were wed.`, who: [A.id, B.id], v: A.village, because: [], w: 2, d: { court: c ? c.id : 0 } }, wd = chkWedding(fake);
          ok('court-ended: forty-one days without a walk ends the courtship and its line says so; another count fails; a wedding on a courtship that faded fails', ce && e1 === null && c.end === 'cold' && e2?.[0] === 'words' && wd?.[0] === 'record', JSON.stringify([ce && ce.text, e1, e2, wd]));
          // (and "has gone to live in" said of one who lived in another village from before it began fails; of one who
          // went there since, it does not fail for that)
          let m1 = null, m2 = null; const u = S.villages.find((x) => x.id !== A.village);
          if (ce && c && u) { const tx = ce.text, d = ce.d; c.end = 'moved'; ce.d = { court: c.id, end: 'moved' }; ce.text = `${A.name} and ${B.name} are no longer walking out together: ${B.name} has gone to live in ${u.name}.`; B.village = u.id;
            B.joined = c.t - 24; m1 = chkCourtEnded(ce); B.joined = c.t + 24; m2 = chkCourtEnded(ce); c.end = 'cold'; ce.d = d; ce.text = tx; }
          ok('court-ended: "has gone to live in" another village fails of one who lived there before the courtship began, and not of one who went since', !u || (m1?.[0] === 'lived-apart' && m2?.[0] !== 'lived-apart'), JSON.stringify([m1, m2]));
        } finally {
          S.t = keep.t; S.next = keep.next; S.events.length = keep.n; S.courts = keep.courts; if (!keep.courts) delete S.courts; S.tension = keep.tension; C.flash.length = keep.flash;
          F.forEach((k, i) => { A[k] = keep.A[i]; B[k] = keep.B[i]; }); if (keep.ra) A.rel[B.id] = keep.ra; else delete A.rel[B.id]; if (keep.rb) B.rel[A.id] = keep.rb; else delete B.rel[A.id];
          courtBase.clear(); for (const [k, v] of keep.base) courtBase.set(k, v); courtSeen.clear(); for (const [k, v] of keep.seen) courtSeen.set(k, v);
        }
      } else ok('courtship rules: a grown man and woman, not kin, to try them on', false, `${grown.length} grown`);
    }
    // (build 43) leaving has a reason: a trip to new ground made up and put on record for the moment, with its telling,
    // a party's line and a lone leaving's; each check passed on the truth and failed on a word changed; everything put back after
    if (C.tripHour) {
      const grown = S.people.filter((x) => !x.gone && x.age >= ADULT && x.village === v.id && x.id !== v.head && x.spouse !== v.head), A = grown[0], B = grown.find((x) => x !== A && x.id !== A.spouse), H = anyone43(v.head);
      if (A && B) {
        const keep = { trips: S.trips, n: S.events.length, next: S.next, nv: S.villages.length, A: [A.task, A.settling, A.away, A.say], B: [B.task, B.settling, B.away, B.say], famine: v.cond.famine };
        try {
          const V = v.name, t = { id: -43, v: v.id, by: A.id, lead: A.id, x: Math.min(S.N - 3, v.x + 24), z: v.z, where: '', why: null, st: 'out', saw: null, said: '', heard: [B.id], t: S.t }; t.where = ground43(t, v);
          S.trips = [...(S.trips || []), t];
          const pop = S.people.filter((r) => !r.gone && r.village === v.id).length; t.why = [['many', `${V} has grown to ${pop} people`]];
          A.task = { k: 'scout', steps: [], i: 0 };
          const sc = (text) => scoutRes({ type: 'scout', who: [A.id], v: v.id, text, d: { trip: -43 } });
          ok('scout-went: the count as the village has it passes; another count, a hunger not on and another ground fail', sc(`${A.name} walked out from ${V} to look at the ground ${t.where}: ${V} has grown to ${pop} people.`) === null && sc(`${A.name} walked out from ${V} to look at the ground ${t.where}: ${V} has grown to ${pop + 3} people.`)?.[0] === 'wrong-count'
            && (v.cond.famine = 0, sc(`${A.name} walked out from ${V} to look at the ground ${t.where}: ${V} is going hungry.`)?.[0] === 'not-hungry') && sc(`${A.name} walked out from ${V} to look at the ground at Nowhere: ${V} has grown to ${pop} people.`)?.[0] === 'where');
          const sy = (text) => { const m = text.match(RE_SCOUT43); return m ? chkScout43(A, m) : ['no match']; };
          ok('scout-said: walking out on the trip with its first reason passes; another reason fails', sy(`Walking out to look at the ground ${t.where}: ${t.why[0][1]}.`) === null && sy(`Walking out to look at the ground ${t.where}: ${V} is short of roofs.`)?.[0] === 'not-the-reason');
          ok('scout-said: out on the ground, looking it over, fails from the village', (dist(A, [t.x + 0.5, t.z + 0.5]) < 8) || sy(`Out on the ground ${t.where}, looking it over.`)?.[0] === 'not-on-the-ground');
          ok('scout-why: the trip\'s reasons pass; others fail', chkScoutWhy43(A, 'go and look at new ground', C.past(t.why[0][1])) === null && chkScoutWhy43(A, 'go and look at new ground', `${V} is going hungry`)?.[0] === 'not-the-reason');
          t.said = saw43(t); t.saw = { soil: 0 };
          const far = sawRes43(A, t), near = (() => { const k = [A.x, A.z]; A.x = t.x + 0.5; A.z = t.z + 0.5; const r = [sawRes43(A, t), (t.said = 'good dark soil and plenty of wood', sawRes43(A, t))]; A.x = k[0]; A.z = k[1]; t.said = saw43(t); return r; })();
          ok('scout-saw: the ground read where they stand passes; other words fail; seen from afar fails', near[0] === null && near[1]?.[0] === 'not-so' && (dist(A, [t.x + 0.5, t.z + 0.5]) <= 8 || far?.[0] === 'not-there'), JSON.stringify([far, near]));
          t.st = 'told';
          const told = (n, said = t.said) => toldRes({ type: 'scouted', who: [A.id], v: v.id, text: `${A.name} came back from the ground ${t.where} and told of it at the fire in ${V}: ${said}. Seven heard it.`, d: { trip: -43 } }, n);
          ok('scout-told: seven sitting listening, as said, passes; five fails; other words of what was seen fail', told(7) === null && told(5)?.[0] === 'wrong-count' && told(7, 'nothing at all')?.[0] === 'not-what-was-seen');
          // the party: A (the scout) and B (who heard it) go; H, the head, stays
          const ex = { id: S.next++, t: S.t, type: 'exodus', text: '', who: [A.id, B.id], v: v.id, because: [], w: 3, d: { trip: -43, go: [[A.id, 'I walked out and saw the ground myself'], [B.id, `I heard ${A.name} tell of ${t.said}`]], stay: H ? [[H.id, `I lead ${V}, and my place is here`]] : [] } };
          S.events.push(ex);
          const jr = journey43(ex);
          ok('journey-why: the scout\'s own walk, the telling heard and the head staying pass', jr.every((r) => r[2] === null), JSON.stringify(jr.map((r) => [r[1], r[2]])));
          ex.d.go[1][1] = `my ${B.sex === 'f' ? 'husband' : 'wife'} Nobody goes, and ${V} is going hungry`; ex.d.stay = [[B.id, 'I am too old to begin again at a new fire']];
          const jb = journey43(ex);
          ok('journey-why: kin who do not go, one who went said to stay, fail', jb[1][2]?.[0] === 'not-going' && jb[2][2]?.[0] === 'went', JSON.stringify(jb.map((r) => r[2])));
          ex.d.stay = H ? [[H.id, `I lead ${V}, and my place is here`]] : []; ex.d.go[1][1] = `I heard ${A.name} tell of ${t.said}`;
          const st = (q, text) => { const m = text.match(/^Staying in (.+?): (.+)\.$/); return chkStay43(q, m); };
          if (H) ok('stay-said: the head\'s own reason passes; one not on the line fails; another\'s line fails', st(H, `Staying in ${V}: I lead ${V}, and my place is here.`) === null && st(H, `Staying in ${V}: I am sick.`)?.[0] === 'not-their-reason' && st(A, `Staying in ${V}: I am sick.`)?.[0] === 'not-staying');
          ok('stay-said: "nothing calls me away" of one with a reason to go fails', reasons43(B, `nothing calls me away from ${V}`, ctx43(ex), STAY43)?.[0] === 'has-a-reason');
          B.settling = -43; B.task = { k: 'settle', steps: [], i: 0 };
          const lv = (text) => { const m = text.match(RE_LEAVE43); return m ? leaveRes(B, m) : ['no match']; };
          ok('leave-said: the line\'s own reason passes; another reason, another ground fail', lv(`Leaving ${V} for the ground ${t.where}: I heard ${A.name} tell of ${t.said}.`) === null && lv(`Leaving ${V} for the ground ${t.where}: I have no roof of my own in ${V}.`)?.[0] === 'not-their-reason' && lv(`Leaving ${V} for the ground at Nowhere: I heard ${A.name} tell of ${t.said}.`)?.[0] === 'where');
          ok('leave-said (the reason): the line\'s own passes; another fails', leaveWhy43(B, `I heard ${A.name} tell of ${t.said}`) === null && leaveWhy43(B, 'my family goes')?.[0] === 'not-their-reason');
          // the fire lit: a village standing on the trip's ground
          const u = { id: -43, name: 'Testholt', x: t.x, z: t.z }; S.villages.push(u);
          const fe = (text) => foundedRes43({ type: 'founding', who: [A.id], v: -43, text, d: { trip: -43 } }, 2);
          ok('founded-said: the party\'s count and names pass; another count, another village fail', fe(`${A.name} led 2 people out of ${V} to new ground and lit the first fire of Testholt there.`) === null && fe(`${A.name} led 5 people out of ${V} to new ground and lit the first fire of Testholt there.`)?.[0] === 'wrong-count' && fe(`${A.name} led 2 people out of Nowhere to new ground and lit the first fire of Testholt there.`)?.[0] === 'misnamed');
          const fb = (text) => foundedRes43({ type: 'founding', who: [B.id], v: -43, text, d: { trip: -43 } }, 2);
          ok('founded-said: one not the leader lighting it, in its own words, passes; said to have led them fails', fb(`${B.name} lit the first fire of Testholt on new ground, and 2 people of ${V} came out to it.`) === null && fb(`${B.name} led 2 people out of ${V} to new ground and lit the first fire of Testholt there.`)?.[0] === 'not-the-leader');
          // a lone leaving: sick at heart that often, as the line keeps it; and a household the lightning drove off
          const lo = { id: S.next++, t: S.t, type: 'leaving', text: '', who: [A.id], v: v.id, d: { go: [[A.id, `I have been sick at heart in ${V} twice over, and have no husband, wife or child to keep me`]], low: 2 } };
          const kin = !!C.living(A.spouse) || (A.kids || []).some((id) => C.living(id)), l1 = journey43(lo)[0][2]; lo.d.low = 3; const l2 = journey43(lo)[0][2];
          ok('journey-why: sick at heart twice over passes for one with nobody of their own (has-kin for one with); three times on the line fails', (kin ? l1?.[0] === 'has-kin' : l1 === null) && l2?.[0] === 'wrong-count', JSON.stringify([l1, l2]));
          const mv = { id: S.next++, t: S.t, type: 'moved', text: '', who: [A.id], v: v.id, d: { n: 3, days: 2, go: [[A.id, 'lightning had struck our household three times in two days']] } };
          const m1 = journey43(mv)[0][2]; mv.d.go[0][1] = 'lightning had struck our household four times in two days'; const m2 = journey43(mv)[0][2];
          ok('journey-why: the lightning\'s count on the household\'s line passes; another fails', m1 === null && m2?.[0] === 'wrong-count', JSON.stringify([m1, m2]));
          ok('journey-why: a reason in no known form fails', reasons43(A, 'the moon told me to', ctx43(mv), GO43)?.[0] === 'unknown-form');
        } finally {
          S.trips = keep.trips; S.events.length = keep.n; S.next = keep.next; S.villages.length = keep.nv; v.cond.famine = keep.famine;
          [A.task, A.settling, A.away, A.say] = keep.A; [B.task, B.settling, B.away, B.say] = keep.B;
        }
      } else ok('leaving rules: two grown people in the village to try them on', false, `${grown.length} grown`);
    }
    // (build 45) keeping apart from the sick: q given a cough that p saw a little while ago (put back after); p moved about
    // the fire to try each line where it holds and where it does not
    if (C.knowsSick) {
      const keep = { qs: q.sick, p: [p.x, p.z, p.task, p.spouse, p.leg, p.in], r: [r.x, r.z, r.leg, r.in, r.asleep], q: [q.task] };
      try {
        const t0 = S.t - 30, kt = S.t - 20, she = q.sex === 'f' ? 'she' : 'he', ing = ILL.cough.ing, since = C.sinceWhen(kt), wrong = since === 'for days' ? 'since this morning' : 'for days';
        q.sick = { s: 9e8, k: 'cough', st: 1, t0, on: t0 + 2, sev: 0.2, pk: 0.3, dur: 8, d: 1, src: ['?', 0], how: '?', kn: [[p.id, 'saw', kt, 0]] };
        const qa = w.pos(q, [0, 0, -1]), put = (o, d) => { o.leg = null; o.in = 0; o.x = qa[0] + d; o.z = qa[1]; };
        const ap = (text, who = p) => { const m = text.match(RE_APART45); return m ? chkApart45(who, m) : 'no match'; };
        put(p, 3.4);
        ok('apart-said: "Sitting apart from Q" 3.4 m from them passes; at 1 m fails', ap(`Sitting apart from ${q.name}: ${she} has been ${ing} ${since}.`) === null && (put(p, 1), ap(`Sitting apart from ${q.name}: ${she} has been ${ing} ${since}.`)?.[0] === 'not-apart'));
        { const v = vil(q), at3 = [qa[0] + 3.4, qa[1]]; put(p, 3.4);
          q.task = { k: 'eat', steps: [['do', 300, 'eat']], i: 0, spot: [`tend:${v ? v.id : 0}`, 0, at3[0] - 1, at3[1]] }; const h1 = ap(`Sitting apart from ${q.name}: ${she} has been ${ing} ${since}.`);
          q.task = { k: 'social', steps: [['do', 300, 'sit']], i: 0, spot: [`seat:${v ? v.id : 0}`, 0, at3[0] - 1, at3[1]] }; const h2 = ap(`Sitting apart from ${q.name}: ${she} has been ${ing} ${since}.`); q.task = keep.q[0];
          ok('apart-said: a place held by the pot is not where Q sits (passes); a seat held 1 m from me is (fails)', h1 === null && h2?.[0] === 'not-apart', JSON.stringify([h1, h2])); }
        put(p, 3.4);
        const a2 = ap(`Sitting apart from ${q.name}: ${she} has been ${ing} ${wrong}.`), a3 = ap(`Sitting apart from ${q.name}: ${she === 'she' ? 'he' : 'she'} has been ${ing} ${since}.`), a4 = ap(`Sitting apart from ${q.name}: ${she} has been ${ILL.flux.ing} ${since}.`), a5 = ap(`Sitting apart from ${q.name}: ${she} has been ${ing} ${since}.`, r);
        ok('apart-said: the wrong "since", "he" for "she", another illness, and one who does not know of it each fail', a2?.[0] === 'since' && a3?.[0] === 'pronoun' && a4?.[0] === 'wrong-illness' && a5?.[0] === 'unknown', JSON.stringify([a2, a3, a4, a5]));
        put(p, 1.5); p.task = { k: 'social', steps: [['go', qa[0] + 3.5, qa[1]], ['do', 300, 'sit']], i: 0 };
        const m1 = ap(`Moving away from ${q.name}: ${she} has been ${ing} ${since}.`); p.task.steps[0][1] = qa[0] + 2; const m2 = ap(`Moving away from ${q.name}: ${she} has been ${ing} ${since}.`);
        ok('apart-said: "Moving away from Q" beside them, going 3.5 m off, passes; going 2 m off fails', m1 === null && m2?.[0] === 'not-apart', JSON.stringify([m1, m2]));
        p.task = { k: 'build', j: 77, steps: [], i: 0 }; q.task = { k: 'build', j: 77, steps: [], i: 0 };
        const w1 = ap(`Working apart from ${q.name}: ${she} has been ${ing} ${since}.`); q.task.j = 78; const w2 = ap(`Working apart from ${q.name}: ${she} has been ${ing} ${since}.`);
        ok('apart-said: "Working apart from Q" at the same job passes; at another fails', w1 === null && w2?.[0] === 'not-same-job', JSON.stringify([w1, w2]));
        q.task = keep.q[0];
        const kb = (text) => { const m = text.match(RE_KINBY45); return m ? chkKinBy45(p, m) : 'no match'; }, word = q.sex === 'f' ? 'wife' : 'husband';
        put(p, 1.2); const k0 = kb(`Sitting by ${q.name} though ${she} has been ${ing} ${since}: ${she} is my ${word}.`); p.spouse = q.id; const k1 = kb(`Sitting by ${q.name} though ${she} has been ${ing} ${since}: ${she} is my ${word}.`), k2 = kb(`Sitting by ${q.name} though ${she} has been ${ing} ${since}: ${she} is my ${q.sex === 'f' ? 'sister' : 'brother'}.`);
        put(p, 5); const k3 = kb(`Sitting by ${q.name} though ${she} has been ${ing} ${since}: ${she} is my ${word}.`); p.spouse = keep.p[3];
        ok('kin-by-sick: "she is my wife" of one who is passes beside them; of one who is not, of a sister who is a wife, and 5 m off fail', k0?.[0] === 'not-kin' && k1 === null && k2?.[0] === 'not-kin' && k3?.[0] === 'not-by', JSON.stringify([k0, k1, k2, k3]));
        const st = (text) => { const m = text.match(RE_SAWTO45); return m ? chkSawTo45(p, m) : 'no match'; };
        put(p, 1); const s1 = st(`Saw to ${q.name}, though ${she} has been ${ing} ${since}: ${she} needed seeing to.`); put(p, 6); const s2 = st(`Saw to ${q.name}, though ${she} has been ${ing} ${since}: ${she} needed seeing to.`); put(p, 1); const s3 = st(`Saw to ${q.name}, though ${she} has been ${ing} ${since}: ${she} is my ${word}.`);
        ok('tend-though: beside them, "needed seeing to" passes; 6 m off fails; "is my wife" of one who is not fails', s1 === null && s2?.[0] === 'not-beside' && s3?.[0] === 'not-kin', JSON.stringify([s1, s2, s3]));
        // knew-sick: r sees q within 10 m, not at 14; told by p beside, not by p far off, nor by one who did not know
        r.asleep = false; put(r, 6); const n1 = knewRes45(q, r, 'saw'); put(r, 14); const n2 = knewRes45(q, r, 'saw');
        put(p, 2); put(r, 4); const n3 = knewRes45(q, r, 'told', p.id); put(p, -8); const n4 = knewRes45(q, r, 'told', p.id); const n5 = knewRes45(q, p, 'told', r.id);
        ok('knew-sick: seen at 6 m passes, at 14 m fails; told by p, who knew, beside them passes, 12 m off fails, and by one who did not know fails', n1 === null && n2?.[0] === 'out-of-sight' && n3 === null && n4?.[0] === 'not-talking' && n5 === null && knewRes45(q, far, 'told', r.id)?.[0] === 'teller-did-not-know', JSON.stringify([n1, n2, n3, n4, n5]));
      } finally {
        q.sick = keep.qs; [p.x, p.z, p.task, p.spouse, p.leg, p.in] = keep.p; [r.x, r.z, r.leg, r.in, r.asleep] = keep.r; q.task = keep.q[0];
      }
    }
    // (build 57) a roof choice read clause by clause, and the needs in their order
    if (ROOFS && C.chooseRoof) {
      const a = S.people.find((x) => !x.gone && x.age >= ADULT && x.village === v.id), wood = Math.floor(v.stock.wood);
      const real = C.chooseRoof(a, v), [r0, n0] = roofRes(a, v, null, real);
      ok('roof-why: the sim\'s own choice passes', !r0 && !n0, String(r0 || n0) + ': ' + real.why);
      ok('roof-why: a woodpile miscounted fails', (roofRes(a, v, null, { roof: 'thatch', why: `the woodpile (${NUM(wood + 3)}) had too little to spare for shingles` })[0] || [])[0] === 'untrue');
      ok('roof-why: a splitter who is not there fails', (roofRes(a, v, null, { roof: 'thatch', why: 'Nobody Atall can split shingles' })[0] || [])[0] === 'untrue');
      const home = S.buildings.find((b) => b.id === a.home), was = home && home.prog; if (home) home.prog = 0.5;
      ok('roof-needs: shingles with no roof over their head fail', (roofRes(a, v, null, { roof: 'shingle', why: '' })[1] || [])[0] === 'need-unmet');
      if (home) home.prog = was;
    }
    // (build 58) a hand to the work, the weather and a site given up: last, for they change the world they are tried on
    if (C.hastenAt) {
      const d = (k, fn) => { const r = run.rules[k], e0 = r.events, b0 = r.badEvents, x = fn(); return { n: r.events - e0, bad: r.badEvents - b0, sub: r.ex.length ? r.ex[r.ex.length - 1].sub : '', x }; };
      for (let k = 0; k < 2400 && !S.people.some((q) => !q.gone && !q.asleep && !q.in && q.task && !q.task.hx && C.workLeft(q) > 600); k++) w.stepMs(60000);
      const hp = S.people.find((q) => !q.gone && !q.asleep && !q.in && q.task && !q.task.hx && C.workLeft(q) > 600);
      if (hp) {
        const a = C.pos(hp), h1 = d('hasten-said', () => w.god('hasten', a[0], a[1], hp.id)), h2 = d('hasten-said', () => w.god('hasten', a[0], a[1], hp.id));
        ok('hasten-said: a task hastened passes; the same task again makes no line (a task is hastened once) (build 58)', h1.n === 1 && h1.bad === 0 && h2.n === 0 && /hastened already/.test(w.hand().hasten.no), JSON.stringify([h1, h2, w.hand().hasten.no]));
        const was = hp.task.hx[1]; hp.task.hx[1] = was + 600; const c1 = d('hasten-card', () => look56(hp)); hp.task.hx[1] = was; const c2 = d('hasten-card', () => look56(hp));
        ok('hasten-card: the card as kept passes (and a card made from a doctored mark is read from the same mark, so it passes too: the line is the check)', c1.bad === 0 && c2.n === 1 && c2.bad === 0, JSON.stringify([c1, c2]));
      } else ok('hasten-said: somebody at work to hasten', false, 'nobody');
      const v = S.villages.find((u) => u.pop > 0), b1 = d('bless-said', () => w.god('blessing', v.x + 0.5, v.z + 0.5)), b2 = d('bless-said', () => w.god('blessing', v.x + 0.5, v.z + 0.5));
      ok('bless-said: a blessing passes; a second on a village blessed already makes no line (build 58)', b1.n === 1 && b1.bad === 0 && b2.n === 0, JSON.stringify([b1, b2]));
      const W = S.weather, keepW = [W.kind, W.temp]; W.kind = 'rain'; W.temp = -5; const wt = d('weather-true', () => look()); W.kind = 'snow'; W.temp = 6; const wt2 = d('weather-true', () => look()); [W.kind, W.temp] = keepW;
      ok('weather-true: rain at -5 fails, snow at 6 fails (build 58)', wt.bad >= 1 && wt2.bad >= 1, JSON.stringify([wt, wt2]));
      let site = S.buildings.find((b) => b.prog < 1 && !b.gave && b.kind !== 'hearth' && b.v === v.id) || S.buildings.find((b) => b.prog < 1 && !b.gave && b.kind !== 'hearth');
      if (!site && C.chooseSite) { const o = S.people.find((q) => !q.gone && q.village === v.id && q.age >= ADULT), at = o && C.chooseSite(o, v, 'pen'); if (at) site = C.raise(v, 'pen', at.x, at.z, false, { owner: o.id, why: 'for the selftest' }); }      // (none under way: one marked, as FX.mark would)
      if (site && C.giveUp) {
        const sv = S.villages.find((u) => u.id === site.v), g1 = d('abandon-why', () => C.giveUp(sv, site));
        ok('abandon-why: a site given up the day it last had work, said to have waited 30 days or more, fails (build 58)', g1.n === 1 && g1.bad === 1 && /days|steps|spare|wants/.test(g1.sub), JSON.stringify(g1));
        const y1 = d('decay', () => C.siteDecay(sv, site)); site.gave.next = S.t; const y2 = d('decay', () => C.siteDecay(sv, site));
        ok('decay: a step falling in before its week is out fails; at its week it passes (build 58)', y1.bad === 1 && y1.sub === 'too-soon' && (y2.n === 0 || y2.bad === 0), JSON.stringify([y1, y2]));
      } else ok('abandon-why: a site to try it on', false, 'none');
    }
    // (build 62) tents: each check on a scout, a carter and a cutter set out past the rim by hand, and a village tent
    { const tw = (o, kv, fn) => { const old = {}; for (const k in kv) { old[k] = o[k]; o[k] = kv[k]; } try { return fn(); } finally { Object.assign(o, old); } };
      const tv = S.villages.find((u) => u.pop > 0) || S.villages[0], p = S.people.find((q) => !q.gone && q.village === tv.id && q.age >= ADULT);
      if (p) {
        const trip = { id: -62, kind: 'far', t0: S.t - 30, v: tv.id, side: 'west' }, tents = [], camps = [{ id: -63, x: -15, z: 40, shut: 0 }];
        const sideOf = (x, z) => { const d = [-x, x - S.N, -z, z - S.N]; return ['west', 'east', 'north', 'south'][d.indexOf(Math.max(...d))]; };
        const past = (x, z) => Math.max(0 - x, x - S.N, 0 - z, z - S.N, 0), night = () => ({ h: 20, up: 6, down: 19 }), noon = () => ({ h: 12, up: 6, down: 19 });
        const here = { far: [-62, 2, 40], farT: -62, x: -40, z: 40, task: null, carry: null, asleep: false, sick: null, wounds: [], camp: 0, in: 0, io: null, leg: null };
        const run62 = (fn, kv = {}, cv = {}) => tw(S, { trips: [...(S.trips || []), trip], far: { ...(S.far || {}), tents, camps } }, () => tw(C, { sun: night, farPast: past, farSides: sideOf, pos: (q) => [q.x, q.z], ...cv }, () => tw(p, { ...here, ...kv }, fn)));
        const day2 = `the night came on the second day out from ${tv.name}, a short walk past the rim`;
        const w1 = run62(() => chkTentWhy(p, 'pitch a tent for the night', day2)), w2 = run62(() => chkTentWhy(p, 'pitch a tent for the night', day2.replace('second', 'first'))), w3 = run62(() => chkTentWhy(p, 'pitch a tent for the night', day2.replace('a short walk', 'just'))), w4 = run62(() => chkTentWhy(p, 'pitch a tent for the night', day2), {}, { sun: noon });
        ok('tent-why: a scout\'s "the night came on the second day out from V, a short walk past the rim" passes 30 hours out and 40 m past the rim at dusk; the first day, "just past the rim", or said at noon fail', w1 === null && w2?.[0] === 'which-day' && w3?.[0] === 'how-far' && w4?.[0] === 'light', JSON.stringify([w1, w2, w3, w4]));
        const cartWhy = `the night came on with the cart loaded, a short walk past the rim from ${tv.name}`;
        const c1 = run62(() => chkTentWhy(p, 'pitch a tent for the night', cartWhy), { carry: ['cart', 6], farT: 0 }), c2 = run62(() => chkTentWhy(p, 'pitch a tent for the night', cartWhy), { carry: null, farT: 0 });
        ok('tent-why: a carter\'s night "with the cart loaded" passes with logs on the cart; an empty one fails', c1 === null && c2?.[0] === 'not-loaded', JSON.stringify([c1, c2]));
        const campWhy = 'I am to stay at the logging camp just past the rim until it is broken up, and the light was going';
        const k1 = run62(() => chkTentWhy(p, 'pitch a tent at the camp', campWhy), { camp: -63 }), k2 = run62(() => chkTentWhy(p, 'pitch a tent at the camp', campWhy.replace('just', 'a long walk')), { camp: -63 }), k3 = run62(() => chkTentWhy(p, 'pitch a tent at the camp', campWhy), { camp: 0 });
        ok('tent-why: a cutter\'s tent at the camp, "just past the rim", passes for a camp 15 m out; "a long walk", or no camp, fail', k1 === null && k2?.[0] === 'how-far' && k3?.[0] === 'no-camp', JSON.stringify([k1, k2, k3]));
        tents.push({ id: -64, by: p.id, k: 'camp', of: -63, x: -39.1, z: 39.5, t: S.t - 24 * 12, patch: 0, fell: 0, seen: S.t });
        const s1 = run62(() => chkTentWhy(p, 'strike the tent', 'the camp past the rim was broken up')); camps[0].shut = S.t; const s2 = run62(() => chkTentWhy(p, 'strike the tent', 'the camp past the rim was broken up')); camps[0].shut = 0;
        const s3 = run62(() => chkTentWhy(p, 'strike the tent', 'I was not well enough to stay on at the camp')), s4 = run62(() => chkTentWhy(p, 'strike the tent', 'I was not well enough to stay on at the camp'), { wounds: [{ sev: 0.7, ev: 0 }] });
        ok('tent-why: "strike the tent · the camp past the rim was broken up" fails while the camp stands and passes once it is broken up; "not well enough" fails for one well, passes for one badly hurt', s1?.[0] === 'camp-stands' && s2 === null && s3?.[0] === 'not-ill' && s4 === null, JSON.stringify([s1, s2, s3, s4]));
        const a1 = run62(() => chkTentAsleep(p, 'west'), { asleep: true }), a2 = run62(() => chkTentAsleep(p, 'east'), { asleep: true }), a3 = run62(() => chkTentAsleep(p, 'west'), { asleep: true, x: -20 });
        const sm = (t) => t.match(RE_TENT62), t1 = run62(() => chkTentSaid(p, sm('Patching the tent: the canvas has begun to sag and wear.'))), t2 = run62(() => chkTentSaid(p, sm('Pitching a tent for the night, out past the rim.'))), t3 = run62(() => chkTentSaid(p, sm('The tent is up. Food from the pack, then sleep.')));
        tents.length = 0; const a4 = run62(() => chkTentAsleep(p, 'west'), { asleep: true }), t4 = run62(() => chkTentSaid(p, sm('Striking the tent at first light.'))), t5 = run62(() => chkTentSaid(p, sm('Pitching a tent for the night, out past the rim.')));
        ok('tent-said: asleep in my tent beside me, on its side, passes; the wrong side, 19 m from it, or no tent fail', a1 === null && a2?.[0] === 'which-side' && a3?.[0] === 'not-by-the-tent' && a4?.[0] === 'no-tent', JSON.stringify([a1, a2, a3, a4]));
        ok('tent-said: patching a tent pitched 12 days ago (sagging) passes; pitching with one already up fails, without one passes; "the tent is up" with one passes; striking with none fails', (TENT62 ? t1 === null : true) && t2?.[0] === 'pitched-already' && t3 === null && t4?.[0] === 'no-tent' && t5 === null, JSON.stringify([t1, t2, t3, t4, t5]));
        // a village tent: patched once it has sagged and worn thin, and a hut for a household still under canvas
        const tb = { id: -65, kind: 'tent', v: tv.id, t: S.t - 24 * 25, patch: 0, prog: 1 }, keepB = S.buildings; S.buildings = [...keepB, tb];
        try {
          const pw = (n) => tw(C, { dwellers: () => 2 }, () => chkCanvasWhy(p, `patch ${p.name}'s tent`, `the canvas of ${p.name}'s tent has sagged and worn thin in ${n} days`));
          const n1 = pw('twenty-five'), n2 = pw('ten'); tb.t = S.t - 24 * 10; const n3 = pw('ten'); tb.t = S.t - 24 * 25;
          ok('canvas-why: patching a tent lived in, pitched 25 days ago, said "in twenty-five days" passes; "ten" fails; a tent ten days old is not worn thin', n1 === null && n2?.[0] === 'no-such-tent' && n3?.[0] === 'too-new', JSON.stringify([n1, n2, n3]));
          // (build 69.1) the same reason as the card shows it, turned to the past by the build's own past()
          const pc = (n) => tw(C, { dwellers: () => 2 }, () => chkCanvasWhy(p, `patch ${p.name}'s tent`, C.past(`the canvas of ${p.name}'s tent has sagged and worn thin in ${n} days`)));
          const q1 = pc('twenty-five'), q2 = pc('ten'), q3 = tw(C, { dwellers: () => 2 }, () => chkCanvasWhy(p, `patch ${p.name}'s tent`, `the canvas of ${p.name}'s tent was worn thin in twenty-five days`));
          ok('canvas-why: the same as the card shows it ("had sagged and worn thin in twenty-five days") passes; "in ten days" fails; other words fail (build 69.1)', /had sagged/.test(C.past('the canvas has sagged')) && q1 === null && q2?.[0] === 'no-such-tent' && q3?.[0] === 'unknown-form', JSON.stringify([q1, q2, q3]));
          const uw = `${p.name}'s household still sleeps under canvas, and a hut is ready for the next stage`;
          const u1 = tw(C, { home: () => tb, developed: () => true }, () => chkCanvasWhy(p, 'carry thatch to a hut', uw)), u2 = tw(C, { home: () => tb, developed: () => false }, () => chkCanvasWhy(p, 'carry thatch to a hut', uw)), u3 = tw(C, { home: () => ({ kind: 'hut' }), developed: () => true }, () => chkCanvasWhy(p, 'carry thatch to a hut', uw));
          ok('canvas-why: "X\'s household still sleeps under canvas" passes while X lives in a tent in a village of three huts or more; with fewer huts, or X under a roof, it fails', u1 === null && u2?.[0] === 'not-grown' && u3?.[0] === 'under-a-roof', JSON.stringify([u1, u2, u3]));
          tb.strike = S.t; tb.sw = 'nobody sleeps in it any more';
          const x1 = tw(C, { dwellers: () => 0 }, () => chkCanvasWhy(p, `strike ${p.name}'s old tent`, 'nobody sleeps in it any more')), x2 = tw(C, { dwellers: () => 3 }, () => chkCanvasWhy(p, `strike ${p.name}'s old tent`, 'nobody sleeps in it any more'));
          const cw = `${p.name}'s hut is ready for the next stage, with a clay hearth: no stone was left to break within reach of ${tv.name}`, rocks = S.nodes.filter((o) => o.type === 'rock'), keepN = rocks.map((o) => o.n);
          const y1 = chkCanvasWhy(p, `hang the door and beat a clay hearth: ${p.name}'s hut`, cw); for (const o of rocks) o.n = 0; const y2 = chkCanvasWhy(p, `hang the door and beat a clay hearth: ${p.name}'s hut`, cw); rocks.forEach((o, i) => { o.n = keepN[i]; });
          const anyNear = rocks.some((o) => o.n > 0 && Math.abs(o.x - tv.x) < 62 && Math.abs(o.z - tv.z) < 62 && !C.taboo(tv, 'mine', o.x, o.z));
          ok('canvas-why: "with a clay hearth: no stone was left to break within reach of V" fails while a rock with stone in it stands within reach, and passes once none is left', (anyNear ? y1?.[0] === 'stone-near' : y1 === null) && y2 === null, JSON.stringify([anyNear, y1, y2]));
          ok('canvas-why: striking an old tent nobody sleeps in passes; one still slept in fails', x1 === null && x2?.[0] === 'lived-in', JSON.stringify([x1, x2]));
        } finally { S.buildings = keepB; }
      } else ok('tent-why: somebody grown to try it on', false, 'nobody');
    }
    { // (build 63) names, on records made up for the test
      const Sx = { villages: [{ id: 1, name: 'Emberwick' }, { id: 2, name: 'Hartford' }], dead: {} };
      const u1 = chkTownUnique(Sx); Sx.villages.push({ id: 3, name: 'hartford' }); const u2 = chkTownUnique(Sx);
      ok('town-unique: Emberwick and Hartford pass; a second "hartford" fails', u1 === null && u2?.[0] === 'same-name', JSON.stringify([u1, u2]));
      const gm = { id: 10, name: 'Maewen', family: 'Ashbrook', sex: 'f', born: 0, mother: 0, father: 0 }, mum = { id: 11, name: 'Ria', family: 'Ashbrook', sex: 'f', born: 20, mother: 10, father: 0 }, kid = { id: 12, name: 'Maewen', family: 'Ashbrook', sex: 'f', born: 50, mother: 11, father: 0 };
      const Sd = { dead: { 10: { ...gm, died: 40 } } }, anyx = (id) => ({ 10: gm, 11: mum, 12: kid })[id] || null;
      const s1 = chkShared(Sd, kid, [gm]), s2 = chkShared(Sd, { ...kid, namedFor: { id: 10, kin: 'grandmother' } }, [gm]), s3 = chkShared({ dead: {} }, { ...kid, namedFor: { id: 10, kin: 'grandmother' } }, [gm]);
      ok('name-shared: Maewen Ashbrook again with no relative named for fails; named for her grandmother Maewen Ashbrook, dead, passes; with the grandmother alive it fails', s1?.[0] === 'unexplained' && s2 === null && s3?.[0] === 'alive', JSON.stringify([s1, s2, s3]));
      const n1 = chkNamedFor(Sd, { ...kid, namedFor: { id: 10, kin: 'grandmother' } }, anyx), n2 = chkNamedFor(Sd, { ...kid, namedFor: { id: 10, kin: 'aunt' } }, anyx), n3 = chkNamedFor({ dead: { 10: { ...gm, died: 60 } } }, { ...kid, namedFor: { id: 10, kin: 'grandmother' } }, anyx), n4 = chkNamedFor(Sd, { ...kid, sex: 'm', namedFor: { id: 10, kin: 'grandmother' } }, anyx);
      ok('named-for: "her grandmother Maewen" passes; "her aunt", a grandmother dead after the birth, or a boy named for her, fail', n1 === null && n2?.[0] === 'kin' && n3?.[0] === 'after' && n4?.[0] === 'sex', JSON.stringify([n1, n2, n3, n4]));
      const sw = (t) => ({ type: 'refused', d: { hands: 0 }, text: `A stranger came out of the wild with twelve measures of food and asked Emberwick for a place at the fire. Ash sent them on: with one more mouth ${t}` });
      const w1 = chkStrangerWinter(null, sw('the store would have lasted 100 days even on lean rations, and the next harvest is 315 days off.'), 200, [], 9, 2123), w2 = chkStrangerWinter(null, sw('the store would have lasted 100 days even on lean rations, and the next harvest is 315 days off.'), 200, [{ stage: 'ripe' }], 9, 2123), w3 = chkStrangerWinter(null, sw('the store would have lasted 400 days even on lean rations, and the next harvest is 315 days off.'), 200, [], 9, 8528);
      const r1 = chkRation({ type: 'ration', text: 'Emberwick went on lean rations: the store would last 100 days at full bowls, and the next harvest is 315 days off.' }, 200, [], 10, 3050), r2 = chkRation({ type: 'ration', text: '' }, 200, [], 10, 30500), r3 = chkRation({ type: 'ration-end', text: 'Emberwick is back on full bowls: the harvest is coming in.' }, 200, [], 10, 3050);
      ok('ration: lean rations on a store of 100 days, the harvest 315 off, pass; on a store of 1000 days fail; "the harvest is coming in" with the corn all in fails', r1 === null && r2?.[0] === 'enough' && r3?.[0] === 'not-in', JSON.stringify([r1, r2, r3]));
      ok('stranger-winter: sent on in the autumn with the corn all in and 100 days of store passes; with corn still ripe in a field, or a store of 400 days, it fails', w1 === null && w2?.[0] === 'next-harvest' && w3?.[0] === 'enough', JSON.stringify([w1, w2, w3]));
      const S = createSim({ seed: 11, gen: 2 }).S;      // (a world of the second land, just begun: its first village)
      ok('town-named: a world of the second land begins with a village named for something', !!(S.villages[0] && S.villages[0].named), S.villages[0] ? S.villages[0].name : 'none');
      if (S.villages[0] && S.villages[0].named) {
        const v0 = S.villages[0], t1 = chkTownNamed(S, v0), keep = v0.named;
        v0.named = { ...keep, from: [['lake', 'the lake']], parts: ['Ember', 'wick'], line: 'Named for the lake.' }; const R = landOf63(S), wet = R.water(v0.x + 0.5, v0.z + 0.5)[1] < 1.6, t2 = chkTownNamed(S, v0);
        v0.named = { ...keep, line: 'Named for the ford over the river.' }; const t3 = chkTownNamed(S, v0); v0.named = keep;
        ok('town-named: the first village\'s "the embers of its first fire" passes; "the lake" fails where no lake reaches it; a line not of the facts kept fails', t1 === null && (wet ? t2 === null : t2?.[0] === 'not-so') && t3?.[0] === 'line', JSON.stringify([t1, wet, t2, t3]));
      }
    }
    { // (build 64) standings and the lean, on records made up for the test
      const Y = YEAR_H, mk = (n, v, work) => Array.from({ length: n }, (_, i) => ({ id: v * 100 + i, village: v, age: 30, work: i < 10 ? work : {} }));
      const Sx = { villages: [{ id: 1, name: 'Lakeby', lv: 1, lvBy: { t: 3 * Y + 5, n: 24, st: Y + 9 } }, { id: 2, name: 'Thornham' }], people: [...mk(24, 1, { fish: 6, farm: 3, hunt: 1 }), ...mk(12, 2, {})], buildings: [], animals: [] };
      const seen = new Map([[1, { t: 3 * Y + 5, n: 24, st: Y + 9 }]]), v1 = Sx.villages[0], v2 = Sx.villages[1];
      const room1 = 'Room for 30: when standings were first kept, in Year 4, it had 24 people and a storehouse finished in Year 2, which was counted as its granary.';
      const card = (o) => ({ word: 'Hamlet', room: 30, card: 'Hamlet · 24 of 30', lives: '24 live here.', head: 'A hamlet of fishers.', roomLine: room1, lean: { kind: 'water' }, ...o });
      const c1 = chkRoomCard(Sx, v1, card({}), seen), c2 = chkRoomCard(Sx, v1, card({ card: 'Hamlet · 25 of 30' }), seen), c3 = chkRoomCard(Sx, v1, card({ roomLine: room1.replace('Year 2', 'Year 3') }), seen);
      const c4 = chkRoomCard(Sx, v1, card({}), new Map([[1, { t: 3 * Y + 5, n: 12, st: Y + 9 }]])), c5 = chkRoomCard(Sx, v1, card({ word: 'Village', room: 48 }), seen), c6 = chkRoomCard(Sx, v1, card({}), null);
      const camp = { word: 'Camp', room: 16, card: 'Camp · 12 of 16', lives: '12 live here.', head: 'A camp.', roomLine: 'Room for 16: it has raised no common work yet.', lean: { kind: null } };
      const c7 = chkRoomCard(Sx, v2, camp, seen); v2.lv = 1; const c8 = chkRoomCard(Sx, v2, { ...camp, word: 'Hamlet', room: 30, card: 'Hamlet · 12 of 30', head: 'A hamlet.' }, seen); delete v2.lv;
      ok('room-card: "Hamlet · 24 of 30", taken up with 24 people and a storehouse, passes; a wrong count, a wrong year, a take-up of 12 people, a Village, a Hamlet the checker saw no take-up make, fail', c1 === null && c2?.[0] === 'count' && c3?.[0] === 'room-line' && c4?.[0] === 'take-up' && c5?.[0] === 'standing' && c6?.[0] === 'take-up', JSON.stringify([c1, c2, c3, c4, c5, c6]));
      ok('room-card: a camp of 12 that raised nothing passes as "Camp · 12 of 16"; called a Hamlet with 12 people and no take-up it fails', c7 === null && c8 && c8[0] !== null, JSON.stringify([c7, c8]));
      const land = { water: 6, sheep: 0, fields: 0 }, ln = (n) => `Lakeby fishes: of every 10 hours its grown people have lately spent ${ALL64}, ${n} were spent fishing.`;
      const l1 = chkLean(Sx, v1, { line: ln(6), kind: 'water', landLine: 'Water lies 6 m from its fire.' }, land), l2 = chkLean(Sx, v1, { line: ln(7), kind: 'water', landLine: 'Water lies 6 m from its fire.' }, land);
      const l3 = chkLean(Sx, v1, { line: ln(6), kind: 'water', landLine: 'Water lies 9 m from its fire.' }, land), l4 = chkLean(Sx, v1, { line: ln(6), kind: 'water', landLine: 'Water lies 6 m from its fire.' }, { ...land, water: null });
      const mixed = (but) => ({ line: `Lakeby has no one way of life yet: of every 10 hours its grown people have lately spent ${ALL64}, 6 were spent fishing, 3 farming and 1 hunting${but ? `, but ${but}` : ''}.`, kind: null, landLine: null });
      const l5 = chkLean(Sx, v1, mixed('no water lies within 60 m of its fire'), { ...land, water: null }), l6 = chkLean(Sx, v1, mixed('it keeps no sheep'), { ...land, water: null }), l7 = chkLean(Sx, v1, mixed(null), land);
      const l8 = chkLean(Sx, v2, { line: `Hardly any ${ALL64} by Thornham's grown people is on record yet.`, kind: null, landLine: null }, land), l9 = chkLean(Sx, v1, { line: `Hardly any ${ALL64} by Lakeby's grown people is on record yet.` }, land);
      ok('lean-said: "Lakeby fishes: ... 6 were spent fishing" with water 6 m off passes; 7 in 10, the water said 9 m off, or no water near, fail', l1 === null && l2?.[0] === 'share' && l3?.[0] === 'land-said' && l4?.[0] === 'land', JSON.stringify([l1, l2, l3, l4]));
      ok('lean-said: no one way "but no water lies within 60 m" passes with no water near; a false "but", or none where the water bears a way, fail; "hardly any on record" passes with no hours, fails with 100', l5 === null && l6?.[0] === 'but' && l7?.[0] === 'has-a-way' && l8 === null && l9?.[0] === 'words', JSON.stringify([l5, l6, l7, l8, l9]));
    }
    { // (build 65) the first common work, on records made up for the test
      const Y = YEAR_H, D = 24, t = 2 * Y + 150 * D, mkq = (id, o = {}) => ({ id, name: `P${id}`, village: 1, age: 30, home: 100 + id, kids: [], rel: {}, need: { food: 0.8 }, gripe: {}, work: {}, sex: 'f', ...o });
      const people = Array.from({ length: 13 }, (_, i) => mkq(i + 1)), v = { id: 1, name: 'Lakeby', lv: 0, founded: 0, x: 10, z: 10, stock: { grain: 2000, wood: 2.5, stone: 0 }, rel: { 2: 0.5 }, parent: 2, pop: 13 }, u = { id: 2, name: 'Thornham', x: 100, z: 10, pop: 20, rel: { 1: 0.5 }, stock: { stone: 10 } };
      const huts = people.map((q) => ({ id: q.home, kind: 'hut', v: 1, prog: 1, x: 0, z: 0, w: 2, d: 2 })), field = { id: 300, kind: 'field', v: 1, prog: 1, x: 0, z: 0, w: 2, d: 2 };
      const gran = { id: 400, kind: 'granary', v: 1, prog: 1, x: 12, z: 12, w: 3, d: 3, common: { hh: [1, 2], shares: { 1: [1, t, 30, 0] }, gifts: [], res: 1220.7, ded: Y + 9, name: "P1's Granary", wait: {} } };
      const site = { id: 500, kind: 'hut', v: 2, prog: 0.2, got: { stone: 0 }, step: 0, x: 0, z: 0, w: 2, d: 2 };
      const S5 = { t, N: 4, land: { kind: new Uint8Array(16).fill(9) }, people: [...people, mkq(201, { age: 3, village: 1, home: 101 })], villages: [v, u], buildings: [...huts, field, gran, site], animals: Array.from({ length: 20 }, (_, i) => ({ id: 900 + i, type: 'sheep', v: 1 })), events: [], trips: [], wars: [] };
      people[0].kids = [201];
      const C5 = { BAD: -0.3, FR: 0.3, kin: (a, b) => a.id === 1 && b.id === 2, fireKeep: () => 2, woodFor: () => 0, freeGround: () => null };
      const days = Math.floor(2000 / (14 * 3.05));
      const p1 = chkPropose65(S5, C5, v, [1, 'f', 'prop', 1, 14, 13, days], 1.2), p2 = chkPropose65(S5, C5, v, [1, 'f', 'prop', 1, 15, 13, days], 1.2), p3 = chkPropose65(S5, C5, v, [1, 'f', 'prop', 1, 14, 13, days], 0.5);
      ok('propose-why: "We are 14 under 13 roofs, and the store holds N days\' food" with the gripe grown passes; a wrong count, or no gripe, fail (build 65)', p1 === null && p2?.[0] === 'count' && p3?.[0] === 'no-gripe', JSON.stringify([p1, p2, p3]));
      const q1 = people[0], v1 = chkVoice65(S5, C5, q1, [1, 'f', 'kids', 1, 1], v, 5), v2 = chkVoice65(S5, C5, q1, [1, 'f', 'kids', 1, 2], v, 5);
      q1.need.food = 0.2; const v3 = chkVoice65(S5, C5, q1, [1, 'a', 'hungry', 1], v, 5); q1.need.food = 0.8; const v4 = chkVoice65(S5, C5, q1, [1, 'a', 'hungry', 1], v, 5);
      q1.rel[5] = { a: -0.5 }; const v5 = chkVoice65(S5, C5, q1, [1, 'a', 'grudge', 1, 5], v, 5); q1.rel[5] = { a: 0.1 }; const v6 = chkVoice65(S5, C5, q1, [1, 'a', 'grudge', 1, 5], v, 5);
      const v7 = chkVoice65(S5, C5, q1, [1, 'l', 'leave', 1, 10, 100, 'x'], v, 5), v8 = chkVoice65(S5, C5, q1, [1, 'l', 'leave', 1, 60, 10, 'x'], v, 5);
      ok('voice-why: one child under five, hungry at 0.2, a grudge at -0.5, free ground 90 m from every settlement pass; two children, hungry at 0.8, a regard of 0.1, ground 50 m from one fail (build 65)', v1 === null && v2?.[0] === 'kids' && v3 === null && v4?.[0] === 'not-hungry' && v5 === null && v6?.[0] === 'no-grudge' && v7 === null && v8?.[0] === 'not-free', JSON.stringify([v1, v2, v3, v4, v5, v6, v7, v8]));
      const q2 = people[1]; q2.work = { farm: 7, fish: 3 }; const o1 = chkOther65(S5, q2, [2, 'o', 'other', 1, 7, 0], v), o2 = chkOther65(S5, q2, [2, 'o', 'other', 1, 6, 0], v); q2.work = { fish: 7, farm: 3 }; const o3 = chkOther65(S5, q2, [2, 'o', 'other', 1, 7, 1], v);
      ok('other-why: 7 in 10 of one\'s own hours farming, with a field, passes; said 6, or fishing with no water near, fail (build 65)', o1 === null && o2?.[0] === 'share' && o3?.[0] === 'land', JSON.stringify([o1, o2, o3]));
      const ev = (out, why = '') => ({ id: 7, t, text: `P1 put a granary to Lakeby at the fire: two for and one against. ${out === 'agreed' ? 'It was agreed.' : `It was set aside: ${ASIDE65[why] || ''}.`}`, d: { work: 'granary', other: null, voices: [[1, 'f', 'prop', 2], [2, 'f', 'kids', 1], [3, 'a', 'hungry', 1]], out, why } });
      const d1 = chkDebate65(S5, ev('agreed')), d2 = chkDebate65(S5, ev('aside', 'hungry')), d3 = chkDebate65(S5, { ...ev('agreed'), text: ev('agreed').text.replace('two for', 'three for') });
      ok('debate-out: two for (weighed 3) and one against (1) agreed passes; set aside, or counted three for, fails (build 65)', d1 === null && d2?.[0] === 'outcome' && d3?.[0] === 'counts', JSON.stringify([d1, d2, d3]));
      const h1 = chkHold65(S5, C5, v, 'Not carrying wood to the granary yet: the woodpile holds two, and two are kept back for tonight\'s fire.'), h2 = chkHold65(S5, C5, v, 'Not carrying wood to the granary yet: the woodpile holds three, and two are kept back for tonight\'s fire.');
      const h3 = chkHold65(S5, C5, v, 'Not carrying stone to the granary yet: there is no stone put by.'); v.stock.stone = 4; const h4 = chkHold65(S5, C5, v, 'Not carrying stone to the granary yet: there is no stone put by.'); v.stock.stone = 0;
      ok('hold-why: "the woodpile holds two, and two are kept back" with 2.5 wood passes; "three" fails; "no stone put by" passes with none and fails with four (build 65)', h1 === null && h2?.[0] === 'wood' && h3 === null && h4?.[0] === 'has-it', JSON.stringify([h1, h2, h3, h4]));
      v.lvW = 400; const tl = (n) => 'The granary holds 1220 measures of grain: about ' + n + ' days for fourteen.'.replace('fourteen', 'fourteen'), e14 = 14, dd = Math.floor(1220 / (e14 * 3.05));
      const s1 = chkTally65(S5, C5, v, tl(NUM(dd)).match(RE_TALLY65)), s2 = chkTally65(S5, C5, v, tl(NUM(dd + 3)).match(RE_TALLY65));
      ok('steward-tally: "The granary holds 1220 measures of grain: about N days for fourteen" passes with what is kept; a wrong count of days fails (build 65)', s1 === null && s2?.[0] === 'tally', JSON.stringify([s1, s2]));
      const se = { d: { n: 30, given: 1, all: 2 }, text: 'P1 carried the P1s\' share of corn to the granary at Lakeby: thirty measures. One of two households has given.' };
      const sh1 = chkShare65(S5, gran, { mine: true }, se), sh2 = chkShare65(S5, gran, { mine: false, able: true }, { ...se, text: se.text.replace(':', ' for them: none of them could carry it, and she is their friend:') }), sh3 = chkShare65(S5, gran, { mine: true }, { ...se, d: { n: 30, given: 2, all: 2 } });
      ok('share-said: one of their own carrying a share of thirty, one of two given, passes; carried for a household with an able one, or the count wrong, fails (build 65)', sh1 === null && sh2?.[0] === 'not-theirs' && sh3?.[0] === 'count', JSON.stringify([sh1, sh2, sh3]));
      const sp = spare65(S5, C5, u, 'stone');
      ok('kin-gift-spare: ten stone put by, with a site of its own still wanting stone, leaves that much less spare (build 65)', sp === 10 - (BUILD.hut.steps.reduce((n, x) => n + (x[2].stone || 0), 0)), String(sp));
      const ke = (w) => ({ text: 'P3 set out from Lakeby with stone for the granary at Thornham: Lakeby was founded from Thornham, and the granary had waited on stone for eleven days.', d: { kin: 'mother', waited: w } });
      const k1 = chkKinWhy65(S5, C5, v, u, 'stone', t - 11 * D, ke(11)), k2 = chkKinWhy65(S5, C5, v, u, 'stone', t - 9 * D, ke(9)); v.rel[2] = 0.1; const k3 = chkKinWhy65(S5, C5, v, u, 'stone', t - 11 * D, ke(11)); v.rel[2] = 0.5;
      ok('kin-gift-why: a daughter settlement giving after eleven days\' wait passes; nine days, or a regard of 0.1, fail (build 65)', k1 === null && k2?.[0] === 'waited' && k3?.[0] === 'regard', JSON.stringify([k1, k2, k3]));
      v.lv = 1; const re = { v: 1, text: "Lakeby raised its granary and is a Hamlet now. Room for 30: the granary holds a winter's corn for 30.", d: { b: 400, was: 0, guests: [2] } };
      const r1 = chkRaise65(S5, C5, re); u.rel[1] = 0.1; const r2 = chkRaise65(S5, C5, re); u.rel[1] = 0.5; v.lv = 0; const r3 = chkRaise65(S5, C5, re); v.lv = 1;
      ok('raise-said: a finished granary, a Hamlet now, a guest who thinks well of it, passes; a guest who does not, or a Camp still, fail (build 65)', r1 === null && r2?.[0] === 'guest' && r3?.[0] === 'standing', JSON.stringify([r1, r2, r3]));
      const oe = { t: 2 * Y + 287 * D, d: { b: 400, week: 3, season: 3 } }, op1 = chkOpened65(S5, v, oe, 0.5), op2 = chkOpened65(S5, v, oe, 5), op3 = chkOpened65(S5, v, { ...oe, d: { b: 400, week: 2, season: 3 } }, 0.5);
      ok('reserve-open: opened with the store empty in the third week of winter passes; with five measures in it, or said the second week, fails (build 65)', op1 === null && op2?.[0] === 'not-empty' && op3?.[0] === 'week', JSON.stringify([op1, op2, op3]));
      const fold = { id: 401, kind: 'fold', v: 1, prog: 1, x: 0, z: 0, w: 4, d: 3, common: { res: 600 } }; S5.buildings.push(fold);
      const mw = { id: 401, why: 'it is the hay month, and the barn holds hay for thirty days for twenty sheep' }, m1 = chkMow65(S5, v, mw), m2 = chkMow65({ ...S5, t: 2 * Y + 250 * D }, v, mw), m3 = chkMow65(S5, v, { ...mw, why: mw.why.replace('thirty', 'forty') });
      ok('hay-said: mowing on day 150 with hay for thirty days for twenty sheep passes; on day 250, or said forty days, fails (build 65)', m1 === null && m2?.[0] === 'not-hay-month' && m3?.[0] === 'tally', JSON.stringify([m1, m2, m3]));
      const st5 = (y) => ({ word: 'Hamlet', room: 30, card: 'Hamlet · 14 of 30', lives: '14 live here.', head: 'A hamlet.', roomLine: `Room for 30: the granary holds a winter's corn for 30. P1's Granary was raised in Year ${y}.`, lean: { kind: null } });
      const rc1 = chkRoomCard(S5, v, st5(2), null), rc2 = chkRoomCard(S5, v, st5(3), null);
      ok('room-card: a Hamlet by its own granary, raised in Year 2, passes; said Year 3 fails (build 65)', rc1 === null && rc2?.[0] === 'room-line', JSON.stringify([rc1, rc2]));
    }
    if (GROW67) { // (build 67) ground beyond the land lived on, and the land growing, on records made up for the test
      const S7 = { N: 120, land: { box: [-80, -20, 200, 160] }, villages: [{ id: 1, name: 'Lakeby', x: 60, z: 60, pop: 20 }, { id: 2, name: 'Fishby', x: 100, z: 20, pop: 10 }], trips: [] };
      const t7 = { id: 9, v: 1, x: -20, z: 60, far: `${Math.floor(-20 / 20)},3`, st: 'out' };
      const a1 = chkFar67(S7, t7, S7.villages[0]); S7.land.box = [-60, -20, 180, 160]; const a2 = chkFar67(S7, t7, S7.villages[0]); S7.land.box = [-80, -20, 200, 160];
      const a3 = chkFar67(S7, { ...t7, far: '0,3' }, S7.villages[0]), a4 = chkFar67(S7, { ...t7, x: 30, far: '1,3' }, S7.villages[0]);
      ok('ground-far: ground 80 m west of Lakeby with the land grown 60 m about it passes; the land not holding it, the wrong piece named, or ground 30 m from a settlement, fail (build 67)', a1 === null && a2?.[0] === 'not-lived' && a3?.[0] === 'wrong-piece' && a4?.[0] === 'too-near', JSON.stringify([a1, a2, a3, a4]));
      const was = [0, 0, 120, 120], now = [-80, 0, 200, 140]; S7.trips = [t7];
      const b1 = chkGrew67(S7, was, now); S7.trips = []; const b2 = chkGrew67(S7, was, now); S7.trips = [t7]; const b3 = chkGrew67(S7, was, [-100, 0, 220, 140]), b4 = chkGrew67(S7, was, [10, 0, 110, 120]);
      ok('land-grew: the land grown to hold a party\'s ground and 60 m about it passes; grown with no party making for ground beyond it, grown further than that, or shrunk, fail (build 67)', b1 === null && b2?.[0] === 'no-reason' && b3?.[0] === 'too-much' && b4?.[0] === 'shrank', JSON.stringify([b1, b2, b3, b4]));
    }
    { // (build 68) a settlement a party founded waits a year from its founding before it sends founders, on records made up for the test
      const D = 24, v = { id: 3, name: 'Reedford', founded: 1000, parent: 1, x: 10, z: 10, pop: 12 }, root = { id: 1, name: 'Lakeby', founded: 0, parent: null, x: 90, z: 10, pop: 30 };
      const S8 = { gen: 2, N: 120, land: { box: [0, 0, 120, 120] }, t: 1000 + 9 * D, villages: [root, v], trips: [], events: [] }, C8 = { splitWait: () => null, freeGround: () => null };
      const y1 = chkYoung68(S8, v, 1000 + YEAR_H), y2 = chkYoung68(S8, v, 1000 + 9 * D), y3 = chkYoung68(S8, root, 9 * D), y4 = chkYoung68({ ...S8, gen: 1 }, v, 1000 + 9 * D);
      ok('split-young: founders sent from Reedford a year after its founding, or from the first settlement (no party founded it) or in the first land, pass; sent 9 days after its founding fails (build 68)', y1 === null && y2?.[0] === 'young' && y3 === null && y4 === null, JSON.stringify([y1, y2, y3, y4]));
      const q = { id: 7, name: 'Ada' }, said = (days) => `Ada: "Reedford was founded only ${ago68(days)} ago. No party goes out from it before it has stood a year. Better to build here."`;
      const w1 = chkVoice65(S8, C8, q, [7, 'f', 'young', 1, 9], v, 5, said(9)), w2 = chkVoice65(S8, C8, q, [7, 'f', 'young', 1, 9], v, 5, said(60)), w3 = chkVoice65(S8, C8, q, [7, 'f', 'young', 1, 30], v, 5, said(30));
      const S8b = { ...S8, t: 1000 + 400 * D }, w4 = chkVoice65(S8b, C8, q, [7, 'f', 'young', 1, 400], v, 5, said(400)), w5 = chkVoice65(S8, C8, q, [7, 'l', 'leave', 1, 100, 100, 'x'], v, 5), w6 = chkVoice65(S8b, C8, q, [7, 'l', 'leave', 1, 60, 100, 'x'], v, 5);
      ok('split-young (voice): "Reedford was founded only nine days ago" nine days after its founding passes; said two months, or thirty days, or said when it has stood 400 days, fail; "There is free ground" at its fire under the year fails, and after it passes (build 68)', w1 === null && w2?.[0] === 'words' && w3?.[0] === 'days' && w4?.[0] === 'not-young' && w5?.[0] === 'young' && w6 === null, JSON.stringify([w1, w2, w3, w4, w5, w6]));
      ok('split-young (words): nine days, a month at 45 days, eleven months at 360 days (build 68)', ago68(9) === 'nine days' && ago68(45) === 'a month' && ago68(360) === 'eleven months', JSON.stringify([ago68(9), ago68(45), ago68(360)]));
    }
    { // (build 69) the second common work, the team on the ropes, the great roof in bad weather, the wait after a party sent: on records made up for the test
      const D = 24, Y = YEAR_H, t = 6 * Y + 100 * D, mkq = (id, o = {}) => ({ id, name: `P${id}`, village: 1, age: 30, home: 100 + id, kids: [], rel: {}, need: { food: 0.8 }, gripe: {}, work: {}, skill: {}, sex: 'f', ...o });
      const people = Array.from({ length: 28 }, (_, i) => mkq(i + 1)), v = { id: 1, name: 'Lakeby', lv: 1, lvW: 400, founded: 0, x: 10, z: 10, stock: { grain: 6000, wood: 40, stone: 10 }, rel: {}, parent: null, pop: 28, customs: [], fuel: 5 };
      const huts = people.map((q) => ({ id: q.home, kind: 'hut', v: 1, prog: 1, x: 0, z: 0, w: 2, d: 2 })), gran = { id: 400, kind: 'granary', v: 1, prog: 1, x: 12, z: 12, w: 3, d: 3, by: { 2: 5 }, common: { ded: 2 * Y + 9, name: "P1's Granary", hh: [], shares: {}, gifts: [] } };
      const shrine = { id: 300, kind: 'shrine', v: 1, prog: 1, x: 0, z: 0, w: 1, d: 1 }, hall = { id: 500, kind: 'hall', v: 1, prog: 1, step: 10, x: 20, z: 20, w: 5, d: 3, by: {}, common: { ded: t - 5 * D, name: "P1's Hall", hh: [1, 2], shares: { 1: [1, t, 2, 0] }, gifts: [], wait: {} } };
      const S9 = { gen: 2, N: 120, land: { box: [0, 0, 120, 120] }, t, weather: { kind: 'rain', temp: 8 }, people, villages: [v], buildings: [...huts, gran, shrine, hall], events: [], trips: [], animals: [] };
      const C9 = { BAD: -0.3, FR: 0.3, woodFor: () => 60, fireKeep: () => 2, rockLeft: () => 200, farReach: () => 12, sentWait: () => null, splitWait: () => null, freeGround: () => null, kin: () => false };
      const days = Math.floor(6000 / (28 * 3.05)), pc = [1, 'f', 'prop', 1, 28, 28, days];
      const a1 = chkPropose69(S9, C9, v, pc, 1.2, 'hall'); v.lv = 0; const a2 = chkPropose69(S9, C9, v, pc, 1.2, 'hall'); v.lv = 1; v.stock.wood = 20; const a3 = chkPropose69(S9, C9, v, pc, 1.2, 'hall'); v.stock.wood = 40;
      shrine.prog = 0.5; const a4 = chkPropose69(S9, C9, v, pc, 1.2, 'hall'); shrine.prog = 1; v.lvW = 0; const a5 = chkPropose69(S9, C9, v, pc, 1.2, 'hall'); v.lvBy = { t: 5 * Y, n: 27, st: 2 * Y }; const a6 = chkPropose69(S9, C9, v, pc, 1.2, 'hall'); v.lvBy = null; v.lvW = 400;
      const a7 = chkPropose69(S9, C9, v, pc, 1.2, 'loft'); people[3].skill.fish = 5; const a8 = chkPropose69(S9, C9, v, pc, 1.2, 'loft'), a9 = chkPropose69(S9, C9, v, pc, 1.2, 'barn');
      ok('second-why: a hall put to a Hamlet of 28 with its granary raised, a shrine and the wood laid by passes; a Camp, a woodpile under half, no shrine, or no first work fail; a Hamlet by a storehouse counted passes (build 69)', a1 === null && a2?.[0] === 'not-hamlet' && a3?.[0] === 'wood' && a4?.[0] === 'no-rite' && a5?.[0] === 'no-first' && a6 === null, JSON.stringify([a1, a2, a3, a4, a5, a6]));
      ok('second-why: a net loft with nobody who fishes well fails, with a fisher at 5 passes; a shearing barn with no pen or fold fails (build 69)', a7?.[0] === 'no-fisher' && a8 === null && a9?.[0] === 'no-fold', JSON.stringify([a7, a8, a9]));
      const q1 = people[0], q2 = people[1], q3 = people[2];
      q1.age = 60.4; const b1 = chkVoice65(S9, C9, q1, [1, 'f', 'old', 1.5, 60], v, 5, null, 'hall'), b2 = chkVoice65(S9, C9, q1, [1, 'f', 'old', 1.5, 61], v, 5, null, 'hall'); q1.age = 40; const b3 = chkVoice65(S9, C9, q1, [1, 'f', 'old', 1, 40], v, 5, null, 'hall'); q1.age = 30;
      const p7 = S9.people.find((u) => u.id === 7); q1.rel[7] = { a: -0.5 }; p7.rel = p7.rel || {}; p7.rel[q1.id] = { a: 0 }; const b4b = chkVoice65(S9, C9, q1, [1, 'f', 'blood', 1, 7], v, 5, null, 'hall'); p7.rel[q1.id] = { a: -0.4 }; const b4 = chkVoice65(S9, C9, q1, [1, 'f', 'blood', 1, 7], v, 5, null, 'hall'); q1.rel[7] = { a: 0.1 }; const b5 = chkVoice65(S9, C9, q1, [1, 'f', 'blood', 1, 7], v, 5, null, 'hall'), b6 = chkVoice65(S9, C9, q1, [1, 'f', 'blood', 1, 5], v, 5, null, 'hall');
      q1.work = { build: 6, farm: 4 }; const b7 = chkVoice65(S9, C9, q1, [1, 'f', 'builder', 1, 6], v, 5, null, 'hall'), b8 = chkVoice65(S9, C9, q1, [1, 'f', 'builder', 1, 5], v, 5, null, 'hall');
      ok('voice-why (the old, bad blood, the builders): 60 years old, a regard of -0.5 for a grown neighbour who holds -0.4 back, 6 in 10 hours building pass; said 61, 40 years old, a regard of 0.1, bad blood on one side only, the one who put it named, said 5 in 10 fail (build 69)', b1 === null && b2?.[0] === 'age' && b3?.[0] === 'not-old' && b4 === null && b4b?.[0] === 'one-sided' && b5?.[0] === 'no-bad-blood' && b6?.[0] === 'who' && b7 === null && b8?.[0] === 'hours', JSON.stringify([b1, b2, b3, b4, b5, b6, b7, b8]));
      const c1 = chkVoice65(S9, C9, q2, [2, 'f', 'as', 1.25, 3, 'granary'], v, 5, null, 'hall'), c2 = chkVoice65(S9, C9, q3, [3, 'f', 'as', 1.25, 3, 'granary'], v, 5, null, 'hall'), c3 = chkVoice65(S9, C9, q2, [2, 'f', 'as', 1.25, 4, 'granary'], v, 5, null, 'hall'), c4 = chkVoice65(S9, C9, q2, [2, 'f', 'as', 1.25, 3, 'granary'], v, 5, null, 'loft');
      q1.work = { wood: 5, farm: 1 }; const c5 = chkVoice65(S9, C9, q1, [1, 'a', 'wood', 1, 12, 66], v, 5, null, 'hall'), c6 = chkVoice65(S9, { ...C9, farReach: () => 80 }, q1, [1, 'a', 'wood', 1, 80, 66], v, 5, null, 'hall'), c7 = chkVoice65(S9, C9, q1, [1, 'a', 'wood', 1, 10, 66], v, 5, null, 'hall'); q1.work = {};
      q1.gripe.tools = 0.6; const c8 = chkVoice65(S9, C9, q1, [1, 'a', 'smithy', 1], v, 5, null, 'hall'); S9.buildings.push({ id: 600, kind: 'smithy', v: 1, prog: 1 }); const c9 = chkVoice65(S9, C9, q1, [1, 'a', 'smithy', 1], v, 5, null, 'hall'); S9.buildings.pop(); q1.gripe.tools = 0;
      ok('voice-why ("as we raised the granary", the wood short, no smithy): hours on record at the granary dedicated in Year 3 pass, no hours, Year 4, or a net loft after a granary fail; 12 grown trees for 66 logs passes, 80 trees or a wrong count fail; poor tools and no smithy passes, with a smithy fails (build 69)', c1 === null && c2?.[0] === 'no-hours' && c3?.[0] === 'first' && c4?.[0] === 'other-way' && c5 === null && c6?.[0] === 'enough' && c7?.[0] === 'count' && c8 === null && c9?.[0] === 'has-smithy', JSON.stringify([c1, c2, c3, c4, c5, c6, c7, c8, c9]));
      const q = { id: 7, name: 'Ada' }, said = (n) => `Ada: "A party went out from Lakeby only ${ago68(n)} ago. No other goes before a year has passed. Better to build here."`;
      v.lastSplit = t - 120 * D; const s1 = chkVoice65(S9, C9, q, [7, 'f', 'sent', 1, 120], v, 5, said(120), 'hall'), s2 = chkVoice65(S9, C9, q, [7, 'f', 'sent', 1, 30], v, 5, said(30), 'hall'), s3 = chkVoice65(S9, C9, q, [7, 'f', 'sent', 1, 120], v, 5, said(200), 'hall');
      const s4 = chkVoice65(S9, C9, q, [7, 'l', 'leave', 1, 100, 100, 'x'], v, 5, null, 'hall'), s5 = chkSent69(S9, v, t), s6 = chkSent69(S9, v, v.lastSplit + Y + 1); v.lastSplit = t - 400 * D; const s7 = chkVoice65(S9, C9, q, [7, 'f', 'sent', 1, 400], v, 5, said(400), 'hall'), s8 = chkVoice65(S9, C9, q, [7, 'l', 'leave', 1, 100, 100, 'x'], v, 5, null, 'hall'); v.lastSplit = 0;
      ok('split-sent: "A party went out from Lakeby only three months ago" 120 days after it left passes; said thirty days, or the wrong words, fail; "There is free ground" at that fire, the restless carrying it, or a scout walking out within the year fail, and after the year pass; said 400 days after fails (build 69)', s1 === null && s2?.[0] === 'days' && s3?.[0] === 'words' && s4?.[0] === 'sent' && s5?.[0] === 'sent' && s6 === null && s7?.[0] === 'not-sent' && s8 === null, JSON.stringify([s1, s2, s3, s4, s5, s6, s7, s8]));
      const who = (id) => people.find((x) => x.id === id), he = (text, team) => ({ text, d: { b: 500, step: 3, anim: 'heave', team } });
      const h1 = chkHeave69(S9, he('P1, P2 and P3 heaved the crucks upright on ropes for the hall at Lakeby.', [1, 2, 3]), new Set([1, 2, 3]), who), h2 = chkHeave69(S9, he('P1, P2 and P3 heaved the crucks upright on ropes for the hall at Lakeby.', [1, 2, 3]), new Set([1, 2]), who);
      const h3 = chkHeave69(S9, he('P1 and P2 heaved the crucks upright on ropes for the hall at Lakeby.', [1, 2, 3]), new Set([1, 2, 3]), who), seven = new Set([1, 2, 3, 4, 5, 6, 7]);
      const h4 = chkHeave69(S9, he('P1, P2, P3, P4, P5 and two others heaved the crucks upright on ropes for the hall at Lakeby.', [1, 2, 3, 4, 5, 6, 7]), seven, who), h5 = chkHeave69(S9, he('P1, P2, P3, P4, P5 and three others heaved the crucks upright on ropes for the hall at Lakeby.', [1, 2, 3, 4, 5, 6, 7]), seven, who), h6 = chkHeave69(S9, { ...he('P1, P2 and P3 dragged the crucks for the hall at Lakeby.', [1, 2, 3]), d: { b: 500, step: 4, anim: 'heave', team: [1, 2, 3] } }, new Set([1, 2, 3]), who);
      ok('heave-who: three named, each seen on the ropes, passes; one of them not seen there, one counted and not named, or the others miscounted fail; seven with "and two others" passes; a step that is no heave fails (build 69)', h1 === null && h2?.[0] === 'not-seen' && h3?.[0] === 'names' && h4 === null && h5?.[0] === 'count' && h6?.[0] === 'step', JSON.stringify([h1, h2, h3, h4, h5, h6]));
      v.lv = 2; v.lvW2 = 500; const pin = { id: 9, name: 'Wil', in: 500, io: null }, pout = { id: 9, name: 'Wil', in: 0, io: null };
      const i1 = chkIndoors69(S9, v, 'hall', 'rain', null), i2 = chkIndoors69({ ...S9, weather: { kind: 'clear', temp: 8 } }, v, 'hall', 'rain', null), i3 = chkIndoors69(S9, v, 'net loft', 'rain', null), i4 = chkIndoors69(S9, v, 'hall', null, pin), i5 = chkIndoors69(S9, v, 'hall', null, pout);
      const i6 = chkIndoors69({ ...S9, weather: { kind: 'clear', temp: -6 } }, v, 'hall', 'cold', null), i7 = chkIndoors69({ ...S9, weather: { kind: 'clear', temp: 1 } }, v, 'hall', 'cold', null), i8 = chkIndoors69({ ...S9, weather: { kind: 'snow', temp: -1 } }, v, 'hall', 'snow', null); hall.common.ded = 0; const i9 = chkIndoors69(S9, v, 'hall', 'rain', null); hall.common.ded = t - 5 * D;
      const tl = { id: 8, name: 'Ada', in: 500, io: null }, th1 = chkThere69(S9, v, 'hall', tl, pin, 'Wil'), th2 = chkThere69(S9, v, 'hall', tl, pout, 'Wil'), th3 = chkThere69(S9, v, 'hall', tl, { ...pin, asleep: true }, 'Wil'), th4 = chkThere69(S9, v, 'hall', { ...tl, in: 0 }, pin, 'Wil'), th5 = chkThere69(S9, v, 'hall', tl, null, 'Wil'), th6 = chkThere69(S9, v, 'hall', { ...tl, in: 0, io: [500, -1] }, pin, 'Wil');
      ok('indoors-why ("Wil was there in the hall"): Wil awake under the hall with the teller passes, and with the teller in its doorway going out; Wil out of doors, Wil asleep, the teller out of doors, or nobody of that name fail (build 69)', th1 === null && th6 === null && th2?.[0] === 'not-under-it' && th3?.[0] === 'asleep' && th4?.[0] === 'not-under-it' && th5?.[0] === 'no-such-person', JSON.stringify([th1, th2, th3, th4, th5]));
      ok('indoors-why: "in the hall, out of the rain" in rain, with the hall raised and dedicated, passes; in clear weather, called a net loft, or the hall not dedicated, fail; one under its roof passes and one out of doors fails; "out of the cold" at -6 passes and at 1 degree fails; snow passes (build 69)', i1 === null && i2?.[0] === 'weather' && i3?.[0] === 'word' && i4 === null && i5?.[0] === 'not-under-it' && i6 === null && i7?.[0] === 'weather' && i8 === null && i9?.[0] === 'no-roof', JSON.stringify([i1, i2, i3, i4, i5, i6, i7, i8, i9]));
      const ht = (n) => `Not carrying our share of firewood to the hall yet: the woodpile holds ${n}, and two are kept back for tonight's fire.`; v.stock.wood = 3.5; const k1 = chkHold65(S9, C9, v, ht('three')), k2 = chkHold65(S9, C9, v, ht('four')); v.stock.wood = 40; const k3 = chkHold65(S9, C9, v, ht('forty'));
      const se = { d: { n: 2, given: 1, all: 2 }, text: 'P1 carried the P1s\' share of firewood to the hall at Lakeby: two logs. One of two households has given.' }, k4 = chkShare65(S9, hall, { mine: true }, se), k5 = chkShare65(S9, hall, { mine: true }, { ...se, d: { n: 30, given: 1, all: 2 } });
      ok('hold-why, share-said (firewood for the first fire): "the woodpile holds three, and two are kept back" with 3.5 logs passes; said four, or said with forty logs, fails; a share of two logs passes, of thirty fails (build 69)', k1 === null && k2?.[0] === 'wood' && k3?.[0] === 'wood' && k4 === null && k5?.[0] === 'measures', JSON.stringify([k1, k2, k3, k4, k5]));
      const re = (rite) => ({ v: 1, text: `Lakeby raised its hall and is a Village now. Room for 48: the hall seats 48 round its long hearth.${rite}`, d: { b: 500, was: 1, guests: [], brand: /brand/.test(rite) ? 1 : 0 } }), BR = ' P1 carried a brand from the fire to its long hearth and lit it.';
      const r1 = chkRaise65(S9, C9, re(BR), null, null, true), r2 = chkRaise65(S9, C9, re(BR), null, null, false), r3 = chkRaise65(S9, C9, re(' P1 lit its long hearth.'), null, null, false); v.lv = 1; const r4 = chkRaise65(S9, C9, re(BR), null, null, true); v.lv = 2;
      const r5 = chkRaise65(S9, C9, { ...re(BR), text: re(BR).text.replace('Room for 48', 'Room for 30') }, null, null, true);
      ok('raise-said: a hall raised, a Village now with room for 48, a brand seen lifted from the burning fire and carried, passes; the brand said and not seen fails; "lit its long hearth" with no brand passes; a Hamlet still, or room for 30, fail (build 69)', r1 === null && r2?.[0] === 'brand' && r3 === null && r4?.[0] === 'standing' && r5?.[0] === 'room', JSON.stringify([r1, r2, r3, r4, r5]));
      const st9 = (y) => ({ word: 'Village', room: 48, card: 'Village · 28 of 48', lives: '28 live here.', head: 'A village.', roomLine: `Room for 48: the hall seats 48 round its long hearth. P1's Hall was raised in Year ${y}.`, lean: { kind: null } });
      const rc1 = chkRoomCard(S9, v, st9(year64(t - 5 * D)), null), rc2 = chkRoomCard(S9, v, st9(year64(t - 5 * D) + 1), null); hall.prog = 0.9; const rc3 = chkRoomCard(S9, v, st9(year64(t - 5 * D)), null); hall.prog = 1;
      ok('room-card: "Village · 28 of 48" by its own hall, raised in Year 7, passes; said Year 8, or the hall not finished, fail (build 69)', rc1 === null && rc2?.[0] === 'room-line' && rc3?.[0] === 'raised', JSON.stringify([rc1, rc2, rc3]));
      const dv = (why) => ({ id: 7, t, text: `P1 put a hall to Lakeby at the fire: two for and one against. It was set aside: ${ASIDE65[why]}.`, d: { work: 'hall', other: null, voices: [[1, 'f', 'prop', 1], [2, 'f', 'old', 1.5], [3, 'a', 'wood', 3]], out: 'aside', why } });
      const d1 = chkDebate65(S9, dv('wood')), d2 = chkDebate65(S9, dv('smithy'));
      ok('debate-out: a hall set aside, the woodcutter\'s voice the heaviest against, "the woodcutters think the wood too short for it" passes; said for the smithy fails (build 69)', d1 === null && d2?.[0] === 'reason', JSON.stringify([d1, d2]));
    }
    if (RIM651 && FAR651) { // (build 65.1) settlements past the rim, and the way of life as a reason, on records made up for the test
      const Y = YEAR_H, D = 24, t = 3 * Y + 150 * D, N = 120, mkq = (id, o = {}) => ({ id, name: `P${id}`, village: 1, age: 30, sex: 'f', rel: {}, work: {}, kids: [], ...o });
      const people = [mkq(1, { work: { fish: 6 } }), mkq(2, { work: { fish: 5 } }), mkq(3, { work: { fish: 4, farm: 1 } }), mkq(4), mkq(5, { spouse: 2 }), mkq(6), mkq(7, { name: 'Wil' }), mkq(8, { name: 'Ada' })];
      const v = { id: 1, name: 'Lakeby', pop: 10, x: 60, z: 60, stock: { wood: 0, fish: 0 }, rel: {} }, u = { id: 3, name: 'Fishby', pop: 12, x: 100, z: 40, stock: { fish: 40 }, rel: { 1: 0.5 }, spec: { k: 'water', from: 1, to: 'to fish the open water by it' }, specAt: t - 100 * D };
      const S6 = { t, N, seed: 5, gen: 2, land: { kind: new Uint8Array(N * N).fill(WORLD63.GRASS), fert: new Uint8Array(N * N).fill(100) }, trees: [], nodes: [], events: [], people, villages: [v, u], rim: [], trips: [], dead: {}, far: { pc: {} }, buildings: [] };
      for (let i = 0; i < 32; i++) S6.trees.push({ x: 90 + (i % 8), z: 90 + Math.floor(i / 8), age: 20 });
      const dw = new Float32Array(N * N).fill(30); dw[90 * N + 90] = 3;
      const C6 = { distWater: dw, farReach: () => 5, leanOf: () => ({ kind: 'fields' }), anyone: (id) => people.find((q) => q.id === id) || S6.dead[id] || null, FR: 0.3, kin: () => false, foodOf: () => 0, eaters: () => 1 };
      const w1 = chkSpecWhy651(S6, C6, v, 'only five grown trees stand within easy reach of Lakeby, and there is wood to cut there', 90, 90), w2 = chkSpecWhy651(S6, C6, v, 'only six grown trees stand within easy reach of Lakeby, and there is wood to cut there', 90, 90), w3 = chkSpecWhy651(S6, C6, v, 'only five grown trees stand within easy reach of Lakeby, and there is wood to cut there', 10, 10);
      ok('spec-why: "only five grown trees stand within easy reach of Lakeby, and there is wood to cut there" with five in reach and 32 trees at the ground passes; six said, or ground with no trees, fail (build 65.1)', w1 === null && w2?.[0] === 'wrong-count' && w3?.[0] === 'not-there', JSON.stringify([w1, w2, w3]));
      const w4 = chkSpecWhy651(S6, C6, v, 'there is open water to fish there for the three fishers of Lakeby', 90, 90), w5 = chkSpecWhy651(S6, C6, v, 'there is open water to fish there for the four fishers of Lakeby', 90, 90), w6 = chkSpecWhy651(S6, C6, v, 'there is open water to fish there for the three fishers of Lakeby', 10, 10);
      C6.leanOf = () => ({ kind: 'water' }); const w7 = chkSpecWhy651(S6, C6, v, 'there is open water to fish there for the three fishers of Lakeby', 90, 90); C6.leanOf = () => ({ kind: 'fields' });
      ok('spec-why: "there is open water to fish there for the three fishers of Lakeby" with three whose hours go most to fishing, a farming settlement and water 3 m off passes; four said, ground with no water, or a settlement of fishers already, fail (build 65.1)', w4 === null && w5?.[0] === 'wrong-count' && w6?.[0] === 'not-there' && w7?.[0] === 'own-way', JSON.stringify([w4, w5, w6, w7]));
      const o1 = chkSpecTo651(S6, C6, 'to fish the open water by it', 90, 90), o2 = chkSpecTo651(S6, C6, 'to fish the open water about it', 90, 90), o3 = chkSpecTo651(S6, C6, 'to quarry the stone by it', 90, 90);
      // ground past the rim to the west, on a piece Wil saw first, with plenty of wood on record
      const rx = -30, rz = 60, key = `${Math.floor(rx / 20)},${Math.floor(rz / 20)}`; S6.far.pc[key] = { wood: 40, oak: 0, water: 0, good: 0, rock: 0, who: [7], when: [t], by: 7 };
      const o4 = chkSpecTo651(S6, C6, 'to cut the wood Wil saw there', rx, rz), o5 = chkSpecTo651(S6, C6, 'to cut the wood Ada saw there', rx, rz), o6 = chkSpecTo651(S6, C6, 'to cut the wood Wil saw there', -30, 200);
      ok('spec-why: "to fish the open water by it" at water 3 m off, and "to cut the wood Wil saw there" on a piece Wil first saw with 40 trees on record, pass; "about it", stone where there is none, Ada named, or a piece nobody saw, fail (build 65.1)', o1 === null && o2?.[0] === 'words' && o3?.[0] === 'not-there' && o4 === null && o5?.[0] === 'who-saw' && o6?.[0] === 'not-seen', JSON.stringify([o1, o2, o3, o4, o5, o6]));
      const tr = { id: 9, v: 1, x: rx, z: rz, rim: { k: key }, where: 'past the rim to the west', st: 'went', lead: 1 }; S6.trips.push(tr);
      const ex = { id: 50, type: 'exodus', t: t - 20 * D, v: 1, who: [1, 2, 3], d: { trip: 9 }, text: 'P1 and two others packed what they could carry and left Lakeby for the ground past the rim to the west, to found a new settlement there, to cut the wood Wil saw there.' }; S6.events.push(ex);
      const g1 = chkRimWent651(S6, C6, ex, tr); tr.where = 'past the rim to the north'; const g2 = chkRimWent651(S6, C6, ex, tr); tr.where = 'past the rim to the west';
      S6.rim.push({ id: 21, name: 'Oakden', x: -30, z: 100, lit: t - Y }); const g3 = chkRimWent651(S6, C6, ex, tr); S6.rim.pop();
      S6.trips.push({ id: 10, v: 1, st: 'out' }); const g4 = chkRimWent651(S6, C6, ex, tr); S6.trips.pop();
      ok('rim-went: a party leaving for ground past the rim to the west, on a piece on record, 75 m from every fire, passes; said "north", a fire past the rim 40 m off, or a second trip of Lakeby out, fail (build 65.1)', g1 === null && g2?.[0] === 'side' && g3?.[0] === 'too-near' && g4?.[0] === 'two-trips', JSON.stringify([g1, g2, g3, g4]));
      const R = { id: 20, name: 'Holtlow', parent: 1, trip: 9, x: rx, z: rz, lit: t - Y - 100 * D, spec: { k: 'wood', to: 'to cut the wood Wil saw there' }, folk: [[1, 'f', 30], [2, 'm', 32], [3, 'f', 20]], known: null };
      S6.rim.push(R); for (const id of [1, 2, 3]) S6.dead[id] = { id, name: `P${id}`, sex: id === 2 ? 'm' : 'f', rim: 20, left: true }; S6.people = people.filter((q) => q.id > 3);
      const fl = (n, name = 'Holtlow') => ({ type: 'rimfound', who: [1], d: { rim: 20 }, text: `P1 led ${n} people out of Lakeby over the rim to the west and lit the first fire of ${name} there, to cut the wood Wil saw there.` });
      const f1 = chkRimFound651(S6, C6, fl('three')), f2 = chkRimFound651(S6, C6, fl('four')); R.name = 'Fishby'; const f3 = chkRimFound651(S6, C6, fl('three', 'Fishby')); R.name = 'Holtlow';
      ok('rim-founded: "P1 led three people out of Lakeby over the rim to the west and lit the first fire of Holtlow there" passes; four said, or a name another settlement has, fail (build 65.1)', f1 === null && f2?.[0] === 'wrong-count' && f3?.[0] === 'same-name', JSON.stringify([f1, f2, f3]));
      // word come back, a year and a hundred days after its fire was lit, by P5, whose husband P2 went
      const p5 = people[4], L0 = RIM651.rimLife(S6.seed, 20, R.folk, 1), n = L0.live.length, grown = L0.live.filter((q) => q[2] >= ADULT).length, gift = Math.min(20, 2 * grown);
      const news = [L0.born ? `${NUM(L0.born)} ${L0.born === 1 ? 'was' : 'were'} born there` : '', L0.died.length ? `${NUM(L0.died.length)} died there` : ''].filter(Boolean);
      const nt = (k) => `P5 came back to Lakeby from Holtlow, past the rim to the west: ${NUM(k)} ${k === 1 ? 'person lives' : 'people live'} there now${news.length ? `; since its fire was lit, ${news.join(' and ')}` : ''}.${gift ? ` They sent ${NUM(gift)} logs back with her: Holtlow was founded to cut the wood Wil saw there.` : ''}`;
      v.stock.wood = gift; const pre = { known: null, stock: 0 };
      const n1 = chkRimNews651(S6, C6, { type: 'rimnews', who: [5], v: 1, d: { rim: 20 }, text: nt(n) }, pre, RIM651.rimLife), n2 = chkRimNews651(S6, C6, { type: 'rimnews', who: [5], v: 1, d: { rim: 20 }, text: nt(n + 1) }, pre, RIM651.rimLife);
      p5.spouse = 0; const n3 = chkRimNews651(S6, C6, { type: 'rimnews', who: [5], v: 1, d: { rim: 20 }, text: nt(n) }, pre, RIM651.rimLife); p5.spouse = 2;
      ok('rim-news: word brought home by the wife of one who went, with the count, the births and deaths and the gift as the settlement\'s own rules give them, passes; one more said living there, or a visitor neither kin nor friend, fail (build 65.1)', n1 === null && n2?.[0] === 'wrong-count' && n3?.[0] === 'not-kin', JSON.stringify([n1, n2, n3, nt(n)]));
      const ge = { text: 'P6 set out from Fishby with six fish for Lakeby: Fishby was founded from Lakeby to fish the open water by it, and had fish to spare.', d: { n: 6 } };
      const s1 = chkSpecGift651(S6, C6, u, v, ge, { spare: 10, since: 100 * D }), s2 = chkSpecGift651(S6, C6, u, v, ge, { spare: 4, since: 100 * D }), s3 = chkSpecGift651(S6, C6, u, v, ge, { spare: 10, since: 50 * D }), s4 = chkSpecGift651(S6, C6, u, S6.villages[0] && { ...v, id: 7 }, ge, { spare: 10, since: 100 * D });
      ok('spec-gift: six fish from a daughter founded to fish, ten spare, a hundred days since the last, passes; four spare, fifty days, or to a settlement it was not founded from, fail (build 65.1)', s1 === null && s2?.[0] === 'not-spare' && s3?.[0] === 'too-soon' && s4?.[0] === 'not-kin', JSON.stringify([s1, s2, s3, s4]));
      const u1 = chkTownUnique({ villages: [v, u], rim: [R] }), u2 = chkTownUnique({ villages: [v, u], rim: [{ ...R, name: 'lakeby' }] });
      ok('town-unique: a settlement past the rim whose name no other has passes; one sharing a valley settlement\'s name fails (build 65.1)', u1 === null && u2?.[0] === 'same-name', JSON.stringify([u1, u2]));
      const fm = (pop, room, ground) => chkFarMany651({ members: () => Array(pop).fill(0), room: () => room, foundGround: () => ground }, v, 'Lakeby has grown to thirty people');
      const fa = fm(30, 30, null), fb = fm(31, 30, null), fc = fm(30, 48, null), fd = fm(30, 30, { x: 1, z: 1 });
      const fe = chkFarMany651({ members: () => Array(29).fill(0), room: () => 48, foundGround: () => null }, v, 'Lakeby has grown to twenty-nine people'), ff = chkFarMany651({ members: () => Array(17).fill(0), room: () => 16, foundGround: () => null }, v, 'Lakeby has grown to seventeen people');
      ok('far-went: "Lakeby has grown to thirty people" with thirty there, room for thirty and no ground free passes, and so it does of a Village with room for 48 (build 69.1: a founding reads no more room than a Hamlet\'s); thirty-one there, ground free, or a Camp of seventeen, fail (build 65.1); a Village of twenty-nine with no ground passes (build 73: ground is looked for from eighteen)', fa === null && fb?.[0] === 'wrong-count' && fc === null && fd?.[0] === 'ground-free' && fe === null && ff?.[0] === 'not-full', JSON.stringify([fa, fb, fc, fd, fe, ff]));
      // (build 69.1) the build's own pressing(), asked of a made-up Village in a fresh world of the second land: 31 fed and
      // roofed people press for their numbers alone, as a Hamlet's 31 would; and the rule fails a build that waits for 40
      {
        const w9 = createSim({ seed: 11, gen: 2 }), S1 = w9.S, C1 = w9.C, v1 = S1.villages[0];
        if (C1.pressing && v1) {
          const keep = { people: S1.people, lv: v1.lv, stock: v1.stock, cond: v1.cond }, mine = S1.people.filter((q) => q.village === v1.id && !q.gone), one = mine[0];
          const fill = (n) => { S1.people = [...keep.people.filter((q) => q.village !== v1.id), ...Array.from({ length: n }, (_, i) => (i < mine.length ? mine[i] : { ...one, id: 900000 + i }))]; };
          const ask = (lv, n) => { if (lv) v1.lv = lv; else delete v1.lv; fill(n); const why = C1.pressing(v1, 0); return [why, chkFoundPress691(C1, v1, why)]; };
          v1.cond = { ...keep.cond, famine: 0, crowd: 0 }; v1.stock = { ...keep.stock, grain: 100000 };
          let a, b, c, d, e, f, g;
          try {
            a = ask(2, 31); b = ask(1, 31); c = ask(2, 29); d = ask(2, 21); e = ask(0, 16); f = ask(3, 30);
            v1.lv = 2; fill(31); const old = (pop) => (pop >= 48 ? [['many', `${v1.name} has grown to thirty-one people`]] : null); g = [chkFoundPress691(C1, v1, old(31)), chkFoundPress691({ ...C1, members: () => Array(29).fill(0) }, v1, [['many', `${v1.name} has grown to twenty-nine people`]])];
          } finally { S1.people = keep.people; v1.stock = keep.stock; v1.cond = keep.cond; if (keep.lv) v1.lv = keep.lv; else delete v1.lv; }
          const manyOf = (r) => !!(r[0] && r[0][0][0] === 'many' && r[1] === null), same = JSON.stringify(a[0]) === JSON.stringify(b[0]);
          ok('found-press: a Village of thirty-one, fed and roofed, presses to send founders for its numbers alone, word for word as a Hamlet of thirty-one does, and a Town of thirty; a Camp of sixteen presses; a Village of twenty-nine or twenty-one does not press for its numbers; a build in which a Village waits for more than thirty, or says "grown to twenty-nine", fails (build 69.1)',
            manyOf(a) && manyOf(b) && same && manyOf(f) && manyOf(e) && !(c[0] || []).some((r) => r[0] === 'many') && c[1] === null && !(d[0] || []).some((r) => r[0] === 'many') && d[1] === null && g[0]?.[0] === 'not-pressed' && g[1]?.[0] === 'not-full', JSON.stringify([a, b, c, d, e, f, g]).slice(0, 900));
        } else ok('found-press: the build shows its pressing()', false, 'no C.pressing');
      }
    }
    return out;
  }
}

// --- (build 65) the first common work ---------------------------------------------------------------------------------
// [word, food, room line, share, the measures a share is]
// (build 69: and the second works, whose share is two logs of firewood; the fifth is the standing the work gives)
const WORKS65 = { granary: ['granary', 'grain', "the granary holds a winter's corn for 30", 30, 1], smokehouse: ['smokehouse', 'fish', "the smokehouse smokes a winter's fish for 30", 20, 1], fold: ['hay barn and fold', 'hay', 'the barn holds hay to keep a flock of 60 through the winter', 40, 1],
  hall: ['hall', 'wood', 'the hall seats 48 round its long hearth', 2, 2], loft: ['net loft', 'wood', 'the net loft seats 48 round its long hearth', 2, 2], barn: ['shearing barn', 'wood', 'the shearing barn seats 48 round its long hearth', 2, 2],
  // (build 73) the stone way's works: a cellar keeps whatever food it was first filled with (grain here: read off the work where it matters)
  cellar: ['stone cellar', 'grain', "the cellar keeps a winter's food for 30, cool and dry", 30, 1], mootring: ['moot ring', 'wood', 'the moot ring stands 48 round its fire, four to a stone, open to the sky', 2, 2] };
const KIND69 = { hall: 'hall', 'net loft': 'loft', 'shearing barn': 'barn', 'moot ring': 'mootring' }, WAY69 = { granary: 'fields', smokehouse: 'water', fold: 'flock', hall: 'fields', loft: 'water', barn: 'flock', cellar: 'stone', mootring: 'stone' }, ELDER69 = 55, DEEP69 = -2;
const need69 = (k) => { const o = {}; for (const s of BUILD[k].steps) for (const r in s[2]) if (r !== 'share') o[r] = (o[r] || 0) + s[2][r]; return o; };
// the second work of a settlement, standing finished and dedicated (its great roof), or null
const roof69 = (S, v) => { const b = v && v.lvW2 ? S.buildings.find((x) => x.id === v.lvW2) : null; return b && WORKS65[b.kind] && WORKS65[b.kind][4] === 2 && b.prog >= 1 && b.common && b.common.ded ? b : null; };
const wx69 = (S) => (S.weather.kind === 'rain' ? 'rain' : S.weather.kind === 'snow' ? 'snow' : S.weather.kind === 'clear' && S.weather.temp < DEEP69 ? 'cold' : null);
// said of the great roof: it stands and is this settlement's and is called so; the weather said is so (wx null: none said); p (if given) is under it
function chkIndoors69(S, v, word, wx, p) {
  const b = roof69(S, v); if (!b) return ['no-roof', `${v ? v.name : 'nowhere'} has no second work raised and dedicated`];
  if (WORKS65[b.kind][0] !== word) return ['word', `its second work is a ${WORKS65[b.kind][0]}; said ${word}`];
  if (wx && wx69(S) !== wx) return ['weather', `the weather was ${S.weather.kind} at ${S.weather.temp.toFixed(1)} degrees; said ${wx}`];
  if (p && !(p.in === b.id && !(p.io && p.io[1] < 0))) return ['not-under-it', `${p.name} was ${p.in ? 'under another roof' : 'out of doors'}`];
  return null;
}
// "{Q} was there in the hall", weighed by a teller under that roof: {Q} is awake and under it, and so is the teller
function chkThere69(S, v, word, p, q, said) {
  if (!q) return ['no-such-person', said];
  if (q.asleep) return ['asleep', `${q.name} is asleep`];
  // (the teller weighed it under the roof: the list is read a moment later, when one who chose something else has
  // already stepped to its door on the way out, so the teller is asked to be inside or in that doorway, the one named
  // to be staying)
  const b = roof69(S, v); return chkIndoors69(S, v, word, null, q) || (b && (p.in === b.id || (p.io && p.io[0] === b.id)) ? null : ['not-under-it', `${p.name}, who weighed it, was ${p.in ? 'under another roof' : 'out of doors'}`]);
}
// a settlement that sent a party under a year before the hour at (and is not one a party founded still in its own first year)
const sent69 = (S, v, at) => !!v && (S.gen || 1) >= 2 && !!v.lastSplit && at - v.lastSplit < YEAR_H && at >= v.lastSplit && !((v.parent != null || !!v.came) && v.lastSplit === v.founded);
function chkSent69(S, v, at) {
  if (!v) return ['no-village', 'not of a settlement'];
  return sent69(S, v, at) ? ['sent', `${v.name} sent a party ${Math.floor((at - v.lastSplit) / 24)} days before, under a year: it sends no other yet`] : null;
}
function chkPropose69(S, C, v, c, gripe, k, line) {
  if (!c || c[2] !== 'prop') return ['words', 'the first voice is not the proposal'];
  const pop = folk65(S, v).length, homes = S.buildings.filter((b) => b.v === v.id && BUILD[b.kind] && BUILD[b.kind].home && b.prog >= 1 && !b.strike).length, d = Math.floor(food65(v) / (eaters65(S, v) * 3.05));
  if (c[4] !== pop) return ['count', `${pop} live in ${v.name}; said ${c[4]}`];
  if (c[5] !== homes) return ['roofs', `${v.name} has ${homes} finished homes; said ${c[5]}`];
  if (c[6] !== d) return ['days', `the store holds ${d} days' food by the checker's count; said ${c[6]}`];
  if (line != null && !/A hamlet is full at 30\."$/.test(line)) return ['words', 'a hamlet is full at 30'];
  if ((v.lv || 0) !== 1) return ['not-hamlet', `${v.name} is at standing ${v.lv || 0}`];
  const first = v.lvW ? S.buildings.find((x) => x.id === v.lvW) : null;
  if (!(first && first.prog >= 1 && first.common && first.common.ded) && !(v.lvBy && v.lvBy.st != null)) return ['no-first', `${v.name} has no first work raised, nor a storehouse counted as one`];
  if (pop < 27) return ['few', `${v.name} is only ${pop}`];
  if (S.t - v.founded < 120 * 24) return ['young', `${v.name} has stood ${Math.floor((S.t - v.founded) / 24)} days`];
  const roofless = folk65(S, v).filter((q) => q.age >= ADULT && !homeOf65(S, q)); if (roofless.length) return ['roofless', `${roofless.map((q) => q.name).join(', ')} ha${roofless.length === 1 ? 's' : 've'} no roof`];
  if (d < 30) return ['hungry', `only ${d} days' food`];
  if (gripe < 1) return ['no-gripe', `the room gripe was ${gripe.toFixed(2)}`];
  const fire = Math.ceil(C.woodFor()); if (Math.floor(v.stock.wood || 0) * 2 < fire) return ['wood', `the woodpile holds ${Math.floor(v.stock.wood || 0)}; the season's fires want ${fire} laid by`];
  const need = need69(k), rock = C.rockLeft(v) + Math.floor(v.stock.stone || 0); if (rock < (need.stone || 0)) return ['stone', `${rock} stone to be had; the work wants ${need.stone}`];
  const has = (kind) => S.buildings.some((b) => b.v === v.id && b.kind === kind && b.prog >= 1 && !b.gave);
  if (k === 'hall' && !(has('shrine') || has('monument') || (v.customs || []).some((x) => x.k === 'festival'))) return ['no-rite', `${v.name} has no shrine, no standing stone and no festival`];
  if (k === 'loft' && !folk65(S, v).some((q) => q.age >= ADULT && (q.skill?.fish || 0) >= 4)) return ['no-fisher', 'nobody there fishes at 4 or better'];
  if (k === 'barn' && !(has('pen') || has('fold'))) return ['no-fold', `${v.name} has no pen or fold`];
  return null;
}
// the line of a team step: who was counted, against who the checker saw on the ropes
function chkHeave69(S, e, seen, who) {
  const d = e.d, b = S.buildings.find((x) => x.id === d.b); if (!b || !d.team || !d.team.length) return ['no-team', 'nobody is on record'];
  const st = stepsOf(b)[d.step]; if (!st || st[3] !== d.anim || (d.anim !== 'haul' && d.anim !== 'heave')) return ['step', `step ${d.step} of the ${b.kind} is not a ${d.anim}`];
  if (!e.text.includes(d.anim === 'haul' ? ' dragged ' : ' heaved ')) return ['words', d.anim];
  const not = d.team.filter((id) => !seen.has(id)); if (not.length) return ['not-seen', `${not.map((id) => who(id)?.name ?? id).join(', ')} ${not.length === 1 ? 'was' : 'were'} not seen at the ${d.anim} there`];
  const shown = d.team.slice(0, d.team.length > 6 ? 5 : 6), rest = d.team.length - shown.length;
  for (const id of shown) { const q = who(id); if (!q || !e.text.includes(q.name)) return ['names', `${q ? q.name : id} is not named`]; }
  if (rest ? !e.text.includes(` and ${NUM(rest)} others `) : / others? /.test(e.text)) return ['count', `${d.team.length} were on the ropes, ${shown.length} named`];
  return null;
}
const FOOD65 = ['stew', 'bread', 'meat', 'fish', 'berries', 'grain'], WALKS65 = 1.2;
const RE_TALLY65 = /^The (granary|smokehouse) holds (\d+|[a-z-]+) measures of (grain|fish): about (\S+) days for (\S+?)(?:, not counting the babes in arms)?\.$|^The barn holds (\S+) bundles of hay: enough for about (\S+) days for (one sheep|\S+ sheep)\.$/;
const NUMW65 = (w) => { if (/^\d+$/.test(w)) return +w; const W = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'], T = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']; const k = W.indexOf(w); if (k >= 0) return k; if (w === 'a hundred') return 100; const m = w.match(/^([a-z]+)(?:-([a-z]+))?$/); const t = m ? T.indexOf(m[1]) : -1; return t >= 2 ? t * 10 + (m[2] ? W.indexOf(m[2]) : 0) : NaN; };
const doy65 = (t) => Math.floor(t / 24) % 365, hayDay65 = (t) => doy65(t) >= 100 && doy65(t) <= 200;
const folk65 = (S, v) => S.people.filter((q) => q.village === v.id && !q.gone);
const eaters65 = (S, v) => Math.max(1, S.people.filter((q) => q.village === v.id && !q.gone && q.age >= WALKS65).length);
const food65 = (v) => FOOD65.reduce((n, f) => n + (v.stock[f] || 0), 0);
const homeOf65 = (S, q) => (q.home ? S.buildings.find((b) => b.id === q.home && b.prog >= 1 && !b.gave) : null);
const able65 = (q) => q && !q.gone && !q.sick && q.age >= ADULT && q.age < 70;
function chkPropose65(S, C, v, c, gripe) {
  if (!c || c[2] !== 'prop') return ['words', 'the first voice is not the proposal'];
  const pop = folk65(S, v).length, homes = S.buildings.filter((b) => b.v === v.id && BUILD[b.kind] && BUILD[b.kind].home && b.prog >= 1 && !b.strike).length, d = Math.floor(food65(v) / (eaters65(S, v) * 3.05));
  if (c[4] !== pop) return ['count', `${pop} live in ${v.name}; said ${c[4]}`];
  if (c[5] !== homes) return ['roofs', `${v.name} has ${homes} finished homes; said ${c[5]}`];
  if (c[6] !== d) return ['days', `the store holds ${d} days' food by the checker's count; said ${c[6]}`];
  if ((v.lv || 0) !== 0) return ['not-camp', `${v.name} is not a Camp`];
  if (pop < 13) return ['few', `${v.name} is only ${pop}`];
  if (S.t - v.founded < 120 * 24) return ['young', `${v.name} has stood ${Math.floor((S.t - v.founded) / 24)} days`];
  const roofless = folk65(S, v).filter((q) => q.age >= ADULT && !homeOf65(S, q)); if (roofless.length) return ['roofless', `${roofless.map((q) => q.name).join(', ')} ha${roofless.length === 1 ? 's' : 've'} no roof`];
  if (d < 30) return ['hungry', `only ${d} days' food`];
  if (gripe < 1) return ['no-gripe', `the room gripe was ${gripe.toFixed(2)}`];
  return null;
}
function chkVoice65(S, C, q, c, v, by, line = null, work = null) {
  const [, side, key, , a] = c, two = 2 * YEAR_H;
  switch (key) {
    // (build 69) a hamlet's own voices on its second work, and the wait after a party sent
    case 'sent': { if (!sent69(S, v, S.t)) return ['not-sent', `${v.name} sent no party within the year${v.lastSplit ? ` (the last ${Math.floor((S.t - v.lastSplit) / 24)} days ago)` : ''}`]; const days = Math.floor((S.t - v.lastSplit) / 24);
      if (a !== days) return ['days', `the party left ${days} days ago; said ${a}`]; if (line != null && !line.includes(`A party went out from ${v.name} only ${ago68(days)} ago. No other goes before a year has passed.`)) return ['words', `a party went out ${ago68(days)} ago`]; return side === 'f' ? null : ['side', side]; }
    case 'old': return Math.floor(q.age) !== a ? ['age', `${q.name} is ${Math.floor(q.age)}; said ${a}`] : q.age < ELDER69 ? ['not-old', `${q.name} is ${Math.floor(q.age)}`] : side === 'f' ? null : ['side', side];
    case 'blood': { const x = S.people.find((u) => u.id === a && !u.gone), r = q.rel[a]?.a ?? 0; return !x || x.village !== v.id || x.age < ADULT ? ['who', 'the one named is not a grown one of the settlement'] : a === by ? ['who', 'the one named is the one who put it'] : r >= C.BAD ? ['no-bad-blood', `${q.name}'s regard for ${x.name} is ${r.toFixed(2)}`] : (x.rel[q.id]?.a ?? 0) >= C.BAD ? ['one-sided', `"between" them, but ${x.name}'s regard for ${q.name} is ${(x.rel[q.id]?.a ?? 0).toFixed(2)}`] : null; }
    case 'builder': { const t = top69(q); return t && t[0] === 'build' && t[1] === a && a >= 3 ? null : ['hours', `${q.name}'s hours go most to ${t ? `${t[0]}, ${t[1]} in 10` : 'nothing on record'}; said building, ${a} in 10`]; }
    case 'wood': { const t = top69(q), reach = C.farReach(v), logs = work ? need69(work).wood || 0 : c[5]; return !t || t[0] !== 'wood' ? ['hours', `${q.name}'s hours go most to ${t ? t[0] : 'nothing on record'}`] : a !== reach || c[5] !== logs ? ['count', `${reach} grown trees within easy reach, ${logs} logs wanted; said ${a} and ${c[5]}`] : reach < logs ? (side === 'a' ? null : ['side', side]) : ['enough', `${reach} trees stand for ${logs} logs`]; }
    // (build 73) the stone way's voices
    case 'mason': { const t = top69(q); return t && t[0] === 'mine' && t[1] === a && a >= 3 ? (side === 'f' ? null : ['side', side]) : ['hours', `${q.name}'s hours go most to ${t ? `${t[0]}, ${t[1]} in 10` : 'nothing on record'}; said breaking stone, ${a} in 10`]; }
    case 'burned': { const e = S.events.slice().reverse().find((x) => x.type === 'fire' && x.v === v.id && / burned down\.$/.test(x.text) && S.t - x.t <= two); return e && Math.floor((S.t - e.t) / 24) === a ? (side === 'f' ? null : ['side', side]) : ['no-fire', e ? `the last roof burned ${Math.floor((S.t - e.t) / 24)} days ago; said ${a}` : `no roof burned at ${v.name} within two years`]; }
    case 'sky': return Math.floor(q.age) !== a ? ['age', `${q.name} is ${Math.floor(q.age)}; said ${a}`] : q.age < ELDER69 ? ['not-old', `${q.name} is ${Math.floor(q.age)}`] : work !== 'mootring' ? ['work', `${work} is not open to the sky`] : side === 'a' ? null : ['side', side];
    case 'smithy': return S.buildings.some((b) => b.v === v.id && b.kind === 'smithy' && b.prog >= 1 && !b.gave) ? ['has-smithy', `${v.name} has a smithy`] : (q.gripe.tools || 0) >= 0.5 ? null : ['no-gripe', `tools gripe ${(q.gripe.tools || 0).toFixed(2)}`];
    case 'as': { const f = v.lvW ? S.buildings.find((x) => x.id === v.lvW) : null; if (!f || f.prog < 1 || !f.common || !f.common.ded) return ['no-first', `${v.name} raised no first work of its own`];
      if (c[5] !== f.kind || a !== year64(f.common.ded)) return ['first', `its first work is the ${f.kind}, dedicated in Year ${year64(f.common.ded)}; said ${c[5]}, Year ${a}`];
      if (!((f.by || {})[q.id] > 0)) return ['no-hours', `${q.name} has no hours on record at the ${f.kind}`];
      if (work && WAY69[work] !== WAY69[f.kind]) return ['other-way', `a ${work} is not of the ${f.kind}'s way of life`]; return side === 'f' ? null : ['side', side]; }
    case 'young': { const y = young68(S, v, S.t); if (!y) return ['not-young', `${v.name} was founded ${Math.floor((S.t - v.founded) / 24)} days ago${v.parent == null && !v.came ? ', and by no party' : ''}`]; const days = Math.floor((S.t - v.founded) / 24);
      if (a !== days) return ['days', `${v.name} has stood ${days} days; said ${a}`]; if (line != null && !line.includes(`${v.name} was founded only ${ago68(days)} ago.`)) return ['words', `founded ${ago68(days)} ago`]; return side === 'f' ? null : ['side', side]; }
    case 'grudge': { const r = q.rel[by]?.a ?? 0; return a !== by ? ['who', 'the grudge named is not the one who put it'] : r < C.BAD ? null : ['no-grudge', `${q.name}'s regard for the one who put it is ${r.toFixed(2)}`]; }
    case 'hungry': return q.need.food < 0.35 ? null : ['not-hungry', `food need ${q.need.food.toFixed(2)}`];
    case 'noroof': return homeOf65(S, q) ? ['has-roof', `${q.name} has a home`] : null;
    case 'canvas': { const h = homeOf65(S, q); return h && h.kind === 'tent' ? null : ['not-canvas', `${q.name}'s home is ${h ? `a ${h.kind}` : 'none'}`]; }
    case 'kids3': { const n = q.kids.map((id) => S.people.find((x) => x.id === id && !x.gone)).filter((k) => k && k.age < 5).length; return n === a && n > 0 ? null : ['kids', `${q.name} has ${n} living children under five; said ${a}`]; }
    case 'wolves': { let e = null; for (let i = S.events.length - 1; i >= 0 && !e; i--) { const x = S.events[i]; if ((x.type === 'attack' || x.type === 'wolves') && x.v === v.id) e = x; } return !e ? ['no-wolves', 'no line of wolves about the settlement on record'] : Math.floor((S.t - e.t) / (24)) !== a ? ['days', `the last was ${Math.floor((S.t - e.t) / 24)} days ago; said ${a}`] : (q.gripe.wolves || 0) > 0.05 ? null : ['no-fear', `${q.name} has no complaint of wolves`]; }
    case 'kids': { const n = q.kids.map((id) => S.people.find((x) => x.id === id && !x.gone)).filter((k) => k && k.age < 5).length; return n === a && n > 0 ? null : ['kids', `${q.name} has ${n} living children under five; said ${a}`]; }
    case 'hungry-past': { const e = S.events.slice().reverse().find((x) => x.type === 'famine' && x.v === v.id && S.t - x.t <= two); return e && Math.floor(e.t / YEAR_H) + 1 === a ? null : ['no-famine', e ? `the last famine line was in Year ${Math.floor(e.t / YEAR_H) + 1}` : 'no famine line within two years']; }
    case 'spoil': return (q.gripe.spoil || 0) > 0.3 ? null : ['no-spoil', `spoil gripe ${(q.gripe.spoil || 0).toFixed(2)}`];
    case 'leave': { if (C.sentWait && sent69(S, v, S.t)) return ['sent', `${v.name} sent a party ${Math.floor((S.t - v.lastSplit) / 24)} days ago, under a year: no other goes out yet`];
      if (C.splitWait && young68(S, v, S.t)) return ['young', `${v.name} was founded ${Math.floor((S.t - v.founded) / 24)} days ago, under a year: no party goes out from it yet`];
      const [x, z] = [c[4], c[5]], near = [...S.villages.filter((u) => u.pop > 0), ...(S.rim || []).filter((R) => !R.gone)].find((u) => Math.hypot(u.x - x, u.z - z) < 75); if (near) return ['not-free', `${near.name} stands ${Math.hypot(near.x - x, near.z - z).toFixed(0)} m from it`];
      // (build 65.1) ground past the rim, said so, on its side; and what it has for them, the ground having it
      // (build 69: since build 67 the land has no rim, and ground beyond the land lived on is named as any ground is, "north-east
      // of Emberwick": a voice that still says "past the rim" must have its side right, but one that does not is not asked to
      // say it. Up to now the rule asked it of every voice wherever scouts had been out, which no build since 67 can say)
      if (outRim651(S, x, z) && (GROW67 ? /^past the rim/.test(c[6] || '') : (S.far || /^past the rim/.test(c[6] || ''))) && c[6] !== `past the rim to the ${side651(S, x + 0.5, z + 0.5)}`) return ['side', `the ground lies past the rim to the ${side651(S, x + 0.5, z + 0.5)}`];
      return c[7] ? chkSpecTo651(S, C, c[7], x, z) : null; }
    case 'nofree': return C.freeGround(v) ? ['free', 'the valley has free ground for a party from here'] : null;
    case 'crowd': { const pop = folk65(S, v).length; return a === pop ? null : ['count', `${pop} live there; said ${a}`]; }
    case 'none': return side === 'n' ? null : ['side', 'a voice with nothing to say took a side'];
    default: return ['unknown', key];
  }
}
// what one's own hours of late went to most, of all their work, and how many tenths of them
function top69(q) { let k = null, h = 0, tot = 0; for (const x in q.work || {}) { const n = q.work[x] || 0; tot += n; if (n > h) { h = n; k = x; } } return k && tot >= 2 ? [k, Math.round(h / tot * 10)] : null; }
function chkOther65(S, q, c, v) {
  const SK = ['farm', 'fish', 'herd'], k = SK[c[5]], tot = (q.work.farm || 0) + (q.work.fish || 0) + (q.work.herd || 0) + (q.work.hunt || 0), n = tot > 0 ? Math.round((q.work[k] || 0) / tot * 10) : 0;
  if (tot < 5) return ['few-hours', `${tot.toFixed(1)} hours on record`];
  if (n !== c[4] || n < 5) return ['share', `${n} in 10 of ${q.name}'s own hours went to ${k}; said ${c[4]}`];
  if (SK.some((x) => (q.work[x] || 0) > (q.work[k] || 0))) return ['not-most', `${k} is not the most of ${q.name}'s own work`];
  const land = land64(S, v); if (k === 'farm' ? !land.fields : k === 'fish' ? land.water == null : land.sheep < 20) return ['land', `the land at ${v.name} does not bear it`];
  return null;
}
const ASIDE65 = { canvas: 'most would see their own roofs first', noroof: 'most would see their own roofs first', hungry: 'the hungry would see the store filled first', grudge: 'some would not follow the one who put it', leave: 'most would sooner go and find new ground', few: 'too few spoke for it', wood: 'the woodcutters think the wood too short for it', smithy: 'some would have a smithy first' };
function debateOut65(voices, other) {
  const w = { f: 0, a: 0, l: 0, o: 0, n: 0 }; for (const c of voices) w[c[1]] += c[3];
  const al = w.a + w.l;
  if (other && w.o > w.f && w.o > al * 1.2) return 'other';
  if (w.f > al * 1.2 && w.f >= w.o) return 'agreed';
  if (w.l >= w.f && w.l > w.a) return 'leave?';
  return 'aside';
}
function chkDebate65(S, e) {
  const d = e.d; if (!d || !d.voices) return ['no-record', 'the voices were not kept'];
  const cnt = { f: 0, a: 0, l: 0, o: 0, n: 0 }; for (const c of d.voices) cnt[c[1]]++;
  const W = { granary: 'a granary', smokehouse: 'a smokehouse', fold: 'a hay barn and fold', hall: 'a hall', loft: 'a net loft', barn: 'a shearing barn', cellar: 'a stone cellar', mootring: 'a moot ring', palisade: 'a palisade', moat: 'a moat', dyke: 'a dyke' };
  for (const [k, words] of [['f', 'for'], ['a', 'against'], ['l', 'would sooner go and find new ground'], ['o', `for ${W[d.other]} instead`], ['n', 'had no say']]) if (cnt[k] && !e.text.includes(`${NUM(cnt[k])} ${words}`)) return ['counts', `${cnt[k]} ${words}`];
  const want = debateOut65(d.voices, d.other);
  if (want === 'leave?') { if (d.out === 'leave') return S.trips && S.trips.some((t) => t.deb === e.id) ? null : ['no-scout', 'the restless carried it, but no scout set out']; if (d.out === 'aside' && d.why === 'leave') return null; return ['outcome', `the restless outweighed, said ${d.out}`]; }
  if (want !== d.out) return ['outcome', `the weighed voices give ${want}; said ${d.out}`];
  if (d.out === 'aside') { const by = {}; for (const c of d.voices) if (c[1] === 'a' || c[1] === 'l') by[c[2]] = (by[c[2]] || 0) + c[3]; const top = Object.keys(by).sort((x, y) => by[y] - by[x] || (x < y ? -1 : 1))[0] || 'few'; if (top !== d.why || !e.text.includes(ASIDE65[top])) return ['reason', `the heaviest against is ${top}`]; }
  return null;
}
function chkHold65(S, C, v, text) {
  if (!v) return ['no-village', 'not of a settlement'];
  let m;
  if ((m = text.match(/^Not carrying wood to the .+ yet: the woodpile holds (\S+), and (\S+) (?:is|are) kept back for tonight's fire\.$/))) { const n = Math.floor(v.stock.wood), k = C.fireKeep(v); return NUMW65(m[1]) === n && NUMW65(m[2]) === k && v.stock.wood - k < 1 ? null : ['wood', `the woodpile holds ${n}, ${k} kept back`]; }
  if ((m = text.match(/^Not carrying (wood|stone|thatch) to the .+ yet: there is no \1 put by\.$/))) return (v.stock[m[1]] || 0) < 1 ? null : ['has-it', `${Math.floor(v.stock[m[1]])} ${m[1]} put by`];
  // (build 69) a share of firewood for the first fire of a second work: given from what the woodpile holds beyond tonight's fire
  if ((m = text.match(/^Not carrying (?:our|a) share of firewood to the (hall|net loft|shearing barn|moot ring) yet: the woodpile holds (\S+), and (\S+) (?:is|are) kept back for tonight's fire\.$/))) { const n = Math.floor(v.stock.wood), k = C.fireKeep(v); return NUMW65(m[2]) === n && NUMW65(m[3]) === k && v.stock.wood - k < WORKS65[KIND69[m[1]]][3] ? null : ['wood', `the woodpile holds ${n}, ${k} kept back, and a share is ${WORKS65[KIND69[m[1]]][3]}`]; }
  if ((m = text.match(/^Not carrying (?:our|a) share of (corn|fish|hay|grain|meat) to the (granary|smokehouse|hay barn and fold|stone cellar) yet: (.+)\.$/))) {
    const kind = { granary: 'granary', smokehouse: 'smokehouse', 'hay barn and fold': 'fold', 'stone cellar': 'cellar' }[m[2]], K = kind === 'cellar' ? ['stone cellar', m[1], '', 30, 1] : WORKS65[kind], why = m[3];
    if (kind === 'fold') return hayDay65(S.t) ? ['hay-month', `day ${doy65(S.t)} is in the hay month`] : /^the hay is mown only in the hay month, from the second week of summer$/.test(why) ? null : ['words', why];
    const have = Math.floor(v.stock[K[1]] || 0), after = (food65(v) - K[3]) / (eaters65(S, v) * 3.05);
    if ((m = why.match(/^there (?:is one measure|are (\S+) measures) of (grain|fish|meat) in the store, and a share is (\S+)$/))) return (m[1] ? NUMW65(m[1]) : 1) === have && have < K[3] && NUMW65(m[3]) === K[3] ? null : ['store', `${have} ${K[1]} in the store`];
    if ((m = why.match(/^the store holds (\S+) days' food, and thirty days are kept back before a share is given$/))) return after < 30 && NUMW65(m[1]) === Math.floor(food65(v) / (eaters65(S, v) * 3.05)) ? null : ['days', `after a share the store would hold ${after.toFixed(1)} days`];
    return ['words', why];
  }
  return null;
}
function chkTally65(S, C, v, m) {
  if (!v) return ['no-village', 'not of a settlement'];
  const b = S.buildings.find((x) => x.id === v.lvW && x.common); if (!b) return ['no-work', `${v.name} has no work raised`];
  const res = Math.floor(b.common.res);
  if (m[1]) { const e = eaters65(S, v); return NUMW65(m[2]) === res && NUMW65(m[5]) === e && NUMW65(m[4]) === Math.floor(res / (e * 3.05)) ? null : ['tally', `${res} kept, ${e} eat`]; }
  const n = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone).length, said = m[8] === 'one sheep' ? 1 : NUMW65(m[8].split(' ')[0]);
  return NUMW65(m[6]) === res && said === n && NUMW65(m[7]) === Math.floor(res / Math.max(1, n)) ? null : ['tally', `${res} hay, ${n} sheep`];
}
function shareCtx65(S, C, p, v, hh) {
  const folk = folk65(S, v).filter((q) => (q.hh || q.id) === hh);
  return { mine: folk.includes(p), able: folk.some(able65), kin: folk.some((q) => C.kin(p, q)), friend: folk.some((q) => (p.rel[q.id]?.a ?? 0) > C.FR),
    // (build 71) whether any able one of the settlement, not of that household, is their kin or friend: where none is, a neighbour may carry it
    own: folk65(S, v).some((x) => able65(x) && !folk.includes(x) && folk.some((q) => C.kin(x, q) || (x.rel[q.id]?.a ?? 0) > C.FR)) };
}
function chkShare65(S, b, pre, e) {
  if (!b || !b.common || !pre) return ['no-work', 'no common work'];
  const K = WORKS65[b.kind], cm = b.common, given = cm.hh.filter((x) => cm.shares[x]).length, all = cm.hh.length;
  if (!pre.mine) { if (pre.able) return ['not-theirs', 'someone of that household could have carried it']; if (!pre.kin && !pre.friend) { if (pre.own !== false) return ['stranger', 'the carrier is neither their kin nor their friend, and they have one able in the settlement']; if (!/so a neighbour did/.test(e.text)) return ['neighbour-said', 'carried by a neighbour, not said so']; } else if (/so a neighbour did/.test(e.text)) return ['neighbour-said', 'the carrier is their kin or friend']; if (/is their kin/.test(e.text) !== pre.kin) return ['kin-said', `kin: ${pre.kin}`]; }
  else if (/for them:/.test(e.text)) return ['said-for', 'carried by one of their own, said for them'];
  if (e.d.n !== K[3]) return ['measures', `a share is ${K[3]}`];
  if (e.d.given !== given || e.d.all !== all) return ['count', `${given} of ${all} have given`];
  return null;
}
function spare65(S, C, v, res) {
  let want = 0; for (const b of S.buildings) { if (b.v !== v.id || b.prog >= 1 || b.gave || BUILD[b.kind].common) continue; const st = stepsOf(b), need = {}; for (const s of st) for (const k in s[2]) need[k] = (need[k] || 0) + s[2][k]; want += Math.max(0, (need[res] || 0) - (b.got[res] || 0)); }
  return Math.floor((v.stock[res] || 0) - (res === 'wood' ? C.woodFor() + C.fireKeep(v) : 0) - want);
}
function chkKinWhy65(S, C, v, u, res, w0, e) {
  if (!v || !u) return ['who', 'no such settlements'];
  const kin = v.parent === u.id ? 'mother' : u.parent === v.id ? 'daughter' : null;
  if (!kin || kin !== e.d.kin) return ['not-kin', `${v.name} and ${u.name} are not ${e.d.kin} and daughter`];
  if (!(e.text.includes(kin === 'mother' ? `${v.name} was founded from ${u.name}` : `${u.name} was founded from ${v.name}`))) return ['kin-words', 'the founding said is the wrong way round'];
  if ((v.rel[u.id] ?? 0) <= 0.3) return ['regard', `${v.name}'s regard for ${u.name} is ${(v.rel[u.id] ?? 0).toFixed(2)}`];
  if ((S.wars || []).some((x) => !x.t1 && ((x.a === v.id && x.b === u.id) || (x.a === u.id && x.b === v.id)))) return ['war', 'they are at war'];
  if (w0 == null) return ['no-wait', `the work was not waiting on ${res}`];
  const d = Math.floor((S.t - w0) / 24); if (d < 10 || d !== e.d.waited) return ['waited', `it had waited ${d} days`];
  return null;
}
function chkRaise65(S, C, e, p = null, dist = null, brand = false) {
  const d = e.d, b = S.buildings.find((x) => x.id === d.b), v = S.villages.find((x) => x.id === e.v), K = b && WORKS65[b.kind];
  if (!b || !K || b.prog < 1) return ['not-built', 'the work does not stand finished'];
  // (build 69: a second work makes a Hamlet a Village, with room for 48; a brand said carried was seen lifted from a burning fire)
  const L = K[4] || 1, [LW, LR] = LV64[L];
  if ((v.lv || 0) !== L || d.was !== L - 1) return ['standing', `${v.name} is at standing ${v.lv}, was ${d.was}`];
  if (!e.text.includes(`${v.name} raised its ${K[0]} and is a ${LW} now. Room for ${LR}: ${K[2]}.`)) return ['room', 'the room line is not the work\'s'];
  if (L >= 2 && (v.lvW2 !== b.id || !b.common || !b.common.ded)) return ['not-kept', 'the work is not kept as its second work, dedicated'];
  if (/carried a brand from the fire/.test(e.text) !== !!brand || (L >= 2 && !!d.brand !== !!brand)) return ['brand', brand ? 'a brand was carried, and it is not said' : 'no brand was seen lifted from a burning fire and carried'];
  if (p && dist && dist(p, [b.x + b.w / 2, b.z + b.d / 2]) > 3.5) return ['rite-far', `${p.name} was ${dist(p, [b.x + b.w / 2, b.z + b.d / 2]).toFixed(1)} m from the work`];
  for (const id of d.guests || []) { const u = S.villages.find((x) => x.id === id); if (!u || !(((u.rel[v.id] ?? 0) > 0.3) || b.common.gifts.some((g) => g[0] === id))) return ['guest', `${u ? u.name : id} neither thinks well of ${v.name} nor gave`]; }
  return null;
}
function chkLetGo73(S, C, e) {
  const v = S.villages.find((u) => u.id === e.v), lo = v && v.lost, b = lo && lo.id ? S.buildings.find((x) => x.id === lo.id) : null; if (!v || !lo || !b || b.prog < 1) return ['no-work', 'no work stands neglected there'];
  const pop = S.people.filter((q) => !q.gone && q.village === v.id).length, [n, R] = e.d.few, room = C.LEVELS[C.WORKS[b.kind].lv || 1].room, cm = b.common, since = S.t - (cm.mend || cm.ded || 0);
  if (Math.abs(pop - n) > 1) return ['count', `${pop} live at ${v.name}; said ${n}`]; if (R !== room) return ['room', `the ${b.kind} gave room for ${room}; said ${R}`];
  if (!(n < 0.45 * R)) return ['not-few', `${n} of ${R}`]; if (since < 395 * 24 - 25) return ['mended', `it was mended ${Math.floor(since / 24)} days ago`];
  const L = C.LEVELS[C.lvOf(v)], want = `The ${C.WORKS[b.kind].word} at ${v.name} stands neglected: ${v.name} has been too few to keep it up, ${NUM(n)} where it gave room for ${NUM(R)}, and its yearly mending was not done. ${v.name} is a ${L.word} again, with room for ${L.room}, until it is mended.`;
  return e.text === want ? null : ['words', `"${e.text}", want "${want}"`];
}
function chkProwl73(S, C, v, ring, empty, e) {
  const own = C.ringOf(v); if (!own || own.id !== ring.id || !e.d || e.d.b !== ring.id) return ['no-ring', `${v.name} has no such ring dedicated`];
  if (!ring.common.bar) return ['not-barred', 'the gate stood open'];
  if (!C.sun().dark) return ['not-night', 'it was day'];
  const cx = ring.x + ring.w / 2, cz = ring.z + ring.d / 2;
  if (!S.animals.some((a) => a.type === 'wolf' && !a.gone && Math.hypot(a.x - cx, a.z - cz) < 11)) return ['no-wolf', 'no wolf within ten tiles of the ring'];
  const sheep = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone), inside = sheep.filter((a) => a.x >= ring.x && a.x <= ring.x + ring.w && a.z >= ring.z && a.z <= ring.z + ring.d);
  if (empty ? sheep.length : !inside.length) return ['flock', `${sheep.length} sheep, ${inside.length} inside the ring`];
  const by = ring.common.barBy ? S.people.find((q) => q.id === ring.common.barBy && !q.gone) : null, n = (v.moot && v.moot.pn) || 0, W = C.WORKS[ring.kind].word;
  if (n < 1 || (n % 2 === 0 && n < 2)) return ['count', `the pack has been at this gate ${n} times`];
  const want = n % 2 ? `Wolves came down on ${v.name} in the night and went round its ${W}. The gate was barred${by ? ` (${by.name} had barred it)` : ''}, and they ${empty ? 'found no way in' : 'could not get at the flock inside'}.`
    : `The pack was at the gate of ${v.name} again in the night. ${by ? `${by.name} had barred it` : 'It was barred'}, and ${empty ? 'they could not get in' : `the flock inside the ${W} was not touched`}.`;
  return e.text === want ? null : ['words', `"${e.text}", want "${want}"`];
}
function chkOpened65(S, v, e, food) {
  const d = e.d, b = S.buildings.find((x) => x.id === d.b); if (!b) return ['no-work', 'no work'];
  const day = Math.floor(e.t / 24) % 365;
  if (b.kind === 'fold') { const n = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone).length, wk = Math.floor(((day - 273 + 365) % 365) / 7) + 1; if (!(day >= 273 || day < 30)) return ['not-winter', `day ${day}`]; return n === d.sheep && wk === d.week ? null : ['flock', `${n} sheep, week ${wk}`]; }
  // (build 73) "the store held less than a day's food": under a day's eating for those who eat from it, and a measure or more
  if (/held less than a day's food/.test(e.text)) { const eat = S.people.filter((p) => !p.gone && p.village === v.id).reduce((a, p) => a + (p.age < 2 ? 0 : p.age < 15 ? 0.5 + 0.5 * (p.age - 2) / 13 : 1), 0) * 3.05; if (food < 1) return ['was-empty', 'the store was empty: say so']; if (food >= Math.max(eat, v.pop * 3.05) + 0.01) return ['not-low', `the store held ${food.toFixed(1)} measures, a day's food and more`]; }
  else if (food >= 1) return ['not-empty', `the store held ${food.toFixed(1)} measures`];
  const se = Math.min(3, Math.floor(day / 91.25)), dos = day - [0, 91, 182, 273][se] + 1, wk = Math.floor((dos - 1) / 7) + 1;
  return wk === d.week && se === d.season ? null : ['week', `week ${wk} of season ${se}; said ${d.week} of ${d.season}`];
}
function chkMow65(S, v, j) {
  if (!hayDay65(S.t)) return ['not-hay-month', `day ${doy65(S.t)}`];
  const b = S.buildings.find((x) => x.id === j.id), n = S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone).length;
  const m = j.why.match(/^it is the hay month, and the barn holds hay for (\S+) days for (\S+) sheep$/); if (!m || !b) return ['words', j.why];
  return NUMW65(m[1]) === Math.floor(b.common.res / Math.max(1, n)) && NUMW65(m[2]) === n ? null : ['tally', `${Math.floor(b.common.res)} hay, ${n} sheep`];
}

// --- (build 63) names --------------------------------------------------------------------------------------------------
// The checker's own reading of a village's ground, fact by fact (names.js makes the name; this reads the land itself).
const FACT63 = { mouth: 'where the river runs into the lake', ford: 'the ford over the river', river: 'the river', lake: 'the lake', marsh: 'the reeds by the water', hill: 'the hill it stands on', hollow: 'the hollow it lies in', woods: 'the woods round it', open: 'the open meadow', rock: 'the stone nearby', deer: 'the deer that graze there', soil: 'the dark soil the scout turned there', fire: 'the embers of its first fire, lit where the first party stopped' };
const WINDS63 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const rules63 = new Map();
function landOf63(S) { const k = `${S.seed}:${S.N}:${S.gen}`; if (!rules63.has(k)) rules63.set(k, WORLD63.landRules(S.seed, S.N, S.gen)); return rules63.get(k); }
function chkTownUnique(S) { const seen = new Map(); for (const v of [...S.villages, ...(S.rim || []).filter((R) => R.name)]) { const k = v.name.toLowerCase(); if (seen.has(k)) return ['same-name', `${seen.get(k)} and ${v.name} (ids ${v.id}) share a name`]; seen.set(k, v.name); } return null; }
function chkTownNamed(S, v) {
  const n = v.named; if (!n || !n.from || !n.from.length) return null;
  const R = landOf63(S), N = S.N, L = S.land, cx = v.x + 0.5, cz = v.z + 0.5, [rv, lk] = R.water ? R.water(cx, cz) : [1e9, 1e9], d = (a, b, x, z) => Math.hypot(a - x, b - z);
  const mum = v.parent ? S.villages.find((u) => u.id === v.parent) : null;
  for (const f of n.from) {
    const [k, words] = f;
    if (k === 'wind' || k === 'mother') {
      if (!mum || mum.id !== f[3]) return ['no-mother', `${v.name} was not founded from the village said`];
      if (k === 'mother' && words !== `${mum.name}, where its founders came from`) return ['words', `"${words}"`];
      if (k === 'wind') { const w = WINDS63[(Math.round(Math.atan2(cx - mum.x - 0.5, -(cz - mum.z - 0.5)) / (Math.PI / 4)) + 8) % 8]; if (words !== `its place ${w} of ${mum.name}`) return ['wind', `${v.name} lies ${w} of ${mum.name}, and the line says "${words}"`]; }
      continue;
    }
    if (FACT63[k] !== words) return ['words', `"${words}" is not what ${k} is said as`];
    let ok = true;
    if (k === 'fire') ok = !v.parent && S.villages[0] === v;
    else if (k === 'mouth') ok = rv < 6 && lk < 1.4;
    else if (k === 'river') ok = rv < 8;
    else if (k === 'lake') ok = lk < 1.6;
    else if (k === 'ford') { ok = false; for (let b = v.z - 8; b <= v.z + 8 && !ok; b++) for (let a = v.x - 8; a <= v.x + 8; a++) if (inBox67(S, a, b) && L.kind[ix67(S, a, b)] === 1 && R.water(a + 0.5, b + 0.5)[0] < 0) { ok = true; break; } }
    else if (k === 'marsh') ok = S.nodes.filter((o) => o.type === 'reed' && d(o.x, o.z, cx, cz) < 10).length >= 3;
    else if (k === 'hill' || k === 'hollow') { const h0 = R.height(cx, cz); let m = 0; for (let i = 0; i < 16; i++) m += R.height(cx + Math.cos(i * Math.PI / 8) * 14, cz + Math.sin(i * Math.PI / 8) * 14) / 16; ok = k === 'hill' ? h0 - m > 0.03 : m - h0 > 0.03; }
    else if (k === 'woods') ok = S.trees.filter((t) => !t.stump && !t.gone && d(t.x, t.z, cx, cz) < 9).length >= 12;
    else if (k === 'open') ok = S.trees.filter((t) => !t.stump && !t.gone && d(t.x, t.z, cx, cz) < 9).length < 3 && R.meadow(cx, cz);
    else if (k === 'rock') { let r = 0; for (let b = v.z - 12; b <= v.z + 12; b++) for (let a = v.x - 12; a <= v.x + 12; a++) if (inBox67(S, a, b) && L.kind[ix67(S, a, b)] === 4) r++; ok = r >= 4; }
    else if (k === 'deer') ok = S.animals.some((a) => a.type === 'deer' && !a.gone && a.hx != null && d(a.hx, a.hz, cx, cz) < 20);
    else if (k === 'soil') ok = L.fert[ix67(S, v.x, v.z)] / 255 >= 0.6;
    else return ['unknown', `no such fact as ${k}`];
    if (!ok) return ['not-so', `${v.name}: "${words}" is not so of its ground`];
  }
  const ws = n.from.map((f) => f[1]), line = `Named for ${ws.length > 1 ? `${ws[0]}, and for ${ws[1]}` : ws[0]}${n.again ? `; there was a ${n.again} in the valley already.` : '.'}`;
  if (n.line !== line) return ['line', `the line "${n.line}" is not the facts kept: "${line}"`];
  if (n.again ? !(v.name === `${v.name.split(' ')[0]} ${n.again}` && S.villages.some((u) => u !== v && u.name === n.again)) : v.name !== n.parts.join('')) return ['parts', `${v.name} is not made of ${n.again ? `another ${n.again}` : n.parts.join(' + ')}`];
  return null;
}
// A stranger sent on for the winter: the days to the next harvest as the checker reads the calendar and the fields
function chkStrangerWinter(S, e, doy, fields, eaters, food) {
  const m = e.text.match(/with (\d+|[a-z -]+) measures of food and asked .* the store would have lasted (\d+) days even on lean rations, and the next harvest is (.+?) days off\.$/); if (!m) return null;
  const H = harvest63(doy, fields);
  if (!H || NUM(H) !== m[3]) return ['next-harvest', `the next harvest is ${H} days off`];
  const n = /one more mouth/.test(e.text) ? 1 : +(e.text.match(/with (\d+) more mouths/) || [])[1], carried = n * 12, hands = (e.d && e.d.hands) || 0;
  if (NUM(carried) !== m[1]) return ['carried', `they came with ${carried}`];
  const D = (food + carried + hands) / ((eaters + n) * 3.05 * 0.7);
  if (Math.abs(D - +m[2]) > 1) return ['days', `the store would have lasted ${D.toFixed(1)} days`];
  return D < H + 14 ? null : ['enough', `${D.toFixed(1)} days was enough to reach the harvest`];
}
// the days to the next harvest: to the 150th day of the year; from then to the 240th none while corn stands in a field of the
// village, else to the 150th day of the next year
function harvest63(doy, fields) { return doy < 150 ? 150 - doy : doy >= 240 ? 365 + 150 - doy : fields.some((b) => b.stage === 'grow' || b.stage === 'ripe') ? 0 : 365 + 150 - doy; }
// Lean rations begun or ended: the store's days at full bowls against the next harvest, as the checker counts them
function chkRation(e, doy, fields, eaters, food) {
  const H = harvest63(doy, fields), D = food / (eaters * 3.05);
  if (e.type === 'ration') { if (!H) return ['harvest-in', 'the harvest is coming in']; if (D >= H + 14 + 1) return ['enough', `the store lasts ${D.toFixed(1)} days at full bowls, the harvest ${H} days off`]; const m = e.text.match(/ (\d+|[a-z -]+) days at full bowls, and the next harvest is (.+?) days off\.$/); if (m && NUM(H) !== m[2]) return ['next-harvest', `the next harvest is ${H} days off`]; return null; }
  if (e.type === 'ration-end') { if (/the harvest is coming in/.test(e.text)) return H ? ['not-in', `the next harvest is ${H} days off`] : null; return D + 1 >= H + 30 ? null : ['short', `the store lasts ${D.toFixed(1)} days, the harvest ${H} days off`]; }
  return null;
}
// What r is to child c, by the records of births: the words that are true
function kinOf63(c, r, any) {
  const out = [], w = (she, he) => (r.sex === 'f' ? she : he), par = [any(c.mother), any(c.father)].filter(Boolean);
  for (const p of par) {
    for (const g of [any(p.mother), any(p.father)].filter(Boolean)) { if (g.id === r.id) out.push(w('grandmother', 'grandfather')); for (const gg of [any(g.mother), any(g.father)].filter(Boolean)) if (gg.id === r.id) out.push(w('great-grandmother', 'great-grandfather')); }
    if (r.id !== p.id && ((p.mother && r.mother === p.mother) || (p.father && r.father === p.father))) out.push(w('aunt', 'uncle'));
  }
  if (c.mother && r.id !== c.id && r.mother === c.mother) out.push(w('sister', 'brother'));
  return out;
}
function chkNamedFor(S, c, any) {
  const nf = c.namedFor; if (!nf) return null; const r = any(nf.id);
  if (!r) return ['no-such', `no record of ${nf.id}`];
  if (!S.dead[r.id] || S.dead[r.id].left) return ['not-dead', `${r.name} ${r.family} is not dead`];
  if (S.dead[r.id].died > c.born + 1e-6) return ['after', `${r.name} died after ${c.name} was born`];
  if (r.name !== c.name) return ['other-name', `${c.name} is not ${r.name}`];
  if (r.sex !== c.sex) return ['sex', `${r.name} is not of ${c.name}'s sex`];
  if (!kinOf63(c, r, any).includes(nf.kin)) return ['kin', `${r.name} is not ${c.name}'s ${nf.kin} (${kinOf63(c, r, any).join(', ') || 'no kin'})`];
  return null;
}
// A full name come again: the later one (c) named for one of those who bore it, all of them dead when c was born
function chkShared(S, c, prior) {
  if (!prior.length) return null;
  if (!c.namedFor || !prior.some((r) => r.id === c.namedFor.id)) return ['unexplained', `${c.name} ${c.family} was borne before (${prior.map((r) => r.id).join(', ')}), and ${c.name} was not named for ${prior.length > 1 ? 'one of them' : 'them'}`];
  const alive = prior.find((r) => !S.dead[r.id] || S.dead[r.id].left || S.dead[r.id].died > c.born + 1e-6);
  return alive ? ['alive', `${c.name} ${c.family} was borne by ${alive.id}, not dead when the later was born`] : null;
}

// --- (build 64) standings and the lean ----------------------------------------------------------------------------------
// The checker's own ladder and its own reading of the hours and the land (standing.js says them; this reads the world).
const LV64 = [['Camp', 16], ['Hamlet', 30], ['Village', 48], ['Town', 72]], HAMLET64 = 16, year64 = (t) => Math.floor(t / YEAR_H) + 1;
const WAYS64 = { farming: ['fields', 'farms', 'farmers', 'farm'], fishing: ['water', 'fishes', 'fishers', 'fish'], herding: ['flock', 'herds', 'herders', 'herd'], hunting: ['hunt', '', '', 'hunt'] };
const ALL64 = 'farming, fishing, herding or hunting';
function hours64(S, v) {
  const h = { farming: 0, fishing: 0, herding: 0, hunting: 0 };
  for (const q of S.people) { if (q.gone || q.village !== v.id || q.age < ADULT) continue; for (const d in h) h[d] += (q.work && q.work[WAYS64[d][3]]) || 0; }
  h.total = h.farming + h.fishing + h.herding + h.hunting; return h;
}
function land64(S, v) {
  const [X0, Z0, N, H] = box67(S), cx = v.x + 0.5, cz = v.z + 0.5; let best = Infinity;
  for (let i = 0; i < N * H; i++) if (S.land.kind[i] <= WORLD63.SHALLOW) { const d = Math.hypot((i % N) + X0 + 0.5 - cx, Math.floor(i / N) + Z0 + 0.5 - cz); if (d < best) best = d; }
  return { water: best <= 60 ? Math.round(best) : null, sheep: S.animals.filter((a) => a.type === 'sheep' && a.v === v.id && !a.gone).length, fields: S.buildings.filter((b) => b.kind === 'field' && b.v === v.id).length };
}
const WORDS651 = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'], TENS651 = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const wordNum651 = (w) => { w = w.toLowerCase(); const k = WORDS651.indexOf(w); if (k >= 0) return k; const m = w.match(/^([a-z]+)(?:-([a-z]+))?$/); const t = m ? TENS651.indexOf(m[1]) : -1; if (t >= 2) { const u = m[2] ? WORDS651.indexOf(m[2]) : 0; if (u >= 0 && u < 10) return t * 10 + u; } return /^\d+$/.test(w) ? +w : -1; };
// --- (build 65.1) settlements past the rim, and the way of life as a reason to found --------------------------------------
// The checker's own reading of each: the side of the valley ground past the rim lies on; what ground has (the valley's
// read off its land and trees, past the rim off the piece as the scouts recorded it); what a settlement wants (its wood
// within reach, its stone, its harvests, its fishers) and whom it has (grown ones whose own hours go to another way).
const SPEC651 = { water: ['open water to fish', 'fish the open water', 'fishers', 'I fish', 'fish'], flock: ['open grass to graze', 'graze a flock on the open grass', 'herders', 'I herd sheep', 'wool'], fields: ['dark soil to plough', 'plough the dark soil', 'farmers', 'I farm', 'grain'], wood: ['wood to cut', 'cut the wood', '', '', 'wood'], stone: ['stone to quarry', 'quarry the stone', '', '', 'stone'] };
const NEAR651 = { water: 'by it', flock: 'about it', fields: 'about it', wood: 'about it', stone: 'about it' };
const kindOfNoun651 = (n) => Object.keys(SPEC651).find((k) => SPEC651[k][0] === n) || null;
const kindOfTo651 = (n) => Object.keys(SPEC651).find((k) => SPEC651[k][1] === n) || null;
// (build 68) a settlement a party founded, under a year from its founding at the hour at: see rule split-young
const young68 = (S, v, at) => !!v && (S.gen || 1) >= 2 && (v.parent != null || !!v.came) && at - (v.founded || 0) < YEAR_H;
const ago68 = (days) => (days < 45 ? (days <= 1 ? 'a day' : `${NUM(days)} days`) : ((m) => (m === 1 ? 'a month' : `${NUM(m)} months`))(Math.floor(days * 12 / 365)));
function chkYoung68(S, v, at) {
  if (!v) return ['no-village', 'not of a settlement'];
  return young68(S, v, at) ? ['young', `${v.name} was founded ${Math.floor((at - v.founded) / 24)} days before, under a year: it sends no founders yet`] : null;
}
// (build 67) ground beyond the land's box that a party made for (town.js found, t.far): see rule ground-far
function chkFar67(S, t, v) {
  const L = GROW67 ? GROW67.LIVE : 60, pk = `${Math.floor(t.x / 20)},${Math.floor(t.z / 20)}`;
  if (!inBox67(S, t.x - L, t.z - L) || !inBox67(S, t.x + L, t.z + L)) return ['not-lived', `the land lived on, ${box67(S).join(',')}, does not hold ${L} m about ${t.x},${t.z}`];
  if (t.far !== pk) return ['wrong-piece', `the ground ${t.x},${t.z} is on piece ${pk}, the trip names ${t.far}`];
  if (!v || Math.hypot(t.x - v.x, t.z - v.z) > 160) return ['too-far', `${v ? Math.round(Math.hypot(t.x - v.x, t.z - v.z)) : '?'} m from the settlement`];
  const near = S.villages.find((u) => u.pop > 0 && Math.hypot(t.x - u.x, t.z - u.z) < 75); if (near) return ['too-near', `${near.name} stands ${Math.round(Math.hypot(t.x - near.x, t.z - near.z))} m off`];
  return null;
}
// (build 67) the box of land lived on, from was to now: see rule land-grew
const GOING67 = new Set(['due', 'out', 'back', 'telling', 'told', 'went']);
function chkGrew67(S, was, now) {
  if (!(now[0] <= was[0] && now[1] <= was[1] && now[0] + now[2] >= was[0] + was[2] && now[1] + now[3] >= was[1] + was[3])) return ['shrank', `${was.join(',')} to ${now.join(',')}`];
  if (now.some((n) => n % 20)) return ['not-pieces', now.join(',')];
  let want = null;
  for (const t of S.trips || []) {
    if (!t.far || t.kind || !GOING67.has(t.st) || (t.st === 'went' && t.end)) continue;
    const L = GROW67 ? GROW67.LIVE : 60, w = [t.x - L, t.z - L, t.x + L + 1, t.z + L + 1]; want = want ? [Math.min(want[0], w[0]), Math.min(want[1], w[1]), Math.max(want[2], w[2]), Math.max(want[3], w[3])] : w;
  }
  if (!want) return ['no-reason', 'no party is making for ground beyond the land lived on'];
  const fit = GROW67 ? GROW67.boxFor(was, want) : null; if (fit && (now[0] < fit[0] || now[1] < fit[1] || now[0] + now[2] > fit[0] + fit[2] || now[1] + now[3] > fit[1] + fit[3])) return ['too-much', `${now.join(',')} is more than ${fit.join(',')}`];
  return null;
}
// (build 67) the land's box of tiles (world.js boxOf): the valley's N by N until the land grows past it; a tile's index in it
const box67 = (S) => S.land.box || [0, 0, S.N, S.N];
const inBox67 = (S, x, z) => { const [a, b, w, h] = box67(S); return x >= a && z >= b && x < a + w && z < b + h; };
const ix67 = (S, x, z) => { const [a, b, w] = box67(S); return (Math.floor(z) - b) * w + Math.floor(x) - a; };
const outRim651 = (S, x, z) => !inBox67(S, x, z);
function side651(S, x, z) { const [a, b, w, h] = box67(S), d = [a - x, x - (a + w), b - z, z - (b + h)], k = d.indexOf(Math.max(...d)); return ['west', 'east', 'north', 'south'][k]; }
const piece651 = (S, x, z) => (S.far && S.far.pc ? S.far.pc[`${Math.floor(x / 20)},${Math.floor(z / 20)}`] : null) || null;
// the walk to open water past the rim, from a tile (straight, whole metres; 99: none within 20 m), as the land is
function wet651(LA, x, z) { let b2 = Infinity; for (let b = -20; b <= 20; b++) for (let a = -20; a <= 20; a++) { const d = a * a + b * b; if (d >= b2 || d > 400) continue; const k = LA.tileAt(x + a, z + b)[0]; if (k === WORLD63.WATER || k === WORLD63.SHALLOW) b2 = d; } return b2 === Infinity ? 99 : Math.round(Math.sqrt(b2)); }
let LAND651 = null; const landAt651 = (S) => (LAND651 && LAND651.seed === S.seed ? LAND651 : (LAND651 = LAND.landOf(S.seed, S.N, 2)));
// what ground has: { water, flock, fields, wood, stone }
function facts651(S, C, x, z) {
  if (outRim651(S, x, z)) {
    const r = piece651(S, x, z); if (!r) return null; const LA = landAt651(S), soil = LA.tileAt(x, z)[1] / 255, wet = wet651(LA, x, z);
    return { water: r.water >= 30 && wet <= 6, flock: r.good >= 150 && r.wood < 12, fields: r.good >= 150 && Math.round(soil * 100) / 100 >= 0.6, wood: r.wood >= 30, stone: r.rock >= 40, seer: r.by };
  }
  let wood = 0, rock = 0; for (const o of S.trees) if (!o.stump && !o.dead && o.age >= 10 && Math.abs(o.x - x) < 14 && Math.abs(o.z - z) < 14) wood++;
  for (let b = z - 22; b <= z + 22; b += 2) for (let a = x - 22; a <= x + 22; a += 2) if (inBox67(S, a, b) && S.land.kind[ix67(S, a, b)] === WORLD63.ROCK) rock++;
  return { water: C.distWater[ix67(S, x, z)] <= 6, flock: wood < 12, fields: S.land.fert[ix67(S, x, z)] / 255 >= 0.6, wood: wood >= 30, stone: rock >= 4, seer: 0 };
}
const mine651 = (q) => { const f = q.work.farm || 0, w = q.work.fish || 0, h = q.work.herd || 0; return w >= 3 && w > f && w > h ? 'water' : h >= 3 && h > f && h > w ? 'flock' : f >= 3 && f > w && f > h ? 'fields' : null; };
const rock651 = (S, v) => S.nodes.reduce((n, o) => n + (o.type === 'rock' && Math.abs(o.x - v.x) < 62 && Math.abs(o.z - v.z) < 62 ? o.n : 0), 0);
const short651 = (S, v) => S.events.filter((e) => e.type === 'harvest' && e.v === v.id && S.t - e.t < 2 * YEAR_H && / not enough/.test(e.text)).length + ((S.past && S.past.thin[v.id]) || []).filter((t) => S.t - t < 2 * YEAR_H).length;
// what one sees standing on ground past the rim: the land there and the far trees as the valley's record of each piece has them
function sawRim651(S, x, z) {
  const LA = landAt651(S), CH = LAND.CH, soil = Math.round(LA.tileAt(x, z)[1] / 255 * 100) / 100, water = wet651(LA, x, z); let wood = 0, stone = 0;
  for (let b = Math.floor((z - 14) / CH); b <= Math.floor((z + 14) / CH); b++) for (let a = Math.floor((x - 14) / CH); a <= Math.floor((x + 14) / CH); a++)
    for (const tr of FAR651.grownOf(FAR651.farTrees(S, LA.piece(a, b), S.far.pc[LAND.farKey(a, b)]))) if (Math.abs(tr.x - x) < 14 && Math.abs(tr.z - z) < 14) wood++;
  for (let b = z - 22; b <= z + 22; b += 2) for (let a = x - 22; a <= x + 22; a += 2) if (LA.tileAt(a, b)[0] === WORLD63.ROCK) stone++;
  return { soil, water, wood, stone };
}
function sawWords651({ soil, water, wood, stone }) {
  const parts = [soil >= 0.6 ? 'good dark soil' : soil >= 0.35 ? 'fair soil' : 'thin soil', water <= 6 ? 'water close by' : water <= 14 ? 'water within a short walk' : 'water a long walk off', wood >= 30 ? 'plenty of wood' : wood >= 12 ? 'wood enough' : 'little wood', ...(stone >= 4 ? ['stone to hand'] : [])];
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
// the purpose said ("to fish the open water Wil saw there" / "to fish the open water by it"): the ground has it, and past
// the rim the one named first saw that piece
function chkSpecTo651(S, C, to, x, z) {
  const m = to.match(/^to (.+?) (by it|about it|(\S+) saw there)$/); if (!m) return ['unknown-form', to];
  const k = kindOfTo651(m[1]); if (!k) return ['unknown-good', m[1]];
  const f = facts651(S, C, x, z); if (!f) return ['not-seen', 'nobody of the valley has seen that ground'];
  if (!f[k]) return ['not-there', `the ground has no ${SPEC651[k][0]}`];
  if (outRim651(S, x, z)) { const by = C.anyone(f.seer); return m[3] && by && by.name === m[3] ? null : ['who-saw', `${by ? by.name : 'somebody'} saw that ground first`]; }
  return m[2] === NEAR651[k] ? null : ['words', `"${NEAR651[k]}" for valley ground`];
}
// the want or the company said, and the ground having it: "<want>, and there is <noun> there" / "there is <noun> there for
// the N <folk> of V"
function chkSpecWhy651(S, C, v, text, x, z) {
  let m = text.match(/^there is (.+?) there for the (\S+) (fishers|herders|farmers) of (.+)$/), k, f;
  if (m) {
    k = kindOfNoun651(m[1]); if (!k || SPEC651[k][2] !== m[3]) return ['unknown-good', m[1]]; if (m[4] !== v.name) return ['not-theirs', m[4]];
    const n = S.people.filter((q) => !q.gone && q.village === v.id && q.age >= ADULT && mine651(q) === k).length; if (n !== wordNum651(m[2]) || n < 3) return ['wrong-count', `${n} grown ones of ${v.name} ${SPEC651[k][3].slice(2)} more than anything else`];
    const le = C.leanOf ? C.leanOf(v).kind : null; if (le === k) return ['own-way', `${v.name} leans that way already`];
  } else {
    m = text.match(/^(.+), and there is (.+?) there$/); if (!m) return ['unknown-form', text];
    k = kindOfNoun651(m[2]); if (!k) return ['unknown-good', m[2]];
    const want = m[1];
    if (k === 'wood') { const r = C.farReach ? C.farReach(v) : 0, mm = want.match(/^(?:only (\S+) grown trees? stands?|no grown tree stands) within easy reach of (.+)$/); if (!mm) return ['unknown-want', want]; if ((mm[1] ? wordNum651(mm[1]) : 0) !== r || mm[2] !== v.name) return ['wrong-count', `${r} grown trees within reach of ${v.name}`]; if (r >= 10 + v.pop) return ['not-short', `${r} trees, for ${v.pop}`]; }
    else if (k === 'stone') { const n = rock651(S, v), mm = want.match(/^(?:only (\S+) stone is|no stone is) left to quarry within reach of (.+)$/); if (!mm) return ['unknown-want', want]; if ((mm[1] ? wordNum651(mm[1]) : 0) !== n || mm[2] !== v.name || n >= 60) return ['wrong-count', `${n} stone left near ${v.name}`]; }
    else if (k === 'fields') { const n = short651(S, v), mm = want.match(/^the harvest at (.+?) fell short (once|twice|\S+ times) in two years$/); if (!mm) return ['unknown-want', want]; const said = mm[2] === 'once' ? 1 : mm[2] === 'twice' ? 2 : wordNum651(mm[2].split(' ')[0]); if (said !== n || n < 2 || mm[1] !== v.name) return ['wrong-count', `${n} short harvests`]; }
    else if (k === 'water') { const mm = want.match(/^no water lies within 60 m of the fire of (.+?) for its (\S+) fishers$/); if (!mm) return ['unknown-want', want]; const n = S.people.filter((q) => !q.gone && q.village === v.id && q.age >= ADULT && mine651(q) === 'water').length; if (land64(S, v).water != null) return ['has-water', `water lies ${land64(S, v).water} m from ${v.name}'s fire`]; if (n !== wordNum651(mm[2])) return ['wrong-count', `${n} fishers`]; }
    else return ['unknown-want', want];
  }
  f = facts651(S, C, x, z); if (!f) return ['not-seen', 'nobody of the valley has seen that ground'];
  return f[k] ? null : ['not-there', `the ground has no ${SPEC651[k][0]}`];
}
// the party's leaving for ground past the rim: the ground lies past the rim, on the side said, 75 m from every fire, a piece
// the valley's scouts recorded, and no other trip of that settlement under way
// (build 69.1) A higher standing adds room and never delays a founding party: the room founding pressure reads is the
// settlement's own, but never more than a Hamlet's 30 (the checker's own count, not the build's foundRoom).
const foundRoom691 = (room) => Math.min(room, 30);
// what the build's own pressing() (town.js) must answer of a settlement as it stands: at its founding room or more it is
// pressed, whatever its standing; pressed for its numbers alone ('many'), the count it says is its people
function chkFoundPress691(C, v, why) {
  const pop = C.members(v).length, room = foundRoom691(C.room(v));
  if (pop >= room && !why) return ['not-pressed', `${v.name} has ${pop} people, and sends founders from ${room} at any standing`];
  const many = (why || []).find((r) => r[0] === 'many'); if (!many) return null;
  const m = many[1].match(/^(.+) has grown to (\S+) people$/); if (!m || m[1] !== v.name) return ['unknown-form', many[1]];
  if (wordNum651(m[2]) !== pop) return ['wrong-count', `${v.name} has ${pop} people`];
  return pop < room ? ['not-full', `${v.name} sends founders from ${room}`] : null;
}
// (build 65.1) a far scouting trip of a settlement grown to its room with no ground free for a party: far.js reasons()
function chkFarMany651(C, v, w) {
  const m = w.match(/^(.+) has grown to (\S+) people$/); if (!m) return ['unknown-form', w]; if (m[1] !== v.name) return ['which-village', v.name];
  // (build 69.1) the room a founding reads is never more than a Hamlet's: a Village of 30 has grown to it, one of 29 has not
  const pop = C.members(v).length, room = foundRoom691(C.room(v));
  if (wordNum651(m[2]) !== pop) return ['wrong-count', `${v.name} has ${pop} people`];
  // (build 73) a settlement with no ground for a party looks for some from eighteen people, at any standing
  void room; if (pop < 18) return ['not-full', `${v.name} looks for ground from 18`];
  return C.foundGround(v) ? ['ground-free', `there is ground for a party from ${v.name}`] : null;
}
function chkRimWent651(S, C, e, t) {
  if (!t || !t.rim) return ['no-trip', 'no trip past the rim on record'];
  if (!outRim651(S, t.x, t.z)) return ['not-past-rim', `${t.x}, ${t.z} lies in the valley`];
  if (t.where !== `past the rim to the ${side651(S, t.x + 0.5, t.z + 0.5)}`) return ['side', `the ground lies past the rim to the ${side651(S, t.x + 0.5, t.z + 0.5)}`];
  if (!piece651(S, t.x, t.z)) return ['not-seen', 'no scout recorded that piece'];
  const near = [...S.villages.filter((u) => u.pop > 0), ...(S.rim || []).filter((R) => !R.gone && R.id !== t.u)].find((u) => Math.hypot(u.x - t.x, u.z - t.z) < 75);
  if (near) return ['too-near', `${near.name} stands ${Math.hypot(near.x - t.x, near.z - t.z).toFixed(0)} m from it`];
  if ((S.trips || []).some((o) => o !== t && o.v === t.v && !o.kind && ['due', 'out', 'back', 'telling', 'told'].includes(o.st))) return ['two-trips', 'another trip of the same settlement is under way'];
  const m = e.text.match(/to found a new settlement there(?:, (to .+?))?\.(?: They carried|$)/); if (!m) return ['unknown-form', e.text];
  return m[1] ? chkSpecTo651(S, C, m[1], t.x, t.z) : null;
}
// the first fire past the rim: the count of the party that set out, its ground, its name (unique), the side, the purpose
function chkRimFound651(S, C, e) {
  const R = (S.rim || []).find((x) => x.id === (e.d && e.d.rim)); if (!R || !R.lit) return ['no-settlement', 'no settlement past the rim on record'];
  const t = (S.trips || []).find((x) => x.id === R.trip), ex = S.events.find((x) => x.type === 'exodus' && x.d && x.d.trip === R.trip), from = S.villages.find((u) => u.id === R.parent);
  const m0 = e.text.match(/^(.+?) led (\S+) people out of (.+?) over the rim to the (\S+) and lit the first fire of (.+?) there(?:, (to .+?))?\.$/), m1 = !m0 && e.text.match(/^(.+?) lit the first fire of (.+?) past the rim to the (\S+), and (\S+) people of (.+?) came out to it(?:, (to .+?))?\.$/);
  const m = m0 ? { n: m0[2], from: m0[3], side: m0[4], name: m0[5], to: m0[6] } : m1 ? { n: m1[4], from: m1[5], side: m1[3], name: m1[2], to: m1[6] } : null;
  if (!m) return ['unknown-form', e.text];
  if (!t || !ex || t.x !== R.x || t.z !== R.z) return ['not-that-ground', 'the settlement does not stand where the trip went'];
  if (m0 && e.who[0] !== t.lead) return ['not-the-leader', 'the line says the leader lit it'];
  if (wordNum651(m.n) !== ex.who.length) return ['wrong-count', `${ex.who.length} set out with the party`];
  if (!from || m.from !== from.name || m.name !== R.name) return ['misnamed', `${from ? from.name : '?'}, ${R.name}`];
  if (m.side !== side651(S, R.x + 0.5, R.z + 0.5)) return ['side', side651(S, R.x + 0.5, R.z + 0.5)];
  const names = [...S.villages.map((u) => u.name), ...(S.rim || []).map((x) => x.name)].map((n) => n.toLowerCase()); if (names.filter((n) => n === R.name.toLowerCase()).length > 1) return ['same-name', R.name];
  if (!(S.dead[e.who[0]] && S.dead[e.who[0]].rim === R.id)) return ['not-there', 'the one who lit it has not come to it'];
  return m.to ? chkSpecTo651(S, C, m.to, R.x, R.z) : null;
}
// word come back: the count there now and born and died since the last word, by the settlement's own rules reckoned
// again here; the visitor home; the gift as said, and gone into the store at home
function chkRimNews651(S, C, e, pre, life) {
  const R = (S.rim || []).find((x) => x.id === (e.d && e.d.rim)); if (!R || !R.lit) return ['no-settlement', 'no settlement past the rim on record'];
  const years = Math.max(0, Math.floor((S.t - R.lit) / YEAR_H)), L0 = life(S.seed, R.id, R.folk, years), n = L0.live.length;
  const m = e.text.match(/^(.+?) came back to (.+?) from (.+?), past the rim to the (\S+): (\S+) (?:person lives|people live) there now(?:; since (?:word last came|its fire was lit), (.+?))?\.(?: They sent (\S+) (.+?) back with (?:him|her)(?:: (.+?) was founded (to .+?))?\.)?$/);
  if (!m) return ['unknown-form', e.text];
  const p = C.anyone(e.who[0]), v = S.villages.find((u) => u.id === e.v);
  if (!p || p.gone || p.far || !v || p.village !== v.id) return ['not-home', `${p ? p.name : '?'} is not home`];
  if (m[3] !== R.name || m[4] !== side651(S, R.x + 0.5, R.z + 0.5)) return ['where', `${R.name}, ${side651(S, R.x + 0.5, R.z + 0.5)}`];
  if (wordNum651(m[5]) !== n) return ['wrong-count', `${n} live there by its rules this year`];
  const wasBorn = pre.known ? pre.known.born : 0, wasDied = pre.known ? pre.known.died.length : 0, born = L0.born - wasBorn, died = L0.died.length - wasDied;
  const bm = (m[6] || '').match(/(\S+) (?:was|were) born there/), dm = (m[6] || '').match(/(\S+) died there/);
  if ((bm ? wordNum651(bm[1]) : 0) !== born || (dm ? wordNum651(dm[1]) : 0) !== died) return ['since', `${born} born and ${died} died since the last word`];
  const gr = (L) => L.live.filter((q) => q[2] >= ADULT).length, grown = gr(L0), want = Math.min(20, 2 * grown), good = R.spec ? SPEC651[R.spec.k][4] : 'grain';
  // (the gift was given there, perhaps the day before a year turned: the year before's count stands for it then)
  const want1 = years >= 1 && (S.t - R.lit) % YEAR_H < 72 ? Math.min(20, 2 * gr(life(S.seed, R.id, R.folk, years - 1))) : want;
  const words = good === 'wool' ? 'fleeces' : good === 'grain' ? 'measures of grain' : good === 'wood' ? 'logs' : good;
  const went = R.folk.map((f) => f[0]).filter(Boolean), kin = went.some((id) => { const r = C.anyone(id); return r && (p.spouse === id || p.mother === id || p.father === id || r.mother === p.id || r.father === p.id || (C.kin && C.kin(p, r)) || (p.rel[id]?.a ?? 0) > C.FR); });
  if (!kin) return ['not-kin', `${p.name} is neither kin nor friend of any who went to ${R.name}`];
  if (m[7]) { if (wordNum651(m[7]) !== want && wordNum651(m[7]) !== want1) return ['gift', `two for each of the ${grown} grown there, twenty at most: ${want}`]; if (m[8] !== words) return ['gift', `${words} came`]; if (((v.stock[good] || 0) - (pre.stock || 0)) < wordNum651(m[7]) - 1e-6) return ['not-given', `the store at ${v.name} did not gain ${m[7]} ${good}`]; if (m[10] && (!R.spec || `${m[10]}` !== R.spec.to)) return ['not-its-reason', R.spec ? R.spec.to : 'founded for nothing in particular']; }
  else if (want >= 1 && want1 >= 1) return ['no-gift', `${want} were due`];
  return null;
}
// a daughter's gift of its way of life's good: founded from the one it goes to, for that way of life; spare by its own
// needs (as the checker reckons it), ninety days since the last; a regard over 0.3
function chkSpecGift651(S, C, v, u, e, pre) {
  if (!v || !u || !v.spec || v.spec.from !== u.id) return ['not-kin', 'not a daughter founded for a way of life, giving to the one it came from'];
  const good = SPEC651[v.spec.k][4], m = e.text.match(/^(.+?) set out from (.+?) with (\S+) (.+?) for (.+?): (.+?) was founded from (.+?) (to .+?), and had (\S+) to spare\.$/);
  if (!m) return ['unknown-form', e.text];
  if (m[2] !== v.name || m[5] !== u.name || m[7] !== u.name || m[8] !== v.spec.to || m[9] !== good) return ['words', `${v.name} to ${u.name}, ${v.spec.to}, ${good}`];
  const n = wordNum651(m[3]); if (n !== e.d.n) return ['wrong-count', `${e.d.n} taken`];
  if (n > pre.spare || n < 4 || n > 12) return ['not-spare', `${v.name} had ${pre.spare} ${good} spare by its own needs; ${n} were taken`];
  if (pre.since < 90 * 24) return ['too-soon', `${Math.floor(pre.since / 24)} days since the last`];
  return (v.rel[u.id] ?? 0) > 0.3 ? null : ['regard', `${v.name}'s regard for ${u.name} is ${(v.rel[u.id] ?? 0).toFixed(2)}`];
}
// what a settlement has spare of a good, by its own needs, as the checker reckons it (the sim's specSpare's rule)
function specSpare651(S, C, v, res) {
  if (res === 'wood' || res === 'stone') return Math.max(0, spare65(S, C, v, res));
  if (res === 'wool') return Math.floor((v.stock.wool || 0) / 2);
  return Math.max(0, Math.floor(Math.min(v.stock[res] || 0, C.foodOf(v) - 60 * C.eaters(v) * 3.05)));
}
function chkRoomCard(S, v, st, seen) {
  const pop = S.people.filter((q) => q.village === v.id && !q.gone).length, lv = v.lv || 0, L = LV64[lv];
  if (!L) return ['no-standing', `${v.name}: standing ${v.lv}`];
  const [W, R] = L;
  if (st.word !== W || st.room !== R) return ['standing', `${v.name} is a ${W} with room for ${R}; said ${st.word}, ${st.room}`];
  if (st.card !== `${W} · ${pop} of ${R}`) return ['count', `${pop} live in ${v.name} now; the card says "${st.card}"`];
  if (st.lives !== `${pop} ${pop === 1 ? 'lives' : 'live'} here.`) return ['count', `${pop} live in ${v.name} now; said "${st.lives}"`];
  if (lv > 2) return ['raised', `${v.name} is said to be a ${W}, but nothing can have been raised`];
  // (build 69) a Village by its second work: it stands finished and dedicated, and the line is its
  if (lv === 2) {
    const b = roof69(S, v), K = b && WORKS65[b.kind];
    if (!K) return ['raised', `${v.name} is a ${W} by a second work that does not stand finished and dedicated`];
    const want = `Room for ${R}: ${K[2]}. ${b.common.name} was raised in Year ${year64(b.common.ded)}.`;
    if (st.roomLine !== want) return ['room-line', `should be "${want}"`];
    const way = st.lean && st.lean.kind ? (st.lean.kind === 'stone' ? ['stone', 'builds in stone', 'masons'] : Object.values(WAYS64).find((x) => x[0] === st.lean.kind)) : null;   // (build 73: or the stone way)
    if (st.head !== `A ${W.toLowerCase()}${way ? ` of ${way[2]}` : ''}.`) return ['head', `"${st.head}" for a ${W}${way ? ` of ${way[2]}` : ''}`];
    return null;
  }
  // (build 65) a standing raised by the settlement's own first work: the work stands finished and dedicated, and the line is its
  if (v.lvW) {
    const b = S.buildings.find((x) => x.id === v.lvW), K = b && WORKS65[b.kind];
    if (!K || b.prog < 1 || !b.common || !b.common.ded) return ['raised', `${v.name} is a ${W} by a work that does not stand finished`];
    const want = `Room for ${R}: ${K[2]}. ${b.common.name} was raised in Year ${year64(b.common.ded)}.`;
    if (st.roomLine !== want) return ['room-line', `should be "${want}"`];
    const way = st.lean && st.lean.kind ? (st.lean.kind === 'stone' ? ['stone', 'builds in stone', 'masons'] : Object.values(WAYS64).find((x) => x[0] === st.lean.kind)) : null;   // (build 73: or the stone way)
    if (st.head !== `A ${W.toLowerCase()}${way ? ` of ${way[2]}` : ''}.`) return ['head', `"${st.head}" for a ${W}${way ? ` of ${way[2]}` : ''}`];
    return null;
  }
  const by = v.lvBy, f = seen && seen.get(v.id);
  if (by && !f) return ['take-up', `${v.name} has a take-up record the checker did not see made`];
  if (f && (!by || by.n !== f.n || by.st !== f.st || Math.abs(by.t - f.t) > 1e-9)) return ['take-up', `at the take-up the checker saw ${f.n} people and ${f.st == null ? 'no storehouse' : `a storehouse finished at hour ${f.st}`}; kept ${JSON.stringify(by)}`];
  if (f && (lv === 1) !== (f.st != null && f.n >= HAMLET64)) return ['take-up', `${v.name} had ${f.n} people and ${f.st == null ? 'no storehouse' : 'a storehouse'} when standings were taken up: a ${f.st != null && f.n >= HAMLET64 ? 'Hamlet' : 'Camp'}, not a ${W}`];
  if (!f && lv) return ['not-seen', `${v.name} is a ${W}, and the checker saw no take-up that made it one`];
  const want = lv === 1 ? `Room for ${R}: when standings were first kept, in Year ${year64(f.t)}, it had ${f.n} people and a storehouse finished in Year ${year64(f.st)}, which was counted as its granary.`
    : f && f.st != null ? `Room for ${R}: when standings were first kept, in Year ${year64(f.t)}, it had a storehouse but only ${f.n} ${f.n === 1 ? 'person' : 'people'}, too few to count it a hamlet.`
    : f ? `Room for ${R}: when standings were first kept, in Year ${year64(f.t)}, it had no storehouse.` : `Room for ${R}: it has raised no common work yet.`;
  if (st.roomLine !== want) return ['room-line', `should be "${want}"`];
  const way = st.lean && st.lean.kind ? (st.lean.kind === 'stone' ? ['stone', 'builds in stone', 'masons'] : Object.values(WAYS64).find((x) => x[0] === st.lean.kind)) : null;   // (build 73: or the stone way)
  if (st.head !== `A ${W.toLowerCase()}${way ? ` of ${way[2]}` : ''}.`) return ['head', `"${st.head}" for a ${W}${way ? ` of ${way[2]}` : ''}`];
  return null;
}
function chkLean(S, v, le, land = null) {
  const h = hours64(S, v), line = le.line || '', ten = (d) => (h.total > 0 ? Math.round((h[d] / h.total) * 10) : 0), top = Math.max(h.farming, h.fishing, h.herding);
  const land0 = land; land = land || land64(S, v);
  const bars = (d) => (d === 'farming' ? (land.fields ? null : 'it has no field of its own') : d === 'fishing' ? (land.water != null ? null : 'no water lies within 60 m of its fire') : land.sheep >= 20 ? null : land.sheep ? `it keeps only ${land.sheep} sheep` : 'it keeps no sheep');
  const landSaid = (d) => (d === 'farming' ? `It has ${land.fields === 1 ? 'one field' : `${land.fields} fields`}.` : d === 'fishing' ? `Water lies ${land.water} m from its fire.` : `It keeps ${land.sheep} sheep.`);
  // (build 73) the stone way: bare rock at twenty and more of the places looked at within 22 m of the fire (every second tile),
  // and the day on record that its people took to breaking it (v.sw); said so, and then only
  { const box = S.land && (S.land.box || [0, 0, S.N, S.N]), K = S.land && S.land.kind; let rocky = null;
    if ((S.gen || 1) >= 2 && box && K) { rocky = 0; const cx = Math.floor(v.x), cz = Math.floor(v.z), bw = box[2]; for (let z = cz - 22; z <= cz + 22; z += 2) for (let x = cx - 22; x <= cx + 22; x += 2) if (x >= box[0] && z >= box[1] && x < box[0] + box[2] && z < box[1] + box[3] && K[(z - box[1]) * bw + (x - box[0])] === WORLD63.ROCK) rocky++; }
    const ms = line.match(/^(.+?) builds in stone: bare rock crops out all about its fire, and its people have broken it for their building since Year (\d+)\.$/), is = rocky != null && rocky >= 20 && v.sw != null;
    if (ms) return ms[1] !== v.name ? ['words', line] : !is ? ['not-stone', `rock at ${rocky} places, ${v.sw == null ? 'and it has not taken to the stone' : ''}`] : +ms[2] !== Math.floor(v.sw / 8760) + 1 ? ['year', `since Year ${Math.floor(v.sw / 8760) + 1}, said ${ms[2]}`] : le.kind !== 'stone' ? ['kind', `kept ${le.kind}`] : le.landLine !== `Rock shows at ${rocky} of the places looked at within 22 m of its fire.` ? ['land-said', `rock shows at ${rocky} places; said "${le.landLine}"`] : null;
    if (is && land0 === null) return ['stone-way', `${v.name} stands on rock (${rocky} places) and took to the stone in Year ${Math.floor(v.sw / 8760) + 1}: it builds in stone`]; }
  if (h.total < 1) return line === `Hardly any ${ALL64} by ${v.name}'s grown people is on record yet.` && !le.landLine ? null : ['too-few', `${h.total.toFixed(2)} hours on record at ${v.name}: "${line}"`];
  let m = line.match(new RegExp(`^(.+?) (farms|fishes|herds): of every 10 hours its grown people have lately spent ${ALL64}, (\\d+) were spent (farming|fishing|herding)\\.$`));
  if (m) {
    const d = m[4], way = WAYS64[d];
    if (m[1] !== v.name || m[2] !== way[1]) return ['words', line];
    if (+m[3] !== ten(d)) return ['share', `${d}: ${ten(d)} in 10 by the hours on record, said ${m[3]}`];
    if (h[d] < top || h[d] / h.total < 0.4) return ['not-most', `${d} is ${(h[d] / h.total).toFixed(2)} of the hours, the most is ${(top / h.total).toFixed(2)}`];
    if (bars(d)) return ['land', `${v.name} ${way[1]}, but ${bars(d)}`];
    if (le.kind !== way[0]) return ['kind', `said ${d}, kept ${le.kind}`];
    if (le.landLine !== landSaid(d)) return ['land-said', `should be "${landSaid(d)}", said "${le.landLine}"`];
    return null;
  }
  m = line.match(new RegExp(`^(.+?) has no one way of life yet: of every 10 hours its grown people have lately spent ${ALL64}, (.+?)(?:, but (.+))?\\.$`));
  if (!m) return ['words', line];
  if (m[1] !== v.name) return ['words', line];
  if (le.kind || le.landLine) return ['kind', `no one way, yet kept ${le.kind} ${le.landLine}`];
  const items = m[2].split(/, | and /).map((x) => x.replace(' were spent', '').split(' ')), listed = items.map((x) => x[1]);
  for (const [n, d] of items) if (!WAYS64[d] || +n !== ten(d)) return ['share', `${d}: ${WAYS64[d] ? ten(d) : '?'} in 10 by the hours on record, said ${n}`];
  const want = Object.keys(WAYS64).filter((d) => ten(d) > 0);
  if (want.length !== listed.length || want.some((d) => !listed.includes(d))) return ['left-out', `listed ${listed.join(', ')}; on record ${want.join(', ')}`];
  for (let i = 1; i < items.length; i++) if (+items[i][0] > +items[i - 1][0]) return ['order', m[2]];
  const lead = Object.keys(WAYS64).filter((d) => d !== 'hunting' && h[d] === top && top / h.total >= 0.4);
  if (!m[3]) return lead.length ? ['has-a-way', `${lead[0]} is ${(top / h.total).toFixed(2)} of the hours, and the land bears it: ${bars(lead[0]) || 'nothing wanting'}`] : null;
  return lead.some((d) => bars(d) === m[3]) ? null : ['but', `"but ${m[3]}": ${lead.length ? lead.map((d) => `${d}: ${bars(d) || 'nothing wanting'}`).join('; ') : 'no kind is 4 in 10 of the hours'}`];
}

// One run: a world (lived first, if warm), watched for so many days, a look every few minutes.
function runWorld(seed, days, hooks = true, warm = 0, stage = 0) {
  // (build 65.1: --load=<save> watches a kept world instead, e.g. a grown valley of the second land whose next settlement
  // must go past the rim; the run's seed and warm days are then only its label)
  const w = arg.load ? createSim({ state: fs.readFileSync(arg.load, 'utf8') }) : stage === 3 || stage === 4 || stage === 5 ? createSim({ seed, gen: 2 }) : warmWorld(seed, warm), S = w.S;
  const { run, look, staging, sickStaging, handStaging, selftest, causes, turning, takeUp64, rewatch } = watch(w, { seed, days, hooks, warm, stage });
  // (build 67: a world of the second land is made anew when its land grows, sim.js createSim: the checker listens in on
  // the new one at once)
  if (w.onRebuilt) w.onRebuilt(rewatch);
  const looks = Math.round(days * 24 * 60 / EVERY), t0 = Date.now(), acts = stage === 3 || stage === 4 ? [] : stage === 5 ? handStaging() : stage === 2 ? sickStaging() : stage ? staging() : [];
  // (build 55: a fourth field of 4, a gen 2 world that turns its year halfway through the days watched, at the real moment
  // whose date and hour are the valley's then: realclock.js turnTarget, as the server does it)
  const turnAt = stage === 4 && RC ? Math.floor(looks / 2) : -1;
  // (build 64) standings taken up once, as the page and the server take them up: a world lived first (warm) is a grown
  // world, taken up as it is first watched; a fresh world watched most of a year is taken up half way through. The same
  // in a hooked and an unhooked run (--verify), so the checker sees Hamlets as well as Camps
  const upAt = warm > 0 ? 0 : days >= 300 ? Math.floor(looks / 2) : -1;
  // (a staged change is made at its own instant, between two looks, and the world then lives on to the next look, so
  // that the lines it touches are worked out again as the sim does after any change made in a moment: see staging)
  for (let k = 0; k < looks; k++) {
    if (k === upAt) takeUp64();
    if (k === turnAt) { const now = RC.fromWall(Date.UTC(2027, 2, 20) + (S.ms % RC.YEARMS)); run.turning = turning(now); run.turning.secs = (Date.now() - t0) / 1000; }
    const end = S.ms + EVERY * 60000;
    while (acts.length && Math.round(acts[0][0] * 3600000) < end) { w.stepMs(Math.max(0, Math.round(acts[0][0] * 3600000) - S.ms)); acts.shift()[1](); }
    w.stepMs(end - S.ms);
    if (hooks) look();
  }
  if (hooks) causes();
  run.pop = S.people.length; run.kids = S.people.filter((q) => q.age >= WALKS && q.age < HELPS).length; run.secs = (Date.now() - t0) / 1000;
  if (arg.selftest) run.selftest = selftest();
  return { w, run };
}

// what test/scenes.mjs uses: the rules and the checker for one world
const hardBreaks = (run) => Object.entries(run.rules).filter(([k, r]) => RULES[k].hard && (r.bad || r.badEvents)).map(([k, r]) => ({ rule: k, sev: RULES[k].sev, n: r.bad + r.badEvents, ex: r.ex }));
export { RULES, RETIRED, watch, warmWorld, hardBreaks, SIMHASH, CACHE, EVERY, chkTownUnique, chkTownNamed, chkShared, chkNamedFor, chkRoomCard, chkLean };

if (MAIN) await cli();
async function cli() {
  // ---- a process of its own: one run, or the warm-ups for one seed ----
  const slim = (run) => ({ ...run, rules: Object.fromEntries(Object.entries(run.rules).map(([k, r]) => [k, r])) });
  if (arg.selftest) {
    const { run } = runWorld(7, 1, true, 0); let fails = 0;
    for (const [name, pass, detail] of run.selftest) { if (!pass) fails++; say(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail && !pass ? ` (${detail})` : ''}`); }
    say(`\n${fails ? `${fails} of ${run.selftest.length} failed` : `all ${run.selftest.length} passed`}`); process.exit(fails ? 1 : 0);
  }
  if (arg.one) { const [seed, warm, days, stage = 0] = arg.one.split(':').map(Number); const { run } = runWorld(seed, days, true, warm, stage); fs.writeFileSync(arg.json, JSON.stringify(slim(run))); process.exit(0); }
  if (arg.warm) { const [seed, list] = arg.warm.split(':'); for (const d of list.split(',').map(Number)) warmWorld(+seed, d); process.exit(0); }

  // ---- the checker must not change the world ----
  if (arg.verify) {
    for (const spec of (arg.verify === '1' ? '7:0:12,7:0:8:1' : arg.verify).split(',')) {
      const [seed, warm, days, stage = 0] = spec.split(':').map(Number), t0 = Date.now();
      const a = runWorld(seed, days, true, warm, stage).w.save(), b = runWorld(seed, days, false, warm, stage).w.save();
      say(a === b ? `ok   the checker does not change the world (seed ${seed}${warm ? ` from day ${warm}` : ''}, ${days} days hooked and unhooked save the same; ${((Date.now() - t0) / 1000).toFixed(0)} s)` : `FAIL the checker changes the world (seed ${seed}${warm ? ` from day ${warm}` : ''}, ${days} days)`);
      if (a !== b) process.exit(2);
    }
  }

  // ---- the runs: each in its own process when there are several, then put together ----
  let runs = [];
  const jobs = Math.max(1, Math.min(+(arg.jobs ?? 2), RUNS.length));
  const label = (r) => `seed ${r.seed} (${r.warm ? `day ${r.warm}+, ` : 'fresh, '}${SEASON[Math.floor(((r.warm + 0.25) % 365) / 91.25)]}${r.stage === 3 ? ', the second land' : r.stage === 5 ? ', the second land, hastened and blessed' : r.stage ? ', staged' : ''})`;
  const tell = (run, secs) => say(`  ${label(run)}: ${run.days} days watched, ${run.samples} person-looks, ${run.pop} alive, ${run.kids} small children, ${secs.toFixed(0)} s`);
  const T0 = Date.now();
  if (jobs === 1) for (const [seed, warm, days, stage = 0] of RUNS) { const { run } = runWorld(seed, days, true, warm, stage); runs.push(run); tell(run, run.secs); }
  else {
    fs.mkdirSync(CACHE, { recursive: true }); const me = fileURLToPath(import.meta.url);
    const kid = (args) => new Promise((ok) => { const k = spawn(process.execPath, [me, ...args, `--dir=${DIR}`, `--every=${EVERY}`, `--cache=${CACHE}`, ...(arg.quiet ? ['--quiet'] : [])], { stdio: ['ignore', 'inherit', 'inherit'] }); k.on('exit', (code) => ok(code)); });
    const pool = async (items, fn) => { const q = items.slice(); await Promise.all(Array.from({ length: Math.min(jobs, q.length) }, async () => { while (q.length) await fn(q.shift()); })); };
    // warm-ups first, one process per seed (each seed's longer warm-ups go on from its shorter ones)
    const bySeed = new Map(); for (const [seed, warm] of RUNS) if (warm && !fs.existsSync(kept(seed, warm))) bySeed.set(seed, [...new Set([...(bySeed.get(seed) || []), warm])].sort((a, b) => a - b));
    await pool([...bySeed], async ([seed, list]) => { const code = await kid([`--warm=${seed}:${list.join(',')}`]); if (code) say(`  warm-up of seed ${seed} failed (${code})`); });
    await pool(RUNS.slice().sort((a, b) => b[2] * (b[1] ? 3 : 1) - a[2] * (a[1] ? 3 : 1)), async ([seed, warm, days, stage = 0]) => {
      const out = path.join(CACHE, `run_${process.pid}_${seed}_${warm}_${days}_${stage}.json`), t0 = Date.now();
      const code = await kid([`--one=${seed}:${warm}:${days}:${stage}`, `--json=${out}`]);
      if (code) { say(`  run ${seed}:${warm}:${days}:${stage} failed (${code})`); return; }
      const run = JSON.parse(fs.readFileSync(out, 'utf8')); fs.unlinkSync(out); runs.push(run); tell(run, (Date.now() - t0) / 1000);
    });
    const at = (r) => RUNS.findIndex((x) => x[0] === r.seed && x[1] === r.warm && x[2] === r.days && (x[3] || 0) === (r.stage || 0));
    runs.sort((a, b) => at(a) - at(b));
  }
  for (const run of runs) {
    TOT.runs.push({ seed: run.seed, warm: run.warm, days: run.days, stage: run.stage || 0, from: run.from, samples: run.samples, awake: run.awake, anyBad: run.anyBad, anyHard: run.anyHard, byKind: run.byKind, play: run.play, pop: run.pop, kids: run.kids, secs: run.secs, errors: run.errors.slice(0, 3), rules: Object.fromEntries(Object.entries(run.rules).map(([k, r]) => [k, { shown: r.shown, bad: r.bad, events: r.events, badEvents: r.badEvents, visible: r.visible }])) });
    TOT.samples += run.samples; TOT.awake += run.awake; TOT.anyBad += run.anyBad; TOT.anyHard += run.anyHard; for (const k in run.byKind) TOT.byKind[k] += run.byKind[k];
    if (run.warm) { TOT.play.looks += run.play.looks; TOT.play.named += run.play.named; TOT.play.co += run.play.co; TOT.play.coNamed += run.play.coNamed; }
    for (const [k, r] of Object.entries(run.rules)) { const t = TOT.rules[k]; for (const f of ['shown', 'bad', 'events', 'badEvents', 'visible']) t[f] += r[f]; for (const [s, n] of Object.entries(r.subs)) t.subs[s] = (t.subs[s] || 0) + n; t.pool = (t.pool || []).concat(r.ex.map((e) => ({ ...e, run: `${run.seed}:${run.warm}:${run.days}` }))); }
    if (run.errors.length) say(`\n  ${run.errors.length} errors in the checker for seed ${run.seed}:\n${run.errors[0]}`);
  }
  // three examples a rule, from as many different runs as there are
  for (const t of Object.values(TOT.rules)) { const pool = t.pool || [], pickd = []; for (const e of pool) if (pickd.length < 3 && !pickd.some((x) => x.run === e.run)) pickd.push(e); for (const e of pool) if (pickd.length < 3 && !pickd.includes(e)) pickd.push(e); t.ex = pickd; t.more = pool.length; delete t.pool; }

  // ---- report ----
  const pct = (a, b) => (b ? (100 * a / b) : 0);
  const fmt = (x) => (x === 0 ? '0' : x < 0.01 ? '<0.01' : x < 1 ? x.toFixed(2) : x.toFixed(1));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  let hardFails = 0; const table = [];
  say(`\nHonest lines, sim at ${DIR} (source hash ${SIMHASH}), ${RUNS.map((r) => r.join(':')).join(', ')}, a look every ${EVERY} min, ${((Date.now() - T0) / 1000).toFixed(0)} s`);
  say(`${TOT.samples} person-looks (${(TOT.samples * EVERY / 60).toFixed(0)} person-hours), ${TOT.awake} of them awake.`);
  say(`Something false or unknowable visible on the card: ${fmt(pct(TOT.anyHard, TOT.samples))}% of person-hours (any finding incl. stale/odd: ${fmt(pct(TOT.anyBad, TOT.samples))}%).`);
  say(`  in the line itself ${fmt(pct(TOT.byKind.say, TOT.samples))}%, in the weighed reasons ${fmt(pct(TOT.byKind.why, TOT.samples))}%, in the mind log ${fmt(pct(TOT.byKind.mind, TOT.samples))}%, the highlighted pick ${fmt(pct(TOT.byKind.card, TOT.samples))}%, the picture ${fmt(pct(TOT.byKind.scene, TOT.samples))}%.`);
  say(`  children at their play spot naming a playmate, lived-in runs: ${TOT.play.named} of ${TOT.play.looks} looks (${fmt(pct(TOT.play.named, TOT.play.looks))}%); with another child of the village at play at that moment, ${TOT.play.coNamed} of ${TOT.play.co} (${fmt(pct(TOT.play.coNamed, TOT.play.co))}%; the joint-play fix must keep this at 40% or more).\n`);
  say(`looks: for a line, the card or the picture, how many looks found it shown; for a thought, a reason or a deed, how many were written, weighed or done.`);
  say(`%ph: share of person-hours with a false one visible (a thought for as long as it stays in the log, a reason while its list is on the card).\n`);
  say('rule'.padEnd(21), 'kind'.padEnd(5), 'sev'.padEnd(10), 'looks'.padStart(9), 'false'.padStart(8), '%'.padStart(6), '%ph'.padStart(6), ' result ', 'example');
  for (const [k, r] of Object.entries(TOT.rules)) {
    const R0 = RULES[k], look = looksAt(k);
    const n = look ? r.bad : r.badEvents, of = look ? r.shown : r.events, vis = look ? r.bad : r.visible;
    const fail = R0.hard && n > 0; if (fail) hardFails++;
    const ex = r.ex[0], exs = ex ? `${ex.who.split(' (')[0]}: "${ex.line}" — ${ex.truth}` : '';
    table.push({ rule: k, kind: R0.kind, sev: R0.sev, hard: R0.hard, looks: of, false: n, pct: +pct(n, of).toFixed(3), pctPH: +pct(vis, TOT.samples).toFixed(3), result: fail ? 'FAIL' : n ? 'report' : 'ok', example: ex ? { ...ex } : null });
    say(k.padEnd(21), R0.kind.padEnd(5), R0.sev.padEnd(10), String(of).padStart(9), String(n).padStart(8), fmt(pct(n, of)).padStart(6), fmt(pct(vis, TOT.samples)).padStart(6), (fail ? ' FAIL   ' : n ? ' report ' : ' ok     '), cut(exs, 120));
  }
  const floorLow = TOT.play.co >= 200 && TOT.play.coNamed < 0.4 * TOT.play.co;
  say(`\n${hardFails} hard rule${hardFails === 1 ? '' : 's'} broken.${floorLow ? ` And only ${fmt(pct(TOT.play.coNamed, TOT.play.co))}% of play looks in the lived-in runs with another child at play name a playmate (at least 40% wanted).` : ''}`);
  // a rule nothing in these runs gave it a look at has tested nothing: name them, so a reworded line or a thing that stopped happening is seen
  const untested = table.filter((t) => !t.looks).map((t) => t.rule);
  if (untested.length) say(`Not tried in these runs (0 looks): ${untested.join(', ')}.${untested.some((k) => STAGED.has(k)) ? ` (${untested.filter((k) => STAGED.has(k)).join(', ')} ${untested.filter((k) => STAGED.has(k)).length === 1 ? 'is' : 'are'} also tried by --selftest on a staged scene.)` : ''}`);
  const failing = table.filter((t) => t.false > 0 && t.example);
  if (failing.length && !arg.brief) {
    say('\nOne example of each finding, in full:');
    for (const t of failing) { const e = t.example; say(`  ${t.rule} [${e.sub}] seed ${e.seed}, ${e.when}, ${e.who}: "${e.line}"\n      ${e.truth}`); }
  }
  say(`Retired (not run, with the reason): ${Object.entries(RETIRED).map(([k, r]) => `${k}: ${r}`).join('; ')}.`);
  const out = { dir: DIR, simhash: SIMHASH, every: EVERY, runs: RUNS, untested, retired: RETIRED, mode: arg.runs ? 'custom' : arg.full ? 'full' : 'quick', when: new Date().toISOString(), secs: (Date.now() - T0) / 1000, hardFails, playFloor: { looks: TOT.play.looks, named: TOT.play.named, co: TOT.play.co, coNamed: TOT.play.coNamed, low: floorLow }, table, rules: RULES, totals: TOT };
  if (arg.json) { fs.writeFileSync(arg.json, JSON.stringify(out, null, 1)); say(`details: ${arg.json}`); }
  if (arg.strict && (hardFails || floorLow)) process.exit(1);
}
