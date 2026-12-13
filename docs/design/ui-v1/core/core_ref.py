#!/usr/bin/env python3
"""Build Core-style play page reference boards (UI-P1, UI-P2, UI-M1, UI-M2) from the Core prototype CSS.
usage A (preview, images inline): core_ref.py <core.html> <core zips unpacked dir> <game images dir> <out dir>
usage B (repo): core_ref.py <core.html> --repo <apps/web/src/assets> <out dir>
  B writes UI-{P1,P2,M1,M2}.html + img/*.webp copied from the repo's own (Core-recoloured) assets."""
import base64, re, sys, pathlib

import shutil
REPO = sys.argv[2] == '--repo'
if REPO:
    core_html, ra, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4])
else:
    core_html, cx, gi, out = map(pathlib.Path, sys.argv[1:5])
(out / 'img').mkdir(parents=True, exist_ok=True)
src = core_html.read_text(encoding='utf-8')
head_css = src[src.index('<style>') + 7: src.index('</style>')]
if REPO:  # the app's own fonts (tokens.css), not the prototype's embedded ones, so the boards match the app pixel for pixel
    head_css = re.sub(r'@font-face\{[^}]*\}', '', head_css)
    F = '../../../../apps/web/src/assets/fonts/woff2/'
    head_css = ''.join(f'@font-face{{font-family:"{n}";src:url({F}{f}) format("woff2");font-weight:{w};font-display:block}}' for n, f, w in [
        ('Anuphan', 'Anuphan-400.woff2', 400), ('Anuphan', 'Anuphan-500.woff2', 500), ('Anuphan', 'Anuphan-600.woff2', 600),
        ('Noto Serif Thai', 'NotoSerifThai-400.woff2', 400), ('Trirong', 'Trirong-Medium.woff2', 500), ('Trirong', 'Trirong-SemiBold.woff2', 600)]) + head_css
    head_css += ':root{--sans:"Anuphan",sans-serif;--serif:Georgia,"Noto Serif Thai","Trirong",serif}'
svgdefs = re.search(r'<svg xmlns.*?</svg>', src, re.S).group(0)


def img(repo_rel, preview_path):
    if REPO:
        p = ra / repo_rel
        shutil.copyfile(p, out / 'img' / p.name)
        return 'img/' + p.name
    return uri(preview_path)


def uri(p, mime=None):
    p = pathlib.Path(p)
    mime = mime or {'.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg'}[p.suffix]
    return f'data:{mime};base64,' + base64.b64encode(p.read_bytes()).decode()


G = (lambda f: gi / f) if not REPO else (lambda f: None)
BG = img('illustrations/place-dawn-church-noctherion.webp', None if REPO else cx / 'Location-Art-36/scenes/dawn_church/noctherion.webp')
NPC = img('npcs/npc-09-guarded.webp', None if REPO else cx / 'NPC-Feeling-Sprites/sprites/NPC_SERENA/guarded.png')
AV = {k: img(f'avatars/avatar-{n}.webp', G(f'avatar-{n}.webp')) for k, n in [('kai', '01'), ('min', '02'), ('ton', '05'), ('may', '10')]}
SK = lambda s: img(f'skills/skill-{s}.webp', G(f'skill-{s}.webp'))
FEAR = img('statuses/status-fear.webp', G('status-fear.webp'))
STI = f'<img class="pm-st" src="{FEAR}" alt="หวาดกลัว">'
I = lambda n: f'<svg aria-hidden="true"><use href="#{n}"/></svg>'

