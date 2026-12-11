# Committee seats (TODO)

The Pennsylvania War Map layered “empty chairs” for county party committee seats from public rosters and election results. A comparable, complete official public dataset for North Carolina county party committee seats was not located for this release.

This folder holds only a stub `summary.json` so the map can load without inventing vacancy counts. Counties are shown in gray on the Precinct Chairs layer until a sourced roster is added.

Do not infer vacancies from unofficial lists or from election results that do not identify committee seats.

## Precinct chair status (`chairs.json`)

Compiled county by county from each county party's own published leadership page, recording only **filled** or **open** per precinct (chair names are not republished). The Precinct Chairs layer shades filled precincts and leaves open precincts gray; counties not in this file stay "Not compiled" and no counts are estimated.

- **Surry** (retrieved 2026-12-11): <https://surry.nc.gop/county_leadership>. 18 of 23 precincts filled; open: Marsh, Mt Airy 5, Mt Airy 8, Siloam, North Westfield. The page lists "Elkin Combined", matched to Surry's single Elkin precinct (30). The page carries no posting date.
