#!/usr/bin/env python3
"""Build the 2026 War Map layers from official NCSBE, NCGA, and Census files.

Stages (run all, or name one):
  geo      2026 precinct polygons (NCSBE SBE_PRECINCTS_20260824) and the district
           plans in effect for 2026 (NCGA S.L. 2025-95, 2023-146, 2023-149).
  results  November 3, 2026 general election precinct results (NCSBE results_pct).
  demo     Aggregated voter registration, 2026 turnout, and Census 2020 PL 94-171
           counts per precinct, county, and district. Only aggregates are written.

Raw inputs live outside the repo in /workspace/nc-home-data/phase5 (see README).
"""
from __future__ import annotations

import csv
import io
import json
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import shapefile
from pyproj import CRS, Transformer
from shapely import make_valid
from shapely.geometry import GeometryCollection, MultiPolygon, Polygon, shape
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
RAW = Path("/workspace/nc-home-data/phase5")
WM = ROOT / "war_map"
OUT26 = WM / "data2026"
OUTD = WM / "districts"
OUTDEMO = WM / "demographics"

PRECINCT_SHP = RAW / "prec" / "SBE_PRECINCTS_20260824"
PLANS = {
    "congress": (RAW / "plans/congress2025/SL 2025-95", "S.L. 2025-95 (Senate Bill 249, enacted October 22, 2025)", 14),
    "senate": (RAW / "plans/senate2023/SL 2023-146", "S.L. 2023-146 (Senate Bill 758, enacted October 25, 2023)", 50),
    "house": (RAW / "plans/house2023/SL 2023-149", "S.L. 2023-149 (House Bill 898, enacted October 25, 2023)", 120),
}
SIMPLIFY_PRECINCT = 0.00025
SIMPLIFY_DISTRICT = 0.0006
# Display paths use x = 760(lon + 85), y = 1000(37 - lat), shared with war-map.js.
SX, SY, LON0, LAT0 = 760.0, 1000.0, 85.0, 37.0


def slug(name: str) -> str:
    return name.lower().replace(" ", "-")


NAME_OVERRIDES = json.loads((Path(__file__).with_name("precinct-name-overrides.json")).read_text())


def title(name: str) -> str:
    words = [w.capitalize() for w in name.split()]
    return " ".join("Mc" + w[2:].capitalize() if w.startswith("Mc") and len(w) > 2 else w for w in words)


def to_wgs84(prj_path: Path):
    crs = CRS.from_wkt(prj_path.read_text())
    tr = Transformer.from_crs(crs, 4326, always_xy=True)
    return lambda x, y, z=None: tr.transform(x, y)


def polygonal(g):
    g = make_valid(g)
    if g.is_empty:
        return None
    if isinstance(g, (Polygon, MultiPolygon)):
        return g
    if isinstance(g, GeometryCollection):
        polys = [p for p in g.geoms if isinstance(p, (Polygon, MultiPolygon)) and not p.is_empty]
        return polygonal(unary_union(polys)) if polys else None
    return None


def simplify(g, tol):
    g = polygonal(g)
    if g is None:
        return None
    s = polygonal(g.simplify(tol, preserve_topology=True))
    return s if s is not None and not s.is_empty and s.area > 0 else g


def fmt(n: float) -> str:
    s = f"{n:.2f}".rstrip("0").rstrip(".")
    return s if s not in ("-0", "") else "0"


def to_path(g) -> str:
    parts = []
    for poly in ([g] if isinstance(g, Polygon) else g.geoms):
        for ring in [poly.exterior, *poly.interiors]:
            pts = list(ring.coords)[:-1]
            out, last = [], None
            for lon, lat in pts:
                p = (fmt(SX * (lon + LON0)), fmt(SY * (LAT0 - lat)))
                if p != last:
                    out.append(p)
                    last = p
            if len(out) >= 3:
                parts.append("M" + " ".join(f"{x},{y}" for x, y in out) + "Z")
    return "".join(parts)


def round_geojson(g, nd=5):
    def r(c):
        return [round(c[0], nd), round(c[1], nd)]
    polys = [g] if isinstance(g, Polygon) else list(g.geoms)
    coords = [[[r(c) for c in ring.coords] for ring in [p.exterior, *p.interiors]] for p in polys]
    return {"type": "Polygon", "coordinates": coords[0]} if len(coords) == 1 else {"type": "MultiPolygon", "coordinates": coords}


