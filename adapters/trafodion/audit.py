#!/usr/bin/env python3
"""Reproduce native rule probes; only CaseVerifier grants Verified example status."""
import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile


def native_request(request):
    request = copy.deepcopy(request)
    if request['inputMode'] != 'plan':
        return request
    for node in request['plan']['nodes']:
        attrs = node['attributes']
        if node['op'] == 'Values':
            attrs['nativeRows'] = [
                [dict(column, kind='literal', value=value, valueIsNull=value is None)
                 for column, value in zip(attrs['columns'], row)]
                for row in attrs['rows']
            ]

    def annotate(value):
        if isinstance(value, dict):
            if value.get('kind') == 'literal':
                value['valueIsNull'] = value.get('value') is None
            for item in value.values():
                annotate(item)
        elif isinstance(value, list):
            for item in value:
                annotate(item)
    annotate(request['plan'])
    return request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--fixture', help='Optional key from audit-fixtures.json')
    parser.add_argument('--rule', help='Optional exact catalog rule ID')
    args = parser.parse_args()
    project = Path(__file__).resolve().parents[2]
    home = Path(os.environ['OPTILENS_TRAFODION_HOME'])
    manifest = json.loads((home / 'provenance.json').read_text())
    binary = Path(manifest['binary'])
    if hashlib.sha256(binary.read_bytes()).hexdigest() != manifest['binarySha256']:
        raise ValueError('Installed native binary differs from its manifest')
    source = Path(manifest['sourceRoot'])
    catalog = json.loads((project / 'src/main/resources/trafodion-catalog.json').read_text())
    fixtures = json.loads(Path(__file__).with_name('audit-fixtures.json').read_text())
    if args.fixture and args.fixture not in fixtures:
        parser.error('Unknown fixture')
    rules = [r for r in catalog['rules'] if not args.rule or r['id'] == args.rule]
    if not rules:
        parser.error('Unknown rule')
    report = dict(formatVersion=1, provenance=manifest, attempts=[],
                  note='Native probes only. A match is not a verified example; run CaseVerifier.')
    for name, original in fixtures.items():
        if args.fixture and args.fixture != name:
            continue
        for rule in rules:
            request = native_request(original)
            request['rules'] = [rule['id']]
            attempt = dict(fixture=name, rule=rule['id'])
            with tempfile.TemporaryDirectory(prefix='optilens-native-audit-') as folder:
                folder = Path(folder)
                payload = dict(request=request, observedRules=[dict(id=rule['id'], name=rule['title'])])
                (folder / 'input.json').write_text(json.dumps(payload))
                env = dict(os.environ, TRAF_HOME=str(source / 'core/sqf'), TRAF_LITE='1',
                           TRAF_LITE_STORE_DIR=str(folder / 'store'))
                env['LD_LIBRARY_PATH'] = ':'.join([str(source / 'core/sql/lib/linux/64bit/debug'),
                                                 str(source / 'core/sqf/export/lib64d'),
                                                 env.get('LD_LIBRARY_PATH', '')])
                try:
                    process = subprocess.run([str(binary), str(folder / 'input.json'),
                                              str(folder / 'output.json')], cwd=folder,
                                             env=env, capture_output=True, timeout=25, check=True)
                    result = json.loads((folder / 'output.json').read_text())
                    experiment = result.get('experiment', {})
                    attempt.update(error=result.get('error'),
                                   candidates=len(experiment.get('candidates', [])),
                                   events=len(result.get('events', [])),
                                   truncated=bool(result.get('truncated') or experiment.get('truncated')))
                except (subprocess.SubprocessError, OSError, ValueError) as error:
                    attempt['error'] = str(error)
            report['attempts'].append(attempt)
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(json.dumps(report, indent=2) + '\n')
            print(name, rule['id'], attempt.get('error') or 'probe completed', flush=True)


if __name__ == '__main__':
    main()
