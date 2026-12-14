"""Fail closed on ambiguous store-specific prices. Never infer inventory."""
from html.parser import HTMLParser
import json
import re


QUEEN = 'www.queenshop.com.tw'
DAF = 'www.daf-shoes.com'


class _Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.canonical = []
        self.fields = {}
        self.events = []
        self.deals = []
        self.currency = []
        self.in_script = False
        self.in_deal = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'link' and a.get('rel') == 'canonical':
            self.canonical.append(a.get('href') or '')
        if tag == 'input' and a.get('type') == 'hidden':
            self.fields.setdefault(a.get('id'), []).append(a.get('value'))
        if tag == 'option' and 'selected' in a and a.get('value') in ('TWD', 'USD', 'JPY', 'HKD', 'CNY'):
            self.currency.append(a['value'])
        if tag == 'span' and 'deal' in (a.get('class') or '').split():
            self.in_deal = True
            self.deals.append('')
        if tag == 'script':
            self.in_script = True

    def handle_endtag(self, tag):
        if tag == 'script':
            self.in_script = False
        if tag == 'span':
            self.in_deal = False

    def handle_data(self, text):
        if self.in_deal:
            self.deals[-1] += text
        if self.in_script:
            for match in re.finditer(r'dataLayer\.push\(\s*(?=\{\s*"event"\s*:\s*"view_item")', text):
                event, _ = json.JSONDecoder().raw_decode(text, match.end())
                self.events.append(event['ecommerce'])


def read_store_price(host, html):
    """Return one verified TWD price for a supported product page, otherwise None."""
    if host not in (QUEEN, DAF) or not isinstance(html, str):
        return None
    try:
        page = _Page()
        page.feed(html)
        page.close()
        canonical, = page.canonical
        if host == QUEEN:
            match = re.fullmatch(r'https://www\.queenshop\.com\.tw/zh-TW/QueenShop/Product\?SaleID=([0-9]+)', canonical)
            if not match or page.fields.get('ContentPlaceHolder1_hidSaleID') != [match[1]]:
                return None
            event, = page.events
            item, = event['items']
            price = item['price']
            if (event['currency'] != 'TWD' or item['item_id'] != match[1] or type(price) is not int
                    or event['value'] != price or page.fields.get('ContentPlaceHolder1_hidProductPrice') != [str(price)]):
                return None
        else:
            if (not re.fullmatch(r'https://www\.daf-shoes\.com/product/show/[0-9]+/[0-9]+/?', canonical)
                    or page.currency != ['TWD']):
                return None
            deal, = page.deals
            match = re.fullmatch(r'\s*NT\$\s*([1-9][0-9]{0,7}|[1-9][0-9]{0,2}(?:,[0-9]{3}){1,2})\s*', deal)
            if not match:
                return None
            price = int(match[1].replace(',', ''))
        return price if 0 < price < 100_000_000 else None
    except (KeyError, TypeError, ValueError, RecursionError):
        return None
