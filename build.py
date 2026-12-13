"""Assemble the static page; no package installation or deployment involved."""
from pathlib import Path
from hashlib import sha256

root = Path(__file__).resolve().parent
template = (root / "index.template.html").read_text()
cards = (root / "cases.html").read_text()
expert_case = (root / "case-expert.fragment.html").read_text()
rent_case = (root / "case-rent.fragment.html").read_text()
assert template.count("<!-- CASES -->") == 1
assert template.count("<!-- CASE_EXPERT -->") == 1
assert template.count("<!-- CASE_RENT -->") == 1
page = template.replace("<!-- CASES -->", cards).replace("<!-- CASE_EXPERT -->", expert_case)
page = page.replace("<!-- CASE_RENT -->", rent_case)
# Keep the case markup, presentation and interactions on matching revisions.
for attribute, asset in (("href", "fonts.css"), ("href", "styles.css"), ("href", "case-expert.css"), ("src", "main.js"), ("src", "case-expert.js"), ("href", "case-media-viewer.css"), ("src", "case-media-viewer.js"), ("href", "case-rent.css"), ("src", "case-rent.js")):
    version = sha256((root / asset).read_bytes()).hexdigest()[:12]
    page = page.replace(f'{attribute}="{asset}"', f'{attribute}="{asset}?v={version}"')
(root / "index.html").write_text(page)
print("Built index.html")
