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
    trained=estimator(model).fit(X[train],Y[train])
    pred=trained.predict_proba(X[test])[:,1]
    report[model].update(test=score(test,pred,report[model]['validation']['threshold']),
                         fixed=score(test,pred,.10),brier=round(brier_score_loss(Y[test],pred),6),
                         average_precision=round(average_precision_score(Y[test],pred),5))
out=json.dumps(report,indent=2,default=float)+'\n'
print(out)
Path('results/olist-models.json').write_text(out)

# Optional local, non-commercial Olist demo export. No identifiers or customer text.
if '--web' in sys.argv:
    import base64, xgboost as xgb
    booster=trained.get_booster()
    raw=json.loads(booster.save_raw(raw_format='json'))
    model=raw['learner']['gradient_booster']['model']
    # The final fit above is XGBoost. Store float32 cut points and child cover fractions.
    def node(tree,i):
        l,r=tree['left_children'][i],tree['right_children'][i]
        v=tree['split_conditions'][i]
        if l<0:return v
        cover=tree['sum_hessian']
        return [tree['split_indices'][i],v,round(cover[l]/(cover[l]+cover[r]),9),node(tree,l),node(tree,r)]
    trees=[node(a,0) for a in model['trees']]
    bias=float(raw['learner']['learner_model_param']['base_score'].strip('[]'))
    groups=[[0,1],[2],[3],[4],[5],[6],list(range(7,14)),list(range(14,41)),list(range(41,68))]
    assert X.shape[1]==68
    shap=booster.predict(xgb.DMatrix(X[test]),pred_contribs=True,approx_contribs=False)
    grouped=np.column_stack([shap[:,g].sum(axis=1) for g in groups])
    assert np.allclose(pred,1/(1+np.exp(-shap.sum(axis=1))),atol=5e-6)
    # One byte per record. Preserve every integer-percent decision threshold.
    packed=(pred.astype(float)*100).astype(np.uint8)+128*Y[test].astype(np.uint8)
    lengths=np.unique(t[test],return_counts=True)[1]
    assert lengths.sum()==52999 and len(lengths)==206
    output=dict(states=states,trees=trees,base=float(np.log(bias/(1-bias))),groups=groups,
                importance=np.abs(grouped).mean(axis=0).round(7).tolist(),
                lengths=lengths.tolist(),sequence=base64.b64encode(packed.tobytes()).decode())
    Path('web/olist-data.js').write_text('// Olist derived data, CC BY-NC-SA 4.0. See docs/Olist-v2.md.\nconst olistData='+json.dumps(output,separators=(',',':'))+'\n')
    if '--check' in sys.argv:
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            import subprocess
            target=Path(tmp)/'verify.bin'
            np.column_stack([X[test],pred,shap]).astype('<f4').tofile(target)
            subprocess.run(['node','tests/check-olist.cjs',str(target)],check=True)
