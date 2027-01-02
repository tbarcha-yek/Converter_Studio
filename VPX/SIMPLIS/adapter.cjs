// Adjust the standalone Studio writer in memory. Never rewrite the distributed app or any model body.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),Module=require('node:module');
const app=path.resolve(__dirname,'../Studio/Converter_Studio_13_10.html');
let html=fs.readFileSync(app,'utf8');
function change(from,to){const n=html.split(from).length-1;assert.equal(n,1,from);html=html.replace(from,()=>to)}
// The direct 12 V loads use the 6 V intermediate bus for controller and driver bias.
change('dm = V.dr.model, IN = "in", two = M > 1;', 'dm = V.dr.model, IN = v.separateBias ? "bias6" : "in", two = M > 1;');
change('if(vendor && o && o.subs) {', `if(vendor && o && o.subs) {
      if (get("V_BIAS")) {begin(); line("BIAS6",0,0,-3); down("V_BIAS",0,0,4); end("Controller and driver bias / 6 V intermediate bus");}`);
change('D.R("en1", IN, "en", v.Ren1); D.R("en2", "en", "0", v.Ren2);',
 `if (v.separateBias) {
   D.rem("An independent stiff 6 V bus feeds controller and driver VDD. The power stage takes 12 V.");
   D.V("bias","bias6","0",6);
 }
 D.rem("External sequencer. One 100 kOhm pull-down per controller represented by a common equivalent.");
 if (V.cold) D.out.push(["V_EN1",D.n("en"),0,"PWL NSEG=3 X0=0 Y0=0 X1=100u Y1=0 X2=101u Y2=5 X3=50m Y3=5"].join(" "));
 else D.V("en1","en","0",5);
 D.R("en2","en","0",100000/M);`);
change('line("IN",-15,0,-3); h("R_EN1",-15,0); wire(-11,0,-8,0,-8,6); tag("VDD");',
 'wire(-15,0,-18,0);foot(-18,0);put("V_EN1",two("vsrc","W"),-15,0,"h",/^PWL/.test(get("V_EN1").value)?"EN 100us":"5V"); wire(-11,0,-8,0,-8,6); tag("VDD");');
change('D.R(n("imon"), n("imon"), "0", fixed(V.ic.fixed, "R_IMON"));','D.R(n("imon"), n("imon"), "0", fixed(V.ic.fixed, "R_IMON")); D.C(n("imon"),n("imon"),"0",1e-8,0);');
change('branch("IMON",r("R_IMON"));','branch("IMON",r("R_IMON"),8);wire(N+3,55,N+3,51,N+5,51);h(r("C_IMON"),N+5,51);wire(N+9,51,N+12,51);foot(N+12,51);');
change('D.C(n("avcc"), n("avcc"), "0", fixed(V.dr.fixed, "C_AVCC"), dm.avcc);','D.C(n("avcc"), n("avcc"), "0",2.2e-6,dm.avcc);');
change('hi = clk ? 5 : 3.3','hi = 5');
change('cc*phc/360/(2*Fs)','v.delay_s+cc*phc/360/(2*Fs)');
change('D.pulse("ckp", "ckp", 0, VH, Fs, 0.5, 0);','D.pulse("ckp", "ckp", 0, VH, Fs, 0.5, S.v.delay_s);');
change('D.C(n("ss"), n("ss"), "vfbn", v.Css, im.vcc); D.C(n("vref"), n("vref"), "vfbn", fixed(V.ic.fixed, "C_VREF"), a.Vr);',
`D.C(n("ss"), n("ss"), "vfbn", v.Css, im.vcc); D.C(n("vref"), "vref_U1", "vfbn",fixed(V.ic.fixed,"C_VREF"),a.Vr);`);
change('SS: n("ss"), _FLT: "flt", COMP: "comp", IMON: n("imon"), VREF: n("vref")','SS:n("ss"), _FLT: "flt", COMP: "comp", IMON: n("imon"), VREF:"vref_U1"');
change('With zero droop resistance the leader VREF alone drives DROOP. Each follower uses its own reference bypass.', 'R565 fitted as a short, tying both references to DROOP. Check sharing. Each SS has its own capacitor.');
change('branch("SS",r("C_SS")); branch("VREF",r("C_VREF"),9);',`for (const [pin,key,y,space] of [["SS","SS",41,9],["VREF","VREF",47,9]]) {
const cap=r("C_"+key),rs=r("R_RC_"+key);let end=-space;
wire(0,y,end,y); if(get(rs)){h(rs,end-4,y,true);wire(end-4,y,end-7,y);end-=7;}
h(cap,end-4,y,true);line(loc.VFBN.net,end-4,y,-3);
}
wire(-4,41,-4,38);line(loc.SS.net,-4,38,-2);`);
const source=path.resolve(__dirname,'../Calculations/studio.cjs');
const mod=new Module(source,module);mod.filename=source;mod.paths=Module._nodeModulePaths(path.dirname(source));
mod.injected=html;const adapter=fs.readFileSync(source,'utf8');assert(adapter.includes("fs.readFileSync(app,'utf8')"));
mod._compile(adapter.replace("fs.readFileSync(app,'utf8')","module.injected"),source);module.exports=mod.exports;
