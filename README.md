# Universoul web

https://universouldance.com

- Texty, fotky a videá: `obsah/*.json` – upravuje sa cez [Pages CMS](https://app.pagescms.org) (nastavenie v `.pages.yml`).
- Vzhľad: `sablony/*.html`, `style.css`, `site.js`.
- Lekcie a retreaty v sekcii Coming up idú z Google kalendára danceuniversoul (Apps Script).
- Po každom uložení GitHub Actions spustí `python3 zostav.py` a zverejní `_site/` na GitHub Pages.

Lokálne: `python3 zostav.py && python3 -m http.server 8767 -d _site` → http://localhost:8767
