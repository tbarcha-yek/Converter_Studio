"""Four-phase 0.8 V magnetic comparison. Run with Python 3.11+ and NumPy.
Keep Trades/Magnetics inside the VPX release. Writes local CSVs and README.md.
"""
from pathlib import Path
from math import sqrt, exp
import itertools, csv, json, ast, math, cmath, copy
import numpy as np
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
base=json.loads((ROOT/'Calculations/rencfg.json').read_text())[-1]
assert base['id']=='0V8' and base['Fs']==500000 and base['N']==4 and base['own']['Rsh']==.002
with (ROOT/'Hardware/BOM.csv').open(encoding='utf-8-sig') as fh:
    bom=[r for r in csv.DictReader(fh) if r['Assembly']=='0V8']

def functions(path, names):
    # Reuse the delivered standalone functions without calling their output writers.
    tree=ast.parse((ROOT/path).read_text())
    tree.body=[m for m in tree.body if isinstance(m,ast.FunctionDef) and m.name in names]
    assert {m.name for m in tree.body}==set(names)
    exec(compile(tree,str(path),'exec'),globals())
functions('Parts/renesas_power.py',['case','harmonic_bank'])
functions('Calculations/placement.py',['pack','zone','layout'])
def emit(name,rows):
    with (HERE/name).open('w',newline='') as fh:
        w=csv.DictWriter(fh,fieldnames=list(rows[0]))
        w.writeheader()
        for r in rows:
            w.writerow({k:round(float(v),7) if isinstance(v,(float,np.float64)) else v for k,v in r.items()})

# AE856 pp. 1, 3 and AE482 pp. 1–2. DCR in mOhm, Isat column refers to the stated L drop.
# Temperature rise at the AE613 reference current is undefined in the source.
mlcc=[row for row in bom if row['Role']=='Output MLCC']
assert len(mlcc)==base['own']['ncer']==0
assert len([row for row in bom if row['Role']=='Output bulk'])==base['nC']==12
nominal_ceramic=0
tol_ceramic=1
# The first and fourth rows are the two primary comparisons.
pya=[(160,.75,.83,78,22.9,27.1),(300,1.06,1.17,55.6,19.6,25.1),(550,1.42,1.56,43,17.6,21.8)]
pmm=[(170,87),(110,128),(130,110),(150,95),(200,72),(230,64),(260,57),(300,49),(320,44),(440,32)]
parts=[dict(MPN=f'AE541PYA{L//10}1MSH',L_nH=L,DCR_typ_mohm=t,DCR_max_mohm=m,Isat_A=s,L_drop_pct=30,
            I20_A=a,I40_A=b,Iref_unspecified_rise_A='',Body_x_mm=7.7,Body_y_mm=8.0,Height_mm=7.0,Pad_span_mm=8.66,
            Envelope_x_mm=9.6,Envelope_y_mm=9.0) for L,t,m,s,a,b in pya]
parts.extend(dict(MPN=f'AE613PMM{L//10}1MSH',L_nH=L,DCR_typ_mohm=.18,DCR_max_mohm=.211,Isat_A=s,L_drop_pct=20,
            I20_A='',I40_A='',Iref_unspecified_rise_A=56,Body_x_mm=12.95,Body_y_mm=13.46,Height_mm=8.0,Pad_span_mm=14.73,
            Envelope_x_mm=15.7,Envelope_y_mm=14.) for L,s in pmm)

def repack(w,h):
    rows=copy.deepcopy(bom);n=0
    for r in rows:
        if r['Role']=='Phase inductor':
            r.update(W_mm=w,H_mm=h,Area_mm2=w*h);n+=1
    assert n==4
    opts=[]
    for height in range(68,97,4):
        x,y,p=layout('0V8',rows,height)
        assert len(p)==len(rows)
        opts.append((x*y,x,y,p))
    a,x,y,p=min(opts,key=lambda o:o[0])
    for t in p:
        assert t['Left_mm']+t['Width_mm']<=x and t['Top_mm']+t['Height_mm']<=y
    for q,r in itertools.combinations(p,2):
        assert any(u['Left_mm']+u['Width_mm']<=v['Left_mm']-.19 or u['Top_mm']+u['Height_mm']<=v['Top_mm']-.19 for u,v in ((q,r),(r,q)))
    return dict(Set_envelope_mm2=4*w*h,All_envelopes_mm2=sum(float(r['Area_mm2']) for r in rows),
                Block_x_mm=x,Block_y_mm=y,Block_mm2=a),p
