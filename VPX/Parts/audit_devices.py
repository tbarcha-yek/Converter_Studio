"""Regenerate independent device screens from the selected rail definitions.
Run python3 Parts/audit_devices.py after re-running the main converter study.
No external dependencies or hardware assumptions beyond those in Device_review.md.
"""
from pathlib import Path
from math import sqrt, exp
import csv
import json
from itertools import product

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
rails = json.loads((BASE/'Calculations/rencfg.json').read_text())
assert [x['id'] for x in rails] == ['6V_IBC', '3V3', '2V5', '1V2', '0V8']
def read(path):
    with path.open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))
def write(filename, rows):
    with (HERE/filename).open('w', newline='', encoding='utf8') as f:
        out = csv.DictWriter(f, fieldnames=list(rows[0]))
        out.writeheader()
        for row in rows:
            out.writerow({k: float(f'{v:.8g}') if type(v) == float else v for k,v in row.items()})

catalog = read(HERE/'EPC_screen.csv')
assert len(catalog) == len({row['MPN'] for row in catalog}) == 42
assert [sum(r['Grade']==g for r in catalog) for g in ('Space','JANSH','TXV')]==[23,18,1]
# key = resistance in milliohms. Dimensions are nominal. Temperature in °C.
# MPN, purchasing control, tolerance %, hot TCR ppm/K, allowed ±R drift fraction,
# power W, T1, T3, Irated A (lower of family cap and sqrt[P/R] where applicable),
# Kelvin terminals, length, width, pad span x, pad span y.
shunts={
    5:('VMP-R005-0.5-PMT','DLA 25005-0R005DT',0.5,35,.015,1.5,70,170,17,2,5.08,2.54,6.,3.),
    4:('SMT-R004-1.0-PW','ESCC 400102706R004F',1,100,.025,3,130,170,27,2,7.1,4.2,7.4,4.6),
    6:('303415-0R006-DBW','VPG 16466-EN Level 1',.5,20,.02,1,70,170,sqrt(1/.006),4,6.35,3.175,7.36,3.68),
    2:('303416-0R002-DBW','VPG 16466-EN Level 1',.5,25,.02,3,70,170,38,4,9.144,9.398,10.42,9.91)}
# VDS, Rtyp mOhm, Rmax mOhm, Qg HS typ nC, Qg sync typ nC, Qgd typ nC,
# Qoss tab typ nC, Qoss test V, Id nameplate A.
fet={'EPC7066PCSH':(25,.41,.50,34,32,1.6,26,12,101),
     'EPC7050PCSH':(18,.32,.35,26,24,2.1,19,9,101),
     'EPC7002ASH': (40,24,28,2.2,2.2,.1,6,20,15)}
