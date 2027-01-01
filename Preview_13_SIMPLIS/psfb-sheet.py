"""Offline structural test for B_PSFB_22V. Run python Preview_13_SIMPLIS/psfb-sheet.py.

Compares the generated SIMPLIS schematic with the 13.2 electrical reference.
Optional argument is the path to another B_PSFB_22V fixture directory.
Uses Python 3 standard library only. Does not execute the simulator.
"""
import csv
import hashlib
import json
import re
import sys
from decimal import Decimal
from pathlib import Path

CASE = "B_PSFB_22V"
DECK_SHA256 = "46106cf141efe66d72058e028f41932876205a3761d9b6960ffe6a9c1554f71a"
if not __debug__:
    raise RuntimeError("Run with Python assertions enabled")


def attributes(line):
    result = {}
    for key, value in re.findall(r'([^\s=]+)=("(?:[^"\\]|\\.)*"|[^\s]+)', line):
        assert key not in result, key
        if value.startswith('"'):
            value = value[1:-1].replace(r'\n', '\n').replace(r'\"', '"')
        result[key] = value
    return result


def blocks(sheet, kind):
    records = re.findall(rf'^\.{kind}\n(.*?)^\.End{kind}\n', sheet, re.M | re.S)
    assert len(records) == sheet.count(f".{kind}\n") == sheet.count(f".End{kind}\n")
    for record in records:
        lines = record.splitlines()
        props, pins = {}, {}
        for line in lines[1:]:
            if line.startswith("Property "):
                item = attributes(line)
                assert item["name"] not in props
                props[item["name"]] = item["value"]
            if line.startswith("Pin "):
                item = attributes(line)
                order = int(item["order"])
                assert order not in pins
                pins[order] = (item["name"], int(item["x"]), int(item["y"]))
        yield attributes(lines[0]), props, [pins[i+1] for i in range(len(pins))]


def schematic(sheet):
    # Electrical equivalence classes of endpoints, ground symbols and net flags.
    parent = {}

    def root(p):
        if parent.setdefault(p, p) != p:
            parent[p] = root(parent[p])
        return parent[p]

    def join(p, q):
        parent[root(q)] = root(p)

    wires = re.findall(r'^Wire (.+)\n\.Wire\nAttributes (.+)\n', sheet, re.M)
    assert len(wires) == sheet.count(".Wire\n") == 289
    for first, second in wires:
        assert first.strip() == second.strip()
        item = attributes(first)
        a, b = [(int(item["x"+i]), int(item["y"+i])) for i in ("1", "2")]
        assert a != b and (a[0] == b[0] or a[1] == b[1]), (a, b)
        join(a, b)

    symbols, devices, labels = {}, {}, set()
    for obj, props, pins in blocks(sheet, "Symbol"):
        assert obj["name"] not in symbols
        symbols[obj["name"]] = (props, pins)
    for obj, props, _ in blocks(sheet, "Instance"):
        assert obj["orient"] == "N0"
        sym = obj["name"]
        defaults, pins = symbols[sym]
        props = {**defaults, **props}
        points = [(int(obj["x"])+x, int(obj["y"])+y) for _, x, y in pins]
        if sym in ("cs_gnd", "cs_net_r", "cs_net_l"):
            label = "0" if sym == "cs_gnd" else props["VALUE"]
            assert len(points) == 1 and label
            join(points[0], label)
            labels.add(label)
        else:
            name = props["REF"]
            assert name and name not in devices
            devices[name] = (sym, props, [pin for pin, _, _ in pins], points)
    assert (len(symbols), len(devices), len(labels)) == (30, 88, 35)
    return devices, {name: root(name) for name in labels}, root, set(map(root, parent))


def power_device(ref, props, pins, row, models):
    # Check that the subcircuit exposes the actual device terminals and maps
    # them to the same primitive, control reference, model and initial state.
    switch = ref.startswith("S_")
    assert props["MODEL"] == "X" and props["SIMULATOR"] == "SIMPLIS", ref
    assert pins == (["P", "N", "C"] if switch else ["P", "N"]), ref
    template = props["SIMPLIS_TEMPLATE"].replace("%REF%", ref)
    lines = [line.split() for line in template.splitlines() if line.strip()]
    sub = "CS_" + ref
    # Expand the call, then bind all local terminals positionally. Only
    # the switch has an implicit fourth connection to the parent ground.
    ports = pins + (["CREF"] if switch else [])
    assert lines[0][:2] == ["<ref>", "<nodelist>"] and lines[0][-1] == sub, ref
    assert lines[1][:2] == [".subckt", sub], ref
    external = row[:len(pins)] + lines[0][2:-1]
    ids = lines[1][2:]
    assert len(external) == len(ids) == len(set(ids)) == len(ports), ref
    assert "0" not in ids and all(i.isdigit() for i in ids), ref
    assert lines[2:-3] == [[".node_map", pin, i] for pin, i in zip(ports, ids)], ref
    assert lines[-3][0] == ("S1" if switch else "!R1") and lines[-3][-1] == "%VALUE%", ref
    primitive = lines[-3][1:-1]
    bindings = dict(zip(ids,external))
    assert all(i in bindings for i in primitive), f"{ref} uses an undeclared local terminal (1062)"
    assert primitive == ids and [bindings[i] for i in primitive] == row[:-2], ref
    if switch:
        assert lines[0][2:-1] == ["0"] and bindings[primitive[3]] == "0", ref
    assert lines[-2] == [".MODEL", "%DEVICE_MODEL%"], ref
    assert lines[-1] == [".ends", sub], ref
    assert props["VALUE"].split() == row[-2:], ref
    assert props["DEVICE_MODEL"].split() == models[row[-2]][1:], ref
    return row[:len(pins)]


