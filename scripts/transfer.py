"""From repo root: python3 -B scripts/transfer.py archive.zip health.csv b.parquet"""
from pathlib import Path
import hashlib,sys,json,subprocess,zipfile
import pandas as pd
import numpy as np
from sklearn.metrics import roc_auc_score,average_precision_score,brier_score_loss
from xgboost import XGBClassifier
from olist_features import features_for
archive,health,city=sys.argv[1:]
for filename,digest in [(health,'918b992dd3e8d4b64d2a727b2c4ea607603d0c58f19484e73f7b78528c6a8673'),(city,'afdb6d7cba51a39b89156485d0a68473b16975d4693c119420794b65010d090b')]:
    assert hashlib.sha256(Path(filename).read_bytes()).hexdigest()==digest
t,e,X,Y,train,test,ids,states=features_for(archive)
assert train.sum()==41081 and test.sum()==52999
def score(x):
    raw=subprocess.check_output(['node','scripts/transfer.cjs'],input=x.astype('<f4').tobytes())
    return np.frombuffer(raw,dtype='<f8')
def refit(x,y,mask,target):
    m=XGBClassifier(n_estimators=160,max_depth=4,learning_rate=.06,min_child_weight=15,
                    random_state=23,n_jobs=2,tree_method='hist')
    return m.fit(x[mask],y[mask]).predict_proba(x[target])[:,1]
def metrics(y,p):
    assert np.isfinite(p).all() and len(y)==len(p)
    n=len(y);a=p>=.14;hits=int(y[a].sum())
    return dict(n=n,late=int(y.sum()),rate=y.mean(),mean_score=p.mean(),auc=roc_auc_score(y,p),
                ap=average_precision_score(y,p),brier=brier_score_loss(y,p),
                alerts=int(a.sum()),hits=hits,precision=hits/int(a.sum()) if a.any() else None,recall=hits/y.sum())
