"""Rebuild historical inputs, test the shipping fonts and write the offline proof."""

import argparse
import hashlib
import shutil
import subprocess
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

from propose import build, proof_name

HERE = Path(__file__).resolve().parent
FONTS = HERE.parents[1] / "src/fonts"


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "--arabic",
        type=Path,
        default=FONTS / "Hazzat_Arabic.ttf",
        help="Candidate Arabic TTF, including a copy from another app",
    )
    cli.add_argument("--output", type=Path, default=HERE / "out")
    cli.add_argument(
        "--apple", action="store_true", help="Also run Core Text and WebKit on macOS"
    )
    args = cli.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(FONTS) or output.is_relative_to(HERE / "fixtures"):
        cli.error("Select a separate report directory")
    base = output / "baseline"
    base.mkdir(parents=True, exist_ok=True)
    for index, name in enumerate(["Hazzat", "Hazzat_Arabic"]):
        src = HERE / "fixtures" / f"Old{index}.ttf"
        shutil.copyfile(src, base / src.name)
        f = TTFont(src, recalcTimestamp=False)
        del f["kern"]
        f.save(base / (name + ".ttf"))
        proof_name(f, "Hazzat Arabic Proof" if index else "Hazzat Proof")
        f.save(base / f"New{index}.ttf")
    shutil.copyfile(
        FONTS / "NotoNaskhArabic-Regular.ttf", base / "NotoNaskhArabic-Regular.ttf"
    )
    candidate = output / "Candidate.ttf"
    if candidate != args.arabic.resolve():
        shutil.copyfile(args.arabic, candidate)
    build(base / "Hazzat_Arabic.ttf", output / "Rebuilt.ttf")
    for script, params in [
        ("check.py", ["--english", str(FONTS / "Hazzat.ttf")]),
        ("document.py", []),
    ]:
        subprocess.run(
            [sys.executable, "-B", str(HERE / script), *params], cwd=output, check=True
        )
    if candidate.read_bytes() != (output / "Rebuilt.ttf").read_bytes():
        raise SystemExit("Candidate differs from the reproducible font build")
    if args.apple:
        for script in ("apple.swift", "webkit.swift"):
            subprocess.run(["swift", str(HERE / script)], cwd=output, check=True)
    print("Verified candidate", hashlib.sha256(candidate.read_bytes()).hexdigest())
    print("Open", output / "Spacing.html")


if __name__ == "__main__":
    main()