# Resolve inconsistent catalog and production ratings on the low-voltage part
# by retaining the lower rating for the project until written clarification.
vproject={k:min(d[0],float(next(x['Vds_catalog_V'] for x in catalog if x['MPN']==k))) for k,d in fet.items()}
vb_min=1.188*(1+31.6*.999/(10*1.001))
vb_max=1.212*(1+31.6*1.001/(10*.999))
vdrive=4.992
# Supplement divider arithmetic with the 110 mV endpoint span (a planning assumption).
vhi=5.11
vlo=4.88
rsout=[]; protection=[]; drive=[]; candidates=[]; gates=[]; variants=[]
for i,c in enumerate(rails):
    rail=c['id']; cfg=c['own']; n=c['N']; dc=c['Io']/n
    rs=cfg['Rsh']; milliohms=round(rs*1e3); assert abs(milliohms*1e-3-rs)<1e-10
    assert milliohms==[5,4,6,4,2][i] and n == (4 if i==4 else 2)
    code,spec,tol,tcr,u,w,t1,t3,irating,nt,l,b,sx,sy=shunts[milliohms]
    t2=t1+.5*(t3-t1)
    pder=w*.5*max(0,min(1,(t2-80)/(t2-t1)))
    vnom=c['Vg']; vin=c['Vg2']; vout=c['Vo']
    L=c['L']; Lmin=L*c['coil'][8]; f=c['Fs']; fmin=f*.942; fmax=f*1.074
    # The within-controller differential bound is 8 mV. Opposite R tolerances
    # shift a fixed pair average by ±u*I. Add 10% for the second controller.
    pair_dc=dc*(1.10 if i==4 else 1)
    heavy=pair_dc*(1+u)+.004/rs
    Rhi=rs*(1+u); Rlo=rs*(1-u)
    rds=.00070 if i==4 else .001
    vstar=vout+heavy*(c['coil'][3]*1e-3*1.393+Rhi+rds)
    # Same hot deadtime and reverse voltage assumptions as renesas_power.py.
    # The four exact slopes capture the two gaps in the discharge interval.
    tu,tl=17.85e-9*1.1,32.45e-9*1.1
    D=(vstar+2.5*(tu+tl)*fmin)/vin
    segments=[(D/fmin,(vin-vstar)/Lmin),(tl,-(vstar+2.5)/Lmin),
              ((1-D)/fmin-tl-tu,-vstar/Lmin),(tu,-(vstar+2.5)/Lmin)]
    assert min(dt for dt,_ in segments)>0
    ripple=(vin-vstar)*D/(Lmin*fmin)
    current=mean=ms=0
    for dt,slope in segments:
        nxt=current+dt*slope
        mean+=dt*fmin*(current+nxt)/2
        ms+=dt*fmin*(current**2+current*nxt+nxt**2)/3
        current=nxt
    assert abs(current)<1e-9
    Irms=sqrt(heavy**2+max(ms-mean**2,ripple**2/12))
    Ipk=heavy+max(ripple-mean,ripple/2)
    # For a conservative upper screen, use full load and the capacitor charging
    # current together. An asynchronous enable does not guarantee a no-load ramp.
    soft_min=c['Css']*.98*.596/10.5e-6
    ichg=(c['nC']*c['Cone']*1.1+cfg['ncer']*(10e-6*1.1))*vout*1.02/soft_min/n
    waves=[]
    for tag in ('steps','phase','sense','esr','extended','settled'):
        path=BASE/'Audit'/f'{i}_{tag}.csv'
        if path.exists():
            for rec in read(path):
                if rec.get('ip') and rec.get('id')==rail and int(rec['nC'])==c['nC'] and int(rec['nMLCC'])==cfg['ncer'] and abs(float(rec['Rcomp'])-c['RS'])<.01:
                    waves.append(float(rec['ip']))
    dynamic=(max(waves)+heavy-dc) if waves else 0
    peak=max(Ipk+ichg,dynamic)
    p=Irms**2*Rhi
    sv=sqrt(pder*Rhi)
    rsout.append(dict(Rail=rail,Qty=n,MPN=code,Control=spec,Terminals=nt,R_mohm=milliohms,
        Tol_pct=tol,Hot_TCR_ppm_K=tcr,Screen_R_pct=100*u,BodyX_mm=l,BodyY_mm=b,
        Body_total_mm2=l*b*n,LandX_mm=sx,LandY_mm=sy,Land_total_mm2=sx*sy*n,
        Rated_W=w,T1_C=t1,T2_C=t2,T3_C=t3,Derated_80C_W=pder,Rated_DC_A=irating,
        Iavg_heavy_A=heavy,Ripple_pp_A=ripple,Irms_A=Irms,P_hot_W=p,P_margin_W=pder-p,
        RMS_screen='within' if p<=pder and Irms<=irating else 'exceeds',Vrms_mV=Irms*Rhi*1e3,
        V_power_limit_mV=sv*1e3,Steady_pk_mV=Ipk*Rhi*1e3,Peak_envelope_mV=peak*Rhi*1e3,
        Peak_vs_sqrtPR='above - verify pulse' if peak*Rhi>sv else 'within - verify pulse',
        Local_temperature_limit_at_P_C=t2-p*(t2-t1)/(.5*w)))
    # Compact alternative. All VMK values here are explicit PMT order codes.
    # Use a deliberately pessimistic combination of +1.5% equivalent R and
    # -1.5% in the highest-current branch, before PCB trace/solder mismatch.
    m=[3,3,2,3,5][i]
    br=m*milliohms; assert br in (10,12,15)
    pin=f"25004-0R{br:03}DT"
    br_mpn=f"VMK-R{br:03}-0.5-PMT"
    vs=peak*rs*1.015
    p_hot_branch=(Irms*rs*1.015)**2/(br*.001*.985)
    p_peak_branch=vs**2/(br*.001*.985)
    variants.append(dict(Rail=rail,Per_phase=m,Qty=n*m,MPN=br_mpn,DLA=pin,
        Req_mohm=br/m,Single_body_mm2=l*b*n,Parallel_body_mm2=m*n*3.05*1.52,
        Single_land_mm2=sx*sy*n,Parallel_land_mm2=m*n*3.7*1.9,
        Saved_land_mm2=(sx*sy-m*3.7*1.9)*n,
        Single_courtyard_mm2=n*(sx+1)*(sy+1),Parallel_courtyard_mm2=n*m*4.7*2.9,
        Saved_courtyard_mm2=n*((sx+1)*(sy+1)-m*4.7*2.9),Branch_Pder_W=.30,
        Branch_Prms_W=p_hot_branch,Branch_P_at_peak_W=p_peak_branch,
        Branch_allowance_pct=100*(sqrt(.30/p_peak_branch)-1),
        Branch_pk_A=vs/(br*.001*.985),Branch_CLmax_A=.0825/(br*.001*.985),
        Disposition='Alternate only. Verify branch copper and Kelvin geometry, ESL, thermal crowding, pulse and fault current'))
    # For triangular i, error e = v_filtered - R*i obeys tau e' + e = (Lsh - R*tau)*i'.
    # Impose a periodic initial condition for each combination of extremes.
    epeak=[]; falling=[]
    for (esl,rf,cf,r) in product([.21e-9,.39e-9],[.99,1.01],[.95,1.05],[Rlo,Rhi]):
        tau=cfg['Rfs']*cfg['Cfs']*rf*cf
        delta=0
        for dt,slope in segments:
            k=exp(-dt/tau)
            delta=k*delta+(1-k)*(esl-r*tau)*slope
        e0=delta/(1-exp(-1/(fmin*tau)))
        a=exp(-segments[0][0]/tau)
        e1=(1-a)*(esl-r*tau)*segments[0][1]+a*e0
        epeak.append(e1); falling.append(e0)
    assert abs(cfg['Lsh']/rs - cfg['Rfs']*cfg['Cfs'])<1e-14
    peakv=(peak*Rhi+max(epeak))*1000
    protection.append(dict(Rail=rail,L_uH=L*1e6,L_min_uH=Lmin*1e6,Inductor_knee_A=c['coil'][4],
        Ipk_steady_A=Ipk,I_charge_add_A=ichg,Full_load_plus_charge_pk_A=Ipk+ichg,
        Waveforms=len(waves),Wave_pk_plus_share_A=dynamic if waves else '',Ipk_envelope_A=peak,
        Tau_ns=cfg['Rfs']*cfg['Cfs']*1e9,Residual_on_min_mV=min(epeak)*1e3,
        Residual_on_max_mV=max(epeak)*1e3,Residual_off_min_mV=min(falling)*1e3,
        Residual_off_max_mV=max(falling)*1e3,Peak_plus_filter_mV=peakv,Min_CL_margin_mV=67.5-peakv,
        Static_CL_min_A=.0675/Rhi,Static_CL_max_A=.0825/Rlo,
        CL_min_with_filter_A=(.0675-max(epeak))/Rhi,CL_max_with_filter_A=(.0825-min(epeak))/Rlo,
        OCP_max_no_delay_A=.110/Rlo,Reverse_OCP_most_negative_A=-.084/Rlo,
        IMON_typ_V_per_controller=2*dc*rs*.00039*10000,Action='Check pulse energy, delay, saturation and hiccup'))
    name='EPC7050PCSH' if i==4 else 'EPC7066PCSH'
    assert name in c['parts']['switches']
    # Compare 2 low-Rds PQFNs, and the same-area low-Qg older 40 V option
    # in high-side and paired service. Compare only the terms named.
    d0=vout/vnom
    ipp0=vnom*d0*(1-d0)/(L*f)
    for hi,lo in [('EPC7066PCSH','EPC7066PCSH'),('EPC7050PCSH','EPC7050PCSH'),
                  ('EPC7066PCSH','EPC7050PCSH'),('EPC7050PCSH','EPC7066PCSH'),
                  ('EPC7002ASH',name),('EPC7002ASH','EPC7002ASH')]:
        h=fet[hi]; ll=fet[lo]
        ps=(dc**2+ipp0**2/12)*(h[1]*d0+ll[1]*(1-d0))*.001
        pg=(h[3]+ll[4])*vdrive*f*1e-9
        status='Selected' if hi==lo==name else 'Compare'
        if vin+2.5>.75*vproject[hi] or vin>.75*vproject[lo]:status='Exclude voltage'
        elif peak>.75*min(h[8],ll[8]):status='Exclude by conservative peak screen'
        elif hi=='EPC7002ASH':status='No area gain. Reduced current and fault headroom'
        candidates.append(dict(Rail=rail,HS=hi,LS=lo,Pair_area_mm2=21.78,
            Vds_HS_headroom_V=.75*vproject[hi]-vin-2.5,Vds_LS_headroom_V=.75*vproject[lo]-vin,
            Static_ID_headroom_to_peak_A=.75*min(h[8],ll[8])-peak,
            Static_ID_headroom_to_CLmax_A=.75*min(h[8],ll[8])-.0825/Rlo,
            Pair_conduction_25C_typ_W=ps,Pair_gate_energy_rate_typ_W=pg,
            HS_Qgd_typ_nC=h[5],LS_Qgd_typ_nC=ll[5],Decision=status))
    # Driver: Cboot discharge screen until next pulse. Add incomplete RC recharge below.
    sel=fet[name]
    ton=(vstar/c['Vg1'])/fmin
    # 39 nC for 7066, same assumption (not a specified limit) for 7050.
    q=39e-9+ton*(.00065+vhi/800+.004)
    cboot=220e-9
    off_window=(1-vstar/c['Vg1'])/fmax-2*50e-9
    alpha=exp(-off_window/(1.45*cboot))
    droop=q/cboot/(1-alpha)
    alt_boot=250e-9
    alt_droop=q/alt_boot/(1-exp(-off_window/(1.45*alt_boot)))
    # Step 32 pulsed boot charge ignores interruptions, leakage and PHS qualification.
    qload=2*39e-9*fmax+.004+vhi/400+vhi/41600
    drive.append(dict(Rail=rail,Qty_FET=n*2,FET=name,VDS_sheet_V=sel[0],VDS_V=vproject[name],Rtyp_mohm=sel[1],Rmax_mohm=sel[2],
        Qg_typ_nC=sel[3],Qg_sync_typ_nC=sel[4],Qoss_typ_nC=sel[6],Qoss_test_V=sel[7],
        VPVCC_div_min=vb_min,VPVCC_div_max=vb_max,PVCC_screen_max_V=vhi,VG_MOS_proxy_max_V=3.6,
        VG_S1_all_proxy_V=4.5,Absolute_Vgs_margin_V=6-vhi,ID_derated_A=.75*sel[8],Tj_limit_C=110,
        VDS_derated_V=vproject[name]*.75,VDS_HS_screen_V=vin+2.5,HS_margin_pre_ring_V=vproject[name]*.75-vin-2.5,
        VDS_LS_screen_V=vin,LS_margin_pre_ring_V=vproject[name]*.75-vin,
        LET86_PHS_headroom_V=13.5-vin,LET86_BOOT_headroom_V=18.5-vin-vhi,
        PVCC_load_est_mA=qload*1000,PVCC_80pct_test_load_mA=120,
        Qboot_budget_nC=q*1e9,Cboot_for_5pct_nF=q/(.05*vlo)*1e9,
        Cboot_eff_assumed_nF=cboot*1e9,Recharge_ns=off_window*1e9,
        Droop_single_mV=q/cboot*1e3,Droop_periodic_mV=droop*1e3,
        Droop_periodic_at_250nF_mV=alt_droop*1e3,
        HS_gate_floor_before_ringing_V=vlo-droop,BOOT_start_32_pulses_ideal_V=vlo*(1-exp(-32*100e-9/(1.45*330e-9))),
        VG_disposition='Needs GaN-specific project disposition'))
