"""Shorelab. All workshop, capacity and money examples are synthetic."""
import csv
import json
import math
import sqlite3
import re
from collections import Counter
from contextlib import closing
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODES = ('原创预售', '参与定制', '联名限量')
COLORS = ('海蓝', '苔绿', '朱砂')
FAMILIES = ('波心', '花轮', '星轨', '回纹')
SCOPES = ('仅展示', '商业生产', '改编与商业生产')
PERCENT = {'原创预售': 20, '参与定制': 15, '联名限量': 25}
EDITION = 12
ACTIONS = {
    '已预订': ('制工艺单', '工艺单就绪'),
    '工艺单就绪': ('派单', '生产中'),
    '生产中': ('质检通过', '待发货'),
    '待发货': ('模拟发货', '已发货'),
    '已发货': ('模拟分成', '已分成'),
}
class Invalid(ValueError):
    """A rejection the interface can show directly."""


def require(test, msg):
    if not test:
        raise Invalid(msg)


def text(v, title, limit=70):
    require(type(v) is str and v.strip() and len(v.strip()) <= limit, f'请填写{title}，不超过 {limit} 字')
    return v.strip()


def choice(v, values):
    require(type(v) is str and v in values, '请从可选项中选择')
    return v


def integer(v, low, high):
    require(type(v) is int and low <= v <= high, f'请输入 {low} 至 {high} 的整数')
    return v


def mm(v):
    try:
        value = Decimal(str(v))
        require(value.is_finite() and Decimal('0.01') <= value <= 1000 and value.as_tuple().exponent >= -2,
                '尺寸应为 0.01 至 1000 毫米，最多两位小数')
        return value
    except (InvalidOperation, ValueError) as exc:
        raise Invalid('请输入有效尺寸，单位为毫米，最多两位小数') from exc


