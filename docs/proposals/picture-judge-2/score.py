# Prints the tables in ../picture-judge-2.md from pictures.json, targets.json and visibility.json.
# pictures.json: for each model, for each composite "<target>__<facing>", three readings,
# each a list of [fault name, new]. Run: python3 score.py
import json, os
from collections import Counter
here = os.path.dirname(os.path.abspath(__file__))
T = {t['tag']: t for t in json.load(open(os.path.join(here, 'targets.json')))}
P = json.load(open(os.path.join(here, 'pictures.json')))
V = json.load(open(os.path.join(here, 'visibility.json')))['cases']
models = sorted(P)
MODELS = models + ['both']
KINDS = ('faulty', 'fine', 'after')

def names(r, new_only):
    return {n for n, new in r if new or not new_only}

def readings(m, t, new_only):
    """Three readings of a target: each the union of names over its pictures."""
    pics = [p for p in P[m] if p.split('__')[0] == t]
    return [set().union(*(names(P[m][p][i], new_only) for p in pics)) for i in range(3)]

targets = sorted({p.split('__')[0] for p in P[models[0]]}, key=lambda t: (t.split('-')[0], int(t.split('-')[1])))

def flags(m, t, new_only=False):
    if m == 'both':
        return all(flags(x, t, new_only) for x in models)
    return sum(bool(r) for r in readings(m, t, new_only)) >= 2

def pct(a, b):
    return f"{a}/{b} ({round(100 * a / b) if b else 0}%)"

def named(m, pic, new_only):
    c = Counter(n for r in P[m][pic] for n in names(r, new_only))
    return {n for n, k in c.items() if k >= 2}

def strict(new_only):
    s = {}
    for pic in P[models[0]]:
        agreed = set.intersection(*(named(m, pic, new_only) for m in models))
        if agreed: s.setdefault(pic.split('__')[0], set()).update(agreed)
    return s

print('## Coverage')
for k in KINDS:
    ks = [t for t in T if T[t]['kind'] == k]
    miss = sorted(set(ks) - set(targets), key=lambda t: int(t.split('-')[1]))
    print(f'- {k}: {len(ks) - len(miss)} of {len(ks)} judged; no picture: {miss}')

for new_only in (False, True):
    S = strict(new_only)
    print(f"\n## Targets flagged ({'only faults marked new' if new_only else 'any fault'})")
    print('| | ' + ' | '.join(MODELS) + ' | both, strict |\n|---|' + '---|' * (len(MODELS) + 1))
    for k in KINDS:
        ts = [t for t in targets if T[t]['kind'] == k]
        print(f'| {k} | ' + ' | '.join(pct(sum(flags(m, t, new_only) for t in ts), len(ts)) for m in MODELS)
              + f' | {pct(sum(t in S for t in ts), len(ts))} |')
    hit = [t for t in targets if T[t]['kind'] == 'faulty' and t in S]
    print('- strict, faulty: ' + ', '.join(f"{t} {'/'.join(sorted(S[t]))}" for t in hit))
    own = [t for t in hit if T[t]['fault'] in S[t]]
    print(f'- strict, faulty with its own fault named: {own}')
    print('- strict, fine: ' + ', '.join(f"{t} {'/'.join(sorted(S[t]))}" for t in targets if T[t]['kind'] == 'fine' and t in S))
    print('- strict, after: ' + ', '.join(f"{t} {'/'.join(sorted(S[t]))}" for t in targets if T[t]['kind'] == 'after' and t in S))

    pairs = [(f"faulty-{T[t]['case']}", t) for t in targets if T[t]['kind'] == 'after' and f"faulty-{T[t]['case']}" in targets]
    print(f'\n### Pairs: faulty flagged and its after not ({len(pairs)} pairs)')
    for m in MODELS:
        sep = [f for f, a in pairs if flags(m, f, new_only) and not flags(m, a, new_only)]
        print(f'- {m}: {len(sep)} {sep}')
    sep = [f for f, a in pairs if f in S and a not in S]
    print(f'- both, strict: {len(sep)} {sep}')

print('\n## Visibility (faulty targets, by eye) and what the models did')
vis = Counter(v[0] for t, v in V.items() if t in targets)
print('- ' + ', '.join(f'{k} {n}' for k, n in vis.items()))
S = strict(False)
for k in ('visible', 'side-by-side'):
    ts = [t for t, v in V.items() if v[0] == k and t in targets]
    print(f'- {k} {ts}: ' + ', '.join(f'{m} {sum(flags(m, t) for t in ts)}' for m in MODELS) + f', strict {sum(t in S for t in ts)}')
    for t in ts:
        print(f"  - {t} ({T[t]['fault']}): " + '; '.join(f"{m} {[sorted(r) for r in readings(m, t, False)]}" for m in models))

ts = [t for t in targets if T[t]['kind'] == 'faulty']
print('\n## By fault (faulty targets; readings that named any fault / its own fault, of 3 per target)')
print('| fault | targets | ' + ' | '.join(models) + ' |\n|---|---|' + '---|' * len(models))
for f in sorted({T[t]['fault'] for t in ts}):
    fs = [t for t in ts if T[t]['fault'] == f]
    cells = []
    for m in models:
        rs = [r for t in fs for r in readings(m, t, False)]
        cells.append(f"{sum(bool(r) for r in rs)} / {sum(f in r for r in rs)} of {len(rs)}")
    print(f'| {f} | {len(fs)} | ' + ' | '.join(cells) + ' |')

print('\n## Names given on fine targets (all readings; new / not new)')
for m in models:
    c = Counter()
    for p in P[m]:
        if T[p.split('__')[0]]['kind'] == 'fine':
            for r in P[m][p]:
                for n, new in r: c[(n, new)] += 1
    print(f'- {m}: ' + ', '.join(f"{n}{'' if new else ' (not new)'} {k}" for (n, new), k in c.most_common()))

print('\n## Disagreement between the three readings of one picture')
for m in models:
    ps = P[m]
    a = sum(len({bool(r) for r in v}) > 1 for v in ps.values())
    s = sum(len({frozenset(n for n, _ in r) for r in v}) > 1 for v in ps.values())
    print(f'- {m}: fault or none differs on {pct(a, len(ps))} pictures; the set of names differs on {pct(s, len(ps))}')

# The same targets in trial 1 (trial1-results.json: three readings a target, each the names over its pictures).
R1 = json.load(open(os.path.join(here, 'trial1-results.json')))
print('\n## Loose flags on targets judged in both trials')
print('| | ' + ' | '.join(f'{m} trial 1 / trial 2' for m in MODELS) + ' |\n|---|' + '---|' * len(MODELS))
def flags1(m, t):
    if m == 'both':
        return all(flags1(x, t) for x in models)
    return sum(bool(r) for r in R1[t][m]) >= 2
for k in KINDS:
    ts = [t for t in targets if T[t]['kind'] == k and t in R1 and all(R1[t].get(m) for m in models)]
    print(f'| {k} ({len(ts)}) | ' + ' | '.join(f'{sum(flags1(m, t) for t in ts)} / {sum(flags(m, t) for t in ts)}' for m in MODELS) + ' |')