extra_css = """
/* ---- additions for the game (not in the Core prototype) ---- */
/* audit 2026-12-13: no text under 12px, 44px targets on phones */
.brand small,.scene-location small,.meter,.clock small,.tag-count,.hint,.turnbar .chip,.chat-head span{font-size:12px !important}
.bubble b,.log-entry.narr b,.log-entry.turn{font-size:12px !important}
.status{width:43px;height:43px}
.close-npc{width:36px !important;height:36px !important}
.pm-sta,.pm-st,.type-pick{display:none}
@media(min-width:761px){.shell{width:calc(100% - 40px)}.header-inner{gap:12px}.toolbar{gap:6px;padding-left:12px}.player-strip{gap:10px}.meters{width:138px}.clock{padding-left:10px}}
.party{display:flex;gap:6px;border-left:1px solid var(--line);padding-left:14px}
.pm{display:grid;grid-template-columns:30px 56px;grid-template-rows:auto auto;column-gap:7px;align-items:center;padding:3px 6px;border:1px solid transparent;border-radius:7px}
.pm.me{border-color:#796748;background:#1d261f}
.pm img{grid-row:1/3;width:30px;height:30px;border-radius:50%;object-fit:cover;border:1px solid #8a7351}
.pm b{font:600 13px/1.2 var(--sans);display:flex;justify-content:space-between}.pm b i{font:400 12px var(--sans);color:var(--muted);font-style:normal}
.pm b i.typing{color:var(--gold)}
.pm progress{height:4px}
.status img{width:26px;height:26px;border-radius:5px}
.turnbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.turnbar .chip{display:inline-flex;align-items:center;gap:4px;padding:1px 7px 1px 2px;border:1px solid #586550;border-radius:999px;background:#1a231cd9;font-size:11px;color:#e6dcc5}
.turnbar .chip img{width:18px;height:18px;border-radius:50%}
.turnbar .chip.done{opacity:.6}.turnbar .chip.wait{border-color:var(--gold);color:var(--gold)}
.turnbar .wait-t{color:var(--gold);font-weight:600;font-variant-numeric:tabular-nums}
.log-entry.narr{align-self:stretch;max-width:min(100%,560px);text-align:left;color:#f2ebd9}
.log-entry.narr b{display:block;color:var(--gold);font-size:.78em;font-weight:600;margin-bottom:2px}
.roll{display:inline-flex !important;align-items:center;gap:9px;padding:6px 10px !important}
.roll img{width:28px;height:28px;border-radius:5px}
.roll .sum{font:600 18px var(--serif);color:#ffe4a2;background:none !important;padding:0 !important}
.roll .ok{background:#233a2d !important;color:#d4f1da !important}
.st-chip{display:inline-flex !important;align-items:center;gap:5px}
.st-chip img{width:16px;height:16px;border-radius:3px}
.quick.main{border-color:#a08659;color:#f0dfbf;background:#2a2a1e}
.sep{width:1px;background:var(--line);margin:2px 4px}
form .field{flex:1;position:relative;display:flex}
form .count{position:absolute;right:10px;bottom:6px;font-size:12px;color:var(--muted)}
.hint{color:var(--muted);font-size:11px;margin-top:5px;text-align:right}
.panel-skills{width:min(640px,calc(100% - 24px))}
.sk{display:grid;grid-template-columns:44px 1fr auto;gap:10px;align-items:center;padding:9px 11px;border:1px solid #465145;background:#222e25;border-radius:8px}
.sk img{width:44px;height:44px;border-radius:7px;border:1px solid #6d5d40}
.sk strong{font:600 15px var(--serif)}.sk p{font-size:12px;color:var(--muted);margin-top:2px}
.tag{display:inline-block;font-size:12px;padding:0 6px;border-radius:4px;margin-left:6px;vertical-align:2px;border:1px solid}
.t-buff{color:#9acba9;border-color:#4f7a5c}.t-off{color:#f0aa68;border-color:#7a5634}.t-def{color:#dbb780;border-color:#7a6542}.t-debuff{color:#f0958a;border-color:#7a4842}
.state{font-size:12px;white-space:nowrap;color:var(--muted)}.state.ok{color:#9acba9}.state.used{color:#f0958a}
.sk.sel{border-color:var(--gold);background:#2b3326}
.sk-foot{display:flex;justify-content:flex-end;gap:8px;padding-top:4px}
.ghost{padding:8px 13px;border:1px solid #64765e;background:#28392b;color:#e1ead9;border-radius:7px}
dialog[open].static{position:absolute;inset:0;margin:auto;height:max-content;z-index:5}
.dim{position:absolute;inset:0;background:#080e0acc;backdrop-filter:blur(3px);z-index:4}
@media(max-width:760px){
.brand{display:none}.header-inner{flex-wrap:wrap;gap:8px;padding:8px 0}
.toolbar{order:1;padding:0;border:0;gap:6px}.toolbar .icon-button{width:44px;height:44px}
.player-strip{order:2;width:auto;flex:1;border:0;padding:0;margin:0;justify-content:flex-end;gap:6px}
.player-strip .meters{display:none}.player-strip .status{display:none}
.clock{padding:0 4px;border-left:0}.clock .dial{width:32px;height:32px}.clock strong{font-size:13px}
.player-strip>.icon-button:last-child{width:44px;height:44px}
.party{order:3;width:100%;border:0;padding:0;gap:6px;justify-content:space-between}
.pm{flex:1;grid-template-columns:28px 1fr;column-gap:6px;padding:3px 5px;min-height:44px}.pm img{width:28px;height:28px}
.pm b i{display:none}.pm.me{border-color:#a08659}.pm-sta{display:block;margin-top:3px}
.pm .pm-st{display:inline-block;width:18px;height:18px;border-radius:4px;margin-left:4px}
.turnbar .chip span{display:none}.turnbar .chip{padding:1px}
.hint{display:none}.count{display:none}
.actions{flex-wrap:nowrap;gap:6px}.quick{min-height:44px;font-size:13px}
.quick:not(.main){font-size:0;gap:0;padding:0;width:44px;justify-content:center}.quick:not(.main) svg{width:18px;height:18px}.sep{display:none}
.location-tools .rail-button{min-height:44px}.npc-button{min-height:36px}
.close-npc{width:44px !important;height:44px !important}
.clock{min-height:44px}.npc-button{min-height:44px !important}.clock .dial{display:none}.clock small{display:none}.clock strong{white-space:nowrap}
.quick{white-space:nowrap}.quick:not(.main){display:none}.type-pick{display:inline-flex !important;flex:1;justify-content:space-between}
.sprite-label h3{font-size:18px !important;white-space:nowrap}.sprite-label{width:min(100%,190px) !important}
#command-input{min-height:48px}.log{font-size:15px !important}.change-report span{font-size:13px !important}.actor-action{font-size:13px !important}.send{min-height:48px;min-width:64px}
}
"""

