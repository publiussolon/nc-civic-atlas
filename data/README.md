# Young Patriots chapter map data

`yp-chapters.json` drives the interactive chapter map on the home page (`index.html`, script `home.js`).
The page reads this file in the browser, so editing the JSON is all it takes to
add, change, or remove a chapter, the national badge, or a regional card. There
is no build step. State and county shapes live in `data/geo/` and are independent
of this file.

## Source of truth

The official chapter list is the publicly viewable Google Sheet:

https://docs.google.com/spreadsheets/d/1KHShAVTIGarC1jagdO4fbpyamAJj0YP0c-r_by6qJJY/

This file was last synced from that sheet on 2026-12-05. When the sheet changes,
update this JSON to match — do not add accounts that are not on the official
list, and do not invent names, handles, or map coordinates.

The sheet is organized by the six Young Patriots regions (Northeast, North,
South, Midwest, Southwest, West), with statewide chapters and city chapters
listed under each state. The sheet also lists a national account and several
regional accounts. An affiliate account appears on the sheet but is **not**
shown on the map until the project owner says to add it.

## How to sync from the sheet

1. Open the sheet link above (anyone with the link can view it).
2. Compare every **state** and **city** chapter on the sheet to the `chapters`
   array in `yp-chapters.json`. Add, update, or remove entries so they match.
3. Compare the national account to the `national` object, and the regional
   accounts to the `regional` array. Update names, handles, and URLs to match.
   Leave each regional entry's `states` array as the owner last left it — do
   not guess which states belong to a regional chapter.
4. Do **not** add the affiliate account (`YPOAZ_HeadOfSec`) unless the owner
   asks for it. Do **not** add Texas or Utah chapter accounts unless they
   appear as official state or city chapters on the sheet or the project
   owner adds them (those states are already in the Southwest region
   coloring). The owner added Young Patriots of Dallas on 2026-12-16.
5. For a new city chapter, look up the city's published center in a gazetteer
   such as Nominatim (OpenStreetMap) or the U.S. Census, and store that as
   `lat` / `lng`. For an area that is not a single city (for example Hampton
   Roads), use the published center of the conventional principal city
   (Norfolk) and say so in `note`. Never invent a coordinate, and never place
   a pin for a statewide chapter.
6. Set `region` on each chapter to the sheet region of that state. Keep the
   `regions` array in this file in sync with the sheet's six-region lists so
   the map's region toggle stays accurate.
7. Check that the file still parses: `python3 -m json.tool data/yp-chapters.json > /dev/null`
8. Commit and push to `main`. GitHub Pages and Vercel redeploy automatically.
9. Bump `verified` (and `_verified_through`) to the date you checked.

Montana is in the **North** region (`regions` → North includes `MT`). It has
no active chapter, so in the default chapter coloring it stays neutral.

## File shape

| Key | What it is |
| --- | --- |
| `national` | The national account, shown as a badge above the map. Hidden if missing or not `active`. |
| `regional` | Regional chapter cards under the map. Each card links to X. Tapping a card highlights the postal codes in that entry's `states` array. Leave `states` as `[]` until the owner supplies the list. Only regional accounts that overlap North Carolina are listed (owner decision, 2026-12-06): currently Dixie and The South. Do not add other regional accounts from the sheet. |
| `regions` | The six sheet regions: `id`, `name`, `color`, and `states`. Drives the region color toggle. |
| `chapters` | State and city chapters plotted on the map and listed on each state's info card. |

## Chapter fields

| Field | Required | Notes |
| --- | --- | --- |
| `state` | yes | Two-letter postal code, e.g. `NC`. Shades that state and lists the chapter on its info card. |
| `name` | yes | Display name, e.g. `Young Patriots of North Carolina`. |
| `scope` | no | `state` (default) or `local` (a city or county chapter, e.g. Polk County, Florida). A statewide chapter is listed on the state's card only — do not invent a map pin for it. A local chapter should set `city`, `lat`, and `lng`. |
| `city` | no | City or area for local chapters, shown on the card and used as the pin label. |
| `lat`, `lng` | no | Decimal degrees for a local chapter's pin. Required for `scope: local`. Leave these off for statewide chapters. |
| `region` | no | One of the six sheet regions. Used for later grouping; the region toggle itself reads the `regions` array. |
| `x_handle` | yes | The X username **without** the `@`. Must be the real, current handle. |
| `url` | yes | Link opened from the pin or card. Normally `https://x.com/<handle>`. Can also be a chapter website. |
| `status` | yes | `active` to show the entry. Any other value hides it. |
| `verified` | yes | `YYYY-MM-DD` the date you last confirmed the account exists and is active. |
| `note` | no | Internal note. Not shown on the page. |

A state with only a city chapter is still shaded
as having a chapter, in a lighter gold than states that have a statewide
account.

## National and regional fields

`national` and each `regional` entry use `name`, `x_handle`, `url`, `status`,
and `verified`. The `national` object may also include `website`, the official
national organization site (currently https://youngpatriotsofamerica.org/).
That field is shown as a website link above the national X badge. It is not
on the chapter sheet, so keep it when syncing handles. Regional entries also have:

- `states`: an array of two-letter postal codes to highlight when that card is
  selected. Keep this empty until the owner provides the list.
- `featured`: kept as `true` on the listed cards. The page only shows a
  More / Less control if a non-featured card is ever added, which the
  owner does not want right now.

## Rules for keeping it honest

1. Only add a chapter the official sheet (or the project owner) has confirmed.
2. Open the account on X first and confirm it exists, is not suspended or deactivated, and is posting.
3. Never add personal contact details (no personal emails, phone numbers, or home addresses). Public chapter handles only.
4. Re-check handles on a schedule (for example monthly) and bump `verified`, or remove entries whose accounts are gone.

## Updating

1. Edit `data/yp-chapters.json` as described under "How to sync from the sheet."
2. Check it parses: `python3 -m json.tool data/yp-chapters.json > /dev/null`
3. Commit and push to `main`. GitHub Pages and Vercel redeploy automatically.

## Ideas for keeping it current (not built yet)

- A small weekly routine that re-checks every `x_handle` on X and flags missing or deactivated accounts for review.
- A simple "submit your chapter" form or email that feeds a review queue; entries stay hidden until a person approves them.
