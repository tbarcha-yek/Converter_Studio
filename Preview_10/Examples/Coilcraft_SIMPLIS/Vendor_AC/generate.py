"""Export embedded-IC divider checks from the D/E projects. Run after ../generate.py."""
import json
import math
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

if not __debug__:
    raise SystemExit("Run without -O so the export checks execute.")

here = Path(__file__).resolve().parent
app = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else here.parents[2] / "Source/Converter_Studio.html"
inputs = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else here.parent / "Runs"
out = Path(sys.argv[3]).resolve() if len(sys.argv) > 3 else here


def check_net(net, shunt):
    # Limit the node map and device lookups to the top level. Each IC defines its own OUT.
    lines = net.replace("\r", "").split("\n.subckt ", 1)[0].replace("\n+ ", " ").splitlines()
    rows = [s.split() for s in lines if s and not s.startswith("*")]
    nodes = {r[1]: r[2] for r in rows if r[0] == ".NODE_MAP"}
    dev = {r[0]: r[1:] for r in rows}
    assert dev["V_INJ"] == [nodes["FBT"], nodes["OUT"], "AC", "1", "0"]
    assert dev["R_TOP"][0] == nodes["FBT"] and dev["R_TOP"][1] == dev["R_BOT"][0]
    assert dev[".AC"] == ["DEC", "200", "100", "250000"] and ".POP" in dev
    assert dev["V_VG"][2:] == ["DC", "6"] and math.isclose(float(dev["R_RLOAD"][2]), .8008016032064128/60, rel_tol=1e-8)
    for i in range(1, 7):
        assert dev[f"X_U{i}"][-3:] == ["ISL73847" if i <= 2 else "ISL73041", "vars:", "STAT=0"]
    assert len([r for r in rows if r[0].startswith("R_S_IL")]) == 4
    assert len([r for r in rows if r[0].startswith("R_SEN_")]) == (4 if shunt else 0)
    assert len([r for r in rows if r[0].startswith("L_SEN_")]) == (4 if shunt else 0)
    for i in range(4):
        sw, load, isp = nodes[f"X{i}"], nodes["OUT"], nodes[f"ISP_{i}"]
        reader, coil, dcr = dev[f"V_S_IL{i}"], dev[f"L_IL{i}"], dev[f"R_S_IL{i}"]
        assert reader[0] == sw and reader[1] == coil[0] and coil[1] == dcr[0]
        assert float(coil[2]) == 300e-9 and float(dcr[2]) == 1.06e-3
        if shunt:
            rs, ls = dev[f"R_SEN_{i}"], dev[f"L_SEN_{i}"]
            assert rs[0] == dcr[1] and rs[1] == ls[0] and ls[1] == load
            assert float(rs[2]) == 2e-3 and float(ls[2]) == 0.2e-9
        else:
            assert dcr[1] == load
        rf, cf = dev[f"R_FIL_{i}"], dev[f"C_FIL_{i}"]
        assert rf[:2] == [dcr[1] if shunt else sw, isp] and cf[:2] == [isp, load]
        assert float(rf[2]) == (100 if shunt else 2800) and float(cf[2]) == (1e-9 if shunt else 100e-9)
        # Physical phases 1,2,3,4 map to electrical indices 0,2,1,3.
        controller = dev[f"X_U{1+i%2}"]
        assert controller[5 if i < 2 else 19] == isp and controller[7 if i < 2 else 17] == load
        assert dev[f"X_U{3+2*(i%2)+i//2}"][7] == sw