extra_css += "\n.pm.other{display:flex;align-items:center;justify-content:center;padding:0 14px;min-height:44px;border:1px solid #33403a;border-radius:8px}.pm.other b{font-size:14px}.pm .ini{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:#22302a;border:1px solid #3c4a40;color:#dbb780;font-family:Georgia,'Noto Serif Thai',serif;font-size:15px;flex:none}\n.sent-count{font-size:13px;color:#dbb780;border:1px solid #4a5a4c;border-radius:999px;padding:3px 10px;white-space:nowrap}\n@media (max-width:600px){.panel-skills .icon-button,.sk-foot button{min-height:44px;min-width:44px}.chat-head{flex-wrap:nowrap !important;flex-direction:row !important;align-items:center;justify-content:space-between}.pm.other{padding:0 6px}.pm .ini{width:28px;height:28px;font-size:13px}.pm.other b{font-size:13px}}\n"

SKILLS = [
    ('blessing-of-hearth', 'Blessing of Hearth', 'บัฟ', 't-buff', 'ฟื้นฟู HP +8 และลดการใช้ Stamina ลง 2 หน่วยในการกระทำช่วยเหลือผู้อื่น', 'ติดตัว', ''),
    ('luminous-strike', 'Luminous Strike', 'โจมตี', 't-off', 'อัดพลังแสงลงในอาวุธหรือการโจมตี สร้างความเสียหายเพิ่มเติม', 'ใช้ได้', 'ok'),
    ('ward-of-light', 'Ward of Light', 'ป้องกัน', 't-def', 'สร้างม่านแสงบาง ๆ ลดความเสียหายกายภาพและเวทมนตร์ 1 ครั้ง', 'ติดตัว', ''),
    ('glare-of-truth', 'Glare of Truth', 'ดีบัฟ', 't-debuff', 'เปิดโปงเจตนาร้าย เป้าหมายใช้ Secret Action ไม่ได้ในช่วงเวลานี้', 'ใช้แล้ววันนี้ 0/1', 'used'),
    ('clear-horizon', 'Clear Horizon', 'บัฟ', 't-buff', 'รักษาสมดุลร่างกาย ฟื้นฟู Stamina +4 เมื่อจบช่วงเวลา', 'ติดตัว', ''),
    ('calculated-blow', 'Calculated Blow', 'โจมตี', 't-off', 'โจมตีจุดอ่อนทางกายภาพอย่างแม่นยำ ความเสียหายคงที่', 'ใช้ได้', 'ok'),
]


