"""Rebuild browser models and score replays. Run from repository root.
python3 -B scripts/industry.py archive.zip health.csv b.parquet [--check]
"""
from pathlib import Path
import base64, hashlib, subprocess, sys, json, tempfile
import numpy as np
import pandas as pd
from scipy.special import logit
from scipy.stats import ks_2samp
from sklearn.linear_model import LogisticRegression
from sklearn.isotonic import IsotonicRegression
from sklearn.metrics import roc_auc_score, average_precision_score, brier_score_loss
import xgboost as xgb
from olist_features import features_for

archive, health, city = sys.argv[1:4]
for path, sha in [(health,'918b992dd3e8d4b64d2a727b2c4ea607603d0c58f19484e73f7b78528c6a8673'),
                  (city,'afdb6d7cba51a39b89156485d0a68473b16975d4693c119420794b65010d090b')]:
    assert hashlib.sha256(Path(path).read_bytes()).hexdigest()==sha

def pack(p,y,date):
    # Keep within-day ordering and labels, not IDs, original times or free text.
    lengths=np.unique(date,return_counts=True)[1].tolist()
    seq=np.column_stack([np.floor(a*100) for a in p.values()]).astype(np.uint8)
    seq[:,0] |= (y.astype(np.uint8)<<7)
    return dict(sequence=base64.b64encode(seq.tobytes()).decode(), lengths=lengths)

def bins(p):
    return np.minimum((p*10).astype(int),9)

def metrics(y,p):
    reliability=[]
    for k in range(10):
        keep=bins(p)==k
        if keep.any():
            reliability.append([k,int(keep.sum()),float(p[keep].mean()),float(y[keep].mean())])
    return dict(auc=roc_auc_score(y,p),ap=average_precision_score(y,p),brier=brier_score_loss(y,p),
                mean=float(p.mean()),bins=reliability,ece=sum(n*abs(a-b) for _,n,a,b in reliability)/len(y))

def uncertainty(y, raw, choice, dates):
    # Resample complete start days. Reuse the raw ranking and combine ties exactly.
    _,day=np.unique(dates,return_inverse=True)
    _,rank=np.unique(raw,return_inverse=True)
    delta=(choice-y)**2-(raw-y)**2
    rng=np.random.default_rng(23)
    k=int(day.max())+1
    loss=np.bincount(day,weights=delta)
    counts=np.bincount(day)
    aucs,changes=[],[]
    pos=y==1
    for _ in range(1000):
        w=np.bincount(rng.integers(k,size=k),minlength=k)
        changes.append((w@loss)/(w@counts))
        weight=w[day]
        a=np.bincount(rank[pos],weights=weight[pos],minlength=rank.max()+1)
        b=np.bincount(rank[~pos],weights=weight[~pos],minlength=len(a))
        if a.sum() and b.sum():
            aucs.append((a@(np.cumsum(b)-b*.5))/(a.sum()*b.sum()))
    return dict(dayCount=k,replicates=1000,validAuc=len(aucs),
                rawAuc95=np.quantile(aucs,[.025,.975]).tolist(),
                brierDelta95=np.quantile(changes,[.025,.975]).tolist())

def drift(a,b):
    x,y=[np.bincount(bins(p),minlength=10) for p in (a,b)]
    v,w=[(n+.5)/(n.sum()+5) for n in (x,y)]
    return dict(reference=x.tolist(),current=y.tolist(),psi=float(np.sum((v-w)*np.log(v/w))),
                ks=float(ks_2samp(a,b,method='asymp').statistic))

def export_booster(trained):
    raw=json.loads(trained.get_booster().save_raw(raw_format='json'))['learner']
    def walk(tree,i):
        l,r=tree['left_children'][i],tree['right_children'][i]
        v=tree['split_conditions'][i]
        if l<0:return v
        h=tree['sum_hessian']
        return [tree['split_indices'][i],v,round(h[l]/(h[l]+h[r]),9),walk(tree,l),walk(tree,r)]
    return dict(base=float(logit(float(raw['learner_model_param']['base_score'].strip('[]')))),
                trees=[walk(t,0) for t in raw['gradient_booster']['model']['trees']])

def load_external(key):
    if key=='scms':
        data=pd.read_csv(health).rename(columns={'PO Sent to Vendor Date':'start','Scheduled Delivery Date':'due',
            'Delivered to Client Date':'end','Country':'country','Vendor':'vendor','Product Group':'product'})
        for c,fmt in zip(['start','due','end'],['%m/%d/%y','%d-%b-%y','%d-%b-%y']):
            data[c]=pd.to_datetime(data[c],format=fmt,errors='coerce')
        g=data.groupby('ASN/DN #')
        cats=['country','product','vendor']
        cols=['start','due','end',*cats]
        df=g[cols].first().loc[g[cols].nunique(dropna=False).eq(1).all(axis=1)]
    else:
        cats=['subject','reason','source']
        df=pd.read_parquet(city,columns=['open_dt','sla_target_dt','closed_dt',*cats,'on_time'])
        df.columns=['start','due','end',*cats,'on_time']
    df=df.dropna(subset=['start','due','end'])
    df=df[(df.start<=df.end)&(df.start<=df.due)].sort_values('start',kind='stable')
    return df,cats

