"""Writes static/symbols.svg, the High Signal symbol set.

Every mark is drawn here from primitives on one 24-unit grid with one stroke,
so the set stays consistent; edit this file and rerun it rather than editing
the sprite by hand:  python3 scripts/design_symbols.py
"""
import math
from pathlib import Path

f=lambda n: ('%.2f'%n).rstrip('0').rstrip('.')
def poly(pts,close=False): return 'M'+' L'.join(f(x)+' '+f(y) for x,y in pts)+(' Z' if close else '')
S=[]
def sym(id,title,body): S.append((id,title,body))
dot=lambda x,y,r: f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="currentColor" stroke="none"/>'
# ---- category marks
sym('cat-models','Models & Releases', f'<ellipse cx="12" cy="12" rx="9.5" ry="3.6" transform="rotate(-35 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.6" transform="rotate(35 12 12)"/>'+dot(12,12,2.2))
sp=[(12+(0.4+t*0.46)*math.cos(t), 12+(0.4+t*0.46)*math.sin(t)) for t in [i*0.1 for i in range(0,189)]]
sym('cat-funding','Funding & M&A', f'<path d="{poly(sp)}"/><path d="M12 2 V22"/>')
n=[(12,4.5),(5.2,16.5),(18.8,16.5)]
sym('cat-agents','AI Tools & Agents', f'<path d="{poly(n,True)}"/><circle cx="12" cy="12.5" r="3"/>'+''.join(dot(x,y,2) for x,y in n))
sym('cat-science','Science & Space','<circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="10" ry="3" transform="rotate(-20 12 12)"/>')
rays=''.join(f'<path d="M{f(12+3.2*math.cos(a))} {f(12+3.2*math.sin(a))} L{f(12+(9.5 if i%2==0 else 7)*math.cos(a))} {f(12+(9.5 if i%2==0 else 7)*math.sin(a))}"/>' for i,a in enumerate([k*math.pi/8 for k in range(16)]))
sym('cat-research','AI Research', rays)
sym('cat-crypto','Crypto & Fintech','<circle cx="9" cy="12" r="6.5"/><circle cx="9" cy="12" r="3"/><circle cx="15" cy="12" r="6.5"/><circle cx="15" cy="12" r="3"/>')
sym('cat-security','Security', f'<path d="{poly([(12,2.5),(21.5,12),(12,21.5),(2.5,12)],True)}"/><path d="{poly([(12,7),(17,12),(12,17),(7,12)],True)}"/>'+dot(12,12,1.6))
c=math.sqrt(81-20.25)
sym('cat-bigtech','Big Tech', f'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12 H21 M{f(12-c)} 7.5 H{f(12+c)} M{f(12-c)} 16.5 H{f(12+c)}"/>')
sym('cat-enterprise','Enterprise AI','<path d="M12 4 L20 8 L12 12 L4 8 Z"/><path d="M4 12 L12 16 L20 12"/><path d="M4 16 L12 20 L20 16"/>')
pins=''.join(f'<path d="M{p} 3 V6 M{p} 18 V21 M3 {p} H6 M18 {p} H21"/>' for p in (9,12,15))
sym('cat-chips','Chips & Hardware', '<rect x="6" y="6" width="12" height="12"/>'+pins+''.join(dot(x,y,1.1) for x in (10,14) for y in (10,14)))
def blob(R,ph):
    return poly([(12+R*(1+.12*math.sin(3*t+ph)+.06*math.sin(5*t))*math.cos(t), 12+R*(1+.12*math.sin(3*t+ph)+.06*math.sin(5*t))*.85*math.sin(t)) for t in [i*2*math.pi/48 for i in range(48)]],True)
