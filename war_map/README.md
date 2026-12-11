# North Carolina War Map

An interactive map of North Carolina on the geography used for the November 3, 2026 general election, with 2024 presidential results kept as a historical layer. Open `index.html` through a local static server from the repository root, or at the GitHub Pages path `/nc-civic-atlas/war_map/`. All asset and data fetches are relative.

`manifest.json` tells the page which data layers ship in this build.

## Layers

| Tab | Geography | Data |
|---|---|---|
| 2026 results | 2026 precincts ([data2026/](data2026/)) and districts | November 3, 2026 NCSBE results, certified November 24, 2026 ([results2026/](results2026/)) |
| Voters | 2026 precincts, counties, districts | NCSBE registration and 2026 turnout aggregates; Census 2020 P.L. 94-171 ([demographics/](demographics/)) |
| NC House / NC Senate / U.S. House | Plans in effect for 2026 ([districts/](districts/)) | 2026 winners (members-elect) and sitting members |
| 2024 President | 2024 precincts (NYT, [data/](data/)) | 2024 presidential results, historical |
| Population | Counties | Census Vintage 2025 estimates (`../map-data.json`) |
| County government, Precinct Chairs | Counties | TODO placeholders (see below) |

## Sources

- Precincts: NCSBE `SBE_PRECINCTS_20260824` shapefile ([data2026/README.md](data2026/README.md)).
- Districts: NCGA enacted plans S.L. 2025-95 (Congress), S.L. 2023-146 (Senate), and S.L. 2023-149 (House), with the court status checked for 2026 ([districts/README.md](districts/README.md)).
- 2026 results: NCSBE `results_pct_20261103.zip` ([results2026/README.md](results2026/README.md), including reconciliation).
- Voters: NCSBE `ncvoter_Statewide` and `ncvhis_Statewide` (November 29, 2026), aggregated only; Census 2020 P.L. 94-171 ([demographics/README.md](demographics/README.md)).
- 2024 layer: The New York Times 2024 precinct results, [NYT C-UDA](data/NYT-LICENSE.txt), plus official NCSBE 2024 president returns for comparison ([data/state-reported-2024.csv](data/state-reported-2024.csv)).
- County outlines: Census 2024 cartographic county file.
- Address search: Esri's public geocoder, biased to North Carolina.

## TODO

- ACS 5-year age and income by precinct are not built yet.

- County party committee seat vacancies are not compiled. See [committee/README.md](committee/README.md).
- Municipal outlines are not included.
- County board of commissioners party control is not assigned. See `../map-data.json`.

## Rebuild

```
/workspace/nc-home-data/venv/bin/python -W ignore tools/build-war-map-2026.py geo results demo
```

The script reads raw source files from `/workspace/nc-home-data/phase5` on the build machine (outside git). `tools/build-war-map.py` is the 2024 builder. It also writes `districts/`, so don't run it without restoring the 2026 plans afterward.