areas={}
for p in parts:
    xy=p['Envelope_x_mm'],p['Envelope_y_mm']
    if xy not in areas:
        area,pos=repack(*xy)
        areas[xy]=area
        emit(p['MPN'][:8]+'_positions.csv',pos)
    p.update(areas[xy])
    p['Set_body_max_mm2']=4*p['Body_x_mm']*p['Body_y_mm']
    p['Fitted_bank']=str(base['nC'])+' × '+base['poly'][0]+' polymer only'
emit('Area_and_data.csv',parts)
def cfg(p,load,ratio):
    c=copy.deepcopy(base)
    c.update(L=p['L_nH']*1e-9,RL=p['DCR_typ_mohm']*.001,Io=load)
    c['coil']=[p['MPN'],p['L_nH']*.001,p['DCR_typ_mohm'],p['DCR_max_mohm'],p['Isat_A'],p['L_drop_pct'],p['I20_A'],p['I40_A'],ratio]
    return c

def ripple(c,d,hot):
    # Sum four uniformly spaced triangular ramps. Integrate to harmonic 2044.
    h=np.arange(4,2048,4)
    s=2j*math.pi*h
    r=c['own']
    u=d['D_HS']
    # At nonzero harmonic h the derivative of the triangle is rectangular.
    ip=4*d['Ripple_pp_A']*(1-np.exp(-s*u))/(u*(1-u)*s*s)
    jw=s*d['f_Hz']
    adm=c['Io']/c['Vo']
    adm+=c['nC']/(c['Rone']+jw*(2e-9 if hot else c['Lone'])+1/(jw*c['Cone']*(.9 if hot else 1)))
    return 1000*np.ptp(np.fft.irfft(np.r_[0,ip/adm],n=8192,norm='forward'))

def loss(p,i,f,hot=False):
    c=cfg(p,i,.72)
    op=[case(c,4,v,v,f*1e3*ratio,hot,False) for v,ratio in (itertools.product([5.7,6.3],[.942,1.074]) if hot else [(6,1)])]
    d=max(op,key=lambda x:x['Total_W'])
    lo=d['Avg_A']-d['Ripple_pp_A']/2
    loss=d['Total_W']
    row=dict(MPN=p['MPN'],Output_A=i,Target_kHz=f,Case='hot_high_loss' if hot else 'nominal',
            Vin_V=d['Vin_V'],PWM_kHz=d['f_Hz']/1e3,Duty=d['D_HS'],Ripple_per_phase_pp_A=d['Ripple_pp_A'],Valley_A=lo,
            Phase_rms_A=d['Phase_rms_A'],Balanced_peak_A=d['Peak_A'],Interleaved_mVpp_proxy=ripple(c,d,hot),
            Winding_DCR_W=4*d['Inductor_copper_phase_W'],Shunt_W=4*d['Shunt_phase_W'],
            FET_conduction_W=4*(d['HS_cond_phase_W']+d['LS_cond_phase_W']),Deadtime_W=4*d['Dead_phase_W'],
            Overlap_W=4*d['Overlap_phase_W'],Qoss_W=4*d['Qoss_phase_W'],Bias_including_gate_W=d['Bias_W'],
            Bypass_W=d['Cap_rail_W'],Divider_W=d['Divider_rail_W'],Loss_W=loss,Efficiency_pct=100*.8*i/(.8*i+loss),
            Model_scope='positive-current proxy' if lo>0 else 'reverse conduction possible, do not rank')
    assert abs(sum(v for k,v in row.items() if k.endswith('_W') and k!='Loss_W')-loss)<1e-7
    return row

