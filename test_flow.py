import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path

from app import serve
from workshop import Workshop, Invalid, share, verify_cases, design, pack, assess

SPEC = {'code': 'J1', 'line': '0.85', 'depth': '1.2', 'width': '38'}
ART = dict(title='层云', source='样本工作台 A', family='波心', hue='海蓝', folds=8, scope='改编与商业生产')
BUY = dict(asset=1, mode='原创预售', spec=SPEC, qty=2)


class Cases(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / 'sample.sqlite3'
        self.app = Workshop(self.db)
        self.k = 0

    def call(self, name, **kwargs):
        self.k += 1
        return self.app.execute(name, {'token': f'local-test-{self.k}', **kwargs})

    def order(self, **kw):
        return self.call('order', **{**BUY, **kw})

    def move(self, o, action, **kw):
        return self.call('move', id=o['id'], version=o['version'], action=action, **kw)

    def test_rights_required_and_boundaries(self):
        for key in ('source', 'scope'):
            for bad in ('', '  ', None):
                with self.assertRaises(Invalid):
                    self.call('save', **{**ART, key: bad})
            with self.assertRaises(Invalid):
                self.call('save', **{k: v for k, v in ART.items() if k != key})
        self.assertEqual(len(self.app.catalog()['assets']), 4)
        saved = self.call('save', **ART)
        self.assertEqual(self.order(asset=saved['id'])['asset']['source'], ART['source'])
        with self.assertRaises(Invalid):
            self.order(asset=3)
        with self.assertRaises(Invalid):
            self.order(asset=4, mode='参与定制', notes='背面加星')
        self.assertEqual(self.order(asset=4)['stage'], '已预订')

    def test_golden_matrix(self):
        outcomes = verify_cases()
        self.assertEqual(len(outcomes), 12)
        self.assertEqual(sum(x['actual'] == 'ok' for x in outcomes), 6)
        for case in outcomes:
            with self.subTest(case=case['case']):
                self.assertTrue(case['pass'])
                if case['actual'] != 'ok':
                    self.assertTrue(all(v['finding'] and v['fix'] for v in assess(case)['issues']))
                    with self.assertRaises(Invalid):
                        self.order(spec=case)

    def test_order_ledger(self):
        o = self.order(cents=1, qty=3)
        self.assertEqual(o['cents'], 98400)
        with self.assertRaises(Invalid):
            self.move(o, '模拟分成')
        sheet = self.move(o, '制工艺单')
        with self.assertRaises(Invalid):
            self.move(o, '制工艺单')
        with self.assertRaises(Invalid):
            self.move(sheet, '派单')
        working = self.move(sheet, '派单', review=True, memo='核对参数')
        self.assertEqual(working['assignment'], '金工一台')
        with self.assertRaises(Invalid):
            self.move(working, '质检通过')
        checked = self.move(working, '质检通过', qc=True)
        shipped = self.move(checked, '模拟发货')
        paid = self.move(shipped, '模拟分成')
        self.assertEqual(paid['shares'], {'设计': 19680, '工坊': 70848, '运营': 7872})
        self.assertEqual(Workshop(self.db).catalog()['orders'][0], paid)
        self.assertEqual([v['stage'] for v in paid['log']], ['已预订','工艺单就绪','生产中','待发货','已发货','已分成'])
        with self.assertRaises(Invalid):
            self.move(paid, '全额退款')

    def test_refund_and_rework(self):
        o = self.order(mode='参与定制', notes='木色纸套')
        pending = self.move(o, '制工艺单')
        o = self.move(pending, '派单', review=True, memo='确认')
        rework = self.move(o, '质检退回', memo='修边')
        self.assertNotIn('assignment', rework)
        frozen = self.move(rework, '提出争议', memo='延期')
        with self.assertRaises(Invalid):
            self.move(frozen, '派单', review=True, memo='已确认')
        back = self.move(frozen, '恢复履约', memo='已协商')
        self.assertEqual(back['stage'], rework['stage'])
        refund = self.move(self.move(back, '提出争议', memo='取消'), '全额退款', memo='双方确认')
        self.assertEqual(refund['refund_cents'], o['cents'])
        self.assertNotIn('shares', refund)
        with self.assertRaises(Invalid):
            self.move(refund, '模拟发货')

    def test_share_conservation(self):
        for cents in [1, 3, 7, 101, 10377, 888887, 999999999]:
            for mode in self.app.catalog()['modes']:
                shares = share(cents, mode)
                self.assertEqual(sum(shares.values()), cents)
                self.assertTrue(all(type(v) is int and v >= 0 for v in shares.values()))

    def test_concurrent_retries_one_booking(self):
        query = dict(BUY, token='repeat-call-001')
        with ThreadPoolExecutor(6) as pool:
            ids = list(pool.map(lambda _: self.app.execute('order', query)['id'], range(12)))
        self.assertEqual(len(set(ids)), 1)
        self.assertEqual(len(self.app.catalog()['orders']), 1)
        with self.assertRaises(Invalid):
            self.app.execute('order', dict(query, qty=3))

    def test_limited_edition_race_and_cancellation(self):
        def submit(i):
            try:
                return self.app.execute('order', dict(BUY, mode='联名限量', qty=1, token=f'edition-call-{i}'))['edition']
            except Invalid:
                return None
        with ThreadPoolExecutor(5) as pool:
            results = list(pool.map(submit, range(16)))
        self.assertEqual(results.count(None), 4)
        self.assertEqual(len(set(filter(None, results))), 12)
        self.move(self.app.catalog()['orders'][0], '全额退款', memo='取消编号')
        self.assertIsNone(submit(17))

    def test_deterministic_motif_and_invalid_data(self):
        self.assertEqual(design('树叶兰花 苔绿')['family'], '花轮')
        self.assertEqual(design('星云银河')['family'], '星轨')
        self.assertEqual(design('建筑几何格栅 朱砂')['hue'], '朱砂')
        self.assertEqual(design('123')['matches'], [])
        for q in (True, 1.5, 0, -1, 31, '2'):
            with self.assertRaises(Invalid):
                self.order(qty=q)
        for bad in ('NaN', 'inf', '1.0001', True, '0', {}, None, '-1'):
            with self.assertRaises(Invalid):
                assess(dict(SPEC, line=bad))

    def test_local_api(self):
        with serve(0, self.db) as server:
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                def req(path, payload=None, headers=None):
                    with_body = payload is not None
                    h = HTTPConnection('127.0.0.1', server.server_port, timeout=3)
                    try:
                        h.request('POST' if with_body else 'GET', path,
                                  pack(payload).encode() if with_body else None,
                                  {'Content-Type': 'application/json', **(headers or {})})
                        r = h.getresponse()
                        r.read()
                        return r.status
                    finally:
                        h.close()
                self.assertEqual(req('/api/catalog'), 200)
                self.assertEqual(req('/api/save', {'token':'missing-12345'}), 422)
                self.assertEqual(req('/api/order', dict(BUY, token='example-order')), 200)
                self.assertEqual(req('/api/idea', {'prompt':'星云'}, {'Origin':'https://example.org'}), 403)
                self.assertEqual(req('/api/catalog', headers={'Host':'example.org'}), 403)
                self.assertEqual(req('/workshop.py'), 404)
                self.assertEqual(req('/studio.sqlite3'), 404)
                self.assertEqual(req('/api/order', BUY, {'Content-Type':'text/plain'}), 400)
            finally:
                server.shutdown()
                t.join(2)


if __name__ == '__main__':
    unittest.main(verbosity=2)
