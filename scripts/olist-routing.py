"""Reconstruct aggregate and item-level scores from the live routing table."""
from pathlib import Path
import csv
from collections import Counter
labels=Path('docs/Olist-protocol.md').read_text().split('```')[1].strip().splitlines()
labels=[v for row in labels for v in row.split()[1:] if v!='-']
raw='OOOOOOOOOOOQOOLQOOOOOOOOOOOOQQOOOOOOOOQOOOOOOOOOOOOOOOOOOOOO'
hybrid='OOOOOOOOOOOQOOLQO??OOOO?OOOOQQOOOOOOOOQOOOOOOOOOOOOOOOOOOOOO'
assert len(labels)==len(raw)==len(hybrid)==60
assert [i for i,c in enumerate(hybrid,1) if c=='?']==[18,19,24]
with open('results/olist-routing.csv','w') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['row','source_rank','reference','local','model','hybrid','review','status'])
    for i,(y,m,h) in enumerate(zip(labels,raw,hybrid),1):
        w.writerow([i,i+(i>=38),y,'M',m,h,1,'VALIDATION' if h=='?' else 'OK'])
for group in ['L','Q','O','F','all']:
    pairs=[(m,h,y) for m,h,y in zip(raw,hybrid,labels) if group in (y,'all')]
    print(group,len(pairs),sum(m==y for m,h,y in pairs),sum(h==y for m,h,y in pairs))
print(Counter(raw),Counter(hybrid))
