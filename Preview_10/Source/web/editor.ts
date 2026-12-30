namespace Studio {
  export function currentView(u:Editor):View {
    const w=u.W;
    return view({page:u.S.page,part:w.part,eq:w.eq,tab:w.tab,scopeBack:w.scopeBack,channels:w.channels,cut:w.cut,compare:w.compare,
      depth:u.S.depth,sim:u.simExport,level:u.simLevel});
  }

  export function installEditor(u:Editor,p:Domain):void {
    const s=u.S,w=u.W;
    u.past=[];u.future=[];
    let tag:string|null=null, stamp=0;
    const entry=(design:string):Entry=>({
      design,baseline:w.base,pt:s.pt&&{...s.pt},view:currentView(u)
    });
    function remember(t:Entry){
      u.past.push(t);
      if(u.past.length>200)u.past.shift();
    }
    u.idOf=d=>[d.kind,d.spec,d.own,d.lib||0,d.bank||0,...(d.extra?.coils?[d.extra.coils]:[])];
    u.resumeDesign=d=>{
      while(d?.unit?.back&&record(d.unit.back))d=d.unit.back;
      return d;
    };
    u.fresh=(kind,spec,own,name,lib,bank)=>{
      const def=p.KIND[kind];
      if(!def)throw Error("Unknown converter topology.");
      return {app:"Converter Studio", format:u.FORMAT, name:name||def.name,kind,spec:{...def.spec,...spec},
        own:{...own},extra:{},parts:Object.fromEntries(Object.keys(u.SLOTS).map(k=>[k,null])),
        ...(lib?{lib:{...lib}}:{}),...(bank?{bank}:{})};
    };
    u.example=ex=>{
      const d=u.fresh(ex.kind,ex.spec,ex.own,ex.name);
      if(ex.spreads)d.extra.spreads=copy(ex.spreads);
      return d;
    };
    u.restoreView=opts=>{
      const v=view(opts);
      u.simExport=v.sim;u.simLevel=v.level;
      Object.assign(w,{cut:v.cut,part:v.part,topic:v.part,eq:v.eq,compare:v.compare,tab:v.tab,scopeBack:v.scopeBack,channels:v.channels,pin:null,label:"",returnTo:null});
      if(opts)u.setDepth(v.depth);
    };
    u.open=(d,page,pt,opts)=>{
      const next=Object.assign(u.fresh(d.kind),copy(d));
      // A successful open begins a new project history. File validation
      // occurs before this point, so rejected imports leave Undo intact.
      tag=null;u.past.length=0;u.future.length=0;
      // Detach the preceding run even when opening another file of the same topology.
      u.stop("long");s.worst=undefined;u.stop("e8-check");Reflect.deleteProperty(s,"endpoints");
      u.startWorkspace(next);s.design=next;
      u.restoreView(opts);
      if(opts?.base)u.checkWorkspace(opts.base);
      s.pt=pt&&isBias(pt)?{Vg:pt.Vg,Io:pt.Io}:null;
      u.was=null;u.X=null;
      u.compute(!s.pt);u.go(page||"workbench");
      u.keep("design",u.resumeDesign(next));
    };
    u.change=(mutate,key,light)=>{
      const d=s.design;if(!d)return;
      const now=Date.now(),old=JSON.stringify(d),hadParts=!!d.lib;
      mutate(d);syncCoils(d);
      if(old===JSON.stringify(d))return;
      if(!key||key!==tag||now-stamp>1500){
        if(!light&&u.X&&!u.Xold&&!u.X.error)u.was={Q:u.R.op?.c?.Qp??null,...u.X};
        remember(entry(old));
      }
      if(!!d.lib!==hadParts)u.simLevel="auto";
      tag=key||null;stamp=now;u.future.length=0;
      if(!light)u.compute();
      u.refresh();
    };
    u.rememberBias=(next,continuous)=>{
      if(!s.pt||!s.design)return;
      const key=continuous?"bias:"+(next.Io!==s.pt.Io?"load":"line"):null;
      if(!key||tag!==key||Date.now()-stamp>1500)
        remember({...entry(JSON.stringify(s.design)),bias:true});
      tag=key;stamp=Date.now();u.future.length=0;
    };
    if(typeof document!=="undefined")document.addEventListener("change",()=>{if(tag?.startsWith("bias:"))tag=null});
    u.historyLabel=back=>{
      const action=back?"Undo":"Redo",stack=back?u.past:u.future,target=stack[stack.length-1];
      if(!target)return action;
      const a=back?target.pt:s.pt,b=back?s.pt:target.pt;
      if(!target.bias||!a||!b)return action+" design edit";
      const details=[];
      if(a.Vg!==b.Vg)details.push("input "+p.show(a.Vg,"V",5)+" → "+p.show(b.Vg,"V",5));
      if(a.Io!==b.Io)details.push("load "+p.show(a.Io,"A",5)+" → "+p.show(b.Io,"A",5));
      return action+" "+(details.join(", ")||"operating point");
    };
    u.undo=back=>{
      const label=u.historyLabel(back);
      const take=back?u.past:u.future,put=back?u.future:u.past;
      const former=take.pop(); if(!former)return;
      put.push({...entry(JSON.stringify(s.design)),bias:!!former.bias});
      s.pt=former.pt&&{...former.pt};
      // A line or load change must not close the active measurement,
      // replace the chosen injection or reset a newly captured baseline.
      if(!former.bias){
        s.design=JSON.parse(former.design) as Inputs;
        u.checkWorkspace(former.baseline);
        u.restoreView(former.view);
      }
      tag=null;u.was=null;u.compute();
      if(s.page==="choose")u.go(former.view.page);
      else u.refresh(!former.bias);
      u.say(label);
    };
    u.trackManual=(d,keys,section="mine")=>{
      if(!d.fixed)return;
      const src=section==="filter"?d.extra.filter??{}:d.own;
      const manual=new Set(d.fixed[section].filter(k=>hasOwn(src,k)));
      for(const k of keys)if(hasOwn(src,k))manual.add(k);
      d.fixed[section]=[...manual];
    };
    u.anew=(d,k)=>{if(!d.fixed)for(const part of p.MADE[k]??[])delete d.own[part];};
    u.set=(k,val,live)=>u.change(d=>{
      // A winding has one physical resistance even when it doubles as the sensor.
      if(k==="side"){
        const winding=u.R.v?.side==="winding", next=val==="winding";
        if(winding!==next){
          const from=winding?"Rwi":"RL", to=next?"Rwi":"RL", value=d.own[from]??d.own[to];
          if(typeof value==="number" && (value>0 || !next))d.own[to]=value;
          else delete d.own[to]; // A zero-ohm winding cannot serve as a sensor.
          delete d.own[from];
          if(d.fixed?.mine.includes(from))d.fixed.mine=[...new Set(d.fixed.mine.map(x=>x===from?to:x))];
        }
      }
      if(k==="RL" || k==="Rwi") delete d.own[k==="RL"?"Rwi":"RL"];
      if(val==null)delete d.own[k];else d.own[k]=val;
      u.trackManual(d,[k]);u.anew(d,k);
    },live?"own:"+k:null);
    u.fix=()=>{
      const d=s.design;if(!d||!u.R.v)return;
      const fixed=p.fixed(d,u.R),filter=p.filterOf(d.kind,u.R,d.extra.filter??{});
      const keys=filter?Object.keys(filter.auto):[];
      const valid=filter&&keys.every(k=>Number.isFinite(filter.v[k]));
      u.change(n=>{
        n.fixed??={mine:Object.keys(n.own),filter:Object.keys(n.extra.filter??{})};
        n.own=fixed.own;
        if(filter&&valid)n.extra.filter=Object.fromEntries(keys.map(k=>[k,filter.v[k]]));
      });
      u.say(valid?"Values fixed, including the input filter.":"Design values fixed. The input filter needs a valid operating point.");
    };
    u.unfix=()=>{
      u.change(d=>{
        if(!d.fixed)return;
        for(const k of Object.keys(d.own))if(!d.fixed.mine.includes(k))delete d.own[k];
        const f=d.extra.filter;
        if(f){
          for(const k of Object.keys(f))if(!d.fixed.filter.includes(k))delete f[k];
          if(!Object.keys(f).length)delete d.extra.filter;
        }
        delete d.fixed;
      });
      u.say("Automatic sizing restored. Your manual values are unchanged.");
    };
    // Compare the two independent designs at the same bias. A late worker must
    // match both the baseline generation and the current edit before it may paint.
    const comparisonKey=()=>w.epoch+JSON.stringify(s.pt)+"|"+u.version;
    u.comparePoint=()=>{
      const b=w.bv,pt=s.pt,base=w.base,d=s.design;
      if(!u.R.v||!d||!pt||!base||!b||!u.ready()){
        w.xb=null;w.calcKey="";w.basestate="";return;
      }
      const key=comparisonKey();
      if(key===w.calcKey)return;
      w.calcKey=key;w.xb=null;w.basestate="";
      if(pt.Vg<b.Vg1||pt.Vg>b.Vg2||pt.Io<Math.min(b.Iom,b.Io)||pt.Io>b.Io){
        w.basestate="Bias outside baseline range";return;
      }
      if(JSON.stringify(u.idOf(base))===JSON.stringify(u.idOf(d))){w.xb=u.X;return;}
      const cache=w.epoch+":"+JSON.stringify(pt);
      if(w.cache?.id===cache){w.xb=w.cache.x;return;}
      w.basestate="Computing baseline";
      u.run("point",{kind:base.kind,v:b,pt:{...pt}},"wsBaseline").then(x=>{
        if(w.calcKey!==key||!u.ready()||key!==comparisonKey())return;
        if(x.error)throw Error(x.error);
        w.xb=x;w.cache={id:cache,x};w.basestate="";w.redraw?.();
      }).catch(()=>{
        if(w.calcKey===key){w.basestate="Baseline unavailable here";w.redraw?.();}
      });
    };
  }
}
