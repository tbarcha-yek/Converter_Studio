// The child document inherits the opener's origin even for a local file.
// Only the main document owns electrical state and executes the solver.
namespace Studio {
 type LiveMode="Tv"|"Tm"|"Tdivider";
 type Data={f:number[];stable:boolean;gm?:number;wave?:{t:ArrayLike<number>;probes:Signals};lowAngle?:Partial<Record<LiveMode,number>>;cross:ScopeSpec["cross"]}&Partial<Record<LiveMode,unknown>>;
 type Reading={cross:ScopeSpec["cross"];gm?:{db:number;f:number}};
 type Control={X:Data|null;Xold:boolean;ready():boolean;projectRevision():string;
   S:{page:string;pt:Bias;design:Inputs};version:number;
   R:{v:Fitted|null;err?:string};W:{channels:string[];cut:LiveMode;phaseView:string;redraw?:()=>void};
   run:(name:string,job:Bag,lane:string)=>Promise<Reading>;stop:(lane:string)=>void;
   injectionState:(level?:string,choice?:LiveMode)=>{view:LiveMode;active:boolean;tap:string;model:string;modelName:string;blocked:boolean;matched:boolean;ratio:string;fault?:string};
   selectInjection:(cut:LiveMode)=>boolean;simExport:{phase:string};updatePorts:()=>void;keep:(k:string,v:string)=>void;
   loopPhase:(a:unknown,shift:number)=>number[];dB:(a:unknown)=>number[];
   say:(message:string)=>void;saveWorkspace:()=>void;look:(b:Bias)=>void;
   oscillator:(host:HTMLElement,w:NonNullable<Data["wave"]>,channels:string[],actions:{state:Bag;add:(s:string)=>void;remove:(s:string)=>void;cursor:(t:number)=>void})=>{dispose:()=>void};
   Plot:new(host:HTMLElement,opts:Bag)=>{set:(s:unknown)=>void;obs:ResizeObserver};
   impedanceData:(v:Fitted,k:string,x:Data,options:unknown)=>unknown;
   impedanceSpec:(d:unknown,k:string,compact:boolean)=>{panels:{h:number}[]}|null;
 };
 let live:{win:Window;update:()=>void;close:()=>void;view:(v:string)=>void}|undefined;
 export function refreshLive(){live?.update();}
 export function openLive(u:Control,initial="loop"){
   if(live&&!live.win.closed){live.view(initial);live.win.focus();return;}
   live?.close();
   const child=window.open("","_blank","popup,width=1100,height=815,resizable=yes,scrollbars=yes");
   if(!child){u.say("Your browser blocked the plot window. Allow pop-ups for this local file and try again.");return;}
   const doc=child.document;
   doc.title="Live plots · Converter Studio";doc.documentElement.lang="en";doc.documentElement.dataset.theme="dark";
   for (const id of ["base-styles","osc-styles","preview8-styles"]){
     const css=document.getElementById(id);if(css)doc.head.append(css.cloneNode(true));
   }
   doc.body.className="live8";
   function element<K extends keyof HTMLElementTagNameMap>(tag:K,cls="",text=""){
     const node=doc.createElement(tag);node.className=cls;node.textContent=text;return node;
   }
   function pick(label:string,options:string[][]){
     const el=element("select");el.setAttribute("aria-label",label);
     for(const [k,v] of options)el.add(new Option(v,k));return el;
   }
   const header=element("header"),brand=element("b","","Converter Studio"),name=element("strong"),status=element("span","l8-dot","Live");
   const nav=element("div","l8-nav"),tabs=element("div","l8-tabs"),strip=element("div","l8-strip"),area=element("main"),plot=element("div","l8-plot"),scope=element("div","l8-osc"),footer=element("footer"),ref=element("span"),note=element("span");
   header.append(brand,name,status);area.append(plot,scope);footer.append(ref,note);
   const cut=pick("Loop measurement",[["Tv","Tᵥ · Design"],["Tm","A · Command"],["Tdivider","B · Divider"]]);
   const phase=pick("Phase display",[["dc","DC 180°"],["signed","Signed T"],["raw","Raw return"]]);
   const hold=element("button","","Pin reference"),bias=element("form","l8-bias"),vin=element("input"),amps=element("input");
   for(const [el,title] of [[vin,"Input V"],[amps,"Load A"]] as const){
     const label=element("label","",title);el.type="number";el.step="any";el.required=true;label.append(el);bias.append(label);
   }
   const apply=element("button","","Apply");bias.append(apply);
   nav.append(tabs,cut,phase,hold,bias);doc.body.replaceChildren(header,nav,strip,area,footer);
   let mode=initial,key="",generation=0,disposed=false,timer=0,rendered:Data|null=null;
   let disposePlot=()=>{},disposeOsc=()=>{};
   let snapshot:{data:Data;fs:number;label:string;port:string}|undefined;
   let lastBias="",oscState:Bag={};
   const hz=(n:number)=>n>=1e6?+(n/1e6).toPrecision(5)+" MHz":n>=1e3?+(n/1e3).toPrecision(5)+" kHz":+n.toPrecision(5)+" Hz";
   const show=(v:string)=>{mode=v;key="";update();};
   for(const [id,label] of [["loop","Loop"],["scope","Scope"],["both","Both"],["z","Impedance"]] as const){
     const b=element("button","",label);b.dataset.key=id;b.onclick=()=>show(id);tabs.append(b);
   }
   function stop(){
     if(disposed)return;
     disposed=true;clearInterval(timer);generation++;disposePlot();disposeOsc();u.stop("live-port");
     window.removeEventListener("pagehide",detach);
     if(live?.win===child)live=undefined;
   }
   function detach(){
     stop();
     if(!child!.closed){doc.body.replaceChildren(element("p","l8-message","Studio closed. Reopen Live plots from the main file."));}
   }
   child.addEventListener("pagehide",stop,{once:true});
   window.addEventListener("pagehide",detach,{once:true});
   function metric(label:string,text:string,warn=false){
     const block=element("div",warn?"l8-warn":"");block.append(element("span","",label),element("b","",text));strip.append(block);
   }
   function update(){
    if(disposed)return;
    if(child!.closed){stop();return;}
    if(!u.S.design||!u.R?.v||!u.S.pt||!u.ready()||!u.X||u.S.page==="choose"){
      if(key==="wait"&&status.textContent===(u.Xold?"Solving":"Paused"))return;
      generation++;disposePlot();disposeOsc();disposePlot=disposeOsc=()=>{};key="wait";rendered=null;
      plot.hidden=false;scope.hidden=true;area.dataset.mode="loop";strip.replaceChildren();
      cut.disabled=phase.disabled=apply.disabled=hold.disabled=true;
      name.textContent=u.S.design?.name||"Live plots";status.textContent=u.Xold?"Solving":"Paused";
      ref.textContent="";note.textContent="";scope.replaceChildren();
      plot.replaceChildren(element("p","l8-message",u.Xold?"Calculating response…":u.R?.err||"Waiting for a valid operating point in Studio."));return;
    }
    const v=u.R.v,x=u.X,plan=u.injectionState(),port=plan.view,pt=u.S.pt,w=u.W;
    const phaseMode=w.phaseView||"dc",next=[u.version,port,phaseMode,plan.tap,plan.model,mode,w.channels?.join(","),u.S.design.name].join("|");
    if(rendered===x&&key===next)return;
    const id=++generation;
    key=next;rendered=x;disposePlot();disposeOsc();disposePlot=disposeOsc=()=>{};
    plot.replaceChildren();scope.replaceChildren();strip.replaceChildren();
    const rev=u.projectRevision(),context=rev+" · "+pt.Vg+" V / "+pt.Io+" A",pin=[port,plan.tap,plan.model,u.S.design.kind].join("/");
    name.textContent=u.S.design.name+" · "+rev;status.textContent=x.stable?"Live":"Unstable";status.classList.toggle("l8-warn",!x.stable);
    const binding=[pt.Vg,pt.Io,rev].join("|");
    if(binding!==lastBias){
      vin.value=String(pt.Vg);amps.value=String(pt.Io);lastBias=binding;
    }
    vin.min=String(v.Vg1);vin.max=String(v.Vg2);amps.min=String(Math.max(.01*v.Io,v.Iom));amps.max=String(v.Io);
    apply.disabled=false;
    for(const item of Array.from(tabs.children))item.setAttribute("aria-pressed",String((item as HTMLElement).dataset.key===mode));
    const both=mode==="both",loop=mode==="loop"||both,osc=mode==="scope"||both;
    area.dataset.mode=mode;plot.hidden=mode==="scope";scope.hidden=!osc;
    cut.hidden=phase.hidden=hold.hidden=!loop;
    cut.disabled=phase.disabled=false;cut.value=port;phase.value=phaseMode;
    for(const a of Array.from(cut.options))a.disabled=a.value!=="Tv"&&!u.injectionState(undefined,a.value as LiveMode).active;
    phase.options[2]!.disabled=plan.matched&&plan.model==="reference";
    note.textContent=loop?(port==="Tv"?"Analytical design loop":plan.ratio+" · "+plan.tap+" · "+plan.modelName):osc?"One steady-state period · shared probe list":"Output network · load node";
    ref.textContent=context;
    hold.textContent=snapshot?"Clear reference":"Pin reference";
    hold.disabled=!snapshot&&(!x[port]||plan.blocked);
    hold.onclick=()=>{if(rendered!==x||!u.ready()||u.X!==x)return;snapshot=snapshot?undefined:{data:x,fs:v.Fs,label:context,port:pin};show(mode);};
    function base(){
     strip.replaceChildren();metric("Bias",pt.Vg+" V / "+pt.Io+" A");metric("Switching",hz(v.Fs));
     if(typeof x.gm==="number"&&Number.isFinite(x.gm))metric("Sampled GM",x.gm.toFixed(2)+" dB",x.gm<6);
    }
    base();
    if(osc){
      if(!x.wave?.probes)scope.textContent="No periodic waveforms available.";
      else{
        const wave=x.wave,{channels,probes}=scopeRecords(wave.probes,w.channels||[]);
        if(!channels.length)channels.push(...["vo",probes.iL1?"iL1":probes.iL?"iL":"im"].filter(k=>!!probes[k]));
        const change=(ids:string[])=>{
          if(u.X!==x||!ids.length)return;
          if(ids.length>6){note.textContent="Remove a trace before adding a seventh.";return;}
          w.channels=ids;u.saveWorkspace();w.redraw?.();update();
        };
        const local=u.oscillator(scope,{...wave,probes},channels,{state:oscState,add:k=>change([...channels,k]),remove:k=>change(channels.filter(p=>p!==k)),cursor:()=>{}});
        disposeOsc=()=>local.dispose();
      }
    }
    if(mode==="z"){
      try{
        const data=u.impedanceData(v,u.S.design.kind,x,u.S.design.extra.impedance),spec=u.impedanceSpec(data,"load",true);
        if(!spec)throw Error("This topology has no load-node impedance plot.");
        const plt=new u.Plot(plot,{toggle:true});
        const resize=()=>{if(spec.panels[0])spec.panels[0].h=Math.max(200,plot.clientHeight-110);plt.set(spec);};
        const ro=new ResizeObserver(resize);ro.observe(plot);resize();
        disposePlot=()=>{ro.disconnect();plt.obs.disconnect();};
      }catch(e){plot.textContent=e instanceof Error?e.message:"Impedance unavailable";}
      return;
    }
    if(!loop)return;
    if(plan.blocked||!x[port]){plot.textContent=plan.fault||"This measurement is unavailable.";return;}
    const axis=phaseAxis(phaseMode,x.lowAngle?.[port]);
    const read=(d:Data,fs:number):ScopeSeries=>({f:d.f,gain:u.dB(d[port]),phase:u.loopPhase(d[port],axis.shift),end:fs/2});
    const current=read(x,v.Fs);
    let baseline:ScopeSeries|undefined;
    if(snapshot){
       if(snapshot.port===pin&&snapshot.data[port]){
        baseline=read(snapshot.data,snapshot.fs);ref.textContent="Dashed reference · "+snapshot.label;
       }else ref.textContent="Reference hidden · different topology or measurement";
    }
    function draw(r?:Reading){
      if(id!==generation||u.X!==x||!u.ready()||disposed)return;
      disposePlot();disposePlot=dualScope(plot,{...current,baseline,phaseAxis:axis,cross:r?.cross,stable:x.stable});
      if(!r)return;
      const {rows,first,closest}=StudioTrace.crossingRows(r.cross);
      base();metric("First fall",first?hz(first.f):"—");
      metric("Min clearance",closest?closest.clearance.toFixed(2)+"°":"—",!!closest&&closest.clearance<45);
      if(r.gm)metric("Bode GM",r.gm.db.toFixed(2)+" dB",r.gm.db<6);
      metric("Crossings",String(rows.length),rows.length>1);
    }
    if(port==="Tv")draw({cross:x.cross});
    else{
      draw();
      u.run("wbTm",{which:port,kind:u.S.design.kind,v,pt:{...pt},min:x.f[0],max:v.Fs*.499999},"live-port").then(draw).catch(e=>{
        if(id===generation&&!disposed&&e.message!=="replaced")note.textContent="Crossings unavailable";
      });
    }
   }
   cut.onchange=()=>{u.selectInjection(cut.value as LiveMode);update();};
   phase.onchange=()=>{u.W.phaseView=phase.value;u.keep("loop-phase",phase.value);
     const p=u.injectionState();
     if(p.matched&&p.model!=="reference"&&phase.value!=="dc")u.simExport.phase=phase.value==="raw"?"raw":"studio";
     u.updatePorts();update();};
   bias.onsubmit=e=>{e.preventDefault();if(u.ready()&&bias.reportValidity())u.look({Vg:vin.valueAsNumber,Io:amps.valueAsNumber});};
   live={win:child,update,close:stop,view:show};
   timer=window.setInterval(update,250);update();child.focus();
 }
}
