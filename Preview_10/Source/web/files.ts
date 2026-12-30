namespace Studio {
  const prefix="converter-studio-layout-preview:";
  const maxBytes=8*1024*1024;
  const lowLine="Legacy inputs opened at low line and full load. Verify the operating point before comparison.";
  export function installFiles(u:Editor,p:Domain):void {
    const h=u.h,B=u.wbButton,s=u.S,w=u.W;
    let last="",warned=false,request=0;
    u.keep=(key,x)=>{
      try{localStorage.setItem(prefix+key,JSON.stringify(x));return true;}
      catch{return false;}
    };
    u.kept=k=>{
      try{const t=localStorage.getItem(prefix+k);return t?JSON.parse(t):null;}
      catch{return null;}
    };
    function message(label:string,detail:string):false {
      const d=u.dialog(label,h("p",{text:detail}),B("Close",()=>d.close(),".btn.main"));
      return false;
    }
    const validate=()=>{
      const invalid=Array.from(document.querySelectorAll<HTMLInputElement>('input[aria-invalid="true"]')).find(q=>q.getClientRects().length);
      if(!invalid)return true;
      invalid.focus();
      u.say("Download paused. Fix the highlighted entry or press Escape to keep the previous value.");
      return false;
    };
    function download(name:string,text:string,type="text/plain"){
      if(!validate())return;
      const a=document.createElement("a");
      a.download=name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,"-");
      try{
        const url=URL.createObjectURL(new Blob([text],{type}));
        a.href=url;document.body.append(a);
        try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);}
      }catch{message("Download unavailable","Your browser could not start the download. Check local file permissions.");}
    }
    u.save=download;
    u.projectRevision=()=>s.design?revision(s.design,s.pt):"";
    u.snapshotProject=()=>{
      if(!s.design)throw Error("Select a design first.");
      return capture(s.design,w.base??s.design,s.pt,u.R?.v,currentView(u));
    };
    u.saveProject=()=>{
      if(!s.design||!validate())return;
      const data=u.snapshotProject(), file=data.design.name.trim()||"Project";
      u.save(file+".studio.json",JSON.stringify(data,null,2),"application/json");
    };
    function storageStatus(working:boolean){
      const badge=document.getElementById("cs-save");
      if(badge){
        badge.classList.toggle("cs-unavailable",!working);
        badge.title=working?"Save project file  ·  Ctrl+S":"Local recovery unavailable. Use Save to keep a project file.";
      }
      if(!working&&!warned){
        warned=true;
        u.say("Browser recovery is unavailable. Use Save to keep a project file.");
      }
    }
    u.persistProject=()=>{
      if(!s.design||s.design.unit||!w.base||s.page==="choose")return;
      const project=u.snapshotProject(),text=JSON.stringify(project);
      if(text===last)return;
      // Keep one prior validated snapshot on a design or bias change. A write to
      // the primary slot must still be tried when the backup would exceed quota.
      const old=last?JSON.parse(last) as Project:null;
      const ok=u.keep("project2",project);
      if(ok){
        if(old&&old.revision!==project.revision)u.keep("project2-previous",old);
        last=text;
      }
      storageStatus(ok);
    };
    u.saveWorkspace=u.persistProject;
    u.readDesign=designReader(u,p);
    u.loadProject=(data,silent=false)=>{
      const r=decode(data,u.readDesign);
      if(r.fail!==undefined)return silent?false:message("Project could not be opened",r.fail);
      const before=r.at;
      u.open(r.current,r.view.page,before,{...r.view,base:r.baseline});
      const point=s.pt;
      if(before&&(!point||before.Vg!==point.Vg||before.Io!==point.Io))
        u.say("Saved bias outside design limits. Check the displayed operating point.");
      else if(r.warn)u.say(r.warn);
      else if(!silent)u.say("Opened "+r.current.name+"  ·  "+u.projectRevision());
      return true;
    };
    u.load=x=>{
      if(record(x)&&x.format===2)return u.loadProject(x);
      const r=u.readDesign(x);
      if("fail" in r)return message("This file cannot be opened",r.fail);
      function openLegacy(d:Inputs){u.open(d,"workbench");u.say(lowLine);}
      if(!r.bad.length){openLegacy(r.design);return true;}
      const dlg=u.dialog("Review imported values",
        h("p","The following legacy inputs need changes. Review the proposed values before opening the file."),
        h("div.scroll",h("table.facts",h("thead",h("tr",["Setting","File value","Problem","Replacement"].map(t=>h("th.t",{text:t})))),
          h("tbody",r.bad.map(row=>h("tr",row.map(t=>h("td.t",{text:t}))))))),
        h("div.row",B("Cancel",()=>dlg.close(),".btn.main"),B("Open with replacements",()=>{dlg.close();openLegacy(r.design);},".btn")));
      return false;
    };
    u.openFile=()=>{
      const picker=document.createElement("input");
      picker.type="file";picker.accept=".json,.cstudio,application/json";picker.hidden=true;
      picker.addEventListener("cancel",()=>picker.remove());
      picker.onchange=async()=>{
        const f=picker.files?.[0];picker.remove();if(!f)return;
        const token=++request;
        if(f.size>maxBytes){message("Project too large","Choose a project smaller than 8 MiB.");return;}
        let x:unknown;
        try{x=JSON.parse(await f.text());}
        catch{if(token===request)message("Unreadable project","Choose a valid .studio.json or .cstudio file. Your open design is unchanged.");return;}
        if(token===request)u.load(x);
      };
      document.body.append(picker);picker.click();
    };
    u.startProject=()=>{
      const saved=u.kept("project2");
      if(saved&&u.loadProject(saved,true))return;
      const backup=u.kept("project2-previous");
      if(backup&&u.loadProject(backup,true)){
        u.say("Recovered the previous working copy. Check the bias and latest changes.");return;
      }
      const old=u.kept("design"),prior=u.kept("ws1");
      if(record(old)){
        const legacy=u.readDesign(u.resumeDesign(old as unknown as Inputs));
        if("design" in legacy&&!legacy.bad.length){
          const options=record(prior)&&prior.design===JSON.stringify(old)?prior:null;
          const b=options?u.readDesign(options.base):null;
          const prefs=b&&"design" in b&&!b.bad.length&&b.design.kind===legacy.design.kind?
            {...view(options),base:b.design}:undefined;
          u.open(legacy.design,"workbench",options&&isBias(options.pt)?options.pt:null,prefs);
          u.say("Restored legacy data. Check the input voltage and load.");return;
        }
      }
      u.startBuck();
      if(saved||old)u.say("Stored project could not be restored. Showing the starter buck.");
    };
    let timer=0;
    const remember=()=>{
      clearTimeout(timer);timer=window.setTimeout(u.persistProject,80);
    };
    document.addEventListener("change",remember);
    document.addEventListener("click",e=>{
      if(e.target instanceof Element&&e.target.closest(".wb-dockbar,.wb-tabs,.depth,.wb-zoom"))remember();
    });
    window.addEventListener("pagehide",u.persistProject);
    document.addEventListener("keydown",e=>{
      if(document.querySelector("dialog[open]"))return;
      if(e.key==="Escape"&&w.zoom==="circuit"){w.toggleZoom?.("circuit");return;}
      if(!(e.ctrlKey||e.metaKey)||e.altKey)return;
      const k=e.key.toLowerCase();
      if(k!=="o"&&k!=="s")return;
      e.preventDefault();if(e.repeat)return;
      const el=document.activeElement;
      if(el instanceof HTMLInputElement)el.blur();
      if(k==="o")u.openFile();else u.saveProject();
    });
  }
}
