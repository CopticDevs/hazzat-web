"""Build an isolated Arabic spacing proof. Original files are read only."""

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables

REG = "منتاخهع"
SHORT = "/،ـأ×÷‘"
TARGET = 210


def margins(f):
    cm = f.getBestCmap()
    assert f["head"].unitsPerEm == 2048
    space = f["hmtx"][cm[32]][0]
    assert cm[32] == cm[160]
    return {ch: space + f["hmtx"][cm[ord(ch)]][1] for ch in REG + SHORT}


def build(src, out):
    assert src.resolve() != out.resolve()
    f = TTFont(src, recalcTimestamp=False)
    cm = f.getBestCmap()
    sp = cm[32]
    gaps = margins(f)
    glyphs = f.getGlyphOrder()[:]
    # Use a terminal variant if the next glyph is a space or the run ends.
    # A composite references the original ink and preserves the right edge.
    rules = [
        "@inside = [" + " ".join(g for g in glyphs if g != sp) + "];",
        "feature calt {",
    ]
    for i, (ch, gap) in enumerate(gaps.items()):
        extra = max(0, TARGET - gap)
        if not extra:
            continue
        name = "endgap" + str(i)
        original = cm[ord(ch)]
        assert name not in glyphs
        pen = TTGlyphPen(f.getGlyphSet())
        pen.addComponent(original, (1, 0, 0, 1, extra, 0))
        f["glyf"][name] = pen.glyph()
        w, left = f["hmtx"][original]
        f["hmtx"][name] = (w + extra, left + extra)
        rules.extend(
            [f"ignore sub {original}' @inside;", f"sub {original}' by {name};"]
        )
    rules.append("} calt;")
    temp = TTFont()
    temp.setGlyphOrder(f.getGlyphOrder())
    addOpenTypeFeaturesFromString(temp, "\n".join(rules), tables=["GSUB"])
    old = f["GSUB"].table
    new = temp["GSUB"].table
    offset = len(old.LookupList.Lookup)

    def rebase(t):
        if isinstance(t, otTables.SubstLookupRecord):
            t.LookupListIndex += offset
        else:
            for sub in t.iterSubTables():
                rebase(sub.value)

    for lookup in new.LookupList.Lookup:
        rebase(lookup)
        old.LookupList.Lookup.append(lookup)
    old.LookupList.LookupCount = len(old.LookupList.Lookup)
    for feat in old.FeatureList.FeatureRecord:
        if feat.FeatureTag == "calt":
            feat.Feature.LookupListIndex.extend(
                offset + x
                for x in new.FeatureList.FeatureRecord[0].Feature.LookupListIndex
            )
            feat.Feature.LookupCount = len(feat.Feature.LookupListIndex)
    f.save(out)


def proof_name(f, name):
    for r in f["name"].names:
        if r.nameID in (1, 3, 4, 6, 16, 18):
            r.string = (name.replace(" ", "") if r.nameID == 6 else name).encode(
                r.getEncoding()
            )
