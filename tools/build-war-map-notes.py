#!/usr/bin/env python3
"""Turn each war_map/*/README.md into a small index.html so folder links
like data2026/ work on static hosts (GitHub Pages without Jekyll, Vercel,
python -m http.server). Edit the README, then rerun this script.
"""
from __future__ import annotations
import html
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1] / "war_map"
FOLDERS = ["data2026", "districts", "results2026", "demographics", "data", "committee"]

CSS = """\
:root { font-family: Georgia, "Times New Roman", serif; color: #17324a; background: #f4f7f9; }
* { box-sizing: border-box; }
body { margin: 0; line-height: 1.55; }
header { background: #102a43; color: #fff; border-bottom: 4px solid #b98b4b; }
header .wrap { max-width: 46rem; margin: 0 auto; padding: 16px 24px; }
header a { color: #e9c47c; text-decoration: none; font: 700 .9rem/1.3 ui-sans-serif, system-ui, sans-serif; }
header a:hover { text-decoration: underline; }
main { max-width: 46rem; margin: 0 auto; padding: 28px 24px 64px; }
h1, h2, h3 { font-weight: 700; line-height: 1.2; color: #102a43; }
h1 { font-size: 1.85rem; margin: 0 0 1rem; }
h2 { font-size: 1.3rem; margin: 1.8rem 0 .6rem; }
h3 { font-size: 1.1rem; margin: 1.3rem 0 .4rem; }
p, ul, ol, table { margin: 0 0 1rem; }
ul, ol { padding-left: 1.3rem; }
li { margin: .35rem 0; }
a { color: #155578; }
code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .9em; }
code { background: #e8eef2; padding: .1em .35em; border-radius: 4px; }
pre { background: #fff; border: 1px solid #dbe4e9; border-radius: 8px; padding: 12px 14px; overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font: .95rem/1.4 ui-sans-serif, system-ui, sans-serif; background: #fff; }
th, td { border: 1px solid #d5dee6; padding: .45rem .55rem; text-align: left; vertical-align: top; }
th { background: #e8f0f4; color: #102a43; }
.note { font: .9rem/1.45 ui-sans-serif, system-ui, sans-serif; color: #566879; margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #d7e3e9; }
"""


TOK = "@@MD{}@@"


def stash(parts: list[str], bit: str) -> str:
    parts.append(bit)
    return TOK.format(len(parts) - 1)


def restore(s: str, parts: list[str]) -> str:
    return re.sub(r"@@MD(\d+)@@", lambda m: parts[int(m.group(1))], s)


def inline(s: str) -> str:
    parts: list[str] = []

    def links(m: re.Match) -> str:
        label, url = m.group(1), m.group(2)
        url = rewrite_url(url)
        return stash(parts, f'<a href="{html.escape(url, quote=True)}">{inline_no_links(label)}</a>')

    s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", links, s)
    # Apply emphasis only to the text between link placeholders, so those
    # tokens are not mistaken for this function's own stash list.
    pieces, last = [], 0
    for m in re.finditer(r"@@MD\d+@@", s):
        pieces.append(inline_no_links(s[last:m.start()]))
        pieces.append(m.group(0))
        last = m.end()
    pieces.append(inline_no_links(s[last:]))
    return restore("".join(pieces), parts)


def inline_no_links(s: str) -> str:
    parts: list[str] = []
    s = re.sub(r"`([^`]+)`", lambda m: stash(parts, "<code>" + html.escape(m.group(1)) + "</code>"), s)
    s = re.sub(r"\*\*(.+?)\*\*", lambda m: stash(parts, "<strong>" + restore(html.escape(m.group(1)), parts) + "</strong>"), s)
    s = re.sub(r"(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)", lambda m: stash(parts, "<em>" + restore(html.escape(m.group(1)), parts) + "</em>"), s)
    # Italics via underscore, but not inside identifiers like SBE_PRECINCTS.
    s = re.sub(r"(?<![A-Za-z0-9])_([^_]+)_(?![A-Za-z0-9])", lambda m: stash(parts, "<em>" + restore(html.escape(m.group(1)), parts) + "</em>"), s)
    return restore(html.escape(s), parts)