sym('cat-business','Business & Markets', ''.join(f'<path d="{blob(R,.4)}"/>' for R in (3,6,9.3)))
sym('cat-policy','Policy & Regulation','<path d="M3 9 L12 4 L21 9 Z"/><path d="M6 11 V18 M12 11 V18 M18 11 V18 M3 20.5 H21"/>')
sym('cat-data','Data & Infrastructure', ''.join(dot(x,y,0.6+0.35*(i+j)/2) for i,x in enumerate((4.5,9.5,14.5,19.5)) for j,y in enumerate((4.5,9.5,14.5,19.5))))
sym('cat-engineering','Engineering & Open Source','<path d="M8 6 L3 12 L8 18 M16 6 L21 12 L16 18 M14 4.5 L10 19.5"/>')
sym('cat-other','Other','<circle cx="12" cy="12" r="8.5"/>'+dot(12,12,2))
# ---- interface marks
sym('ui-marker','Section marker','<path d="M12 5 L19 12 L12 19 L5 12 Z"/>')
sym('ui-marker-fill','Section marker, filled','<path d="M12 5 L19 12 L12 19 L5 12 Z" fill="currentColor"/>')
sym('ui-crosshair','Crosshair','<circle cx="12" cy="12" r="6"/><path d="M12 2 V8 M12 16 V22 M2 12 H8 M16 12 H22"/>')
sym('ui-registration','Registration mark','<circle cx="12" cy="12" r="7"/><path d="M12 2 V22 M2 12 H22"/>'+dot(12,12,2.5))
sym('ui-corner','Corner ticks','<path d="M4 10 V4 H10 M20 14 V20 H14"/>')
sym('ui-arrow-out','Open original','<path d="M7 17 L17 7 M9 7 H17 V15"/>')
sym('ui-chevrons','Forward','<path d="M5 6 L11 12 L5 18 M13 6 L19 12 L13 18"/>')
# A thumbtack, leaning: cap, body, needle. The body takes --hs-sym-fill so a
# pinned topic can draw it filled.
sym('ui-pin','Pin','<g transform="rotate(40 12 12)" stroke-linejoin="round"><path d="M8 3.5 H16" stroke-linecap="round"/><path d="M9.8 3.5 V9 L6.8 13.2 H17.2 L14.2 9 V3.5" style="fill:var(--hs-sym-fill,none)"/><path d="M12 13.2 V21.5" stroke-linecap="round"/></g>')
sym('ui-read','Mark read','<circle cx="12" cy="12" r="9"/><path d="M8 12.5 L11 15.5 L16.5 9"/>')
sym('ui-hide','Hide','<circle cx="12" cy="12" r="8.5"/><path d="M6 18 L18 6"/>')
sym('ui-search','Search','<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.2 15.2 L21 21"/>')
sym('ui-theme','Colour theme','<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5 A8.5 8.5 0 0 1 12 20.5 Z" fill="currentColor"/>')
sym('ui-tools','Reading tools','<path d="M3 7 H21 M3 17 H21"/>'+dot(9,7,2.4)+dot(15,17,2.4))
sym('ui-help','Keyboard shortcuts','<circle cx="12" cy="12" r="9"/><path d="M9.4 9.4 A2.7 2.7 0 1 1 13.2 11.9 C12.4 12.3 12 12.9 12 13.8"/>'+dot(12,17,1.1))
sym('ui-close','Close','<path d="M6 6 L18 18 M18 6 L6 18"/>')
sym('ui-plus','Add','<path d="M12 4 V20 M4 12 H20"/>')
sym('ui-chevron','Open list','<path d="M6 9.5 L12 15.5 L18 9.5"/>')
sym('ui-tick','Picked','<path d="M5 12.5 L10 17.5 L19 7"/>')
sym('ui-topics','Topics','<path d="M9.5 6 H20 M9.5 12 H20 M9.5 18 H20"/>'+''.join(f'<circle cx="5" cy="{y}" r="1.6" fill="currentColor" stroke="none"/>' for y in (6,12,18)))
sym('ui-copy','Copy','<path d="M8 8 H20 V20 H8 Z"/><path d="M16 4 H4 V16"/>')
sym('ui-download','Download','<path d="M12 3.5 V15 M7 10 L12 15 L17 10 M4 20.5 H20"/>')
sym('ui-upload','Load from a file','<path d="M12 15 V3.5 M7 8.5 L12 3.5 L17 8.5 M4 20.5 H20"/>')
sym('ui-rss','RSS feed','<path d="M5 11 A8 8 0 0 1 13 19 M5 4.5 A14.5 14.5 0 0 1 19.5 19"/>'+dot(6,18,1.6))
sym('ui-trash','Remove','<path d="M4 6.5 H20 M9.5 6.5 V4 H14.5 V6.5 M6.5 6.5 L7.5 20 H16.5 L17.5 6.5 M10.5 10.5 V16 M13.5 10.5 V16"/>')
sym('ui-play','Test now','<path d="M7 4.5 L19 12 L7 19.5 Z"/>')
sym('ui-inbox','Nothing here','<path d="M3.5 13 L6.5 5 H17.5 L20.5 13 V19.5 H3.5 Z"/><path d="M3.5 13 H8.5 L10 15.5 H14 L15.5 13 H20.5"/>')
sym('ui-offline','Offline','<path d="M5 9.5 A10 10 0 0 1 19 9.5 M8 13 A5.5 5.5 0 0 1 16 13 M3 3 L21 21"/>'+dot(12,17.5,1.4))
sym('ui-alert','Problem','<path d="M12 3 L21.5 20 H2.5 Z"/><path d="M12 9.5 V14"/>'+dot(12,17,1.1))
# ---- status
sym('st-fresh','Source healthy','<circle cx="12" cy="12" r="8.5"/>'+dot(12,12,4))
sym('st-stale','Showing last good copy','<circle cx="12" cy="12" r="8.5" stroke-dasharray="2.2 2.2"/>'+dot(12,12,2))
sym('st-broken','Source failing','<circle cx="12" cy="12" r="8.5"/><path d="M9 9 L15 15 M15 9 L9 15"/>')
# ---- ornaments
sym('orn-lattice','Lattice',''.join(f'<path d="M{x-1.6} {y} H{x+1.6} M{x} {y-1.6} V{y+1.6}"/>' for x in (5,12,19) for y in (5,12,19)))
a=math.radians(-20); px,py=9*math.cos(math.radians(40)),4*math.sin(math.radians(40))
sym('orn-orbit','Orbit',f'<ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-20 12 12)"/>'+dot(12+px*math.cos(a)-py*math.sin(a),12+px*math.sin(a)+py*math.cos(a),2))
def sprite():
    out = ['<svg xmlns="http://www.w3.org/2000/svg">',
           '<!-- High Signal symbols. One 24-unit grid, one stroke. The stroke width',
           '     follows the hs-sym-stroke custom property on <use> (default 1.5), so a page',
           '     can thin or thicken the whole set at once. Prefixes: cat- one mark per',
           '     category, ui- interface marks, st- source status, orn- ornaments.',
           '     Generated by scripts/design_symbols.py; edit that, not this. -->']
    for id, t, b in S:
        out.append(f'  <symbol id="{id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="stroke-width:var(--hs-sym-stroke,1.5)"><title>{t.replace("&","&amp;")}</title>{b}</symbol>')
    out.append('</svg>')
    return '\n'.join(out) + '\n'


TARGET = Path(__file__).resolve().parents[1] / 'static' / 'symbols.svg'

if __name__ == '__main__':
    TARGET.write_text(sprite())
    print(len(S), 'symbols ->', TARGET)
