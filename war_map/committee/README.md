# Committee seats (TODO)

The Pennsylvania War Map layered “empty chairs” for county party committee seats from public rosters and election results. A comparable, complete official public dataset for North Carolina county party committee seats was not located for this release.

This folder holds only a stub `summary.json` so the map can load without inventing vacancy counts. Counties are shown in gray on the Precinct Chairs layer until a sourced roster is added.

Do not infer vacancies from unofficial lists or from election results that do not identify committee seats.

## Precinct chair status (`chairs.json`)

Compiled county by county from each county party's own published leadership page, recording only **filled** or **open** per precinct (chair names are not republished). The Precinct Chairs layer shades filled precincts and leaves open precincts gray; counties not in this file stay "Not compiled" and no counts are estimated.

- **Surry** (retrieved 2026-12-11): <https://surry.nc.gop/county_leadership>. 18 of 23 precincts filled; open: Marsh, Mt Airy 5, Mt Airy 8, Siloam, North Westfield. The page lists "Elkin Combined", matched to Surry's single Elkin precinct (30). The page carries no posting date.
- **Stokes** (retrieved 2026-12-11): <https://stokes.nc.gop/county_gop_executive_committee_members>. 18 of 18 precincts filled; none open. The page lists 18 precincts, each with a chair named, and shows a publish date of November 17, 2026. The page's "Wilson Store" entry is matched to the 2026 precinct "Wilson St." (140). Francisco (0506), East Walnut Cove (1618), and Pine Hall (1819) are combined precincts on the 2026 map and match by name.

## YPNC confirmed candidates (`ypnc_candidates` in `chairs.json`)

Precinct seats where a person has contacted Young Patriots NC (YPNC) and confirmed they are running for the seat. These precincts are shaded emerald green on the Precinct Chairs layer, get a **YPNC Candidate** badge in the county list, and show a **YPNC Confirmed Candidate** card with a "Connect to support" button. Every other precinct shows a "Run for this precinct" card instead.

The object is keyed by county name, then by precinct id (the same id used in `counties.<County>.precincts`, for example `"11"`). Add an entry only after the candidate has confirmed with YPNC. Do not add names, phone numbers, emails, or addresses; `note` is optional public text.

```json
"ypnc_candidates": {
  "Surry": {
    "11": { "status": "confirmed", "note": "Optional public note" }
  }
}
```

It ships empty (`{}`). A county with at least one entry is tinted green on the statewide Precinct Chairs view even if its chair list is not compiled yet. A seat can be both "Filled" on the county website and have a YPNC candidate (a challenger); the panel keeps showing the listed chair status.
