# District boundaries (in effect for the November 3, 2026 election)

Polygons are the official enacted plans published by the N.C. General Assembly, reprojected from NC State Plane to WGS 84 and simplified (0.0006°) for web display by `tools/build-war-map-2026.py geo`. Each file has a top-level `plan` field.

| File | Plan | Source |
|---|---|---|
| `congress.geojson` | S.L. 2025-95 (Senate Bill 249, enacted October 22, 2025). Redrew congressional districts 1 and 3; the other 12 are unchanged from S.L. 2023-145. | Shapefile and block assignment file from the [NCGA](https://webservices.ncleg.gov/ViewBillDocument/2025/7667) ([BAF](https://webservices.ncleg.gov/ViewBillDocument/2025/7669)); plan page [C2025E](https://www.ncleg.gov/Redistricting/DistrictPlanMap/C2025E) |
| `senate.geojson` | S.L. 2023-146 (Senate Bill 758, enacted October 25, 2023) | [SL 2023-146 Senate - Shapefile.zip](https://www.ncleg.gov/Files/GIS/Plans_Main/Senate_2023/SL%202023-146%20Senate%20-%20Shapefile.zip) |
| `house.geojson` | S.L. 2023-149 (House Bill 898, enacted October 25, 2023) | [SL 2023-149 House - Shapefile.zip](https://www.ncleg.gov/Files/GIS/Plans_Main/House_2023/SL%202023-149%20House%20-%20Shapefile.zip) |

Index of current plans: [NCGA Redistricting](https://www.ncleg.gov/Redistricting).

## Court status checked for 2026

- **U.S. House (S.L. 2025-95).** In *Williams v. Hall* and *NAACP v. Berger* (consolidated, M.D.N.C. No. 1:23-cv-1057), a three-judge panel denied preliminary injunctions against the redrawn CD 1 and CD 3 on November 26, 2025 ([Doc. 216 on Justia](https://law.justia.com/cases/federal/district-courts/north-carolina/ncmdce/1:2023cv01057/97319/216/); [Reuters](https://www.reuters.com/legal/government/court-allows-north-carolinas-new-republican-drawn-us-house-map-take-effect-2025-11-27/)). The 2026 election was held under S.L. 2025-95.
- **2023 congressional and legislative plans.** The same panel entered judgment for the defendants on the remaining 2023-plan claims, except those tied to CD 1, on November 20, 2025 ([Carolina Journal](https://www.carolinajournal.com/judges-reject-2023-redistricting-lawsuits-no-congressional-map-ruling/)).
- **N.C. Senate (S.L. 2023-146).** Plaintiffs in *Pierce v. N.C. State Board of Elections* dropped their appeal on May 11, 2026 ([Daily Tar Heel](https://dailytarheel.com/article/city-nc-senate-map-lawsuit-dropped-20260513); [Democracy Docket](https://www.democracydocket.com/cases/north-carolina-state-senate-map-challenge/)).
- **N.C. House (S.L. 2023-149).** No court-ordered change for 2026 was found.

The 2024 War Map used Census 2024 cartographic boundary files (the 2023 plans as used in 2024). Those files were replaced here because CD 1 and CD 3 changed.

Near a district line, confirm a resident's district with the [N.C. General Assembly Find Your Legislators](https://www.ncleg.gov/FindYourLegislators) tool.

Officeholders: see [members-source.md](members-source.md). `members.json` is the roster of members serving in the 2025–2026 session.
