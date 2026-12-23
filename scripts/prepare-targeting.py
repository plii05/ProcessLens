"""Rebuild the aggregate retail replay from a pinned, user-supplied CSV.

Usage: python3 scripts/prepare-targeting.py /path/to/hillstrom.csv [--check]
No customer rows, indices, or contact data are written to the application.
"""
import argparse
import csv
import hashlib
import io
import json
from decimal import Decimal
from pathlib import Path

SOURCE = ('https://raw.githubusercontent.com/W-Tran/uplift-modelling/'
          '0b9b1787a33a0f67bd66dda6910b08fa67c1564d/data/hillstrom/'
          'Kevin_Hillstrom_MineThatData_E-MailAnalytics_DataMiningChallenge_2008.03.20.csv')
DIGEST = '27bab8c5d3669f26ec08ebb50a0a78317542f29501156f2e2af6781fab4cd7e2'
ARMS = ['No E-Mail', 'Mens E-Mail', 'Womens E-Mail']
OUTPUT = Path(__file__).resolve().parents[1] / 'web' / 'targeting-data.js'


def aggregate(source):
    raw = source.read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise ValueError('Unexpected input or row order. Use the pinned source in docs/Targeting.md.')
    rows = list(csv.DictReader(io.StringIO(raw.decode('utf8'))))
    if len(rows) != 64000:
        raise ValueError('Expected 64,000 records')
    ordered = sorted(range(len(rows)), key=lambda i: hashlib.sha256(
        f'ProcessLens-v2.5:{i}'.encode('ascii')).digest())
    groups = {}
    for j, idx in enumerate(ordered):
        row = rows[idx]
        # Only pre-assignment purchase history is used for stratification.
        key = row['mens'] + row['womens'] + ('R' if int(row['recency']) <= 6 else 'L')
        arm = ARMS.index(row['segment'])
        split = 'train' if j < 32000 else 'test'
        group = groups.setdefault(key, {'train': [[0, 0] for _ in ARMS],
                                        'test': [[0, 0, 0, 0] for _ in ARMS]})
        stats = group[split][arm]
        stats[0] += 1
        stats[1] += int(row['conversion'])
        amount = Decimal(row['spend']) * 100
        if amount != int(amount):
            raise ValueError('Unexpected fraction of a cent')
        if split == 'test':
            stats[2] += int(amount)
            stats[3] += int(amount) ** 2
    return {'source': SOURCE, 'sha256': DIGEST, 'groups': dict(sorted(groups.items())),
            'split': 'SHA-256(ProcessLens-v2.5:<zero-based row>), first half train'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = aggregate(args.source)
    payload = ('// Aggregate counts and held-out spend moments. See scripts/prepare-targeting.py.\n'
               'const TargetingData=' + json.dumps(data, indent=1) +
               '\nif(typeof module!==\'undefined\')module.exports=TargetingData\n')
    if args.check:
        if OUTPUT.read_text(encoding='utf8') != payload:
            raise ValueError('Replay differs from the checked-in aggregates')
    else:
        OUTPUT.write_text(payload, encoding='utf8')
    print('OK · 64,000 records ·', len(data['groups']), 'strata · aggregate data only')
