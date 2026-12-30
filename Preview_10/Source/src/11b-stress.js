/* Periodic stress measurements. Executed in the same offline worker as the converter. */
(function(def){const P=self.PCM;P.parts.push(def);def(P)})(function(P){
"use strict";
const finite=Number.isFinite;
function sample(kind,v,pt) {
 const {c,comp,opt}=P.build(kind,v,pt),e=c.exact(comp,opt),mu=e.multipliers()[0].abs();
 if(!finite(mu))throw Error("Unresolved stability");
 const w=P.period(c,e,opt.cpl,v),z=w.probes, y=id=>z[id]?.y;
 const sub=(a,b)=>a&&b?a.map((x,i)=>x-b[i]):null;
 const scale=(a,s)=>a?.map(x=>x*s);
 const derivative=a=>a.map((v,k)=>{
   const j=k+1<a.length&&w.t[k+1]>w.t[k]?k+1:k;
   if(j>0&&w.t[j]>w.t[j-1])return (a[j]-a[j-1])/(w.t[j]-w.t[j-1]);
   return 0;
 });
 const peak=a=>a?.length?a.reduce((m,x)=>Math.max(m,Math.abs(x)),0):null;
 const rms=(a,t=w.t)=>{
   if(!a||a.length!==t.length)return null;
   let q=0;
   for(let j=1;j<t.length;j++){const h=t[j]-t[j-1],x=a[j-1],b=a[j];if(h>0)q+=h*(x*x+x*b+b*b)/3}
   return Math.sqrt(q/w.T);
 };
 const data={}, put=(id,V,I,r,p,t=w.t)=>{
   const ir=rms(I,t),loss=finite(p)?p:r>0&&finite(ir)?ir*ir*r:null;
   data[id]={V:typeof V==="number"?Math.abs(V):peak(V),pk:peak(I),rms:ir,W:loss};
 };
 const node=w.v1||w.vo, i=y("iL1")||y("iL"), real=!!v.ic;
 const drop=(v.side==="inductor"&&i)?sub(scale(i,v.Rsh),scale(derivative(i),-(v.Lsh||0))):null;
 const pLoss=real?P.losses(v,pt):null;
 if(kind==="buck"){
   const rail=y("sw1"),dc=P.inductorDcr(kind,v);
   put("L",rail&&node?sub(sub(rail,node),v.side==="inductor"?scale(i,v.Rsh):i.map(()=>0)):null,i,dc);
   for(const [id,h] of [["Q1",true],[v.rect==="diode"?"D2":"Q2",false]]){
     put(id,pt.Vg,y("i"+id),null,real?(h?pLoss.upper:pLoss.lower):null);
   }
 }else{
   const pair=kind==="forward2"||kind==="flyback2";
   for (const [id,d] of Object.entries(w.stress)){
     const split=pair&&["Q1","Dc"].includes(id),n=split?2:1;
     // The two primary switches, or their reset diodes, are represented in series.
     data[id]={V:Math.max(0,d.v)/n,pk:d.peak,rms:d.rms,W:d.p>0?d.p/n:null,n};
   }
   // Record winding terminal differences and secondary branch currents directly.
   const A={},net=e.net;
   for(const a of net.el)if(a.name&&["L","W","C","R"].includes(a.t)){
     A["U"+a.name]=k=>net.vrow(k,a.a,a.b);
     A["J"+a.name]=k=>net.irow(k,a.name);
   }
   const m=e.wave(A,48,!!e.evCl);
   for(const a of net.el){
     if(!a.name||!m["J"+a.name])continue;
     const k=a.name, V=m["U"+k],I=m["J"+k];
     if(/^iL\d*$/.test(k))put(k==="iL"?"L":k.slice(1),v.side==="inductor"?sub(V,scale(I,v.Rsh)):V,I,P.inductorDcr(kind,v),null,m.t);
     if(a.t==="W"){
       const R=/^Ws/.test(k)?v.Rsec:/^Wp/.test(k)?(c.winding?.()??c.Rw??(kind==="flybuck"?v.Rpri:kind.startsWith("forward")? 0.25*v.Rpri:0)):0;
       put(k,V,I,R,null,m.t);
     }
     if(k==="Rb"||k==="Rr")put(k,V,I,a.v,null,m.t);
     if(k==="vcl") {
       put("Ccl",V,I,a.r,null,m.t);
       if(kind==="flyback"&&v.Rcl>0)put("Rcl",V,scale(V,1/v.Rcl),v.Rcl,null,m.t);
     }
     if(k==="vcd"){put("Cd_cl",m.vcd||sub(V,scale(I,v.Rd)),I,null,null,m.t);put("Rd_cl",scale(I,v.Rd),I,v.Rd,null,m.t)}
     if(k==="ip"&&v.Lr>0)put("Lr",V,I,null,null,m.t);
     if(k==="v2")put("Caux",V,I,v.Rc2,null,m.t);
     if(k==="vCb"||k==="vcb")put("Cb",V,I,a.r,null,m.t);
   }
 }
 const cap=(id,node,current,n,r)=>put(id,node,scale(current,1/n),r*n);
 cap("C_o",node,v.ncer>0?y("ic0"):y("icap"),v.bank?v.nC:1,v.Rc);
 if(v.ncer>0)cap("C_cer",node,y("ic1"),v.ncer,v.Rcer);
 if(v.two){
   put("Lf",sub(node,w.vo),y("iLf"),v.RLf);
   put("Cf",y("vo"),y("icf"),v.Rcf);
   const r=v[kind==="clamp"?"Rdf":"Rd"],u=scale(y("idamp"),r);
   put("Cd",sub(w.vo,u),y("idamp"));put("Rd",u,y("idamp"),r);
 }
 if(v.Rsh>0&&["inductor","low","switch"].includes(v.side)){
   const cur=v.side==="inductor"?i:v.side==="low"?(y("iQ2")||y("iD2")):(y("iRsh")||y("iQ1"));
   put("R_SEN",drop||scale(cur,v.Rsh),cur,v.Rsh);
 }
 function rc(drive,tau){
   const pass=u=>{
     const out=[u];
     for(let j=1;j<drive.length;j++){
       const d=(w.t[j]-w.t[j-1])/tau, b=-Math.expm1(-d);
       if(d>0)u+=b*(drive[j-1]-u)+(1-b/d)*(drive[j]-drive[j-1]);
       out.push(u);
     }
     return out;
   };
   return pass(pass(0).at(-1)/-Math.expm1(-w.T/tau));
 }
 if(v.Rfs>0&&v.Cfs>0&&["winding","inductor","switch","low"].includes(v.side)){
   // Periodic steady state of the series RC filter driven by its actual terminal signal.
   // Piecewise-linear forced response, including repeated times at a switching edge.
   const drive=v.side==="winding"&&kind==="buckboost"?y("sw"):v.side==="winding"?sub(y("sw1")||y("vrect")||(kind==="boost"?y("vin"):null),kind==="boost"?y("sw"):node):
     drop?drop:v.Lsh>0?null:scale(v.side==="inductor"?i:v.side==="low"?y("iQ2")||y("iD2"):y("iRsh")||y("iQ1"),v.Rsh);
   if(drive){
     const cf=rc(drive,v.Rfs*v.Cfs),rf=sub(drive,cf),ir=scale(rf,1/v.Rfs);
     put("R_FIL",rf,ir,v.Rfs);put("C_FIL",cf,ir);
   }
 }
 const putDC=(id,V,r)=>{
   if(!finite(V))return;
   const I=r>0?Math.abs(V)/r:null;
   data[id]={V:Math.abs(V),pk:I,rms:I,W:I===null?null:r*I*I};
 };
 if(["op","gm"].includes(v.amp)&&v.R2>0&&v.C1>0&&w.vc){
   const heard=v.two&&v.fb==="first"?c.Vo:v.Vo;
   const div=P.electrical.divider(v,heard),ref=div.reference||0;
   const s=w.vc.map(a=>a*(v.kd||1)-ref+(real?P.chips(v).c.model.ped:0)),u=rc(s,v.R2*v.C1),r=sub(s,u),cur=scale(r,1/v.R2);
   put("R_COMP",r,cur,v.R2);
   put("C_COMP",u,cur);
   if(v.C2>0)put("C_POLE",s,scale(derivative(s),v.C2));
   if(!real&&v.amp==="op"&&v.R1>0){
     const res=(v.two&&v.fb!=="first"?w.vo:node).map(x=>(x-ref)*v.R1/(v.R1+(v.two&&v.fb==="split"?v.Rh:0)));
     put("R_top",res,scale(res,1/v.R1),v.R1);
     putDC("R_bot",ref,div.bottom);data.R_bot.value=div.bottom;
     if(v.two&&v.fb==="split")putDC("Rh",v.Rh*ref/div.bottom,v.Rh);
   }
 }
 if(real){
   const {c:ctl,g,q}=P.chips(v),{Vg}=pt,dr=v.Vdrg;
   putDC("ctl",Vg);putDC("clk",Vg);
   // Typical input power proxies. No inference about instantaneous supply current.
   // ISL73847SEH EC table IDDO. ISL74420SLH EC table IPVIN_OPER4.
   if(v.ic==="ISL73847SEH"){
     const I=.00039*2*pt.Io/v.N*(v.side==="winding"?v.Rwi:v.Rsh);
     putDC("R_IMON",I*10000,10000);
   }
   if(v.ck==="ISL74420SLH"&&v.mst==="leader"&&Math.abs(v.fck/1e6-1)<.01){
     data.clk.W=Vg*.022;
   }
   const dt=g.vdt*g.vdt*(1/v.Rdu+1/v.Rdl);
   data.drv={V:Vg,rms:null,pk:null,W:finite(pLoss.pack)?Math.max(0,pLoss.pack-dt):null};
   const split=[["R_UGH",v.Rgu,g.ugh],["R_UGL",v.Rgd,g.ugl],["R_LGH",v.Rgl,g.lgh],["R_LGL",v.Rgk,g.lgl]];
   for(const [key,R,r] of split){
     const path=R+r+q.rg, a=.5*v.Qg*dr*v.Fs/path;
     data[key]={V:dr*R/path,pk:dr/path,rms:Math.sqrt(a),W:a*R};
     const f=data[key.startsWith("R_U")?"Q1":"Q2"];
     if(finite(f.W))f.W+=a*q.rg;
   }
   const dv=v.Vo-(v.RLLg||0)*pt.Io, ib=dv/(v.Rtop+v.Rbot+(v.two&&v.fb==="split"?v.Rh:0));
   for(const [key,k] of [["R_top","Rtop"],["R_bot","Rbot"],["Rh","Rh"]])putDC(key,ib*v[k],v[k]);
   putDC("R_EN1",Vg*v.Ren1/(v.Ren1+v.Ren2),v.Ren1);putDC("R_EN2",Vg*v.Ren2/(v.Ren1+v.Ren2),v.Ren2);
   putDC("R_FB1",dr-v.Vpf,v.Rpf);putDC("R_FB2",v.Vpf,v.Rpg);
   putDC("R_DU",g.vdt,v.Rdu);putDC("R_DL",g.vdt,v.Rdl);
   putDC("C_BOOT",dr);putDC("C_PVCC",dr);putDC("C_AVCC",g.model.avcc);
   putDC("C_VDD",Vg);putDC("C_VDD2",Vg);putDC("C_PVIN",Vg);
   putDC("C_VCC",ctl.model.vcc);putDC("C_VREF",ctl.Vref[1]);
   putDC("R_SLOPE",ctl.model.islope*v.Rslp,v.Rslp);putDC("C_SLP",ctl.model.islope*v.Rslp);
   if(v.Rdrp>0){putDC("R_DROOP",v.RLLg*pt.Io*v.Rbot/v.Rdv,v.Rdrp);putDC("C_DROOP",ib*v.Rbot)}
   // Bound only. A held-low fault is not a nominal heat load.
   for(const [name,R] of [...ctl.fixed,...ctl.shared].filter(x=>x[0].startsWith("R_")).map(x=>[x[0],x[2]])){
     if(["R_PG","R_FLT","R_SYNC","R_PWM1","R_PWM2"].includes(name)){
       putDC(name,ctl.model.vcc,R);data[name].bound=true;
     }
   }
   if(v.ic==="ISL73847SEH"&&Math.abs(v.Fs/500000-1)<.01){
     data.ctl.W=Math.max(0,Vg*.012-data.R_SLOPE.W-data.R_IMON.W);
   }
   putDC("clk_VCC",3.3);
   for(const key of ["R_SDA","R_SCL"]){putDC(key,3.3,10000);data[key].bound=true}
 }
 return {pt,mu,data};
}
P.TASKS.psa=({kind,v,pt},tell)=>{
 const points=[],rows=[],push=(Vg,Io)=>{if(!points.some(a=>Math.abs(a.Vg-Vg)<1e-10&&Math.abs(a.Io-Io)<1e-10))points.push({Vg,Io})};
 push(pt.Vg,pt.Io);
 const lo=v.Iom,hi=v.Io;
 for(let j=0;j<=4;j++)for(const a of [lo,(lo+hi)/2,hi])push(v.Vg1+(v.Vg2-v.Vg1)*j/4,a);
 if(v.Vrip>v.Vg1&&v.Vrip<v.Vg2)push(v.Vrip,hi);
 for(const at of points){
   try{rows.push(P.collect(()=>sample(kind,v,at)).value)}
   catch(err){rows.push({pt:at,error:String(err.message||err),data:{}})}
   tell?.(rows.length/points.length);
 }
 return rows;
};
});

