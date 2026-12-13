import json
from pathlib import Path
import unittest
from unittest.mock import patch
from scripts import refresh_catalog as catalog


class CatalogTests(unittest.TestCase):
    def test_curated_links(self):
        items = []
        for path in (Path(__file__).resolve().parents[1]/'scripts').glob('catalog-*.json'):
            items.extend(json.loads(path.read_text(encoding='utf-8-sig')))
        self.assertGreaterEqual(len(set(i['brand'] for i in items)),20)
        self.assertEqual(len(items),len(set(i['url'] for i in items)))
        for i in items:
            self.assertTrue(i['url'].startswith('https://'))
            self.assertTrue(i['source'].startswith('https://'))
            self.assertTrue(not i.get('image') or i['image'].startswith('https://'))
            self.assertIn(i['category'], ['上衣','下身','外套','洋裝','鞋履','配件','包款'])
            self.assertRegex(i['colorHex'], r'^#[\da-fA-F]{6}$')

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
