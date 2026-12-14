import unittest
from scripts.store_prices import read_store_price


QUEEN = 'www.queenshop.com.tw'
DAF = 'www.daf-shoes.com'
QUEEN_PAGE = """
<link rel="canonical" href="https://www.queenshop.com.tw/zh-TW/QueenShop/Product?SaleID=01099533">
<input type="hidden" id="ContentPlaceHolder1_hidSaleID" value="01099533">
<input type="hidden" id="ContentPlaceHolder1_hidProductPrice" value="245">
<script>dataLayer.push({"event":"view_item","ecommerce":{"currency":"TWD","value":245,
"items":[{"item_id":"01099533","price":245}]}});</script>"""
DAF_PAGE = """
<link rel="canonical" href="https://www.daf-shoes.com/product/show/8947/1525/">
<div class="pt-info__price"><span class="deal">NT$ 1790</span>
<span class="original">NT$ 3580</span></div>
<select><option value="TWD" selected>NT$</option><option value="USD">US$</option></select>"""


class StorePriceTests(unittest.TestCase):
    def test_price(self):
        self.assertEqual(read_store_price(QUEEN, QUEEN_PAGE), 245)
        self.assertEqual(read_store_price(DAF, DAF_PAGE), 1790)
        self.assertEqual(read_store_price(DAF, DAF_PAGE.replace('1790', '1,790')), 1790)

    def test_queen_requires_same_single_item_and_price(self):
        for before, after in [('TWD', 'USD'), ('SaleID=01', 'SaleID=02'), ('value="245"', 'value="999"'),
                              ('"price":245', '"price":244'), ('"items":[', '"items":[{},'),
                              ('"event"', 'malformed'), ('view_item', 'view_item_list')]:
            self.assertIsNone(read_store_price(QUEEN, QUEEN_PAGE.replace(before, after)))

    def test_daf_ignores_ambiguous_or_foreign_prices(self):
        for value in ['US$ 1790', 'NT$ 0', 'NT$ 17,90', 'NT$ 1,790–1,890', 'NT$ 1790 起']:
            self.assertIsNone(read_store_price(DAF, DAF_PAGE.replace('NT$ 1790', value)))
        self.assertIsNone(read_store_price(DAF, DAF_PAGE.replace('original', 'deal')))
        self.assertIsNone(read_store_price(DAF, DAF_PAGE.replace('TWD', 'HKD')))
        self.assertIsNone(read_store_price(DAF, DAF_PAGE.replace('/show/', '/list/')))

    def test_exact_host_only(self):
        for host, page in [(DAF, DAF_PAGE), (QUEEN, QUEEN_PAGE)]:
            self.assertIsNone(read_store_price(host + '.example', page))
            self.assertIsNone(read_store_price(host, page + page))
            self.assertIsNone(read_store_price(host, ''))
            self.assertIsNone(read_store_price(host, None))