def export(page, name):
    e, wait = page.evaluate, page.wait_for_function
    origin = json.loads((inputs / name / (name + ".cstudio")).read_text(encoding="utf8"))
    assert e("q=>UI.loadProject(q,true)", origin)
    wait("UI.ready()")
    e("UI.chooseModel('chips')")
    wait("UI.ready()")
    plan = e("UI.injectionState()")
    assert plan["model"] == "chips" and plan["key"] == "Tdivider" and plan["matched"]
    assert plan["signed"] and plan["ratio"] == "−OUT/FBT"
    project = e("UI.snapshotProject()")
    for key in ("design", "at", "fitted", "revision"):
        assert project[key] == origin[key], key
    assert project["view"]["level"] == "chips" and project["view"]["cut"] == "Tdivider"
    prefix = out / (name + "_Renesas")
    path = prefix.with_suffix(".cstudio")
    path.write_text(json.dumps(project, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    assert e("q=>UI.loadProject(q,true)", json.loads(path.read_text(encoding="utf8")))
    wait("UI.ready()")
    assert e("UI.snapshotProject()") == project
    page.locator(".lab-tool[aria-label=SIMPLIS]").click()
    assert page.locator("#lab-compare-renesas").is_visible()
    assert page.locator('[aria-label="Current sensing"]').input_value() == "isen"
    pair = e("""()=>{
      const q=UI.sheet();
      return [q.K.text,q.text,Object.keys(q.K.chips),q.measured.map(m=>m.props.TEXT)];
    }""")
    net, drawing, models, ratios = pair
    assert sorted(models) == ["ISL73041", "ISL73847"]
    assert ratios == ["-COMP/FBT", "-OUT/FBT", "OUT/COMP"]
    check_net(net, name == "D_Shunt")
    written = []
    for ext, text in ((".net", net), (".sxsch", drawing)):
        for part in models:
            assert text.count(".subckt " + part + " ") == 1
        assert ".subckt ISL74420_CHIP " not in text and ".INCLUDE " not in text.upper()
        assert "R8 50 49 0.9" in text and "AE541PYA301MSZ" in text
        f = prefix.with_suffix(ext)
        f.write_bytes(text.encode("ascii"))
        written.append(f.read_bytes().decode("ascii"))
    # Compare the on-disk files, including the model bodies, with the app's native export.
    result = e("""([net,sch])=>{
      const k=UI.netlist(),p=PCM.sxsch,r=p.read(sch);
      Studio.checkInjection(k.plan,k,r);
      return [p.differs(net,sch,k.chips),r.faults,r.probes.map(m=>m.props.TEXT)];
    }""", written)
    assert result == [[], [], ratios], result
    # Save Studio's nominal prediction at the same signed divider probe, without V2 adjustments.
    page.locator(".ren-nominal input").set_checked(False)
    page.locator("#lab-compare-renesas").click()
    page.wait_for_selector("dialog.sx-tm")
    data = out / (name + "_Studio_Divider.csv")
    with page.expect_download() as download:
        page.get_by_role("button", name="Save Divider CSV", exact=True).click()
    download.value.save_as(data)
    rows = data.read_text(encoding="utf8").splitlines()
    tag = "Divider_OUT_FBT_chips_" + project["revision"]
    assert rows[0] == "Hz," + tag + "_dB," + tag + "_deg", rows[0]
    assert len(rows) > 660 and all(math.isfinite(float(x)) for row in rows[1:] for x in row.split(","))
    page.locator('[aria-label="SIMPLIS loop data"]').set_input_files(data)
    page.wait_for_selector('dialog.sx-tm button:has-text("Save differences"):enabled')
    assert not page.locator(".sx-deltas.error").count()
    print(name, project["revision"], models, ratios, page.locator(".sx-tm-read").first.inner_text()[:220], flush=True)
    page.keyboard.press("Escape")


def run():
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("BROWSER"), args=["--disable-gpu"])
        page = browser.new_page(viewport={"width": 1480, "height": 900})
        page.context.set_offline(True)
        page.set_default_timeout(45000)
        errors = []
        page.on("pageerror", lambda q: errors.append(q.stack[:400]))
        page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") else None)
        page.goto(app.as_uri())
        page.wait_for_function("UI.ready()")
        for name in ("D_Shunt", "E_Winding"):
            export(page, name)
        browser.close()
        assert not errors, errors


if __name__ == "__main__":
    run()