def page(width, skills_open=False):
    def pm(k, n):
        if k == 'kai':
            return (f'<div class="pm me"><img src="{AV[k]}" alt=""><b>{n}<i>เจ้า</i>{STI}</b>'
                    f'<progress max="40" value="28" style="--fill:#c87b77" aria-label="HP {n} 28/40"></progress>'
                    f'<progress class="pm-sta" max="30" value="14" style="--fill:#d8b56f" aria-label="Stamina 14/30"></progress></div>')
        return f'<div class="pm other"><b>{n}</b></div>'
    party = ''.join(pm(k, n) for k, n in [('kai', 'ไค'), ('min', 'มิน'), ('ton', 'ต้น'), ('may', 'เมย์')])
    chips = '<span class="sent-count">ส่งแล้ว 3/4</span>'
    dialog = ''
    if skills_open:
        rows = ''.join(
            f'<div class="sk{" sel" if i == 1 else ""}"><img src="{SK(f)}" alt=""><div><strong>{n}<span class="tag {tc}">{t} · B</span></strong><p>{d}</p></div><span class="state {sc}">{st}</span></div>'
            for i, (f, n, t, tc, d, st, sc) in enumerate(SKILLS))
        dialog = (f'<div class="dim"></div><dialog open class="static panel-skills" aria-labelledby="sk-title"><div class="dialog-head"><h2 id="sk-title">{I("spark")}สกิลของไค</h2>'
                  f'<button type="button" class="icon-button" aria-label="ปิดหน้าต่าง">{I("close")}</button></div>'
                  f'<div class="dialog-content"><p>ไค · กรรม ใจดี · สถานะ <strong>หวาดกลัว</strong></p><p>เลือกสกิลที่จะใช้ในตานี้</p>{rows}'
                  f'<div class="sk-foot"><button class="ghost">ยกเลิก</button><button class="primary">{I("spark")}ใช้ Luminous Strike</button></div></div></dialog>')
    return f"""<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Isekai Chronicles — ห้องเล่น (Core)</title><style>{head_css}{extra_css}</style></head><body style="width:{width}px">
{svgdefs}
<header class="masthead"><div class="shell header-inner">
<div class="brand"><div class="crest" aria-hidden="true">{I("compass")}</div><div><h1>Isekai Chronicles</h1><small>ห้อง · เงาใต้โบสถ์</small></div></div>
<nav class="toolbar" aria-label="เมนูห้องเล่น">
<button class="icon-button" title="กระเป๋า" aria-label="กระเป๋า">{I("bag")}</button>
<button class="icon-button" title="สกิล" aria-label="สกิล"{' aria-expanded="true" style="border-color:#a38356;background:#283229"' if skills_open else ''}>{I("spark")}</button>
<button class="icon-button" title="แผนที่" aria-label="แผนที่">{I("map")}</button>
<button class="icon-button" title="ความสัมพันธ์" aria-label="ความสัมพันธ์">{I("heart")}</button></nav>
<div class="party" aria-label="ปาร์ตี้">{party}</div>
<div class="player-strip">
<div class="meters"><div class="meter"><span>HP</span><progress max="40" value="28" style="--fill:#c87b77" aria-label="HP"></progress><b>28/40</b></div>
<div class="meter"><span>Stamina</span><progress max="30" value="14" style="--fill:#87b397" aria-label="Stamina"></progress><b>14/30</b></div></div>
<button class="icon-button status" title="หวาดกลัว" aria-label="สถานะ: หวาดกลัว"><img src="{FEAR}" alt=""></button>
<button class="clock" aria-label="เวลาในเกม"><span class="dial">{I("moon")}</span><span><strong>วันที่ 3 · ตา 2/2</strong><small>ยามดึก · ฝนตก</small></span></button>
<button class="icon-button" title="เมนู" aria-label="เมนู">{I("settings")}</button></div>
</div></header>
<main class="stage" aria-labelledby="location"><img class="stage-backdrop" src="{BG}" alt="โบสถ์แห่งรุ่งอรุณ ยามดึก">
<div class="shell stage-grid"><div class="scene-content">
<div class="location-group"><div class="location-row">
<div class="scene-location"><small>โซนที่ราบทิศเหนือ</small><h2 id="location">โบสถ์แห่งรุ่งอรุณ</h2></div>
<nav class="location-tools" aria-label="ข่าวสาร เบาะแส และ NPC ในฉาก">
<button class="rail-button">{I("news")}<span>ข่าวสาร</span><span class="tag-count">1</span></button>
<button class="rail-button">{I("search")}<span>เบาะแส</span><span class="tag-count">2</span></button>
<div class="nearby-list" role="group" aria-label="NPC ในฉาก">{I("users").replace('<svg', '<svg class="nearby-mark"')}<div class="npc-list"><button class="npc-button" aria-pressed="true"><strong>เซเรน่า</strong></button></div></div>
</nav></div></div>
<section class="log-panel" aria-labelledby="chat-title">
<div class="chat-head"><h2 id="chat-title">{I("chat")}ตา 2/2</h2><div class="turnbar">{chips}</div></div>
<div class="log" role="log" tabindex="0"><div class="log-entries"><div class="log-turn">
<p class="log-entry turn">วันที่ 3 · ยามดึก</p>
<p class="log-entry narr"><b>ผู้เล่าเรื่อง</b>ประตูหินเปิดออกช้าๆ ฝุ่นละอองลอยวนในแสงคบเพลิง กลิ่นกำมะถันโชยขึ้นมาจากโถงเบื้องล่าง</p>
<div class="log-entry npc"><div class="bubble"><b>เลดี้เซเรน่า</b>อย่าเพิ่งเข้าไป ข้าได้ยินเสียงบางอย่างขยับอยู่ในความมืด</div><p class="actor-action">เซเรน่ายกตะเกียงขึ้นขวางทาง</p></div>
<div class="log-entry player"><div class="bubble"><b>ไค (เจ้า)</b>ข้าจะใช้ Luminous Strike ส่องทาง แล้วค่อยๆ เดินลงไป</div></div>
<p class="log-entry system change-report roll"><img src="{SK('luminous-strike')}" alt="Luminous Strike"><span>ทอย d20 = 15</span><span class="sum">ปานกลาง</span><span class="ok">สำเร็จ</span></p>
<p class="log-entry narr"><b>ผู้เล่าเรื่อง</b>แสงจากดาบสว่างวาบ เผยให้เห็นงูยักษ์ขดตัวอยู่บนกองกระดูก มันพ่นไอดำใส่เจ้า</p>
<p class="log-entry system change-report"><span class="loss st-chip"><img src="{FEAR}" alt="">ติดสถานะ หวาดกลัว</span></p>
</div></div></div></section>
<section class="sprite-area" aria-label="NPC ที่กำลังคุยด้วย"><img class="sprite" src="{NPC}" alt="">
<div class="sprite-label"><div class="sprite-label-text"><h3>เลดี้เซเรน่า</h3><p class="npc-initial-status">ผู้ดูแลหอคอยนักปราชญ์ · ระวังตัว</p></div>
<button class="close-npc" aria-label="จบการสนทนา">{I("close")}</button></div></section>
</div></div></main>
<section class="action-dock" aria-label="คำสั่งผู้เล่น"><div class="shell composer">
<div class="actions"><button class="quick main">{I("spark")}ใช้สกิล</button><button class="quick main">{I("eye")}การกระทำลับ</button><span class="sep"></span>
<button class="quick">{I("chat")}พูดคุย</button><button class="quick">{I("search")}ค้นหาเบาะแส</button><button class="quick">{I("swords")}ต่อสู้</button><button class="quick">{I("moon")}พักผ่อน</button><button class="quick main type-pick" aria-haspopup="listbox" aria-label="ประเภท: พูดคุย">{I("chat")}พูดคุย<span aria-hidden="true">▾</span></button></div>
<form onsubmit="return false"><div class="field"><input id="command-input" value="ข้าจะยืนบังมินไว้ แล้วฟัน Luminous Strike" aria-label="การกระทำ"><span class="count">41/200</span></div><button class="primary send">{I("send")}ส่ง</button></form>
<p class="hint">ส่งแล้วแก้ได้จนหมดเวลา</p></div></section>
{dialog}
</body></html>"""


out.mkdir(parents=True, exist_ok=True)
sfx = '' if REPO else '-core'
for name, w, sk in [('P1', 1366, False), ('P2', 1366, True), ('M1', 390, False), ('M2', 390, True)]:
    (out / f'UI-{name}{sfx}.html').write_text(page(w, sk), encoding='utf-8')
print('ok')
