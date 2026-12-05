#!/usr/bin/env python3
"""Add November 3, 2026 members-elect to nc-legislators.json.

County-district intersections come from the 2026 precinct geography
(war_map/data2026, area overlap with the enacted plans); winners come from
war_map/results2026/contests.json (NCSBE results, checked against the
State Certificate of Winner). Sitting 2025-2026 members are left unchanged.
"""
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WM = ROOT / "war_map"
contests = json.loads((WM / "results2026/contests.json").read_text())
leg = json.loads((ROOT / "nc-legislators.json").read_text())

inter = defaultdict(lambda: defaultdict(set))
for f in sorted((WM / "data2026").glob("*.json")):
    d = json.loads(f.read_text())
    if not (isinstance(d, dict) and isinstance(d.get("precincts"), list)):
        continue
    for p in d["precincts"]:
        for kind, pairs in p["districts"].items():
            for dist, share in pairs:
                inter[d["county"]][kind].add(int(dist))

def person(kind, dist):
    c = contests["districts"][kind][str(dist)]
    rec = {"district": dist, "name": c["winner"], "party": c["winner_party"],
           "margin": c["margin"], "uncontested": c["uncontested"]}
    if c.get("pending"):
        rec["status"] = "pending"
        rec["status_note"] = c["status"]
    return rec

for county in leg["counties"]:
    name = county["county"]
    got = inter.get(name)
    if not got:
        raise SystemExit(f"no 2026 geography for {name}")
    county["members_elect_2027"] = {
        "house": [person("house", d) for d in sorted(got["house"])],
        "senate": [person("senate", d) for d in sorted(got["senate"])],
        "congress": [person("congress", d) for d in sorted(got["congress"])],
    }

uss = next(s for s in contests["statewide"] if s["key"] == "uss")
w = uss["candidates"][0]
leg["members_elect_2027"] = {
    "as_of": "2026-12-04",
    "election": "2026-11-03",
    "certified": "November 24, 2026 by the State Board of Elections (5-0), except N.C. House District 62, which awaits the supplemental canvass on the Board's December 4, 2026 agenda",
    "takes_office": {"general_assembly": "2027-01-01", "us_house": "2027-01-03", "us_senate": "2027-01-03"},
    "sources": {
        "results": "https://s3.amazonaws.com/dl.ncsbe.gov/ENRS/2026_11_03/results_pct_20261103.zip",
        "certification": "https://www.ncsbe.gov/news/press-releases/2026/11/24/state-board-unanimously-certifies-midterm-elections",
        "district_plans": "https://www.ncleg.gov/Redistricting",
    },
    "district_plans": {"congress": "S.L. 2025-95", "senate": "S.L. 2023-146", "house": "S.L. 2023-149"},
    "seats": contests["seats"],
    "us_senate": {"name": w["name"], "party": w["party"], "votes": w["votes"], "total": uss["total"],
                  "note": "Elected November 3, 2026 to the seat held by Thom Tillis; takes office January 3, 2027. Ted Budd's seat was not on the 2026 ballot."},
    "county_coverage": "Districts that intersect each county on the 2026 precinct map (area overlap with the enacted plans). Use an address lookup to find a resident's own members.",
}
leg["notes"] = [n for n in leg["notes"] if not n.startswith("Members-elect")] + [
    "Members-elect from the November 3, 2026 general election are listed separately under members_elect_2027 on the 2026 district plans (S.L. 2025-95, 2023-146, 2023-149). They take office in January 2027.",
]
(ROOT / "nc-legislators.json").write_text(json.dumps(leg, indent=2) + "\n")
print("ok", leg["members_elect_2027"]["seats"])
