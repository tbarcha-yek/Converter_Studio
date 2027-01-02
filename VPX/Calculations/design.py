import json
from pathlib import Path
def load(name):return json.load(open(name+'.json'))
# series/code, microhenry, typical/max mOhm, knee A, knee loss %, 20K,40K current, Lmin ratio, planning width/height
ind=[
('AE524PYA222MSH',2.2,6,6.6,16.4,30,9.8,12.8,.56,8.5,8),
('AE526PGA152MSH',1.5,3.3,3.8,13.8,20,11.5,15.2,.64,8.5,8),
('AE526PGA152MSH',1.5,3.3,3.8,13.8,20,11.5,15.2,.64,8.5,8),
('AE526PGA102MSH',1,2.5,2.9,17.2,20,12.3,16.5,.72,8.5,8),
('AE541PYA161MSH',.16,.75,.83,78,30,22.9,27.1,.72,9.6,9),
('AE465PGA332MSH',3.3,15,16.6,4,20,5.1,6.5,.64,5.8,5.4),
('AE465PGA332MSH',3.3,15,16.6,4,20,5.1,6.5,.64,5.8,5.4),
('AE465PGA222MSH',2.2,10.1,11.5,4.7,20,6,8.3,.64,5.8,5.4)]
caps={'25':('T541X107K025AH6720',100,25,35,2.777),'16':('T541X337K016AH6720',330,16,25,3.286),'10':('T541X337K010AH6730',330,10,5,7.348),'6':('T541X477K006AH6730',470,6.3,5,7.348),'4':('T541X687K004AH6730',680,4,5,7.348),'4H':('T541X108K004AH6720',1000,4,6,6.708)}
def assemble():
 a,b=load('initial_ren'),load('initial_ti')
 for i,c in enumerate(a+b):
  if i==0:
   c.update(Io=16.5,dI=8.25,slope=75,SC=c['SC']*75/c['slope'])
  cap,u,V,e,I=caps[['25','16','10','6','4','6','6','4'][i]]
  L=ind[i]
  c.update(L=L[1]*1e-6,RL=L[2]*1e-3,tI=4e-7 if i==4 else 2e-6,nC=[3,3,2,5,12,2,2,2][i],Cone=u*1e-6,Rone=e*.001,Lone=1.5e-9,coil=L,poly=[cap,u,V,e,I],RS=[2210,2490,4700,4320,4420,2000,4020,4530][i],CS=[22,22,12,15,10,100,91,75][i]*1e-9)
  c['CP']=[390,470,82,100,510,330,270,120][i]*1e-12
  n=[4,4,4,4,0,2,2,2][i]
  c['own'].update(ncer=n,Ccer1=9e-6,Lcer1=.55e-9)
  c['parts'].update(inductor=L[0],outputCapacitor=cap,ceramicCapacitors=f'{n} x 10 uF, 9 uF effective, 3 mOhm each')
  if i==4:
   c.update(dI=20,fx=60000)
   for k in ('Ccer1','Rcer1','Lcer1'):c['own'].pop(k,None)
   c['parts']['ceramicCapacitors']='No MLCC on the converter output'
  if i==4:c.update(slope=54.9,SC=c['SC']*54.9/c['slope']);c['parts']['switches']='EPC7050PCSH idealized'
 for name,x in [('rencfg',a),('configs',b)]:json.dump(x,open(name+'.json','w'),indent=2)
if __name__=='__main__':assemble()
