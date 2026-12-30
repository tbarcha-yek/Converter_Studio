// Navigation, part search and local comparison controls. The UI can rebuild the active
// page while a worker is running, so result selection looks up the live workspace.
namespace Studio {
  type Row={name:string;hint:string;group:string;keywords?:string;go:()=>void};
  type Rule={page:string;ok:string;text:string};
  export type CanvasPart={label:string;key:string;terms?:string};
  export interface Editor {
    injections:()=>void;
    reviewChecks():Rule[]; wbSelect(key:string,title?:string):void;
    rich(text:string):string;
    jumpPart:(key:string,label:string)=>void;
    findItem:(mode?:"all"|"parts"|"tools")=>void;
    openChecks:()=>void; sizing:()=>void; goSim:()=>void;
    showVitals:()=>void;
    listParts:()=>CanvasPart[]; exampleNames?:string;
  }
  const partLabels:Record<string,string>={
    RL:"DCR · Inductor winding",Rwi:"DCR · Winding sense",L:"L · Power inductor",Vg:"VIN · Input supply",
    Io:"Load · Output current",C:"COUT · Output capacitor bank",Ccer1:"MLCC · Ceramic bank",Rsh:"Rs · Current shunt",
    Lf:"Lf · Second-stage inductor",Cf:"Cf · Second-stage capacitor",Rfs:"Rf · Sense filter",Cfs:"Cf · Sense filter",
    R2:"R2 · Compensation resistor",C1:"C1 · Compensation capacitor",C2:"C2 · Compensation pole",
    Ccl:"Ccl · Clamp capacitor",Ri:"Current sensing",Se:"Slope compensation",driver:"Gate driver",
    controller:"PWM controller",switches:"Power switches",rectifiers:"Output rectifiers",Np:"Power transformer",
    Rtop:"Feedback · Top resistor",Rbot:"Feedback · Bottom resistor"
  };
  export function partName(k:string,label:string){return partLabels[k]||label.split(" · ")[0]||k}
  const tagWords:Record<string,string>={
    C:"capacitors quantity esr esl bulk count",Ccer1:"ceramic cap count quantity esr esl",L:"inductance ripple",
    RL:"dc resistance copper loss winding",Rwi:"dc resistance copper",Rsh:"sense resistor shunt",Lf:"post filter dcr",
    R2:"compensator feedback error amplifier",controller:"controller ic phases",switches:"transistor mosfet gan"
  };
  const aliases:Record<string,string>={need:"specifications voltage load frequency phases converter topology",real:"EPC Renesas IC losses",current:"slope ramp current sensing",diagram:"transfer functions",plant:"input impedance AC",voltage:"bode gain margin phase margin crossover stability compensation",impedance:"PDN ESR ESL capacitor bank target output impedance",worst:"tolerances Monte Carlo corners",report:"export print pdf BOM csv Python MATLAB"};
  export function installWorkbench(u:Editor) {
    const h=u.h,B=u.wbButton;
    const close=(d:HTMLDialogElement)=>B("Close",()=>d.close(),".btn");
    u.sizing=()=>{
      if(!u.S.design||!u.R.v)return;
      const fixed=!!u.S.design.fixed;
      const d=u.dialog("Component sizing",h("p",fixed?
        "Parts are held. New targets keep the fitted values. You can still edit individual parts.":
        "Auto sizing is on. Changing one input can resize other parts, including the feedback network. The Changes tab lists those adjustments."),
        h("div.cs-tip",h("strong","Changing one part at a time"),h("p","Set a baseline, then hold the fitted parts. Bank totals and operating results still update. Resume auto sizing to keep manual overrides and recalculate the rest.")),
        h("div.row",B(fixed?"Resume auto sizing":"Hold fitted parts",()=>{d.close();if(fixed)u.unfix();else u.fix()},".btn.main"),
          B("Review baseline",()=>{d.close();document.getElementById("wb-changes")?.click()},".btn")));
      d.append(close(d));d.classList.add("cs-action");
    };
    u.openChecks=()=>{
      if(!u.S.design)return;
      const body=h("div.cs-audit-rows"),status=h("p.dim"),d=u.dialog("Design checks",status,body);
      d.classList.add("cs-checks");d.append(close(d));
      const revision=u.projectRevision(),link=(id:string)=>()=>{d.close();u.go(id)};
      let seen="";
      function refresh(){
        if(!d.open)return;
        const checks=u.reviewChecks(),state=u.cornerState;
        const key=JSON.stringify([checks,state]);if(seen===key)return;
        if(revision!==u.projectRevision()){d.close();return;}
        seen=key;
        const order=["bad","warn","info","ok"],labels=["Needs attention","Advisories","Notes","Passed"];
        status.textContent=state==="pending"?"Checking input and load corners… Results update here.":state==="complete"?"Line and load checks complete. Run Worst case separately to include component tolerances.":state==="failed"?"Corner analysis failed. "+u.cornerError:"Only available model checks are shown.";
        if(state==="complete"&&checks.some(q=>q.text.startsWith("**Tolerance search**")))status.textContent="Line and load checks complete. Tolerance results are listed separately below.";
        const focus=(document.activeElement as HTMLElement)?.dataset.check;
        const open=Array.from(body.querySelectorAll("details"),g=>g.open);
        body.replaceChildren();
        for(const [i,rank] of order.entries()){
          const list=checks.filter(q=>q.ok===rank);
          if(!list.length)continue;
          const group=h("details",{"data-group":rank,open:open[body.childElementCount]??(i<2||list.length===checks.length)},h("summary",labels[i]+" · "+list.length));
          list.forEach((q,j)=>{
            const line=h("div.cs-rule",h("div",{html:u.rich(q.text)}));
            const button=B(tools[q.page]||q.page,link(q.page),".link");
            button.dataset.check=rank+j;
            line.append(button);group.append(line)
          });
          body.append(group);
        }
        if(!checks.length)body.append(h("p","No checks are available for the current design."));
        if(focus)body.querySelector<HTMLButtonElement>('[data-check="'+focus+'"]')?.focus({preventScroll:true});
      }
      refresh();const timer=window.setInterval(refresh,500);
      d.addEventListener("close",()=>clearInterval(timer),{once:true});
    };
    u.showVitals=()=>{
      const d=u.dialog("Operating point");
      const rows=h("div.cs-point");
      for(const btn of Array.from(document.querySelectorAll<HTMLButtonElement>("#vitals button.wb-stat,#vitals button.wb-bias"))){
        const b=B("",()=>{d.close();btn.click()},".btn");
        for(const el of Array.from(btn.children))b.append(el.cloneNode(true));
        rows.append(b);
      }
      const checks=B("Design checks",()=>{d.close();u.openChecks()},".btn");
      const refresh=()=>{
        const status=document.querySelector("#vitals .cs-status");
        checks.textContent=status?.getAttribute("aria-label")||"Design checks";
        checks.className="btn cs-alert "+(status?.classList.contains("bad")?"bad":status?.classList.contains("warn")?"warn":"");
      };
      refresh();const timer=window.setInterval(refresh,500);
      d.addEventListener("close",()=>clearInterval(timer),{once:true});
      d.append(rows,checks,close(d));
    };
    u.findItem=(mode="all")=>{
      if(document.querySelector("dialog[open]"))return;
      const search=document.createElement("input");
      search.type="search";search.placeholder="Find a part, tool or action";search.autocomplete="off";
      search.setAttribute("aria-label",search.placeholder);
      const rows=h("div.cs-find-rows"),count=h("small",{role:"status"}),tabs=h("div.cs-find-tabs"),
        dlg=u.dialog("Find in Converter Studio",search,tabs,rows,h("div.cs-find-foot",count,h("span","↑ ↓   Select     Enter   Open     Esc   Close")));
      dlg.classList.add("cs-find");
      dlg.querySelector("h3")!.append(B("Close",()=>dlg.close(),".link"));
      const items:Row[]=[];
      const ready=!!u.R.v, available=!!u.S.design;
      if(ready)items.push({name:"VOUT · Output setpoint",keywords:"output voltage Vo",hint:"Requirements",group:"Parts",go:()=>u.jumpPart("Vo","VOUT · Output setpoint")});
      if(ready)for(const part of u.listParts()){
        const {label,key}=part;
        const name=partName(key,label);
        items.push({name,keywords:key+" "+label+" "+(tagWords[key]??"")+" "+(part.terms??""),hint:label===name?"In circuit":label,group:"Parts",go:()=>u.jumpPart(key,label)});
      }
      for(const [name,ids] of areas) for(const id of ids){
        if(!ready&&id!=="need")continue;
        if(!available)continue;
        items.push({name:tools[id]!,hint:name,keywords:aliases[id],group:"Tools",go:()=>u.go(id)});
      }
      function action(name:string,hint:string,go:()=>void,keys?:string){items.push({name,hint,go,keywords:keys,group:"Actions"})}
      if(ready){
        action("SIMPLIS export","Schematic, netlist and loop comparison",u.goSim,"Renesas bode gain compare import trace startup");
        action("Compare injections","Loop phase, probe locations and margins",u.injections,"divider command Tv Tm raw signed 180 degrees frequency Bode");
        action("Design checks","Advisories and limits",u.openChecks,"warnings violations");
        action("Component sizing","Hold parts or resume automatic sizing",u.sizing,"freeze lock manual fixed");
        action("Equations and notebook","Selected component",()=>u.learnBook(u.W.part),"learn formulas");
        action("Review baseline","Compare or restore",()=>document.getElementById("wb-changes")?.click(),"changes");
      }
      action("Load example","Eight complete projects",u.showExamples,"sample tutorial four phase 4-phase 4 phase "+u.exampleNames);
      action("New design","Choose a topology",()=>u.go("choose"));
      action("Open project","From a file",u.openFile);
      if(available)action("Save project","Download a local copy",u.saveProject);
      const views=[["all","All"],["parts","Parts"],["tools","Tools & actions"]] as const;
      if(mode==="parts"&&!items.some(t=>t.group==="Parts"))mode="all";
      const buttons=views.map(([k,t])=>{
        const b=B(t,()=>{mode=k;render();search.focus()});
        if(k==="parts"&&!items.some(t=>t.group==="Parts"))b.hidden=true;
        tabs.append(b);return b;
      });
      let current=0,options:HTMLButtonElement[]=[];
      function select(i:number){
        if(!options.length)return;
        current=(i+options.length)%options.length;
        options.forEach((b,n)=>b.classList.toggle("active",current===n));
        options[current]?.scrollIntoView({block:"nearest"});
      }
      function render(){
        buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(views[i]![0]===mode)));
        const query=search.value.toLowerCase().trim(), terms=query.split(/\s+/);
        const matches=items.filter(q=>mode==="all"||((mode==="parts")===(q.group==="Parts"))).filter(q=>terms.every(t=>
          (q.name+" "+q.hint+" "+(q.keywords||"")).toLowerCase().includes(t)));
        if(query)matches.sort((a,b)=>Number(!a.name.toLowerCase().startsWith(query))-Number(!b.name.toLowerCase().startsWith(query)));
        current=0;rows.replaceChildren();
        options=matches.map((q,i)=>{
          const el=B("",()=>{dlg.close();q.go()},".cs-option");
          el.append(h("span",h("b",q.name),h("small",q.hint)),h("span",q.group));
          el.onfocus=()=>select(i);rows.append(el);return el;
        });
        if(!matches.length)rows.append(h("p.dim",mode==="all"?"No matches. Try a part reference or a tool name.":"No matches. Try searching All."));
        count.textContent=options.length+(options.length===1?" result":" results");select(0);
      }
      search.oninput=render;
      dlg.addEventListener("keydown",e=>{
        if(e.key==="Escape"){e.preventDefault();e.stopPropagation();dlg.close();return}
        if(e.key==="ArrowDown"||e.key==="ArrowUp"){
          e.preventDefault();select(current+(e.key==="ArrowDown"?1:-1));search.focus({preventScroll:true});
        }else if(e.key==="Enter"&&e.target===search){e.preventDefault();options[current]?.click()}
      });
      render();search.focus();
    };
    document.addEventListener("keydown",e=>{
      if(document.querySelector("dialog[open]"))return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!e.altKey){
        e.preventDefault();if(!e.repeat)u.findItem();
      }
    });
  }
}
