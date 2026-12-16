# redintegrate

Debug, diagnose and repair Nyle HPC controller boards. Published with GitHub Pages
at https://elovejoy-nyle.github.io/redintegrate/ (public repo). Plain HTML/JS
pages and Python 3 standard-library tools: no build step, no dependencies.

Scope is the **HPC board**: from its connector pins inward. Sensors, harnesses,
terminal blocks and attached equipment are covered by separate device docs.

## Layout

| Path | What it is | Edit by hand? |
|---|---|---|
| `index.html` | Test map: every EOL tester check traced to its parts on the PCB; searches tests, parts, pins (`J25.P8`) and test points (`TP205`). Copies the black header styles from `viewer/app.css` | Yes (self-contained) |
| `viewer/app.js`, `viewer/app.css` | Shared code for the board list, every board's repair page and the test report page | Yes |
| `viewer/report.html` | Test report page: renders one tester `.md` report | Yes |
| `viewer/board.json` | PCB geometry from the KiCad layout (Nyle_HPC_V1.4) | No: `tools/pcb_extract.py` |
| `viewer/map.json` | Test channel → parts + copper nets | No: `tools/build_map.py` |
| `hpc_test_ic_map.csv` / `.md` | Test channel → connector pin, ICs, key parts (source for map.json) | Yes, then rebuild map.json |
| `records/` | One folder per board, plus the board list | No: `tools/build_records.py` |
| `records/NYL-xxxxxx/md/`, `json/` | Copies of the tester's reports | Never; they come from the ledger |
| `tools/` | Generators (see `tools/README.md`) | Yes |
| `.github/workflows/sync-records.yml` | Hourly sync from the ledger; needs secret `LEDGER_DEPLOY_KEY` | Yes |
| `qc/` (planned) | Visual-inspection standard: a tester PASS can still fail QC | Yes |
| `troubleshooting/` | Bench multimeter guide (power off, ohms): per-section decision tables, `steps.csv`, `test_points.csv` | No: `tools/build_troubleshooting.py` |
| `test/`, `scratch/` | Local experiments and test scripts; gitignored | Yes |
| `board.json`, `map.json` at root | Leftovers; nothing reads them (pages use `viewer/`) | Delete |

Everything in `records/` except the md/json report copies is regenerated on every
sync. Change the generator, never the generated files.

## Pages

- `/` test map. `/records/` board list (default newest first; columns sortable).
- `/records/NYL-xxxxxx/` repair page: attempt strip, latest attempt's failures lit
  on the PCB, "which IC do the failures share", "what changed since last attempt",
  part/pin search with this board's results, Expand. The attempt line links to that
  attempt's test report (none for summary-only attempts).
- `/viewer/report.html?r=NYL-000001-r27` test report: the tester's `.md` rendered in
  site style (fact list with serial and MACs, steps, per-channel tables, failing rows
  red). First attempts have no suffix: `?r=NYL-000004`. `reportPage()` in `app.js`
  parses only what the tester writes: `#` headings, pipe tables, `**bold**`, the
  `**Verdict: X**` line. Underscores are channel names, never italics. If the tester's
  report format changes, update the parser.
- Every page has the black header: brand, links to the board records and the test map.
- `report.html` loads `app.css?v=N` / `app.js?v=N` so browsers don't use a stale copy
  (GitHub Pages caches ~10 min). Bump `N` when changing them.

## Updating records

The tester writes flat reports (`NYL-000001-r21.md` / `.json`) to the private repo
`mitchsowa/hpc-eol-ledger` under `records/`. Until the deploy key exists, sync by hand:

    cd ~/hpc-eol-ledger && git pull
    cd ~/redintegrate && git pull
    python3 tools/build_records.py ~/hpc-eol-ledger/records --out records \
      --map viewer/map.json --site https://elovejoy-nyle.github.io/redintegrate --tidy
    git add records && git commit -m "Sync records" && git push

