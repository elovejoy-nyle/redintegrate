# redintegrate

Repair and test-tracing site for the Nyle HPC controller board, published with
GitHub Pages at https://elovejoy-nyle.github.io/redintegrate/. Plain HTML/JS
pages, Python 3 standard-library tools, no build step and no dependencies.

## What's here

| Path | What it is | Edit by hand? |
|---|---|---|
| `index.html` | Test map: every EOL tester check traced to its parts on the PCB, plus part/pin search | Yes (self-contained) |
| `viewer/app.js`, `viewer/app.css` | Shared code for the board list and every board's repair page | Yes |
| `viewer/board.json` | PCB geometry from the KiCad layout (Nyle_HPC_V1.4) | No: `tools/pcb_extract.py` |
| `viewer/map.json` | Test channel → parts + copper nets | No: `tools/build_map.py` |
| `hpc_test_ic_map.csv` / `.md` | Test channel → ICs table (source for map.json) | Yes, then rebuild map.json |
| `records/` | Board folders, board list, READMEs | No: `tools/build_records.py` |
| `records/NYL-xxxxxx/md/`, `json/` | Copies of the tester's reports | Never; they come from the ledger |
| `.github/workflows/sync-records.yml` | Hourly sync from the private ledger | Yes |

Everything under `records/` except the md/json report copies is regenerated on
every sync, so changes made there by hand are lost. Change the generator instead.

## Data flow

1. The EOL tester writes flat reports (`NYL-000001-r21.md` / `.json`) to the
   private repo `mitchsowa/hpc-eol-ledger` under `records/`.
2. The sync workflow checks that out (deploy key in secret `LEDGER_DEPLOY_KEY`,
   read-only) and runs `tools/build_records.py`, which sorts reports into
   `records/NYL-xxxxxx/{md,json}/` and writes `summary.json`, `README.md`,
   `index.html` per board, plus `records/boards.json`, `README.md`, `index.html`.
3. Pages redeploys on the bot's commit.

Rebuild locally (safe to rerun; `--tidy` only removes flat copies already sorted):

    python3 tools/build_records.py records --out records --map viewer/map.json \
      --site https://elovejoy-nyle.github.io/redintegrate --tidy
    python3 -m http.server    # pages fetch() their data; file:// won't work

## Conventions

- Connector pins are written `J{connector}.P{pin}`, e.g. `J25.P8`, never `J25.8`.
- Times shown on pages and READMEs are US Eastern (follows DST), formatted
  `2026-12-09 16:10`, with no zone label. Reports store UTC; convert for display only.
- Look: Nyle red / black / white with some blue. Repair pages: black header with a
  red rule; failures red, passes blue, searched part yellow; PCB drawn green.
- Board list default sort is most recently tested first; columns are sortable.

## Things to know

- Per-channel readings come from the `.md` reports. The tester's JSON currently has
  only step summaries, so JSON-only attempts (e.g. NYL-000001 r1–r11) show step results.
- Records don't carry a board revision; everything is assumed V1.4 (`BOARD_REV` in
  `build_records.py`). A new board revision needs a new `board.json`/`map.json`.
- Some failures in the ledger are tester-caused, not board faults: limits changed
  between versions, a lost DUT link fails every later step ("no read"), and a single
  dropped UDP packet can fail "Connecting to DUT" while every measurement passes.
- The analog inputs share two 16:1 muxes (U7: NTCs, pressures, valve_fb; U11: flows,
  digital inputs), with selects from U8. The LM358 outputs (U1, U2) feed U7 with no
  clamp, so one stuck op-amp output can pull every NTC reading cold.
- Unit types in firmware: C90A and E180 (E360 coming). Per-unit I/O comes from
  `C90A_config_vars.h` / `E180_config_vars.h` in HPC_Firmware plus each unit's
  electrical schematic. A per-unit "used / available I/O" view is planned.

## Related repos

- `mitchsowa/hpc-eol-ledger`: raw tester reports (private)
- `hpc_eol_tester`: the tester (C++); the station may run a newer build than the repo
- `HPC_Firmware`: control/IoT firmware, unit configs
- `nyle-hpc`: KiCad project (schematic, layout, netlist, BOM)
