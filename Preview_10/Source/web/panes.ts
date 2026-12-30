namespace Studio {
  export type Preset="studio"|"quad"|"focus";
  type Split={width:number,height:number};
  const defaults:Record<Preset,Split>={studio:{width:66,height:57},quad:{width:50,height:50},focus:{width:68,height:57}};
  const between=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
  export class SplitLayout {
    private parts:Record<Preset,Split>=structuredClone(defaults);
    public active:Preset="studio";
    constructor(saved:unknown, private store:(s:unknown)=>void) {
      if(!record(saved)) return;
      const p=saved.active;
      if(p==="studio"||p==="quad"||p==="focus") this.active=p;
      if(!record(saved.parts))return;
      for(const key of ["studio","quad","focus"] as const) {
        const data=saved.parts[key];
        if(record(data)&&typeof data.width==="number"&&typeof data.height==="number")
          this.parts[key]={width:between(data.width,37,78),height:between(data.height,35,75)};
      }
    }
    private save(){this.store({active:this.active,parts:this.parts})}
    choose(p:Preset){this.active=p;this.save()}
    mount(host:HTMLElement):()=>void {
      const handles:HTMLElement[]=[];
      const keys=["width","height"] as const;
      const bounds=(key:"width"|"height")=>{
        const {clientWidth:w,clientHeight:h}=host;
        if(key==="width")return [Math.min(48,100*455/w),Math.max(50,Math.min(78,100-100*340/w))] as const;
        // Reserve the two trace rows and cursor readouts even with six
        // channels. Keep the saved split so closing probes restores it.
        if(host.dataset.probing==="true"){
          const floor=Math.min(47,100*247/h);
          return [floor,Math.max(floor,Math.min(75,100-100*285/h))] as const;
        }
        return [Math.min(49,100*247/h),Math.max(51,Math.min(75,100-100*224/h))] as const;
      };
      const measure=()=>{
        host.dataset.preset=this.active;
        keys.forEach((key,i)=>{
          const bar=handles[i]!,b=bounds(key),p=between(this.parts[this.active][key],...b);
          host.style.setProperty("--split-"+key,p+"%");
          bar.setAttribute("aria-valuenow",String(Math.round(p)));
          bar.setAttribute("aria-valuemin",String(Math.round(b[0])));
          bar.setAttribute("aria-valuemax",String(Math.round(b[1])));
          bar.setAttribute("aria-valuetext",Math.round(p)+" percent");
        });
      };
      for(const key of keys){
        const row=key==="height";
        const bar=document.createElement("div");handles.push(bar);
        bar.className="split-handle "+(row?"rows":"cols");
        host.append(bar);bar.setAttribute("role","separator");bar.tabIndex=0;
        bar.setAttribute("aria-label",row?"Resize upper and lower panels":"Resize left and right panels");
        bar.setAttribute("aria-orientation",row?"horizontal":"vertical");
        bar.title="Drag to resize · Double-click to reset · Arrow keys to adjust";
        const change=(v:number)=>{this.parts[this.active][key]=between(v,...bounds(key));measure()};
        const reset=()=>{change(defaults[this.active][key]);this.save()};
        bar.ondblclick=reset;
        bar.onkeydown=e=>{
          const n=e.key==="ArrowDown"||e.key==="ArrowRight"?1:e.key==="ArrowUp"||e.key==="ArrowLeft"?-1:0;
          if(e.key==="Home"){reset();e.preventDefault();return}
          if(!n)return;
          e.preventDefault();change(Number(bar.getAttribute("aria-valuenow"))+n*(e.shiftKey?5:1));this.save();
        };
        bar.onpointerdown=e=>{if(e.button!==0)return;bar.setPointerCapture(e.pointerId);host.dataset.drag=key};
        bar.onpointermove=e=>{
          if(!bar.hasPointerCapture(e.pointerId))return;
          const b=host.getBoundingClientRect();
          change(100*(row?(e.clientY-b.top)/b.height:(e.clientX-b.left)/b.width));
        };
        bar.onlostpointercapture=()=>{delete host.dataset.drag;this.save()};
      }
      measure();
      const obs=new ResizeObserver(()=>{if(host.isConnected)measure();else obs.disconnect()});
      obs.observe(host);
      return measure;
    }
  }
}
