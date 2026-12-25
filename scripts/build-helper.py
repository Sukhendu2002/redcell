"""Regenerates src/helper.blood from src/helper.js."""
from pathlib import Path

src = Path(__file__).resolve().parent.parent / 'src'
js = (src / 'helper.js').read_text()
assert '"#' not in js
(src / 'helper.blood').write_text(
    '/// Generated from `helper.js` by `scripts/build-helper.py`: the script added to every page.\n'
    'namespace redcell\n\npriv const HELPER: str = r#"' + js + '"#\n'
)
