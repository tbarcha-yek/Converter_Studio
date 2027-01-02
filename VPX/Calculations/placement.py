"""Component-envelope feasibility. Integer hundredths of a millimeter, no copper."""
from pathlib import Path
import csv,math,itertools
D=Path(__file__).resolve().parents[1]; read=lambda p:list(csv.DictReader(open(D/p,encoding='utf-8-sig')))
def write(name,rows):
 with open(D/'Hardware'/name,'w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
bom=read('Hardware/BOM.csv');positions=[];summary=[];trial=[]
def pack(objs,width,height,typ):
 cells=[(0,0,width,height)]; placed=[]
 for r in sorted(objs,key=lambda q:float(q['Area_mm2']),reverse=True):
  sz=[round(float(r[j])*100)+20 for j in ['W_mm','H_mm']]
  choices=[]
  for x,y,w,h in cells:
   for a,b in [sz,sz[::-1]]:
    if w>=a and h>=b:
     score=[(min(w-a,h-b),max(w-a,h-b),y,x),(w*h-a*b,y,x),(y+b,x,h-b)][typ]
     choices.append((score,x,y,a,b))
  if not choices:return
  _,x,y,w,h=min(choices);placed.append((r,x,y,w,h));sub=[]
  for X,Y,A,B in cells:
   if x+w<=X or y+h<=Y or X+A<=x or Y+B<=y:sub.append((X,Y,A,B));continue
   if X<x:sub.append((X,Y,x-X,B))
   if Y<y:sub.append((X,Y,A,y-Y))
   if X+A>x+w:sub.append((x+w,Y,X+A-x-w,B))
   if Y+B>y+h:sub.append((X,y+h,A,Y+B-y-h))
  cells=[r for r in set(sub) if not any(a<=r[0] and b<=r[1] and a+c>=r[0]+r[2] and b+d>=r[1]+r[3] and (a,b,c,d)!=r for a,b,c,d in sub)]
 return placed
def zone(items,height):
 a=sum(float(r['Area_mm2']) for r in items)
 for width in range(max(4,math.ceil(a/(height*.73))),90):
  for t in range(3):
   pl=pack(items,width*100-70,height*100-70,t)
   if pl:return width,pl
 raise ValueError
def layout(asmb,b,h):
 n=4 if asmb=='0V8' else 2
 def what(r):
  if r['Role'] in ('Output bulk','Output MLCC','HF bypass'):return 'Output'
  if asmb[0]=='U':
   return ('SW' if r['Ref'].startswith('L') else 'Control / input')
  return 'Phase '+r['Phase'] if r['Phase'].isdigit() else 'Control / input'
 groups={'Control / input':[],'Output':[]}
 for r in b:groups.setdefault(what(r),[]).append(r)
 x=0;allpos=[]
 for name in ['Control / input','SW' if asmb[0]=='U' else 'Phase','Output']:
  many=name=='Phase';height=h//n if many else h;maxw=0
  for j in range(n if many else 1):
   key=name+(' '+str(j+1) if many else '')
   w,pl=zone(groups[key],height);maxw=max(maxw,w)
   for r,X,Y,A,B in pl:allpos.append(dict(Assembly=asmb,Zone=key,Ref=r['Ref'],Qty=r['Qty'],Left_mm=round(x+.45+X/100,2),Top_mm=round(j*height+.45+Y/100,2),Width_mm=round(A/100-.2,2),Height_mm=round(B/100-.2,2)))
  x+=maxw
 return x,h,allpos
old={'6V_IBC':2544,'3V3':2584,'2V5':2478,'1V2':2728,'0V8':5628,'U1':1140,'U2':1456}
for a in old:
 rows=[r for r in bom if r['Assembly']==a];area=sum(float(r['Area_mm2']) for r in rows)
 options=[]
 for h in (range(68,97,4) if a=='0V8' else range(28,49,2) if a.startswith('U') else range(34,49,2)):
  w,h,pl=layout(a,rows,h);options.append((w*h,w,h,pl));trial.append(dict(Assembly=a,Width=w,Height=h,Area=w*h))
 A,w,h,pl=min(options,key=lambda q:q[0]);assert len(pl)==len(rows)
 for r,s in itertools.combinations(pl,2):
  assert any(z['Left_mm']+z['Width_mm']<=t['Left_mm']-.19 or z['Top_mm']+z['Height_mm']<=t['Top_mm']-.19 for z,t in [(r,s),(s,r)])
 for r in pl:assert r['Left_mm']+r['Width_mm']<=w and r['Top_mm']+r['Height_mm']<=h
 positions+=pl;summary.append(dict(Assembly=a,Positions=len(pl),Fitted=sum(int(r['Qty']) for r in rows),Envelope_mm2=round(area,3),Block_W=w,Block_H=h,Block_mm2=A,Area_old_mm2=old[a],Save_mm2=old[a]-A,Used_pct=round(100*area/A,1)))
write('Placement.csv',positions);write('Area.csv',summary);write('Block_search.csv',trial)
print(sum(x['Block_mm2'] for x in summary)+2043,'mm2 incl clocks')
