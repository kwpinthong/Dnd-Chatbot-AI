import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',args=['--no-sandbox'])
    for f,w,h in [('UI-P1-core.html',1366,900),('UI-M1-core.html',390,844)]:
        pg=b.new_page(viewport={'width':w,'height':h}); pg.goto('file:///home/user/out/'+f)
        r=pg.evaluate('''()=>{const o={};
        o.small=[...document.querySelectorAll('button,input,[role=button]')].map(e=>{const r=e.getBoundingClientRect();return [e.className||e.tagName,Math.round(r.width),Math.round(r.height)]}).filter(x=>x[1]<44||x[2]<44);
        const fs={};document.querySelectorAll('body *').forEach(e=>{if(e.childNodes&&[...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim())){const s=parseFloat(getComputedStyle(e).fontSize);if(s<12){fs[s]=(fs[s]||[]);fs[s].push((e.className||e.tagName)+':'+e.textContent.trim().slice(0,14))}}});o.tiny=fs;
        o.hdr=Math.round(document.querySelector('.masthead').getBoundingClientRect().height);o.dock=Math.round(document.querySelector('.action-dock').getBoundingClientRect().height);
        o.hscroll=document.documentElement.scrollWidth>innerWidth;
        o.h=[...document.querySelectorAll('h1,h2,h3')].map(e=>e.tagName+':'+e.textContent.trim().slice(0,12));
        return o}''')
        print(f,r)
    b.close()
