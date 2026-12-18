-- CeylonGo Phase 2 Extension (Part 2):
--  * Service-area locations (Batticaloa-Akkaraipattu corridor + bilingual search)
--  * Configurable airports
--  * Verified drivers & vehicles (availability tracking + conflict prevention)
--  * Guest booking support (nullable customer_id & contact_email, pending_assignment default)
--  * Safe phone-based booking tracking RPC + guest booking creation RPC
--  * Full preservation of existing tables, rows, and admin authentication.

-- ---------------------------------------------------------------- 1. Airports
create table if not exists public.airports (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 2 and 10),
  name_en text not null check (char_length(name_en) between 2 and 160),
  name_ta text not null default '' check (char_length(name_ta) <= 160),
  city text not null check (char_length(city) between 2 and 100),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  is_active boolean not null default true,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists airports_set_updated_at on public.airports;
create trigger airports_set_updated_at before update on public.airports
  for each row execute function public.set_updated_at();

insert into public.airports (code, name_en, name_ta, city, latitude, longitude, is_active, is_default, sort_order) values
  ('CMB', 'Bandaranaike International Airport (CMB)', 'பண்டாரநாயக்க சர்வதேச விமான நிலையம் (CMB)', 'Katunayake', 7.178926, 79.885728, true, true, 1),
  ('BTC', 'Batticaloa International Airport (BTC)', 'மட்டக்களப்பு சர்வதேச விமான நிலையம் (BTC)', 'Batticaloa', 7.706074, 81.675202, true, false, 2),
  ('HRI', 'Mattala Rajapaksa International Airport (HRI)', 'மத்தள ராஜபக்ஷ சர்வதேச விமான நிலையம் (HRI)', 'Mattala', 6.28889, 81.12361, true, false, 3)
on conflict (code) do nothing;

-- Ensure at most one default airport
create unique index if not exists airports_single_default_idx
  on public.airports (is_default) where is_default = true;

-- ---------------------------------------------------------------- 2. Service Locations
create table if not exists public.service_locations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en text not null check (char_length(name_en) between 2 and 160),
  name_ta text not null default '' check (char_length(name_ta) <= 160),
  alt_names text[] not null default '{}',
  district text not null check (char_length(district) between 2 and 80),
  ds_division text not null default '' check (char_length(ds_division) <= 100),
  corridor_role text not null default 'nearby_connected' check (corridor_role in ('main_route', 'nearby_connected')),
  place_type text not null default 'village' check (place_type in ('city', 'town', 'suburb', 'village', 'hamlet', 'neighbourhood', 'junction')),
  latitude double precision not null check (latitude between 5.5 and 10.0),
  longitude double precision not null check (longitude between 79.4 and 82.1),
  provider text not null default 'openstreetmap',
  provider_place_id text,
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists service_locations_active_idx on public.service_locations (is_active, district, sort_order);
create index if not exists service_locations_name_en_idx on public.service_locations (lower(name_en));
create index if not exists service_locations_alt_names_gin on public.service_locations using gin (alt_names);

drop trigger if exists service_locations_set_updated_at on public.service_locations;
create trigger service_locations_set_updated_at before update on public.service_locations
  for each row execute function public.set_updated_at();

