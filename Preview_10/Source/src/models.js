/* Supplied Renesas libraries. The model text stays out of the calculation workers.
   Never parse a nested vendor model as top-level Studio wiring or reflow its lines. */
(function(P, libraries) {
  "use strict";
  const start = "* BEGIN CONVERTER STUDIO EMBEDDED MODELS\n", stop = "* END CONVERTER STUDIO EMBEDDED MODELS\n";
  const fail = message => { throw new Error("Renesas export. " + message); };
  function body(m) {
    let raw = libraries[m.file];
    if(!raw) fail("Missing " + m.file);
    const flat=raw.replace(/\n\+\s*/g," ");
    const header=flat.match(/^\.subckt\s+(\w+)\s+([^\n]+)/im);
    const pins=new Map();
    for(const [,pin,num] of flat.matchAll(/^\.node_map\s+(\S+)\s+(\d+)/gim)) if(!pins.has(num)) pins.set(num,pin);
    if (!header || header[1] !== m.sub || header[2].trim().split(/\s+/).map(i=>pins.get(i)).join("|")!==m.pins.join("|"))
      fail("Model pin order differs from " + m.file);
    if(m.sub==="ISL73041"){
      const bad="R8 50 49 {S_OFF*0.9+S_ON*0.1.3}";
      if(raw.split(bad).length!==2 || !raw.includes(".VAR STAT=0"))fail("Recheck the driver nominal branch.");
      raw=raw.replace(bad,"R8 50 49 0.9");
    }
    return "* "+m.file+"  |  "+m.sub+(m.sub==="ISL73041"?"  |  NOMINAL ONLY. R8 = 0.9 Ohm at STAT=0. Supplied line 131 has invalid token 0.1.3.":"")+"\n"+raw+(raw.endsWith("\n")?"":"\n");
  }
  function block(subs){return subs ? start+Object.values(subs).map(body).join("\n")+stop : "";}
  function insert(text,subs){
    if(!subs)return text;
    if(!text.endsWith(".END\n") || /^\.include\b/im.test(text))fail("Unexpected netlist structure.");
    return text.slice(0,-5)+block(subs)+".END\n";
  }
  function separate(text,subs){
    const i=text.indexOf(start);
    if(i<0){
      if(subs&&Object.values(subs).some(m=>libraries[m.file]))fail("Missing embedded model block.");
      return {top:text,models:""};
    }
    const j=text.indexOf(stop,i);
    if(j<0 || text.indexOf(start,i+start.length)>=0)fail("Invalid model delimiters.");
    const models=text.slice(i,j+stop.length);
    if(models!==block(subs))fail("Model text changed or a model is missing.");
    return {top:text.slice(0,i)+text.slice(j+stop.length),models};
  }
  P.renesas=Object.freeze({insert,separate});
})(self.PCM,@@models.json@@);
