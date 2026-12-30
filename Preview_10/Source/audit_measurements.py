"""Run from Source with a built Converter_Studio.html, Playwright and Chromium.
This offline audit exercises Studio predictions and synthetic trace uploads only.
Set CS_CAPTURE to an existing directory to keep the example, sweeps and screenshots.
"""
import csv
import io
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("BROWSER") or None, args=["--disable-gpu"])
    t = b.new_page(viewport={"width": 1440, "height": 930}, accept_downloads=True)
    t.context.set_offline(True)
    t.set_default_timeout(40000)
    issues = []
    t.on("pageerror", lambda e: issues.append(e.stack))
    t.on("request", lambda r: issues.append(r.url[:100]) if r.url.startswith("http") else None)
    t.goto(Path("Converter_Studio.html").resolve().as_uri())
    L, ev = t.locator, t.evaluate
    folder = os.getenv("CS_CAPTURE")

    def keep(name, data):
        if folder:
            (Path(folder) / name).write_bytes(data)

    def button(name):
        return t.get_by_role("button", name=name, exact=True)

    def save(name):
        with t.expect_download() as task:
            button(name).click()
        return task.value.path().read_bytes()

    def ready():
        t.wait_for_function("UI.ready() && !UI.X.error")

    def compare():
        ready()
        L(".lab-tool[aria-label=SIMPLIS]").click()
        L(".port-match").click()
        L(".sx-tm-read").wait_for()

    def example(number):
        return json.loads(next(Path("examples").glob(number + "*.cstudio")).read_bytes())

    def upload(data, pop=False):
        target = 'input[aria-label="POP summary CSV"]' if pop else "#sx-import"
        L(target).set_input_files(dict(name="test.csv", mimeType="text/csv", buffer=data))
        if pop:
            t.wait_for_function("!document.querySelector('.pop-message').textContent.startsWith('Reading')")
            return L(".pop-message").text_content()
        t.wait_for_function("!!document.querySelector('.sx-deltas').textContent")
        return L(".sx-deltas").text_content()

    def csv_bytes(rows):
        stream = io.StringIO()
        csv.writer(stream).writerows(rows)
        return stream.getvalue().encode()

    ready()
    q = example("06")
    q["design"]["own"].update(Lf=.82e-6, Cf=82e-6, Cd=1e-12, fb="first", RLf=.0005, Rc=.00025, Rcf=.0004)
    q["at"]["Io"] = .5
    q["view"]["cut"] = "Tm"
    q["view"]["sim"].update(plane="command", phase="studio")
    ev("q=>UI.open(q.design,'workbench',q.at,{...q.view,base:q.baseline})", q)
    t.wait_for_function("UI.ready() && !UI.X.error && UI.W.tm?.x===UI.X")
    assert "3.98" in L(".cs-bode-scope").first.text_content()
    project = ev("UI.snapshotProject()")
    keep("06_Ringing.cstudio", json.dumps(project, indent=2).encode())
    assert ev("p=>UI.loadProject(p,true)", project)
    compare()
    assert "3.98°" in L(".sx-tm-read").inner_text()
    assert "no samples" in L("dialog .sx-warning").inner_text()
    assert "500 or higher" in L("dialog .sx-warning").inner_text()
    assert L(".sx-focus button").count() == 4
    assert "110.68" in L(".sx-focus").inner_text()
    L(".sx-focus button").nth(3).click()
    assert "Nearest samples" in L(".sx-cursor").text_content()
    assert "±5%" in L(".sx-focus").text_content()
    if folder:
        L("dialog.sx-tm").screenshot(path=str(Path(folder) / "06_Resonance.png"))
    saved = save("Save Tm CSV")
    keep("06_Signed_A.csv", saved)
    rows = list(csv.reader(saved.decode().splitlines()))
    data = [list(map(float, row)) for row in rows[1:]]
    assert max(g for f, g, ph in data if 21091 < f < 21623) > 4.3
    for fc in [4117.1602, 21091.3499, 21622.9215]:
        assert any(abs(f-fc)<.02 and abs(g)<1e-5 for f, g, ph in data)
    assert "withheld" not in upload(saved)
    assert "3.98°" in L(".sx-readback").inner_text()
    sparse = csv_bytes([["Hz", "dB", "deg"]] + [r for r in data if not (20900 < r[0] < 21700)])
    assert "More sweep points needed" in upload(sparse)
    assert not L(".sx-readback").text_content()
    assert button("Save differences").is_enabled()
    button("Full sweep").click()
    button("Pin Studio trace").click()
    assert L(".sx-snap-key").is_visible()
    t.keyboard.press("Escape")
    compare()
    button("Overlay snapshot").click()
    assert L(".sx-snap-key").is_visible()
    button("Discard snapshot").click()
    for width in [360, 768, 1366]:
        t.set_viewport_size({"width": width, "height": 900})
        t.wait_for_timeout(100)
        assert L(".sx-tm").evaluate("n=>n.scrollWidth<=n.clientWidth+1"), width
    t.keyboard.press("Escape")
    print("PASS 06 variant, 3 analytical roots, 3.98° clearance, resolved CSV, sparse import, zoom, pinned trace, mobile width")
    density = L('[aria-label="AC points per decade"]')
    assert density.input_value() == "50"
    density.select_option("500")
    dense = ev("UI.snapshotProject()")
    assert dense["view"]["sim"]["density"] == "500"
    assert ev("x=>UI.loadProject(x,true)", dense)
    ready()
    L(".lab-tool[aria-label=SIMPLIS]").click()
    assert density.input_value() == "500"
    net = ev("UI.netlist().text")
    assert ".AC DEC 500 10 25000" in net
    sheet = save("Save .sxsch")
    assert b".ac DEC 500 10 25000" in sheet
    L(".port-match").click()
    assert "500 points/decade" in L(".sx-context").inner_text()
    assert "no samples" not in L("dialog .sx-warning").text_content()
    assert sheet == save("Save comparison .sxsch")
    assert "3.98°" in L(".sx-tm-read").inner_text()
    keep("06_Ringing_500.cstudio", json.dumps(dense, indent=2).encode())
    keep("06_Ringing_500.net", net.encode())
    keep("06_Ringing_500.sxsch", sheet)
    keep("06_Ringing_500_prediction.csv", save("Save Tm CSV"))
    t.keyboard.press("Escape")
    print("PASS 06 warning at 50, retained 500 points/decade, same main and comparison AC schematic, matching netlist")

    assert ev("p=>UI.loadProject(p,true)", example("08"))
    ready()
    L(".lab-tool[aria-label=SIMPLIS]").click()
    L('[aria-label="Loop phase"]').select_option('raw')
    L(".port-match").click()
    signed = save("Save Divider CSV")
    rows = list(csv.reader(signed.decode().splitlines()))
    raw = csv_bytes([["Hz", "dB", "deg"]] + [[f, g, float(p)+180] for f, g, p in rows[1:]])
    phase = L('[aria-label="Imported phase convention"]')
    upload(raw)
    before = L(".sx-readback").inner_text()
    assert "63.06°" in before
    upload(signed.replace(b",", b";"))
    assert phase.input_value() == "studio" and phase.is_disabled()
    upload(raw)
    assert phase.input_value() == "raw" and phase.is_enabled()
    assert L(".sx-readback").inner_text() == before
    phase.select_option("studio")
    assert "withheld" in L(".sx-deltas").inner_text() and not L(".sx-readback").text_content()
    assert button("Save differences").is_disabled()
    phase.select_option("raw")
    original = rows[0][2].split("_")[-2].encode()
    for bad in [signed.replace(original+b"_deg", b"DEADBEEF_deg"),
                signed.replace(original, b"DEADBEEF").replace(b",", b";"),
                raw.replace(b"Hz,dB,deg", b"Hz,OUT/FBT_dB,VCA/VC_deg"),
                raw.replace(b"Hz,dB,deg", b"Hz,-V(FBT)/V(OUT)_dB,-V(FBT)/V(OUT)_deg"),
                raw.replace(b"Hz,dB,deg", b"frequency_kHz,phase_deg,gain_dB"),
                raw.replace(b"Hz,dB,deg", b"Hz,gain_dB,phase_rad")]:
        message = upload(bad)
        assert button("Save differences").is_disabled() and not L(".sx-readback").text_content(), message
    khz = csv_bytes([["Frequency (kHz)", "OUT/FBT_dB", "OUT/FBT_deg"]] +
                    [[float(f)/1000, g, float(p)+180] for f, g, p in rows[1:]])
    upload(khz)
    assert L(".sx-readback").inner_text() == before
    print("PASS raw → signed → raw, sign conflict, mixed tags, tap, inversion, wrong columns, units and ordered kHz inputs")

    L(".pop-check>summary").click()
    assert "il2_A ← V_S_IL2" in L(".pop-map").text_content()
    assert "il3_A ← V_S_IL1" in L(".pop-map").text_content()
    v2 = L("dialog .sx-est input")
    tolerance = L('select[aria-label^="Allowed relative"]')
    v2.check()
    tolerance.select_option("0.5")
    L("[data-pop-id=ri] input").fill("15.6")
    L("[data-pop-id=vin] input").fill("6.06")
    check = save("Save POP check")
    v2.uncheck()
    tolerance.select_option("2")
    button("Clear").click()
    assert "Restored V2" in upload(check, True)
    assert v2.is_checked() and tolerance.input_value() == "0.5"
    assert L("[data-pop-id=ri]").get_attribute("data-result") == "near"
    assert L("[data-pop-id=vin]").get_attribute("data-result") == "far"
    assert "unchanged" in upload(check.replace(b"tolerance,%,,0.5", b"tolerance,%,,0.3"), True)
    assert save("Save POP check") == check
    assert not issues, issues
    print("PASS POP criteria round-trip and physical phase mapping. No browser errors or network requests.")
    b.close()
