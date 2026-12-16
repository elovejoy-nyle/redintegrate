# Tools

All three are plain Python 3, no extra packages.

## build_records.py — board folders and pages

Sorts flat tester records (`NYL-000001-r21.md`, `NYL-000001-r21.json`, …)
into one folder per board and builds the pages:

    records/
    ├── index.html        all boards, searchable (web)
    ├── README.md         all boards with links (github.com)
    ├── boards.json
    └── NYL-000001/
        ├── index.html    board view: latest attempt lit up on the PCB
        ├── README.md     latest result + attempt list (github.com)
        ├── summary.json
        ├── md/
        └── json/

Run it on the folder that holds the flat files. It searches subfolders too:

    python3 tools/build_records.py records --out records --map viewer/map.json \
        --site https://elovejoy-nyle.github.io/redintegrate --tidy

`--tidy` removes the old flat copies once they're in their board folder.
It never deletes anything inside `records/NYL-*/`. Running it again is safe.

The sync workflow (`.github/workflows/sync-records.yml`) runs the same thing
hourly against the tester's ledger.

Reports are read from the `.md` file when there is one, because the tester's
JSON doesn't include per-channel readings yet. Attempts with only a JSON file
show step-level results.

## pcb_extract.py and build_map.py — board layout and test map

Rebuild `viewer/board.json` and `viewer/map.json` when the board layout or the
test list changes (for example a new board revision):

    python3 tools/pcb_extract.py path/to/Nyle_HPC_V1.4.kicad_pcb viewer/board.json
    python3 tools/build_map.py viewer/board.json hpc_test_ic_map.csv viewer/map.json

## build_troubleshooting.py — multimeter troubleshooting guide

Builds `troubleshooting/` from the schematic values in `viewer/board.json`
and the tester channels in `viewer/map.json`:

    python3 tools/build_troubleshooting.py viewer/board.json viewer/map.json troubleshooting \
        --pcb path/to/Nyle_HPC_V1.4.kicad_pcb

`--pcb` only adds schematic sheet names (read only). For each tester channel,
and each schematic sheet's remaining parts, it simulates every part open or
shorted, then picks the readings that confirm the section first and isolate a
fault in as few readings as possible. Every reading is Good (±5%), Open (OL),
Short (under 1 Ω), Low or High, and each table row says the next step or the
faulty part. Outputs: `README.md`, `sections/*.md`, `steps.csv`, `test_points.csv`.

## Viewing locally

The pages load their data with fetch(), so serve the repo over http:

    python3 -m http.server     # then open http://localhost:8000/records/

Opening the HTML files straight from disk won't load the data.
