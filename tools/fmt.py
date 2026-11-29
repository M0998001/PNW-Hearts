#!/usr/bin/env python3
"""Reformat dialogue JSON compactly: one step per line, choices expanded. Usage: python3 tools/fmt.py data/dialogue/*.json"""
import json, sys
def one(o): return json.dumps(o, ensure_ascii=False)
def fmt_step(st, ind):
    if isinstance(st, dict) and 'choice' in st:
        rest = {k: v for k, v in st.items() if k != 'choice'}
        head = ind + '{ "choice": [\n' + ',\n'.join(ind + '  ' + one(c) for c in st['choice']) + '\n' + ind + ']'
        if rest: head += ', ' + one(rest)[1:-1]
        return head + ' }'
    return ind + one(st)
def fmt_scene(sc):
    meta = {k: v for k, v in sc.items() if k != 'script'}
    out = '    ' + one(meta)[:-1] + ', "script": [\n'
    out += ',\n'.join(fmt_step(s, '      ') for s in sc.get('script', []))
    return out + '\n    ]}'
for path in sys.argv[1:]:
    d = json.load(open(path))
    head = {k: v for k, v in d.items() if k != 'scenes'}
    s = '{\n' + ',\n'.join(f'  {one(k)}: {one(v)}' for k, v in head.items())
    s += ',\n  "scenes": [\n' + ',\n\n'.join(fmt_scene(sc) for sc in d['scenes']) + '\n  ]\n}\n'
    json.loads(s)
    open(path, 'w').write(s)
    print('formatted', path)
