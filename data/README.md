# Young Patriots chapter map data

`yp-chapters.json` drives the interactive chapter map on the home page (`index.html`, script `home.js`).
The page reads this file in the browser, so editing the JSON is all it takes to
add, change, or remove a pin. There is no build step.

## Entry fields

| Field | Required | Notes |
| --- | --- | --- |
| `state` | yes | Two-letter postal code, e.g. `NC`. Used to place the pin at the state center if no `lat`/`lng` is given. |
| `name` | yes | Display name, e.g. `Young Patriots of North Carolina`. |
| `scope` | no | `state` (default) or `local`. Local chapters should also set `city`, `lat`, `lng`. |
| `city` | no | City or area for local chapters. |
| `lat`, `lng` | no | Decimal degrees. Optional for `state` scope; use them to pin a local chapter. |
| `x_handle` | yes | The X username **without** the `@`. Must be the real, current handle. |
| `url` | yes | Link opened from the pin. Normally `https://x.com/<handle>`. Can also be a chapter website. |
| `status` | yes | `active` to show the pin. Any other value hides the entry. |
| `verified` | yes | `YYYY-MM-DD` the date you last confirmed the account exists and is active. |
| `note` | no | Internal note. Not shown on the page. |

## Rules for keeping it honest

1. Only add a chapter the project owner has confirmed is official.
2. Open the account on X first and confirm it exists, is not suspended or deactivated, and is posting.
3. Never add personal contact details (no personal emails, phone numbers, or home addresses). Public chapter handles only.
4. Re-check handles on a schedule (for example monthly) and bump `verified`, or remove entries whose accounts are gone.

## Updating

1. Edit `data/yp-chapters.json`.
2. Check it parses: `python3 -m json.tool data/yp-chapters.json > /dev/null`
3. Commit and push to `main`. GitHub Pages and Vercel redeploy automatically.

## Ideas for keeping it current (not built yet)

- A small weekly routine that re-checks every `x_handle` on X and flags missing or deactivated accounts for review.
- A simple "submit your chapter" form or email that feeds a review queue; entries stay hidden until a person approves them.
