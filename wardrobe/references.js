// Official reference for each silhouette. Illustration palettes are independent of store inventory.
const products = {
  top: [
    ["UNIQLO","Oxford Long-Sleeve Shirt","https://www.uniqlo.com/us/en/products/E462188-001/00"],
    ["UNIQLO","U Crew Neck T-Shirt","https://www.uniqlo.com/us/en/products/E455758-001/00"],
    ["H&M","Fine-Knit V-Neck Sweater","https://www2.hm.com/en_us/productpage.1262846001.html"],
    ["H&M","Long-Sleeved Boat-Neck Top","https://www2.hm.com/en_us/productpage.1351927003.html"],
    ["H&M","Half-Zip Sweatshirt","https://www2.hm.com/en_us/productpage.1315600001.html"],
  ],
  bottom: [
    ["UNIQLO","Wide-Fit Pleated Pants","https://www.uniqlo.com/us/en/products/E460311-001/00"],
    ["Levi’s","Ribcage Straight Ankle","https://www.levi.com/US/en_US/clothing/women/jeans/straight/ribcage-straight-ankle-womens-jeans/p/726930282"],
    ["H&M","Pleated Midi Skirt","https://www2.hm.com/en_us/productpage.1306983003.html"],
    ["H&M","A-Line Midi Skirt","https://www2.hm.com/en_us/productpage.1290883004.html"],
    ["UNIQLO","Easy Cargo Pants","https://www.uniqlo.com/us/en/products/E468642-000/00"],
  ],
  outer: [
    ["H&M","Single-Breasted Blazer","https://www2.hm.com/en_us/productpage.1315258002.html"],
    ["Levi’s","Original Trucker Jacket","https://www.levi.com/US/en_US/clothing/women/outerwear/original-trucker-jacket/p/299450038"],
    ["UNIQLO","Soufflé Yarn Short Cardigan","https://www.uniqlo.com/us/en/products/E451684-000/00"],
    ["Burberry","Kensington Heritage Trench","https://uk.burberry.com/mid-length-kensington-heritage-trench-coat-p81172431"],
    ["UNIQLO","BLOCKTECH Parka","https://www.uniqlo.com/us/en/products/E465470-000/00"],
  ],
  dress: [
    ["H&M","Tie-Belt Shirt Dress","https://www2.hm.com/en_us/productpage.1331435003.html"],
    ["UNIQLO","AIRism Cotton T-Shirt Dress","https://www.uniqlo.com/us/en/products/E464784-000/00"],
    ["DVF","Jeanne Wrap Dress","https://www.dvf.com/products/jeanne-wrap-dress-in-twigs-green"],
    ["H&M","Square-Neck Flared Dress","https://www2.hm.com/en_us/productpage.1358250003.html"],
    ["H&M","Denim Dungaree Dress","https://th.hm.com/en/products/denim-dungaree-dress-1335292001"],
  ],
  shoes: [
    ["Gucci","Jordaan","https://www.gucci.com/us/en/pr/women/shoes-for-women/loafers-lace-ups-for-women/flat-loafers-for-women/womens-gucci-jordaan-loafer-p-786016AADCW2212"],
    ["adidas","Stan Smith","https://www.adidas.com/us/stan-smith-shoes/B24105.html"],
    ["Prada","Monolith Mary Janes","https://www.prada.com/ww/en/p/brushed-leather-monolith-mary-janes/1F080O_B4L_F0002_F_G055"],
    ["CELINE","Slip-on Ankle Boot","https://www.celine.com/en-us/women/shoes/boots-and-ankle-boots/slip-on-ankle-boot-365625265C.38NO.35.html"],
    ["Salomon","XT-6","https://www.salomon.com/en-us/product/xt-6-lg4239/L47866100"],
  ],
  bag: [
    ["Longchamp","Le Pliage Original L","https://www.longchamp.com/us/en/products/tote-bag-l-L1899089001.html"],
    ["UNIQLO","Round Mini Shoulder Bag","https://www.uniqlo.com/us/en/products/E478708-000/00"],
    ["CHANEL","Small Flap Bag","https://www.chanel.com/us/fashion/p/AS6625B2621494305/small-flap-bag-lambskin-calfskin-gold-tone-metal/"],
    ["Hermès","Kelly","https://www.hermes.com/us/en/content/106196-kelly/"],
    ["Prada","Re-Nylon Backpack","https://www.prada.com/us/en/p/re-nylon-backpack/1BZ039_RV44_F0002_V_DMM"],
  ],
  accessory: [
    ["Gucci","Horsebit Thin Belt","https://www.gucci.com/us/en/pr/women/accessories-for-women/belts-for-women/thin-belt-with-horsebit-buckle-p-A006LP1J70G2714"],
    ["UNIQLO","Twill Cap","https://www.uniqlo.com/us/en/products/E445077-001/00"],
    ["Hermès","Brides de Gala au Fil de Soie 90","https://www.hermes.com/us/en/product/brides-de-gala-au-fil-de-soie-scarf-90-H004310Sv09/"],
    ["CELINE","Triomphe 01","https://www.celine.com/en-us/women/sunglasses/oval/triomphe-01-sunglasses-4S194CPLB.38NO.html"],
    ["Prada","Re-Nylon Bucket Hat","https://www.prada.com/us/en/p/re-nylon-bucket-hat/1HC137_2DMI_F0002"],
  ],
};

export function referenceFor({kind,shape,ref}) {
  if (ref) return ref;
  const product = products[kind]?.[shape];
  if (!product) return null;
  const [brand,model,url] = product;
  return {brand,model,url};
}
