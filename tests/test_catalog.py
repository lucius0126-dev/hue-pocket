import json
from collections import Counter
from pathlib import Path
import unittest
from unittest.mock import patch
from scripts import refresh_catalog as catalog


class CatalogTests(unittest.TestCase):
    def test_curated_links(self):
        items = []
        for path in (Path(__file__).resolve().parents[1]/'scripts').glob('catalog-*.json'):
            items.extend(json.loads(path.read_text(encoding='utf-8-sig')))
        counts = Counter(i['brand'] for i in items if not i.get('verifyPhoto'))
        self.assertGreaterEqual(len(counts), 40)
        self.assertTrue(all(n >= 10 for n in counts.values()))
        self.assertEqual(len(items),len(set(i['url'] for i in items)))
        self.assertEqual(len(items),len(set(i['image'] for i in items)))
        for i in items:
            self.assertTrue(i['url'].startswith('https://'))
            self.assertTrue(i['source'].startswith('https://'))
            self.assertTrue(i['image'].startswith('https://'))
            self.assertIn(i['category'], ['上衣','下身','外套','洋裝','鞋履','配件','包款'])
            self.assertRegex(i['colorHex'], r'^#[\da-fA-F]{6}$')

    def test_latest_brands_are_in_the_published_catalog(self):
        root = Path(__file__).resolve().parents[1]
        rows = list(catalog.catalog_rows(root))
        self.assertEqual(len(rows), sum(len(json.loads(p.read_text(encoding='utf-8-sig')))
                                      for p in (root/'scripts').glob('catalog-*.json')))
        added = [r for r in rows if r.get('newBrand')]
        counts = Counter(i['brand'] for i in added)
        self.assertEqual(len(counts), 20)
        self.assertTrue(all(n >= 20 for n in counts.values()))
        self.assertFalse(set(counts) & {r['brand'] for r in rows if not r.get('newBrand')})
        for r in added:
            self.assertIn(r['group'], ('fashion','luxury','sport'))
            self.assertEqual(r['currency'], 'TWD')
            self.assertGreater(r['price'], 0)

    def test_robinmay_reads_tw_price_without_changing_saved_product_id(self):
        seed=dict(brand='ROBINMAY',url='https://www.robinmaybag.com/product/bag',currency='TWD',price=1880)
        tw='https://www.robinmaybag.com/tw/zh-hant/product/bag'
        html='<script type="application/ld+json">'+json.dumps({
            '@type':'Product','name':'bag','offers':{'price':1980,'priceCurrency':'TWD'}
        })+'</script>'
        for dst,price in [(tw,1980),(tw+'-other',1880)]:
            with patch.object(catalog,'fetch',return_value=(html,dst)) as fetch:
                row=catalog.update(seed,{},'today',{'www.robinmaybag.com':None})
                fetch.assert_called_once_with(tw)
                self.assertEqual((row['url'],row['price']),(seed['url'],price))

    def test_variants_and_currency(self):
        markup = '<script type="application/ld+json">'+json.dumps({
           '@type':'ProductGroup','name':'鞋', 'hasVariant':[
               {'offers':{'price':3190,'priceCurrency':'TWD','availability':'https://schema.org/InStock'}},
               {'offers':{'price':3190,'priceCurrency':'TWD','availability':'https://schema.org/OutOfStock'}}
           ]})+'</script>'
        self.assertEqual(catalog.read_product(markup,'TWD')['price'],3190)
        self.assertEqual(catalog.read_product(markup,'TWD')['availability'],'available')
        self.assertNotIn('price',catalog.read_product(markup,'USD'))

    def test_no_guessing_after_errors_or_redirects(self):
        seed={'url':'https://example.com/a','brand':'test','price':100,'currency':'TWD'}
        last={**seed,'priceAt':'yesterday','price':90}
        for result in [('Access Denied',seed['url']),('<title>Other</title>','https://example.com/b')]:
            with patch.object(catalog,'fetch',return_value=result):
                row=catalog.update(seed,last,'today',{'example.com':None})
                self.assertEqual((row['price'],row['priceAt'],row['state']),(90,'yesterday','reference'))
                self.assertEqual(row['availability'],'unknown')

    def test_fresh_price_does_not_override_reviewed_image_with_a_different_colour(self):
        seed = dict(brand='test', url='https://example.com/a', currency='TWD',
                    price=120, image='https://example.com/item-red.png')
        markup = '<script type="application/ld+json">' + json.dumps({
            '@type': 'Product', 'name': 'item', 'image':'https://example.com/item-blue.png',
            'offers': {'price':100, 'priceCurrency':'TWD'}
        }) + '</script>'
        with patch.object(catalog, 'fetch', return_value=(markup, seed['url'])):
            row = catalog.update(seed, {}, 'today', {'example.com':None})
        self.assertEqual((row['price'], row['priceAt'], row['image']), (100,'today',seed['image']))