for side,rs,alt,rd,m in [('UGH',1.8,3.3,.90,2),('UGL',.68,1.8,.50,4),('LGH',.75,1.8,.56,4),('LGL',.33,.82,.27,8)]:
    for label,val in [('baseline',rs),('bench only',alt)]:
        p=.5*39e-9*vhi*537e3*val/(val+rd+.1)
        gates.append(dict(Pin=side,Status=label,External_ohm=val,Driver_R_typ_proxy_ohm=rd,
            Driver_peak_typ_A=m,Target_80pct_typ_A=m*.8,I_pk_proxy_A=vhi/(val*.99+rd+.1),
            I_pk_ignore_internal_R_A=vhi/(val*.99),I_pk_ignore_R_at_6V_A=6/(val*.99),
            Pulse_energy_est_nJ=p/537e3*1e9,Mean_W=p,Pder_80C_proxy_W=.1,
            Action='Verify gate pulse SOA, Miller turn-on and overlap'))
write('Shunt_alternates.csv',variants);write('Shunts.csv',rsout);write('Current_limits.csv',protection);write('EPC_comparison.csv',candidates)
write('GaN_drive.csv',drive);write('Gate_resistors.csv',gates)
print('Reviewed 23 Space, 18 JANSH, 1 TXV. Static analysis only.')
for a,b in zip(rsout,protection):
    print(f"{a['Rail']}: {a['MPN']} at {a['P_hot_W']:.3f}/{a['Derated_80C_W']:.3f} W; peak screen {a['Peak_vs_sqrtPR']}; {b['Min_CL_margin_mV']:.2f} mV CL margin; {b['Waveforms']} waveforms.")
