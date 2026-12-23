"""Independent check of the default 8,000-contact strategy on the original CSV.

Run python3 -B scripts/verify-targeting.py hillstrom.csv. Standard Python checks
the analytical estimates. With NumPy installed, a second check resamples the
held-out data 30,000 times. It keeps assignments, quotas and training fixed.
No policy is retrained or selected using a bootstrap replicate.
"""
import argparse
from collections import Counter, defaultdict
import csv
from decimal import Decimal
from fractions import Fraction
import hashlib
from math import isclose, sqrt
from pathlib import Path
from statistics import NormalDist

DIGEST = '27bab8c5d3669f26ec08ebb50a0a78317542f29501156f2e2af6781fab4cd7e2'
ARMS = {'No E-Mail': 'A', 'Mens E-Mail': 'B', 'Womens E-Mail': 'C'}
QUOTA = 8000
Z = NormalDist().inv_cdf(.975)


def split(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Expected the pinned 64,000-row Hillstrom CSV in its original order.')
    with path.open(encoding='utf-8-sig', newline='') as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 64000
    order = sorted(range(len(rows)), key=lambda i:
                   hashlib.sha256(f'ProcessLens-v2.5:{i}'.encode()).digest())
    return [rows[i] for i in order[:32000]], [rows[i] for i in order[32000:]]


def segment(row):
    return row['mens'] + row['womens'], 'near' if int(row['recency']) <= 6 else 'far'


def cells(rows):
    result = defaultdict(list)
    for row in rows:
        result[segment(row), ARMS[row['segment']]].append(row)
    return result


def fit(train):
    totals = Counter(ARMS[r['segment']] for r in train)
    buyers = Counter(ARMS[r['segment']] for r in train if int(r['conversion']))
    rates = {a: Fraction(buyers[a], totals[a]) for a in 'ABC'}
    single = max('BC', key=rates.get)
    smoothed = {}
    for key, rows in cells(train).items():
        conversions = sum(int(r['conversion']) for r in rows)
        smoothed[key] = (conversions + 500 * rates[key[1]]) / (len(rows) + 500)
    segments = set(map(segment, train))
    best = {s: max('BC', key=lambda a: smoothed[s, a]) for s in segments}
    baseline = {s: smoothed[s, 'A'] for s in segments}
    uplift = {s: smoothed[s, best[s]] - baseline[s] for s in segments}
    assert len(segments) == 6 and single == 'B' and set(best.values()) == {'B'}
    return single, best, baseline, uplift


def policies(model, sizes):
    """Only the unlabelled population mix is needed to apply the training rule."""
    single, best, baseline, uplift = model
    assert set(sizes) == set(best) and sum(sizes.values()) == 32000
    random_plan = {(s, single): Fraction(n * QUOTA, 32000) for s, n in sizes.items()}
    plans = {'random': random_plan}
    for name, score in [('propensity', baseline), ('uplift', uplift)]:
        plan = {}
        remaining = QUOTA
        for s in sorted(sizes, key=score.get, reverse=True):
            arm = single if name == 'propensity' else best[s]
            plan[s, arm] = min(sizes[s], remaining)
            remaining -= plan[s, arm]
        plans[name] = plan
    assert plans['uplift'][('11', 'near'), 'B'] == 2248
    assert plans['uplift'][('01', 'far'), 'B'] == 5752
    for plan in plans.values():
        assert sum(plan.values()) == QUOTA
        for (s, arm), count in plan.copy().items():
            plan[s, 'A'] = -count
    return plans


def analytical(groups, plans):
    # Independent sample variances for each cell mean. Subtract policy
    # coefficients first so shared observations cancel in paired contrasts.
    for metric in ['conversion', 'spend']:
        moments = {}
        for key, rows in groups.items():
            values = [int(Decimal(row[metric]) * 100) for row in rows]
            n = len(values)
            mu = Fraction(sum(values), n)
            variance = (sum(x*x for x in values) - n * mu**2) / (n * (n-1))
            moments[key] = mu / 100, variance / 10000
        expected = {
            'conversion': [47.27291605, 71.38650224, 90.42532348, 43.15240743, 19.03882124],
            'spend': [6039.14970310, 8413.33685156, 8569.65918130, 2530.50947820, 156.32232974]
        }[metric]
        contrasts = [('random', 'none'), ('propensity', 'none'), ('uplift', 'none'),
                     ('uplift', 'random'), ('uplift', 'propensity')]
        for (name, ref), target in zip(contrasts, expected):
            d = {k: plans[name].get(k, 0) - plans.get(ref, {}).get(k, 0) for k in groups}
            estimate = float(sum(d[k] * m for k, (m, _) in moments.items()))
            se = sqrt(sum(d[k]**2 * v for k, (_, v) in moments.items()))
            low, high = estimate - Z * se, estimate + Z * se
            assert isclose(estimate, target, abs_tol=1e-7, rel_tol=0)
            if ref == 'random':
                bounds = (8.49167266, 77.81314221) if metric == 'conversion' else (-3030.26674210, 8091.28569850)
                assert max(abs(low - bounds[0]), abs(high - bounds[1])) < 1e-7
            print(f'{metric} {name} vs {ref}: {estimate:.4f} (95% CI {low:.4f}, {high:.4f})')


def bootstrap(groups, plans):
    try:
        import numpy as np
    except ImportError:
        print('NumPy unavailable. Skipping percentile intervals.')
        return
    # Multinomial frequencies over distinct (conversion, spend) pairs are
    # equivalent to sampling individual rows with replacement within each cell.
    # Every policy uses the same draw, preserving covariance across strategies.
    draws = 30000
    rng = np.random.default_rng(20261223)
    estimates = np.zeros((3, draws, 2))
    for key, rows in sorted(groups.items()):
        counts = Counter((int(r['conversion']), float(r['spend'])) for r in rows)
        n = len(rows)
        freq = rng.multinomial(n, np.array(list(counts.values())) / n, size=draws)
        means = freq @ np.array(list(counts)) / n
        for i, name in enumerate(['uplift', 'random', 'propensity']):
            estimates[i] += float(plans[name].get(key, 0)) * means
    print(f'{draws:,} paired draws with fixed training and quotas, NumPy {np.__version__}')
    for name, ref in [('none', 0), ('random', estimates[1]), ('propensity', estimates[2])]:
        lo, hi = np.quantile(estimates[0] - ref, [.025, .975], axis=0)
        print(f'uplift vs {name}: 95% buyers [{lo[0]:.2f}, {hi[0]:.2f}] '
              f'and USD [{lo[1]:.2f}, {hi[1]:.2f}]')
        if name == 'random':
            assert lo[0] > 0 and lo[1] < 0 < hi[1]


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run without -O to enable numerical assertions.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv', type=Path)
    train, test = split(parser.parse_args().csv)
    frozen = policies(fit(train), Counter(map(segment, test)))
    held_out = cells(test)
    analytical(held_out, frozen)
    bootstrap(held_out, frozen)
