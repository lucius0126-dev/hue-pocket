"""Refresh public metadata for manually reviewed store product links.

Run once in the Pages build. Only parse product data made available in
ordinary public HTML. Never save product images, cookies, or visitor data.
"""
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
from time import monotonic, sleep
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

if __package__:
    from .store_prices import read_store_price
else:
    from store_prices import read_store_price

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


def price_url(url):
    # Keep shared product IDs stable while pinning the store's Taiwan locale.
    # Other redirect targets still fail the exact product-path check.
    return re.sub(r'^https://www\.robinmaybag\.com/product/',
                  'https://www.robinmaybag.com/tw/zh-hant/product/', url)


def update(seed, previous, stamp, policies):
    url=price_url(seed['url'])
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
        if seed['currency']=='TWD' and not fresh.get('price'):
            price = read_store_price(loc.hostname, html)
            if price:
                fresh['price'] = price
        if fresh.get('sourceTitle') or fresh.get('price'):
            row.update(state='checked',seenAt=stamp)
            if fresh.get('price'):
                row.update(price=fresh['price'],priceAt=stamp)
            if 'availability' in fresh:
                row['availability']=fresh['availability']
            # A page's default image may be a different colourway. Keep the
            # reviewed photo URL paired with this specific product.
    except HTTPError as exc:
        if exc.code in (404,410):
            row.update(state='removed',availability='soldout')
        if exc.code == 429:
            policies[loc.netloc] = RobotFileParser()
            policies[loc.netloc].disallow_all = True
    except Exception as exc:
        print('Product metadata unavailable:',seed['brand'],type(exc).__name__)
    return row


def catalog_rows(source):
    # Append dated drops after the original catalog. An existing brand
    # receiving extra items should not show up as a newly added brand.
    groups = ('fashion','luxury','sport')
    files = [('',group,source/'scripts'/f'catalog-{group}.json') for group in groups]
    for path in (source/'scripts').glob('catalog-*.json'):
        match = re.fullmatch(r'catalog-(fashion|luxury|sport)-(\d{8})\.json',path.name)
        if match:
            files.append((match[2],match[1],path))
    newest = max(date for date,_,_ in files)
    first = {}
    for date,group,path in sorted(files, key=lambda f:(f[0],groups.index(f[1]))):
        for entry in json.loads(path.read_text(encoding='utf-8-sig')):
            if not all(entry.get(key,'').startswith('https://') for key in ('url','image','source')) or not re.fullmatch('#[0-9a-fA-F]{6}',entry['colorHex']):
                raise ValueError('Review catalog metadata: '+entry['brand'])
            first.setdefault(entry['brand'],date)
            row = {**entry,'group':group}
            if newest and first[entry['brand']] == newest:
                row['newBrand'] = True
            yield row


def refresh_catalog(source, output, live=True):
    rows=list(catalog_rows(source))
    previous={}
    if live:
        try:
            previous={item['url']:item for item in json.loads(fetch(LIVE)[0])['items']}
        except Exception:
            pass
    stamp=datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    by_host=defaultdict(list)
    for idx, row in enumerate(rows):
        by_host[urlsplit(row['url']).netloc].append((idx,row))
    items=[None]*len(rows)
    deadline=monotonic()+260
    def refresh_host(host):
        blocked=RobotFileParser()
        blocked.disallow_all=True
        rule=allowed('https://'+host) if live and monotonic()<deadline else blocked
        policies={host:rule}
        interval=max(.4,(rule.crawl_delay(USER_AGENT) or 0) if rule else 0)
        start=0
        for idx,row in by_host[host]:
            # One request at a time per store. Retain dated prices when a
            # host rate limits the build or a slow origin uses its time budget.
            if max(start,monotonic())>=deadline:
                policies[host]=blocked
            if policies[host] is not blocked and (not policies[host] or policies[host].can_fetch(USER_AGENT,price_url(row['url']))):
                sleep(max(0,start-monotonic()))
                start=monotonic()+interval
            items[idx]=update(row,previous.get(row['url'],{}),stamp,policies)
    with ThreadPoolExecutor(max_workers=14) as pool:
        list(pool.map(refresh_host,sorted(by_host,key=lambda host:-len(by_host[host]))))
    data={'checkedAt':stamp,'items':items}
    (output/'wardrobe'/'products.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Catalog:',len(set(i['brand'] for i in items)),'brands,',len(items),'products,',
          sum(i.get('seenAt')==stamp for i in items),'checked,',
          sum(i.get('priceAt')==stamp for i in items),'live prices')