Safe to rerun; `--tidy` only removes flat copies already sorted into board folders.
Preview locally with `python3 -m http.server` (pages fetch() their data; file:// won't load).

Rebuilding the board drawing or test map (new board revision, edited CSV):

    python3 tools/pcb_extract.py path/to/Nyle_HPC_V1.4.kicad_pcb viewer/board.json
    python3 tools/build_map.py viewer/board.json hpc_test_ic_map.csv viewer/map.json
    python3 tools/build_troubleshooting.py viewer/board.json viewer/map.json troubleshooting \
      --pcb ~/Documents/GitHub/nyle-hpc/nyle-hpc/Nyle_HPC_V1.4.kicad_pcb

The KiCad project (`nyle-hpc`) is read only: tools read it, never write to it.
The troubleshooting guide treats schematic values as ideal truth, ±5% tolerance
(`TOL`). Relay coil resistances are not in the schematic: `COIL_OHMS` in the
generator (unknown = coil modelled open, readings flagged ‡).
`python3 test/verify_trees.py` (local only; `test/` is gitignored) injects every
fault and checks the guide finds it.

## Conventions

- Connector pins are `J{connector}.P{pin}`, e.g. `J25.P8`, never `J25.8`.
- Displayed times are US Eastern (follows DST), `2026-12-09 16:10`, no zone label.
  Reports store UTC; convert for display only.
- Look: Nyle red / black / white with some blue. Black header with a red rule;
  failures red, passes blue, searched part yellow; the PCB is drawn green.
- Every channel on the board must be tested, even ones today's units don't use.
  `unused` (TANK3, J26.P5) and the `res_*` channels are spares, not "don't care".

## The board (V1.4)

- Analog inputs share two 16:1 muxes. U7: 13 NTCs, discharge/suction pressure,
  valve_fb. U11: both flows, digital inputs (I12–I15 unconnected). U8 (PCA9535) drives
  both muxes' select lines; it is in every mux test but not in the signal path.
- LM358 outputs (U1, U2) feed U7 directly with no clamp: one stuck output can pull
  every NTC reading cold. U2B is the 0–10 V output (gain 4.3: R37/R30, input R27).
- Relays K1–K11 are driven from U13 (PCA9535) through transistors. K1, K2, K4 share the
  Q27/Q25 safety switch. comp needs comp + comp_sfty; evap_heat needs evap_heat_sfty.
- Known schematic error: the J12.P4 side of the HGBV output (res_d02, K10) is labelled
  `N_120VAC_RES_DO_2_HGBV` instead of `L_120VAC_RES_DO_2_HGBV`, so KiCad merges J12.P4
  into neutral (three `N_` labels in `digitalout_1.kicad_sch`). The copper is correct
  (2 mm track J12.P4 → K10.4, three segments on F.Cu); the layout file tags it neutral.
  `NET_FIXES` in `tools/pcb_extract.py` moves the pad and that copper to the L net, so
  `viewer/board.json` and everything built from it are correct; it stops with an error
  rather than relabel real neutral copper, and does nothing once the schematic is fixed.
  Add any further label errors there. (`build_troubleshooting.py` still has its own
  copy, now redundant.)
- Records carry no board revision; everything is assumed V1.4 (`BOARD_REV` in
  `build_records.py`).

## Reading tester results

- The tester is the source of truth for board faults, but some ledger failures are
  tester-caused: limits changed between versions; a lost DUT link makes every later
  step fail with "no read"; one dropped UDP packet fails "Connecting to DUT" while every
  measurement passes.
- Per-channel readings come from the `.md` reports; the JSON has step summaries only,
  so JSON-only attempts (e.g. NYL-000001 r1–r11) show step results.

## Troubleshooting direction (planned)

- Field techs have the HMI (HPC_LinuxGUI) and a multimeter, nothing installable.
  Goal: rule out sensors, equipment and settings, then decide "board or not"; failed
  boards come back to the bench. Rule: signal right at the connector but wrong on the
  HMI Diag page → board; signal wrong at the connector → outside the board.
- HMI exposes temps, pressures, flows and some outputs (Diag page), alarms, Max Pump /
  Manual Fan; it does not show digital-input states. USB logs include GPIO.
- Bench: walk each channel's signal chain by test point with expected voltages.
- Unit types: C90A, E180, E360 (more coming). Per-unit used/available I/O is planned,
  sourced from `C90A_config_vars.h` / `E180_config_vars.h` (HPC_Firmware) and each
  unit's electrical schematic.

## Related repos

- `mitchsowa/hpc-eol-ledger`: raw tester reports (private)
- `hpc_eol_tester`: the tester (C++); the station may run a newer build than the repo
- `HPC_Firmware`: control/IoT firmware, unit configs
- `nyle-hpc`: KiCad project (schematic, layout, netlist, BOM)
