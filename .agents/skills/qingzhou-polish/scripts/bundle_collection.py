"""Build one offline HTML collection from standalone UTF-8 HTML projects."""

import argparse
from base64 import b64encode
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import tempfile


class AssetCheck(HTMLParser):
    def __init__(self):
        super().__init__()
        self.reference = None
        self.in_style = False

    def inspect(self, value):
        value = (value or '').strip()
        if value and not value.lower().startswith(('#', 'data:', 'blob:', 'about:')):
            self.reference = self.reference or value

    def css(self, value):
        for match in re.finditer(r'''(?:url\(\s*|@import\s+)["']?([^\s'"()]+)''', value, re.I):
            self.inspect(match[1])

    def handle_starttag(self, tag, items):
        attrs = dict(items)
        self.in_style = tag == 'style' or self.in_style
        for key in ('src', 'poster'):
            self.inspect(attrs.get(key))
        if tag in ('image','use') or (tag == 'link' and set((attrs.get('rel') or '').lower().split()) & {'stylesheet','icon','preload','modulepreload'}):
            self.inspect(attrs.get('href') or attrs.get('xlink:href'))
        if tag == 'object':
            self.inspect(attrs.get('data'))
        if attrs.get('srcset'):
            for ref in re.findall(r'(?:^|,\s+)(\S+)', attrs['srcset']):
                self.inspect(ref)
        self.css(attrs.get('style') or '')

    def handle_endtag(self, tag):
        if tag == 'style':
            self.in_style = False

    def handle_data(self, value):
        if self.in_style:
            self.css(value)


def encoded(data):
    return b64encode(data).decode('ascii')


def build(title, items, output, download=None):
    dest = Path(output).resolve()
    if dest.suffix.lower() not in ('.html', '.htm'):
        raise ValueError('Choose an HTML output filename.')
    if not items:
        raise ValueError('Provide at least one project.')
    projects = []
    for group, label, filename in items:
        source = Path(filename).resolve()
        if source == dest:
            raise ValueError('Output must differ from every input project.')
        data = source.read_bytes()
        checker = AssetCheck()
        checker.feed(data.decode('utf-8-sig'))
        checker.close()
        if checker.reference:
            raise ValueError(f'{source.name} refers to {checker.reference[:120]}. Inline this asset before bundling.')
        projects.append({'group':group, 'label':label, 'file':source.name, 'data':encoded(data)})
    asset = None
    if download:
        label, filename = download
        path = Path(filename).resolve()
        if path == dest:
            raise ValueError('The download attachment must differ from the output.')
        asset = {'label':label, 'file':path.name, 'data':encoded(path.read_bytes())}
    payload = json.dumps({'items':projects, 'attachment':asset}, ensure_ascii=False, separators=(',', ':')).replace('<','\\u003c')
    template = (Path(__file__).resolve().parents[1]/'assets'/'collection.html').read_text(encoding='utf-8')
    fields = {'@@QZ_TITLE@@': escape(title), '@@QZ_DATA@@': payload}
    page = re.sub(r'@@QZ_(?:TITLE|DATA)@@', lambda match: fields[match[0]], template)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as handle:
        temp = Path(handle.name)
        handle.write(page.encode('utf-8'))
    try:
        temp.replace(dest)
    finally:
        temp.unlink(missing_ok=True)
    return dest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--title', required=True)
    parser.add_argument('--item', nargs=3, action='append', required=True, metavar=('GROUP','TITLE','HTML'))
    parser.add_argument('--download', nargs=2, metavar=('LABEL','FILE'))
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    try:
        print(build(args.title,args.item,args.output,args.download))
    except (OSError, ValueError) as error:
        parser.exit(1, str(error)+'\n')