def rows(name):
    with (ROOT / name).open('r', encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def read_cells():
    data = {}
    for row in rows('workcells.csv'):
        require(row['code'] not in data, '设备编号必须唯一')
        for key in ('line_min', 'depth_max', 'width_max'):
            row[key] = str(mm(row[key]))
        for key in ('unit_cents', 'days'):
            row[key] = integer(int(row[key]), 1, 9999999 if key == 'unit_cents' else 365)
        data[row['code']] = row
    return data


CELLS = read_cells()
DESIGNS = rows('designs.csv')


def tokens(s):
    t = ''.join(re.findall('[a-z0-9一-鿿]', s.lower()))
    return Counter(list(t) + [t[i:i+2] for i in range(len(t)-1) for _ in range(2)])


def similar(a, b):
    n = math.sqrt(sum(x*x for x in a.values()) * sum(x*x for x in b.values()))
    return sum(x*b[k] for k, x in a.items())/n if n else 0


def design(prompt):
    """Three-neighbour vote over a small, inspectable motif reference table."""
    q = tokens(text(prompt, '灵感描述', 140))
    scored = [(similar(q, tokens(row['example'])), row) for row in DESIGNS]
    top = sorted(scored, key=lambda p: -p[0])[:3]
    scores = Counter()
    for score, sample in top:
        scores[sample['family']] += score
    family = scores.most_common(1)[0][0]
    selected = next(row for _, row in top if row['family'] == family)
    hue = next((c for c in COLORS if c in prompt), selected['hue'])
    return {'family': family, 'hue': hue, 'folds': int(selected['folds']),
            'matches': [{'motif': x['family'], 'example': x['example'], 'similarity': round(score, 3)}
                        for score, x in top if score > 0]}


def assess(spec):
    require(type(spec) is dict, '请填写工艺参数')
    code = choice(spec.get('code'), CELLS)
    cell = CELLS[code]
    issues = []
    values = {'code': code}
    for key, label, bound, lower in (
            ('line', '线宽', 'line_min', True), ('depth', '加工深度', 'depth_max', False),
            ('width', '外径', 'width_max', False)):
        val, threshold = mm(spec.get(key)), mm(cell[bound])
        values[key] = str(val)
        if (val < threshold if lower else val > threshold):
            fix = '加宽至至少' if lower else '减至不超过'
            issues.append({'key': key, 'finding': f'{label} {val} mm 超出{cell["cell"]}能力',
                           'fix': f'{fix} {threshold} mm'})
    return {'ok': not issues, 'issues': issues, 'spec': values, 'cell': cell}


def verify_cases():
    outcomes = []
    for row in rows('cases.csv'):
        observed = '+'.join(p['key'] for p in assess(row)['issues']) or 'ok'
        outcomes.append({**row, 'actual': observed, 'pass': observed == row['expected']})
    return outcomes


def share(cents, mode):
    """Integer cents. The manufacturing share absorbs the rounding remainder."""
    integer(cents, 1, 999999999)
    author = cents * PERCENT[choice(mode, MODES)] // 100
    studio = cents * 8 // 100
    return {'设计': author, '工坊': cents-author-studio, '运营': studio}


def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def pack(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'), sort_keys=True, allow_nan=False)


def clean_asset(inp):
    return dict(title=text(inp.get('title'), '纹样名', 32),
                source=text(inp.get('source'), '授权来源', 120),
                scope=choice(text(inp.get('scope'), '使用范围'), SCOPES),
                family=choice(inp.get('family'), FAMILIES),
                hue=choice(inp.get('hue'), COLORS),
                folds=integer(inp.get('folds'), 4, 18))


def asset(db, aid):
    i = integer(aid, 1, 999999999)
    data = db.execute('SELECT body FROM assets WHERE id=?', (i,)).fetchone()
    require(data, '未找到纹样')
    return {'id': i, **json.loads(data[0])}


def submit_asset(db, inp):
    row = clean_asset(inp)
    pk = db.execute('INSERT INTO assets(body) VALUES(?)', (pack(row),)).lastrowid
    return {'id': pk, **row}


def create_order(db, data):
    a = asset(db, data.get('asset'))
    require(a['scope'] != '仅展示', '仅展示的纹样禁止生产，请另选已授权纹样')
    mode = choice(data.get('mode'), MODES)
    require(mode == '原创预售' or a['scope'] == '改编与商业生产', '定制和联名需要改编许可')
    check = assess(data.get('spec'))
    require(check['ok'], '工艺参数越界，请调整后重新评估')
    qty = integer(data.get('qty'), 1, 30)
    if mode == '联名限量':
        require(qty == 1, '联名版每单限一件')
        used = db.execute('SELECT count(*) FROM orders WHERE asset=? AND mode=?', (a['id'], mode)).fetchone()[0]
        require(used < EDITION, '本纹样的联名编号已用完')
        edition = f"M{a['id']:03d}-{used+1:02d}/{EDITION}"
    else:
        edition = None
    c = check['cell']
    notes = text(data.get('notes'), '定制内容', 64) if mode == '参与定制' else ''
    body = {'asset': a, 'check': check, 'mode': mode, 'qty': qty, 'edition': edition, 'notes': notes,
            'cents': qty*c['unit_cents'], 'due': (datetime.now(timezone.utc) + timedelta(days=c['days'])).date().isoformat(),
            'stage': '已预订', 'version': 1, 'log': [{'at': now(), 'action': '模拟预订', 'stage': '已预订'}]}
    pk = db.execute('INSERT INTO orders(asset,mode,body) VALUES(?,?,?)', (a['id'], mode, pack(body))).lastrowid
    return {'id': pk, **body}


def advance(db, data):
    i = integer(data.get('id'), 1, 99999999)
    old = db.execute('SELECT body FROM orders WHERE id=?', (i,)).fetchone()
    require(old, '订单不存在')
    order = json.loads(old[0])
    require(integer(data.get('version'), 1, 100000) == order['version'], '订单已更新，刷新后再试')
    current = order['stage']
    act = text(data.get('action'), '操作', 24)
    cell = order['check']['cell']
    memo = ''
    if act == '提出争议' and current in ACTIONS:
        order['resume'] = current
        new = '争议冻结'
        memo = text(data.get('memo'), '争议原因', 90)
    elif act == '恢复履约' and current == '争议冻结':
        new = order.pop('resume')
        memo = text(data.get('memo'), '处理意见', 90)
    elif act == '全额退款' and current in ('已预订', '工艺单就绪', '争议冻结'):
        new = '已退款'
        memo = text(data.get('memo'), '退款原因', 90)
        order['refund_cents'] = order['cents']
    elif act == '质检退回' and current == '生产中':
        new = '工艺单就绪'
        memo = text(data.get('memo'), '返工原因', 90)
        order.pop('assignment', None)
    else:
        require(current in ACTIONS and ACTIONS[current][0] == act, '不允许跳过步骤，已终结或冻结的单不能继续')
        new = ACTIONS[current][1]
        if act == '制工艺单':
            order['sheet'] = f'WK-{i:04d}'
        elif act == '派单':
            require(data.get('review') is True, '派单前必须确认模拟工艺复核')
            memo = text(data.get('memo'), '复核意见', 90)
            order['assignment'] = cell['cell']
        elif act == '质检通过':
            require(data.get('qc') is True, '请按本单质检要求核对')
            memo = cell['quality']
        elif act == '模拟发货':
            order['shipment'] = f'SIM-{i:05d}'
        elif act == '模拟分成':
            order['shares'] = share(order['cents'], order['mode'])
    order['stage'] = new
    order['version'] += 1
    order['log'].append(dict(at=now(), action=act, stage=new, memo=memo))
    db.execute('UPDATE orders SET body=? WHERE id=?', (pack(order), i))
    return {'id': i, **order}


class Workshop:
    def __init__(self, filename):
        self.filename = str(filename)
        with closing(sqlite3.connect(self.filename)) as db, db:
            db.executescript("""
              CREATE TABLE IF NOT EXISTS assets(id INTEGER PRIMARY KEY,body TEXT NOT NULL);
              CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,asset INTEGER REFERENCES assets(id),mode TEXT,body TEXT NOT NULL);
              CREATE TABLE IF NOT EXISTS receipts(token TEXT PRIMARY KEY,request TEXT NOT NULL,result TEXT NOT NULL);
            """)
            db.execute('BEGIN IMMEDIATE')
            if db.execute('SELECT count(*) FROM assets').fetchone()[0] == 0:
                for i, (title, folds, hue) in enumerate([('海上月', 8, '海蓝'), ('春见', 10, '苔绿'), ('夜航', 12, '朱砂'), ('方庭', 8, '苔绿')]):
                    submit_asset(db, dict(title=title, folds=folds, hue=hue, family=FAMILIES[i],
                                          source='自制演示纹样 S%02d' % (i+1), scope=SCOPES[[2, 2, 0, 1][i]]))

    def catalog(self):
        with closing(sqlite3.connect(self.filename)) as db, db:
            db.execute('BEGIN')
            a = [{'id': i, **json.loads(row)} for i, row in db.execute('SELECT id,body FROM assets ORDER BY id DESC')]
            o = [{'id': i, **json.loads(row)} for i, row in db.execute('SELECT id,body FROM orders ORDER BY id DESC')]
            return dict(assets=a, orders=o, cells=CELLS, modes=MODES, colors=COLORS, families=FAMILIES,
                        actions=ACTIONS, stages=[*ACTIONS, '已分成'], scopes=SCOPES, cases=verify_cases())

    def execute(self, command, payload):
        require(type(payload) is dict, '请提交 JSON 对象')
        if command == 'idea':
            return design(payload.get('prompt'))
        if command == 'check':
            return assess(payload.get('spec'))
        functions = {'save': submit_asset, 'order': create_order, 'move': advance}
        require(command in functions, '操作不存在')
        token = payload.get('token')
        require(type(token) is str and re.fullmatch('[a-zA-Z0-9-]{10,70}', token), '缺少操作编号')
        request = pack([command, payload])
        with closing(sqlite3.connect(self.filename, timeout=8)) as db, db:
            db.execute('PRAGMA foreign_keys=ON')
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT request,result FROM receipts WHERE token=?', (token,)).fetchone()
            if row:
                require(row[0] == request, '该操作编号已经使用，参数不一致')
                return json.loads(row[1])
            result = functions[command](db, payload)
            db.execute('INSERT INTO receipts(token,request,result) VALUES(?,?,?)', (token, request, pack(result)))
            return result
