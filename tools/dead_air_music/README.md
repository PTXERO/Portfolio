# DEAD//AIR music

The game's music is one theme in A minor at 150 bpm, recorded at several intensities ("gears").
Every gear uses the same eight chords, so the game can swap gears on any bar line.

- `gears.py` writes one FamiStudio text project per section into a folder.
  `python3 gears.py <epsm instrument bank .txt> projects`
  The bank is FamiStudio's bundled EPSM instrument set, exported as a text project.
- `projects/` holds the generated projects. Each opens in FamiStudio 4.5.x as it is.
- `build.py` renders every project with FamiStudio's command line, mixes the channels,
  and packs each gear into `dead-air/audio/<gear>.json` (mp3, base64).
  `python3 build.py <FamiStudio app dir> <dotnet binary> projects <work dir> ../../dead-air/audio`

Run unchanged, the two scripts reproduce every file. A new section is a new function in `gears.py`.
Levels, timings and the per-effect settings are in `dead-air/index.html` under `MIX`, `FX` and `GEARS`.
