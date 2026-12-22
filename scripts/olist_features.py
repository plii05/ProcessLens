import csv,zipfile,io
from collections import defaultdict
from datetime import datetime
import numpy as np

def features_for(archive):
    z=zipfile.ZipFile(archive)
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
        cases.append((ship,end,features,int(end.date()>due.date()),r['order_id']))
    cases.sort(key=lambda x:x[0])
    t=np.array([s.date().isoformat() for s,e,x,y,_ in cases])
    e=np.array([d.date().isoformat() for s,d,x,y,_ in cases])
    X=np.array([x for s,d,x,y,_ in cases],dtype=float)
    Y=np.array([y for s,d,x,y,_ in cases])
    train=e<'2018-01-01'
    test=t>='2018-01-01'
    return t,e,X,Y,train,test,[row[-1] for row in cases],states