insert into public.service_locations (
  slug, name_en, name_ta, alt_names, district, ds_division,
  corridor_role, place_type, latitude, longitude, provider, provider_place_id, sort_order
) values
  ('palameenmadu', 'Palameenmadu', 'பாலமீன்மடு', array['Palameen Madu']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'village', 7.788955, 81.640321, 'osm_nominatim', 'osm:way:259791818', 10),
  ('thiraimadu', 'Thiraimadu', 'திராய்மடு', '{}'::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'village', 7.752723, 81.67672, 'osm_nominatim', 'osm:way:179300570', 11),
  ('mamangam', 'Mamangam', 'மாமாங்கம்', '{}'::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.750085, 81.68455, 'osm_nominatim', 'osm:way:179544515', 12),
  ('amirthakali', 'Amirthakali', 'அமிர்தகழி', '{}'::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.746518, 81.691748, 'osm_nominatim', 'osm:way:231065871', 13),
  ('sathurukondan', 'Sathurukondan', 'சத்துருக்கொண்டான்', array['Saththurukondan']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'village', 7.742596, 81.66052, 'osm_nominatim', 'osm:way:155960865', 14),
  ('kokkuvil-batticaloa', 'Kokkuvil', 'கொக்குவில்', array['Kokkuvil Batticaloa']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'village', 7.737621, 81.67283, 'osm_nominatim', 'osm:way:370664968', 15),
  ('batticaloa-town', 'Batticaloa Town', 'மட்டக்களப்பு', array['Batticaloa', 'Batticaloa City', 'Mattakkalappu']::text[], 'Batticaloa', 'Manmunai North', 'main_route', 'city', 7.735603, 81.694196, 'openstreetmap', 'osm:node:3668151968', 1),
  ('sinna-urani', 'Sinna Urani', 'சின்ன ஊரணி', array['Sinna Oorani']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.7338, 81.6672, 'geonames_ds_verified', 'geonames:sinna-urani', 16),
  ('koolavady', 'Koolavady', 'கூளாவடி', '{}'::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.73179, 81.694693, 'osm_nominatim', 'osm:way:179212076', 17),
  ('iruthayapuram', 'Iruthayapuram', 'இருதயபுரம்', '{}'::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.731239, 81.682112, 'osm_nominatim', 'osm:way:155760135', 18),
  ('kallady', 'Kallady', 'கல்லடி', array['Kalladi']::text[], 'Batticaloa', 'Manmunai North', 'main_route', 'suburb', 7.719152, 81.707458, 'osm_nominatim', 'osm:way:496351114', 2),
  ('urani', 'Urani', 'ஊரணி', array['Oorani', 'Periya Urani']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.719054, 81.673118, 'osm_nominatim', 'osm:way:588788617', 19),
  ('navalady', 'Navalady', 'நாவலடி', array['Dutch Bar']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.718791, 81.7157, 'osm_nominatim', 'osm:way:1301391749', 20),
  ('arasady-batticaloa', 'Arasady (Batticaloa)', 'அரசடி (மட்டக்களப்பு)', array['Arasady', 'Arasadi Batticaloa']::text[], 'Batticaloa', 'Manmunai North', 'main_route', 'suburb', 7.715591, 81.701023, 'osm_nominatim', 'osm:way:155246891', 3),
  ('koddamunai', 'Koddamunai', 'கொட்டமுனை', '{}'::text[], 'Batticaloa', 'Manmunai North', 'main_route', 'suburb', 7.714786, 81.698139, 'osm_nominatim', 'osm:way:1022228762', 21),
  ('puliyantivu', 'Puliyantivu', 'புளியந்தீவு', array['Puliyanthivu']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.710878, 81.698142, 'osm_nominatim', 'osm:node:4424645989', 22),
  ('kallady-veloor', 'Kallady Veloor', 'கல்லடி வேலூர்', array['Veloor']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.7097, 81.7203, 'geonames_ds_verified', 'geonames:kallady-veloor', 23),
  ('kallady-uppodai', 'Kallady Uppodai', 'கல்லடி உப்போடை', array['Uppodai']::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.7072, 81.7112, 'geonames_ds_verified', 'geonames:kallady-uppodai', 24),
  ('nochchimunai', 'Nochchimunai', 'நொச்சிமுனை', '{}'::text[], 'Batticaloa', 'Manmunai North', 'nearby_connected', 'suburb', 7.700741, 81.720161, 'osm_nominatim', 'osm:way:221374634', 25),
  ('navatkudah', 'Navatkudah', 'நாவற்குடா', array['Navatkudha']::text[], 'Batticaloa', 'Manmunai North', 'main_route', 'suburb', 7.695707, 81.724086, 'osm_nominatim', 'osm:relation:2983815', 26),
  ('manchanthoduvai', 'Manchanthoduvai', 'மஞ்சந்தொடுவாய்', array['Manjanthoduvai', 'Manchanthoduwai']::text[], 'Batticaloa', 'Manmunai North', 'main_route', 'suburb', 7.6868, 81.7215, 'geonames_ds_verified', 'geonames:manchanthoduvai', 27),
  ('kattankudy', 'Kattankudy', 'காத்தான்குடி', array['Kattankudi', 'Kathankudy']::text[], 'Batticaloa', 'Kattankudy', 'main_route', 'town', 7.680486, 81.728968, 'openstreetmap', 'osm:node:1880354694', 4),
  ('new-kattankudy', 'New Kattankudy', 'புதிய காத்தான்குடி', '{}'::text[], 'Batticaloa', 'Kattankudy', 'main_route', 'suburb', 7.677076, 81.730667, 'osm_nominatim', 'osm:node:14280037801', 28),
  ('kankeyanodai', 'Kankeyanodai', 'காங்கேயனோடை', '{}'::text[], 'Batticaloa', 'Manmunai Pattu', 'main_route', 'village', 7.661355, 81.726483, 'osm_nominatim', 'osm:way:1408916573', 29),
  ('arayampathy', 'Arayampathy', 'ஆரையம்பதி', array['Araipattai', 'Ariyampathy']::text[], 'Batticaloa', 'Manmunai Pattu', 'main_route', 'town', 7.657616, 81.739272, 'osm_nominatim', 'osm:way:778185935', 5),
  ('ollikulam', 'Ollikulam', 'ஒல்லிக்குளம்', '{}'::text[], 'Batticaloa', 'Manmunai Pattu', 'nearby_connected', 'village', 7.6533, 81.7365, 'geonames_ds_verified', 'geonames:ollikulam', 30),
  ('thalankudah', 'Thalankudah', 'தாழங்குடா', array['Thalankuda']::text[], 'Batticaloa', 'Manmunai Pattu', 'nearby_connected', 'village', 7.6479, 81.7435, 'geonames_ds_verified', 'geonames:thalankudah', 31),
  ('manmunai', 'Manmunai', 'மண்முனை', '{}'::text[], 'Batticaloa', 'Manmunai Pattu', 'nearby_connected', 'village', 7.6428, 81.7392, 'geonames_ds_verified', 'geonames:manmunai', 32),
  ('puthukkudiyiruppu-batticaloa', 'Puthukkudiyiruppu (Batticaloa)', 'புதுக்குடியிருப்பு (மட்டக்களப்பு)', array['Puthukudiyiruppu', 'Puthukkudiyiruppu']::text[], 'Batticaloa', 'Manmunai Pattu', 'main_route', 'village', 7.620172, 81.760623, 'osm_nominatim', 'osm:node:4427469294', 33),
  ('vavunathivu', 'Vavunathivu', 'வவுணதீவு', '{}'::text[], 'Batticaloa', 'Manmunai West', 'nearby_connected', 'village', 7.611854, 81.694614, 'osm_nominatim', 'osm:way:494579170', 34),
  ('kirankulam', 'Kirankulam', 'கிரான்குளம்', array['Keerankulam']::text[], 'Batticaloa', 'Manmunai Pattu', 'main_route', 'village', 7.6, 81.7667, 'geonames_ds_verified', 'geonames:kirankulam', 35),
  ('paddippalai', 'Paddippalai', 'பட்டிப்பளை', array['Paddipalai']::text[], 'Batticaloa', 'Manmunai West', 'nearby_connected', 'village', 7.59879, 81.704852, 'openstreetmap', 'osm:node:636920538', 36),
  ('kurukkalamadam', 'Kurukkalamadam', 'குருக்கல்மடம்', array['Kurukkalmadam']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.5873, 81.7811, 'geonames_ds_verified', 'geonames:kurukkalamadam', 37),
  ('cheddipalayam', 'Cheddipalayam', 'செட்டிபாளையம்', array['Chettipalayam', 'Cheddipalaiyam']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.571972, 81.784821, 'openstreetmap', 'osm:node:636931698', 38),
  ('mankadu', 'Mankadu', 'மாங்காடு', '{}'::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'nearby_connected', 'village', 7.569314, 81.784768, 'osm_nominatim', 'osm:way:441395184', 39),
  ('thettativu', 'Thettativu', 'தேற்றாத்தீவு', array['Thettathivu']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'nearby_connected', 'village', 7.558626, 81.79767, 'osm_nominatim', 'osm:way:229250846', 40),
  ('kaluthawalai', 'Kaluthawalai', 'களுதாவளை', array['Kaluthavalai']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.538652, 81.78774, 'osm_nominatim', 'osm:node:4470686790', 41),
  ('kaluwanchikudy', 'Kaluwanchikudy', 'களுவாஞ்சிக்குடி', array['Kaluwanchikudi']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'town', 7.517497, 81.787128, 'openstreetmap', 'osm:node:1880354572', 6),
  ('kurumanvelly', 'Kurumanvelly', 'குருமண்வெளி', array['Kurumunveli', 'Kurumanveli']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'nearby_connected', 'village', 7.507575, 81.779815, 'openstreetmap', 'osm:node:3341061025', 42),
  ('eruvil', 'Eruvil', 'எருவில்', '{}'::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.5035, 81.7912, 'geonames_ds_verified', 'geonames:eruvil', 43),
  ('onthachchimadam', 'Onthachchimadam', 'ஒந்தாச்சிமடம்', array['Ondachimadam', 'Onthachimadam']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.5028, 81.8037, 'geonames_ds_verified', 'geonames:onthachchimadam', 44),
  ('mahiloor', 'Mahiloor', 'மகிழூர்', array['Mahilur']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'nearby_connected', 'village', 7.489259, 81.793177, 'osm_nominatim', 'osm:relation:7520095', 45),
  ('koddaikallar', 'Koddaikallar', 'கோட்டைக்கல்லாறு', array['Kottaikallar']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.487945, 81.80701, 'openstreetmap', 'osm:node:3333286076', 46),
  ('periyakallar', 'Periyakallar', 'பெரியகல்லாறு', array['Periya Kallar']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.467938, 81.8078, 'openstreetmap', 'osm:node:3333275043', 47),
  ('thuraineelavanai', 'Thuraineelavanai', 'துறைநீலாவணை', array['Thurai Neelavanai']::text[], 'Batticaloa', 'Manmunai South and Eruvil Pattu', 'main_route', 'village', 7.453891, 81.798946, 'osm_nominatim', 'osm:way:378223028', 48),
  ('periyaneelavanai', 'Periyaneelavanai', 'பெரியநீலாவணை', array['Periya Neelavanai']::text[], 'Ampara', 'Kalmunai Tamil', 'main_route', 'village', 7.445699, 81.812294, 'openstreetmap', 'osm:node:3331565059', 49),
  ('maruthamunai', 'Maruthamunai', 'மருதமுனை', '{}'::text[], 'Ampara', 'Kalmunai Muslim', 'main_route', 'town', 7.434358, 81.812967, 'openstreetmap', 'osm:node:1725061619', 7),
  ('pandiruppu', 'Pandiruppu', 'பாண்டிருப்பு', '{}'::text[], 'Ampara', 'Kalmunai Tamil', 'main_route', 'village', 7.426393, 81.816932, 'openstreetmap', 'osm:node:3331332246', 50),
  ('natpiddymunai', 'Natpiddymunai', 'நட்பிட்டிமுனை', array['Naipettimunai', 'Naipattimunai']::text[], 'Ampara', 'Kalmunai Muslim', 'nearby_connected', 'village', 7.415, 81.811, 'geonames_ds_verified', 'geonames:natpiddymunai', 51),
  ('kalmunai', 'Kalmunai', 'கல்முனை', array['Kalmunai Town']::text[], 'Ampara', 'Kalmunai', 'main_route', 'town', 7.413156, 81.826933, 'openstreetmap', 'osm:node:3318180364', 8),
  ('kalmunaikudy', 'Kalmunaikudy', 'கல்முனைக்குடி', array['Kalmunaikudi', 'Kalmunai Kudy']::text[], 'Ampara', 'Kalmunai Muslim', 'main_route', 'suburb', 7.4042, 81.8369, 'geonames_ds_verified', 'geonames:kalmunaikudy', 52),
  ('sainthamaruthu', 'Sainthamaruthu', 'சாய்ந்தமருது', array['Sainthamaruthu Town']::text[], 'Ampara', 'Sainthamaruthu', 'main_route', 'town', 7.394464, 81.834171, 'openstreetmap', 'osm:node:3316572409', 9),
  ('sorikkalmunai', 'Sorikkalmunai', 'சொறிக்கல்முனை', '{}'::text[], 'Ampara', 'Sammanturai', 'nearby_connected', 'village', 7.392501, 81.791528, 'openstreetmap', 'osm:node:3478022892', 53),
  ('maligaikadu', 'Maligaikadu', 'மாளிகைக்காடு', '{}'::text[], 'Ampara', 'Sainthamaruthu', 'main_route', 'village', 7.38727, 81.836367, 'osm_nominatim', 'osm:node:6413471485', 54),
  ('veerachcholai', 'Veerachcholai', 'வீரச்சோலை', array['Veeracholai']::text[], 'Ampara', 'Sammanturai', 'nearby_connected', 'village', 7.379227, 81.769228, 'openstreetmap', 'osm:node:3478008256', 55),
  ('karaitivu', 'Karaitivu', 'காரைதீவு', array['Karathivu']::text[], 'Ampara', 'Karaitivu', 'main_route', 'town', 7.376949, 81.838792, 'openstreetmap', 'osm:node:3316122477', 56),
  ('mavadippalli', 'Mavadippalli', 'மாவடிப்பள்ளி', array['Mavadipalli']::text[], 'Ampara', 'Karaitivu', 'nearby_connected', 'village', 7.371693, 81.82209, 'openstreetmap', 'osm:node:3478019143', 57),
  ('sammanturai', 'Sammanturai', 'சம்மாந்துறை', array['Sammanthurai']::text[], 'Ampara', 'Sammanturai', 'nearby_connected', 'town', 7.357955, 81.796258, 'openstreetmap', 'osm:node:1877385081', 58),
  ('nintavur', 'Nintavur', 'நிந்தவூர்', array['Ninthavur']::text[], 'Ampara', 'Nintavur', 'main_route', 'town', 7.354205, 81.84612, 'openstreetmap', 'osm:node:3316015820', 59),
  ('majeed-puram', 'Majeed Puram', 'மஜீத் புரம்', '{}'::text[], 'Ampara', 'Sammanturai', 'nearby_connected', 'village', 7.349392, 81.742384, 'openstreetmap', 'osm:node:3478024086', 60),
  ('malwatte', 'Malwatte', 'மல்வத்தை', array['Malwatta']::text[], 'Ampara', 'Sammanturai', 'nearby_connected', 'village', 7.332622, 81.743345, 'openstreetmap', 'osm:node:3478023935', 61),
  ('arasadi-nintavur', 'Arasadi (Nintavur)', 'அரசடி (நிந்தவூர்)', array['Arasadi Nintavur', 'Arasady Nintavur']::text[], 'Ampara', 'Nintavur', 'main_route', 'hamlet', 7.3309, 81.847392, 'openstreetmap', 'osm:node:3316015811', 62),
  ('addappalam', 'Addappalam', 'அட்டப்பள்ளம்', array['Attappalam']::text[], 'Ampara', 'Nintavur', 'main_route', 'village', 7.326949, 81.847386, 'openstreetmap', 'osm:node:3998794673', 63),
  ('malkampiddy', 'Malkampiddy', 'மல்கம்பிட்டி', '{}'::text[], 'Ampara', 'Irakkamam', 'nearby_connected', 'village', 7.320387, 81.800102, 'openstreetmap', 'osm:node:3478523992', 64),
  ('naina-kadu', 'Naina Kadu', 'நைனாகாடு', '{}'::text[], 'Ampara', 'Irakkamam', 'nearby_connected', 'village', 7.301197, 81.773563, 'openstreetmap', 'osm:node:3478527820', 65),
  ('oluvil', 'Oluvil', 'ஒலுவில்', '{}'::text[], 'Ampara', 'Addalaichenai', 'main_route', 'village', 7.290568, 81.858183, 'openstreetmap', 'osm:node:3315921296', 66),
  ('oluvil-junction', 'Oluvil Junction', 'ஒலுவில் சந்தி', '{}'::text[], 'Ampara', 'Addalaichenai', 'main_route', 'junction', 7.290507, 81.848639, 'openstreetmap', 'osm:node:3315921295', 67),
  ('ashraff-nagar', 'Ashraff Nagar', 'அஷ்ரப் நகர்', '{}'::text[], 'Ampara', 'Addalaichenai', 'nearby_connected', 'village', 7.283927, 81.806682, 'openstreetmap', 'osm:node:3998791857', 68),
  ('deeghavapiya', 'Deeghavapiya', 'தீகவாபி', array['Deegavapi']::text[], 'Ampara', 'Addalaichenai', 'nearby_connected', 'village', 7.276447, 81.776032, 'openstreetmap', 'osm:node:5222678390', 69),
  ('palamunai-ampara', 'Palamunai (Ampara)', 'பாலமுனை (அம்பாறை)', array['Palamunai']::text[], 'Ampara', 'Addalaichenai', 'main_route', 'village', 7.270901, 81.847682, 'openstreetmap', 'osm:node:3314163991', 70),
  ('manikkamadu', 'Manikkamadu', 'மாணிக்கமடு', '{}'::text[], 'Ampara', 'Irakkamam', 'nearby_connected', 'village', 7.260714, 81.725412, 'openstreetmap', 'osm:node:3998786708', 71),
  ('varipathanchenai', 'Varipathanchenai', 'வாரிப்பத்தான்சேனை', '{}'::text[], 'Ampara', 'Irakkamam', 'nearby_connected', 'village', 7.251487, 81.708739, 'openstreetmap', 'osm:node:3998786667', 72),
  ('addalaichenai', 'Addalaichenai', 'அட்டாளைச்சேனை', array['Addalachchenai']::text[], 'Ampara', 'Addalaichenai', 'main_route', 'town', 7.250767, 81.854337, 'openstreetmap', 'osm:node:1877296678', 73),
  ('mullaitheevu-addalaichenai', 'Mullaitheevu (Addalaichenai)', 'முல்லைத்தீவு (அட்டாளைச்சேனை)', array['Mullaitheevu Ampara']::text[], 'Ampara', 'Addalaichenai', 'nearby_connected', 'village', 7.248236, 81.837539, 'openstreetmap', 'osm:node:4000198834', 74),
  ('irakkamam', 'Irakkamam', 'இறக்காமம்', '{}'::text[], 'Ampara', 'Irakkamam', 'nearby_connected', 'village', 7.244572, 81.723293, 'openstreetmap', 'osm:node:3998723931', 75),
  ('aalamkulam', 'Aalamkulam', 'ஆலங்குளம்', array['Alamkulam']::text[], 'Ampara', 'Addalaichenai', 'nearby_connected', 'village', 7.233533, 81.783036, 'openstreetmap', 'osm:node:4000198835', 76),
  ('matheena-puram', 'Matheena Puram', 'மதீனா புரம்', '{}'::text[], 'Ampara', 'Irakkamam', 'nearby_connected', 'village', 7.230738, 81.719105, 'openstreetmap', 'osm:node:3997450126', 77),
  ('palli-kudiyiruppu', 'Palli Kudiyiruppu', 'பள்ளிக்குடியிருப்பு', array['Pallikkudiyiruppu']::text[], 'Ampara', 'Akkaraipattu', 'nearby_connected', 'village', 7.227204, 81.821975, 'openstreetmap', 'osm:node:4001242443', 78),
  ('muhammadiya-puram', 'Muhammadiya Puram', 'முஹம்மதியா புரம்', '{}'::text[], 'Ampara', 'Akkaraipattu', 'nearby_connected', 'village', 7.224374, 81.827978, 'openstreetmap', 'osm:node:4237318929', 79),
  ('makkamadi', 'Makkamadi', 'மக்காமடி', '{}'::text[], 'Ampara', 'Akkaraipattu', 'nearby_connected', 'hamlet', 7.223907, 81.830662, 'openstreetmap', 'osm:node:4001242442', 80),
  ('arasaiyadi', 'Arasaiyadi', 'அரசையடி', '{}'::text[], 'Ampara', 'Akkaraipattu', 'main_route', 'hamlet', 7.222033, 81.839797, 'openstreetmap', 'osm:node:4001242444', 81),
  ('third-mile-post-akkaraipattu', '3rd Mile Post (Akkaraipattu)', '3ம் மைல் கல்', array['3rd Mile Post']::text[], 'Ampara', 'Akkaraipattu', 'nearby_connected', 'village', 7.21801, 81.812253, 'openstreetmap', 'osm:node:3998749811', 82),
  ('akkaraipattu', 'Akkaraipattu', 'அக்கரைப்பற்று', array['Akkaraipattu Town']::text[], 'Ampara', 'Akkaraipattu', 'main_route', 'town', 7.214058, 81.848249, 'openstreetmap', 'osm:node:1874239095', 10),
  ('alayadivembu', 'Alayadivembu', 'ஆலையடிவேம்பு', '{}'::text[], 'Ampara', 'Alayadivembu', 'nearby_connected', 'neighbourhood', 7.213636, 81.846104, 'openstreetmap', 'osm:node:4000752529', 83),
  ('issanganichemai', 'Issanganichemai', 'இசங்கனிச்சீமை', '{}'::text[], 'Ampara', 'Akkaraipattu', 'nearby_connected', 'village', 7.210566, 81.79, 'openstreetmap', 'osm:node:3998731265', 84),
  ('kolavil', 'Kolavil', 'கோளாவில்', '{}'::text[], 'Ampara', 'Alayadivembu', 'nearby_connected', 'village', 7.207712, 81.850433, 'osm_nominatim', 'osm:way:178557721', 85),
  ('sinnamuhathuvaram', 'Sinnamuhathuvaram', 'சின்னமுகத்துவாரம்', '{}'::text[], 'Ampara', 'Alayadivembu', 'nearby_connected', 'hamlet', 7.188708, 81.860764, 'openstreetmap', 'osm:node:4001313816', 86),
  ('panankadu', 'Panankadu', 'பனங்காடு', '{}'::text[], 'Ampara', 'Alayadivembu', 'nearby_connected', 'village', 7.185379, 81.836, 'osm_nominatim', 'osm:way:1227518607', 87)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------- 3. Vehicle categories extension