def make(key,cuts):
    a,b,c=cuts
    model=dict(id=key,cuts=cuts)
    if key=='olist':
        t,e,X,Y,train,_,ids,states=features_for(archive)
        due=(t.astype('datetime64[D]')+X[:,0].astype('timedelta64[D]')).astype(str)
        pred=np.frombuffer(subprocess.check_output(['node','scripts/transfer.cjs'],input=X.astype('<f4').tobytes()),dtype='<f8')
        native=pred
        model['support']=[int(X[train,0].min()),int(X[train,0].max())]
        assert abs(brier_score_loss(Y[~train],pred[~train])-.063972)<1e-6
    else:
        df,cats=load_external(key)
        t=df.start.dt.strftime('%Y-%m-%d').to_numpy()
        due=df.due.dt.strftime('%Y-%m-%d').to_numpy()
        train=due<a
        left=(df.due.dt.normalize()-df.start.dt.normalize()).dt.days.to_numpy()
        X=[left[:,None],np.log1p(left[:,None]),np.eye(7)[df.start.dt.weekday]]
        Y=(df.end>df.due).astype(int).to_numpy()
        if key=='boston311':assert np.array_equal(df.on_time.to_numpy()[t>=c],np.where(Y[t>=c],'OVERDUE','ONTIME'))
        groups=[[0,1],list(range(2,9))]
        categories={}
        i=9
        for col in cats:
            freq=df[col][train].value_counts()
            choices=sorted(freq[freq>=10].index.tolist())
            categories[col]=choices
            X.append(pd.get_dummies(pd.Categorical(df[col],categories=choices)).to_numpy(float))
            groups.append(list(range(i,i+len(choices))))
            i+=len(choices)
        if key=='boston311':
            X.extend([df.start.dt.hour.to_numpy()[:,None],(df.due-df.start).dt.total_seconds().to_numpy()[:,None]/3600])
            groups.extend([[i],[i+1]])
        X=np.column_stack(X)
        fitted=xgb.XGBClassifier(n_estimators=160,max_depth=4,learning_rate=.06,min_child_weight=15,
                                 random_state=23,n_jobs=2,tree_method='hist').fit(X[train],Y[train])
        native=fitted.predict_proba(X)[:,1].astype(float)
        model.update(export_booster(fitted),groups=groups,categories=categories)
        # Fit the maps to the exact scores shipped, avoiding float32 tie differences.
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/'model.json'
            path.write_text(json.dumps(model))
            pred=np.frombuffer(subprocess.check_output(['node','scripts/score-industry.cjs',str(path)],
                               input=X.astype('<f4').tobytes()),dtype='<f8')
        assert np.max(abs(native-pred))<5e-6
        model['support']=[int(left[train].min()),int(left[train].max())]
        # Examples are synthetic combinations of popular categories; no source rows are exported.
        combos=df[train].groupby(cats).size().sort_values(ascending=False)
        options=[dict(zip(cats,r)) for r in combos.index if all(v in categories[k] for k,v in zip(cats,r))]
        model['examples']=[options[0],next(r for r in options if r[cats[0]]!=options[0][cats[0]])]
    masks=[train,(t>=a)&(due<b),(t>=b)&(due<c),t>=c]
    assert np.max(np.sum(masks,axis=0))==1
    _,cal,val,test=masks
    assert np.all(t[:-1]<=t[1:])
    model['counts']=[[int(m.sum()),int(Y[m].sum())] for m in masks]
    model['excluded']=int(len(t)-np.sum(masks))
    model['end']=str(t[-1])
    logits=logit(np.clip(pred,1e-8,1-1e-8))
    pl=LogisticRegression(C=1,solver='lbfgs',tol=1e-9).fit(logits[cal,None],Y[cal])
    iso=IsotonicRegression(out_of_bounds='clip').fit(pred[cal],Y[cal])
    model['platt']=[float(pl.coef_[0,0]),float(pl.intercept_[0])]
    model['isotonic']=[iso.X_thresholds_.tolist(),iso.y_thresholds_.tolist()]
    scores=dict(raw=pred,platt=pl.predict_proba(logits[:,None])[:,1],isotonic=iso.predict(pred))
    model['validation']={k:metrics(Y[val],p[val]) for k,p in scores.items()}
    model['selected']=min(scores,key=lambda k:model['validation'][k]['brier'])
    model['test']={k:metrics(Y[test],p[test]) for k,p in scores.items()}
    model['intervals']=uncertainty(Y[test],pred[test],scores[model['selected']][test],t[test])
    model['drift']=drift(pred[val],pred[test])
    model['validationReplay']=pack({k:p[val] for k,p in scores.items()},Y[val],t[val])
    model.update(pack({k:p[test] for k,p in scores.items()},Y[test],t[test]))
    if key!='olist':
        shap=fitted.get_booster().predict(xgb.DMatrix(X[test]),pred_contribs=True)
        model['importance']=[float(abs(shap[:,g].sum(1)).mean()) for g in groups]
    blob=json.dumps(model,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    assert '</script' not in blob.lower()
    Path('web/industry-'+key+'.js').write_text('// Derived from '+key+'. Sources and use limits in docs/Industries.md\nconst risk_'+key+'='+blob+'\n')
    print(key,model['counts'],model['selected'],model.get('examples'),len(blob),flush=True)
    if '--check' in sys.argv:
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/'cases.bin'
            np.column_stack([X[test],native[test],*[a[test] for a in scores.values()]]).astype('<f8').tofile(path)
            if key!='olist':shap[::101].astype('<f4').tofile(str(path)+'.shap')
            subprocess.run(['node','tests/check-industry-native.cjs',key,str(path)],check=True)
    return {k:v for k,v in model.items() if k not in ['sequence','lengths','trees','categories','validationReplay','examples']}

spec={'scms':['2012-01-01','2013-01-01','2014-01-01'],
      'boston311':['2019-05-01','2019-07-01','2019-09-01'],
      'olist':['2018-01-01','2018-03-01','2018-05-01']}
out={key:make(key,cuts) for key,cuts in spec.items()}
Path('results/industries.json').write_text(json.dumps(out,indent=2,allow_nan=False)+'\n')
