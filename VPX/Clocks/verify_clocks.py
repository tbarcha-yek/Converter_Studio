"""Python 3.10+, KiCad 10. From this folder: python verify_clocks.py.
Default compares KiCad nets to Clock_connections and Clock_sync, checks all pins,
resistors, capacitors and area. Pass --refresh to regenerate reports and PDFs.
With --hardware also check the seven adjacent Hardware/ XML netlists.
"""
import csv,sys,subprocess,tempfile
from pathlib import Path
from xml.etree import ElementTree as et

ROOT=Path(__file__).resolve().parent
refresh='--refresh' in sys.argv
def rows(name):
    with (ROOT/name).open(encoding='utf-8-sig') as f:return list(csv.DictReader(f))
def write_or_check(name,header,records):
    strings=[dict(zip(header,map(str,row))) for row in records]
    if refresh:
        with (ROOT/name).open('w',newline='') as f:
            w=csv.DictWriter(f,header)
            w.writeheader()
            w.writerows(strings)
    else:
        assert strings==rows(name),name
def kicad(*args):
    subprocess.run(['kicad-cli','sch',*map(str,args)],cwd=ROOT,check=True)
def check(index):
    sheet='Clock_S'+str(index)
    sch=Path('KiCad',sheet+'.kicad_sch')
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'c.xml'
        report=Path('KiCad',sheet+'_erc.txt') if refresh else Path(tmp)/'erc.txt'
        kicad('erc','--exit-code-violations','-o',report,sch)
        if refresh:kicad('export','pdf','-o',sheet+'.pdf',sch)
        kicad('export','netlist','--format','kicadxml','-o',path,sch)
        xml=et.parse(path)
    comps={c.get('ref'):c.findtext('value') for c in xml.findall('components/comp')}
    assert comps=={r['Reference']:r['Value'] for r in rows('Clock_BOM.csv') if r['Sheet']==sheet}
    nets={}
    for net in xml.findall('nets/net'):
        name=net.get('name').lstrip('/')
        for node in net.findall('node'):
            ref=node.get('ref')
            pin=int(node.get('pin'))
            assert (ref,pin) not in nets
            if name.startswith('unconnected-'):assert len(net.findall('node'))==1 and 'no_connect' in node.get('pintype')
            nets[ref,pin]=name
            exported.append((sheet,name,ref,pin,node.get('pinfunction','')))
    source=900 if index==1 else 930
    root='U'+str(source)
    clk='CLK_VCC_S'+str(index)
    supply=['12V_BUS','6V_IBC'][index-1]
    ready=f'READY_S{index}'
    expected={}
    def expect(ref,*pins):
        for n,v in enumerate(pins,1):expected[ref,n]=v
    def resistor(n,v,net1,net2):
        ref='R'+str(source+n)
        assert comps[ref]==v
        expect(ref,net1,net2)
    def cap(n,v,net):
        ref='C'+str(source+n)
        assert comps[ref]==v
        expect(ref,net,'GND')
    for p in [4,6,7,9,18,28,30,31,33,41,44,49]:expected[root,p]='GND'
    for p in [19,20,42,43]:expected[root,p]=clk
    for pin,net in [(16,'SCL'),(17,'SDA'),(21,ready),(40,supply),(45,'TRIM')]:expected[root,pin]=net
    for j,net in enumerate(['SCL','SDA',ready],1):resistor(j,'10k',clk,net)
    resistor(4,'12k7','TRIM','GND')
    cap(1,'1u',supply)
    cap(2,'100n',supply)
    cap(3,'2.2u',clk)
    cap(4,'100n',clk)
    phases=[(0,300,90,285),(0,180,135,315)][index-1]
    sinks=[('6V_IBC','2V5','3V3','1V2'),('0V8_A','0V8_B','0V9_1V0','1V8')][index-1]
    sinkIC=[('U101.2','U301.2','U201.2','U401.2'),('U501.2','U502.2','U2.40','U1.40')][index-1]
    for j,angle in enumerate(phases):
        code=angle//15
        bits=''.join('LFH'[(code//d)%3] for d in (9,3,1))
        for pins,strap in [([(1,2,3),(12,11,10),(25,26,27),(36,35,34)][j],'LFH'), ([(48,47,46),(13,14,15),(24,23,22),(37,38,39)][j],bits)]:
            for p,c in zip(pins,strap):expected[root,p]={'L':'GND','H':clk,'F':None}[c]
        src=f'SRC{j}'
        op=(5,8,29,32)[j]
        expected[root,op]=src
        assert f'CH{j}     /     {angle}°      •      PH = {" ".join(bits)}' in (ROOT/sch).read_text()
        rail=sinks[j]
        out='CLK_'+rail
        if index==2 and j>=2:
            resistor(11+j-2,'470',src,out)
            expect('TP'+str(source+j),out)
            div=4
        else:
            v='VCC_'+rail
            resistor(5+j*3,'470',src,f'LINK{j}')
            resistor(6+j*3,'240',f'BUF{j}',out)
            resistor(7+j*3,'10k',out,'GND')
            expect('U'+str(source+1+j),clk,'GND',f'LINK{j}',f'BUF{j}',clk,v)
            cap(5+2*j,'100n',clk)
            cap(6+2*j,'100n',v)
            div=2
        sync.append((sheet,root,op,j,out,sinkIC[j],'LFH',bits,angle,round(angle/360*1000,3),1000,div,1000//div,angle/div))
    actual={key:None if n.startswith('unconnected-') else n for key,n in nets.items()}
    assert actual==expected, set(actual.items())^set(expected.items())
    print(sheet,len(comps),'BOM entries,',len(actual),'electrical pins verified')
exported=[]
sync=[]
def verify_receivers():
    """Match the external nets and enable wiring against individual power projects.
    Unrelated local labels such as EN_SEQ and TRIM belong to their own sheets.
    """
    for folder in ('6V_IBC','3V3','2V5','1V2','0V8','U1','U2'):
        path,=list((ROOT.parent/'Hardware'/folder).glob('*.xml'))
        xml=et.parse(path)
        comps={e.get('ref'):e for e in xml.findall('components/comp')}
        pin={n.get('ref')+'.'+n.get('pin'):net.get('name').lstrip('/')
              for net in xml.findall('nets/net') for n in net.findall('node')}
        def nets(net,*pins):
            for p in pins:assert pin[p]==net,(folder,p,net,pin[p])
        def part(ref,value,n1,n2):
            assert comps[ref].findtext('value')==value,(folder,ref,value)
            assert {pin[ref+'.1'],pin[ref+'.2']}=={n1,n2},(folder,ref,n1,n2)
            assert comps[ref].find('property[@name="dnp"]') is None
        matches=[r for r in sync if r[5].split('.')[0] in comps]
        assert len(matches)==(2 if folder=='0V8' else 1)
        for r in matches:
            net,receiver=r[4:6]
            nets(net,receiver)
            u=receiver.split('.')[0]
            if folder.startswith('U'):
                b=100*int(u[1])
                for p in [2,15,34,47]:
                    nets('EN_'+('1V8' if u=='U1' else '1V0' if p in (2,47) else '0V9'),u+'.'+str(p))
                seq='C'+str(b+8)
                part(seq,'470n','EN_SEQ','GND')
                assert {k for k,v in pin.items() if v=='EN_SEQ'}=={u+'.41',seq+'.1'}
                part('R'+str(b+1),'200k',pin[u+'.42'],'GND')
            else:
                rail=net[4:]
                nets('VCC_'+rail,u+'.4',u+'.5')
                nets('EN_'+folder,u+'.23')
                nets('FS_'+rail,u+'.6')
                part('R'+('510' if u=='U502' else u[1:]),'137k','FS_'+rail,'GND')
        if folder=='0V8':
            for ch,u,ss in [('A','U501','C505'),('B','U502','C512')]:
                nets('SS_0V8_'+ch,u+'.7')
                part(ss,'83.3n','SS_0V8_'+ch,'SNSN_0V8')
                nets('FLT_0V8_'+ch,u+'.18')
            nets('SNSN_0V8','U501.11','U502.11')
            nets('COMP_0V8','U501.8','U502.8')
            nets('DRP_0V8','U501.9','U501.10','U502.10','U502.12')
            nets('FB_0V8','U501.12')
            nets('REF_0V8_B','U502.9')
            part('R565','0R','REF_0V8_B','DRP_0V8')
            part('R523','0R','FLT_0V8_A','FLT_0V8_B')
            part('R507','4.99k','VCC_0V8_A','FLT_0V8_A')
            assert comps['R516'].find('property[@name="dnp"]') is not None
        print(folder,'receiver and enable wiring checked against',path.name)
if __name__=='__main__':
    for i in (1,2):check(i)
    write_or_check('Clock_connections.csv',['Sheet','Net','Reference','Pin','Function'],sorted(exported))
    write_or_check('Clock_sync.csv',['Sheet','Fanout','Pin','Channel','Net','Remote_pin','Freq210','PH210','Sync_deg','Delay_nom_ns','Sync_kHz','Divider','PWM_kHz','Offset_in_PWM_deg_before_latency_and_divider_state'],sync)
    assert sum(float(r['Area_mm2']) for r in rows('Clock_area.csv'))==2043
    if '--hardware' in sys.argv:verify_receivers()
    print('All straps, interfaces, BOM values, pin connectivity and area total agree.')