insert into public.vehicle_categories (slug, name, description, max_passengers, luggage_capacity, sort_order) values
  ('mini-vans', 'Mini Van', 'Practical compact van for small families and village-to-town travel.', 5, '4 suitcases', 2)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------- 4. Partner Drivers & Vehicles
create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 100),
  phone text not null check (char_length(phone) between 7 and 20),
  license_number text not null default '' check (char_length(license_number) <= 40),
  home_area text not null default '' check (char_length(home_area) <= 100),
  is_verified boolean not null default false,
  is_active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists drivers_verified_active_idx on public.drivers (is_verified, is_active);

drop trigger if exists drivers_set_updated_at on public.drivers;
create trigger drivers_set_updated_at before update on public.drivers
  for each row execute function public.set_updated_at();

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  vehicle_category_id uuid not null references public.vehicle_categories (id) on delete restrict,
  registration_number text not null unique check (char_length(registration_number) between 3 and 24),
  make_model text not null check (char_length(make_model) between 2 and 100),
  seat_capacity integer not null check (seat_capacity between 1 and 60),
  assigned_driver_id uuid references public.drivers (id) on delete set null,
  is_verified boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vehicles_category_verified_idx on public.vehicles (vehicle_category_id, is_verified, is_active);
create index if not exists vehicles_driver_idx on public.vehicles (assigned_driver_id);

