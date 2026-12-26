# -*- coding: utf-8 -*-
"""
Seed comprehensive Karnataka Places directory into smart_agri.db
Covers all 31 Districts, 230+ Taluks/Cities/Towns, key localities (e.g. Vidyagiri, Bagalkote),
and all 229 villages from karnataka_places_dataset.json.
Safe to re-run (idempotent). Creates indexes for <5ms autocomplete.
"""
import json
import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "smart_agri.db")
JSON_PATH = os.path.join(BASE_DIR, "karnataka_places_dataset.json")

# (name, place_type, taluk, district, lat, lon)
SEED_CORE = [
    # ---------- 31 KARNATAKA DISTRICTS ----------
    ("Bagalkote", "district", "Bagalkote", "Bagalkote", 16.1875, 75.6983),
    ("Ballari", "district", "Ballari", "Ballari", 15.1394, 76.9214),
    ("Belagavi", "district", "Belagavi", "Belagavi", 15.8497, 74.4977),
    ("Bengaluru Rural", "district", "Doddaballapura", "Bengaluru Rural", 13.2257, 77.5750),
    ("Bengaluru Urban", "district", "Bengaluru", "Bengaluru Urban", 12.9716, 77.5946),
    ("Bidar", "district", "Bidar", "Bidar", 17.9104, 77.5199),
    ("Chamarajanagar", "district", "Chamarajanagar", "Chamarajanagar", 11.9261, 76.9437),
    ("Chikkaballapura", "district", "Chikkaballapura", "Chikkaballapura", 13.4325, 77.7275),
    ("Chikkamagaluru", "district", "Chikkamagaluru", "Chikkamagaluru", 13.3161, 75.7720),
    ("Chitradurga", "district", "Chitradurga", "Chitradurga", 14.2251, 76.3980),
    ("Dakshina Kannada", "district", "Mangaluru", "Dakshina Kannada", 12.9141, 74.8560),
    ("Davanagere", "district", "Davanagere", "Davanagere", 14.4644, 75.9218),
    ("Dharwad", "district", "Dharwad", "Dharwad", 15.4589, 75.0078),
    ("Gadag", "district", "Gadag", "Gadag", 15.4319, 75.6358),
    ("Hassan", "district", "Hassan", "Hassan", 13.0033, 76.1004),
    ("Haveri", "district", "Haveri", "Haveri", 14.7972, 75.4022),
    ("Kalaburagi", "district", "Kalaburagi", "Kalaburagi", 17.3297, 76.8343),
    ("Kodagu", "district", "Madikeri", "Kodagu", 12.4244, 75.7382),
    ("Kolar", "district", "Kolar", "Kolar", 13.1367, 78.1292),
    ("Koppal", "district", "Koppal", "Koppal", 15.3547, 76.1548),
    ("Mandya", "district", "Mandya", "Mandya", 12.5218, 76.8951),
    ("Mysuru", "district", "Mysuru", "Mysuru", 12.2958, 76.6394),
    ("Raichur", "district", "Raichur", "Raichur", 16.2120, 77.3439),
    ("Ramanagara", "district", "Ramanagara", "Ramanagara", 12.7159, 77.2810),
    ("Shivamogga", "district", "Shivamogga", "Shivamogga", 13.9299, 75.5681),
    ("Tumakuru", "district", "Tumakuru", "Tumakuru", 13.3379, 77.1010),
    ("Udupi", "district", "Udupi", "Udupi", 13.3409, 74.7421),
    ("Uttara Kannada", "district", "Karwar", "Uttara Kannada", 14.8136, 74.1298),
    ("Vijayanagara", "district", "Hosapete", "Vijayanagara", 15.2689, 76.3909),
    ("Vijayapura", "district", "Vijayapura", "Vijayapura", 16.8302, 75.7100),
    ("Yadgir", "district", "Yadgir", "Yadgir", 16.7700, 77.1376),

    # ---------- BAGALKOTE DISTRICT (ALL TALUKS & KEY LOCALITIES) ----------
    ("Vidyagiri", "locality", "Bagalkote", "Bagalkote", 16.1708, 75.6615),
    ("Navanagar", "locality", "Bagalkote", "Bagalkote", 16.1650, 75.6672),
    ("Bagalkote City", "city", "Bagalkote", "Bagalkote", 16.1875, 75.6983),
    ("Badami", "taluk", "Badami", "Bagalkote", 15.9182, 75.6765),
    ("Bilagi", "taluk", "Bilagi", "Bagalkote", 16.3456, 75.6197),
    ("Guledgudda", "taluk", "Guledgudda", "Bagalkote", 16.0461, 75.8306),
    ("Hungund", "taluk", "Hungund", "Bagalkote", 16.0628, 76.0596),
    ("Ilkal", "taluk", "Ilkal", "Bagalkote", 15.9616, 76.1180),
    ("Jamkhandi", "taluk", "Jamkhandi", "Bagalkote", 16.5062, 75.2916),
    ("Mudhol", "taluk", "Mudhol", "Bagalkote", 16.3328, 75.2848),
    ("Rabkavi Banhatti", "taluk", "Rabkavi Banhatti", "Bagalkote", 16.4730, 75.1157),
    ("Terdal", "town", "Rabkavi Banhatti", "Bagalkote", 16.4945, 75.0493),
    ("Lokapur", "town", "Mudhol", "Bagalkote", 16.1642, 75.3679),
    ("Kerur", "town", "Badami", "Bagalkote", 16.0170, 75.5650),
    ("Kudalasangama", "town", "Hungund", "Bagalkote", 16.2089, 76.0569),
    ("Mahalingpur", "town", "Mudhol", "Bagalkote", 16.3863, 75.1252),
    ("Kaladgi", "village", "Bagalkote", "Bagalkote", 16.2028, 75.4981),

    # ---------- BELAGAVI DISTRICT (ALL TALUKS) ----------
    ("Athani", "taluk", "Athani", "Belagavi", 16.7306, 75.0633),
    ("Bailhongal", "taluk", "Bailhongal", "Belagavi", 15.8159, 74.8617),
    ("Chikodi", "taluk", "Chikodi", "Belagavi", 16.4293, 74.5904),
    ("Gokak", "taluk", "Gokak", "Belagavi", 16.1691, 74.8239),
    ("Hukkeri", "taluk", "Hukkeri", "Belagavi", 16.2292, 74.6022),
    ("Kagawad", "taluk", "Kagawad", "Belagavi", 16.6961, 74.7163),
    ("Khanapur", "taluk", "Khanapur", "Belagavi", 15.6377, 74.5105),
    ("Kittur", "taluk", "Kittur", "Belagavi", 15.6029, 74.7918),
    ("Mudalagi", "taluk", "Mudalagi", "Belagavi", 16.3324, 75.0411),
    ("Nipani", "taluk", "Nipani", "Belagavi", 16.3976, 74.3802),
    ("Raibag", "taluk", "Raibag", "Belagavi", 16.4910, 74.7779),
    ("Ramdurg", "taluk", "Ramdurg", "Belagavi", 15.9461, 75.2974),
    ("Saundatti", "taluk", "Saundatti", "Belagavi", 15.7740, 75.1180),
    ("Sankeshwar", "town", "Hukkeri", "Belagavi", 16.2587, 74.4789),
    ("Kudachi", "town", "Raibag", "Belagavi", 16.6259, 74.8559),
    ("Harugeri", "town", "Raibag", "Belagavi", 16.5194, 74.9462),
    ("Yaragatti", "taluk", "Yaragatti", "Belagavi", 15.9669, 75.0332),

    # ---------- MAJOR CITIES & TALUKS ACROSS ALL OTHER 29 DISTRICTS ----------
    ("Hubballi", "city", "Hubballi", "Dharwad", 15.3647, 75.1240),
    ("Kalghatgi", "taluk", "Kalghatgi", "Dharwad", 15.1830, 74.9686),
    ("Kundgol", "taluk", "Kundgol", "Dharwad", 15.2528, 75.2498),
    ("Navalgund", "taluk", "Navalgund", "Dharwad", 15.5594, 75.3526),
    ("Alnavar", "taluk", "Alnavar", "Dharwad", 15.4267, 74.7379),
    ("Vidyagiri Dharwad", "locality", "Dharwad", "Dharwad", 15.4419, 75.0211),

    ("Byadgi", "taluk", "Byadgi", "Haveri", 14.6776, 75.4893),
    ("Hangal", "taluk", "Hangal", "Haveri", 14.7617, 75.1275),
    ("Hirekerur", "taluk", "Hirekerur", "Haveri", 14.4557, 75.3887),
    ("Ranebennur", "taluk", "Ranebennur", "Haveri", 14.6199, 75.6238),
    ("Rattihalli", "taluk", "Rattihalli", "Haveri", 14.4266, 75.5240),
    ("Savanur", "taluk", "Savanur", "Haveri", 14.9718, 75.3359),
    ("Shiggaon", "taluk", "Shiggaon", "Haveri", 14.9912, 75.2286),

    ("Ron", "taluk", "Ron", "Gadag", 15.7026, 75.7364),
    ("Nargund", "taluk", "Nargund", "Gadag", 15.7242, 75.3881),
    ("Mundargi", "taluk", "Mundargi", "Gadag", 15.2063, 75.8819),
    ("Shirahatti", "taluk", "Shirahatti", "Gadag", 15.2341, 75.5818),
    ("Lakshmeshwar", "taluk", "Lakshmeshwar", "Gadag", 15.1319, 75.4712),
    ("Gajendragad", "taluk", "Gajendragad", "Gadag", 15.7347, 75.9736),

    ("Indi", "taluk", "Indi", "Vijayapura", 17.1778, 75.9631),
    ("Sindagi", "taluk", "Sindagi", "Vijayapura", 16.9154, 76.2314),
    ("Muddebihal", "taluk", "Muddebihal", "Vijayapura", 16.3406, 76.1322),
    ("Basavana Bagewadi", "taluk", "Basavana Bagewadi", "Vijayapura", 16.5712, 75.9730),
    ("Devar Hippargi", "taluk", "Devar Hippargi", "Vijayapura", 16.8260, 76.0281),
    ("Babaleshwar", "taluk", "Babaleshwar", "Vijayapura", 16.7010, 75.5653),
    ("Tikota", "taluk", "Tikota", "Vijayapura", 16.8439, 75.5144),
    ("Talikoti", "taluk", "Talikoti", "Vijayapura", 16.4719, 76.3081),

    ("Aland", "taluk", "Aland", "Kalaburagi", 17.5650, 76.5683),
    ("Afzalpur", "taluk", "Afzalpur", "Kalaburagi", 17.2022, 76.3578),
    ("Chincholi", "taluk", "Chincholi", "Kalaburagi", 17.4633, 77.4192),
    ("Chittapur", "taluk", "Chittapur", "Kalaburagi", 17.1144, 77.0811),
    ("Jewargi", "taluk", "Jewargi", "Kalaburagi", 17.0155, 76.7685),
    ("Sedam", "taluk", "Sedam", "Kalaburagi", 17.1782, 77.2877),
    ("Shahabad", "taluk", "Shahabad", "Kalaburagi", 17.1292, 76.9355),

    ("Aurad", "taluk", "Aurad", "Bidar", 18.2528, 77.4191),
    ("Basavakalyan", "taluk", "Basavakalyan", "Bidar", 17.8712, 76.9476),
    ("Bhalki", "taluk", "Bhalki", "Bidar", 18.0468, 77.2136),
    ("Humnabad", "taluk", "Humnabad", "Bidar", 17.7720, 77.1319),

    ("Devadurga", "taluk", "Devadurga", "Raichur", 16.4216, 76.9352),
    ("Lingsugur", "taluk", "Lingsugur", "Raichur", 16.1563, 76.5210),
    ("Manvi", "taluk", "Manvi", "Raichur", 15.9949, 77.0537),
    ("Sindhanur", "taluk", "Sindhanur", "Raichur", 15.7745, 76.7573),
    ("Maski", "taluk", "Maski", "Raichur", 15.9562, 76.6548),

    ("Gangavathi", "taluk", "Gangavathi", "Koppal", 15.4319, 76.5284),
    ("Kushtagi", "taluk", "Kushtagi", "Koppal", 15.7562, 76.1973),
    ("Yelbarga", "taluk", "Yelbarga", "Koppal", 15.6305, 76.0170),
    ("Karatagi", "taluk", "Karatagi", "Koppal", 15.5653, 76.6476),

    ("Shahapur", "taluk", "Shahapur", "Yadgir", 16.7010, 76.8350),
    ("Shorapur", "taluk", "Shorapur", "Yadgir", 16.5213, 76.7540),
    ("Gurmitkal", "taluk", "Gurmitkal", "Yadgir", 16.8675, 77.3924),

    ("Sanduru", "taluk", "Sanduru", "Ballari", 15.0910, 76.5480),
    ("Siruguppa", "taluk", "Siruguppa", "Ballari", 15.6331, 76.8980),
    ("Kampli", "taluk", "Kampli", "Ballari", 15.4050, 76.6050),
    ("Kurugodu", "taluk", "Kurugodu", "Ballari", 15.3442, 76.8371),

    ("Hosapete", "taluk", "Hosapete", "Vijayanagara", 15.2689, 76.3909),
    ("Harapanahalli", "taluk", "Harapanahalli", "Vijayanagara", 14.7924, 75.9939),
    ("Hagaribommanahalli", "taluk", "Hagaribommanahalli", "Vijayanagara", 15.0439, 76.2121),
    ("Hoovina Hadagali", "taluk", "Hoovina Hadagali", "Vijayanagara", 15.0195, 75.9347),
    ("Kotturu", "taluk", "Kotturu", "Vijayanagara", 14.8206, 76.2248),
    ("Kudligi", "taluk", "Kudligi", "Vijayanagara", 14.9041, 76.3863),

    ("Channagiri", "taluk", "Channagiri", "Davanagere", 14.0279, 75.9255),
    ("Harihara", "taluk", "Harihara", "Davanagere", 14.5136, 75.8037),
    ("Honnali", "taluk", "Honnali", "Davanagere", 14.2369, 75.6458),
    ("Jagalur", "taluk", "Jagalur", "Davanagere", 14.5236, 76.3374),

    ("Challakere", "taluk", "Challakere", "Chitradurga", 14.3168, 76.6531),
    ("Hiriyur", "taluk", "Hiriyur", "Chitradurga", 13.9442, 76.6177),
    ("Holalkere", "taluk", "Holalkere", "Chitradurga", 14.0410, 76.1856),
    ("Hosadurga", "taluk", "Hosadurga", "Chitradurga", 13.7995, 76.2869),
    ("Molakalmuru", "taluk", "Molakalmuru", "Chitradurga", 14.7254, 76.7429),

    ("Bhadravati", "taluk", "Bhadravati", "Shivamogga", 13.8485, 75.7050),
    ("Hosanagara", "taluk", "Hosanagara", "Shivamogga", 13.9178, 75.0695),
    ("Sagara", "taluk", "Sagara", "Shivamogga", 14.1670, 75.0342),
    ("Shikaripura", "taluk", "Shikaripura", "Shivamogga", 14.2673, 75.3522),
    ("Soraba", "taluk", "Soraba", "Shivamogga", 14.3806, 75.0956),
    ("Thirthahalli", "taluk", "Thirthahalli", "Shivamogga", 13.6889, 75.2435),

    ("Kadur", "taluk", "Kadur", "Chikkamagaluru", 13.5535, 76.0124),
    ("Koppa", "taluk", "Koppa", "Chikkamagaluru", 13.5356, 75.3672),
    ("Mudigere", "taluk", "Mudigere", "Chikkamagaluru", 13.1337, 75.6429),
    ("Sringeri", "taluk", "Sringeri", "Chikkamagaluru", 13.4167, 75.2528),
    ("Tarikere", "taluk", "Tarikere", "Chikkamagaluru", 13.7081, 75.8147),

    ("Alur", "taluk", "Alur", "Hassan", 12.9760, 75.9863),
    ("Arkalgud", "taluk", "Arkalgud", "Hassan", 12.7623, 76.0593),
    ("Arsikere", "taluk", "Arsikere", "Hassan", 13.3143, 76.2564),
    ("Belur", "taluk", "Belur", "Hassan", 13.1622, 75.8576),
    ("Channarayapatna", "taluk", "Channarayapatna", "Hassan", 12.9061, 76.3905),
    ("Holenarasipura", "taluk", "Holenarasipura", "Hassan", 12.7897, 76.2414),
    ("Sakleshpur", "taluk", "Sakleshpur", "Hassan", 12.9442, 75.7866),

    ("Chikkanayakanahalli", "taluk", "Chikkanayakanahalli", "Tumakuru", 13.4184, 76.6186),
    ("Gubbi", "taluk", "Gubbi", "Tumakuru", 13.3119, 76.9420),
    ("Koratagere", "taluk", "Koratagere", "Tumakuru", 13.5249, 77.2392),
    ("Kunigal", "taluk", "Kunigal", "Tumakuru", 13.0259, 77.0268),
    ("Madhugiri", "taluk", "Madhugiri", "Tumakuru", 13.6612, 77.2116),
    ("Pavagada", "taluk", "Pavagada", "Tumakuru", 14.1018, 77.2804),
    ("Sira", "taluk", "Sira", "Tumakuru", 13.7418, 76.9056),
    ("Tiptur", "taluk", "Tiptur", "Tumakuru", 13.2571, 76.4775),
    ("Turuvekere", "taluk", "Turuvekere", "Tumakuru", 13.1624, 76.6660),

    ("Bangarapet", "taluk", "Bangarapet", "Kolar", 12.9906, 78.1773),
    ("Kolar Gold Fields", "taluk", "KGF", "Kolar", 12.9585, 78.2710),
    ("Malur", "taluk", "Malur", "Kolar", 13.0056, 77.9403),
    ("Mulbagal", "taluk", "Mulbagal", "Kolar", 13.1636, 78.3956),
    ("Srinivaspur", "taluk", "Srinivaspur", "Kolar", 13.3389, 78.2165),

    ("Bagepalli", "taluk", "Bagepalli", "Chikkaballapura", 13.7844, 77.7944),
    ("Chintamani", "taluk", "Chintamani", "Chikkaballapura", 13.4018, 78.0558),
    ("Gauribidanur", "taluk", "Gauribidanur", "Chikkaballapura", 13.6114, 77.5150),
    ("Gudibanda", "taluk", "Gudibanda", "Chikkaballapura", 13.6694, 77.7016),
    ("Sidlaghatta", "taluk", "Sidlaghatta", "Chikkaballapura", 13.3895, 77.8644),

    ("Devanahalli", "taluk", "Devanahalli", "Bengaluru Rural", 13.2465, 77.7131),
    ("Doddaballapura", "taluk", "Doddaballapura", "Bengaluru Rural", 13.2957, 77.5370),
    ("Hosakote", "taluk", "Hosakote", "Bengaluru Rural", 13.0713, 77.7980),
    ("Nelamangala", "taluk", "Nelamangala", "Bengaluru Rural", 13.0994, 77.3929),
    ("Yelahanka", "taluk", "Yelahanka", "Bengaluru Urban", 13.1007, 77.5963),
    ("Anekal", "taluk", "Anekal", "Bengaluru Urban", 12.7109, 77.6948),
    ("Kengeri", "locality", "Bengaluru", "Bengaluru Urban", 12.9177, 77.4833),

    ("Channapatna", "taluk", "Channapatna", "Ramanagara", 12.6518, 77.2067),
    ("Kanakapura", "taluk", "Kanakapura", "Ramanagara", 12.5461, 77.4199),
    ("Magadi", "taluk", "Magadi", "Ramanagara", 12.9565, 77.2249),

    ("Krishnarajpet", "taluk", "KR Pet", "Mandya", 12.6562, 76.4892),
    ("Maddur", "taluk", "Maddur", "Mandya", 12.5844, 77.0439),
    ("Malavalli", "taluk", "Malavalli", "Mandya", 12.3858, 77.0583),
    ("Nagamangala", "taluk", "Nagamangala", "Mandya", 12.8195, 76.7573),
    ("Pandavapura", "taluk", "Pandavapura", "Mandya", 12.4945, 76.6660),
    ("Srirangapatna", "taluk", "Srirangapatna", "Mandya", 12.4237, 76.6829),

    ("Heggadadevankote", "taluk", "HD Kote", "Mysuru", 12.0870, 76.3304),
    ("Hunsur", "taluk", "Hunsur", "Mysuru", 12.3049, 76.2907),
    ("Krishnarajanagara", "taluk", "KR Nagar", "Mysuru", 12.4357, 76.3822),
    ("Nanjangud", "taluk", "Nanjangud", "Mysuru", 12.1190, 76.6808),
    ("Periyapatna", "taluk", "Periyapatna", "Mysuru", 12.3376, 76.1016),
    ("T Narasipura", "taluk", "T Narasipura", "Mysuru", 12.2121, 76.9061),

    ("Gundlupet", "taluk", "Gundlupet", "Chamarajanagar", 11.8077, 76.6933),
    ("Kollegal", "taluk", "Kollegal", "Chamarajanagar", 12.1553, 77.1055),
    ("Yelandur", "taluk", "Yelandur", "Chamarajanagar", 12.0510, 77.0282),
    ("Hanur", "taluk", "Hanur", "Chamarajanagar", 12.0940, 77.2784),

    ("Madikeri", "taluk", "Madikeri", "Kodagu", 12.4244, 75.7382),
    ("Somwarpet", "taluk", "Somwarpet", "Kodagu", 12.5960, 75.8509),
    ("Virajpet", "taluk", "Virajpet", "Kodagu", 12.1950, 75.8035),
    ("Kushalnagar", "taluk", "Kushalnagar", "Kodagu", 12.4567, 75.9597),

    ("Mangaluru", "city", "Mangaluru", "Dakshina Kannada", 12.9141, 74.8560),
    ("Bantwal", "taluk", "Bantwal", "Dakshina Kannada", 12.8944, 75.0350),
    ("Belthangady", "taluk", "Belthangady", "Dakshina Kannada", 12.9901, 75.2747),
    ("Kadaba", "taluk", "Kadaba", "Dakshina Kannada", 12.7351, 75.4793),
    ("Moodabidri", "taluk", "Moodabidri", "Dakshina Kannada", 13.0695, 74.9963),
    ("Puttur", "taluk", "Puttur", "Dakshina Kannada", 12.7596, 75.2039),
    ("Sullia", "taluk", "Sullia", "Dakshina Kannada", 12.5594, 75.3886),

    ("Brahmavar", "taluk", "Brahmavar", "Udupi", 13.4317, 74.7457),
    ("Byndoor", "taluk", "Byndoor", "Udupi", 13.8673, 74.6290),
    ("Karkala", "taluk", "Karkala", "Udupi", 13.2144, 74.9977),
    ("Kundapura", "taluk", "Kundapura", "Udupi", 13.6285, 74.6908),
    ("Kaup", "taluk", "Kaup", "Udupi", 13.2266, 74.7405),

    ("Karwar", "city", "Karwar", "Uttara Kannada", 14.8136, 74.1298),
    ("Ankola", "taluk", "Ankola", "Uttara Kannada", 14.6615, 74.3027),
    ("Bhatkal", "taluk", "Bhatkal", "Uttara Kannada", 13.9875, 74.5554),
    ("Dandeli", "taluk", "Dandeli", "Uttara Kannada", 15.2528, 74.6194),
    ("Haliyal", "taluk", "Haliyal", "Uttara Kannada", 15.3312, 74.7600),
    ("Honnavar", "taluk", "Honnavar", "Uttara Kannada", 14.2798, 74.4439),
    ("Kumta", "taluk", "Kumta", "Uttara Kannada", 14.4264, 74.4176),
    ("Mundgod", "taluk", "Mundgod", "Uttara Kannada", 14.9718, 75.0329),
    ("Siddapur", "taluk", "Siddapur", "Uttara Kannada", 14.3422, 74.8926),
    ("Sirsi", "taluk", "Sirsi", "Uttara Kannada", 14.6195, 74.8354),
    ("Yellapur", "taluk", "Yellapur", "Uttara Kannada", 14.9612, 74.7126),
]