def read_precincts():
    proj = to_wgs84(PRECINCT_SHP.with_suffix(".prj"))
    r = shapefile.Reader(str(PRECINCT_SHP))
    out = []
    for sr in r.iterShapeRecords():
        rec = sr.record.as_dict()
        g = polygonal(transform(proj, shape(sr.shape.__geo_interface__)))
        if g is None:
            continue
        out.append({"county": rec["county_nam"].strip(), "code": rec["prec_id"].strip(), "name": (rec["enr_desc"] or "").strip(), "geom": g})
    return out


def read_plan(kind):
    path, _, n = PLANS[kind]
    proj = to_wgs84(path.with_suffix(".prj"))
    r = shapefile.Reader(str(path))
    feats = {}
    for sr in r.iterShapeRecords():
        d = int(str(sr.record.as_dict()["DISTRICT"]).strip())
        g = polygonal(transform(proj, shape(sr.shape.__geo_interface__)))
        feats[d] = g if d not in feats else unary_union([feats[d], g])
    if len(feats) != n:
        raise SystemExit(f"{kind}: expected {n} districts, got {len(feats)}")
    return feats


def stage_geo():
    OUT26.mkdir(parents=True, exist_ok=True)
    OUTD.mkdir(parents=True, exist_ok=True)
    precincts = read_precincts()
    plans = {k: read_plan(k) for k in PLANS}
    # Precinct-to-district overlay by area (official plan polygons). Voter-file shares refine this in the demo stage.
    overlay = {}
    for kind, feats in plans.items():
        ids = list(feats)
        tree = STRtree([feats[i] for i in ids])
        for p in precincts:
            key = (p["county"], p["code"])
            hits = []
            for j in tree.query(p["geom"]):
                inter = p["geom"].intersection(feats[ids[j]]).area
                if inter / p["geom"].area >= 0.005:
                    hits.append((ids[j], inter / p["geom"].area))
            hits.sort(key=lambda t: -t[1])
            overlay.setdefault(key, {})[kind] = [[d, round(s, 3)] for d, s in hits]
    by_county = defaultdict(list)
    for p in precincts:
        by_county[p["county"]].append(p)
    index = {}
    for county, plist in sorted(by_county.items()):
        recs = []
        fixes = NAME_OVERRIDES.get(county.strip().upper(), {})
        for p in plist:
            if p["code"] in fixes and (not p["name"] or p["name"].lower().startswith("voting district")):
                p["name"] = fixes[p["code"]]
        for p in sorted(plist, key=lambda x: x["code"]):
            g = simplify(p["geom"], SIMPLIFY_PRECINCT)
            recs.append({"id": p["code"], "name": title(p["name"]) if p["name"] else p["code"], "path": to_path(g),
                         "districts": overlay[(p["county"], p["code"])]})
        doc = {"county": title(county), "geography": "NCSBE precinct boundaries SBE_PRECINCTS_20260824 (used for the November 3, 2026 general election)", "precincts": recs}
        (OUT26 / f"{slug(county)}.json").write_text(json.dumps(doc, separators=(",", ":")) + "\n")
        index[title(county)] = [[r["id"], r["name"]] for r in recs]
    (OUT26 / "precinct-index.json").write_text(json.dumps(index, separators=(",", ":")) + "\n")
    for kind, feats in plans.items():
        fc = {"type": "FeatureCollection", "plan": PLANS[kind][1], "features": []}
        for d in sorted(feats):
            fc["features"].append({"type": "Feature", "properties": {"district": d}, "geometry": round_geojson(simplify(feats[d], SIMPLIFY_DISTRICT))})
        (OUTD / f"{kind}.geojson").write_text(json.dumps(fc, separators=(",", ":")) + "\n")
    splits = {k: sum(1 for v in overlay.values() if len(v[k]) > 1) for k in PLANS}
    report = {"precinct_polygons": len(precincts), "counties": len(by_county), "precincts_touching_2plus_districts_by_area": splits}
    print(json.dumps(report, indent=2))
    return report




