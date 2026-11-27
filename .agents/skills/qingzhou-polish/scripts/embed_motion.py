#!/usr/bin/env python3
"""Inline the two optional Qingzhou animation assets into one offline HTML file."""

import argparse
import os
import stat
import tempfile
from pathlib import Path


def embed(html: str, assets: Path) -> str:
    for marker, filename, tag in [
        ("<!-- QZ:MOTION:CSS -->", "qz-motion.css", "style"),
        ("<!-- QZ:MOTION:JS -->", "qz-motion.js", "script"),
    ]:
        if html.count(marker) != 1:
            raise ValueError(f"Expected exactly one {marker}")
        body = (assets / filename).read_text(encoding="utf-8")
        if f"</{tag}" in body.lower():
            raise ValueError(f"Unsafe closing tag in {filename}")
        html = html.replace(marker, f'<{tag} data-qingzhou-motion="1">\n{body.rstrip()}\n</{tag}>')
    return html


def replace_text(path: Path, html: str) -> None:
    mode = stat.S_IMODE(path.stat().st_mode) & 0o777 if path.exists() else 0o644
    name = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="\n", dir=path.parent, delete=False
        ) as sheet:
            name = sheet.name
            sheet.write(html)
        os.chmod(name, mode)
        os.replace(name, path)
        name = None
    finally:
        if name is not None:
            Path(name).unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path, help="HTML with both QZ MOTION markers")
    parser.add_argument("--output", type=Path, help="Write here instead of changing the input")
    args = parser.parse_args()
    try:
        base = Path(__file__).resolve().parent.parent / "assets"
        source = args.html.read_text(encoding="utf-8-sig")
        output = args.output if args.output else args.html
        replace_text(output, embed(source, base))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
