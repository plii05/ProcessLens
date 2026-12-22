import unittest, json, os
from unittest.mock import patch
from cli.notify import payload,send

data=dict(batch=1,generated_at="2026-12-20T00:00:00Z",total=240,archived=185,pending=55,approved=0,returned=0,secret="not-for-export")
class Notifications(unittest.TestCase):
    @patch.dict(os.environ,PL_FEISHU_URL='https://open.feishu.cn/example',PL_WEBHOOK_URL='https://example.invalid/test')
    @patch('cli.notify.build_opener')
    def test_hooks(self, create):
        response=create.return_value.open.return_value.__enter__.return_value
        response.read.return_value=b'{"code":0}'
        for c in ['feishu','webhook']:
            body=payload({'summary':data},c)
            send(body,c)
            req=create.return_value.open.call_args.args[0]
            self.assertEqual(json.loads(req.data),body)
            self.assertNotIn('not-for-export',str(body))
        response.read.return_value=b'{"code":1}'
        with self.assertRaises(RuntimeError):send(body,'feishu')

    @patch.dict(os.environ,PL_SMTP_HOST='example.invalid',PL_FROM='a@example.invalid',PL_TO='b@example.invalid',PL_SMTP_USER='test',PL_SMTP_PASSWORD='demo')
    @patch('cli.notify.smtplib.SMTP_SSL')
    def test_email(self,client):
        session=client.return_value.__enter__.return_value
        session.send_message.return_value={}
        send(payload(data,'email'),'email')
        self.assertIn('185',session.send_message.call_args.args[0].get_content())

    def test_counts(self):
        with self.assertRaises(ValueError):payload(dict(data,total=1),'webhook')

if __name__=='__main__':unittest.main()
