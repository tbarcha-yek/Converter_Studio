"""Estimate input demand and split the power and driver feeds. Run from any folder.
Rebuild after the selected work/Calculations/rencfg.json has changed. No external
packages required. See Device_review.md for scope and source locations.
"""
import csv, json, math, cmath
from pathlib import Path
HERE=Path(__file__).resolve().parent
rails=json.loads((HERE.parent/'Calculations/rencfg.json').read_text())
assert [c['id'] for c in rails]==['6V_IBC','3V3','2V5','1V2','0V8']
def write(name,rows):
    with (HERE/name).open('w',newline='',encoding='utf8') as fo:
        w=csv.DictWriter(fo,fieldnames=rows[0]);w.writeheader()
        for r in rows:w.writerow({k:f'{v:.10g}' if type(v)==float else v for k,v in r.items()})

def harmonic_bank(c,hot,core,f,duty,avg,pp):
    """Input: one local bank per phase with a 1/N share of assembly bulk.
    Output: N interleaved ramps. Lengths in seconds and component values in SI.
    """
    n=c['N']
    inp=[('CinPoly',1/n,100e-6*(.9 if core else .8) if hot else 100e-6,
          .035 if core else .020,(2 if hot else 1.5)*1e-9 if core else 5e-9),
         ('CinMLCC',3,5e-6 if hot else 7e-6,.003,.8e-9),
         ('CinHF',1,80e-9 if hot else 100e-9,.010,.5e-9)]
    out=[('CoutPoly',c['nC'],c['Cone']*(.9 if hot else 1),c['Rone'],2e-9 if hot else c['Lone'])]
    if c['own']['ncer']:
        out.append(('CoutMLCC',c['own']['ncer'],6.9e-6 if hot else c['own']['Ccer1'],c['own']['Rcer1'],.8e-9 if hot else c['own']['Lcer1']))
    def integral(z,i0,i1,dt):
        e=cmath.exp(-z*dt)
        return (i0-i1*e+(i1-i0)*(1-e)/(dt*z))/z
    result={'CoutMLCC_one_rms_A':0.,'CoutMLCC_rail_W':0.} if not c['own']['ncer'] else {}
    for bank in (inp,out):
        ss=[0.0]*len(bank); common=[0.0]*len(bank)
        for k in range(1,121):
            if bank is out and k%n:continue
            z=2j*math.pi*k;jw=z*f
            lo,hi=avg-pp/2,avg+pp/2
            amp=integral(z,lo,hi,duty)
            if bank is out:amp=n*(amp+cmath.exp(-z*duty)*integral(z,hi,lo,1-duty))
            adm=[1/(R+jw*L+1/(jw*C)) for _,_,C,R,L in bank]
            total=sum(t[1]*y for t,y in zip(bank,adm))
            for j,y in enumerate(adm):
                ph=2*abs(amp*y/total)**2
                ss[j]+=ph
                if k%n==0:common[j]+=ph
        for (name,ct,_,R,_),ii,comm in zip(bank,ss,common):
            if bank is inp:
                result[name+'_one_common_A']=math.sqrt(comm)
                assert comm<=ii
            result[name+'_one_rms_A']=math.sqrt(ii)
            result[name+'_rail_W']=ii*ct*(n if bank is inp else 1)*R
    return result

