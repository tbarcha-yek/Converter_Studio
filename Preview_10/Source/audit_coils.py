"""Exercise the offline inductor catalog, model inputs and project lifecycle.

Run in Source with Python Playwright and Chromium. Override BROWSER to use a
local executable. Checking the fit of a part is independent of qualifying
that part for the circuit's current, ripple and temperature.
"""
from copy import deepcopy
import json
from math import isclose
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


catalog = json.loads(Path("catalog/coilcraft.json").read_text(encoding="utf-8"))
parts = {p["id"]: p for s in catalog["series"] for p in s["parts"]}
assert len(parts) == 56
main = "AE526PGA333MSZ"
second = "AE541PYA102MSZ"


def expected(part, basis, temp):
    row = parts[part]
    mOhm = row["dcrTyp_mOhm" if basis == "typ" else "dcrMax_mOhm"]
    return row["uH"] / 1e6, mOhm * (1 + 0.00385 * (temp - 25)) / 1e3


def close(actual, want, tag=""):
    assert actual is not None and isclose(actual, want, rel_tol=2e-14), (tag, actual, want)


def load(n):
    project = json.loads(next(Path("examples").glob(f"{n:02}*.cstudio")).read_text(encoding="utf-8"))
    assert run("x=>UI.loadProject(x,true)", project)
    wait("UI.ready()")


def select(slot, part, basis="typ", temp=25):
    assert run("args=>UI.coilSelect(...args)", [slot, part, basis, temp])
    return {"id": part, "basis": basis, "temp": temp}


def snapshot():
    return run("UI.snapshotProject()")


def check_fits(wanted):
    project = snapshot()
    design = project["design"]
    assert design["extra"].get("coils", {}) == wanted, (design["extra"], wanted)
    for slot, fit in wanted.items():
        L, R = expected(fit["id"], fit["basis"], fit["temp"])
        key = "RLf" if slot == "Lf" else "Rwi" if project["fitted"]["side"] == "winding" else "RL"
        for fields in (design["own"], project["fitted"]):
            close(fields[slot], L, fit)
            close(fields[key], R, fit)
        if slot == "L":
            assert ("RL" if key == "Rwi" else "Rwi") not in design["own"]
    return project


def check_catalog():
    assert run("JSON.parse(document.getElementById('c10-catalog').textContent)") == catalog
    load(6)
    # Read the model synchronously after each fit, before async curve rendering.
    # The four combinations for each MPN also exercise independent assignments.
    for series in catalog["series"]:
        ids = [p["id"] for p in series["parts"]]
        rows = run("""ids => {
          const out=[];
          for(const id of ids)for(const basis of ['typ','max'])for(const slot of ['L','Lf']){
            const ok=UI.coilSelect(slot,id,basis);
            const d=UI.S.design,v=UI.R.v,c=UI.R.op?.c,k='R'+slot;
            const fit=d.extra.coils?.[slot];
            const values=[d.own,v,c].map(a=>[a?.[slot],a?.[k]]);
            out.push({ok,slot,id,basis,fit,values,bad:UI.readDesign(d).bad});
          }
          return out;
        }""", ids)
        assert len(rows) == len(ids)*4
        for row in rows:
            part, basis = row["id"], row["basis"]
            assert row["ok"] and row["bad"] == [], row
            assert row["fit"] == {"id": part, "basis": basis, "temp": 25}, row
            L, R = expected(part, basis, 25)
            for l, r in row["values"]:
                close(l, L, row)
                close(r, R, row)
        lo, hi = series["ambientMin_C"], series["maxPart_C"]
        for temp in [lo - 1, lo, hi, hi + 1]:
            values = run("""([ids,temp])=>ids.map(id=>
              Studio.coilData({id,basis:'max',temp})?.R??null)""", [ids, temp])
            for part, value in zip(ids, values):
                if lo <= temp <= hi:
                    close(value, expected(part, "max", temp)[1], part)
                else:
                    assert value is None, (part, temp)
        print("PASS", series["id"], len(ids), "MPNs, both slots, typ/max DCR, fitted and model values, temperature bounds")