def stress(p,ratio=.72,fkhz=500):
    # Hot high-current phase at full load and turn-on current including charging.
    c=cfg(p,60,ratio);own=c['own'];rs=.002;Rhi=rs*1.02;Rlo=rs*.98
    I=15*1.10*1.02+.004/rs
    f=fkhz*1e3*.942;L=c['L']*ratio;vin=6.3
    vd=.8+I*(Rhi+c['coil'][3]*.001*1.393+.0007)
    tu,tl=17.85e-9*1.1,32.45e-9*1.1
    D=(vd+2.5*(tu+tl)*f)/vin
    seq=[(D/f,(vin-vd)/L),(tl,-(vd+2.5)/L),((1-D)/f-tu-tl,-vd/L),(tu,-(vd+2.5)/L)]
    u=mean=ms=0
    for t,sl in seq:
        v=u+t*sl
        mean+=t*f*(u+v)/2
        ms+=t*f*(u*u+u*v+v*v)/3
        u=v
    assert abs(u)<1e-7
    pp=seq[0][0]*seq[0][1]
    rms=sqrt(I**2+max(ms-mean**2,pp**2/12))
    pk=I+max(pp-mean,pp/2)
    tss=c['Css']*.98*.596/10.5e-6
    charge=(c['nC']*c['Cone']*1.1+own['ncer']*nominal_ceramic*tol_ceramic)*.8*1.02/(4*tss)
    ep=[]
    for lsh,rf,cf,r in itertools.product([.21e-9,.39e-9],[.99,1.01],[.95,1.05],[Rlo,Rhi]):
        tau=own['Rfs']*own['Cfs']*rf*cf
        e=0
        for t,sl in seq:
            z=exp(-t/tau);e=z*e+(1-z)*(lsh-r*tau)*sl
        e0=e/(1-exp(-1/(f*tau)))
        z=exp(-seq[0][0]/tau)
        ep.append(z*e0+(1-z)*(lsh-r*tau)*seq[0][1])
    vpk=(pk+charge)*Rhi
    icl=(.0825-min(ep))/Rlo
    ipos=.110/Rlo
    extra=vin/L*50e-9
    proxy=90+20*1.393*(rms/p['I20_A'])**2 if p['I20_A'] else ''
    sensitivity=90+40*1.393*(rms/(p['I40_A'] or p['Iref_unspecified_rise_A']))**2
    extraheat=(116.25-proxy)*p['I20_A']**2*p['DCR_max_mohm']*.001/20 if proxy else ''
    return dict(MPN=p['MPN'],Target_kHz=fkhz,L_fraction=ratio,L_min_nH=L*1e9,Heavy_mean_A=I,Heavy_rms_A=rms,
        Ripple_per_phase_A=pp,Steady_peak_A=pk,Cap_charge_A=charge,Peak_with_charge_A=pk+charge,
        Hotspot_I20_C=proxy,Hotspot_40K_sensitivity_C=sensitivity,Reference_40K='given' if proxy else 'assumed only',
        M1_proxy_C=116.25,Heating_margin_per_part_W=extraheat,Min_DWV_regulated_V=11,Min_DWV_start_or_short_V=12.6,Isat_A=p['Isat_A'],Isat_drop_pct=p['L_drop_pct'],
        Shunt_W=rms**2*Rhi,Shunt_peak_mV=vpk*1e3,Shunt_R2_mV=sqrt(1.2*Rhi)*1e3,
        CL_headroom_mV=67.5-1000*(vpk+max(ep)),Filtered_CL_min_A=(.0675-max(ep))/Rhi,Filtered_CL_max_A=icl,
        OCP_static_max_A=ipos,Fault_increment_50ns_A=extra,Isat_minus_OCP_plus_delay_A=p['Isat_A']-(ipos+extra))
losses=[];risk=[]
for p in parts:
    for i in (30,60):
        losses.append(loss(p,i,500))
        if i==60:losses.append(loss(p,i,500,True))
    for ratio in (.72,.64):
        risk.append(stress(p,ratio))
emit('Loss.csv',losses)
emit('Current_and_thermal.csv',risk)
for p in (parts[0],parts[3]):
    for n in [30,60]:
        d=loss(p,n,500)
        print(p['MPN'],n,p['Block_mm2'],round(d['Efficiency_pct'],4),round(d['Loss_W'],4),round(d['Winding_DCR_W'],4),round(d['Ripple_per_phase_pp_A'],4))
emit('Frequency.csv',[loss(p,i,f) for p in (parts[0],parts[3]) for i in [30,60] for f in [400,450,500,550,600]])
emit('Frequency_stress.csv',[stress(p,.72,f) for p in (parts[0],parts[3]) for f in [400,450,500,550,600]])