drop trigger if exists vehicles_set_updated_at on public.vehicles;
create trigger vehicles_set_updated_at before update on public.vehicles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- 5. Bookings table guest & corridor extensions
alter table public.bookings alter column customer_id drop not null;
alter table public.bookings alter column contact_email drop not null;

-- Safely relax old contact_email length >= 3 check so guest bookings need no email
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.bookings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%contact_email%'
  loop
    execute format('alter table public.bookings drop constraint %I', c_name);
  end loop;
end $$;

alter table public.bookings
  add constraint bookings_contact_email_check
  check (contact_email is null or char_length(contact_email) <= 254);

alter table public.bookings
  add column if not exists pickup_location_id uuid references public.service_locations (id) on delete restrict,
  add column if not exists destination_location_id uuid references public.service_locations (id) on delete restrict,
  add column if not exists airport_id uuid references public.airports (id) on delete restrict,
  add column if not exists pickup_meta jsonb,
  add column if not exists destination_meta jsonb,
  add column if not exists assigned_driver_id uuid references public.drivers (id) on delete set null,
  add column if not exists assigned_vehicle_id uuid references public.vehicles (id) on delete set null,
  add column if not exists confirmed_at timestamptz,
  add column if not exists tracking_phone_digits text;

update public.bookings
set tracking_phone_digits = right(regexp_replace(coalesce(contact_phone, ''), '[^0-9]', '', 'g'), 9)
where tracking_phone_digits is null;

