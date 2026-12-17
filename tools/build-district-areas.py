#!/usr/bin/env python3
"""Build war_map/districts/areas.json: the counties and 2026 precincts each district encompasses.

Source: war_map/data2026/{county}.json, whose precinct `districts` field lists each precinct's
U.S. House, N.C. Senate and N.C. House districts by area overlap with the official NCGA plans
([district, share] pairs; shares under 0.5% dropped). See war_map/data2026/README.md.

For each district and county the district touches:
  [county, precincts wholly in the district, precincts partly in the district, precincts in the county]
A county is "whole" when every one of its precincts is wholly in the district.

    python3 tools/build-district-areas.py
"""
import json, glob, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'war_map')
prec = {}
for f in sorted(glob.glob(os.path.join(ROOT, 'data2026', '*.json'))):
    if f.endswith(('precinct-index.json', 'precinct-compare-2024-2026.json')):
        continue
    d = json.load(open(f))
    prec[d['county']] = d['precincts']
assert len(prec) == 100, len(prec)
out = {'source': 'war_map/data2026 precinct districts (area overlap with the official NCGA plans)',
       'fields': ['county', 'precincts_wholly_in_district', 'precincts_partly_in_district', 'precincts_in_county'],
       'levels': {}}
for kind in ('congress', 'senate', 'house'):
    geo = json.load(open(os.path.join(ROOT, 'districts', kind + '.geojson')))
    level = {}
    for feat in geo['features']:
        dd = feat['properties']['district']
        rows = []
        for county in sorted(prec):
            ps = prec[county]
            whole = part = 0
            for p in ps:
                s = dict((int(a), b) for a, b in p['districts'].get(kind, [])).get(dd, 0)
                if s >= 0.995:
                    whole += 1
                elif s > 0:
                    part += 1
            if whole or part:
                rows.append([county, whole, part, len(ps)])
        rows.sort(key=lambda r: (-(r[1] + r[2]) / r[3], r[0]))
        level[str(dd)] = rows
    out['levels'][kind] = level
path = os.path.join(ROOT, 'districts', 'areas.json')
json.dump(out, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
print('wrote', path, os.path.getsize(path), 'bytes')
