"""Regenerate Coilcraft examples from the offline standalone app and verify both export formats."""
import csv
import json
import math
import os
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

if not __debug__:
    raise SystemExit("Run Python without -O so all export checks execute.")

here = Path(__file__).resolve().parent
source = here.parents[1] / "Source"
app = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else source / "Converter_Studio.html"
out = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else here / "Runs"
out.mkdir(parents=True, exist_ok=True)
cases = [
    # Name, base Studio example, design slot, inductor, basis, winding temperature
    ("A_Buck", "01", "L", "AE611PYA103MSZ", "typ", 25),
    ("B_Hot", "01", "L", "AE611PYA103MSZ", "max", 75),
    ("C_LowDCR", "08", "L", "AE613PMM301MSZ", "typ", 25),
    ("D_Shunt", "08", "L", "AE541PYA301MSZ", "typ", 25),
    ("E_Winding", "08", "L", "AE541PYA301MSZ", "typ", 25),
    ("F_SecondLC", "06", "Lf", "AE526PGA102MSZ", "typ", 25),
    ("G_HigherL", "08", "L", "AE613PMM441MSZ", "typ", 25),
]
with (source / "catalog/coilcraft.csv").open(encoding="utf8") as file:
    parts = {p["id"]: p for p in csv.DictReader(file)}


def write(path, text):
    path.write_bytes(text.replace("\r", "").replace("\n", "\r\n").encode("ascii"))


