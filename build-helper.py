"""Regenerates helper.blood from helper.js."""
js = open('helper.js').read()
assert '"#' not in js
open('helper.blood', 'w').write('/// Generated from `helper.js` by `build-helper.py`: the script added to every page.\nnamespace redcell\n\npriv const HELPER: str = r#"' + js + '"#\n')
