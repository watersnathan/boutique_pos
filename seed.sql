-- Sample data. Demo PINs: Owner 1234, Amina 1111, Grace 2222. CHANGE THEM after first login (Team page).
INSERT INTO users (name, role, pin_hash, commission_rate, discount_cap_pct)
SELECT * FROM (VALUES
  ('Owner',  'owner', '$2b$10$cTskd.tLhpIH9bimBjGdk.mCa7bxSo.NnNYhZNLuVV3BUzTp.rFcq', 0.05::numeric, NULL::numeric),
  ('Amina',  'staff', '$2b$10$OacUcslZLqa5EyWxkoe2n.imHHeYjpfSB716m3DMESsUgZ3wrOWA.', 0.05::numeric, NULL::numeric),
  ('Grace',  'staff', '$2b$10$T8mkMOrsyiAW7bC5IEN9Pugk3O0s1tJlTqIWfEhGecauYtKf18u2S', 0.05::numeric, 15::numeric)
) v(name, role, pin_hash, commission_rate, discount_cap_pct)
WHERE NOT EXISTS (SELECT 1 FROM users);

INSERT INTO products (sku, name, category, brand, style_detail, color, size, cost_price, selling_price, stock_qty, low_stock_threshold) VALUES
 ('ZAR-SHT-LS-WHT-S','Classic Oxford Shirt','Shirts','Zara','Long Sleeve','White','S',28000,65000,6,3),
 ('ZAR-SHT-LS-WHT-M','Classic Oxford Shirt','Shirts','Zara','Long Sleeve','White','M',28000,65000,8,3),
 ('ZAR-SHT-LS-WHT-L','Classic Oxford Shirt','Shirts','Zara','Long Sleeve','White','L',28000,65000,2,3),
 ('ZAR-SHT-SS-BLU-M','Linen Camp Shirt','Shirts','Zara','Short Sleeve','Blue','M',24000,55000,5,3),
 ('MNG-DRS-SL-RED-S','Satin Slip Dress','Dresses','Mango','Sleeveless','Red','S',48000,110000,4,3),
 ('MNG-DRS-SL-RED-M','Satin Slip Dress','Dresses','Mango','Sleeveless','Red','M',48000,110000,3,3),
 ('MNG-DRS-LS-BLK-M','Wrap Midi Dress','Dresses','Mango','Long Sleeve','Black','M',55000,125000,5,3),
 ('MNG-DRS-LS-BLK-L','Wrap Midi Dress','Dresses','Mango','Long Sleeve','Black','L',55000,125000,0,3),
 ('LOC-DRS-SS-GRN-M','Kitenge Shift Dress','Dresses','Local Label','Short Sleeve','Green','M',30000,75000,7,3),
 ('LOC-TRS-TLR-BLK-32','Tailored Trousers','Trousers','Local Label','Tailored','Black','32',35000,80000,6,3),
 ('LOC-TRS-TLR-BLK-34','Tailored Trousers','Trousers','Local Label','Tailored','Black','34',35000,80000,4,3),
 ('ZAR-TRS-WID-BGE-M','Wide-Leg Trousers','Trousers','Zara','Wide Leg','Beige','M',40000,92000,5,3),
 ('MNG-SKT-PLT-NVY-S','Pleated Midi Skirt','Skirts','Mango','Pleated','Navy','S',32000,70000,3,3),
 ('MNG-SKT-PLT-NVY-M','Pleated Midi Skirt','Skirts','Mango','Pleated','Navy','M',32000,70000,6,3),
 ('LOC-TOP-CRP-PNK-S','Ribbed Crop Top','Tops','Local Label','Cropped','Pink','S',12000,30000,10,4),
 ('LOC-TOP-SL-WHT-M','Cotton Tank Top','Tops','Local Label','Sleeveless','White','M',9000,25000,12,4),
 ('ZAR-SHO-BLK-38','Block Heel Sandals','Shoes','Zara','','Black','38',45000,98000,3,2),
 ('ZAR-SHO-BLK-40','Block Heel Sandals','Shoes','Zara','','Black','40',45000,98000,4,2),
 ('LOC-ACC-BRN-OS','Leather Belt','Accessories','Local Label','','Brown','One Size',8000,22000,9,3)
ON CONFLICT (sku) DO NOTHING;

INSERT INTO stock_movements (product_id, kind, qty_change, qty_after, note)
SELECT id, 'initial', stock_qty, stock_qty, 'Seed data' FROM products
WHERE NOT EXISTS (SELECT 1 FROM stock_movements);

INSERT INTO expenses (expense_date, category, description, amount) VALUES
 (CURRENT_DATE, 'Packaging', 'Gift bags and tissue paper', 35000),
 (CURRENT_DATE, 'Transport', 'Boda delivery to customer', 15000);