charges=[]
for p in parts:
    for ratio in (1.,1.2):
        t=base['dI']*p['L_nH']*1e-9*ratio/(4*.8)
        q=base['dI']*max(0,t-400e-9)/2
        charges.append(dict(MPN=p['MPN'],L_ratio=ratio,Istep_A=base['dI'],Edge_ns=400,
            Ideal_decrease_time_us=t*1e6,Surplus_uC=q*1e6,Cap_for_24mV_proxy_uF=q*1e6/.024))
emit('Release_charge.csv',charges)
deadtime=[]
for p in (parts[0],parts[3]):
    for i in (30,60):
        d=loss(p,i,500)
        for name,key in [('low_to_high','Valley_A'),('high_to_low','Balanced_peak_A')]:
            dp=4*1.7*d[key]*500e3*10e-9
            deadtime.append(dict(MPN=p['MPN'],Output_A=i,Transition=name,Phase_current_A=d[key],Vsd_V=1.7,
                Reverse_time_reduction_ns=10,Ideal_reverse_loss_reduction_W=dp,Reverse_total_baseline_W=d['Deadtime_W']))
emit('Deadtime_sensitivity.csv',deadtime)

def nominal(j,i):
    return next(x for x in losses if x['MPN']==parts[j]['MPN'] and x['Output_A']==i and x['Case']=='nominal')