def rewrite_url(url: str) -> str:
    # Point sibling README links at the folder index page we just built.
    if re.fullmatch(r"(?:\.\./)?[A-Za-z0-9_./-]+/README\.md", url):
        return url[: -len("README.md")]
    return url


def is_table_row(line: str) -> bool:
    return line.startswith("|") and line.endswith("|")


def is_table_sep(line: str) -> bool:
    return bool(re.fullmatch(r"\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?", line))


def cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def md_to_html(src: str) -> tuple[str, str]:
    lines = src.splitlines()
    out: list[str] = []
    title = "Notes"
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("# "):
            title = line[2:].strip()
            out.append(f"<h1>{inline(title)}</h1>")
            i += 1
            continue
        if line.startswith("## "):
            out.append(f"<h2>{inline(line[3:].strip())}</h2>")
            i += 1
            continue
        if line.startswith("### "):
            out.append(f"<h3>{inline(line[4:].strip())}</h3>")
            i += 1
            continue
        if is_table_row(line) and i + 1 < len(lines) and is_table_sep(lines[i + 1]):
            headers = cells(line)
            i += 2
            rows = []
            while i < len(lines) and is_table_row(lines[i]):
                rows.append(cells(lines[i]))
                i += 1
            buf = ["<table><thead><tr>"]
            buf += [f"<th>{inline(c)}</th>" for c in headers]
            buf.append("</tr></thead><tbody>")
            for row in rows:
                buf.append("<tr>")
                buf += [f"<td>{inline(c)}</td>" for c in row]
                buf.append("</tr>")
            buf.append("</tbody></table>")
            out.append("".join(buf))
            continue
        if line.startswith("- ") or line.startswith("* "):
            out.append("<ul>")
            while i < len(lines) and (lines[i].startswith("- ") or lines[i].startswith("* ")):
                out.append(f"<li>{inline(lines[i][2:].strip())}</li>")
                i += 1
            out.append("</ul>")
            continue
        if re.match(r"\d+\. ", line):
            out.append("<ol>")
            while i < len(lines) and re.match(r"\d+\. ", lines[i]):
                out.append(f"<li>{inline(re.sub(r'^\d+\.\s+', '', lines[i]))}</li>")
                i += 1
            out.append("</ol>")
            continue
        if line.startswith("```"):
            i += 1
            block = []
            while i < len(lines) and not lines[i].startswith("```"):
                block.append(lines[i])
                i += 1
            i += 1
            out.append("<pre><code>" + html.escape("\n".join(block)) + "</code></pre>")
            continue
        if not line.strip():
            i += 1
            continue
        para = [line]
        i += 1
        while i < len(lines) and lines[i].strip() and not lines[i].startswith("#") and not lines[i].startswith("- ") and not lines[i].startswith("* ") and not is_table_row(lines[i]) and not re.match(r"\d+\. ", lines[i]):
            para.append(lines[i])
            i += 1
        out.append("<p>" + inline(" ".join(para)) + "</p>")
    return title, "\n".join(out)


def page(title: str, body: str) -> str:
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(title)} · North Carolina War Map</title>
  <style>
{CSS}
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <a href="../">← Back to the War Map</a>
    </div>
  </header>
  <main>
{body}
    <p class="note">These notes are the README for this folder. The markdown source is <a href="README.md">README.md</a>. Regenerated by <code>tools/build-war-map-notes.py</code>.</p>
  </main>
</body>
</html>
"""


def main() -> None:
    for name in FOLDERS:
        readme = ROOT / name / "README.md"
        html_path = ROOT / name / "index.html"
        title, body = md_to_html(readme.read_text())
        html_path.write_text(page(title, body))
        print(f"wrote {html_path.relative_to(ROOT.parent)} ({html_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