def check_persistence():
    load(6)
    start = snapshot()
    fit_l = select("L", main, "max", 75)
    one = check_fits({"L": fit_l})
    fit_f = select("Lf", second, "typ", -25)
    both = {"L": fit_l, "Lf": fit_f}
    wait("UI.ready()")
    saved = check_fits(both)
    close(saved["fitted"]["RL"], 0.08287875)
    close(saved["fitted"]["RLf"], 0.002059125)
    assert len({p["revision"] for p in (start, one, saved)}) == 3
    for back, want in [(True, one), (True, start), (False, one), (False, saved)]:
        run("back=>UI.undo(back)", back)
        assert snapshot()["design"] == want["design"]
    wait("UI.ready()")
    run("UI.persistProject()")
    page.reload()
    wait("UI.ready()")
    assert check_fits(both)["revision"] == saved["revision"]
    with page.expect_download() as dl:
        run("UI.saveProject()")
    exported = json.loads(dl.value.path().read_text(encoding="utf-8"))
    assert exported["design"] == saved["design"]
    load(1)
    assert run("x=>UI.loadProject(x,true)", exported)
    wait("UI.ready()")
    assert check_fits(both)["revision"] == saved["revision"]
    print("PASS independent L and Lf, copper at +75 and -25 degC, undo/redo, browser recovery, downloaded project reload")

    for key, remaining in [("L", "Lf"), ("RL", "Lf"), ("Lf", "L"), ("RLf", "L")]:
        run("key=>UI.set(key,UI.R.v[key]*1.05)", key)
        check_fits({remaining: both[remaining]})
        run("UI.undo(true)")
        check_fits(both)
    run("UI.set('two',false)")
    check_fits({"L": fit_l})
    assert not run("id=>UI.coilSelect('Lf',id)", second)
    run("UI.undo(true)")
    run("UI.coilDetach('L')")
    check_fits({"Lf": fit_f})
    run("UI.coilDetach('Lf')")
    end = check_fits({})["design"]
    assert "coils" not in end["extra"] and end["own"] == saved["design"]["own"]
    print("PASS numeric overrides, second filter disabled, explicit detach keeps L/DCR")
    return saved


def check_sense():
    load(6)
    run("UI.fix()")
    run("UI.set('side','inductor');UI.set('Rsh',0.002)")
    both = {"L": select("L", main), "Lf": select("Lf", second)}
    check_fits(both)
    close(run("UI.R.op.c.Rseries"), .0631 + .002)
    run("UI.set('side','winding')")
    check_fits(both)
    close(run("UI.R.op.c.Rseries"), .0631)
    both["L"] = select("L", "AE611PYA103MSZ")
    held = check_fits(both)
    assert {"L", "Rwi", "Lf", "RLf"} <= set(held["design"]["fixed"]["mine"])
    assert run("x=>UI.loadProject(x,true)", held)
    check_fits(both)
    close(run("UI.R.op.c.shunt.Rs"), .0134)
    close(run("UI.R.op.c.shunt.Ls"), 10e-6)
    close(run("UI.R.op.c.shunt.lead"), 10e-6 / .0134)
    run("UI.set('Rwi',0.015)")
    check_fits({"Lf": both["Lf"]})
    run("UI.undo(true);UI.set('side','inductor');UI.unfix()")
    assert "fixed" not in check_fits(both)["design"]
    close(run("UI.R.op.c.Rseries"), .0134 + .002)
    print("PASS held and released values, inline shunt, switching to and from winding sensing, L/DCR time constant")

    for n, phases, part, shunt in [(2, 2, "AE611PYA682MSZ", .020), (8, 4, "AE613PMM321MSZ", .002)]:
        load(n)
        fit = select("L", part, "max", 75)
        wait("UI.ready()")
        project = check_fits({"L": fit})
        assert project["design"]["lib"]["controller"] == "ISL73847SEH"
        assert project["fitted"]["N"] == phases
        close(run("UI.R.op.c.Rsense"), shunt)
        close(run("UI.R.op.c.Rseries"), expected(part, "max", 75)[1] + shunt)
        assert run("x=>UI.loadProject(x,true)", project)
        wait("UI.ready()")
        check_fits({"L": fit})
        print("PASS ISL73847SEH", phases, "phases,", part, "per-phase DCR plus shunt, valid saved fit")