def magnitude(value):
    scale = {"p": -12, "n": -9, "u": -6, "m": -3, "k": 3}
    return Decimal(value[:-1]).scaleb(scale[value[-1]]) if value[-1] in scale else Decimal(value)


def check(sheet, deck, components):
    assert hashlib.sha256(deck.encode()).hexdigest() == DECK_SHA256, "Changed reference netlist"
    devices, flags, root, roots = schematic(sheet)
    node = dict(re.findall(r'^\.NODE_MAP (\S+) (\d+)', deck, re.M))
    node["0"] = "0"
    names, groups = {}, {}

    def assign(point, net, ref):
        group = root(point)
        assert names.setdefault(group, net) == net, ("short", ref, point, net)
        assert groups.setdefault(net, group) == group, ("open", ref, point, net)

    for label, group in flags.items():
        assign(group, node[label], label)
    cards = [line.split() for line in deck.splitlines() if line and not line.startswith(("*", "+"))]
    models = {row[1]: row for row in cards if row[0] == ".MODEL"}
    parts = {row[0]: row[1:] for row in cards if not row[0].startswith(".")}
    checked, wrappers, pin_count = set(), set(), 0
    for ref, row in parts.items():
        if ref in ("V_S_QB", "V_S_QD"):
            continue  # These are inside the F_CS sensors on the drawing.
        if ref.startswith("!R_"):
            name = "PWL_" + ref[3:]
        else:
            name = ref.lstrip("!").replace("T$", "")
        sym, props, pins, points = devices[name]
        template = props["SIMPLIS_TEMPLATE"]
        if ref.startswith(("S_", "!R_")):
            nets = power_device(name, props, pins, row, models)
            wrappers.add(name)
            if name != "S_TT":
                assert components[ref] == name
        elif ref.startswith("!T$"):
            assert pins == ["10", "11", "20", "21", "30", "31"]
            nets = [row[i] for i in (1, 2, 4, 5, 7, 8)]
            assert props["idealTxPrimaryRatios"] == "[8]" and props["idealTxSecondaryRatios"] == "[3, 3]"
            assert template == "!T$%ref% N_WIND=3 <node[1]> <node[2]> N1=8 <node[3]> <node[4]> N2=3 <node[5]> <node[6]> N3=3;<t:INIT_COND>"
        elif ref.startswith("F_CS_"):
            assert pins == ["P", "N", "CP", "CN"]
            assert props["STUDIO_READER"] == row[2] and props["VALUE"] == row[3]
            assert props["MODEL"] == "X" and parts[row[2]][2:] == ["DC", "0"]
            assert template.splitlines() == [
                "<ref> <nodelist> V%REF%$TP_CCCS vars: gain=%VALUE%",
                ".subckt V%REF%$TP_CCCS 1 2 3 4",
                ".node_map P 1", ".node_map N 2", ".node_map CP 3", ".node_map CN 4",
                "F1 1 2 V1 {{gain}}", "V1 3 4 0", ".ends"]
            nets = row[:2] + parts[row[2]][:2]
        else:
            # Expand node references independently. Digital components and the
            # op-amp have an implicit ground before their input terminals.
            n = len(points)
            assert props["MODEL"] == name[0], name
            if ref.startswith(("!D", "E_EA")):
                idx = 2 if sym == "cs_srff" else 1
                nets = row[:idx] + row[idx+1:n+1]
            else:
                nets = row[:n]
            line = template.replace("<ref>", ref).replace("%REF%", name).replace("<nodelist>", " ".join(nets))
            for i, net in enumerate(nets, 1):
                line = line.replace(f"<node[{i}]>", net)
            value = props["VALUE"]
            if ref[0] in "RLCG":
                assert magnitude(value) == magnitude(row[n]), name
                value = row[n]
            line = line.replace("%VALUE%", value).replace("%IC%", props.get("IC", ""))
            assert line.split() == [ref, *row], (name, line)
        assert len(nets) == len(points), name
        for point, net in zip(points, nets):
            assign(point, net, name)
        checked.add(name)
        pin_count += len(nets)
    for ref, pair in [("PROBE_COMP", "VC/FBT"), ("PROBE_LOOP", "OUT/FBT"), ("PROBE_STAGE", "OUT/VC")]:
        sym, props, pins, points = devices[ref]
        assert sym == "Bode_Probe2" and pins == ["OUT", "IN"] and props["TEXT"] == pair
        assert props["PHASE_VERTICAL"] == props["GAIN_VERTICAL"] == "0" and props["PROBE_DISABLED"] == "false"
        for point, tag in zip(points, pair.split("/")):
            assign(point, node[tag], ref)
        checked.add(ref)
        pin_count += len(points)
    assert checked == set(devices) and pin_count == 226
    assert len(groups) == 71 and roots == set(names)
    assert len(wrappers) == 11 and wrappers - set(components.values()) == {"S_TT"}
    assert all(ref in parts and name in devices for ref, name in components.items())
    ctl = attributes(next(line for line in sheet.splitlines() if line.startswith("Text value=")))["value"]
    controls = [line.split() for line in ctl.replace("\n+ ", " ").splitlines() if line and not line.startswith("*")]
    f11_models = [row for row in controls if row[0] == ".MODEL"]
    assert f11_models == [row for row in models.values() if row[2] not in ("VPWLR", "VCSW")]
    commands = [row for row in controls if row[0] != ".MODEL"]
    assert [row[0].lower() for row in commands] == [
        ".simulator", ".keep", ".keep", ".options", ".pop", ".ac", ".tran", ".simulator"]
    assert commands[0][1] == "SIMPLIS" and sorted(row[1:] for row in commands[1:3]) == [["*I"], ["*V"]]
    assert commands[3][1:] == [
        "PSP_NPT=10001", "POP_ITRMAX=100", "POP_OUTPUT_CYCLES=5", "SNAPSHOT_INTVL=0",
        "SNAPSHOT_NPT=11", "NEW_ANALYSIS", "MIN_AVG_TOPOLOGY_DUR=1a", "AVG_TOPOLOGY_DUR_MEASUREMENT_WINDOW=128"]
    for cmd, row in zip((".POP", ".AC", ".TRAN"), commands[4:7]):
        assert [cmd, *row[1:]] == next(s.split() for s in deck.replace("\n+ ", " ").splitlines() if s.startswith(cmd))


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent / CASE
    project = json.loads((folder / (CASE+".cstudio")).read_text(encoding="utf-8"))
    assert project["revision"] == "0FA77F06"
    with (folder / (CASE+"_components.csv")).open(encoding="utf-8", newline="") as f:
        components = {row["netlist_ref"]: row["schematic_ref"] for row in csv.DictReader(f)}
    assert len(components) == 26
    sheet = (folder / (CASE+".sxsch")).read_text(encoding="ascii")
    deck = (folder / (CASE+".net")).read_text(encoding="ascii")
    check(sheet, deck, components)
    # Negative controls catch the reported SIMPLIS 9.30d failure and
    # wiring a valid return to the wrong parent node, including S_TT.
    for before, after in [
        ("S1 1 2 3 4 %VALUE%", "S1 1 2 3 0 %VALUE%"),
        ("S1 1 2 3 4 %VALUE%", "S1 1 2 4 3 %VALUE%"),
        ("<ref> <nodelist> 0 CS_%REF%", "<ref> <nodelist> 1 CS_%REF%"),
        ("<ref> <nodelist> 0 CS_%REF%", "<ref> <nodelist> CS_%REF%"),
        (".node_map CREF 4", ".node_map CREF 3"),
    ]:
        assert before in sheet
        try:
            check(sheet.replace(before,after), deck, components)
        except AssertionError:
            continue
        raise AssertionError("Accepted invalid switch template " + after)
    print("PASS control return mapping and five negative tests")
    step = next(row.split(" ", 3)[3] for row in deck.splitlines() if row.startswith("I_STEP "))
    expected = sheet
    for old, new in [
        ('value="'+step+'"', 'value="DC 0"'), ('value="Load step"', 'value="Step off"'),
        ('then the AC sweep and a transient run with the load step.',
         'then the AC sweep and a steady 1 ms transient with I_STEP at DC 0 A.'),
    ]:
        assert expected.count(old) == 1
        expected = expected.replace(old, new)
    power = (folder / (CASE+"_Power.sxsch")).read_text(encoding="ascii")
    assert power == expected, "Power variant must differ only by zero step and labels"
    print("PASS B_PSFB_22V_Power with I_STEP at DC 0 A")
    print("PASS B_PSFB_22V: 289 wires, 88 devices/probes, 226 pins, 71 nets, 11 wrappers, 14 models, POP/AC/transient")


if __name__ == "__main__":
    main()