create index if not exists bookings_tracking_ref_phone_idx on public.bookings (reference, tracking_phone_digits);
create index if not exists bookings_assigned_vehicle_idx on public.bookings (assigned_vehicle_id, pickup_at);
create index if not exists bookings_assigned_driver_idx on public.bookings (assigned_driver_id, pickup_at);
create index if not exists bookings_pickup_loc_idx on public.bookings (pickup_location_id);
create index if not exists bookings_dest_loc_idx on public.bookings (destination_location_id);

-- Never permanently delete a service location used by bookings
create or replace function public.prevent_used_location_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.bookings b
    where b.pickup_location_id = old.id or b.destination_location_id = old.id
  ) then
    raise exception 'CG: This location is used by existing bookings and cannot be deleted. Deactivate it instead.';
  end if;
  return old;
end $$;

drop trigger if exists service_locations_prevent_delete on public.service_locations;
create trigger service_locations_prevent_delete before delete on public.service_locations
  for each row execute function public.prevent_used_location_delete();

-- ---------------------------------------------------------------- 6. Updated Booking Triggers
create or replace function public.bookings_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  lead_hours numeric;
  cat record;
begin
  select (value #>> '{}')::numeric into lead_hours
    from public.admin_settings where key = 'min_lead_hours';
  lead_hours := coalesce(lead_hours, 2);

  if new.pickup_at < now() + (lead_hours::float8 * interval '1 hour') then
    raise exception 'CG: Pickup time must be at least % hours from now.', lead_hours;
  end if;

  select max_passengers, is_active into cat
    from public.vehicle_categories where id = new.vehicle_category_id;
  if not found or not cat.is_active then
    raise exception 'CG: The selected vehicle category is not available.';
  end if;
  if new.passengers > cat.max_passengers then
    raise exception 'CG: The selected vehicle holds at most % passengers.', cat.max_passengers;
  end if;

  new.tracking_phone_digits := right(regexp_replace(coalesce(new.contact_phone, ''), '[^0-9]', '', 'g'), 9);
  new.status := 'pending_assignment';
  new.cancelled_reason := null;
  new.assigned_driver_id := null;
  new.assigned_vehicle_id := null;
  new.confirmed_at := null;
  if not public.is_admin() then
    new.estimated_fare := null;
  end if;
  return new;
end $$;

create or replace function public.bookings_guard_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if not (
      (old.status = 'pending_assignment' and new.status in ('awaiting_driver', 'driver_assigned', 'driver_confirmed', 'cancelled', 'rejected')) or
      (old.status = 'submitted'          and new.status in ('pending_assignment', 'awaiting_driver', 'driver_assigned', 'driver_confirmed', 'cancelled', 'rejected')) or
      (old.status = 'awaiting_driver'    and new.status in ('pending_assignment', 'driver_assigned', 'driver_confirmed', 'cancelled', 'rejected')) or
      (old.status = 'driver_assigned'    and new.status in ('driver_confirmed', 'awaiting_driver', 'pending_assignment', 'cancelled')) or
      (old.status = 'driver_confirmed'   and new.status in ('in_progress', 'driver_assigned', 'cancelled')) or
      (old.status = 'in_progress'        and new.status = 'completed')
    ) then
      raise exception 'CG: Invalid status change from % to %.', old.status, new.status;
    end if;

    if new.status in ('driver_assigned', 'driver_confirmed')
       and (new.assigned_driver_id is null or new.assigned_vehicle_id is null) then
      raise exception 'CG: Assign a verified driver and vehicle before confirming this booking.';
    end if;
  end if;

  new.tracking_phone_digits := right(regexp_replace(coalesce(new.contact_phone, ''), '[^0-9]', '', 'g'), 9);
  new.id := old.id;
  new.reference := old.reference;
  new.customer_id := old.customer_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

-- Guard customer notification insert when customer_id is NULL (guest bookings).
create or replace function public.bookings_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  note_text text := nullif(current_setting('cg.note', true), '');
  status_label text;
begin
  if tg_op = 'INSERT' then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by)
    values (new.id, null, new.status, auth.uid());

    if new.customer_id is not null then
      insert into public.notifications (user_id, booking_id, title, body)
      values (new.customer_id, new.id, 'Booking request received',
              'Your booking request ' || new.reference || ' was received and is awaiting assignment.');
    end if;

    insert into public.notifications (user_id, booking_id, title, body)
    select p.id, new.id, 'New booking ' || new.reference,
           new.pickup_location || ' to ' || new.destination
    from public.profiles p where p.role = 'admin' and p.status = 'active';

  elsif new.status is distinct from old.status then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), note_text);

    status_label := case new.status
      when 'pending_assignment' then 'received and pending assignment'
      when 'awaiting_driver' then 'approved and awaiting driver assignment'
      when 'driver_assigned' then 'assigned to a verified driver and vehicle'
      when 'driver_confirmed' then 'confirmed with your driver and vehicle'
      when 'in_progress' then 'started'
      when 'completed' then 'completed'
      when 'cancelled' then 'cancelled'
      when 'rejected' then 'rejected'
      else new.status::text
    end;

    if new.customer_id is not null then
      insert into public.notifications (user_id, booking_id, title, body)
      values (new.customer_id, new.id, 'Booking update',
              'Booking ' || new.reference || ' was ' || status_label || '.');
    end if;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- 7. Safe RPC Functions
