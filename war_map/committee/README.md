# Committee seats (TODO)

The Pennsylvania War Map layered “empty chairs” for county party committee seats from public rosters and election results. A comparable, complete official public dataset for North Carolina county party committee seats was not located for this release.

This folder holds only a stub `summary.json` so the map can load without inventing vacancy counts. Counties are shown in gray on the Precinct Chairs layer until a sourced roster is added.

Do not infer vacancies from unofficial lists or from election results that do not identify committee seats.

## Precinct chair status (`chairs.json`)

Compiled county by county from each county party's own published leadership page, recording only **filled** or **open** per precinct (chair names are not republished). The Precinct Chairs layer shades filled precincts and leaves open precincts gray; counties not in this file are shown in the open style as "status not published" and no counts are estimated.

- **Brunswick** (retrieved 2026-12-11): <https://www.brunswickncgop.org/leadership>. 22 of 27 precincts filled, 5 open. The county party page names 22 precinct chairs, with no posting date. The 22 named precincts are recorded as filled, and the remaining 5 precincts on the 2026 map, which are not listed on the page (Supply, Hood Creek, Oak Island 2, Waccamaw, and Hickmans Crossroads), are shown in the open style. The page's "Longwood 2" entry is matched to the county's single Longwood precinct (WB03) on the 2026 map and county board of elections precinct list.
- **Caldwell** (retrieved 2026-12-11): <https://caldwell.nc.gop/county_leadership>. 15 of 15 precincts filled, 0 open. The page lists 18 precinct codes (PR001–PR018) under Precinct Chairs, each with a chair named, and shows no posting date. The 2026 map has 15 precincts; all 15 match a listed precinct by name and are recorded as filled. The page also lists Lower Creek, Whitnel, and West Lenoir, which are not separate precincts on the 2026 map, so those entries are not used. The page's "Cajah's Mountain" matches "Cajahs Mountain" (10).
- **Carteret** (retrieved 2026-12-11): <https://carteret.nc.gop/precincts>. 20 of 26 precincts filled, 6 open. The page lists all 26 precincts with a Chairman line for each, with no posting date. A blank Chairman line is treated as open, even where a vice chairman or secretary is named (Wiregrass/Harlowe). Combined precinct names (for example Atlantic/Sea Level/Cedar Island and Otway/Straits/Bettie/Gloucester) match the 2026 map by name.
- **Cherokee** (retrieved 2026-12-11): <https://cherokee.nc.gop/precinct_chairs>. 10 of 15 precincts filled, 5 open. The page lists 16 precincts under Precinct Chairs, with no posting date. A precinct listed with no chair named is treated as open. Murphy North is listed with a note that its chair retracted a resignation, so it is recorded as filled. The page's "Topton" entry is not a precinct on the 2026 map and is not used. "Andrews North" and "Andrews South" match Andrews North Ward (ANW) and Andrews South Ward (ANSW).
- **Craven** (retrieved 2026-12-11): <https://craven.nc.gop/craven_county_precinct_chairmen>. 11 of 21 precincts filled, 10 open. The page lists all 21 precincts, with no posting date. Precincts marked "OPEN" or listed as unorganized are recorded as open. Page codes match the 2026 map (for example "N3/N5 - Glenburnie/GCF" is N3N5, "CL/R4 - Clarks/Rhems" is CLR4, "VE14 - Vanceboro/Epworth" is VE14, and "5 - Riverbend" is River Bend, 05).
- **Currituck** (retrieved 2026-12-11): <https://currituck.nc.gop/precinct_leadership>. 6 of 11 precincts filled, 5 open. The page lists all 11 precincts with their precinct leadership, with no posting date. Precincts marked "Open" on the page are recorded as open. "Moyock East" and "Moyock West" match East Moyock (EM) and West Moyock (WM); "Powell's Point" matches Powells Point (PP).
- **Dare** (retrieved 2026-12-11): <https://dare.nc.gop/precinct_leadership>. 12 of 16 precincts filled, 4 open. The page lists all 16 precincts with their precinct leadership, with no posting date. Precincts marked "Unorganized" on the page are recorded as open; every other precinct has a leader named and is recorded as filled.
- **Harnett** (retrieved 2026-12-11): <https://harnett.nc.gop/leadership_harnett_gop>. 14 of 15 precincts filled, 1 open. The page lists all 15 precincts with a chair column, with no posting date. Anderson Creek/Flat Branch is marked "Vacant" and is recorded as open. Page names match the 2026 map (for example "NW Harnett" is Northwest Harnett, PR28).
- **Haywood** (retrieved 2026-12-11): <https://haywood.nc.gop/county_leadership>. 16 of 29 precincts filled, 13 open. The county party page names 16 precinct chairs, with no posting date. The 16 named precincts are recorded as filled, and the remaining 13 precincts on the 2026 map, which are not listed on the page, are shown in the open style. The page's "Beaver Dam 3" matches "Beaverdam 3" (BE3), and "Pigeon" matches the 2026 precinct "Pigeon" (P), not "Pigeon Center" (PC).
- **Pender** (retrieved 2026-12-11): <https://pender.nc.gop/county_leadership>. 7 of 12 precincts filled, 5 open. The page lists all 12 precincts under Precinct Chairman, with no posting date. Precincts marked "Unorganized" are recorded as open.
- **Polk** (retrieved 2026-12-11): <https://polk.nc.gop/party_leadership>. 7 of 7 precincts filled, 0 open. The page lists all 7 precincts under Precinct Chairs (2025-2027), each with a chair named and its precinct code, which matches the 2026 map.
- **Randolph** (retrieved 2026-12-11, page dated 2026-03-19): <https://randolph.nc.gop/randolph_officers>. 20 of 22 precincts filled, 2 open. The page lists all 22 precincts under "Precinct Officers - March 19, 2026". Precincts marked "Vacant" are recorded as open. Archdale (AR) is listed with its vice chair acting as chair and is recorded as filled.
- **Stokes** (retrieved 2026-12-11, page dated 2026-11-17): <https://stokes.nc.gop/county_gop_executive_committee_members>. 18 of 18 precincts filled, 0 open. The page lists 18 precincts under Precinct Chairs, each with a chair named, and shows a publish date of November 17, 2026. All 18 match the county's 18 precincts on the 2026 map. The page's "Wilson Store" entry is matched to the 2026 precinct "Wilson St." (140). Francisco (0506), East Walnut Cove (1618), and Pine Hall (1819) are combined precincts on the 2026 map and match by name.
- **Surry** (retrieved 2026-12-11): <https://surry.nc.gop/county_leadership>. 18 of 23 precincts filled, 5 open. The page lists 23 entries under Executive Committee - Precinct Chairs, with no posting date. A blank entry after the dashes is treated as open. The page's "Elkin Combined" entry is matched to the county's single Elkin precinct (30); Dobson Combined (29) and Mt Airy Combined (34) match by name.
- **Yadkin** (retrieved 2026-12-11): <https://yadkin.nc.gop/county_leadership>. 11 of 12 precincts filled, 1 open. The page lists all 12 precincts under Precinct Officers, with no posting date. Forbush shows a blank Chair line (only a vice chair and secretary are named) and is recorded as open. Abbreviated names match the 2026 map (for example "N. Buck Shoals" is North Buck Shoals, NBCK).

Counties not listed here have no official precinct chair roster found on their county party website as of 2026-12-11. The map shows their 2026 precincts in the open style labeled "Status not published by county party", with the same outreach options, but does not claim those seats are vacant.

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
