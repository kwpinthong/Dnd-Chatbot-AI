"""Measure a Core board: buttons under 44px, text under 12px, header/dock height, horizontal scroll.
usage: measure.py <board.html> <width> <height>   (one board)
       measure.py                                 (the 4 boards UI-P1/P2 at 1366x900, UI-M1/M2 at 390x844, next to ../html)
Needs python playwright (pip install playwright) and Chrome."""
import pathlib, sys
from playwright.sync_api import sync_playwright

HTML = pathlib.Path(__file__).resolve().parent.parent / 'html'
ALL = [(str(HTML / 'UI-P1.html'), 1366, 900), (str(HTML / 'UI-P2.html'), 1366, 900),
       (str(HTML / 'UI-M1.html'), 390, 844), (str(HTML / 'UI-M2.html'), 390, 844)]
# visible only (box > 0 and not display:none/visibility:hidden)
JS = '''()=>{const o={};
const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'};
o.small=[...document.querySelectorAll('button,input,[role=button]')].filter(vis).map(e=>{const r=e.getBoundingClientRect();return [e.className||e.tagName,Math.round(r.width),Math.round(r.height)]}).filter(x=>x[1]<44||x[2]<44);
const fs={};document.querySelectorAll('body *').forEach(e=>{if(vis(e)&&[...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim())){const s=parseFloat(getComputedStyle(e).fontSize);if(s<12){fs[s]=(fs[s]||[]);fs[s].push((e.className||e.tagName)+':'+e.textContent.trim().slice(0,14))}}});o.tiny=fs;
const h=q=>{const e=document.querySelector(q);return e?Math.round(e.getBoundingClientRect().height):null};
o.hdr=h('.masthead');o.dock=h('.action-dock');
o.hscroll=document.documentElement.scrollWidth>innerWidth;
o.h=[...document.querySelectorAll('h1,h2,h3')].map(e=>e.tagName+':'+e.textContent.trim().slice(0,12));
return o}'''

# independent of JS above: min visible button height, count, min visible text font size
MIN = '''()=>{const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'};
const b=[...document.querySelectorAll('button,input,[role=button]')].filter(vis).map(e=>Math.round(e.getBoundingClientRect().height));
let f=99;document.querySelectorAll('body *').forEach(e=>{if(vis(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))f=Math.min(f,parseFloat(getComputedStyle(e).fontSize))});
return [b.length?Math.min(...b):0,b.length,f]}'''

jobs = [(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]))] if len(sys.argv) == 4 else ALL
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
    for f, w, h in jobs:
        pg = b.new_page(viewport={'width': w, 'height': h})
        pg.goto(pathlib.Path(f).resolve().as_uri())
        pg.evaluate('document.fonts.ready')
        r = pg.evaluate(JS)
        print(pathlib.Path(f).name, w, h, r)
        m = pg.evaluate(MIN)
        print(f"SUMMARY button min height: {m[0]}px ({m[1]} visible buttons; <44px: {len(r['small'])})")
        print(f"SUMMARY smallest visible font: {m[2]}px (<12px: {sum(r['tiny'].values()) if r['tiny'] else 0} kinds: {list(r['tiny']) if r['tiny'] else 'none'})")
        print(f"SUMMARY horizontal scroll: {'yes' if r['hscroll'] else 'no'}")
        print(f"SUMMARY masthead height: {r['hdr']}px  dock height: {r['dock']}px")
    b.close()