def case(c,i,vin,vb,f,hot,heavy):
    core=i==4
    n=c['N'];vo=c['Vo'];io=c['Io'];base=io/n
    rnom=c['own']['Rsh'];u=[.015,.025,.020,.025,.020][i]
    avg=(base*(1.1 if core else 1)*(1+u)+.004/rnom) if heavy else base
    rsh=rnom*(1+u if hot else 1)
    # 80 C operating copper vs maximum DCR at 125 C.
    rdc=c['coil'][3]*.001*1.393 if hot else c['RL']*(1+.00393*(80-25))
    L=c['L']*(c['coil'][8] if hot else 1)
    # Rds multipliers read approximately from Figure 10. Hot uses 2x max25 as allowance.
    rds=(.00035 if core else .00050)*2 if hot else (.00032*1.25 if core else .00041*1.32)
    tdu=17.85e-9*(1.1 if hot else 1);tdl=32.45e-9*(1.1 if hot else 1)
    vsd=2.5 if hot else (1.7 if core else 1.8)
    vd=vo+avg*(rdc+rsh+rds)
    duty=(vd+vsd*(tdu+tdl)*f)/vin
    dl=1-duty-(tdu+tdl)*f
    assert 0<duty<1 and dl>0
    pp=(vin-vd)*duty/(L*f)
    iph2=avg**2+pp**2/12
    # One phase (not one converter) in watts
    condh=iph2*duty*rds;condl=iph2*dl*rds
    dcr=iph2*rdc
    sh=iph2*rsh
    rev=vsd*f*(tdu*(avg-pp/2)+tdl*(avg+pp/2))
    edge=.5*vin*avg*f*(12e-9 if hot else 6e-9)
    # Identical pair. V*Qoss counts one hard commutation, no added Eoss term.
    # Shortlist curves p5: ~15 nC at 6 V for 7050; use 19 nC at 9 V as high proxy.
    qoss=((19 if hot else 15) if core else (31 if hot else 26))*1e-9
    qloss=vin*qoss*f
    vg=5.11 if hot else 4.992
    qh,ql=(39,39) if hot else ((26,24) if core else (34,32))
    qh*=1e-9;ql*=1e-9
    leak=.004 if hot else (.00004 if core else .00009)
    # No-load IDDO1 includes static current and duty-dependent bleed at 50% duty.
    # Scale conservatively at fast clock, add delta from 50% due to 1k/500 ohm bleeds.
    # No separate heat addition for FET gate energy, gate resistors or PVCC-LDO.
    idrv=(.032 if hot else .021)*max(1,f/500000)+vg*(.5-duty)*.001
    idrv+=(qh+ql)*f+leak+vg/41600
    ictrl=(.016 if hot else .012)*max(1,f/500000)
    driver_in=vb*idrv
    controller_in=vb*ictrl
    bias=driver_in*n+controller_in*(n//2)
    rlegs=[(qh,1.8,.90),(qh,.68,.5),(ql,.75,.56),(ql,.33,.27)]
    gate_ext=sum(.5*vg*f*q*r/(r+rr+.1) for q,r,rr in rlegs)
    gate_int=sum(.5*vg*f*q*.1/(r+rr+.1) for q,r,rr in rlegs)
    # Heat estimate uses the input minus identifiable external dissipation.
    drvheat=driver_in-gate_ext-gate_int-vg*leak-1.2**2*(1/3570+1/6490)-vg**2/41600
    # Assembly bank, divider, and totals
    caps=harmonic_bank(c,hot,core,f,duty,avg,pp)
    pcap=sum(v for k,v in caps.items() if k.endswith('_W'))
    fb=vo*vo/(c['Rtop']+c['Rbot'])
    main=n*(condh+condl+dcr+sh+rev+edge+qloss)+pcap+fb
    total=main+bias
    assert 0<drvheat<driver_in and 0<total<io*vo
    return dict(Rail=c['id'],Case='all-heavy sensitivity' if heavy else ('hot balanced' if hot else 'nominal balanced'),
                N=n,Vin_V=vin,Bias_V=vb,f_Hz=f,D_HS=duty,D_LS=dl,Avg_A=avg,
                Phase_rms_A=math.sqrt(iph2),Ripple_pp_A=pp,Peak_A=avg+pp/2,
                HS_cond_phase_W=condh,LS_cond_phase_W=condl,Dead_phase_W=rev,
                Overlap_phase_W=edge,Qoss_phase_W=qloss,Shunt_phase_W=sh,Inductor_copper_phase_W=dcr,
                Driver_each_A=idrv,Controller_each_A=ictrl,Driver_each_W=driver_in,Controller_each_W=controller_in,
                Driver_heat_each_est_W=drvheat,Tj_drv_est_C=80+37*drvheat,Tj_ctl_est_C=80+23*controller_in,
                HS_Tj_est_C=80+1.6*(condh+edge+qloss+gate_int+vg*leak),LS_Tj_est_C=80+1.6*(condl+rev+gate_int+vg*leak),
                **caps,Cap_rail_W=pcap,Divider_rail_W=fb,Power_path_loss_W=main,Bias_W=bias,Total_W=total)
details=[];summary=[]
for i,c in enumerate(rails):
    y=case(c,i,c['Vg'],12 if i==0 else 6,c['Fs'],False,False)
    details.append(y); bal=[];sens=[]
    for vin in sorted({c['Vg1'],c['Vg2']}):
        for f in (c['Fs']*.942,c['Fs']*1.074):
            for heavy in (False,True):
                row=case(c,i,vin,12 if i==0 else (vin if i==4 else 6.3),f,True,heavy)
                (sens if heavy else bal).append(row);details.append(row)
    # Preserve power conservation by using bias from the maximum-total corner.
    z=max(bal,key=lambda a:a['Total_W'])
    output=c['Vo']*c['Io']
    summary.append(dict(Rail=c['id'],Pout_W=output,Nom_W=y['Total_W'],Nom_bias_W=y['Bias_W'],
                        Efficiency_pct=100*output/(output+y['Total_W']),Hot_balanced_W=z['Total_W'],
                        Hot_bias_W=z['Bias_W'],Stress_sum_W=max(r['Total_W'] for r in sens),
                        Nom_path_W=y['Power_path_loss_W'],Hot_path_W=z['Power_path_loss_W'],
                        Max_balanced_bias_W=max(r['Bias_W'] for r in bal),
                        Hot_eff_pct=100*output/(output+z['Total_W']),
                        Hot_Vin_V=z['Vin_V'],Hot_bias_V=z['Bias_V'],Hot_f_Hz=z['f_Hz'],
                        Driver_Tj_max_C=max(r['Tj_drv_est_C'] for r in bal)))
write('Power.csv',summary);write('Power_breakdown.csv',details)
for r in summary:print(r['Rail'],round(r['Nom_W'],4),round(r['Hot_balanced_W'],4),round(r['Hot_bias_W'],4))
