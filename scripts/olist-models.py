"""Run on the original Olist archive. Python 3, numpy, sklearn 1.8.0, xgboost-cpu 3.5.0."""
import csv,zipfile,sys,io,json
from collections import defaultdict
from datetime import datetime
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score,brier_score_loss
from xgboost import XGBClassifier
z=zipfile.ZipFile(sys.argv[1])
def read(name):
    return csv.DictReader(io.TextIOWrapper(z.open('olist_'+name+'_dataset.csv'),encoding='utf8',newline=''))
customers={r['customer_id']:r['customer_state'] for r in read('customers')}
sellers={r['seller_id']:r['seller_state'] for r in read('sellers')}
items=defaultdict(list)
for r in read('order_items'):
    items[r['order_id']].append((sellers[r['seller_id']],float(r['price']),float(r['freight_value'])))
states=sorted(set(customers.values()))
cases=[]
for r in read('orders'):
    fields=[r['order_'+k] for k in ('purchase_timestamp','delivered_carrier_date','delivered_customer_date','estimated_delivery_date')]
    if r['order_status']!='delivered' or not all(fields):continue
    start,ship,end,due=map(datetime.fromisoformat,fields)
    left=(due.date()-ship.date()).days
    if not start<=ship<=end or left<0 or ship.year<2018<=end.year:continue
    dest=customers[r['customer_id']]
    products=items[r['order_id']]
    elapsed=(ship-start).total_seconds()/86400
    features=[left,np.log1p(left),np.log1p(elapsed),len(products),any(s!=dest for s,p,f in products),
              np.log1p(sum(p for s,p,f in products)),np.log1p(sum(f for s,p,f in products))]
    features.extend(ship.weekday()==w for w in range(7))
    features.extend(dest==s for s in states)
    features.extend(any(src==s for src,p,f in products) for s in states)
    cases.append((ship,end,features,int(end.date()>due.date())))
cases.sort(key=lambda x:x[0])
t=np.array([s.date().isoformat() for s,e,x,y in cases])
e=np.array([d.date().isoformat() for s,d,x,y in cases])
X=np.array([x for s,d,x,y in cases],dtype=float)
Y=np.array([y for s,d,x,y in cases])
train=e<'2018-01-01'
test=t>='2018-01-01'
fit=e<'2017-10-01'
val=train & (t>='2017-10-01')
assert (train.sum(),test.sum(),Y[test].sum())==(41081,52999,3932)
def score(mask,probs,threshold):
    y=Y[mask]
    days=t[mask]
    used=defaultdict(int)
    hits=0
    for day,p,target in zip(days,probs,y):
        if p>=threshold and used[day]<10:
            used[day]+=1
            hits+=int(target)
    n=sum(used.values())
    return dict(threshold=threshold,alerts=n,hits=hits,falseAlerts=n-hits,misses=int(y.sum())-hits,
                precision=round(hits/max(n,1),5),recall=round(hits/y.sum(),5))
def estimator(model):
    if model=='logistic':return LogisticRegression(max_iter=1500,tol=1e-7)
    return XGBClassifier(n_estimators=160,max_depth=4,learning_rate=.06,min_child_weight=15,random_state=23,n_jobs=2,tree_method='hist')
report={'fit':int(fit.sum()),'validation':int(val.sum()),'train':int(train.sum()),'test':int(test.sum())}
choices=[]
for model in ('logistic','xgb'):
    pred=estimator(model).fit(X[fit],Y[fit]).predict_proba(X[val])[:,1]
    trials=[score(val,pred,p/100) for p in range(3,31)]
    best=max(trials,key=lambda r:(r['hits'],-r['falseAlerts']))
    choices.append((best['hits'],-best['falseAlerts'],model))
    report[model]={'validation':best}
report['selected']=max(choices)[2]
for model in ('logistic','xgb'):
    pred=estimator(model).fit(X[train],Y[train]).predict_proba(X[test])[:,1]
    report[model].update(test=score(test,pred,report[model]['validation']['threshold']),
                         fixed=score(test,pred,.10),brier=round(brier_score_loss(Y[test],pred),6),
                         average_precision=round(average_precision_score(Y[test],pred),5))
out=json.dumps(report,indent=2,default=float)+'\n'
print(out)
Path('results/olist-models.json').write_text(out)
