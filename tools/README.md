# Regenerating the board map

Run from this folder when the board layout or the test list changes:

    python3 tools/pcb_extract.py path/to/Nyle_HPC_V1.4.kicad_pcb board.json
    python3 tools/build_map.py board.json hpc_test_ic_map.csv map.json

index.html loads board.json and map.json with fetch(), so serve the folder
over http (GitHub Pages, or `python3 -m http.server`). Opening index.html
straight from disk (file://) will not load the data.
