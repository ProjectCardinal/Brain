"""Run after the Paper test fixture export. Usage: python verify.py ENGINE PAPER_TAPE."""
from pathlib import Path
import json
import subprocess
import sys
import tempfile

engine = Path(sys.argv[1]).resolve()
fixture = Path(sys.argv[2]).resolve()
demo = Path(__file__).resolve().parent / 'examples' / 'encounter.json'


def run(*args, valid=True):
    result = subprocess.run([engine, *args], capture_output=True, check=False)
    if (result.returncode == 0) != valid:
        raise RuntimeError(f"unexpected exit code at {args[0]}: {result.returncode}")
    return result.stdout


with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    print(run('check', fixture).decode().strip())
    f0 = json.loads(run('frame', fixture, '0'))
    f1 = json.loads(run('frame', fixture, '1'))
    assert f0['actions'][0]['kind'] == 'hit'
    assert f0['actions'][0]['target'] == 1
    assert f0['players'][1]['hp'] == 2000
    assert f1['players'][1]['hp'] == 1650
    print('PASS Kotlin sample -> Rust, P2 health 20.00 -> 16.50')
    run('frame', fixture, '2', valid=False)
    print('PASS out-of-range tick rejected')
    print(run('check', demo).decode().strip())
    timeline = root / 'timeline.json'
    timeline.write_bytes(run('json', demo))
    assert run('json', timeline) == timeline.read_bytes()
    print('PASS re-imported expanded timeline is byte-identical')
    html = root / 'sample.html'
    run('html', demo, html)
    original = html.read_bytes()
    assert b'__CARDINAL_DATA__' not in original
    run('html', fixture, html, valid=False)
    assert html.read_bytes() == original
    print('PASS standalone viewer generated and existing output preserved')
    invalid = json.loads(demo.read_bytes())
    invalid['actions'][1]['detail'] = '</script>'
    timeline.write_text(json.dumps(invalid),encoding='utf8')
    run('html', timeline, root / 'unsafe.html', valid=False)
    assert not (root / 'unsafe.html').exists()
    print('PASS invalid label refused before output creation')
