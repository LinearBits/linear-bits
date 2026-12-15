-- Migration: Seed platform-wide ERP reference catalogs (units of measure, currencies,
-- POS cash transaction reasons, role templates, and operational task templates).
-- Rows carry tenant_id = NULL, company_id = NULL and are visible across workspaces
-- via each table's tenant_isolation_platform_seeded_select policy and FlagGlobal.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

-- 1. Platform units of measure (50 built-in base and derived units; base units first for validate_uom_base_reference)
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('67d5f88e-b831-5fb7-9151-7b0d32e926e9', NULL, NULL, 'UNIT', 'Unit', 'unit', 'quantity', true, NULL, NULL, 1, 'Single item or piece', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('e264b897-71cf-5ea6-85b7-76c57cc49c55', NULL, NULL, 'EACH', 'Each', 'ea', 'quantity', true, NULL, NULL, 1, 'Individual item', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('81409bfc-bc39-59b6-9b13-23a4b4619ed0', NULL, NULL, 'PIECE', 'Piece', 'pc', 'quantity', true, NULL, NULL, 1, 'Single piece', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('34ba2c46-90b1-5ec7-acb9-c7d175523268', NULL, NULL, 'SET', 'Set', 'set', 'quantity', true, NULL, NULL, 1, 'Collection as a set', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('572ea87d-f5dc-5196-ad31-0905402465da', NULL, NULL, 'KG', 'Kilogram', 'kg', 'weight', true, NULL, NULL, 1, 'Base unit for weight (metric)', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('59abd9d4-b096-5f74-b4cb-e17344c3d1e7', NULL, NULL, 'M', 'Meter', 'm', 'length', true, NULL, NULL, 1, 'Base unit for length (metric)', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('66591f96-f2a4-5d8c-b131-571c8d348619', NULL, NULL, 'L', 'Liter', 'L', 'volume', true, NULL, NULL, 1, 'Base unit for volume (metric)', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('94fae636-2100-5b9c-810c-a3d1bb6192ae', NULL, NULL, 'SQ_M', 'Square Meter', 'm²', 'area', true, NULL, NULL, 1, 'Area measurement', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('c2b2e0db-f982-5e86-a461-6231b4a2b3a6', NULL, NULL, 'HR', 'Hour', 'hr', 'time', true, NULL, NULL, 1, 'Time unit', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('861264c5-1ee3-53bd-b465-29b1c5301053', NULL, NULL, 'BOX', 'Box', 'box', 'quantity', true, NULL, NULL, 1, 'Container unit', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('bfd7924b-88a7-5c58-803c-dd9cff953ea6', NULL, NULL, 'CASE', 'Case', 'case', 'quantity', true, NULL, NULL, 1, 'Shipping case', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('97853588-4af0-5840-abed-9d915ba786f8', NULL, NULL, 'PALLET', 'Pallet', 'plt', 'quantity', true, NULL, NULL, 1, 'Shipping pallet', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('f650aca2-24c2-511e-ab14-2e659aa093ba', NULL, NULL, 'CARTON', 'Carton', 'ctn', 'quantity', true, NULL, NULL, 1, 'Cardboard carton', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('d42ae578-e570-55e2-87f6-ef28fa329977', NULL, NULL, 'PACK', 'Pack', 'pk', 'quantity', true, NULL, NULL, 1, 'Package unit', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('d27d5284-1746-57f4-b697-45fc9db26ead', NULL, NULL, 'BUNDLE', 'Bundle', 'bdl', 'quantity', true, NULL, NULL, 1, 'Bundled items', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('2b8a04c6-2167-5cec-a6bb-51b827b4d6a9', NULL, NULL, 'ROLL', 'Roll', 'roll', 'quantity', true, NULL, NULL, 1, 'Rolled material', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('886f6811-880d-56bd-b097-b9ca98302ab3', NULL, NULL, 'SHEET', 'Sheet', 'sht', 'quantity', true, NULL, NULL, 1, 'Single sheet', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('04ede1b7-f421-5bc3-8c78-5ca46e973a80', NULL, NULL, 'BAG', 'Bag', 'bag', 'quantity', true, NULL, NULL, 1, 'Bag unit', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('e3fe375a-9647-5a2c-b5c2-90ba2819455c', NULL, NULL, 'BOTTLE', 'Bottle', 'btl', 'quantity', true, NULL, NULL, 1, 'Bottle container', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('09ba80bd-dd66-5e59-b6bf-59c12758a3d6', NULL, NULL, 'CAN', 'Can', 'can', 'quantity', true, NULL, NULL, 1, 'Metal can', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('4babdd72-f654-585a-80c0-a33e2f98f9a1', NULL, NULL, 'DRUM', 'Drum', 'drm', 'quantity', true, NULL, NULL, 1, 'Industrial drum', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('63451221-2b1d-50cf-9e30-cbef6ac93990', NULL, NULL, 'DOZEN', 'Dozen', 'doz', 'quantity', false, '67d5f88e-b831-5fb7-9151-7b0d32e926e9', 'Unit', 12, '12 units', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('84886421-0dc9-5cd3-a97f-1806f3c85360', NULL, NULL, 'GROSS', 'Gross', 'gr', 'quantity', false, '67d5f88e-b831-5fb7-9151-7b0d32e926e9', 'Unit', 144, '144 units (12 dozen)', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('a8c8745c-e362-5e7f-9ae7-2e36fdaf7b16', NULL, NULL, 'PAIR', 'Pair', 'pr', 'quantity', false, '67d5f88e-b831-5fb7-9151-7b0d32e926e9', 'Unit', 2, 'Set of two', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('ab450a4b-a353-5ed3-9cb9-63a67762bc3a', NULL, NULL, 'G', 'Gram', 'g', 'weight', false, '572ea87d-f5dc-5196-ad31-0905402465da', 'Kilogram', 0.001, '1/1000 of a kilogram', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('d2890325-ac62-5bd6-bd49-dfcfbc586e85', NULL, NULL, 'MG', 'Milligram', 'mg', 'weight', false, '572ea87d-f5dc-5196-ad31-0905402465da', 'Kilogram', 0.000001, '1/1000000 of a kilogram', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('a99298cf-3957-5145-a317-54890849c843', NULL, NULL, 'TON', 'Metric Ton', 't', 'weight', false, '572ea87d-f5dc-5196-ad31-0905402465da', 'Kilogram', 1000, '1000 kilograms', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('31a04aeb-acc6-55d5-8720-8aace412a62c', NULL, NULL, 'LB', 'Pound', 'lb', 'weight', false, '572ea87d-f5dc-5196-ad31-0905402465da', 'Kilogram', 0.453592, 'Imperial weight unit', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('757411f1-4217-5a15-8ef6-1103e3a3ee63', NULL, NULL, 'OZ', 'Ounce', 'oz', 'weight', false, '572ea87d-f5dc-5196-ad31-0905402465da', 'Kilogram', 0.0283495, '1/16 of a pound', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('e37b9706-6b2a-5f5f-b155-feaee561a5b5', NULL, NULL, 'CM', 'Centimeter', 'cm', 'length', false, '59abd9d4-b096-5f74-b4cb-e17344c3d1e7', 'Meter', 0.01, '1/100 of a meter', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('f6890899-8c27-58e7-820c-64eefbf25edc', NULL, NULL, 'MM', 'Millimeter', 'mm', 'length', false, '59abd9d4-b096-5f74-b4cb-e17344c3d1e7', 'Meter', 0.001, '1/1000 of a meter', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('c1266353-23a0-5311-a415-f11c021122cf', NULL, NULL, 'KM', 'Kilometer', 'km', 'length', false, '59abd9d4-b096-5f74-b4cb-e17344c3d1e7', 'Meter', 1000, '1000 meters', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('0511c6f6-c73e-5fd4-a25b-9eceec57d4b1', NULL, NULL, 'IN', 'Inch', 'in', 'length', false, '59abd9d4-b096-5f74-b4cb-e17344c3d1e7', 'Meter', 0.0254, 'Imperial length unit', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('f1500de9-0e3e-5db1-a4cd-acdab2e0ed1a', NULL, NULL, 'FT', 'Foot', 'ft', 'length', false, '59abd9d4-b096-5f74-b4cb-e17344c3d1e7', 'Meter', 0.3048, '12 inches', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('cf511438-0dc1-586f-be79-b5c9cdf93d91', NULL, NULL, 'YD', 'Yard', 'yd', 'length', false, '59abd9d4-b096-5f74-b4cb-e17344c3d1e7', 'Meter', 0.9144, '3 feet', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('a7f6b138-cf70-5eec-97cd-c65f33020a38', NULL, NULL, 'MILE', 'Mile', 'mi', 'length', false, '59abd9d4-b096-5f74-b4cb-e17344c3d1e7', 'Meter', 1609.34, '5280 feet', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('f8f8146e-db18-5a47-b586-138e8807aa53', NULL, NULL, 'ML', 'Milliliter', 'mL', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.001, '1/1000 of a liter', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('bfbcbcbc-7be4-5a26-9bf6-286e394310dd', NULL, NULL, 'CL', 'Centiliter', 'cL', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.01, '1/100 of a liter', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('f22ac04a-e2f2-5e9e-93e7-9fa901bb6c0c', NULL, NULL, 'M3', 'Cubic Meter', 'm³', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 1000, '1000 liters', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('8068004f-515f-5163-8585-59ac1b2a30cd', NULL, NULL, 'GAL', 'Gallon (US)', 'gal', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 3.78541, 'US liquid gallon', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('9765a187-d469-537d-a865-3dab892ba4a7', NULL, NULL, 'QT', 'Quart', 'qt', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.946353, '1/4 of a gallon', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('360e2440-29ff-53b0-9faf-afcf70d36532', NULL, NULL, 'PT', 'Pint', 'pt', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.473176, '1/2 of a quart', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('28856bc1-a506-5d46-af56-5e9ffc1159fa', NULL, NULL, 'CUP', 'Cup', 'cup', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.236588, '1/2 of a pint', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('7fed048a-da9a-5696-abed-f9eb270ed2a4', NULL, NULL, 'FLOZ', 'Fluid Ounce', 'fl oz', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.0295735, 'US fluid ounce', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('afa99265-eb90-5b61-84de-9d7b50c23a49', NULL, NULL, 'TBSP', 'Tablespoon', 'tbsp', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.0147868, '1/2 fluid ounce', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('864edd32-688e-55fc-ba4e-e847cf6b7d8b', NULL, NULL, 'TSP', 'Teaspoon', 'tsp', 'volume', false, '66591f96-f2a4-5d8c-b131-571c8d348619', 'Liter', 0.00492892, '1/3 tablespoon', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('4d92072b-c5e1-5172-bb87-e00ed2950be8', NULL, NULL, 'SQ_FT', 'Square Foot', 'ft²', 'area', false, '94fae636-2100-5b9c-810c-a3d1bb6192ae', 'Square Meter', 0.092903, 'Area measurement (imperial)', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('b2f15032-02f8-5484-9d0b-6252bc758efc', NULL, NULL, 'MIN', 'Minute', 'min', 'time', false, 'c2b2e0db-f982-5e86-a461-6231b4a2b3a6', 'Hour', 0.0166667, '1/60 of an hour', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('c181c2c0-5eb0-5896-959e-de7a81039229', NULL, NULL, 'DAY', 'Day', 'day', 'time', false, 'c2b2e0db-f982-5e86-a461-6231b4a2b3a6', 'Hour', 24, '24 hours', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO unit_of_measures (id, tenant_id, company_id, code, name, abbreviation, uom_type, is_base_unit, base_unit_id, base_unit_name, conversion_factor, description, is_active, is_system, archived, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('fece5afd-a9d8-5822-bd45-003bff01b70b', NULL, NULL, 'REAM', 'Ream', 'rm', 'quantity', false, '886f6811-880d-56bd-b097-b9ca98302ab3', 'Sheet', 500, '500 sheets', true, true, false, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;

-- 2. Platform ISO currencies
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('USD', NULL, NULL, 'USD', 'US Dollar', '$', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('EUR', NULL, NULL, 'EUR', 'Euro', '€', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('GBP', NULL, NULL, 'GBP', 'British Pound', '£', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('CAD', NULL, NULL, 'CAD', 'Canadian Dollar', 'C$', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('AUD', NULL, NULL, 'AUD', 'Australian Dollar', 'A$', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('CHF', NULL, NULL, 'CHF', 'Swiss Franc', 'Fr.', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('CNY', NULL, NULL, 'CNY', 'Chinese Yuan', '¥', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('SAR', NULL, NULL, 'SAR', 'Saudi Riyal', 'SR', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('AED', NULL, NULL, 'AED', 'UAE Dirham', 'DH', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('KWD', NULL, NULL, 'KWD', 'Kuwaiti Dinar', 'KD', 3, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('QAR', NULL, NULL, 'QAR', 'Qatari Rial', 'QR', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('EGP', NULL, NULL, 'EGP', 'Egyptian Pound', 'E£', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('JPY', NULL, NULL, 'JPY', 'Japanese Yen', '¥', 0, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('INR', NULL, NULL, 'INR', 'Indian Rupee', '₹', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('BHD', NULL, NULL, 'BHD', 'Bahraini Dinar', 'BD', 3, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('OMR', NULL, NULL, 'OMR', 'Omani Rial', 'OMR', 3, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('JOD', NULL, NULL, 'JOD', 'Jordanian Dinar', 'JD', 3, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('TRY', NULL, NULL, 'TRY', 'Turkish Lira', '₺', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO currencies (id, tenant_id, company_id, code, name, symbol, decimal_places, is_active, is_system, version, created_at, updated_at) VALUES ('MAD', NULL, NULL, 'MAD', 'Moroccan Dirham', 'MAD', 2, true, true, 1, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;

-- 3. Platform POS cash transaction reasons
INSERT INTO cash_transaction_reasons (id, tenant_id, company_id, code, name, reason_type, label, description, display_order, is_active, is_system, version, raw_payload, created_at, updated_at) VALUES ('0099fbef-3ffc-5445-a9ab-cb01a4664c6e', NULL, NULL, 'CASH_IN', 'Cash in (opening / bank)', 'cash_in', 'Change fund', 'Float added from the safe or bank', 1, true, true, 1, '{}'::jsonb, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO cash_transaction_reasons (id, tenant_id, company_id, code, name, reason_type, label, description, display_order, is_active, is_system, version, raw_payload, created_at, updated_at) VALUES ('307eb9d4-a5a0-532a-925b-4c1dbacaefe8', NULL, NULL, 'CASH_OUT', 'Cash out (paid out / bank)', 'cash_out', 'Safe drop', 'Cash moved to the safe or bank', 2, true, true, 1, '{}'::jsonb, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO cash_transaction_reasons (id, tenant_id, company_id, code, name, reason_type, label, description, display_order, is_active, is_system, version, raw_payload, created_at, updated_at) VALUES ('b95d6709-96d3-53a3-8c2a-2adcf0405327', NULL, NULL, 'ROUNDING', 'Rounding adjustment', 'both', 'Rounding adjustment', 'Small coin differences', 3, true, true, 1, '{}'::jsonb, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO cash_transaction_reasons (id, tenant_id, company_id, code, name, reason_type, label, description, display_order, is_active, is_system, version, raw_payload, created_at, updated_at) VALUES ('8dce83fd-74d2-5531-8d28-fbb1147b8673', NULL, NULL, 'OTHER', 'Other', 'both', 'Other', 'The till asks for a note', 4, false, true, 1, '{}'::jsonb, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;

-- 4. Platform role templates
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('2a124227-b9ae-5149-8a66-4f2d2fa7dce3', NULL, NULL, 'Sales Manager', 'sales_manager', 'Manages sales operations, team, and customer relationships', 'sales', 'manager', '{"access_control":{"view":true},"accounting":{"view":true},"accounts":{"view":true},"accounts_payable":{"view":true},"accounts_receivable":{"view":true},"api_documentation":{"view":true},"appointments":{"view":true},"approvals":{"view":true},"asset_categories":{"view":true},"audit_logs":{"view":true},"automation":{"view":true},"b2b_contracts":{"view":true},"b2b_tiers":{"view":true},"benefit_enrollments":{"view":true},"benefit_plans":{"view":true},"billing":{"view":true},"booking_services":{"view":true},"budget_lines":{"view":true},"cashier_sessions":{"view":true},"commission_entries":{"view":true},"commission_rules":{"view":true},"companies":{"view":true},"customer_loyalties":{"view":true},"customer_loyalty":{"view":true},"customer_subscriptions":{"view":true},"customers":{"edit":true,"view":true,"create":true,"export":true},"dashboard":{"view":true,"export":true},"departments":{"view":true},"depreciation_entries":{"view":true},"depreciation_schedules":{"view":true},"documents":{"view":true},"employees":{"view":true},"end_of_day_reports":{"view":true},"event_sessions":{"view":true},"events":{"view":true},"finance":{"view":true},"fixed_assets":{"view":true},"forecast_models":{"view":true},"forecast_predictions":{"view":true},"gift_cards":{"view":true},"goods_receipts":{"view":true},"hr":{"view":true},"import_history":{"view":true},"inventory":{"view":true},"invitation":{"view":true},"invoices":{"view":true},"issued_tickets":{"view":true},"job_applications":{"view":true},"job_postings":{"view":true},"journals":{"view":true},"loyalty_accounts":{"view":true},"loyalty_ledgers":{"view":true},"loyalty_programs":{"view":true},"members":{"view":true},"membership_tiers":{"view":true},"modules":{"view":true},"notifications":{"view":true},"operations":{"view":true},"pay_stubs":{"view":true},"payments":{"view":true},"performance_goals":{"view":true},"performance_reviews":{"view":true},"pos":{"view":true,"access":true},"sales":{"void":true,"edit":true,"view":true,"create":true},"pos_configuration":{"view":true},"pos_reconciliation":{"view":true},"price_lists":{"view":true},"products":{"view":true,"export":true},"projects":{"view":true},"promotions":{"view":true},"purchase_orders":{"view":true},"receipts":{"view":true},"registers":{"view":true},"reports":{"view":true,"export":true},"reservations":{"view":true},"returns":{"view":true,"create":true},"rma_items":{"view":true},"rma_requests":{"view":true},"schedules":{"view":true},"settings":{"view":true},"shifts":{"view":true},"singletons":{"view":true},"stock_counts":{"view":true},"stock_movements":{"view":true},"stock_transfers":{"view":true},"subscriptions":{"view":true},"suppliers":{"view":true},"support_articles":{"view":true},"support_cases":{"view":true},"table_layouts":{"view":true},"tasks":{"view":true},"tax":{"view":true},"taxrule":{"view":true},"tax_zones":{"view":true},"template":{"view":true},"templates":{"view":true},"ticket_comments":{"view":true},"ticket_types":{"view":true},"tickets":{"view":true},"timesheet_entries":{"view":true},"timesheets":{"view":true},"tip_entries":{"view":true},"tips_reports":{"view":true},"training_courses":{"view":true},"training_enrollments":{"view":true},"user_sessions":{"view":true},"users":{"view":true},"vendor_contracts":{"view":true},"vendors":{"view":true},"warehouse":{"view":true},"webhook":{"view":true},"widget_builder":{"view":true},"widget_catalog":{"view":true},"workflows":{"view":true},"production":{"view":true},"gift_card_ledgers":{"view":true},"giftcard_ledgers":{"view":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('b5ab894e-0f8b-5120-83c0-8cc1e72b055e', NULL, NULL, 'Inventory Manager', 'inventory_manager', 'Oversees inventory, stock movements, and warehouse operations', 'inventory', 'manager', '{"access_control":{"view":true},"accounting":{"view":true},"accounts":{"view":true},"accounts_payable":{"view":true},"accounts_receivable":{"view":true},"api_documentation":{"view":true},"appointments":{"view":true},"approvals":{"view":true},"asset_categories":{"view":true},"audit_logs":{"view":true},"automation":{"view":true},"b2b_contracts":{"view":true},"b2b_tiers":{"view":true},"benefit_enrollments":{"view":true},"benefit_plans":{"view":true},"billing":{"view":true},"booking_services":{"view":true},"budget_lines":{"view":true},"cashier_sessions":{"view":true},"commission_entries":{"view":true},"commission_rules":{"view":true},"companies":{"view":true},"customer_loyalties":{"view":true},"customer_loyalty":{"view":true},"customer_subscriptions":{"view":true},"customers":{"view":true},"dashboard":{"view":true,"export":true},"departments":{"view":true},"depreciation_entries":{"view":true},"depreciation_schedules":{"view":true},"documents":{"view":true},"employees":{"view":true},"end_of_day_reports":{"view":true},"event_sessions":{"view":true},"events":{"view":true},"finance":{"view":true},"fixed_assets":{"view":true},"forecast_models":{"view":true,"create":true,"edit":true},"forecast_predictions":{"view":true,"export":true},"gift_cards":{"view":true},"goods_receipts":{"view":true},"hr":{"view":true},"import_history":{"view":true},"inventory":{"edit":true,"view":true,"create":true},"stockcount":{"create":true},"stockadjustment":{"create":true},"stocktransfer":{"create":true},"invitation":{"view":true},"invoices":{"view":true},"issued_tickets":{"view":true},"job_applications":{"view":true},"job_postings":{"view":true},"journals":{"view":true},"loyalty_accounts":{"view":true},"loyalty_ledgers":{"view":true},"loyalty_programs":{"view":true},"members":{"view":true},"membership_tiers":{"view":true},"modules":{"view":true},"notifications":{"view":true},"operations":{"view":true},"pay_stubs":{"view":true},"payments":{"view":true},"performance_goals":{"view":true},"performance_reviews":{"view":true},"pos":{"view":true},"pos_configuration":{"view":true},"pos_reconciliation":{"view":true},"price_lists":{"view":true},"products":{"edit":true,"view":true,"create":true,"export":true,"import":true},"projects":{"view":true},"promotions":{"view":true},"purchase_orders":{"view":true,"create":true,"approve":true},"receipts":{"view":true},"registers":{"view":true},"reports":{"view":true,"export":true},"reservations":{"view":true},"returns":{"view":true},"rma_items":{"view":true},"rma_requests":{"view":true},"sales":{"view":true},"schedules":{"view":true},"settings":{"view":true},"shifts":{"view":true},"singletons":{"view":true},"stock_counts":{"view":true},"stock_movements":{"edit":true,"view":true,"create":true},"stock_transfers":{"edit":true,"view":true,"create":true,"approve":true},"subscriptions":{"view":true},"suppliers":{"edit":true,"view":true,"create":true},"support_articles":{"view":true},"support_cases":{"view":true},"table_layouts":{"view":true},"tasks":{"view":true},"tax":{"view":true},"taxrule":{"view":true},"tax_zones":{"view":true},"template":{"view":true},"templates":{"view":true},"ticket_comments":{"view":true},"ticket_types":{"view":true},"tickets":{"view":true},"timesheet_entries":{"view":true},"timesheets":{"view":true},"tip_entries":{"view":true},"tips_reports":{"view":true},"training_courses":{"view":true},"training_enrollments":{"view":true},"user_sessions":{"view":true},"users":{"view":true},"vendor_contracts":{"view":true},"vendors":{"view":true},"warehouse":{"view":true,"manage":true},"webhook":{"view":true},"widget_builder":{"view":true},"widget_catalog":{"view":true},"workflows":{"view":true},"production":{"view":true},"gift_card_ledgers":{"view":true},"giftcard_ledgers":{"view":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('ef29628b-1974-5b8d-b504-24189714c90a', NULL, NULL, 'Senior Accountant', 'senior_accountant', 'Full accounting access with posting and reconciliation', 'finance', 'accountant', '{"reports":{"view":true,"export":true},"invoices":{"view":true},"journals":{"edit":true,"post":true,"view":true,"create":true},"customers":{"view":true},"dashboard":{"view":true,"export":true},"suppliers":{"view":true},"accounting":{"edit":true,"post":true,"view":true,"create":true},"trial_balance":{"view":true,"export":true},"general_ledger":{"view":true,"export":true},"chart_of_accounts":{"edit":true,"view":true,"create":true},"accounts_receivable":{"edit":true,"view":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('145c3d5a-109b-5e76-878b-6064185ad667', NULL, NULL, 'Store Supervisor', 'store_supervisor', 'Supervises daily store operations and staff', 'operations', 'supervisor', '{"pos":{"view":true,"access":true},"sales":{"edit":true,"view":true,"create":true},"returns":{"create":true,"view":true,"approve":true},"reports":{"view":true},"products":{"view":true},"customers":{"edit":true,"view":true,"create":true},"dashboard":{"view":true},"inventory":{"view":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('17a86b6d-5be4-5664-a362-822799115a28', NULL, NULL, 'Purchasing Clerk', 'purchasing_clerk', 'Handles purchase orders and supplier management', 'operations', 'inventory_staff', '{"products":{"view":true},"inventory":{"view":true},"suppliers":{"edit":true,"view":true,"create":true},"purchasing":{"view":true,"create":true},"goods_receipts":{"edit":true,"view":true,"create":true},"purchase_orders":{"edit":true,"view":true,"create":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('a546fdaa-013f-51d1-9b3e-fca333c8c650', NULL, NULL, 'Store Manager', 'store_manager', 'Complete store operations management', 'management', 'manager', '{"access_control":{"view":true},"accounting":{"view":true},"accounts":{"view":true},"accounts_payable":{"view":true},"accounts_receivable":{"view":true},"api_documentation":{"view":true},"appointments":{"view":true},"approvals":{"view":true},"asset_categories":{"view":true},"audit_logs":{"view":true},"automation":{"view":true},"b2b_contracts":{"view":true},"b2b_tiers":{"view":true},"benefit_enrollments":{"view":true},"benefit_plans":{"view":true},"billing":{"view":true},"booking_services":{"view":true},"budget_lines":{"view":true},"cashier_sessions":{"view":true},"commission_entries":{"view":true},"commission_rules":{"view":true},"companies":{"view":true},"customer_loyalties":{"view":true},"customer_loyalty":{"view":true},"customer_subscriptions":{"view":true},"customers":{"edit":true,"view":true,"create":true},"dashboard":{"view":true,"export":true},"departments":{"view":true},"depreciation_entries":{"view":true},"depreciation_schedules":{"view":true},"documents":{"view":true},"employees":{"view":true},"end_of_day_reports":{"view":true},"event_sessions":{"view":true},"events":{"view":true},"finance":{"view":true},"fixed_assets":{"view":true},"forecast_models":{"view":true,"create":true,"edit":true},"forecast_predictions":{"view":true,"export":true},"gift_cards":{"view":true},"goods_receipts":{"view":true},"hr":{"view":true},"import_history":{"view":true},"inventory":{"edit":true,"view":true,"create":true},"stockcount":{"create":true},"stockadjustment":{"create":true},"invitation":{"view":true},"invoices":{"view":true},"issued_tickets":{"view":true},"job_applications":{"view":true},"job_postings":{"view":true},"journals":{"view":true},"loyalty_accounts":{"view":true},"loyalty_ledgers":{"view":true},"loyalty_programs":{"view":true},"members":{"view":true},"membership_tiers":{"view":true},"modules":{"view":true},"notifications":{"view":true},"operations":{"view":true},"pay_stubs":{"view":true},"payments":{"view":true},"performance_goals":{"view":true},"performance_reviews":{"view":true},"pos":{"view":true,"access":true},"sales":{"void":true,"edit":true,"view":true,"create":true},"cashiersession":{"create":true,"edit":true},"pos_configuration":{"view":true},"pos_reconciliation":{"view":true},"price_lists":{"view":true},"products":{"edit":true,"view":true,"create":true,"export":true},"projects":{"view":true},"promotions":{"view":true},"purchase_orders":{"view":true},"receipts":{"view":true},"registers":{"view":true},"reports":{"view":true,"export":true},"reservations":{"view":true},"returns":{"view":true,"create":true},"rma_items":{"view":true},"rma_requests":{"view":true},"schedules":{"view":true},"settings":{"view":true},"shifts":{"view":true},"singletons":{"view":true},"stock_counts":{"view":true},"stock_movements":{"view":true},"stock_transfers":{"view":true},"subscriptions":{"view":true},"suppliers":{"view":true},"support_articles":{"view":true},"support_cases":{"view":true},"table_layouts":{"view":true},"tasks":{"view":true},"tax":{"view":true},"taxrule":{"view":true},"tax_zones":{"view":true},"template":{"view":true},"templates":{"view":true},"ticket_comments":{"view":true},"ticket_types":{"view":true},"tickets":{"view":true},"timesheet_entries":{"view":true},"timesheets":{"view":true},"tip_entries":{"view":true},"tips_reports":{"view":true},"training_courses":{"view":true},"training_enrollments":{"view":true},"user_sessions":{"view":true},"users":{"view":true},"vendor_contracts":{"view":true},"vendors":{"view":true},"warehouse":{"view":true},"webhook":{"view":true},"widget_builder":{"view":true},"widget_catalog":{"view":true},"workflows":{"view":true},"production":{"view":true},"gift_card_ledgers":{"view":true},"giftcard_ledgers":{"view":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('a4281f1b-68f6-5760-8b00-9710ab95eddd', NULL, NULL, 'Head Cashier', 'head_cashier', 'Senior cashier with supervisor permissions', 'sales', 'supervisor', '{"pos":{"view":true,"access":true},"sales":{"void":true,"edit":true,"view":true,"create":true},"reports":{"view":true},"customers":{"edit":true,"view":true,"create":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('b07e1d83-3818-5549-92bc-837d2e8cb106', NULL, NULL, 'Stock Controller', 'stock_controller', 'Inventory and warehouse management', 'inventory', 'inventory_staff', '{"products":{"edit":true,"view":true,"export":true},"inventory":{"edit":true,"view":true,"create":true},"stockcount":{"view":true,"create":true,"edit":true},"stocktransfer":{"view":true,"create":true,"edit":true},"suppliers":{"view":true},"warehouse":{"view":true,"manage":true},"purchase_orders":{"view":true,"receive":true},"stock_movements":{"edit":true,"view":true,"create":true},"stock_transfers":{"edit":true,"view":true,"create":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('ff8497ba-d8da-5c68-bc15-a1a1332044a1', NULL, NULL, 'Finance Officer', 'finance_officer', 'Accounting and financial operations', 'finance', 'accountant', '{"sales":{"view":true},"reports":{"view":true,"export":true},"invoices":{"view":true},"journals":{"edit":true,"post":true,"view":true,"create":true},"dashboard":{"view":true,"export":true},"accounting":{"edit":true,"post":true,"view":true,"create":true},"general_ledger":{"view":true,"export":true},"chart_of_accounts":{"edit":true,"view":true,"create":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('e1c2e628-8497-5aac-84f3-4141c47e98fc', NULL, NULL, 'Sales Representative', 'sales_rep', 'Field sales and customer management', 'sales', 'sales_rep', '{"reports":{"view":true},"invoices":{"view":true,"create":true},"products":{"view":true},"customers":{"edit":true,"view":true,"create":true,"export":true},"dashboard":{"view":true},"sales_orders":{"edit":true,"view":true,"create":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO role_templates (id, tenant_id, company_id, name, template_code, description, category, base_role_type, permissions, is_system_template, is_active, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('85c4ecce-40aa-5e0f-ae47-5c7cda621708', NULL, NULL, 'Warehouse Supervisor', 'warehouse_supervisor', 'Warehouse operations oversight', 'operations', 'supervisor', '{"reports":{"view":true},"inventory":{"view":true,"edit":true},"stockcount":{"view":true,"create":true,"edit":true},"stocktransfer":{"view":true,"create":true,"edit":true},"warehouse":{"view":true,"manage":true},"stock_counts":{"view":true,"create":true,"approve":true},"purchase_orders":{"view":true,"receive":true},"stock_movements":{"edit":true,"view":true,"create":true},"stock_transfers":{"view":true,"create":true,"approve":true}}'::jsonb, true, true, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;

-- 5. Platform task and operational checklist templates
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('cac6bdc1-f0a7-511c-992b-e547bd101968', NULL, NULL, '👥 Team Meeting', 'Schedule team meetings', 'meeting', NULL, '[Team] Meeting - [Topic]', '## 📅 Meeting Details

**Date:** [TBD]
**Time:** [TBD]
**Duration:** [30-60 mins]
**Location:** [Zoom/Office]

## 📋 Agenda

1. Topic 1 (5 min)
2. Topic 2 (10 min)
3. Topic 3 (15 min)
4. Q&A (5 min)

## 👥 Attendees

- [ ] Person 1
- [ ] Person 2
- [ ] Person 3

## 📝 Pre-Meeting Prep

- Review document X
- Prepare questions

## ✅ Action Items

[To be filled during meeting]', 'medium', 'todo', '{}'::text[], '[]'::jsonb, 1, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('8e4a3b98-bfa0-5037-8f4a-a5686cae2634', NULL, NULL, '🎓 Learning Task', 'Learn new skill or technology', 'general', NULL, 'Learn: [Technology/Skill]', '## 🎓 Learning Goals

What do I want to learn?

## 📚 Resources

- [ ] Official documentation
- [ ] Tutorial 1
- [ ] Tutorial 2
- [ ] Video course
- [ ] Book/article

## 🎯 Learning Milestones

1. [ ] Understand basics
2. [ ] Complete tutorial
3. [ ] Build sample project
4. [ ] Apply to real project

## 💡 Key Takeaways

[Notes and insights]

## 🔗 Useful Links

[Bookmarks and references]', 'low', 'todo', '{}'::text[], '[]'::jsonb, 6, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('4fc576df-194b-5346-9ac9-0647787afeb8', NULL, NULL, '🔍 Code Review', 'Review pull request or code', 'review', NULL, 'Review: [PR/Branch Name]', '## 🔍 Review Checklist

### Code Quality
- [ ] Code follows style guide
- [ ] No obvious bugs
- [ ] Efficient implementation
- [ ] Proper error handling

### Testing
- [ ] Unit tests included
- [ ] Tests pass
- [ ] Edge cases covered

### Documentation
- [ ] Comments where needed
- [ ] README updated
- [ ] API docs updated

## 🔗 PR Link

[Link to PR]

## 💬 Review Notes

[Add comments here]', 'high', 'todo', '{}'::text[], '[]'::jsonb, 1, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('61568b2a-34bb-5cd8-8955-54e01cbd8b1d', NULL, NULL, '📖 Documentation', 'Write or update docs', 'documentation', NULL, 'Docs: [Component/Feature Name]', '## 📖 Documentation Task

What needs to be documented?

## 📚 Sections to Cover

- [ ] Overview
- [ ] Getting Started
- [ ] API Reference
- [ ] Examples
- [ ] Troubleshooting

## 🎯 Target Audience

Who will read this?

## 📝 Content Outline

1. Introduction
2. Main content
3. Advanced topics
4. FAQs

## 🔗 Related Docs

[Links to related documentation]', 'low', 'todo', '{}'::text[], '[]'::jsonb, 3, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('6e23e518-d317-58a0-a2db-6c4990e71728', NULL, NULL, '📊 Research Task', 'Research and analysis', 'documentation', NULL, 'Research: [Topic]', '## 🔍 Research Question

What do we need to find out?

## 🎯 Research Objectives

1. Objective 1
2. Objective 2
3. Objective 3

## 📚 Sources to Review

- Source 1
- Source 2
- Source 3

## 📝 Key Findings

[To be filled during research]

## 💡 Recommendations

[Based on findings]

## 📎 References

[Links and citations]', 'medium', 'todo', '{}'::text[], '[]'::jsonb, 4, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('67da8973-97f1-5d33-9cbc-b17c2c76ec73', NULL, NULL, '🎨 Design Task', 'UI/UX design work', 'general', NULL, 'Design: [Component/Page Name]', '## 🎨 Design Brief

What needs to be designed?

## 🎯 Design Goals

- Goal 1
- Goal 2
- Goal 3

## 👥 Target Users

Who will use this?

## 📱 Platform/Context

Web, Mobile, Desktop?

## 🎨 Design Assets

[Link to Figma/mockups]

## ✅ Deliverables

- [ ] Wireframes
- [ ] High-fidelity mockups
- [ ] Design specs', 'medium', 'todo', '{}'::text[], '[]'::jsonb, 5, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('e8a125dd-b900-51f4-a41a-73d877986755', NULL, NULL, '🚀 Deployment', 'Deploy to production', 'general', NULL, 'Deploy: [Version/Feature]', '## 🚀 Deployment Checklist

### Pre-Deployment
- [ ] All tests pass
- [ ] Code reviewed
- [ ] Staging tested
- [ ] Backup created
- [ ] Rollback plan ready

### Deployment Steps
1. Merge to main
2. Tag release
3. Deploy to production
4. Run smoke tests
5. Monitor logs

### Post-Deployment
- [ ] Verify functionality
- [ ] Check performance
- [ ] Monitor errors
- [ ] Update changelog
- [ ] Notify team

## 📝 Release Notes

[What''s new in this release]', 'urgent', 'todo', '{}'::text[], '[]'::jsonb, 2, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('3d2b60c8-78bc-56fc-9763-754d523a8174', NULL, NULL, '🎯 Sprint Planning', 'Plan sprint tasks', 'meeting', NULL, 'Sprint [#] Planning', '## 🎯 Sprint Goals

What do we want to achieve?

## 📊 Capacity

**Team:** [Team Name]
**Duration:** [2 weeks]
**Total Points:** [40]

## 📋 Proposed Stories

| Story | Priority | Points | Owner |
|-------|----------|--------|-------|
| Story 1 | High | 5 | Alice |
| Story 2 | Medium | 3 | Bob |
| Story 3 | High | 8 | Carol |

## ✅ Acceptance Criteria

- [ ] All critical bugs fixed
- [ ] Feature X deployed
- [ ] Tests passing

## 🚧 Dependencies

[List blockers or dependencies]', 'high', 'todo', '{}'::text[], '[]'::jsonb, 2, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('24e243bd-fea6-5e43-b57e-fe5f12ed9fef', NULL, NULL, '🐛 Bug Report', 'Report and track software bugs', 'bug', NULL, 'Fix: [Brief Bug Description]', '## 🐛 Bug Description

What happened?

## 📋 Steps to Reproduce

1. Go to...
2. Click on...
3. See error

## ✅ Expected Behavior

What should happen?

## 📸 Screenshots

[Add screenshots here]

## 🔍 Additional Context

Browser, OS, etc.', 'high', 'todo', '{}'::text[], '[]'::jsonb, 2, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('4e3b48a5-4613-5888-8f69-01fe7434905f', NULL, NULL, '✨ Feature Request', 'New feature or enhancement', 'feature', NULL, 'Feature: [Feature Name]', '## 💡 Feature Description

What feature do you want?

## 🎯 Problem it Solves

Why do we need this?

## 📐 Proposed Solution

How should it work?

## 🔄 Alternatives Considered

Other approaches?

## ✅ Acceptance Criteria

- [ ] Criterion 1
- [ ] Criterion 2
- [ ] Criterion 3', 'medium', 'todo', '{}'::text[], '[]'::jsonb, 8, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('110e8400-e29b-41d4-a716-446655440101', NULL, NULL, 'Employee Onboarding Checklist', 'Standard first-week checklist for a newly hired employee.', 'hr', NULL, 'Onboard: [Employee Name]', '## First-Day & First-Week Onboarding

- [ ] Verify signed employment contract & ID documents
- [ ] Assign department, manager, and workspace role
- [ ] Issue badge / set POS PIN if till access is required
- [ ] Enrol in payroll schedule & benefit plans
- [ ] Complete orientation & safety walkthrough
- [ ] Schedule 30-day probation check-in', 'high', 'todo', ARRAY['onboarding', 'hr']::text[], '[]'::jsonb, 3, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('110e8400-e29b-41d4-a716-446655440102', NULL, NULL, 'Daily Store Opening & Till Check', 'Morning opening routine before serving the first customer.', 'operations', NULL, 'Store Opening - [Branch / Date]', '## Store Opening Routine

- [ ] Inspect floor, signage, and promotional displays
- [ ] Count opening cash float and open cashier session
- [ ] Test receipt printer, barcode scanner, and card terminal
- [ ] Check low-stock alerts and restock fast-moving shelves
- [ ] Review scheduled shifts and staff handover notes', 'medium', 'todo', ARRAY['pos', 'opening']::text[], '[]'::jsonb, 0.5, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('110e8400-e29b-41d4-a716-446655440103', NULL, NULL, 'Daily Store Closing & Safe Drop', 'End-of-day till reconciliation, cash drop, and lock-up checklist.', 'operations', NULL, 'Store Closing - [Branch / Date]', '## End-of-Day Closing Routine

- [ ] Sync any offline-queued POS transactions
- [ ] Count drawer cash and record safe drop
- [ ] Close cashier session and explain any cash variance
- [ ] Reconcile card terminal batch totals
- [ ] Secure stockroom, registers, and premises', 'high', 'todo', ARRAY['pos', 'closing']::text[], '[]'::jsonb, 0.5, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('110e8400-e29b-41d4-a716-446655440104', NULL, NULL, 'Physical Stock Count & Variance Audit', 'Cycle count or full warehouse stocktake procedure.', 'inventory', NULL, 'Stock Count - [Warehouse / Zone]', '## Stock Count Procedure

- [ ] Receive all pending goods receipts and in-transit transfers
- [ ] Generate count sheet for target warehouse / category
- [ ] Perform blind physical count and scan batch/expiry items
- [ ] Recount items exceeding variance threshold
- [ ] Submit stock count for supervisor approval & posting', 'high', 'todo', ARRAY['inventory', 'audit']::text[], '[]'::jsonb, 4, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('110e8400-e29b-41d4-a716-446655440105', NULL, NULL, 'Monthly Accounting Close & Reconciliation', 'Month-end financial review before locking the fiscal period.', 'finance', NULL, 'Month-End Close - [YYYY-MM]', '## Month-End Close Checklist

- [ ] Issue all pending customer invoices and post supplier bills
- [ ] Reconcile bank, cash, and POS clearing accounts
- [ ] Run fixed-asset depreciation and subscription revenue recognition
- [ ] Review trial balance, aging receivables, and tax return figures
- [ ] Lock fiscal period once approved', 'high', 'todo', ARRAY['finance', 'month-end']::text[], '[]'::jsonb, 6, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
INSERT INTO task_templates (id, tenant_id, company_id, name, description, category, icon, title_template, description_template, default_priority, default_status, default_tags, default_checklist, estimated_hours, is_active, is_system, archived, usage_count, version, raw_payload, created_by_id, created_at, updated_at) VALUES ('110e8400-e29b-41d4-a716-446655440106', NULL, NULL, 'New Supplier Qualification & Onboarding', 'Vet and set up a new vendor prior to issuing purchase orders.', 'purchasing', NULL, 'Qualify Supplier: [Supplier Name]', '## Supplier Qualification

- [ ] Collect tax registration, business license, and bank details
- [ ] Agree payment terms (e.g. Net 30), currency, and lead times
- [ ] Create supplier record and link catalog products / cost prices
- [ ] Verify quality sample or first trial delivery', 'medium', 'todo', ARRAY['purchasing', 'vendor']::text[], '[]'::jsonb, 2, true, true, false, 0, 1, '{}'::jsonb, NULL, '2026-12-15 00:00:00+00', '2026-12-15 00:00:00+00') ON CONFLICT (id) DO NOTHING;