# ---------------------------------------------------------------- results
RESULTS_TXT = RAW / "res" / "results_pct_20261103.txt"
WINNERS_TXT = RAW / "canvass" / "winners-full.txt"
OUTRES = WM / "results2026"
STATEWIDE = {
    "US SENATE": ("uss", "U.S. Senate"),
    "NC SUPREME COURT ASSOCIATE JUSTICE SEAT 01": ("scc1", "N.C. Supreme Court, Seat 1"),
    "NC COURT OF APPEALS JUDGE SEAT 01": ("coa1", "N.C. Court of Appeals, Seat 1"),
    "NC COURT OF APPEALS JUDGE SEAT 02": ("coa2", "N.C. Court of Appeals, Seat 2"),
    "NC COURT OF APPEALS JUDGE SEAT 03": ("coa3", "N.C. Court of Appeals, Seat 3"),
    "CONSTITUTIONAL AMENDMENT - REQUIRE PHOTO ID FOR VOTING": ("amd_id", "Amendment: photo ID for voting"),
    "CONSTITUTIONAL AMENDMENT - MAXIMUM INCOME TAX RATE OF 3.5%": ("amd_tax", "Amendment: 3.5% income tax cap"),
    "CONSTITUTIONAL AMENDMENT - PROPERTY TAX LEVY LIMIT": ("amd_prop", "Amendment: property tax levy limit"),
}
DISTRICT_PREFIX = {
    "US HOUSE OF REPRESENTATIVES DISTRICT ": "congress",
    "NC STATE SENATE DISTRICT ": "senate",
    "NC HOUSE OF REPRESENTATIVES DISTRICT ": "house",
}
PENDING = {
    ("house", 62): "Recount completed (machine recount and sample hand-eye recount). Omitted from the November 24 state certification; the State Board's supplemental canvass was on its December 4, 2026 agenda.",
}
CERTIFIED_NOTE = "Certified by the State Board of Elections on November 24, 2026 (5–0)."
PARTY_NAME = {"DEM": "Democratic", "REP": "Republican", "LIB": "Libertarian", "GRE": "Green", "UNA": "Unaffiliated"}


def contest_key(name):
    if name in STATEWIDE:
        return STATEWIDE[name][0], None, None
    for pre, kind in DISTRICT_PREFIX.items():
        if name.startswith(pre):
            return kind, kind, int(name[len(pre):])
    return None, None, None


def choice_label(choice):
    return "Write-ins" if "Write-In" in choice else choice.strip()


