namespace Studio {
  export const areas:[string,string[]][]=[
    ["Design",["workbench","need","real","stage","current"]],
    ["Analyze",["diagram","plant","voltage","impedance","map"]],
    ["Verify",["step","filter","worst","stress"]],
    ["Report",["report"]]
  ];
  export const tools:Record<string,string>={
    workbench:"Circuit",need:"Requirements",real:"Real parts",stage:"Power stage",current:"Current loop",
    diagram:"Control diagram",plant:"Plant",voltage:"Voltage loop",impedance:"Output impedance",map:"Line & load",
    step:"Load step",filter:"Input filter",worst:"Worst case",stress:"Parts stress",report:"Report"
  };
  const area=(id:string)=>areas.findIndex(([,items])=>items.includes(id));
  function button(title:string,action:()=>void){
    const b=document.createElement("button"),caption=document.createElement("span");
    caption.textContent=title;b.type="button";b.onclick=action;
    b.append(caption,document.createElement("span"));
    return b;
  }
  function badge(b:HTMLButtonElement,status=0){
    if(b.lastElementChild)b.lastElementChild.className=status?"flag "+(status===2?"bad":"warn"):"";
  }
  function initNav(u:Editor,nav:HTMLElement){
    const group=u.h("div.cs-families",{"aria-label":"Workspaces"}),list=u.h("div.cs-pages");
    const select=document.createElement("select");
    select.className="cs-jump";select.setAttribute("aria-label","Current tool");select.onchange=()=>u.go(select.value);
    areas.forEach(([name,pages],i)=>{
      const g=button(name,()=>u.go(i===0&&!u.R.v?"need":pages[0]!));
      g.dataset.group=String(i);group.append(g);
      const options=document.createElement("optgroup");
      options.label=name;
      pages.forEach(id=>{
        const tool=button(tools[id]!,()=>u.go(id));tool.dataset.page=id;list.append(tool);
        options.append(new Option(tools[id],id));
      });
      select.append(options);
    });
    list.append(u.wbButton("SIMPLIS",()=>document.querySelector(".sx-box")?.scrollIntoView({block:"start"}),".cs-quick"),
      u.wbButton("Notebook",()=>u.learnBook(u.W.part),".cs-quick"));
    nav.append(group,list,select,u.h("div.cs-project",
      u.wbButton("Open",()=>u.openFile(),"#cs-open","Open a project  ·  Ctrl+O"),
      u.wbButton("Save",()=>u.saveProject(),"#cs-save","Save project file  ·  Ctrl+S"),
      u.h("span#cs-rev",{title:"Revision of the design and operating point"})));
  }
  function installExamples(u:Editor){
    const data=document.getElementById("studio-examples")?.textContent;
    const examples:Project[]=data?JSON.parse(data):[];
    const labels=[
      "Single-phase buck","Two-phase buck","Two-switch forward","Two-switch forward with CT",
      "Center-tapped push-pull","Buck with second LC","Active-clamp forward","Four-phase buck · 0.8 V"
    ];
    const notes=["200 kHz · Tm reference","ISL73847 · 4 mΩ DCR per phase","Direct sensing","1:100 CT · synchronous rectifiers",
      "Primary polarity","Split feedback","Clamp and LC damping","ISL74420 · 1 mΩ DCR per phase"];
    u.exampleNames=examples.map((x,i)=>[labels[i],notes[i],x.design.name,x.at?.Vg+" V",x.design.spec.Vo+" V",x.at?.Io+" A"].join(" ")).join(" ");
    u.showExamples=()=>{
      const list=u.h("div.cs-examples");
      const dlg=u.dialog("SIMPLIS examples",
        u.h("p.dim","Open a design, select a part on the schematic and edit its values. Undo returns to your previous project."),
        list,u.wbButton("Close",()=>dlg.close(),".btn"));
      examples.forEach((x,i)=>{
        const b=u.wbButton("",()=>{dlg.close();u.loadProject(x);},".btn");
        b.append(u.h("span",u.h("strong",labels[i]??x.design.name),u.h("small",notes[i])),
          u.h("span",x.at?x.at.Vg+" V → "+x.design.spec.Vo+" V  ·  "+x.at.Io+" A":""));
        list.append(b);
      });
    };
  }
  export function install(u:Editor,p:Domain):void {
    installEditor(u,p);installAnalysis(u,p);installFiles(u,p);installExamples(u);installWorkbench(u);
    u.order=areas.flatMap(q=>q[1]);
    u.navigation=(nav,flags)=>{
      if(!nav.firstChild)initNav(u,nav);
      const active=area(u.S.page);
      nav.querySelectorAll<HTMLButtonElement>("[data-group]").forEach((b,i)=>{
        b.setAttribute("aria-pressed",String(i===active));b.disabled=i!==0&&!u.R.v;
        badge(b,Math.max(...areas[i]![1].map(k=>flags[k]||0)));
      });
      nav.querySelectorAll<HTMLButtonElement>("[data-page]").forEach(b=>{
        const k=b.dataset.page!;
        b.hidden=area(k)!==active||active===3;
        if(k===u.S.page)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
        b.disabled=!u.R.v&&k!=="need";badge(b,flags[k]);
      });
      const sel=nav.querySelector<HTMLSelectElement>(".cs-jump")!;
      sel.value=u.S.page;sel.disabled=!u.R.v;
      nav.querySelectorAll<HTMLElement>(".cs-quick").forEach(b=>b.hidden=active!==3);
      nav.querySelector<HTMLElement>("#cs-rev")!.textContent=u.projectRevision();
    };
  }
}
