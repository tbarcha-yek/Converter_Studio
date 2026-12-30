/* Shared measurement selection. Never change the fitted parts to move a probe. */
(()=>{
 'use strict';
 const U=self.UI,P=self.PCM,h=U.h,B=U.wbButton;
 const physical=k=>k==="Tm"||k==="Tdivider";
 U.exportModels=()=>{
   const v=U.R?.v,lib=P.LIBRARY;
   const own=!!(v&&U.S.design?.kind==="buck"&&v.ic&&P.has(v.Rdh)),fet=own&&lib.fet[v.iq];
   const vendor=fet&&lib.controller[v.ic]?.model&&lib.driver[v.ig]?.model;
   return [...vendor?[["chips","Renesas · embedded AC · B only"],["startup","Renesas · startup · no AC"]]:[],
     ["model","Studio model"],["reference","Studio · buffered reference · A only"],
     ...own?[["built","As built · conduction and timing"]]:[],...fet?[["caps","As built · FET capacitance"]]:[]];
 };
 U.injectionState=(level,choice)=>{
   const list=U.exportModels(),wanted=level||U.simLevel,model=list.find(([k])=>k===wanted)?.[0]||list[0][0];
   const r=U.R,v=r?.v||{},opt=r?.op?.opt||{},pref=U.simExport||{};
   const sense=opt.sense??(v.two?v.fb:"load"),split=Array.isArray(sense);
   const droop=!!opt.line,closed=!!r?.op?.comp,opto=v.amp==="opto";
   const board=(!split||(["gm","op"].includes(v.amp)&&v.Rh>0&&v.Ch>0&&!(droop&&v.amp==="op")));
   const supported=U.ready()?!!U.X.Tdivider:(!droop||U.S.design?.kind==="buck")&&(!split||sense.length>2);
   return Studio.injectionPlan({level:model,phase:pref.phase,plane:pref.plane,view:choice||U.W.cut||"Tv",
     closed,sense,opto,dividerSolved:supported,dividerPhysical:board});
 };
 U.updatePorts=()=>{
   const p=U.injectionState();
   U.refreshInjectionMarkers?.();
   if(U.S.page==="workbench")U.W.redraw?.();
   if(U.S.page==="report")U.refreshExport?.();
   U.saveWorkspace?.();
   return p;
 };
 // A different model is an explicit user decision. In particular the external
 // COMP node of the embedded controller does not expose its PWM command.
 U.selectInjection=(choice,next)=>{
   if(!physical(choice)&&choice!=="Tv")return false;
   const p=U.injectionState(),target=U.injectionState(p.model,choice);
   function apply(level){
     if(level)U.simLevel=level;
     U.W.cut=choice;
     if(physical(choice)){
       U.simExport.plane=choice==="Tm"?"command":"divider";
       if(U.S.page==="report")U.alignPlotPolarity();
       const phase=U.W.phaseView||U.kept("loop-phase")||"dc";
       if(phase!=="dc"&&(level||p.model)!=="reference")U.simExport.phase=phase==="raw"?"raw":"studio";
       if(phase==="raw"&&(level||p.model)==="reference"){
         U.W.phaseView="signed";U.keep("loop-phase","signed");
       }
     }
     U.updatePorts();
     if(typeof next==="function")next();
     return true;
   }
   if(!physical(choice)||target.active)return apply();
   const alternative=choice==="Tm"?"reference":p.model==="startup"?"chips":"model";
   const can=U.injectionState(alternative,choice).active;
   const why=!p.closed?"This operating point has no usable closed voltage loop.":
     p.model==="startup"?"Startup is a transient run. An AC measurement requires a different circuit.":
     p.model==="chips"&&choice==="Tm"?"The embedded Renesas controller connects the amplifier to the PWM internally. A source on COMP would measure a different path.":
     p.model==="reference"&&choice==="Tdivider"?"The buffered reference circuit places its source at the PWM command.":
     "The selected circuit cannot provide an analytical and exported pair at this feedback input.";
   const embedded=can&&choice==="Tdivider"&&alternative==="model"&&U.exportModels().some(([k])=>k==="chips");
   const d=U.dialog(can?"Switch the simulation circuit?":"Measurement unavailable",
     h("p",why),embedded?h("p","Select the embedded Renesas AC model or the generic Studio model for B. Both use the same sense tap and preserve the fitted component values."):can?h("p","Use "+Studio.circuitNames[alternative]+" for "+target.prefix+" · "+target.name+"? This changes the SIMPLIS model and selects the same port in Studio. Your component values stay fixed."):null,
     alternative==="reference"&&can?h("p.dim","This reference uses an analytical controller, buffered voltage sensing, discrete capacitor branches and the signed −VCA/VC probe. It does not include the Renesas controller model."):null,
     h("div.row",B(can?"Cancel":"Close",()=>d.close(),".btn"),embedded?B("Use Renesas AC",()=>{d.close();apply("chips")},'.btn'):null,can?B("Use "+Studio.circuitNames[alternative],()=>{d.close();apply(alternative)},'.btn.main'):null));
   d.classList.add("port-choice");
   return false;
 };
 U.chooseModel=level=>{
   if(!U.exportModels().some(([k])=>k===level))return;
   const old=U.injectionState(),only=level==="chips"?"Tdivider":level==="reference"?"Tm":null;
   U.simLevel=level;
   if(level==="startup"){U.W.cut="Tv";U.updatePorts();return}
   const choice=only||old.key;
   const proposed=U.injectionState(level,choice);
   const key=proposed.active?choice:proposed.command?"Tm":null;
   if(key){
     U.W.cut=key;U.simExport.plane=key==="Tm"?"command":"divider";
     U.alignPlotPolarity();
     if(old.key!==key)U.say(Studio.circuitNames[level]+" uses "+(key==="Tm"?"A · Command":"B · Divider")+". Both views updated.");
   }else U.W.cut="Tv";
   U.updatePorts();
 };
 U.alignPlotPolarity=()=>{
   const current=U.W.phaseView||U.kept("loop-phase")||"dc";
   if(current==="dc")return;
   U.W.phaseView=U.injectionState().signed?"signed":"raw";U.keep("loop-phase",U.W.phaseView);
 };
 U.showPortMap=()=>{
   if(U.S.page!=="workbench")U.go("workbench");
   if(U.W.zoom&&U.W.zoom!=="circuit")U.W.toggleZoom(U.W.zoom);
   const board=document.querySelector(".wb-stage .cxBoard");
   board?.showInjections?.();
   board?.scrollIntoView({block:"nearest"});
 };
})();