-- Public vehicle category listing with verified vehicle count (exposes NO PII)
create or replace function public.get_booking_vehicle_options()
returns table (
  id uuid,
  slug text,
  name text,
  description text,
  max_passengers integer,
  luggage_capacity text,
  sort_order integer,
  verified_vehicle_count bigint
)
language sql stable security definer set search_path = '' as $$
  select
    vc.id,
    vc.slug,
    vc.name,
    vc.description,
    vc.max_passengers,
    vc.luggage_capacity,
    vc.sort_order,
    (
      select count(*)
      from public.vehicles v
      where v.vehicle_category_id = vc.id
        and v.is_active = true
        and v.is_verified = true
        and (
          v.assigned_driver_id is null
          or exists (
            select 1 from public.drivers d
            where d.id = v.assigned_driver_id
              and d.is_active = true
              and d.is_verified = true
          )
        )
    ) as verified_vehicle_count
  from public.vehicle_categories vc
  where vc.is_active = true
  order by vc.sort_order, vc.name;
$$;

-- Guest & authenticated booking creation via validated DB RPC
create or replace function public.create_guest_booking(
  p_booking_type public.booking_type,
  p_pickup_location_id uuid,
  p_destination_location_id uuid,
  p_airport_id uuid,
  p_pickup_at timestamptz,
  p_passengers integer,
  p_vehicle_category_id uuid,
  p_contact_name text,
  p_contact_phone text,
  p_contact_email text default null,
  p_flight_number text default null,
  p_special_instructions text default null
)
returns table (
  booking_id uuid,
  reference text,
  status public.booking_status,
  booking_type public.booking_type,
  pickup_location text,
  destination text,
  pickup_at timestamptz,
  passengers integer,
  vehicle_category_name text
)
language plpgsql security definer set search_path = '' as $$
declare
  v_pickup_loc public.service_locations%rowtype;
  v_dest_loc public.service_locations%rowtype;
  v_airport public.airports%rowtype;
  v_pickup_text text;
  v_dest_text text;
  v_pickup_meta jsonb;
  v_dest_meta jsonb;
  v_pickup_id uuid := null;
  v_dest_id uuid := null;
  v_airport_id uuid := null;
  v_cat_name text;
  v_clean_name text := trim(coalesce(p_contact_name, ''));
  v_clean_phone text := trim(coalesce(p_contact_phone, ''));
  v_clean_email text := nullif(trim(coalesce(p_contact_email, '')), '');
  v_digits text := regexp_replace(coalesce(p_contact_phone, ''), '[^0-9]', '', 'g');
  v_inserted public.bookings%rowtype;
