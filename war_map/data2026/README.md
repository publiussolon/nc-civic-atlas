# 2026 precinct geography

- **Source:** N.C. State Board of Elections precinct shapefile [`SBE_PRECINCTS_20260824.zip`](https://s3.amazonaws.com/dl.ncsbe.gov/ShapeFiles/Precinct/SBE_PRECINCTS_20260824.zip), uploaded August 28, 2026. It was the newest file published before the November 3, 2026 general election ([NCSBE shapefile index](https://dl.ncsbe.gov/?prefix=ShapeFiles/Precinct/)).
- **Build:** `tools/build-war-map-2026.py geo` reprojects from NC State Plane (feet) to WGS 84, simplifies at 0.00025°, and writes one file per county: `{county, geography, precincts: [{id, name, path, districts}]}`. `path` uses the same projected SVG encoding as the 2024 layer (x = 760·(lon+85), y = 1000·(37−lat)).
- `districts` lists each precinct's U.S. House, N.C. Senate, and N.C. House districts by area overlap with the official plans (see `../districts/README.md`), as `[district, share]` pairs; districts covering under 0.5% of the precinct are dropped.
- 2,625 polygons. By area, 22 precincts touch two or more congressional districts, 14 touch two or more Senate districts, and 15 touch two or more House districts.
- `precinct-index.json` lists `[id, name]` by county for search.

## 2024 vs 2026 precincts

`precinct-compare-2024-2026.json` compares these polygons with the 2,655 polygons in the 2024 NYT layer (`../data/`):

- 2,512 precinct codes appear on both maps. None changed boundary materially (every pair overlaps by at least 95%).
- 143 codes exist only in 2024 and 113 only in 2026. Most come from county renumbering or splits. Gaston County renumbered every precinct with an "A" suffix; Rockingham, Richmond, Pender, Columbus, Haywood, and Wake also split or renamed precincts.
- 2024 presidential results stay on their 2024 polygons and are not re-allocated to 2026 lines.
