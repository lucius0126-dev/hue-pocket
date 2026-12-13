"""Refresh public metadata for manually reviewed store product links.

Run once in the Pages build. Only parse product data made available in
ordinary public HTML. Never save product images, cookies, or visitor data.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser

USER_AGENT = "WardrobePreview/1.0 (+https://color.bidezato.com/wardrobe/)"
LIVE = 'https://color.bidezato.com/wardrobe/products.json'
SEED_DATE = '2026-12-14'


def fetch(url, limit=4_500_000):
    req = Request(url, headers={'User-Agent': USER_AGENT, 'Accept': 'text/html,application/json,text/plain'})
    with urlopen(req, timeout=10) as response:
        charset = response.headers.get_content_charset() or 'utf-8'
        return response.read(limit).decode(charset, 'replace'), response.url


class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = {}
        self.data = []
        self.script = None
        self.title = ''
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta':
            key = a.get('property') or a.get('name') or a.get('itemprop')
            if key and a.get('content'):
                self.tags.setdefault(key.lower(), a['content'].strip())
        if tag == 'script' and 'ld+json' in (a.get('type') or '').lower():
            self.script = ''
        if tag == 'title':
            self.in_title = True

    def handle_data(self, data):
        if self.script is not None:
            self.script += data
        if self.in_title:
            self.title += data

    def handle_endtag(self, tag):
        if tag == 'script' and self.script is not None:
            try:
                self.data.append(json.loads(self.script.strip(), strict=False))
            except ValueError:
                pass
            self.script = None
        if tag == 'title':
            self.in_title = False


def products(node):
    if isinstance(node, list):
        for child in node:
            yield from products(child)
    elif isinstance(node, dict):
        if node.get('@type') in ('Product', 'ProductGroup'):
            yield node
        for key in ('@graph', 'mainEntity'):
            yield from products(node.get(key))


def amount(value):
    try:
        number = Decimal(str(value).replace(',', '').strip())
        if number.is_finite() and 0 < number < 100_000_000:
            return float(number)
    except (ValueError, InvalidOperation):
        pass
    return None


def read_product(html, currency):
    parser = Metadata()
    parser.feed(html)
    tags = parser.tags
    candidates = list(products(parser.data))
    item = candidates[0] if len(candidates)==1 else {}
    title = item.get('name') or tags.get('og:title') or parser.title
    if not isinstance(title,str) or re.search(r'captcha|just a moment|blocked|forbidden|access denied|not found|驗證|找不到商品',title,re.I):
        return {}
    result = {}
    offers = item.get('offers') or []
    offers = [offers] if isinstance(offers,dict) else offers
    if not offers and isinstance(item.get('hasVariant'), list):
        for product in item['hasVariant']:
            child = product.get('offers', [])
            offers.extend([child] if isinstance(child,dict) else child)
    priced = [o for o in offers if isinstance(o,dict) and o.get('priceCurrency') == currency]
    prices = {amount(o.get('price')) for o in priced}
    if len(prices)==1 and None not in prices:
        result['price'] = prices.pop()
    elif not prices:
        for prefix in ['product:price:', 'og:price:', '']:
            curr = tags.get(prefix+('currency' if prefix else 'pricecurrency'))
            price = amount(tags.get(prefix+('amount' if prefix else 'price')))
            if price and currency == curr:
                result['price'] = price
                break
    stock = {str(o.get('availability','')).split('/')[-1] for o in offers if isinstance(o,dict)}
    if 'InStock' in stock:
        result['availability']='available'
    elif stock and stock.issubset({'OutOfStock','SoldOut','Discontinued'}):
        result['availability']='soldout'
    if result or item or (tags.get('og:title') and tags.get('og:image')):
        result['sourceTitle']=title.strip()[:140]
        img = item.get('image') or tags.get('og:image')
        if isinstance(img,list):
            img=next(iter(img),None)
        if isinstance(img,dict):
            img=img.get('url')
        if isinstance(img,str) and img.startswith('https://'):
            result['image']=img
    return result


def allowed(origin):
    robot = RobotFileParser()
    try:
        text, _ = fetch(origin+'/robots.txt', 500_000)
        robot.parse(text.splitlines())
    except HTTPError as exc:
        if exc.code in (404,410):
            return None
        robot.disallow_all=True
    except Exception:
        robot.disallow_all=True
    return robot


def update(seed, previous, stamp, policies):
    url=seed['url']
    row = {**seed, 'availability':'unknown', 'state':'reference',
           'priceAt':SEED_DATE if seed.get('price') else None, 'seenAt':None}
    if previous.get('currency') == seed['currency'] and previous.get('brand') == seed['brand']:
        for field in ['price','priceAt','seenAt']:
            if previous.get(field):
                row[field]=previous[field]
    try:
        loc=urlsplit(url)
        rule=policies[loc.netloc]
        if rule is not None and not rule.can_fetch(USER_AGENT,url):
            return row
        html, final=fetch(url)
        dst=urlsplit(final)
        if dst.netloc!=loc.netloc or dst.path.rstrip('/')!=loc.path.rstrip('/'):
            return row
        fresh=read_product(html,seed['currency'])
        if fresh.get('sourceTitle'):
            row.update(state='checked',seenAt=stamp)
            if fresh.get('price'):
                row.update(price=fresh['price'],priceAt=stamp)
            if 'availability' in fresh:
                row['availability']=fresh['availability']
            # Preserve reviewed model/color images; allow changed paths on the same CDN only.
            if fresh.get('image') and urlsplit(fresh['image']).netloc==urlsplit(seed.get('image') or '').netloc:
                row['image']=fresh['image']
    except HTTPError as exc:
        if exc.code in (404,410):
            row.update(state='removed',availability='soldout')
    except Exception as exc:
        print('Product metadata unavailable:',seed['brand'],type(exc).__name__)
    return row


def refresh_catalog(source, output, live=True):
    groups=['fashion','luxury','sport']
    rows=[]
    for group in groups:
        path=source/'scripts'/('catalog-'+group+'.json')
        for entry in json.loads(path.read_text(encoding='utf-8-sig')):
            if not entry['url'].startswith('https://') or not re.fullmatch('#[0-9a-fA-F]{6}',entry['colorHex']):
                raise ValueError('Review catalog metadata: '+entry['brand'])
            rows.append({**entry,'group':group})
    previous={}
    if live:
        try:
            previous={item['url']:item for item in json.loads(fetch(LIVE)[0])['items']}
        except Exception:
            pass
    stamp=datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    hosts=sorted({urlsplit(row['url']).netloc for row in rows})
    with ThreadPoolExecutor(max_workers=5) as pool:
        policies=dict(zip(hosts,pool.map(lambda host: allowed('https://'+host),hosts)))
        items=list(pool.map(lambda row:update(row,previous.get(row['url'],{}),stamp,policies),rows))
    data={'checkedAt':stamp,'items':items}
    (output/'wardrobe'/'products.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Catalog:',len(set(i['brand'] for i in items)),'brands,',len(items),'products,',
          sum(i.get('seenAt')==stamp for i in items),'checked,',
          sum(i.get('priceAt')==stamp for i in items),'live prices')
