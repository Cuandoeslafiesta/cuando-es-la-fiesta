"""python scripts/ine.py diccionario26.xlsx (requiere openpyxl).
https://www.ine.es/daco/daco42/codmun/diccionario26.xlsx
"""
import json
import sys
import openpyxl

regions = 'Andalucía|Aragón|Principado de Asturias|Illes Balears|Canarias|Cantabria|Castilla y León|Castilla-La Mancha|Cataluña|Comunitat Valenciana|Extremadura|Galicia|Comunidad de Madrid|Región de Murcia|Comunidad Foral de Navarra|País Vasco|La Rioja|Ceuta|Melilla'.split('|')
provinces = 'Araba/Álava|Albacete|Alicante/Alacant|Almería|Ávila|Badajoz|Illes Balears|Barcelona|Burgos|Cáceres|Cádiz|Castellón/Castelló|Ciudad Real|Córdoba|A Coruña|Cuenca|Girona|Granada|Guadalajara|Gipuzkoa|Huelva|Huesca|Jaén|León|Lleida|La Rioja|Lugo|Madrid|Málaga|Murcia|Navarra|Ourense|Asturias|Palencia|Las Palmas|Pontevedra|Salamanca|Santa Cruz de Tenerife|Cantabria|Segovia|Sevilla|Soria|Tarragona|Teruel|Toledo|Valencia/València|Valladolid|Bizkaia|Zamora|Zaragoza|Ceuta|Melilla'.split('|')
data = {}
rows = openpyxl.load_workbook(sys.argv[1], read_only=True).active.values
assert '2026' in next(rows)[0]
assert next(rows) == ('CODAUTO','CPRO','CMUN','DC','NOMBRE')
for region, province, town, dc, name in rows:
    region, province, town, dc = (str(int(x)).zfill(n) for x, n in zip((region, province, town, dc), (2,2,3,1)))
    group = data.setdefault(regions[int(region)-1], {}).setdefault(provinces[int(province)-1], {})
    assert name.strip() not in group
    group[name.strip()] = [region, province + town, dc]
assert len(data) == 19 and sum(map(len, data.values())) == 52
assert sum(len(towns) for group in data.values() for towns in group.values()) == 8132
with open('assets/ine.json','w',encoding='utf8') as out:
    json.dump(data, out, ensure_ascii=False, indent=1)