def stage_results():
    OUTRES.mkdir(parents=True, exist_ok=True)
    rows = list(csv.DictReader(RESULTS_TXT.open(encoding="utf-8-sig"), delimiter="\t"))
    shapes = {}
    for f in OUT26.glob("*.json"):
        d = json.loads(f.read_text())
        if isinstance(d, dict) and isinstance(d.get("precincts"), list) and "county" in d:
            shapes[d["county"].upper()] = {p["id"] for p in d["precincts"]}
    totals = defaultdict(Counter)            # contest -> candidate -> votes (all rows)
    county_tot = defaultdict(lambda: defaultdict(Counter))  # county -> key -> cand -> votes
    county_y = defaultdict(lambda: defaultdict(Counter))    # precinct rows only
    pct = defaultdict(lambda: defaultdict(lambda: defaultdict(Counter)))  # county -> prec -> key -> cand
    parties = {}
    unmapped = Counter()
    for r in rows:
        key, kind, dist = contest_key(r["Contest Name"])
        if not key:
            continue
        ck = key if not kind else f"{kind}:{dist}"
        cand = choice_label(r["Choice"])
        parties[(ck, cand)] = (r["Choice Party"] or "").strip()
        v = int(r["Total Votes"])
        totals[ck][cand] += v
        county_tot[r["County"]][ck][cand] += v
        if r["Real Precinct"] == "Y":
            county_y[r["County"]][ck][cand] += v
            if r["Precinct"] in shapes.get(r["County"], set()):
                pct[r["County"]][r["Precinct"]][ck][cand] += v
            else:
                unmapped[(r["County"], r["Precinct"], ck)] += v
    # cross-check winners with the State Board certificate of winners
    cert = {}
    for line in WINNERS_TXT.read_text().splitlines():
        for pre, kind in DISTRICT_PREFIX.items():
            if line.startswith(pre):
                parts = [p for p in line[len(pre):].split("  ") if p.strip()]
                cert[(kind, int(parts[0].strip()))] = parts[1].strip()
    members_now = json.loads((OUTD / "members.json").read_text())
    contests = {"statewide": [], "districts": {"congress": {}, "senate": {}, "house": {}}}
    order = {}
    for name, (key, label) in STATEWIDE.items():
        cands = [c for c, _ in totals[key].most_common()]
        order[key] = cands
        total = sum(totals[key].values())
        contests["statewide"].append({"key": key, "label": label, "official_name": name,
            "candidates": [{"name": c, "party": PARTY_NAME.get(parties[(key, c)], parties[(key, c)] or None), "votes": totals[key][c]} for c in cands],
            "total": total, "status": CERTIFIED_NOTE})
    mismatches, seat_count = [], {k: Counter() for k in DISTRICT_PREFIX.values()}
    for ck in sorted(k for k in totals if ":" in k):
        kind, d = ck.split(":")
        d = int(d)
        cands = [c for c, _ in totals[ck].most_common()]
        order[ck] = cands
        real = [c for c in cands if c != "Write-ins"]
        winner = cands[0]
        total = sum(totals[ck].values())
        wparty = parties[(ck, winner)]
        seat_count[kind][PARTY_NAME.get(wparty, wparty)] += 1
        if cert.get((kind, d)) and cert[(kind, d)] != winner:
            mismatches.append([ck, winner, cert[(kind, d)]])
        now = members_now.get(kind, {}).get(str(d), {})
        runner = totals[ck][cands[1]] if len(cands) > 1 else 0
        contests["districts"][kind][str(d)] = {
            "candidates": [{"name": c, "party": PARTY_NAME.get(parties[(ck, c)], parties[(ck, c)] or None), "votes": totals[ck][c]} for c in cands],
            "total": total, "winner": winner, "winner_party": PARTY_NAME.get(wparty, wparty),
            "margin": totals[ck][winner] - runner, "uncontested": len(real) < 2,
            "status": PENDING.get((kind, d), CERTIFIED_NOTE), "pending": (kind, d) in PENDING,
            "certificate_winner": cert.get((kind, d)),
            "sitting_member": now.get("name"), "sitting_party": now.get("party"),
        }
    # county totals (all rows) and precinct-row share
    county_out = {}
    for county in sorted(county_tot):
        c = {}
        for key in STATEWIDE.values():
            k = key[0]
            allv = county_tot[county][k]
            yv = county_y[county][k]
            c[k] = [allv[x] for x in order[k]]
            c[k + "_precinct_rows"] = sum(yv.values())
        c["precinct_row_share"] = round(sum(county_y[county]["uss"].values()) / max(1, sum(county_tot[county]["uss"].values())), 4)
        county_out[title(county)] = c
    for county, precs in pct.items():
        out = {}
        for prec, by in precs.items():
            rec = {}
            for ck, cv in by.items():
                rec[ck] = [cv[x] for x in order[ck]]
            out[prec] = rec
        (OUTRES / f"{slug(county)}.json").write_text(json.dumps({"county": title(county), "precinct_row_share": county_out[title(county)]["precinct_row_share"], "precincts": out}, separators=(",", ":")) + "\n")
    contests["order"] = order
    contests["counties"] = county_out
    contests["seats"] = {k: dict(v) for k, v in seat_count.items()}
    contests["as_of"] = {"results_file": "results_pct_20261103.zip", "results_file_modified": "2026-11-30", "certified": "2026-11-24",
                         "pending": "N.C. House District 62 (Guilford) and District Attorney District 21 were omitted from the November 24 certification while under recount; the State Board's supplemental canvass of both was on its December 4, 2026 agenda."}
    official_uss = sum(totals["uss"].values())
    mapped_uss = sum(sum(by["uss"].values()) for precs in pct.values() for by in precs.values() if "uss" in by)
    y_uss = sum(sum(c["uss"].values()) for c in county_y.values())
    rep = {"official_uss_total": official_uss, "uss_on_precinct_rows": y_uss, "uss_mapped_to_polygons": mapped_uss,
           "uss_not_on_precinct_rows": official_uss - y_uss, "uss_precinct_rows_without_polygon": y_uss - mapped_uss,
           "unmapped_precinct_rows": sorted({f"{c.title()} {p}" for c, p, _ in unmapped}),
           "seats": contests["seats"], "certificate_mismatches": mismatches,
           "counties_under_90pct_on_precinct_rows": sorted([c for c, v in county_out.items() if v["precinct_row_share"] < 0.9])}
    contests["reconciliation"] = rep
    (OUTRES / "contests.json").write_text(json.dumps(contests, separators=(",", ":")) + "\n")
    print(json.dumps(rep, indent=1))
    return rep