# Weekly paired bootstrap conditional on the fitted models. Keep ties at half credit.
def bootstrap(y,date,models):
    _,week=np.unique(np.asarray(date,dtype='datetime64[D]').astype(int)//7,return_inverse=True)
    n=week.max()+1
    mult=np.random.default_rng(72).multinomial(n,np.ones(n)/n,size=500)
    draws={}
    for name,p in models.items():
        _,rank=np.unique(p,return_inverse=True)
        vals=[]
        for m in mult:
            weight=m[week]
            pos=np.bincount(rank,weight*y)
            neg=np.bincount(rank,weight*(1-y))
            if pos.sum()*neg.sum()==0:vals.append(np.nan);continue
            vals.append(np.sum(pos*(np.cumsum(neg)-.5*neg))/(neg.sum()*pos.sum()))
        draws[name]=np.array(vals)
    keys=list(draws)
    draws['difference']=draws[keys[-1]]-draws[keys[0]]
    return {k:np.nanquantile(v,[.025,.975]).tolist() for k,v in draws.items()}
# Olist test orders and a stricter supervised holdout per product category.
with zipfile.ZipFile(archive) as z:
    prod=pd.read_csv(z.open('olist_products_dataset.csv'),usecols=['product_id','product_category_name'])
    items=pd.read_csv(z.open('olist_order_items_dataset.csv'),usecols=['order_id','product_id']).merge(prod,on='product_id',how='left')
cat=items.fillna('unknown').groupby('order_id').product_category_name.agg(frozenset).reindex(ids)
assert cat.notna().all()
pred=score(X)
assert abs(brier_score_loss(Y[test],pred[test])-.063972)<1e-6
out={'reference':metrics(Y[test],pred[test]),'sectors':{},'external':{}}
for category in ['beleza_saude','automotivo','moveis_decoracao','esporte_lazer']:
    fit=train & np.array([category not in c for c in cat])
    target=test & np.array([c=={category} for c in cat])
    scores={'deployed':pred[target],'held_out':refit(X,Y,fit,target)}
    y=Y[target]
    out['sectors'][category]=dict(train=int(fit.sum()),**{k:metrics(y,v) for k,v in scores.items()},aucCI=bootstrap(y,t[target],scores))
    print(category,out['sectors'][category],flush=True)
def external(key,df,cut,categories,clock):
    df=df.dropna(subset=['start','due','end']).copy()
    df=df.loc[(df.start<=df.due)&(df.start<=df.end)].copy()
    fit=(df.due<pd.Timestamp(cut)).to_numpy()
    target=(df.start>=pd.Timestamp(cut)).to_numpy()
    assert not (fit&target).any()
    left=(df.due.dt.normalize()-df.start.dt.normalize()).dt.days.to_numpy()
    w=df.start.dt.weekday.to_numpy()
    y=(df.end>df.due).astype(int).to_numpy()
    if key=='boston311':
        assert np.array_equal(df.on_time.to_numpy()[target],np.where(y[target],'OVERDUE','ONTIME'))
    # Only days left and day of week are shared. Average across source training backgrounds.
    pairs,index=np.unique(np.column_stack([left[target],w[target]]),axis=0,return_inverse=True)
    def frozen(seed):
        bg=np.random.default_rng(seed).choice(X[train],size=128,replace=False)
        blocks=np.tile(bg,(len(pairs),1))
        blocks[:,0]=pairs[:,0].repeat(len(bg))
        blocks[:,1]=np.log1p(blocks[:,0])
        blocks[:,7:14]=np.eye(7)[pairs[:,1]].repeat(len(bg),axis=0)
        return score(blocks).reshape(len(pairs),len(bg)).mean(1)[index]
    shared=np.column_stack([left,np.log1p(left),np.eye(7)[w]])
    inputs=[shared]
    for c in categories:
        col=df[c].fillna('unknown')
        levels=col[fit].value_counts()
        inputs.append(pd.get_dummies(pd.Categorical(col,categories=levels[levels>=10].index)).to_numpy(float))
    if clock:inputs.append(np.column_stack([df.start.dt.hour,(df.due-df.start).dt.total_seconds()/3600]))
    adapted=refit(np.column_stack(inputs),y,fit,target)
    preds=dict(frozen=frozen(23),alternate=frozen(91),shared=refit(shared,y,fit,target),adapted=adapted)
    result=dict(cut=cut,train=int(fit.sum()),purged=int((~fit&~target).sum()),train_rate=y[fit].mean(),
                past_mean_brier=brier_score_loss(y[target],np.full(target.sum(),y[fit].mean())),
                outside_days=float(np.mean(left[target]>X[train,0].max())),**{k:metrics(y[target],p) for k,p in preds.items()},
                aucCI=bootstrap(y[target],df.start[target],{'frozen':preds['frozen'],'adapted':adapted}))
    result['day_bands']={}
    for lo,hi in [(0,1),(2,7),(8,30),(31,np.inf)]:
        ix=(left[target]>=lo)&(left[target]<=hi)
        if ix.any():
            result['day_bands'][str(lo)]=dict(n=int(ix.sum()),rate=y[target][ix].mean(),
                                              projected_score=preds['frozen'][ix].mean())
    out['external'][key]=result
    print(key,result,flush=True)
sc=pd.read_csv(health).rename(columns={'PO Sent to Vendor Date':'start','Scheduled Delivery Date':'due','Delivered to Client Date':'end'})
for col,fmt in zip(['start','due','end'],['%m/%d/%y','%d-%b-%y','%d-%b-%y']):
    sc[col]=pd.to_datetime(sc[col],format=fmt,errors='coerce')
fields=['start','due','end','Country','Product Group','Vendor']
g=sc.groupby('ASN/DN #')
sc=g[fields].first().loc[g[fields[:3]].nunique(dropna=False).eq(1).all(axis=1)]
external('scms',sc,'2014-01-01',fields[3:],False)
b=pd.read_parquet(city,columns=['open_dt','sla_target_dt','closed_dt','subject','reason','source','on_time'])
b.columns=['start','due','end','subject','reason','source','on_time']
external('boston311',b,'2019-09-01',['subject','reason','source'],True)
Path('results/transfer.json').write_text(json.dumps(out,indent=2,allow_nan=False,default=float)+'\n')
