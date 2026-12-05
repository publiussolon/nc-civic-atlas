# Chapter map geography

These files are the basemap for the home page chapter map (`home.js`).
They contain boundaries only — no voter, election, or demographic data.

| File | What it is |
| --- | --- |
| `us-states.json` | 50 states and the District of Columbia, in their real geographic positions. Properties: `abbr`, `name`, `label_lng`, `label_lat`, and a bounding box (`minx`, `miny`, `maxx`, `maxy`). Used when the map is focused on a single state. |
| `us-states-overview.json` | The same states, with Alaska and Hawaii drawn as insets under the lower 48 so those chapters are visible in the national view. Clicking an inset zooms to the state's real location using `us-states.json`. |
| `nc-counties.json` | North Carolina's 100 counties. Property: `name`. Shown when the map is focused on North Carolina (more detailed than the national county file). |
| `us-counties.json` | Counties for all 50 states and D.C., used as faint outlines when a state other than North Carolina is focused. Properties: `name`, `state`. |
| `us-places.json` | A short list of major U.S. cities (state capitals plus the largest cities in each state) for orientation labels when a state is focused. Properties: `name`, `state`, `pop`. Chapter pin cities are omitted at runtime so labels do not pile up. |

## Sources

State and county layers start from public-domain cartography; the city list is from Natural Earth (public domain).

- States: U.S. Census Bureau Cartographic Boundary Files, 2024, [cb_2024_us_state_5m](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_5m.zip), simplified for the web (about 20% of the vertices kept).
- North Carolina counties: the same Census 2024 county file already used on the County Atlas and War Map (`war_map/counties.geojson`, originally [cb_2024_us_county_500k](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_500k.zip), North Carolina only), with election fields removed and the shapes simplified.
- Other states' counties: [us-atlas](https://github.com/topojson/us-atlas) `counties-10m` (derived from Census cartographic boundaries), with only `name` and `state` kept.
- Reference cities: [Natural Earth](https://www.naturalearthdata.com/) 10m populated places, U.S. only, limited to each state's capital and its largest cities (at most eight per state).

## Regenerating

From the repository root, with [mapshaper](https://github.com/mbloch/mapshaper) available via `npx`:

```bash
# States (after unzipping the Census shapefile into /tmp/geo)
npx --yes mapshaper -i /tmp/geo/cb_2024_us_state_5m.shp encoding=utf-8 \
  -filter '["01","02","04","05","06","08","09","10","11","12","13","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","44","45","46","47","48","49","50","51","53","54","55","56"].indexOf(STATEFP) > -1' \
  -simplify 20% keep-shapes visvalingam -clean \
  -each 'abbr=STUSPS, name=NAME' \
  -filter-fields abbr,name \
  -o /tmp/geo/us-states.geojson precision=0.0001 format=geojson

# Then copy properties (label points and bbox) into data/geo/us-states.json
# as in the last build of this file, and write nc-counties.json from
# war_map/counties.geojson with only the county name kept.
```

Do not add voter, results, or demographic fields to these files.
