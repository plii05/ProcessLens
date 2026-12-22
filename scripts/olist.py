"""Run from project root with python3 scripts/olist.py /path/to/kaggle.zip."""
import csv, hashlib, io, json, re, subprocess, sys, zipfile
from datetime import datetime
from pathlib import Path
from collections import Counter
z=zipfile.ZipFile(sys.argv[1])
def read(k,sha):
    raw=z.read('olist_'+k+'_dataset.csv')
    assert hashlib.sha256(raw).hexdigest()==sha
    return csv.DictReader(io.TextIOWrapper(io.BytesIO(raw),encoding='utf8',newline=''))
reviews=sorted((r for r in read('order_reviews','012b61c7593e34f51fa614efdf802b9c7056ce6aae5307ddb93236e7cfc797d7') if r['review_score'] in ('1','2') and re.fullmatch(r"[A-Za-zÀ-ÿ ,.!?]{32,120}",r['review_comment_message'])),key=lambda r:hashlib.sha256(r['order_id'].encode()).hexdigest())
labels=Path('docs/Olist-protocol.md').read_text().split('```')[1].strip().splitlines()
labels=[v for row in labels for v in row.split()[1:]]
texts=[r['review_comment_message'].strip() for r,y in zip(reviews,labels) if y!='-']
assert len(texts)==len(set(texts))==60
print(len(reviews),'eligible reviews. SHA256 of trimmed LF joined sample',hashlib.sha256('\n'.join(texts).encode()).hexdigest())
if '--sample' in sys.argv: print('\n'.join(texts))
totals=Counter()
rows=[]
cut=datetime(2018,1,1)
for r in read('orders','8df58ef3d2d7e9944010f7beecd9b75367f5588ec6e3c91cec19ae3345ef9ecf'):
    fields=[r['order_'+k] for k in ('purchase_timestamp','delivered_carrier_date','delivered_customer_date','estimated_delivery_date')]
    if r['order_status']!='delivered' or not all(fields):
        totals['missing_or_not_delivered']+=1
        continue
    start,ship,end,due=map(datetime.fromisoformat,fields)
    left=(due.date()-ship.date()).days
    if not start<=ship<=end:
        totals['out_of_order']+=1
        continue
    if left<0:
        totals['already_late']+=1
        continue
    if ship<cut<=end:
        totals['purged']+=1
        continue
    train=end<cut
    totals['train' if train else 'test']+=1
    rows.append([ship.isoformat(),(ship-start).total_seconds()/3600,left,int(end.date()>due.date()),train])
assert sum(totals.values())==99441
p=subprocess.run(['node','scripts/olist.cjs'],input=json.dumps(sorted(rows,key=lambda x:x[0])),text=True,capture_output=True,check=True)
result=dict(counts=totals,**json.loads(p.stdout))
Path('results/olist.json').write_text(json.dumps(result,indent=2)+'\n')
print(result)