begin
  if p_booking_type not in ('airport_pickup', 'airport_drop', 'local') then
    raise exception 'CG: Invalid booking type. Choose Airport Pickup, Airport Drop, or Local Travel.';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 100 then
    raise exception 'CG: Enter a valid customer name (2 to 100 characters).';
  end if;

  if char_length(v_digits) < 9 or char_length(v_clean_phone) > 20 then
    raise exception 'CG: Enter a valid Sri Lankan or international phone number.';
  end if;

  if p_passengers is null or p_passengers < 1 or p_passengers > 40 then
    raise exception 'CG: Passenger count must be between 1 and 40.';
  end if;

  select name into v_cat_name
  from public.vehicle_categories
  where id = p_vehicle_category_id and is_active = true;
  if not found then
    raise exception 'CG: The selected vehicle category is not available.';
  end if;

  if p_booking_type = 'airport_pickup' then
    if p_airport_id is null or p_destination_location_id is null then
      raise exception 'CG: Select an airport and a service-area destination.';
    end if;
    select * into v_airport from public.airports where id = p_airport_id and is_active = true;
    if not found then
      raise exception 'CG: Selected airport is not active.';
    end if;
    select * into v_dest_loc from public.service_locations where id = p_destination_location_id and is_active = true;
    if not found then
      raise exception 'CG: Selected destination is not in the active service area.';
    end if;
    v_airport_id := v_airport.id;
    v_dest_id := v_dest_loc.id;
    v_pickup_text := v_airport.name_en;
    v_dest_text := v_dest_loc.name_en || ', ' || v_dest_loc.district;
    v_pickup_meta := jsonb_build_object(
      'kind', 'airport',
      'code', v_airport.code,
      'name_en', v_airport.name_en,
      'name_ta', v_airport.name_ta,
      'city', v_airport.city,
      'lat', v_airport.latitude,
      'lon', v_airport.longitude
    );
    v_dest_meta := jsonb_build_object(
      'kind', 'location',
      'slug', v_dest_loc.slug,
      'name_en', v_dest_loc.name_en,
      'name_ta', v_dest_loc.name_ta,
      'district', v_dest_loc.district,
      'ds_division', v_dest_loc.ds_division,
      'corridor_role', v_dest_loc.corridor_role,
      'lat', v_dest_loc.latitude,
      'lon', v_dest_loc.longitude,
      'provider', v_dest_loc.provider,
      'provider_place_id', v_dest_loc.provider_place_id
    );

  elsif p_booking_type = 'airport_drop' then
    if p_pickup_location_id is null or p_airport_id is null then
      raise exception 'CG: Select a service-area pickup location and an airport.';
    end if;
    select * into v_pickup_loc from public.service_locations where id = p_pickup_location_id and is_active = true;
    if not found then
      raise exception 'CG: Selected pickup location is not in the active service area.';
    end if;
    select * into v_airport from public.airports where id = p_airport_id and is_active = true;
    if not found then
      raise exception 'CG: Selected airport is not active.';
    end if;
    v_pickup_id := v_pickup_loc.id;
    v_airport_id := v_airport.id;
    v_pickup_text := v_pickup_loc.name_en || ', ' || v_pickup_loc.district;
    v_dest_text := v_airport.name_en;
    v_pickup_meta := jsonb_build_object(
      'kind', 'location',
      'slug', v_pickup_loc.slug,
      'name_en', v_pickup_loc.name_en,
      'name_ta', v_pickup_loc.name_ta,
      'district', v_pickup_loc.district,
      'ds_division', v_pickup_loc.ds_division,
      'corridor_role', v_pickup_loc.corridor_role,
      'lat', v_pickup_loc.latitude,
      'lon', v_pickup_loc.longitude,
      'provider', v_pickup_loc.provider,
      'provider_place_id', v_pickup_loc.provider_place_id
    );
    v_dest_meta := jsonb_build_object(
      'kind', 'airport',
      'code', v_airport.code,
      'name_en', v_airport.name_en,
      'name_ta', v_airport.name_ta,
      'city', v_airport.city,
      'lat', v_airport.latitude,
      'lon', v_airport.longitude
    );

  else
    -- Local Travel between two verified service locations
    if p_pickup_location_id is null or p_destination_location_id is null then
      raise exception 'CG: Select both pickup and destination locations.';
    end if;
    if p_pickup_location_id = p_destination_location_id then
      raise exception 'CG: Pickup and destination cannot be the same location.';
    end if;
    select * into v_pickup_loc from public.service_locations where id = p_pickup_location_id and is_active = true;
    if not found then
      raise exception 'CG: Selected pickup location is not in the active service area.';
    end if;
    select * into v_dest_loc from public.service_locations where id = p_destination_location_id and is_active = true;
    if not found then
      raise exception 'CG: Selected destination is not in the active service area.';
    end if;
    v_pickup_id := v_pickup_loc.id;
    v_dest_id := v_dest_loc.id;
    v_pickup_text := v_pickup_loc.name_en || ', ' || v_pickup_loc.district;
    v_dest_text := v_dest_loc.name_en || ', ' || v_dest_loc.district;
    v_pickup_meta := jsonb_build_object(
      'kind', 'location',
      'slug', v_pickup_loc.slug,
      'name_en', v_pickup_loc.name_en,
      'name_ta', v_pickup_loc.name_ta,
      'district', v_pickup_loc.district,
      'ds_division', v_pickup_loc.ds_division,
      'corridor_role', v_pickup_loc.corridor_role,
      'lat', v_pickup_loc.latitude,
      'lon', v_pickup_loc.longitude,
      'provider', v_pickup_loc.provider,
      'provider_place_id', v_pickup_loc.provider_place_id
    );
    v_dest_meta := jsonb_build_object(
      'kind', 'location',
      'slug', v_dest_loc.slug,
      'name_en', v_dest_loc.name_en,
      'name_ta', v_dest_loc.name_ta,
      'district', v_dest_loc.district,
      'ds_division', v_dest_loc.ds_division,
      'corridor_role', v_dest_loc.corridor_role,
      'lat', v_dest_loc.latitude,
      'lon', v_dest_loc.longitude,
      'provider', v_dest_loc.provider,
      'provider_place_id', v_dest_loc.provider_place_id
    );
  end if;

  insert into public.bookings (
    customer_id,
    booking_type,
    pickup_location,
    destination,
    pickup_location_id,
    destination_location_id,
    airport_id,
    pickup_meta,
    destination_meta,
    pickup_at,
    passengers,
    vehicle_category_id,
    contact_name,
    contact_phone,
    contact_email,
    flight_number,
    special_instructions
  )
  values (
    auth.uid(),
    p_booking_type,
    v_pickup_text,
    v_dest_text,
    v_pickup_id,
    v_dest_id,
    v_airport_id,
    v_pickup_meta,
    v_dest_meta,
    p_pickup_at,
    p_passengers,
    p_vehicle_category_id,
    v_clean_name,
    v_clean_phone,
    v_clean_email,
    nullif(trim(coalesce(p_flight_number, '')), ''),
    nullif(trim(coalesce(p_special_instructions, '')), '')
  )
  returning * into v_inserted;

  return query select
    v_inserted.id,
    v_inserted.reference,
    v_inserted.status,
    v_inserted.booking_type,
    v_inserted.pickup_location,
    v_inserted.destination,
    v_inserted.pickup_at,
    v_inserted.passengers,
    v_cat_name;
end $$;