# ---------------------------------------------------------------- demographics
VOTER_ZIP = RAW / "ncvoter_Statewide.zip"
VHIS_GENERALS = RAW / "voter" / "vhis_generals.txt"
PL_DIR = RAW / "census"
BAF = {"congress": RAW / "plans/baf/SL 2025-95.csv", "senate": RAW / "plans/baf/SL 2023-146_QC.csv", "house": RAW / "plans/baf/SL 2023-149.csv"}
ELECTION_BITS = {"11/03/2026": 1, "11/05/2024": 2, "11/08/2022": 4}
PARTIES = ["DEM", "REP", "UNA", "LIB", "GRE"]
AGE_BANDS = ["18-24", "25-34", "35-44", "45-64", "65+"]
RACES = ["W", "B", "A", "I", "M", "O", "U"]
ETHS = ["HL", "NL", "UN"]
SEXES = ["F", "M", "U"]
TURNOUT_PARTY = ["DEM", "REP", "UNA", "OTH"]
TURNOUT_RACE = ["White NH", "Black NH", "Hispanic", "Asian NH", "Other/undesignated"]
VOTER_FIELDS = (["reg", "active", "inactive"] + ["party_" + p for p in PARTIES] + ["age_" + a for a in AGE_BANDS] + ["age_u30"]
                + ["race_" + r for r in RACES] + ["eth_" + e for e in ETHS] + ["sex_" + s for s in SEXES]
                + ["univ26", "voted26", "voted24", "dropoff"]
                + ["v26_" + p for p in TURNOUT_PARTY] + ["u26_" + p for p in TURNOUT_PARTY]
                + ["v26_age_" + a for a in AGE_BANDS] + ["u26_age_" + a for a in AGE_BANDS]
                + ["v26_" + r for r in TURNOUT_RACE] + ["u26_" + r for r in TURNOUT_RACE])
CENSUS_FIELDS = ["pop", "pop_hisp", "vap", "vap_hisp", "vap_nh_white", "vap_nh_black", "vap_nh_asian", "vap_nh_aian", "vap_nh_other"]
FI = {f: i for i, f in enumerate(VOTER_FIELDS)}


def age_band(age):
    if age < 25:
        return 0
    if age < 35:
        return 1
    if age < 45:
        return 2
    if age < 65:
        return 3
    return 4


def turnout_race(race, eth):
    if eth == "HL":
        return 2
    return {"W": 0, "B": 1, "A": 3}.get(race, 4)


def dnum(v):
    v = v.strip().lstrip("0")
    return int(v) if v.isdigit() else None


def load_history():
    hist = {}
    with VHIS_GENERALS.open(encoding="utf-8", errors="replace") as f:
        for line in f:
            p = line.rstrip("\r\n").split("\t")
            if len(p) < 11:
                continue
            bit = ELECTION_BITS.get(p[3].strip('"'))
            if bit:
                ncid = p[10].strip('"')
                hist[ncid] = hist.get(ncid, 0) | bit
    return hist


def parse_date(s):
    try:
        m, d, y = s.split("/")
        return int(y) * 10000 + int(m) * 100 + int(d)
    except ValueError:
        return None


