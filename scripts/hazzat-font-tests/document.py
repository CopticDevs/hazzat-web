import base64
import hashlib
import json
from pathlib import Path

from fontTools.ttLib import TTFont

from propose import margins

here = Path(__file__).resolve().parent
page = (here / "template.html").read_text()


def read(p):
    return json.loads(Path(p).read_text())


r = read("results.json")
assert hashlib.sha256(Path("Candidate.ttf").read_bytes()).hexdigest() == r["sha256"]
data = read(here / "cases.json")
data[2]["groups"] = {
    **read(here / "boundaries.json"),
    "Expected changes": r["modes"][2]["differences"],
    **data[2]["groups"],
}
css = ""
for name, file in [
    ("Old", "baseline/Hazzat_Arabic.ttf"),
    ("New", "Candidate.ttf"),
    ("Latin", "baseline/Hazzat.ttf"),
    ("Naskh", "baseline/NotoNaskhArabic-Regular.ttf"),
]:
    css += (
        "@font-face{font-family:"
        + name
        + ";src:url(data:font/ttf;base64,"
        + base64.b64encode(Path(file).read_bytes()).decode()
        + ') format("truetype");}'
    )
gaps = margins(TTFont("baseline/Hazzat_Arabic.ttf"))
page = (
    page.replace("FONTCSS", css)
    .replace("DATASETS", json.dumps(data, ensure_ascii=False))
    .replace("GAPDATA", json.dumps(gaps, ensure_ascii=False))
)
Path("Spacing.html").write_text(page)