-- Safe phone-verified guest tracking (returns minimum info, never exposes PII or driver details)
create or replace function public.track_booking(p_reference text, p_phone text)
returns table (
  reference text,
  status public.booking_status,
  booking_type public.booking_type,
  pickup_location text,
  destination text,
  pickup_at timestamptz,
  passengers integer,
  vehicle_category_name text,
  cancelled_reason text,
  updated_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ref text := upper(trim(coalesce(p_reference, '')));
  v_digits text := right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 9);
begin
  if v_ref !~ '^CG-[A-Z0-9-]+$' or char_length(v_digits) < 9 then
    return;
  end if;

  return query
    select
      b.reference,
      b.status,
      b.booking_type,
      b.pickup_location,
      b.destination,
      b.pickup_at,
      b.passengers,
      vc.name,
      b.cancelled_reason,
      b.updated_at
    from public.bookings b
    left join public.vehicle_categories vc on vc.id = b.vehicle_category_id
    where b.reference = v_ref
      and b.tracking_phone_digits = v_digits
    limit 1;
end $$;

-- Admin: assign verified driver and verified vehicle atomically with conflict checking
create or replace function public.admin_assign_booking(
  p_booking_id uuid,
  p_driver_id uuid,
  p_vehicle_id uuid,
  p_confirm boolean default true,
  p_note text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_booking public.bookings%rowtype;
  v_driver public.drivers%rowtype;
  v_vehicle public.vehicles%rowtype;
  v_conflict_ref text;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
  v_target_status public.booking_status;
begin
  if not public.is_admin() then
    raise exception 'CG: Not authorised.';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;

  if v_booking.status not in ('pending_assignment', 'submitted', 'awaiting_driver', 'driver_assigned', 'driver_confirmed') then
    raise exception 'CG: This booking status cannot be assigned.';
  end if;

  select * into v_driver from public.drivers where id = p_driver_id;
  if not found or not v_driver.is_active or not v_driver.is_verified then
    raise exception 'CG: Only verified, active drivers can be assigned.';
  end if;

  select * into v_vehicle from public.vehicles where id = p_vehicle_id;
  if not found or not v_vehicle.is_active or not v_vehicle.is_verified then
    raise exception 'CG: Only verified, active vehicles can be assigned.';
  end if;

  if v_vehicle.seat_capacity < v_booking.passengers then
    raise exception 'CG: Selected vehicle has % seats, which is fewer than % passengers.', v_vehicle.seat_capacity, v_booking.passengers;
  end if;

  -- Prevent conflicting assignments within a +-3 hour operational window
  select b.reference into v_conflict_ref
  from public.bookings b
  where b.id <> v_booking.id
    and b.status in ('driver_assigned', 'driver_confirmed', 'in_progress')
    and (b.assigned_vehicle_id = p_vehicle_id or b.assigned_driver_id = p_driver_id)
    and abs(extract(epoch from (b.pickup_at - v_booking.pickup_at))) < 10800
  limit 1;

  if v_conflict_ref is not null then
    raise exception 'CG: Vehicle or driver has a conflicting booking (%) within 3 hours of this pickup.', v_conflict_ref;
  end if;

  v_target_status := case when p_confirm then 'driver_confirmed' else 'driver_assigned' end;

  perform set_config('cg.note', coalesce(v_note, 'Assigned ' || v_driver.full_name || ' (' || v_vehicle.registration_number || ')'), true);

  update public.bookings
  set
    assigned_driver_id = p_driver_id,
    assigned_vehicle_id = p_vehicle_id,
    status = v_target_status,
    confirmed_at = case when p_confirm then coalesce(confirmed_at, now()) else confirmed_at end
  where id = p_booking_id;
end $$;

-- Admin: flexible status management (preserving assignment requirement for confirmed statuses)
create or replace function public.admin_set_booking_status(
  p_booking_id uuid, p_status public.booking_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  note_text text := nullif(left(coalesce(p_note, ''), 500), '');
begin
  if not public.is_admin() then
    raise exception 'CG: Not authorised.';
  end if;

  perform set_config('cg.note', coalesce(note_text, ''), true);
  update public.bookings
    set status = p_status,
        cancelled_reason = case when p_status in ('cancelled', 'rejected') then note_text else cancelled_reason end,
        confirmed_at = case when p_status = 'driver_confirmed' then coalesce(confirmed_at, now()) else confirmed_at end
    where id = p_booking_id;
  if not found then
    raise exception 'CG: Booking not found.';
  end if;
end $$;

-- ---------------------------------------------------------------- 8. Row Level Security & Privileges
alter table public.airports enable row level security;
alter table public.service_locations enable row level security;
alter table public.drivers enable row level security;
alter table public.vehicles enable row level security;

drop policy if exists airports_select on public.airports;
create policy airports_select on public.airports for select to anon, authenticated
  using (is_active or public.is_admin());

drop policy if exists airports_admin_write on public.airports;
create policy airports_admin_write on public.airports for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists locations_select on public.service_locations;
create policy locations_select on public.service_locations for select to anon, authenticated
  using (is_active or public.is_admin());

drop policy if exists locations_admin_write on public.service_locations;
create policy locations_admin_write on public.service_locations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists drivers_admin_only on public.drivers;
create policy drivers_admin_only on public.drivers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists vehicles_admin_only on public.vehicles;
create policy vehicles_admin_only on public.vehicles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Explicit grants (least privilege)
revoke all on public.airports, public.service_locations, public.drivers, public.vehicles from anon, authenticated;
grant select on public.airports, public.service_locations to anon, authenticated;
grant insert, update, delete on public.airports, public.service_locations to authenticated;
grant select, insert, update, delete on public.drivers, public.vehicles to authenticated;

revoke execute on function public.get_booking_vehicle_options() from public, anon, authenticated;
revoke execute on function public.create_guest_booking(public.booking_type, uuid, uuid, uuid, timestamptz, integer, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.track_booking(text, text) from public, anon, authenticated;
revoke execute on function public.admin_assign_booking(uuid, uuid, uuid, boolean, text) from public, anon, authenticated;

grant execute on function public.get_booking_vehicle_options() to anon, authenticated;
grant execute on function public.create_guest_booking(public.booking_type, uuid, uuid, uuid, timestamptz, integer, uuid, text, text, text, text, text) to anon, authenticated;
grant execute on function public.track_booking(text, text) to anon, authenticated;
grant execute on function public.admin_assign_booking(uuid, uuid, uuid, boolean, text) to authenticated;
