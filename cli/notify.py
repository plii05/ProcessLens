"""Explicit opt-in notification adapter. Never send raw event data."""
import argparse, json, os, smtplib, ssl
from email.message import EmailMessage
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.parse import urlparse
from datetime import datetime

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def payload(data, channel):
    d = data.get('summary',data)
    p = {k:d[k] for k in ['batch','total','archived','approved','pending','returned']}
    if 'in_progress' in d:
        p['in_progress'] = d['in_progress']
    if any(type(v) is not int or v<0 for v in p.values()) or sum(p[k] for k in ['archived','approved','pending','returned']) + p.get('in_progress',0) != p['total']:
        raise ValueError('Invalid counts')
    p['generated_at']=datetime.fromisoformat(d['generated_at'].replace('Z','+00:00')).isoformat()
    text='ProcessLens · 批次 #{batch} / {total} 笔，自动归档 {archived}，待复核 {pending}，人工批准 {approved}，退回 {returned}'.format(**p)
    if p.get('in_progress'):
        text += '，在途 {in_progress}'.format(**p)
    if channel=='email':return text
    if channel=='feishu':return {'msg_type':'text','content':{'text':text}}
    return p

def send(body, channel):
    env=os.environ
    if channel=='email':
        msg=EmailMessage()
        msg['From']=env['PL_FROM']
        msg['To']=env['PL_TO']
        msg['Subject']='ProcessLens Report'
        msg.set_content(body)
        with smtplib.SMTP_SSL(env['PL_SMTP_HOST'],int(env.get('PL_SMTP_PORT','465')),context=ssl.create_default_context(),timeout=15) as client:
            client.login(env['PL_SMTP_USER'],env['PL_SMTP_PASSWORD'])
            if client.send_message(msg):raise RuntimeError('Recipient rejected')
        return
    url=env['PL_FEISHU_URL' if channel=='feishu' else 'PL_WEBHOOK_URL']
    u=urlparse(url)
    if u.scheme!='https' or not u.hostname or u.username or u.password or (channel=='feishu' and u.hostname!='open.feishu.cn'):
        raise ValueError('Invalid HTTPS destination')
    headers={'Content-Type':'application/json'}
    if channel=='webhook' and env.get('PL_TOKEN'):headers['Authorization']='Bearer '+env['PL_TOKEN']
    req=Request(url,data=json.dumps(body).encode(),headers=headers)
    with build_opener(NoRedirect).open(req,timeout=15) as res:
        if channel=='feishu':
            ack=json.loads(res.read(65536))
            if ack.get('code',ack.get('StatusCode'))!=0:raise RuntimeError('Feishu rejected payload')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('file')
    p.add_argument('--channel',choices=['email','feishu','webhook'],required=True)
    p.add_argument('--send', action='store_true')
    args=p.parse_args()
    with open(args.file,encoding='utf-8') as f:body=payload(json.load(f),args.channel)
    if args.send:
        try:send(body,args.channel)
        except Exception as e:raise SystemExit('Delivery failed ('+type(e).__name__+')')
        print('Accepted')
    else:print(json.dumps(body,ensure_ascii=False,indent=2))