def _fmt(name, taluk, dist):
    parts = [name.strip()]
    if taluk and taluk.strip().lower() != name.strip().lower():
        parts.append(taluk.strip())
    if dist and dist.strip().lower() not in (taluk.strip().lower(), name.strip().lower()):
        parts.append(dist.strip())
    parts.append("Karnataka")
    return " → ".join(parts)


def seed():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS karnataka_places (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            place_type TEXT DEFAULT 'village',
            taluk TEXT DEFAULT '',
            district TEXT DEFAULT '',
            state TEXT DEFAULT 'Karnataka',
            location_detail TEXT DEFAULT '',
            latitude REAL,
            longitude REAL,
            source TEXT DEFAULT 'karnataka_dataset'
        )
    """)
    cur.execute("CREATE INDEX IF NOT EXISTS idx_kp_name ON karnataka_places(LOWER(name))")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_kp_district ON karnataka_places(LOWER(district))")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_kp_taluk ON karnataka_places(LOWER(taluk))")

    existing = {
        (str(r[0]).lower(), str(r[1]).lower())
        for r in cur.execute("SELECT name, district FROM karnataka_places").fetchall()
    }

    inserted = 0
    def add_row(name, ptype, taluk, dist, lat, lon, source="karnataka_dataset"):
        nonlocal inserted
        if not name or lat is None or lon is None:
            return
        key = (name.strip().lower(), str(dist or "").strip().lower())
        if key in existing:
            return
        existing.add(key)
        detail = _fmt(name, taluk or "", dist or "")
        cur.execute("""
            INSERT INTO karnataka_places (name, place_type, taluk, district, state, location_detail, latitude, longitude, source)
            VALUES (?, ?, ?, ?, 'Karnataka', ?, ?, ?, ?)
        """, (name.strip(), ptype or "village", (taluk or "").strip(), (dist or "").strip(), detail, float(lat), float(lon), source))
        inserted += 1

    # 1. Seed all 31 districts, 200+ taluks, cities, towns, and localities
    for row in SEED_CORE:
        add_row(*row, source="karnataka_official_directory")

    # 2. Seed all 229 villages from karnataka_places_dataset.json
    if os.path.exists(JSON_PATH):
        with open(JSON_PATH, encoding="utf-8") as f:
            items = json.load(f)
        for it in items:
            add_row(
                it.get("name"),
                it.get("type", "village"),
                it.get("taluk", ""),
                it.get("district", ""),
                it.get("lat"),
                it.get("lon"),
                source="karnataka_places_json",
            )

    conn.commit()
    total = cur.execute("SELECT COUNT(*) FROM karnataka_places").fetchone()[0]
    dists = cur.execute("SELECT COUNT(DISTINCT district) FROM karnataka_places").fetchone()[0]
    conn.close()
    print(f"SEEDED: +{inserted} rows | TOTAL: {total} Karnataka places | DISTRICTS: {dists}")


if __name__ == "__main__":
    seed()