a,b=parts[0],parts[3]
u,v=nominal(0,60),nominal(3,60)
x,y=nominal(0,30),nominal(3,30)
smaller,larger=nominal(6,60),nominal(8,60)
assert parts[6]['L_nH']==150 and parts[8]['L_nH']==230
f=loss(a,60,400)
q,t=risk[0],risk[6]
qa=stress(a,.72,400)
memo=f"""# Four-phase 0.8 V inductor decision

Keep **AE541PYA161MSH** on the area-first design. **AE613PMM171MSH** is the nearest higher-inductance alternative with substantially lower DCR. It would save about {u['Loss_W']-v['Loss_W']:.3f} W at 60 A while adding {(b['Block_mm2']-a['Block_mm2'])/100:.2f} cm² to the estimated core block with the same output bank. These are calculated screening results. The assembled board, AC winding and magnetic core losses remain unmeasured.

| Quantity | AE541PYA161MSH | AE613PMM171MSH |
|---|---:|---:|
| Nominal L per phase | 160 nH | 170 nH |
| Typical / maximum DCR at 25 °C | 0.750 / 0.830 mΩ | 0.180 / 0.211 mΩ |
| Max body x × y × z, mm | 7.7 × 8 × 7 | 12.95 × 13.46 × 8 |
| Land pattern span, mm | 8.66 | 14.73 |
| Four component envelopes, mm² | 345.6 | 879.2 |
| Core block after repacking, mm | {a['Block_x_mm']} × {a['Block_y_mm']} | {b['Block_x_mm']} × {b['Block_y_mm']} |
| Core block area, cm² | {a['Block_mm2']/100:.2f} | {b['Block_mm2']/100:.2f} |
| Per-phase ripple at 60 A, A peak-to-peak | {u['Ripple_per_phase_pp_A']:.2f} | {v['Ripple_per_phase_pp_A']:.2f} |
| Winding I²R, all four at 60 A, W | {u['Winding_DCR_W']:.3f} | {v['Winding_DCR_W']:.3f} |
| Total rail loss at 30 A, W | {x['Loss_W']:.3f} | {y['Loss_W']:.3f} |
| Estimated efficiency at 30 A | {x['Efficiency_pct']:.2f}% | {y['Efficiency_pct']:.2f}% |
| Total rail loss at 60 A, W | {u['Loss_W']:.3f} | {v['Loss_W']:.3f} |
| Estimated efficiency at 60 A | {u['Efficiency_pct']:.2f}% | {v['Efficiency_pct']:.2f}% |
| Saturation reference at 25 °C | 78 A at 30% L drop | 87 A at 20% L drop |

The comparison holds the converter, EPC7050PCSH pair per phase, 2 mΩ sense elements, {a['Fitted_bank']}, 6 V supply and 500 kHz per-phase clock fixed. Only the fitted design has a full control and pulse study. Replacing the magnetics would require validating compensation, minimum L, transient response, faults and temperature again. The H suffix identifies Coilcraft Group A screening. Both data sheets require manufacturer approval for high-risk applications. Confirm order codes, availability and mission qualification before procurement.

## Why the lower DCR does not settle the choice

- The four PMM envelopes cost 533.6 mm² extra. Each envelope reserves 15.7 × 14.0 mm, compared with the existing 9.6 × 9.0 mm. The same placement search rotates parts and tests core block heights from 68 through 96 mm. The two coordinate files record the best packing in each case. Trace routing, connector clearance and thermal copper may enlarge both.
- The modeled nominal efficiency gain is {v['Efficiency_pct']-u['Efficiency_pct']:.2f} percentage points at full load. The larger part loses its full-load advantage if its omitted losses exceed those of the fitted set by {(u['Loss_W']-v['Loss_W'])*250:.0f} mW per phase, or only {(x['Loss_W']-y['Loss_W'])*250:.0f} mW per phase at half load. Verify at application bias, frequency, ripple and board temperature. Coilcraft's tabulated DCR does not capture the AC and magnetic losses.
- A larger L slows current decay on a 60 → 40 A release. If all four phases turn off immediately, each sees approximately −0.8 V and the aggregate reset time is L·20/(4·0.8). For a 400 ns edge the excess charge is approximately 20·(treset − 400 ns)/2. At nominal L this is 6.0 µC for 160 nH, 6.63 µC for 170 nH and 14.75 µC for 300 nH. Release_charge.csv uses a provisional 24 mV one-sided budget to illustrate the trend. This ignores delays, interleaving, resistive drops and capacitor parasitics. The actual acceptance test uses the complete 48 mVpp waveform.
- Among PMM values, the 150 nH option releases faster at {smaller['Efficiency_pct']:.2f}% full-load efficiency and {smaller['Ripple_per_phase_pp_A']:.2f} A ripple. At 230 nH the estimate is {larger['Efficiency_pct']:.2f}%, only {larger['Efficiency_pct']-v['Efficiency_pct']:.2f} point above 170 nH, with 10.38 µC of surplus charge and about 6 A of saturation margin in the illustrative fault calculation. At 110 nH the hot charging screen already exceeds the minimum current limit. The 170 nH part balances ripple, charge and headroom if the larger footprint is accepted.

## Thermal and protection review

The [NASA EEE-INST-002 Addendum 1](https://nepp.nasa.gov/docuploads/FFB52B88-36AE-4378-A05B2C084B5EE2CC/EEE-INST-002_add1.pdf) M1 Table 4 projection uses 0.75 × 155 °C = 116.25 °C subject to verified insulation class. Ambient is 80 °C with 10 °C additional hot-spot allowance. The reference estimate adds 20 K × 1.393 × (Irms / I20)². At {q['Heavy_rms_A']:.2f} A rms in the heaviest 160 nH phase, this gives {q['Hotspot_I20_C']:.1f} °C. The same thermal model leaves around {q['Heating_margin_per_part_W']*1000:.0f} mW per part for additional equivalent heating. This assumes equal thermal resistance for all heat sources.

An independent extrapolation from 40 K at 27.1 A gives {q['Hotspot_40K_sensitivity_C']:.1f} °C. The two methods disagree near the screen. The 20 K datum is closer to the expected rise. Coilcraft used a 1.52 mm board with 4 oz copper for the PYA rise test. Verify temperature on the actual copper stack under load. The PMM sheet gives 56 A with no stated rise in kelvins. The 40 K assumption in its CSV rows is purely a sensitivity. The PMM data sheet also expressly excludes DWV and IR test specifications. At 6.3 V input, a conservative M1 50% DWV peak-voltage screen requires at least 11 V in regulation and 12.6 V during start or short circuit, before ringing. Obtain parts-engineering disposition for each family.

At 6.3 V and 471 kHz the modeled most heavily loaded phase carries 18.83 A mean. At 0.72 × nominal L and with full-load charging included, the two peak estimates are {q['Peak_with_charge_A']:.2f} and {t['Peak_with_charge_A']:.2f} A. The 0.72 factor combines −20% initial tolerance and a 10% bias allowance. The file also checks 0.64 for a 20% bias allowance. Confirm incremental L at temperature.

- The [ISL73847SEH data sheet](https://www.renesas.com/en/document/dst/isl73847seh-datasheet), electrical characteristics and §5.15, lists cycle limiting at 67.5–82.5 mV and a separate overcurrent threshold at 90–110 mV. Applying the 10 Ω / 15 nF filter, shunt tolerance and 0.21–0.39 nH ESL endpoints gives {q['CL_headroom_mV']:.2f} mV operating margin for the 160 nH charging screen and {t['CL_headroom_mV']:.2f} mV for 170 nH. For the fitted design, see Parts/Current_limits.csv for the additional transient peak check.
- With −2% shunt tolerance the gross 110 mV threshold corresponds to 56.12 A. An illustrative 50 ns extra delay at 6.3 V into a short can add 2.73 A at 115.2 nH. Confirm the actual response time. The 300 nH PYA's 55.6 A reference and 260 nH PMM's 57 A reference both fall below their corresponding gross-overcurrent-plus-delay estimates. Hot saturation and changing incremental L can make the current rise faster. Shunt and switch pulse-energy limits require verification even for the 160 and 170 nH choices.
- On both principal candidates, the upper cycle-limit estimate exceeds the shunt's 38 A DC rating and the predicted peak sense voltage exceeds the R2 steady-voltage proxy. Four cycle-limit events in eight clocks trigger hiccup. Gross overcurrent also trips hiccup and tristates PWM. Measure the repetitive waveform, switch stress, cutoff timing and retry energy before release.

## Efficiency work with no extra placement area

The 160 nH model attributes {u['Deadtime_W']:.3f} W to deadtime and {u['Shunt_W']:.3f} W to shunt loss at 60 A. Removing 10 ns of reverse conduction after high-side turn-off would ideally reduce that term by 4 × 1.7 V × {u['Balanced_peak_A']:.2f} A × 500 kHz × 10 ns = {4*1.7*u['Balanced_peak_A']*500e3*1e-8:.3f} W. The estimate isolates one loss term. Measure both gate voltages and the switch node across corners before altering timing. Commutation, overlap and propagation mismatch can consume the entire benefit. The [ISL73041SEH](https://www.renesas.com/en/document/dst/isl73041seh-datasheet) timing resistors remain unchanged.

A hypothetical 400 kHz per phase reduces the modeled loss by {u['Loss_W']-f['Loss_W']:.3f} W, but increases ripple to {f['Ripple_per_phase_pp_A']:.2f} A per phase and reduces the nominal-design peak-limit headroom to {qa['CL_headroom_mV']:.2f} mV in the hot charging screen. It needs an 800 kHz SYNC signal. The [ISL74420SLH](https://www.renesas.com/en/document/dst/isl74420slh-datasheet) Table 1 does not offer 800 kHz at the present 48 MHz input. The 137 kΩ fallback oscillator also needs reconsideration against the required 15% separation. Retain 500 kHz.

## Calculation files and data

Run `python3 compare.py` with NumPy. The script reads the project's BOM and configuration, calls the same power and packing functions, and writes only within this directory. Loss.csv contains nominal and high-loss estimates in watts for all phases together. The high-loss row uses the highest combined loss across 5.7 and 6.3 V with 471 and 537 kHz, maximum DCR × 1.393 and 0.72 × L. Nominal copper uses 80 °C. The ripple estimate sums four triangular currents into the output network up through harmonic 2044. This calculation isolates magnetic choices and omits phase skew, control response and load path parasitics. The per-rail WCA takes precedence. Frequency.csv and Frequency_stress.csv are exploratory sensitivity studies.

The two sources for part data are [Coilcraft AE541PYA, AE856 pp. 1–3](https://cps.coilcraft.com/getmedia/32cf8496-31fe-4cb8-bb57-4e4c7a33ee98/ae541pya.pdf) and [Coilcraft AE613PMM, AE482 pp. 1–2](https://cps.coilcraft.com/getmedia/7aed22f6-602b-4692-a37f-79c039e5cdd5/ae613pmm.pdf). The comparison includes all ten PMM values and the three lowest PYA values. Values above 550 nH in the PYA family increase DCR and reduce thermal and fault-current margins further.
"""
(HERE/'README.md').write_text(memo,encoding='utf-8')
