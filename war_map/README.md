# North Carolina War Map

An interactive map of North Carolina on the geography used for the November 3, 2026 general election, with 2024 presidential results kept as a historical layer. Open `index.html` through a local static server from the repository root, or at the GitHub Pages path `/nc-civic-atlas/war_map/`. All asset and data fetches are relative.

`manifest.json` tells the page which data layers ship in this build.

## Layers

| Tab | Geography | Data |
|---|---|---|
| Precinct Chairs (default) | 2026 precincts and counties | Filled/Open precinct chair status compiled county by county from each county party's own website ([committee/chairs.json](committee/chairs.json)); 2027 precinct meeting and county convention dates from [../data/nc-conventions-2027.json](../data/nc-conventions-2027.json) |
| 2026 results | 2026 precincts ([data2026/](data2026/)) and districts | November 3, 2026 NCSBE results, certified November 24, 2026 ([results2026/](results2026/)) |
| Voters | 2026 precincts, counties, districts | NCSBE registration and 2026 turnout aggregates; Census 2020 P.L. 94-171 ([demographics/](demographics/)) |
| NC House / NC Senate / U.S. House | Plans in effect for 2026 ([districts/](districts/)) | 2026 winners (members-elect) and sitting members |
| 2024 President | 2024 precincts (NYT, [data/](data/)) | 2024 presidential results, historical |
| Population | Counties | Census Vintage 2025 estimates (`../map-data.json`) |
| County government | Counties | County board party control is not assigned yet (TODO) |

## Precinct Chairs layer

- **Coverage.** 15 counties are compiled (Brunswick, Caldwell, Carteret, Cherokee, Craven, Currituck, Dare, Harnett, Haywood, Pender, Polk, Randolph, Stokes, Surry, Yadkin), each with its source URL and retrieval date in `committee/chairs.json`. Only Filled or Open is recorded, never names or contact details. The other 85 counties draw every precinct in the open style, labeled "Status not published by county party", which is not a verified vacancy.
- **YPNC candidates.** Confirmed candidates (`ypnc_candidates` in `chairs.json`) are drawn with green diagonal stripes and pinned to the top of precinct lists.
- **County panel.** Precinct list with sorts: YPNC candidates then open, Open first, **Largest first** (by registered voters from `demographics/`), and A–Z. Each row shows the precinct's registered-voter count. Uncompiled counties offer A–Z and Largest first.
- **Precinct panel.** Tabs for Precinct Chairs, 2026 results, and Voters. The Precinct Chairs tab shows the status and a "Reach out to run →" CTA (mailto youngpatriotsNC@gmail.com, plus "DM @YPsofNCarolina on X"). Compiled counties also get "Contact your county GOP →", linking to the county party page cited as the source. Uncompiled counties get "Know your county's precinct chair list? Help us fill this in →", a prefilled email asking for a link to the county party's published list.
- **Share.** County and precinct panels have two actions: **Share cards** and **Copy link** (permalink such as `?county=Surry&precinct=11`). Share cards draws two portrait 1080×1350 PNGs on a canvas: 1 of 2 (county or precinct info: seats open vs. filled, short definitions, and the 2027 precinct meeting and county convention dates) and 2 of 2 (how to run for precinct leadership, step by step, with plan citations). On phones it opens the native share sheet with both files (`navigator.share`); elsewhere it downloads both (`ypnc-<county>[-precinct-<id>]-1of2.png` and `-2of2.png`). Cards show an honest status line and never a chair name. Dates and times come from `data/nc-conventions-2027.json`; unknown dates show TBD plus the 2026 NCGOP Plan window (§3-301, §8-101). A venue shows only when the event has a `location_source` URL (an official county party page or newsletter); otherwise the card says "Location: TBD".

## Address search

Street addresses and ZIP codes go to Esri's public geocoder, biased to North Carolina. When an address falls inside exactly one 2026 precinct, the precinct panel opens with **Your districts · 2026 winners**: the NC House, NC Senate, and U.S. House districts, each with its 2026 winner and district-wide vote share from `results2026/contests.json`. Uncontested races say "won unopposed". House District 62 is shown as leading, not certified, because it was still under recount. A district with no result in the data says so rather than guessing. Split precincts list each district with its share of the precinct's registered voters.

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
- Precinct chair status is compiled for 15 of 100 counties. See [committee/README.md](committee/README.md).
- Municipal outlines are not included.
- County board of commissioners party control is not assigned. See `../map-data.json`.

## Rebuild

```
/workspace/nc-home-data/venv/bin/python -W ignore tools/build-war-map-2026.py geo results demo
```

The script reads raw source files from `/workspace/nc-home-data/phase5` on the build machine (outside git). `tools/build-war-map.py` is the 2024 builder. It also writes `districts/`, so don't run it without restoring the 2026 plans afterward.
