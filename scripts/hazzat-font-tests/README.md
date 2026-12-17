# Combined Hazzat font checks

Run from the web repository root with Python 3.12. The test uses local files only after installation.

```sh
python3 -m venv /tmp/hazzat-font-venv
/tmp/hazzat-font-venv/bin/python -m pip install -r scripts/hazzat-font-tests/requirements.txt
/tmp/hazzat-font-venv/bin/python -B scripts/hazzat-font-tests/run.py
```

Pass `--apple` on macOS with Swift for 112 Core Text checks, 112 WebKit checks and a navigation test. Pass `--arabic /path/to/HazzatAFont.ttf` to verify a mobile or admin copy against the same build. No fonts are installed. The runner writes only to its report directory, by default `scripts/hazzat-font-tests/out`.

Open `out/Spacing.html` for the side-by-side proof. The document embeds both fonts. Select any of the four modes, page through cases, enter new sequences and export flags before closing. The browser measures widths independently. Compare real app line breaks and lyrics too, especially in Psalm 151.

## Spacing contract

The width of one space is 1,070 units at 2,048 units per em. Five, six and seven regular notes leave 130, −70 and −280 units respectively. Short stacks leave 160, −30 and −240. The six contextual alternates reference the existing outlines and increase advance and left bearing equally, targeting 210 units of clearance after a space. This preserves the right join in RTL. The rule applies at a run end or before a space, including internal spaces. Runs without spaces can still touch lyrics. Contextual alternates must be enabled.

The checked-in release retains its production names. The runner recreates it in `out/Rebuilt.ttf` from the previous Arabic font and requires a byte match. To revise spacing, edit `propose.py`, inspect the rebuilt asset, and review the independent expectations before replacing a shipping font. Use the same bytes for web, Android assets and resources, iOS and admin.

## Frozen references and coverage

The two fixtures are exact copies of src/fonts/Hazzat.ttf and src/fonts/Hazzat_Arabic.ttf at 82adf72, respectively. The runner removes their legacy kerning to reconstruct the pre-spacing fonts from 12d0da0 and the earlier named proof copies. SHA-256 hashes in reference.json pin all inputs. Kerning.csv preserves 194 original entries.

* cases.json retains four guide alphabets, examples, sequences, changed pairs and the vertical note forms. The runner generates every key, ordered pair and triple, plus all 8,000 triples of the 20 vertical forms per language. Some raw permutations are deliberately nonmusical.
* The historical counts are 180,307 English horizontal, 45,656 English vertical, 180,287 Arabic horizontal and 45,634 Arabic vertical. Only 20,094 Arabic horizontal results have expected changes.
* boundaries.json adds 732 tests, of which 362 have expected changes. They cover joined stacks, Psalm 151, ordinary and nonbreaking spaces, bare endings and internal spaces.
* check.py verifies outlines, metrics, glyph clusters, positions and the exact substitution and advance for each permitted change. Keep the original cases when adding examples. Record any intended exception and verify counts independently before changing expectations. Do not auto-accept new baselines.