def connect(page, case):
    name, base, slot, part, basis, temp = case
    e, wait = page.evaluate, page.wait_for_function
    seed = json.loads(next((source / "examples").glob(base + "_*.cstudio")).read_text(encoding="utf8"))
    assert e("q=>UI.loadProject(q,true)", seed)
    wait("UI.ready()")
    data = parts[part]
    l_nom = float(data["uH"]) * 1e-6
    r_nom = float(data["dcr" + basis.capitalize() + "_mOhm"]) * 1e-3 * (1 + .00385 * (temp - 25))
    # Lock the same feedback network and ramp on related pairs before changing the inductor.
    fixed = ["R2", "C1", "C2", "Rosc", "Rslp"] if base == "08" else ["R1", "R2", "C1", "C2", "Se", "Ri", "C", "Rc"]
    held = {key: seed["fitted"][key] for key in fixed} if base != "06" else {}
    if name == "E_Winding":
        held["side"] = "winding"
        held["Rwi"] = r_nom
    e("""([name,held])=>UI.change(d=>{
      d.name=name;Object.assign(d.own,held);
      if(held.side==='winding') {delete d.own.Rsh;delete d.own.RL;}
    })""", [name, held])
    wait("UI.ready()")
    assert e("values=>UI.coilSelect(...values)", [slot, part, basis, temp])
    wait("UI.ready()")
    e("""()=>{Object.assign(UI.simExport,{density:'200',sweep:'half',cap:'discrete',phase:'studio',sense:'native'});
    UI.chooseModel('reference')}""")
    wait("UI.ready() && UI.injectionState().matched && UI.injectionState().signed")
    project = e("UI.snapshotProject()")
    assert project["design"]["extra"]["coils"][slot] == dict(id=part, basis=basis, temp=temp)
    channels = ["iL1", "sw1", "vo", "cs", "sum", "vc"]
    if base == "08":
        channels = ["iL1", "iL2", "iL3", "iL4", "vo", "vc"]
    if base == "06":
        channels = ["iL1", "iLf", "v1", "vo", "cs", "vc"]
    project["view"].update(page="workbench", part=slot, tab="scope", channels=channels, compare=False)
    dest = out / name
    dest.mkdir(exist_ok=True)
    f = dest / (name + ".cstudio")
    f.write_text(json.dumps(project, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    assert e("q=>UI.loadProject(q,true)", json.loads(f.read_text(encoding="utf8")))
    wait("UI.ready() && UI.injectionState().matched && UI.injectionState().signed")
    assert e("UI.projectRevision()") == project["revision"]
    assert e("UI.snapshotProject()") == project
    wait("document.querySelectorAll('.osc7-trace').length===6")
    v = project["fitted"]
    assert math.isclose(v[slot], l_nom)
    assert math.isclose(v["Rwi" if name == "E_Winding" else "R" + slot], r_nom)
    assert all(v[key] == val for key, val in held.items())
    page.locator(".lab-tool[aria-label=SIMPLIS]").click()
    return dest, project


def solve(page, name):
    return page.evaluate(r"""name=>{
      const {K:orig}=UI.sheet();
      const plan=orig.plan;
      const s=PCM.simplis.spec('buck',UI.R.v,UI.S.pt,{level:'model'});
      const K=PCM.simplis.deck(s,{name,reference:true,linkedPort:plan.key,density:200,step:null});
      K.text=K.text.replace(/MAX_PERIOD=\S+/g,'MAX_PERIOD='+(1.5*s.Ts*s.Nph).toPrecision(10));
      const q=PCM.sxsch.sheet(K.text,{more:K.about,discreteCaps:true,discreteSense:false,bassoPhase:false});
      const read=PCM.sxsch.read(q.text); Studio.checkInjection(plan,K,read);
      const x=s.e,z=StudioTrace.analytical(PCM,x,K.text,s.Ts,s.Nph);
      const w=PCM.period(s.conv,x,s.opt.cpl,s.v);
      const tg=StudioPop.targets(s,w,0);
      const meta={revision:'r'+UI.projectRevision(),circuit:plan.model,
        injection:[plan.prefix,plan.ret,plan.drive,plan.signed?'signed':'raw'].join('_'),settings:'half_discrete_native_equiv'};
      const pop=StudioPop.sheet(meta,tg,{},2,'nominal');
      // Validate format with an in-memory test. Only the blank form is saved.
      StudioPop.summary(pop.replace('pop,state,,','pop,state,Converged,'),meta,tg);
      const goals=Object.fromEntries(tg.map(q=>[q.id,q.target]));
      const cycles=100, ramp=s.v.N===4?50e-9:500e-9, drop=0.10*s.pt.Io;
      const r=PCM.TASKS.step({kind:"buck",v:s.v,pt:s.pt,from:s.pt.Io,to:s.pt.Io-drop,rate:drop/ramp,cycles,phase:0});
      if(!r.whole||r.tripped||r.limits)throw Error('Transient clipped or incomplete');
      const row=a=>a.map(v=>{
        if(!Number.isFinite(v))throw Error("Non-finite prediction");
        return Number(v.toPrecision(12));
      }).join(',');
      const ac=z.data.map(row).join('\n');
      const step=Array.from(r.t,(t,i)=>row([t+6*s.Ts,Math.abs(t)<1e-18?0:t,r.vo[i],r.vc[i]])).join('\n');
      return {orig:orig.text,k:K.text,sch:q.text,probe:read.probes.map(p=>p.props.TEXT),amps:q.currentAmps.length,
        sign:plan.ratio,model:plan.model,ac,step,pop,drop,ramp,end:cycles*s.Ts,start:6*s.Ts,
        stats:{Vin_V:goals.vin,Vout_V:goals.vout,Iout_A:goals.iout,phase_kHz:goals.fs,duty_pct:goals.duty,
        VC_V:goals.vc,IL1_A:goals.i1,IL1_pp_A:goals.pp1,Ri_mV_per_A:goals.ri,Se_mV_per_us:goals.se,
        radius:x.radius(),Tm_first_Hz:z.tmi.first?.f,Tm_first_PM_deg:z.tmi.first?.pm,Tm_n_unity:z.tmi.rows.length,
        Tm_GM_dB:z.gm?.db??null,Tm_phase_cross_Hz:z.gm?.f??null,Tv_first_Hz:z.tvi.first?.f,Tv_first_PM_deg:z.tvi.first?.pm,
        step_start_us:6*s.Ts*1e6,slew_time_ns:r.ramp*1e9,delta_A:-drop,pre_V:r.Vref,ripple_mV:r.ripple*1000,
        overshoot_mV:r.over*1000,overshoot_delay_us:r.tOver*1e6,min_relative_mV:-r.dip*1000}}
    }""", name)


def hardware(text):
    return [
        line for line in text.replace("\r", "").replace("\n+ ", " ").splitlines()
        if line and not line.startswith(("*", "V_INJ ", "V_LINK ", "I_STEP ", ".OPTIONS ", ".POP ", ".AC ", ".TRAN "))
    ]


def transient(info, name, coil):
    # Preserve every active device, initial state and node number. Close the loop with a
    # zero-volt link at the AC point and release 10% of nominal load once at 6 Ts.
    start, ramp, drop = info["start"], info["ramp"], info["drop"]
    notes = [
        f"{name} closed-loop transient. Studio reference circuit, steady-state initial conditions.",
        coil,
        f"At {start*1e6:g} us release {drop:g} A over {ramp*1e9:g} ns. Keep the bias resistor connected.",
        "Measure OUT and VC relative to ground. V_LINK closes the command port. POP trigger idle.",
    ]
    head = "* ---------------------------------------------------------------- power stage"
    core = info["k"].replace("\r", "").replace("\n+ ", " ").split(head,1)[1].split(".OPTIONS ",1)[0]
    body = ["* " + line for line in notes] + ["*", head]
    for line in core.splitlines():
        if line.startswith(("* AC injection", "* No load step")):
            continue
        if line.startswith("V_INJ "):
            _, vc, vca, *_ = line.split()
            line = f"V_LINK {vc} {vca} DC 0"
        if line.startswith("I_STEP "):
            load = line.split()[1]
            line = f"I_STEP {load} 0 PWL NSEG=2 X0=0 Y0=0 X1={start:.12g} Y1=0 X2={start+ramp:.12g} Y2={-drop:g}"
        if len(line) > 113 and not line.startswith("*"):
            split = line.rindex(" ", 0, 106)
            line = line[:split] + "\n+ " + line[split+1:]
        body.append(line)
    body += [".OPTIONS PSP_NPT=40001", ".PRINT ALL", f".TRAN {info['end']:.12g} 0", ".END", ""]
    text = "\n".join(body)
    assert ".POP " not in text and ".AC " not in text and "V_INJ " not in text
    assert "V_LINK " in text and f"Y2={-drop:g}" in text
    return text, notes


def assert_circuit(info, v):
    assert info["sign"] == "−VCA/VC" and info["model"] == "reference"
    assert "-VCA/VC" in info["probe"] and info["amps"] == v["N"]
    assert hardware(info["k"]) == hardware(info["orig"])
    text = info["k"].replace("\n+ ", " ")
    lines = [line.split() for line in text.splitlines() if line and not line.startswith("*")]
    dev = {line[0]: line[1:] for line in lines}
    nodes = {key: n for tag, key, n in (q for q in lines if q[0] == ".NODE_MAP")}
    assert dev["V_INJ"] == [nodes["VC"], nodes["VCA"], "AC", "1", "0"]
    assert dev["I_STEP"][0] == nodes["OUT"] and dev["I_STEP"][-1] == "Y2=0"
    assert dev[".AC"][:2] == ["DEC","200"] and math.isclose(float(dev[".AC"][-1]), v["Fs"]/2)
    assert math.isclose(float(dev["R_RLOAD"][2]), v["R"], rel_tol=1e-8)
    assert math.isclose(float(dev["V_VG"][3]), info["stats"]["Vin_V"])
    for i in range(v["N"]):
        assert math.isclose(float(dev[f"L_IL{i}"][2]), v["L"])
        rs = v["RL"] + (v["Rsh"] if v["side"] == "inductor" else 0)
        if rs:
            assert math.isclose(float(dev[f"R_S_IL{i}"][2]), rs)
        if v["N"] > 1:
            r, l = (v["Rwi"], v["L"]) if v["side"] == "winding" else (v["Rsh"], v["Lsh"])
            assert math.isclose(float(dev[f"R_SH_{i}"][2]), r)
            assert math.isclose(float(dev[f"L_SH_{i}"][2]), l)
            assert dev[f"F_CS_{i}_IL{i}"][2] == f"V_S_IL{i}"
            assert math.isclose(float(dev[f"R_F_{i}"][2]), v["Rfs"])
            assert math.isclose(float(dev[f"C_F_{i}"][2]), v["Cfs"])
        else:
            assert math.isclose(float(dev["R_RI"][2]), v["Ri"])
    if v["two"]:
        assert math.isclose(float(dev["L_ILF"][2]), v["Lf"])
        assert math.isclose(float(dev["R_S_ILF"][2]), v["RLf"])


def save_case(page, case):
    name, base, slot, part, basis, temp = case
    dest, project = connect(page, case)
    v, revision = project["fitted"], project["revision"]
    info = solve(page, name)
    assert_circuit(info, v)
    stats = info["stats"]
    assert stats["radius"] < 1 and stats["Tm_n_unity"] == 1 and stats["Tm_first_PM_deg"] > 0
    assert stats["Tm_GM_dB"] is None or stats["Tm_GM_dB"] > 0
    coil = (f"Coilcraft {slot} = {v['N']} x {part}, {v[slot]*1e6:g} uH, "
            f"{v['R'+slot]*1000:.9g} mOhm each ({basis} at 25 C, winding {temp} C).")
    tr, notes = transient(info, name, coil)
    assert hardware(tr) == hardware(info["k"])
    tr_sch = page.evaluate("""([net,notes])=>PCM.sxsch.sheet(net,{more:notes,discreteCaps:true,
                discreteSense:false,bassoPhase:false}).text""", [tr,notes])
    for test, net, sch in (("AC",info["k"],info["sch"]), ("Step",tr,tr_sch)):
        paths = [dest / (name + "_" + test + ext) for ext in (".net", ".sxsch")]
        for path, text in zip(paths,(net,sch)):
            # SIMPLIS native four-pin current amplifier symbols carry a TP_CCCS template.
            assert not re.search(r"\.SUBCKT\s+(?!V?%REF%\$TP_CCCS\b)|X_U\d+\b|\.INCLUDE\b|\.LIB\b", text, re.I)
            assert part in text, f"Missing inductor ID in {path}"
            write(path, text)
        # Read the actual written files back with Studio's independent symbol and wire parser.
        result = page.evaluate("""([net,sch])=>{
          const p=PCM.sxsch,d=p.differs(net,sch),r=p.read(sch);
          return [d,r.faults,r.probes.map(q=>q.props.TEXT)];
        }""", [path.read_bytes().decode("ascii") for path in paths])
        assert result == [[], [], info["probe"] if test == "AC" else []], result
    tag = "Tm_VCA_VC_reference_" + revision
    path = dest / (name + "_AC_Prediction.csv")
    write(path, f"Hz,{tag}_dB,{tag}_deg\n" + info["ac"] + "\n")
    assert page.evaluate("""async data=>{
      const z=await StudioTrace.readSweep(new Blob([data]),{...UI.injectionState(),revision:UI.projectRevision()});
      return z.fixed==='studio' && z.rows.length>660 && z.prediction?.includes(UI.projectRevision());
    }""", path.read_text())
    write(dest / (name + "_Step_Prediction.csv"), "time_s,relative_to_step_s,vout_V,vc_V\n" + info["step"] + "\n")
    write(dest / (name + "_POP_Template.csv"), info["pop"])
    print(f"{name}  r{revision}  {stats['Tm_first_Hz']/1000:.3f} kHz  {stats['Tm_first_PM_deg']:.2f} deg", flush=True)
    return dict(case=name, revision=revision, part=part, position=slot, count=v["N"], basis=basis, winding_C=temp,
                L_uH=v[slot]*1e6, DCR_mOhm=v["R"+slot]*1000, sense=v["side"], shunt_mOhm=v.get("Rsh",0)*1000,
                **stats)


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("BROWSER"), args=["--disable-gpu"])
        page = browser.new_page(viewport={"width": 1480, "height": 900})
        page.context.set_offline(True)
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror", lambda q: errors.append(q.stack[:400]))
        page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") else None)
        page.goto(app.as_uri())
        page.wait_for_function("UI.ready()")
        print("Standalone", page.evaluate("Studio.release"), flush=True)
        rows = [save_case(page, case) for case in cases]
        # Confirm that matched pairs share the parameters that should not move.
        a, b, c, d, e, f, g = rows
        assert a["L_uH"] == b["L_uH"] and b["DCR_mOhm"] > a["DCR_mOhm"]
        assert c["L_uH"] == d["L_uH"] == e["L_uH"] and c["DCR_mOhm"] == g["DCR_mOhm"]
        assert d["DCR_mOhm"] == e["DCR_mOhm"] and e["shunt_mOhm"] == 0
        assert c["shunt_mOhm"] == d["shunt_mOhm"] == g["shunt_mOhm"] == 2
        assert c["Se_mV_per_us"] == d["Se_mV_per_us"] == e["Se_mV_per_us"] == g["Se_mV_per_us"]
        assert f["position"] == "Lf"
        assert not errors, errors
        browser.close()
    with (out / "Studio_predictions.csv").open("w", newline="", encoding="ascii") as file:
        csv_out = csv.DictWriter(file, fieldnames=rows[0].keys())
        csv_out.writeheader()
        for row in rows:
            csv_out.writerow({k: f"{val:.10g}" if isinstance(val, float) else val for k, val in row.items()})


if __name__ == "__main__":
    run()
