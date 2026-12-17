"""Compare shaped runs against pinned baselines prepared by run.py."""

import argparse
import csv
import hashlib
import itertools
import json
from pathlib import Path

import uharfbuzz as hb
from fontTools.ttLib import TTFont

from propose import REG, SHORT, TARGET, margins

if not __debug__:
    raise RuntimeError("Run without -O to enable checks")
parser = argparse.ArgumentParser()
parser.add_argument("--arabic", type=Path, default=Path("Candidate.ttf"))
parser.add_argument("--english", type=Path, default=Path("baseline/Hazzat.ttf"))
args = parser.parse_args()
here = Path(__file__).resolve().parent
data = json.loads((here / "cases.json").read_text())
base = Path("baseline")
for name, expected in json.loads((here / "reference.json").read_text()).items():
    assert hashlib.sha256((base / name).read_bytes()).hexdigest() == expected, name


def font(p):
    return hb.Font(hb.Face(p.read_bytes()))


def shape(f, t, k=True):
    b = hb.Buffer()
    b.add_str(t)
    b.direction = "rtl" if ar else "ltr"
    b.script = "Arab" if ar else "Latn"
    hb.shape(f, b, {"kern": k})
    return [
        (i.codepoint, j.x_advance, j.x_offset, j.y_offset, j.y_advance, i.cluster)
        for i, j in zip(b.glyph_infos, b.glyph_positions)
    ]


def prod(seq, n):
    return map("".join, itertools.product(seq, repeat=n))


def cases(d):
    for length in (1, 2, 3):
        yield from prod(d["alpha"], length)
    yield from dict.fromkeys(
        t for k, g in d["groups"].items() if k != "Changed pairs" for t in g
    )
    if d["v"]:
        yield from prod(d["tokens"], 3)


def verify(t):
    old = shape(legacy, t, False)
    a, b = shape(current, t), shape(proof, t)
    assert old and old == shape(previous, t) == shape(previous, t, False), ("legacy", t)
    assert a == shape(current, t, False) and b == shape(proof, t, False), ("kerning", t)
    assert a == old, ("baseline", t, a, old)
    assert all(i[0] for i in a + b), ("missing glyph", t)
    assert len(a) == len(b)
    diff = False
    for j, (before, after) in enumerate(zip(a, b)):
        target = (
            variants.get(before[0])
            if ar and (not j or a[j - 1][0] == spaceID)
            else None
        )
        if target:
            new_id, pad = target
            assert after == (new_id, before[1] + pad, *before[2:]), (t, a, b)
            diff = True
        else:
            assert before == after, (t, a, b)
    if diff:
        changed.append(t)
    if len(t) <= 2 and t in d["groups"]["Changed pairs"]:
        assert shape(legacy, t) != old, t


def load(p):
    return TTFont(p, recalcTimestamp=False)


arab = load(base / "Hazzat_Arabic.ttf")
gaps = margins(arab)
extra = {k: max(0, TARGET - v) for k, v in gaps.items()}
assert extra == dict(
    zip(REG + SHORT, [0, 0, 0, 0, 80, 280, 490, 0, 0, 0, 0, 50, 240, 450])
)
report = []
with (here / "Kerning.csv").open(encoding="utf-8-sig") as stream:
    ledger = list(csv.reader(stream))[1:]
for ar in range(2):
    p = base / ("Hazzat_Arabic.ttf" if ar else "Hazzat.ttf")
    q = args.arabic if ar else args.english
    a, b = load(p), load(q)
    assert a.getBestCmap() == b.getBestCmap() and len(a.getGlyphOrder()) <= len(
        b.getGlyphOrder()
    )
    assert "kern" not in b and "GPOS" not in b
    for g in a.getGlyphOrder():
        assert a["hmtx"][g] == b["hmtx"][g] and a["glyf"][g].compile(a["glyf"]) == b[
            "glyf"
        ][g].compile(b["glyf"]), g
    spaceID = a.getGlyphID(a.getBestCmap()[32])
    variants = {}
    if ar:
        for ch, pad in extra.items():
            if pad:
                g = a.getBestCmap()[ord(ch)]
                name = "endgap" + str((REG + SHORT).index(ch))
                assert b["glyf"][name].getComponentNames(b["glyf"]) == [g]
                assert b["glyf"][name].components[0].getComponentInfo() == (
                    g,
                    (1, 0, 0, 1, pad, 0),
                )
                variants[a.getGlyphID(g)] = (b.getGlyphID(name), pad)
    hist = base / f"Old{ar}.ttf"
    assert load(hist)["kern"].kernTables[0].kernTable == {
        (r[1], r[2]): int(r[5]) for r in ledger if r[0] == p.stem
    }
    legacy, previous, current, proof = map(font, [hist, base / f"New{ar}.ttf", p, q])
    for d in data[ar * 2 : ar * 2 + 2]:
        changed = []
        n = 0
        for t in cases(d):
            verify(t)
            n += 1
        assert n == d["n"]
        for t in d["groups"]["Changed pairs"]:
            verify(t)
        report.append({"tests": n, "changes": len(changed), "differences": changed})
        print(ar, d["v"], n, len(changed), flush=True)
ar = 1
samples = json.loads((here / "boundaries.json").read_text())
count = 0
changed = []
for name, group in samples.items():
    for text in group:
        verify(text)
        count += 1
        if text[-1] in " \xa0" and text[-2] in extra:
            pos = shape(proof, text)
            e = proof.get_glyph_extents(pos[1][0])
            assert pos[0][1] + e.x_bearing >= TARGET, text
assert [r["changes"] for r in report] == [0, 0, 20094, 0]
assert count == 732 and len(changed) == 362
summary = {
    "modes": report,
    "extra": count,
    "extraChanged": len(changed),
    "sha256": hashlib.sha256(args.arabic.read_bytes()).hexdigest(),
}
print("Boundary checks", count, "expected changes", len(changed))
Path("results.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1))
