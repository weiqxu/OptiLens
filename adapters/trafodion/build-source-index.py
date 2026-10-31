#!/usr/bin/env python3
"""Bundle fixed-version native rule sources for browsing without a native runtime."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('source_root', type=Path)
parser.add_argument('--output', type=Path)
args = parser.parse_args()
project = Path(__file__).resolve().parents[2]
catalog = json.loads((project / 'src/main/resources/trafodion-catalog.json').read_text())
commit = catalog['commit']
output = args.output or project / 'src/main/resources/rule-browser/trafodion-sources.zip'

def read(path):
    return subprocess.check_output(['git', 'show', f'{commit}:{path}'], cwd=args.source_root)

paths = sorted(set(catalog['sources']) | {
    'core/sql/optimizer/ImplRule.h', 'core/sql/optimizer/TransRule.h',
    'core/sql/optimizer/Rule.h', 'core/sql/optimizer/Rule.cpp',
})
entries = {}
index = []
for path in paths:
    content = read(path)
    checksum = hashlib.sha256(content).hexdigest()
    if path in catalog['sources'] and catalog['sources'][path] != checksum:
        raise SystemExit(f'Pinned source checksum mismatch: {path}')
    id = 'trafodion-' + hashlib.sha256(path.encode()).hexdigest()[:20]
    index.append(dict(id=id, database='trafodion', version=catalog['version'], commit=commit,
                      path=path, sha256=checksum,
                      url=f'https://github.com/weiqxu/Trafodion-Lite/blob/{commit}/{path}',
                      className=Path(path).stem, relatedPaths=[]))
    entries[f'files/{id}{Path(path).suffix}'] = content
entries['index.json'] = (json.dumps(index, indent=2) + '\n').encode()
for name in ('licenses/Apache', 'NOTICE'):
    entries[name] = read(name)
output.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for name, content in sorted(entries.items()):
        info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        archive.writestr(info, content)
print(f'Bundled {len(index)} source files from {commit}: {output}')
