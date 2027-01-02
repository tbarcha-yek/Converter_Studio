"""Independent connectivity tests on exported KiCad XML. Requires Python 3.9+.
Confirm pin numbers and nets in the schematic before creating a PCB.
A PASS checks only the connections enumerated here and the BOM identities.
"""
import csv
import json
from pathlib import Path
import xml.etree.ElementTree as ET
from math import isclose
if not __debug__:
    raise SystemExit('Run without optimization to enable checks.')
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
HW=ROOT/'Hardware'
def read_csv(path):
    with path.open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))
def save_csv(path,rows):
    with path.open('w',encoding='utf-8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
def number(val):
    v=val.removesuffix('H')
    for suffix,factor in [('k',1000),('m',.001),('u',1e-6),('n',1e-9),('p',1e-12),('R',1)]:
        if v.endswith(suffix):return float(v[:-1])*factor
    return float(v)
rails=json.loads((ROOT/'Calculations/rencfg.json').read_text())
bom=read_csv(HW/'BOM.csv')
shunts={x['Rail']:x for x in read_csv(HERE/'Shunts.csv')}
routes=[];results=[]
for c in rails:
    r=c['id']; n=c['N']
    parts=[row for row in bom if row['Assembly']==r]
    idx={p['Ref']:p for p in parts}
    tree=ET.parse(HW/r/f'Buck_{r}.xml')
    conn={}
    for net in tree.findall('nets/net'):
        for pin in net.findall('node'):
            key=(pin.attrib['ref'],pin.attrib['pin'])
            assert key not in conn
            conn[key]=net.attrib['name'].lstrip('/')
    values={p.attrib['ref']:p.findtext('value') for p in tree.findall('components/comp')}
    assert set(idx)==set(values),set(idx)^set(values)
    for ref,x in idx.items():
        assert values[ref]==x['Value'],(ref,values[ref],x['Value'])
    checked=set()
    def net(ref,pin):
        key=(ref,str(pin))
        checked.add(key)
        return conn[key]
    def expect(ref,*nets):
        for j,name in enumerate(nets,1):
            actual=net(ref,j)
            assert actual==name,(ref,j,actual,name)
    def part(role,phase='',value=None,mpn=None,qty='1'):
        items=[p for p in parts if p['Role']==role and p['Phase']==str(phase)]
        assert len(items)==1,(r,role,phase,items)
        p=items[0]
        assert p['Qty']==qty,(p,qty)
        if value is not None:assert isclose(number(p['Value']),value,rel_tol=1e-3),(role,value,p)
        if mpn:assert p['MPN']==mpn,p
        return p['Ref']
    def pair(role,phase,a,b,value=None,mpn=None,qty='1'):
        ref=part(role,phase,value,mpn,qty)
        expect(ref,a,b)
        return ref
    vin='6V_IBC' if r=='0V8' else '12V_BUS'
    g='GND'; bias='12V_BUS' if r=='6V_IBC' else '6V_IBC'
    en='EN_'+r; dr='DRP_'+r; fb='FB_'+r; cp='COMP_'+r; sn='SNSN_'+r
    for role,nt,ct,mpn in [('Input MLCC',vin,3*n,''),('Output MLCC',r,c['own']['ncer'],''),
                           ('Output bulk',r,c['nC'],c['parts']['outputCapacitor']),
                           ('Input bulk',vin,1,'T541X107K025AH6720' if r=='0V8' else '')]:
        caps=[p for p in parts if p['Role']==role]
        assert len(caps)==ct and all(x['Qty']=='1' for x in caps)
        for x in caps:
            expect(x['Ref'],nt,g)
            if mpn:assert x['MPN']==mpn
            assert isclose(number(x['Value']),c['Cone'] if role=='Output bulk' else (100e-6 if role=='Input bulk' else 10e-6))
    pair('Feedback top','',r,fb,c['Rtop'])
    pair('Feedback bottom','',fb,sn,c['Rbot'])
    pair('Kelvin return','',sn,g,0)
    pair('COMP R','',cp,'CZ_'+r,c['RS'])
    pair('COMP C','','CZ_'+r,g,c['CS'])
    pair('COMP pole','',cp,g,c['CP'])
    for block in ['A','B'][:n//2]:
        x=f'{r}_{block}' if n==4 else r
        phase=1 if block=='A' else 3
        first=f'{phase}_{r}'; second=f'{phase+1}_{r}'
        ctl=part('Controller',block,mpn='ISL73847SEHMF')
        vcc='VCC_'+x; flt='FLT_'+x
        reference=dr if block=='A' else 'REF_'+x
        expect(ctl,bias,'CLK_'+x,'SYO_'+x,vcc,vcc,'FS_'+x,'SS_'+x,cp,reference,dr,sn,
               fb if block=='A' else dr,'PWM'+second,'PG_'+x,'IS'+second,r,'IMON_TLM_'+x,
               flt,'SL_'+x,g,r,'IS'+first,en,'PWM'+first)
        pair('SYNC output',block,'SYO_'+x,g,100e3)
        pair('PG pullup',block,vcc,'PG_'+x,10e3)
        pair('FLT pullup',block,vcc,flt,4990,qty='1' if block=='A' else '0')
        pair('EN default',block,en,g,100e3)
        pair('FS',block,'FS_'+x,g,137e3)
        pair('Soft start',block,'SS_'+x,sn,c['Css'])
        pair('Reference',block,reference,sn,100e-9)
        pair('IMON',block,'IMON_TLM_'+x,g,10e3)
        pair('IMON filter',block,'IMON_TLM_'+x,g,10e-9)
        pair('Controller bias',block,bias,g,2.2e-6)
        pair('Controller bypass',block,bias,g,100e-9)
        pair('VCC bypass',block,vcc,g,1e-6)
        for role in ['SLOPE','SLOPE filter']:
            pair(role,block,'SL_'+x,g)
        pwms=[p for p in parts if p['Role']=='PWM default' and p['Phase']==block]
        assert len(pwms)==2 and {net(p['Ref'],1) for p in pwms}=={'PWM'+first,'PWM'+second}
        assert all(net(p['Ref'],2)==g and number(p['Value'])==100e3 for p in pwms)
        if block=='B':
            pair('FLT option','','FLT_'+r+'_A',flt,0)
            pair('Reference link','',reference,dr,0)
    for phase in range(1,n+1):
        block='A' if phase<=2 else 'B'
        ctl=part('Controller',block)
        pos,neg=(22,21) if phase%2 else (15,16)
        drv=part('Driver',phase,mpn='ISL73041SEHML')
        pn=f'{phase}_{r}'
        av='AV'+pn;pv='PV'+pn;sw='SW'+pn
        sh='SH'+pn;ip='IS'+pn;flt='FLT_'+r+('_'+block if n==4 else '')
        expect(drv,av,'PWM'+pn,flt,'DU'+pn,'DL'+pn,av,bias,'GD'+pn,pv,g,'LGL'+pn,
               'LGH'+pn,sw,'UGL'+pn,'UGH'+pn,'BT'+pn)
        for j in range(1,5):assert net(drv,'EP'+str(j))==g
        for role,a,b,val in [('PVCC top',pv,'GD'+pn,31600),('PVCC bottom','GD'+pn,g,10000),
                   ('RDU','DU'+pn,g,3570),('RDL','DL'+pn,g,6490),('Bootstrap','BT'+pn,sw,330e-9),
                   ('Driver bias',bias,g,2.2e-6),('Driver bypass',bias,g,100e-9),('PVCC bypass',pv,g,4.7e-6),
                   ('AVCC bypass',av,g,2.2e-6),('Input bypass',vin,g,100e-9),('FLT filter',flt,g,10e-12)]:
            pair(role,phase,a,b,val)
        for role,ohms in [('UGH',1.8),('UGL',.68),('LGH',.75),('LGL',.33)]:
            pair(role,phase,role+pn,('GH' if role[0]=='U' else 'GL')+pn,ohms)
        mpn='EPC7050PCSH' if r=='0V8' else 'EPC7066PCSH'
        assert c['parts']['switches'].split()[0]==mpn
        hi=part('High side',phase,mpn=mpn);lo=part('Low side',phase,mpn=mpn)
        expect(hi,'GH'+pn,sw,vin);expect(lo,'GL'+pn,g,sw)
        L=pair('Phase inductor',phase,sw,sh,c['L'],c['coil'][0])
        rs=pair('Shunt',phase,sh,r,c['own']['Rsh'],shunts[r]['MPN'])
        rf=pair('ISEN R',phase,sh,ip,c['own']['Rfs'])
        cf=pair('ISEN C',phase,ip,r,c['own']['Cfs'])
        k=shunts[r]['Terminals']=='4'
        assert idx[rs]['Package']==('4 term' if k else '2 term')
        routes.append(dict(Rail=r,Phase=phase,Shunt=rs,MPN=idx[rs]['MPN'],Terminals=shunts[r]['Terminals'],
            Logical_pin1_net=sh,Logical_pin2_net=r,Power_in_I1=f'{L}.2 to '+('I1' if k else 'pad 1'),
            Sense_plus_E1=('E1' if k else 'pad 1 Kelvin tap')+f' to {rf}.1',
            Filtered_positive=f'{rf}.2 to {cf}.1 and {ctl}.{pos}',Power_out_I2=('I2' if k else 'pad 2')+f' to {r}',
            Sense_minus_E2=('E2' if k else 'pad 2 Kelvin tap')+f' to {cf}.2 and {ctl}.{neg}',
            Layout_action=('Separate E1 and E2 lands. Split sense nets before PCB release. VPG Fig. 2' if k else
                           'Take voltage at resistor metallization. Separate analog and power traces at each pad.')))
    assert checked==set(conn),set(conn)-checked
    results.append(dict(Rail=r,XML_references=len(values),Netlist_pins=len(conn),Pins_checked=len(checked),
                Controllers=n//2,Drivers=n,Switches=2*n,Shunts=n,Result='PASS for enumerated logical connections'))
save_csv(HERE/'Kelvin_routing.csv',routes)
save_csv(HERE/'Connection_audit.csv',results)
print('Checked',sum(d['Pins_checked'] for d in results),'connected pins in',len(results),'rails.')
