
/* library.js - real parts: what their data sheets say, and nothing else. real.js makes resistors and capacitors out of it.

   A number that spreads is written [least, typical, largest], over parts and temperature unless its name ends in 25 (then at
   25 degrees C). All values are in V, A, ohm, F, H, s, Hz. A part that is added here, with the same names, appears in the app by itself:
   see "How to add a part" in README.md. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";

  // ---------------------------------------------------------------- controllers
  const controller = {
    ISL73847SEH: {
      maker: "Renesas", what: "Controller for two phases, peak current mode, radiation hardened", temp: [-55, 125],
      doc: "Data sheet R34DS0022EU0206, Rev. 2.06, Feb. 11, 2026", url: "https://www.renesas.com/en/document/dst/isl73847seh-datasheet",
      kinds: ["buck"], pair: 2, N: [2, 4, 6], sides: ["inductor", "winding"], drivers: ["ISL73041SEH"], clocks: ["ISL74420SLH"], amp: "gm",
      vdd: [4.5, 19], vddAbs: 20, fs: [250e3, 1.5e6],
      // the clock: R_FS = kFS/F_s - rFS. A clock from outside comes in at twice the switching frequency, sync; the oscillator inside is then set
      // slower by the factor slow, counted from the lowest frequency of that clock (section 5.15.5), and takes over if the clock stops
      kFS: 56497e6, rFS: 20.96e3, dFs: 0.10, slow: 0.85, sync: [588e3, 3e6], vsync: [0.8, 1.7],
      // reference, error amplifier, and what stands between its output and the comparator: nothing
      Vref: [0.596, 0.600, 0.604], gm25: [3.0e-3, 3.57e-3, 4.0e-3], gm: [2.5e-3, 3.57e-3, 4.5e-3], gmT: { cold: [3.0e-3, 4.1e-3, 4.5e-3], hot: [2.5e-3, 3.04e-3, 3.5e-3] }, kd: 1, comp: [0.4, 4.1],
      // the current: gain from the ISEN pins to the comparator, bandwidth, the voltage it is made for, and the limit that ends a pulse: count of them
      // within so many clock periods stop the converter, and it starts anew. voc, vnoc: a second limit, for both directions, stops it at once
      gain: [7.5, 8, 8.5], fa: 10e6, vsen: 50e-3, vlim: [67.5e-3, 75e-3, 82.5e-3], count: [4, 8], hiccup: "four of eight periods", voc: [90e-3, 100e-3, 110e-3], vnoc: [60e-3, 71e-3, 84e-3],
      share: 4e-3, isen: [19, 12],                 // between the phases of one chip; common to both pins: in use, and with heavy ions
      // the ramp at the comparator is kS*R_SLOPE/R_FS. Table: 0.065, 0.098, 0.150 V/us at 500 kHz (R_FS 94.2 k) and 0.4 V at the pin (12 uA, 33.3 k)
      kS: [0.065, 0.098, 0.150].map(x => x*1e6*94.2/(0.4/12e-3)), Rslp: [25e3, 100e3], k13: 25e3,
      // times
      tb: [90e-9, 99e-9, 115e-9], ton: [100e-9, 115e-9, 135e-9], toff: [100e-9, 116e-9, 135e-9], tdmax: 120e-9,
      // soft start, enable, load line
      Iss: [9.2e-6, 10e-6, 10.5e-6], tss: [2e-3, 200e-3], ven: [1.74, 1.80, 1.85], voff: [1.46, 1.50, 1.54], enLeak: 250e-9, kD: 19.9e-6/50e-3,
      /* Loops that Renesas measured on two of its boards, with other transistors and capacitors: [input, load, crossover, phase margin]. lag: what they lose
         in phase against the exact model of this app at the crossover that was measured, written as a delay: least, mean, most. Nothing in the data
         sheet names it, so it is not in the design unless the user puts it there (tests/parts.js works it out again). */
      boards: [
        { name: "ISL73847SEHEV2Z", what: "two phases, 1 V, 50 A, 500 kHz", doc: "Manual R34UZ0010EU, figures 23 to 28", url: "https://renesas.com/ja/document/mat/isl73847sehev2z-evaluation-board-manual", loops: [[5, 0, 35.2e3, 62], [12, 0, 29.6e3, 53], [5, 25, 35.4e3, 63], [12, 25, 32.4e3, 55], [5, 50, 35.2e3, 63], [12, 50, 33.8e3, 59]] },
        { name: "ISL73847SEHEV3Z", what: "four phases, 0.8 V, 100 A, 1 MHz", doc: "Manual R34UZ0027EU, figures 38 to 41", url: "https://renesas.com/en/document/mat/isl73847sehev3z-evaluation-board-manual", loops: [[5, 0, 54e3, 52], [5, 25, 56e3, 54], [5, 50, 58e3, 56], [5, 100, 58e3, 59]] }],
      lag: [0.6e-6, 1.1e-6, 1.8e-6],
      pins: { VDD: "1", SYNCI: "2", SYNCO: "3", VCC: "4, 5", FS: "6", SS: "7", COMP: "8", VREF: "9", DROOP: "10", VFBN: "11", VFBP: "12", PWM2: "13", PG: "14", ISEN2P: "15", ISEN2N: "16", IMON: "17", FLT: "18", SLOPE: "19", GND: "20", ISEN1N: "21", ISEN1P: "22", EN: "23", PWM1: "24" },
      /* The maker's SIMPLIS model: the file of its package that can be read (ISL73847_SIMPLIS, written by SIMetrix 8.50d), the name of its
         subcircuit, and its pins in the order of the .subckt line. left, right: how a drawing sets them out. This app holds no line of the model.
         What a reading of it showed and a netlist needs: STAT=0 asks for the nominal part; its ramp begins at ped (so COMP stands that much above
         the control voltage of this app's models); SLOPE gives islope; VCC stands at vcc; SYNC-I switches at 0.8 V and 1.7 V. */
      model: { file: "ISL73847.lb", pack: "ISL73847_SIMPLIS_120622_V2_Flattened", sub: "ISL73847", vars: "STAT=0", ped: 1.2, islope: 12e-6, vcc: 5,
        differs: "At STAT=0 the V2 current amplifier has about 7.8 V/V before loading. Studio uses the data sheet typical 8 V/V. The internal ramp and switching dynamics also differ. Confirm the operating point and frequency before comparing traces.",
        pins: ["VDD", "PWM1", "SYNC_I", "EN", "SYNC_O", "ISEN1P", "VCC1", "ISEN1N", "VCC2", "GND", "FS", "SLOPE", "SS", "_FLT", "COMP", "IMON", "VREF", "ISEN2N", "DROOP", "ISEN2P", "VFBN", "PG", "VFBP", "PWM2"],
        left: ["VDD", "EN", "SYNC_I", "SYNC_O", "FS", "SLOPE", "SS", "VREF", "DROOP", "VFBP", "VFBN", "COMP"], right: ["VCC1", "VCC2", "PWM1", "ISEN1P", "ISEN1N", "PWM2", "ISEN2P", "ISEN2N", "IMON", "PG", "_FLT", "GND"] },
      // parts that do not depend on the design: [name, unit, value, pin, why]
      fixed: [["C_VDD", "F", 2.2e-6, "VDD", "supply"], ["C_VDD2", "F", 100e-9, "VDD", "supply, beside it"], ["C_VCC", "F", 1e-6, "VCC", "internal regulator"], ["C_VREF", "F", 100e-9, "VREF to VFB\u2212", "reference"], ["C_SLP", "F", 100e-12, "SLOPE", "as on Renesas's board"], ["R_SYNC", "\u03a9", 100e3, "SYNC-O", "to ground; the pin is not used"], ["R_PWM1", "\u03a9", 100e3, "PWM1", "to ground"], ["R_PWM2", "\u03a9", 100e3, "PWM2", "to ground"], ["R_IMON", "\u03a9", 10e3, "IMON", "as on Renesas's board"], ["R_PG", "\u03a9", 10e3, "PG", "to VCC; the pin takes 7.2 mA at the most"]],
      shared: [["R_FLT", "\u03a9", 4.99e3, "FLT", "to VCC of the leader, one for all chips"]],
      /* What hangs on every pin: [name, number, branches], for the leader and for the first follower. A branch: parts in series (a key of
         the design, or [name, unit, value]) and where they end: "gnd" or the name of a net. fit: the card that explains the part. The phases
         are counted as in the data sheet: 1 and 2 at the leader, 3 and 4 at the first follower. */
      wires(v, follower) {
        const two = v.N > 2, out = v.ck !== "own", chip = out && v.ck !== "other", deg = follower ? Math.round(v.phc) : 0, G = "gnd", C = (n, x) => [n, "F", x], R = (n, x) => [n, "\u03a9", x], net = t => ({ to: t }), at = (parts, to, fit) => ({ parts: [].concat(typeof parts === "string" ? [parts] : parts), to, fit }), P1 = follower ? 3 : 1, P2 = P1 + 1, other = follower ? "leader" : "follower", sensor = v.side === "winding" ? "winding " : "shunt ", tap = !v.two || v.fb === "load" ? "V_o" : v.fb === "first" ? "V_1" : "R_h, C_h";       // where the output is felt: at the load, at the first of two capacitors, or at both
        return {
          left: [["VDD", "1", [net("V_g"), at([C("", [2.2e-6, 100e-9])], G)]], ["EN", "23", follower ? [net("leader, EN")] : [at("Ren1", "V_g", "enable"), at("Ren2", G, "enable")].concat(chip ? [Object.assign(net("clock, READY"), { fit: "clkgen" })] : [])], ["VCC", "4, 5", [at([C("", 1e-6)], G)]], ["FS", "6", [at("Rosc", G, "clock")]], ["SLOPE", "19", [at("Rslp", G, "ramp"), at([C("", 100e-12)], G)]], ["SS", "7", [at("Css", "VFB\u2212", "soft")]],
            ["VREF", "9", [at([C("", 100e-9)], "VFB\u2212"), at("Rdrp", "DROOP", "droop")]], ["DROOP", "10", [].concat(two ? [net(other + ", DROOP")] : v.Rdrp > 0 ? [] : [net("VREF")], v.Rdrp > 0 ? [at("Cdrp", "VFB\u2212", "droop")] : [])], ["SYNC-I", "2", [Object.assign(net(!out ? "open" : (chip ? "CLKOUT" + (follower ? 1 : 0) : "clock") + ", " + deg + "\u00b0"), out ? { fit: chip ? "clkgen" : "clock" } : {})]], ["SYNC-O", "3", [at([R("", 100e3)], G)]], ["IMON", "17", [at([R("", 10e3)], G)]], ["GND", "20", [net(G)]]],
          right: [["PWM1", "24", [net("driver " + P1), at([R("", 100e3)], G)]], ["ISEN1\u00b1", "22, 21", [Object.assign(net(sensor + P1), { fit: sensor === "shunt " ? "sense" : "filter" })]], ["PWM2", "13", [net("driver " + P2), at([R("", 100e3)], G)]], ["ISEN2\u00b1", "15, 16", [Object.assign(net(sensor + P2), { fit: sensor === "shunt " ? "sense" : "filter" })]],
            ["COMP", "8", follower ? [Object.assign(net("leader, COMP"), { fit: "comp" })] : [at(["Rcomp", "Ccomp"], G, "comp"), at("Cpole", G, "comp")].concat(two ? [net("follower, COMP")] : [])], ["VFB+", "12", follower ? [Object.assign(net("its own DROOP"), { fit: "divider" })] : [at("Rtop", tap, "divider"), at("Rbot", "VFB\u2212", "divider")]], ["VFB\u2212", "11", [net(follower ? "leader, VFB\u2212" : "ground at load")]],
            ["FLT", "18", (follower ? [] : [at([R("", 4.99e3)], "VCC")]).concat([net("all FLT pins")])], ["PG", "14", [at([R("", 10e3)], "VCC")]]]
        };
      }
    }
  };

  // ---------------------------------------------------------------- clock generators
  const TRI = ["GND", "open", "VCC"];              // the three levels of a strap: low, open, high
  const clock = {
    ISL74420SLH: {
      maker: "Renesas", what: "Clock generator with four outputs, radiation hardened", temp: [-55, 125],
      doc: "Data sheet R34DS0053EU0100, Rev. 1.00, May 22, 2025", url: "https://www.renesas.com/en/document/dst/isl74420slh-datasheet",
      vdd: [3, 18], outputs: 4, high: 3,           // high: the least that its outputs give, supplied from its own 3.3 V
      // its oscillator, with 12.7 k at OSCTUNE; and the table of the data sheet for other resistors: [ohm, Hz]
      core: 48e6, osc: [45.25e6, 48e6, 51.5e6], osc25: [46.5e6, 48.22e6, 49.25e6], tune: [[8.2e3, 52.8e6], [10e3, 50.4e6], [12.7e3, 48e6], [17.8e3, 45.6e6], [26.7e3, 43.6e6]], Rtn: [8.2e3, 26.7e3],
      clkin: [35e6, 50e6],                         // a clock at CLKIN takes the place of the oscillator: from the first frequency on in leader mode, up to the second one at all
      /* Option k at the three FREQ pins of an output divides by div[k], and PRESCL (low, open, high) by pre more; option 0 is the clock itself.
         Option k at its three PH pins delays it by 15 k degrees. An option of the frequency has only steps[k] phases, evenly spread. The three
         levels at the pins [2], [1], [0] are the number of the option in base three. */
      div: [1, 2, 4, 12, 24, 48, 96, 120, 144, 192, 240, 288, 384, 480], pre: [1, 2, 4], steps: [1, 2, 4, 6, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24],
      ready: [1.7e-3, 2.2e-3, 2.7e-3],             // from its supply to its clocks
      readyV: [5.5, 6.5], readyI: 10e-3,           // its READY pin: in use, and at the very most; the current with which its low level is given
      /* Between two outputs. The data sheet tests it only with MASTER at ground and 48 MHz at CLKIN: [output, are the phases equal, limit]. */
      skew: { at: 48e6, rows: [[48e6, true, 1.5e-9], [1e6, true, 6e-9], [1e6, false, 7e-9]] },
      pins: { PRESCL: "4", SCL: "16", SDA: "17", OUTEN: "19", MASTER: "20", READY: "21", PVIN: "40", CLKIN: "41", VCC: "42", VCCEXT: "43", OSCTUNE: "45", out: ["5", "8", "29", "32"], freq: [["1", "2", "3"], ["12", "11", "10"], ["25", "26", "27"], ["36", "35", "34"]], ph: [["48", "47", "46"], ["13", "14", "15"], ["24", "23", "22"], ["37", "38", "39"]] },
      fixed: [["C_PVIN", "F", 100e-9, "PVIN", "supply"], ["C_VCC", "F", 1e-6, "VCC", "internal regulator"], ["R_SCL", "\u03a9", 10e3, "SCL", "to VCC, needed without I\u00b2C too"], ["R_SDA", "\u03a9", 10e3, "SDA", "to VCC, needed without I\u00b2C too"]],
      wires(v) {
        const G = "gnd", p = this.pins, net = (t, fit) => ({ to: t, fit }), at = (parts, to, fit) => ({ parts: [].concat(typeof parts === "string" ? [parts] : parts), to, fit }), three = k => [Math.floor(k/9), Math.floor(k/3) % 3, k % 3].map(q => "LFH"[q]).join(" ");
        return {                                 // in this order the long names on the left stand beside short ones on the right
          left: [["PVIN", p.PVIN, [net("V_g"), at([["", "F", 100e-9]], G)]], ["VCCEXT", p.VCCEXT, [net("VCC")]], ["VCC", p.VCC, [at([["", "F", 1e-6]], G)]], ["CLKIN", p.CLKIN, [v.fcx > 0 ? net(P.show(v.fcx, "Hz")) : net(G)]], ["OSCTUNE", p.OSCTUNE, [at("Rtn", G, "clkgen")]], ["OUTEN", p.OUTEN, [net("VCC")]], ["READY", p.READY, [net("leader, EN", "clkgen")]], ["MASTER", p.MASTER, [net(v.mst === "follower" ? G : "VCC", "clkgen")]], ["SCL", p.SCL, [at([["", "\u03a9", 10e3]], "VCC")]], ["SDA", p.SDA, [at([["", "\u03a9", 10e3]], "VCC")]], ["PRESCL", p.PRESCL, [net(["GND", "open", "VCC"][v.pre], "clkgen")]], ["GND", "8 pins and pad", [net(G)]]],
          right: [0, 1, 2, 3].flatMap(i => [["CLKOUT" + i, p.out[i], [net(i < v.Nc ? (i ? "follower" + (v.Nc > 2 ? " " + i : "") : "leader") + ", SYNC-I" : "free", "clkgen")]], ["CH" + i + " FREQ", p.freq[i].join(", "), [net(three(i < v.Nc ? v.fop : v["chf" + i]), "clkgen")]], ["CH" + i + " PH", p.ph[i].join(", "), [net(three(i < v.Nc ? Math.round(24*i/v.Nc) : v["chp" + i]), "clkgen")]]])
        };
      }
    }
  };

  // ---------------------------------------------------------------- gate drivers
  const driver = {
    ISL73041SEH: {
      maker: "Renesas", what: "Half-bridge driver for GaN transistors, radiation hardened", temp: [-55, 125],
      doc: "Data sheet R34DS0017EU0104, Rev. 1.04, Jan. 31, 2025", url: "https://www.renesas.com/en/document/dst/isl73041seh-datasheet",
      vdd: [4.75, 13.2], vddAbs: 20, phs: [13.2, 20], bootAbs: 24, tpd: [20e-9, 29e-9, 39e-9], tmin: 20e-9,       // phs: the switch node, in use and at the very most; boot: from BOOT to ground; tpd: over temperature
      // gate voltage: a regulator with a divider; it needs 0.25 V above it, and gives 150 mA. vdr: in use, vdrAbs: at the very most, also from BOOT to PHS
      Vpf: 1.2, Vpfs: [1.188, 1.2, 1.212], vdr: [4.5, 5.5], vdrAbs: 6.5, drop: 0.25, imax: 150e-3, theta: 37, tj: 150,
      // dead time: 5 ns for every kilohm, from 1.3 k to 10 k, between the edges of the unloaded outputs; and its spread, given at 10 k
      kdt: 5e-12, Rdt: [1.3e3, 10e3], dts: [0.8, 1, 1.1],
      // output resistances: upper gate up and down, lower gate up and down, and their limits
      ugh: 0.9, ugl: 0.5, lgh: 0.56, lgl: 0.27, most: { ugh: 1.3, ugl: 0.8, lgh: 0.9, lgl: 0.5 }, peak: [2, 4, 4, 8],
      // the boot capacitor may lose 5 % per pulse; ten times as much stands at PVCC, and 1 uF at the least. It feeds the upper part of the driver (ibt) and
      // the resistor from UGL to PHS (rg1) as long as the upper gate is up, and is filled again through a switch (rsw) while the lower one is. uvb: below this the upper gate falls
      sag: 0.05, kpv: 10, cpv: 1e-6, ibt: [600e-6, 650e-6], rsw: [1, 1.45], uvb: 4.0,
      // what it takes itself: 4.5 mA, 3.6 V over each dead-time resistor, and 1 k and 500 ohm across the gates while they are up. qsw: its own charge per period, worked
      // out from the 21 mA (32 at the most) that the data sheet gives for 500 kHz without a load
      idd: 4.5e-3, vdt: 3.6, rg1: 1e3, rg2: 500, rgs: [800, 400], qsw: [10e-9, 28e-9],
      /* The maker's SIMPLIS model (package ISL73041_SIMPLIS_FLATTENED, written by SIMetrix 9.40), as for the controller. SIMetrix/SIMPLIS 9.30d has
         run a netlist of this app that calls it (December 2026). */
      model: { file: "ISL73041.lb", pack: "ISL73041_SIMPLIS_FLATTENED_20260818", sub: "ISL73041", vars: "STAT=0", avcc: 5,
        pins: ["PWM", "EN", "BOOT", "UGH", "_FLT", "UGL", "RDU", "PHS", "RDL", "LGH", "AVCC", "LGL", "VDD", "FB", "PVCC", "PGND", "SGND"],
        left: ["VDD", "AVCC", "EN", "PWM", "_FLT", "RDU", "RDL", "FB", "SGND"], right: ["BOOT", "UGH", "UGL", "PHS", "LGH", "LGL", "PVCC", "PGND"] },
      fixed: [["C_VDD", "F", 2.2e-6, "VDD", "supply"], ["C_AVCC", "F", 1e-6, "AVCC", "internal regulator"], ["C_FLT", "F", 10e-12, "FLT", "against noise"]],
      wires(v) {
        const G = "gnd", S = "sgnd", C = x => [["", "F", x]], net = (t, fit) => ({ to: t, fit }), at = (parts, to, fit) => ({ parts: [].concat(typeof parts === "string" ? [parts] : parts), to, fit });
        return {
          left: [["VDD", "7", [net("V_g"), at(C(2.2e-6), S)]], ["AVCC", "6", [at(C(1e-6), S)]], ["EN", "1", [net("AVCC")]], ["PWM", "2", [net("controller")]], ["FLT", "3", [net("all FLT pins"), at(C(10e-12), S)]], ["RDU", "4", [at("Rdu", S, "dead")]], ["RDL", "5", [at("Rdl", S, "dead")]], ["SGND", "pad", [net(S)]]],
          right: [["BOOT", "16", [at("Cbt", "PHS", "boot")]], ["UGH", "15", [at("Rgu", "gate Q_1", "gres")]], ["UGL", "14", [at("Rgd", "gate Q_1", "gres")]], ["PHS", "13", [net("switch node")]], ["LGH", "12", [at("Rgl", "gate Q_2", "gres")]], ["LGL", "11", [at("Rgk", "gate Q_2", "gres")]], ["PVCC", "9", [at("Cpv", G, "boot"), at("Rpf", "FB", "gate")]], ["FB", "8", [at("Rpg", S, "gate")]], ["PGND", "10", [net(G)]]]
        };
      }
    }
  };

  // ---------------------------------------------------------------- transistors
  const fet = {
    EPC7066PCSH: {
      maker: "EPC Space", what: "GaN transistor, 25 V, 101 A, 0.41 m\u03a9, radiation hardened", temp: [-40, 150],
      doc: "Data sheet EPC7066PCSH, 2026", url: "https://epc.space/documents/datasheets/EPC7066PCSH-datasheet.pdf",
      vds: 25, vdst: 30, vgs: [-4, 6], vdr: 5, id: 101, idp: 699, theta: 1.6, tj: 150, ron: [0.41e-3, 0.5e-3], vth: 1.2, vths: [0.7, 1.2, 2.5],      // id: all the time; idp: for 300 us; theta: junction to board; ron: typical and largest, at 5 V and 25 degrees C
      Qg: [34e-9, 39e-9], Qgs: 10.4e-9, Qgd: 1.6e-9, igss: 4e-3, Ciss: 5910e-12, Coss: 2206e-12, rg: 0.1, vsd: 1.2,      // Coss: the time-related effective one, at 12 V
      doubt: "Its radiation tables were read as naming 40 V and 80 V, more than the 25 V that the part is rated for. Have EPC Space confirm them before you count on them."
    }
  };

  // ---------------------------------------------------------------- output capacitors
  /* A series: what holds for all of its parts, and its rows as the data sheet lists them. rows: {code of the voltage: [volts, "capacitance in
     microfarad and case, then every ESR in milliohm with the last two digits of its part number"]}; h: only with improved humidity. */
  const series = {
    T541: {
      maker: "KEMET", what: "Polymer tantalum capacitors with several anodes, high reliability", temp: [-55, 125],
      doc: "Data sheet T2077, T540/T541, September 9, 2026", url: "https://content.kemet.com/datasheets/KEM_T2077_T540-541.pdf",
      tol: [0.8, 1.2],                                         // tolerance M
      // what the capacitance may change at a temperature, up or down, by the rated voltage. The data sheet has a limit at -55, +85 and +125 degrees C; in between the next one counts
      drift: { cold: () => 0.10, 85: V => V < 16 ? 0.20 : 0.30, 125: V => V < 16 ? 0.30 : 0.40 },
      life: [0.8, 1.1], worn: T => T <= 105 ? 2 : 5,           // after 2000 h at 105 degrees C and full voltage, or at 125 and two thirds of it: capacitance, and ESR over its limit
      use: (V, T) => T <= 105 ? V <= 10 ? 0.9 : 0.8 : V <= 10 ? 0.6 : 0.54,      // part of the rated voltage that may stand there all the time
      /* By the typical curves on page 7, for three types: the ESR is the same from 10 kHz to 2 MHz, at two thirds of its limit in one of them and at the limit in the others; the capacitance
         holds up to 100 kHz and is a quarter or less at 1 MHz; and the impedance at 10 MHz, 0.13 to 0.15 ohm, is that of about 2 nH. */
      esl: 2e-9, heat: [[45, 1], [85, 0.7], [125, 0.25]],                 // part of the ripple current allowed up to a temperature of the surroundings
      cases: { D: [7.3, 4.3, 2.8, 0.255], Y: [7.3, 4.3, 3.8, 0.263], X: [7.3, 4.3, 4.0, 0.27], O: [7.3, 6.0, 4.0, 0.30] },       // mm, mm, mm, and the watts behind its ripple currents
      rows: {
        "2R5": [2.5, "470D 6/20 10/10", "680D 6/20 10/10", "680Y 5/30 6/20 10/10", "1000X 5/30 6/20 10/10 12/05h", "1500X 5/30 6/20 10/10 12/05h"],
        "003": [3, "470D 10/10", "680D 10/10", "1000X 10/10 12/05h", "1500X 8/10 12/05h", "2000O 10/10"],
        "004": [4, "330D 6/20 10/10", "470D 10/10", "470Y 5/30 6/20 10/10", "680X 5/30 6/20 10/10 12/05h", "1000X 6/20 10/10 12/05h", "1500O 10/10"],
        "006": [6.3, "220D 6/20 10/10", "330D 10/10", "330Y 5/30 6/20 10/10", "470X 5/30 6/20 10/10 12/05h", "680X 15/10", "1000O 12/10"],
        "010": [10, "150D 6/20 10/10", "220D 6/20 10/10", "220Y 6/20 10/10", "330X 5/30 6/20 10/10 15/05h", "470X 20/10", "680O 15/10"],
        "016": [16, "150X 25/20 40/10", "220X 25/20 40/10", "330X 25/20 50/10", "470O 20/20 40/10"], "020": [20, "100X 30/20=2.87 50/10"], "025": [25, "68X 50/10", "100X 35/20 60/10", "150O 45/10"],
        "030": [30, "47X 50/10", "68X 50/10 35/20", "100X 70/10=1.878 35/20", "150O 30/20 55/10=2.34"],
        "035": [35, "33X 60/10", "47X 60/10"], "050": [50, "22X 75/10", "33X 75/10"], "063": [63, "10X 75/30 100/20 150/10", "15X 50/10"]
      }
    }
  };
  /* The part numbers, with tolerance M (20 %), no reliability level (A), solder finish (H) and the surge test at both ends of the temperature
     range (67, or 87 with improved humidity): {T541D227M010AH6720: {series, C, R, V, size: [mm, mm, mm], Irms}, ...} */
  const capacitor = {};
  for (const s in series) for (const code in series[s].rows) { const q = series[s], [V, ...list] = q.rows[code]; for (const row of list) { const [head, ...esrs] = row.split(" "), uF = parseInt(head, 10), box = head.slice(-1), e = Math.floor(Math.log10(uF)) - 1, pf = uF/Math.pow(10, e) + String(e + 6); for (const x of esrs) { const [, mohm, end, wet, amps] = /^([\d.]+)\/(\d\d)(h?)(?:=([\d.]+))?$/.exec(x), [a, b, c, W] = q.cases[box]; capacitor[s + box + pf + "M" + code + "AH" + (wet ? "87" : "67") + end] = { series: s, maker: q.maker, C: Number((uF*1e-6).toPrecision(6)), R: Number((mohm*1e-3).toPrecision(6)), V, box, size: [a, b, c], Irms: amps ? Number(amps) : Math.sqrt(W/(mohm*1e-3)) }; } } }

  P.LIBRARY = { controller, clock, driver, fet, series, capacitor }; P.TRI = TRI;
});

