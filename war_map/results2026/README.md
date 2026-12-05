# November 3, 2026 general election results

## Source

- **Results:** NCSBE precinct-sorted results file [`results_pct_20261103.zip`](https://s3.amazonaws.com/dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip) (last modified November 30, 2026; 155,700 rows). Only this format was published for 2026. `results_sort` and `results_precinct_sort` returned 404.
- **Certification:** The State Board of Elections certified the results unanimously (5–0) on November 24, 2026 ([press release](https://www.ncsbe.gov/news/press-releases/2026/11/24/state-board-unanimously-certifies-midterm-elections)). Two contests were omitted while under recount: **N.C. House District 62** (Guilford) and **District Attorney District 21**. The supplemental canvass documents posted for the Board's December 4, 2026 meeting list Shelly Headen (D) as the HD 62 winner (21,426 to 21,157 for John M. Blust) and Jamie Adams (D) for DA 21 (16,002 to 15,930). No press release confirming that vote had been found when this build was made, so the map flags HD 62 as pending.
- **Winners:** Checked against the State Certificate of Winner (redacted, November 24, 2026) and the supplemental certificate: 184 congressional and legislative winners, 0 mismatches.
- **Sitting members:** `../districts/members.json` (2025–2026 roster), used only to flag seats that change party.

## Files

- `contests.json`: statewide contests (U.S. Senate, Supreme Court Seat 1, Court of Appeals Seats 1–3, three constitutional amendments) with official totals; every U.S. House, N.C. Senate, and N.C. House contest with candidates, totals, winner, margin, status, and pending flag; complete county totals for statewide contests (`counties`); seat counts; reconciliation.
- `{county}.json`: per-precinct vote vectors `{precinct_id: {contest_key: [votes in candidate order]}}` from `Real Precinct = Y` rows (Election Day, early voting, absentee, and provisional columns combined). `precinct_row_share` is the share of the county's U.S. Senate votes on precinct rows.

## Members-elect (take office January 2027)

| Chamber | Result |
|---|---|
| U.S. House (14) | 11 Democratic, 3 Republican (7 seats flip from Republican) |
| N.C. Senate (50) | 26 Republican, 24 Democratic (4 seats flip from Republican) |
| N.C. House (120) | 71 Democratic, 48 Republican, 1 Unaffiliated (HD 51) |

Narrowest margins: CD 3 by 258 votes, CD 5 by 330 (after a machine recount), SD 24 by 227, HD 20 by 78, HD 9 by 222, HD 62 by 269 (pending), HD 63 by 286. Thirty-five legislative races were uncontested (6 Senate, 29 House). N.C. General Assembly members take office January 1, 2027; U.S. House members January 3, 2027.

## Reconciliation (U.S. Senate)

| | Votes | Share |
|---|---:|---:|
| Official statewide total (all rows) | 4,222,314 | 100% |
| On precinct rows (`Real Precinct = Y`) | 3,043,965 | 72.1% |
| On precinct rows that match a 2026 polygon | 3,043,525 | 72.08% |
| Only on administrative rows (early-voting sites, absentee, provisional, transfer) | 1,178,349 | 27.9% |
| On a precinct row with no polygon (Henderson `CV`) | 440 | 0.01% |

Statewide and county totals shown on the map are the complete official totals (all rows), so they match the certified results exactly. Precinct shading uses precinct rows only. In 31 counties under 90% of votes are on precinct rows, because they report early votes by voting site. Those counties' precincts are drawn faded and their panels say so: Alleghany, Avery, Beaufort, Bertie, Cabarrus, Caldwell, Dare, Durham, Edgecombe, Guilford, Halifax, Hyde, Johnston, Jones, Moore, Nash, New Hanover, Northampton, Orange, Pitt, Polk, Rockingham, Stanly, Stokes, Surry, Tyrrell, Wake, Washington, Wayne, Wilkes, Yadkin.

## TODO

- Allocating early-voting-site votes to precincts would need NCSBE's voter-level history (`ncvhis`) by voting method and precinct. Turnout counts by precinct are in `../demographics/`; vote choice by precinct for those ballots isn't published and isn't estimated.
- Local contests (county commission, school board, sheriff, district attorney, and judicial districts) are in the source file but not mapped.
