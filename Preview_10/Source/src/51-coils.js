(function(U,P,T){
  "use strict";
  T.loadCoils(JSON.parse(document.getElementById("c10-catalog").textContent));
  const h=U.h;
  const eligible=(slot,v=U.R?.v)=>!!v&&(slot==="L"?v.L>0&&!U.S.design.kind.startsWith("fly"):slot==="Lf"&&v.two&&v.Lf>0);
  U.coilSelect=(slot,id,basis="typ",temp=25)=>{
    const v=U.R?.v,a={id,basis,temp},q=T.coilData(a);
    if(!eligible(slot,v)||!q)return false;
    const k=slot==="Lf"?"RLf":v.side==="winding"?"Rwi":"RL";
    U.change(d=>{
      d.own[slot]=q.L;d.own[k]=q.R;
      if(slot==="L")delete d.own[k==="RL"?"Rwi":"RL"];
      d.extra.coils={...d.extra.coils,[slot]:a};
      U.trackManual(d,[slot,k]);
    });
    return true;
  };
  U.coilDetach=slot=>U.change(d=>{
    if(d.extra.coils&&["L","Lf"].includes(slot))delete d.extra.coils[slot];
  });
  const fmt=x=>Number.isFinite(x)?String(+x.toPrecision(6)):"—";
  const caption=k=>k==="Lf"?"Second-stage inductor":"Main inductor";
  const desc=(slot,v)=>fmt(v[slot]*1e6)+" µH · "+fmt((slot==="Lf"?v.RLf:P.inductorDcr(U.S.design.kind,v))*1e3)+" mΩ";
  const count=(slot,v)=>slot==="Lf"?1:v.doubler?2:v.N||1;
  const btn=(name,click,css="")=>h("button.btn"+css,{type:"button",onclick:click},name);
  const link=(url,label)=>h("a",{href:url,target:"_blank",rel:"noopener noreferrer"},label);
  const selection=slot=>U.S.design.extra?.coils?.[slot];
  U.coilButton=(host,slot)=>{
    if(!eligible(slot))return;
    const b=btn("",()=>choose(slot),".wb-whole.coil-open");
    b.dataset.coil=slot;host.append(b);
    U.follow(()=>{b.textContent=selection(slot)?"Coilcraft · "+selection(slot).id+"   ›":"Choose Coilcraft part…";b.hidden=!eligible(slot);});
  };
  U.coilPanel=(host,compact=false)=>{
    if(!["L","Lf"].some(k=>eligible(k)))return;
    const box=h("section.card.coil-panel",h("div.coil-title",h("h3","Power inductors"),h("small","Coilcraft · 56 parts")));
    host.append(box);
    for(const slot of ["L","Lf"]){
      const left=h("div"),go=btn("Choose part…",()=>choose(slot),".coil-open"),row=h("div.coil-slot",left,go);
      go.dataset.coil=slot;box.append(row);
      U.follow(()=>{
        row.hidden=!eligible(slot);if(row.hidden)return;
        const a=selection(slot),q=T.coilData(a),v=U.R.v,n=count(slot,v);
        go.textContent=q?"Change…":"Choose part…";
        left.replaceChildren(h("b",caption(slot)+(n>1?" × "+n:"")),h("div",q?q.p.id+" · ":"",desc(slot,v)));
        if(q){
          const rate=U.corners?.rate;
          const peak=(slot==="Lf"?rate?.more?.["f.peak"]:rate?.coil?.peak)?.[0];
          const rms=slot==="L"?rate?.coil?.rms?.[0]:undefined;
          const alert=[peak>q.pk?"Peak exceeds Isat":null,rms>q.rms?"RMS exceeds reference":null].filter(Boolean);
          left.append(h("small",a.basis==="typ"?"Typical":"Max"," DCR basis · ",a.temp," °C winding · ",link(q.s.pdf,"Datasheet")));
          if(alert.length)left.append(h("div.coil-warning",alert.join(" · ")+" — review part stress."));
        }
      });
    }
    if(!compact)box.append(h("small","Studio uses the fitted L and winding DCR in the circuit and SIMPLIS export. Editing either value by hand clears that part number."));
  };
  function choose(slot){
    if(!eligible(slot))return;
    const v=U.R.v,fit=selection(slot),rows=T.coilList(),value=v[slot]*1e6;
    rows.sort((a,b)=>Math.abs(a.p.uH-value)-Math.abs(b.p.uH-value)||a.p.dcrTyp_mOhm-b.p.dcrTyp_mOhm);
    let chosen=fit?.id||rows[0].p.id;
    const dlg=h("dialog.coil-modal",{"aria-label":"Coilcraft power inductors"});
    const search=h("input",{type:"search",placeholder:"Part number or µH","aria-label":"Search parts",oninput:draw});
    const family=h("select",{"aria-label":"Series",onchange:draw},h("option",{value:""},"All series"),
      [...new Set(rows.map(r=>r.s.id))].sort().map(k=>h("option",{value:k},k)));
    const basis=h("select",{onchange:detail},h("option",{value:"typ"},"Typical"),h("option",{value:"max"},"Maximum"));
    basis.value=fit?.basis||"typ";
    const temp=h("input",{type:"number",step:"any",min:-55,max:155,value:fit?.temp??25,oninput:detail});
    const list=h("div.coil-list"),out=h("div.coil-preview",{"aria-live":"polite"}),facts=h("div.coil-facts");
    const close=()=>dlg.close();
    const apply=btn("Apply part",()=>{
      if(!chosen||!temp.value||!temp.checkValidity())return;
      if(U.coilSelect(slot,chosen,basis.value,temp.valueAsNumber))close();
    },".coil-apply");
    const tag=h("small");
    const info=(label,value)=>h("div",h("small",label),h("strong",value));
    const reset=fit?btn("Keep values as manual",()=>{U.coilDetach(slot);close();},".coil-reset"):null;
    dlg.append(h("header",h("div",h("small","REAL PARTS   /   COILCRAFT CPS"),h("h2",caption(slot)),
      h("div.coil-help","Current design · ",count(slot,v)," × ",desc(slot,v)," each")),btn("Close",close)),
      h("div.coil-body",h("section",h("div.coil-tools",search,family),
        h("div.coil-head",h("span","Part number"),h("span","µH"),h("span","mΩ typ"),h("span","mΩ max")),
        list,tag),
      h("section.coil-info",facts,h("div.coil-tools",h("label","DCR at 25 °C",basis),h("label","Winding °C",temp)),out)),
      h("footer",h("div",reset),h("div.coil-tools",btn("Cancel",close),apply)));
    dlg.addEventListener("close",()=>dlg.remove(),{once:true});
    function detail(){
      const a={id:chosen,basis:basis.value,temp:temp.valueAsNumber};
      const q=T.coilData({...a,temp:25}),result=T.coilData(a);
      facts.replaceChildren();out.replaceChildren();apply.disabled=!result;basis.disabled=temp.disabled=!q;
      if(!q)return;
      const {p,s}=q;
      facts.append(h("div.coil-title",h("h3",p.id),link(s.pdf,"Datasheet ↗")),
        h("div.coil-help",p.uH+" µH ±"+p.tolerancePct+"% at "+s.test_kHz+" kHz · Z unscreened"),
        h("div.coil-spec",
          ...[10,20,30].filter(n=>p["isat"+n+"_A"]).map(n=>info("Isat · "+n+"% L drop",p["isat"+n+"_A"]+" A")),
          ...[20,30,40].filter(n=>p["irms"+n+"_A"]).map(n=>info("Irms · +"+n+" °C",p["irms"+n+"_A"]+" A")),
          p.irmsRef_A?info("Irms · rise unspecified",p.irmsRef_A+" A"):null,
          p.srfRef_MHz?info("SRF reference",p.srfRef_MHz+" MHz"):info("SRF min / typ",p.srfMin_MHz+" / "+p.srfTyp_MHz+" MHz"),
          s.voltageMax_V?info("Operating voltage",s.voltageMax_V+" V max"):null),
        h("div.coil-help","Current references at 25 °C. Ambient at Irms −55 to +"+s.ambientMaxAtIrms_C+" °C. Part ≤ "+s.maxPart_C+" °C."));
      if(!result){out.append(h("p.coil-warning","Enter the winding temperature from −55 to 155 °C."));return;}
      out.append(h("div.coil-result",info("Applied L",p.uH+" µH"),info("Winding DCR",fmt(result.R*1e3)+" mΩ")),
        h("div.coil-help","R(T) = R₂₅ × [1 + 0.00385 (T − 25)] · ",link("https://www.coilcraft.com/en-us/resources/application-notes/current-and-temperature-ratings/","Method")),
        h("div.coil-help","Linear L + series R per winding. DC bias, core loss and self-heating require separate checks. WCA multipliers still apply."),
        slot==="L"&&v.side==="winding"?h("b","DCR sense · L/R = "+fmt(result.L/result.R*1e6)+" µs. Check the sense RC."):"");
    }
    function highlight(){
      for(const b of list.querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.part===chosen));
      detail();
    }
    function draw(){
      const query=search.value.trim().replace(/\s*(?:µ|μ|u)h$/i,"").toUpperCase();
      const choices=rows.filter(({s,p})=>(!family.value||family.value===s.id)&&
        (!query||(isFinite(Number(query))&&Number(query)<=47?p.uH===Number(query):p.id.includes(query))));
      if(!choices.some(r=>r.p.id===chosen))chosen=choices[0]?.p.id;
      tag.textContent=choices.length+" of "+rows.length+" · Nearest inductance first · DCR at 25 °C";
      list.replaceChildren(...choices.map(({p})=>h("button.coil-option",{type:"button","data-part":p.id,onclick:()=>{chosen=p.id;highlight();}},
        ...[p.id,p.uH,p.dcrTyp_mOhm,p.dcrMax_mOhm].map(x=>h("span",String(x))))));
      if(!choices.length)list.append(h("p","No matching parts. Change the series or search term."));
      highlight();list.scrollTop=0;
    }
    document.body.append(dlg);draw();dlg.showModal();search.focus();
    list.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest"});
  }
})(self.UI,self.PCM,Studio);