def check_rejections(saved):
    load(1)
    run("UI.set('RL',.005)")
    before = snapshot()
    history = run("UI.past.length")
    for args in [["Lf", main], ["Lm", main], ["L", "unknown"], ["L", main, "bad"],
                 ["L", main, "typ", "25"], ["L", main, "max", 500]]:
        assert not run("args=>UI.coilSelect(...args)", args), args
    assert not run("id=>UI.coilSelect('L',id,'typ',NaN)", main)

    bad = []
    for field, value in [("id", "unknown"), ("temp", 156), ("temp", -56), ("temp", "75"),
                         ("basis", "average"), ("bogus", 0), ("basis", "typ"), ("temp", 25)]:
        d = deepcopy(saved["design"])
        d["extra"]["coils"]["L"][field] = value
        bad.append(d)
    for value in [None, [], {"L": None}, {"Lf": {}}, {"L": {"id": main}}, {"Lm": {"id": main}}]:
        d = deepcopy(saved["design"])
        d["extra"]["coils"] = value
        bad.append(d)
    for key, value in [("L", 12e-6), ("RL", .01), ("Lf", 2e-6), ("RLf", .01), ("Rwi", .02), ("two", False)]:
        d = deepcopy(saved["design"])
        d["own"][key] = value
        bad.append(d)
    for d in bad:
        # Legacy format may offer corrected numeric inputs. Format 2 rejects
        # unsupported metadata in either half without replacing the open file.
        legacy = run("d=>UI.readDesign(d)", d)
        assert legacy["bad"] and legacy["design"]["own"] == d["own"], d
        for key in ("design", "baseline"):
            assert not run("x=>UI.loadProject(x,true)", {**saved, key: d}), (key, d)
    assert snapshot()["design"] == before["design"] and run("UI.past.length") == history
    print("PASS invalid API arguments and", len(bad)*2, "bad design/baseline imports rejected, numeric legacy fallback, history preserved")


def check_topologies():
    for kind in run("Object.keys(PCM.KIND)"):
        run("kind=>UI.open(UI.fresh(kind))", kind)
        if kind.startswith("fly"):
            assert not run("id=>UI.coilSelect('L',id)", main)
            fake = snapshot()
            fake["design"]["own"].update(L=33e-6, RL=.0631)
            fake["design"]["extra"]["coils"] = {"L": {"id": main, "basis": "typ", "temp": 25}}
            assert not run("x=>UI.loadProject(x,true)", fake), kind
        else:
            check_fits({"L": select("L", "AE611PYA682MSZ")})
        run("UI.set('two',true)")
        if kind != "flybuck":
            select("Lf", second)
            close(run("UI.R.v.RLf"), .00255)
            assert not run("UI.readDesign(UI.S.design).bad")
        else:
            assert not run("id=>UI.coilSelect('Lf',id)", second)
            fake = snapshot()
            fake["design"]["own"].update(two=True, Lf=1e-6, RLf=.00255)
            fake["design"]["extra"]["coils"] = {"Lf": {"id": second, "basis": "typ", "temp": 25}}
            assert not run("x=>UI.loadProject(x,true)", fake), kind
    print("PASS topology coverage, no transformer primary substitutions, secondary LC allowed where supported")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("BROWSER"), args=["--disable-gpu"])
    context = browser.new_context(viewport={"width": 1440, "height": 930}, offline=True)
    context.set_default_timeout(60000)
    errors = []
    page = context.new_page()
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text[:200]) if msg.type == "error" else None)
    page.on("request", lambda req: errors.append(req.url[:100]) if req.url.startswith("http") else None)
    page.goto(Path("Converter_Studio.html").resolve().as_uri())
    run, wait = page.evaluate, page.wait_for_function
    check_catalog()
    saved = check_persistence()
    check_sense()
    check_rejections(saved)
    check_topologies()
    assert not errors, errors[:3]
    print("PASS standalone file, no network requests, page errors or console errors")
    browser.close()