def stage_demo():
    OUTDEMO.mkdir(parents=True, exist_ok=True)
    print("loading history…", flush=True)
    hist = load_history()
    print("history voters", len(hist), flush=True)
    n = len(VOTER_FIELDS)
    agg = defaultdict(lambda: [0] * n)  # (level, key) -> counts
    split = defaultdict(Counter)       # (county, precinct) -> Counter of (kind, district)
    status_counts = Counter()
    masked_dates = 0
    with zipfile.ZipFile(VOTER_ZIP) as z, z.open(z.namelist()[0]) as raw:
        f = io.TextIOWrapper(raw, encoding="utf-8", errors="replace")
        header = [h.strip('"') for h in f.readline().rstrip("\r\n").split("\t")]
        ix = {h: i for i, h in enumerate(header)}
        need = ["county_desc", "ncid", "status_cd", "registr_dt", "race_code", "ethnic_code", "party_cd", "gender_code", "age_at_year_end",
                "precinct_abbrv", "cong_dist_abbrv", "nc_senate_abbrv", "nc_house_abbrv"]
        cols = [ix[k] for k in need]
        for line in f:
            p = line.rstrip("\r\n").split("\t")
            if len(p) < len(header):
                continue
            county, ncid, st, rdt, race, eth, party, sex, age, prec, cd, sd, hd = (p[i].strip('"').strip() for i in cols)
            status_counts[st] += 1
            if st not in ("A", "I", "S"):
                continue
            a = int(age) if age.isdigit() else None
            keys = [("state", "NC"), ("county", title(county)), ("precinct", f"{county}|{prec}")]
            cdn, sdn, hdn = dnum(cd), dnum(sd), dnum(hd)
            if cdn: keys.append(("congress", cdn))
            if sdn: keys.append(("senate", sdn))
            if hdn: keys.append(("house", hdn))
            split[(county, prec)].update([("congress", cdn), ("senate", sdn), ("house", hdn)])
            idx = [0, 1 if st in ("A", "S") else 2]
            idx.append(FI["party_" + party] if party in PARTIES else None)
            ab = age_band(a) if a is not None else None
            if ab is not None:
                idx.append(FI["age_" + AGE_BANDS[ab]])
                if a < 30:
                    idx.append(FI["age_u30"])
            idx.append(FI["race_" + (race if race in RACES else "O" if race == "P" else "U")])
            idx.append(FI["eth_" + (eth if eth in ETHS else "UN")])
            idx.append(FI["sex_" + (sex if sex in SEXES else "U")])
            d = parse_date(rdt)
            if d is None:
                masked_dates += 1
            if d is None or d <= 20261103:
                bits = hist.get(ncid, 0)
                tp = TURNOUT_PARTY.index(party) if party in ("DEM", "REP", "UNA") else 3
                tr = turnout_race(race, eth)
                idx += [FI["univ26"], FI["u26_" + TURNOUT_PARTY[tp]], FI["u26_" + TURNOUT_RACE[tr]]]
                if ab is not None:
                    idx.append(FI["u26_age_" + AGE_BANDS[ab]])
                if bits & 1:
                    idx += [FI["voted26"], FI["v26_" + TURNOUT_PARTY[tp]], FI["v26_" + TURNOUT_RACE[tr]]]
                    if ab is not None:
                        idx.append(FI["v26_age_" + AGE_BANDS[ab]])
                if bits & 2:
                    idx.append(FI["voted24"])
                    if not bits & 1:
                        idx.append(FI["dropoff"])
            idx = [i for i in idx if i is not None]
            for k in keys:
                row = agg[k]
                for i in idx:
                    row[i] += 1
    print("statuses", dict(status_counts), flush=True)
    # ---- Census PL 94-171 blocks -> precinct (internal point), districts (NCGA BAFs)
    print("census…", flush=True)
    geo = {}
    with (PL_DIR / "ncgeo2020.pl").open(encoding="latin-1") as f:
        for line in f:
            p = line.split("|")
            if p[2] == "750":
                geo[p[7]] = (p[9], float(p[92]), float(p[93]))
    blocks = {}
    with (PL_DIR / "nc000012020.pl").open(encoding="latin-1") as f1, (PL_DIR / "nc000022020.pl").open(encoding="latin-1") as f2:
        for l1, l2 in zip(f1, f2):
            a, b = l1.rstrip("\n").split("|"), l2.rstrip("\n").split("|")
            g = geo.get(a[4])
            if not g:
                continue
            p2 = a[5 + 71:5 + 71 + 73]   # P2 after 71 P1 cells
            p4 = b[5 + 71:5 + 71 + 73]   # P4 after 71 P3 cells
            v = lambda arr, k: int(arr[k - 1])
            rec = [v(p2, 1), v(p2, 2), v(p4, 1), v(p4, 2), v(p4, 5), v(p4, 6), v(p4, 8), v(p4, 7), v(p4, 9) + v(p4, 10) + v(p4, 11)]
            blocks[g[0]] = (rec, g[1], g[2])
    baf = {}
    for kind, path in BAF.items():
        with path.open(encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                baf.setdefault(r["Block"], {})[kind] = int(r["District"])
    precincts = read_precincts()
    geoms = [p["geom"] for p in precincts]
    tree = STRtree(geoms)
    from shapely.geometry import Point
    cagg = defaultdict(lambda: [0] * len(CENSUS_FIELDS))
    nearest_used = 0
    county_by_fips = {}
    for blk, (rec, lat, lon) in blocks.items():
        pt = Point(lon, lat)
        hit = None
        for j in tree.query(pt, predicate="intersects"):
            hit = precincts[j]
            break
        if hit is None:
            j = tree.nearest(pt)
            hit = precincts[j]
            nearest_used += 1
        keys = [("state", "NC"), ("county", title(hit["county"])), ("precinct", f"{hit['county']}|{hit['code']}")]
        for kind, d in baf.get(blk, {}).items():
            keys.append((kind, d))
        for k in keys:
            row = cagg[k]
            for i, x in enumerate(rec):
                row[i] += x
    # ---- write outputs (aggregates only)
    by_county = defaultdict(dict)
    for (level, key), row in agg.items():
        if level == "precinct":
            county, prec = key.split("|", 1)
            by_county[county][prec] = {"v": row}
    for (level, key), row in cagg.items():
        if level == "precinct":
            county, prec = key.split("|", 1)
            by_county[county].setdefault(prec, {})["c"] = row
    shapes = {}
    for f in OUT26.glob("*.json"):
        d = json.loads(f.read_text())
        if isinstance(d, dict) and isinstance(d.get("precincts"), list) and "county" in d:
            shapes[d["county"].upper()] = {p["id"] for p in d["precincts"]}
    unassigned = {}
    for county, precs in by_county.items():
        out = {}
        for prec, rec in precs.items():
            if prec not in shapes.get(county, set()):
                unassigned[f"{title(county)} {prec or '(blank)'}"] = rec.get("v", [0])[0]
                continue
            sp = split.get((county, prec), Counter())
            dist = {}
            for kind in ("congress", "senate", "house"):
                tot = sum(v for (k, d), v in sp.items() if k == kind and d)
                dist[kind] = sorted([[d, round(v / tot, 3)] for (k, d), v in sp.items() if k == kind and d], key=lambda t: -t[1]) if tot else []
            out[prec] = {"v": rec.get("v"), "c": rec.get("c"), "d": dist}
        (OUTDEMO / f"{slug(county)}.json").write_text(json.dumps({"county": title(county), "precincts": out}, separators=(",", ":")) + "\n")
    summary = {"voter_fields": VOTER_FIELDS, "census_fields": CENSUS_FIELDS, "levels": {}}
    for level in ("state", "county", "congress", "senate", "house"):
        summary["levels"][level] = {str(k): {"v": agg.get((level, k)), "c": cagg.get((level, k))}
                                    for k in sorted({k for (l, k) in list(agg) + list(cagg) if l == level}, key=lambda x: (str(type(x)), x))}
    st = agg[("state", "NC")]
    summary["notes"] = {
        "voter_file": "NCSBE ncvoter_Statewide.zip, file dated 2026-11-29. Counts registrants with status Active or Inactive (status S, temporary, is included if present; none were in this file). Removed and denied records are excluded.",
        "history_file": "NCSBE ncvhis_Statewide.zip, file dated 2026-11-29: November 3, 2026, November 5, 2024, and November 8, 2022 general elections.",
        "turnout_universe": "Current registrants (Nov 29 file) whose registration date is on or before November 3, 2026 (masked dates included). Voters removed from the rolls since the election are not in the current file, so these rates differ slightly from official turnout.",
        "census": "2020 Census P.L. 94-171 (tables P2 and P4). Blocks are assigned to 2026 precincts by block internal point and to districts by the NCGA block assignment files.",
        "age": "Age at the end of 2026 (age_at_year_end in the voter file).",
    }
    summary["report"] = {
        "status_counts": dict(status_counts), "registered_AIS": st[0], "active_AS": st[1], "inactive": st[2],
        "univ26": st[FI["univ26"]], "voted26": st[FI["voted26"]], "turnout26": round(st[FI["voted26"]] / st[FI["univ26"]], 4),
        "voted24_in_univ": st[FI["voted24"]], "dropoff_2024_to_2026": st[FI["dropoff"]], "masked_registration_dates": masked_dates,
        "history_ncids": len(hist), "census_blocks": len(blocks), "blocks_nearest_precinct": nearest_used,
        "census_state_pop": cagg[("state", "NC")][0], "census_state_vap": cagg[("state", "NC")][2],
        "registrants_without_mapped_precinct": unassigned,
    }
    (OUTDEMO / "summary.json").write_text(json.dumps(summary, separators=(",", ":")) + "\n")
    print(json.dumps(summary["report"], indent=1))


if __name__ == "__main__":
    stages = sys.argv[1:] or ["geo", "results", "demo"]
    for s in stages:
        globals()["stage_" + s]()
