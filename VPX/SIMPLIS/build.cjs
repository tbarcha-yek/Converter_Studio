'use strict';
// Run under Node with the supplied Studio adapter. No modifications to the app or embedded sources on disk.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {gen,P}=require('./adapter.cjs');
const ren=require('../Calculations/rencfg.json'),ti=require('../Calculations/configs.json');
const write=(name,data)=>{let target=path.join(__dirname,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data)};
const delays={'6V_IBC':0,'3V3':250,'2V5':1000*5/6,'1V2':1000*19/24,'0V8':0};
// Nominal, 25 C. Constant capacitances and threshold switch for waveform comparison only.
P.LIBRARY.fet.EPC7050PCSH={vdr:5,ron:[.00032,.00035],rg:.1,vsd:1.4,Ciss:4301e-12,Coss:2125e-12,vth:1.1,vds:18,Qg:[26e-9,26e-9],Qgs:8.9e-9,Qgd:2.1e-9};
function vendor(c,o,cold) {
 let iq=c.id==='0V8'?'EPC7050PCSH':'EPC7066PCSH',q=P.LIBRARY.fet[iq];
 const v={...o.v,separateBias:['3V3','2V5','1V2'].includes(c.id),delay_s:delays[c.id]*1e-9,ic:'ISL73847SEH',ig:'ISL73041SEH',iq,ck:'sync',phc:180,Nc:c.N/2,Rosc:137e3,Rslp:c.slope*1e3,Rtop:c.Rtop,Rbot:c.Rbot,Rdu:3570,Rdl:6490,Rpf:31600,Rpg:10000,Cbt:330e-9,Cpv:4.7e-6,Rgu:1.8,Rgd:.68,Rgl:.75,Rgk:.33,Rdrp:0,Vdrg:4.992,Css:c.Css,Vpl:q.vth,Ron:q.ron[0]};
 const S=P.simplis.spec('buck',v,o.pt,{level:'built',caps:true});
 const K=P.simplis.deck(S,{chips:true,startup:cold,name:c.id+' / '+iq+' / '+(cold?'enable':'POP + AC'),density:200,step:cold?null:{dI:v.dI,tI:v.tI,Io:o.pt.Io,back:true}});
 const net=K.text;
 const R=P.sxsch.sheet(net,{subs:K.chips,more:K.about,discreteCaps:true,bassoPhase:true});
 let errors=P.sxsch.differs(net,R.text,K.chips);if(errors.length){console.log(c.id,cold,errors); throw Error("bad diagram")};
 const file='Renesas/'+(cold?'Startup/':'POP/')+c.id+'_'+(cold?'Startup':'POP_AC');write(file+'.sxsch',R.text);write(file+'.net',net);
}
for(const c of ren.concat(ti)){
 const o=gen(c), s=o.sheet(false),name=(ren.includes(c)?'Renesas':'TI')+'/Equivalent/'+c.id+'_Equivalent';
 assert.equal(P.sxsch.differs(s.K.text,s.text,s.K.chips).length,0);write(name+'.sxsch',s.text); write(name+'.net',s.K.text);
 if(ren.includes(c)){vendor(c,o,false);vendor(c,o,true)}

}
