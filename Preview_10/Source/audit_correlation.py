"""Exercise the standalone operating-point checker. Inputs are synthetic, never SIMPLIS results."""
from pathlib import Path
import csv, io, json, math, os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('BROWSER') or None,args=['--disable-gpu'])
    t=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    t.context.set_offline(True)
    errors=[]
    t.on('pageerror',lambda e:errors.append(e.stack[:300]))
    t.on("console",lambda m:errors.append(m.text[:150]) if m.type=="error" else None)
    t.on("request",lambda r:errors.append(r.url[:120]) if r.url.startswith('http') else None)
    t.goto(Path("Converter_Studio.html").resolve().as_uri())
    L=t.locator
    button=lambda s:t.get_by_role("button",name=s,exact=True)
    def ready():t.wait_for_function("UI.ready()&&!UI.X.error")
    def load(n):
        d=json.loads(next(Path("examples").glob(n+"*.cstudio")).read_text())
        t.evaluate("x=>UI.loadProject(x,true)",d)
        ready()
        L(".lab-tool[aria-label=SIMPLIS]").click()
        L(".port-match").click()
        L(".pop-check>summary").click()
    def save(label):
        with t.expect_download() as f:button(label).click()
        return f.value.path().read_bytes()
    def upload(payload,raw=False):
        key="Steady cycle CSV" if raw else "POP summary CSV"
        L('input[aria-label="'+key+'"]').set_input_files(dict(name="sample.csv",mimeType="text/csv",buffer=payload))
        t.wait_for_function("!document.querySelector('.pop-message').textContent.startsWith('Reading')")
    def row(name):return L("[data-pop-id="+name+"]")
    def ref(name):return float(row(name).locator("span").nth(1).inner_text())
    def value(name):return row(name).locator("input,select").input_value()
    def result(name):return row(name).get_attribute("data-result")
    def report():return L(".pop-summary").text_content()
    def message():return L(".pop-message").text_content()
    ready()
    print("Offline Chromium",browser.version,"· synthetic observations only")
    load("08")
    baseline=t.evaluate("[UI.projectRevision(),UI.X.D,UI.X.fx,UI.X.gm,UI.X.pm]")
    assert "Unchecked" in report() and button("Save POP check").is_disabled()
    template=save("POP template")
    expected={"vin":6,"vout":.8008016,"iout":60,"duty":14.096693,"vc":1.472694,"i1":15,
              "pp1":4.40325,"fs":500,"ri":16,"se":58.36507,"td":49}
    for k,x in expected.items():
        assert math.isclose(ref(k),x,rel_tol=.00015),(k,ref(k),x)
    assert b"injection,id,B_OUT_FBT_signed" in template
    assert b"circuit,id,chips" in template
    assert L(".pop-check").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    print("PASS Four-phase nominal, mean VC + controller pedestal, duty, phase current and ripple")
    # Populate the exact downloaded template as an external user might.
    rows=list(csv.reader(io.StringIO(template.decode())))
    for parts in rows[1:]:
        if parts[0] not in ("reference","tolerance") and parts[1]!="id":
            assert not parts[2]
            parts[2]=parts[3]
    out=io.StringIO()
    csv.writer(out).writerows(rows)
    full=out.getvalue().encode()
    upload(full)
    assert "Template identity checked" in message(),message()
    assert "20 within limits" in report() and "unchecked" not in report(),report()
    row("i2").locator("input").fill("16.5")
    assert result("i2")=="far" and "10%" in row("i2").inner_text()
    assert "1.5 A" in L(".pop-share").text_content()
    L('[aria-label="Allowed relative difference in percent"]').select_option("10")
    assert result("i2")=="near"
    L('[aria-label="Allowed relative difference in percent"]').select_option("2")
    row("load").locator("select").select_option("Current")
    assert result("load")=="far" and "2 differ" in report()
    row("pop").locator("select").select_option("Failed")
    assert "POP failed" in report()
    row("duty").locator("input").fill("110")
    assert result("duty")=="invalid" and button("Save POP check").is_disabled()
    row("duty").locator("input").fill("14")
    saved=save("Save POP check")
    button("Clear").click()
    assert "Unchecked" in report()
    upload(saved)
    assert value("duty")=="14" and value("i2")=="16.5"
    assert value("pop")=="Failed"
    print("PASS Typed and CSV observations, relative tolerance, invalid duty, unbalanced phases, load type, failed POP")
    for before,after in [(b"revision,id,r",b"revision,id,rF"),(b"B_OUT_FBT_signed",b"A_VCA_VC_signed"),
                         (b"circuit,id,chips",b"circuit,id,model"),(b"vin,V,",b"vin,mV,"),
                         (b"vin,V,",b"vin,V,NaN"),(b"vin,V,",b"vin,V,=1+")]:
        assert before in full
        upload(full.replace(before,after))
        assert "unchanged" in message() and value("i2")=="16.5",message()
    upload(template)
    assert "No observations" in message() and value("i2")=="16.5"
    print("PASS Wrong circuit, tap, revision and units, malformed numbers and unfilled templates rejected atomically")
    L("summary").filter(has_text="Import steady-state time samples").click()
    samples=b"time_s,vin_V,vout_V,il1_A,comp_V\n0,6,.79,13,1.4\n5e-7,6,.81,17,1.5\n5e-7,6,.81,17,1.5\n2e-6,6,.81,13,1.4\n"
    upload(samples,True)
    assert "Confirm the circuit" in message()
    for k,x in {"vin":6,"vout":.8075,"i1":15,"pp1":4,"fs":500,"vc":1.45}.items():
        assert math.isclose(float(value(k)),x)
    assert value("i2")==value("pop")==""
    upload(samples.replace(b"5e-7",b"3e-6"),True)
    assert "must increase" in message() and value("fs")=="500"
    upload(samples.replace(b"time_s",b"time_us"),True)
    assert "time_s" in message()
    print("PASS Nonuniform time integration, repeated timestamps at edges, missing channel clearing, sample headers and monotonicity")
    # Verify that changing analytical assumptions cannot change the circuit or the observations.
    L("dialog .sx-est input").check()
    assert math.isclose(ref("ri"),15.6) and math.isclose(ref("se"),47.14939,rel_tol=1e-5)
    assert value("i1")=="15" and value("vc")=="1.45"
    L("summary").filter(has_text="Isolate V2").click()
    button("Calculate four cases").click()
    L(".pop-trials tbody").wait_for()
    data=L(".pop-trials tbody tr").all_text_contents()
    assert len(data)==4
    for k,(fc,pm,gm) in enumerate([(59.515,63.06,16.475),(60.781,62.42,16.331),(60.145,64.22,15.889),(61.466,63.61,15.735)]):
        actual=[float(x) for x in L(".pop-trials tbody tr").nth(k).locator("td").all_text_contents()[3:]]
        assert all(abs(x-y)<.005 for x,y in zip(actual,[fc,pm,gm])),actual
    assert baseline==t.evaluate("[UI.projectRevision(),UI.X.D,UI.X.fx,UI.X.gm,UI.X.pm]")
    print("PASS Four-case divider sensitivity. Reference, gain, ramp and both match prior analytical checks")
    t.set_viewport_size({"width":390,"height":850})
    assert L(".pop-check").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    t.set_viewport_size({"width":1440,"height":900})
    t.keyboard.press("Escape")
    L(".port-match").click()
    L(".pop-check>summary").click()
    assert value("i1")=="15" and value("vc")=="1.45"
    t.keyboard.press("Escape")
    load("05")
    assert "Unchecked" in report()
    assert ref("fs")==200
    L("summary").filter(has_text="Import steady-state time samples").click()
    upload(b"time_s,vout_V\n0,5\n5e-6,5\n1e-5,5\n",True)
    assert float(value("fs"))==200
    print("PASS No mobile overflow, scoped session retention, alternating clock factor of two")
    t.keyboard.press("Escape")
    # Test reference extraction across the shipped design matrix, including DCM.
    counts=t.evaluate("""()=>{
      const seen=new Set(); let total=0,dcm=0;
      for(const d of PCM.EXAMPLES){
        const v=PCM.values(d).v,pt={Vg:v.Vg1,Io:v.Io};
        const x=PCM.simplis.spec(d.kind,v,pt,{level:"model"});
        const fields=StudioPop.targets(x,PCM.period(x.conv,x.e,x.opt.cpl),0);
        if(fields.length<12||new Set(fields.map(f=>f.id)).size!==fields.length)throw Error(d.id);
        if(fields.some(f=>f.target==="DCM"))dcm++;
        seen.add(d.kind);total++;
      }
      return [total,seen.size,dcm]
    }""")
    assert counts[0]>=20 and counts[2]>=1,counts
    print("PASS",*counts,"recipes, topology keys, DCM cases")
    assert not errors,errors
    print("PASS Offline. No native SIMPLIS run.")
    browser.close()
