"""Optional cross-check of actual netlist initial conditions against this model."""
from buck import Buck, corner, replace
from pathlib import Path
import sys, re
base=Path(__file__).resolve().parent
decks=Path(sys.argv[1]) if len(sys.argv)>1 else base.parent/'SIMPLIS'/'Generated'
results=[]
for io in (.5,5):
    for m in [778,776,779,794,'50mVus']:
        p=corner(m if m!='50mVus' else 778,load=io)
        if m=='50mVus':
            p=replace(p,Se=50000.)
        b=Buck(p)
        name='Buck_9V_'+('0p5A' if io<1 else '5A')+'_'+str(m)+'_Transient.net'
        lines=(decks/name).read_text().replace('\n+ ',' ')
        ic={tag:float(x) for tag,x in re.findall(r'^([CL]_\w+) .*?IC=(\S+)',lines,re.M)}
        errs=[abs(ic[k]-v) for k,v in zip(['L_IL0','C_VC0','C_COMP','C_POLE'],[b.x[0],b.x[1],b.x[2]-2.5,b.x[3]-2.5])]
        assert max(errs)<1e-8
        wave=re.search(r'^I_STEP .+?PWL (.*)$',lines,re.M)[1]
        table={k:float(v) for k,v in re.findall(r'([XY]\d+)=(\S+)',wave)}
        amp=.02 if io<1 else -.02
        assert table==dict(X0=0,Y0=0,X1=30e-6,Y1=0,X2=30.1e-6,Y2=amp,X3=31e-6,Y3=amp,X4=31.1e-6,Y4=0)
        results+=errs
print('Independent periodic state and pulse verified for 10 transient netlists. Max absolute IC error',max(results))
