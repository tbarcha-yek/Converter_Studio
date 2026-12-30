// One pairing of a physical AC source and a Studio fundamental response.
// T_v is a synthesis view. It has no pair of simulator terminals.
namespace Studio {
  export type Port = "Tm" | "Tdivider";
  type Tap = "OUT" | "V1" | "FBM";
  type Routing = {
    level:string; plane:string; phase:string; view:string;
    sense:unknown; opto:boolean; closed:boolean; dividerSolved:boolean;
    dividerPhysical:boolean;
  };
  export const circuitNames:Record<string,string>={
    chips:"Renesas AC",startup:"Renesas startup",model:"Studio model",
    reference:"Studio reference",built:"As built",caps:"As built + FET capacitance"
  };
  export function injectionPlan(i:Routing){
    const model=i.level, ref=model==="reference", chip=model==="chips";
    const active=model!=="startup"&&i.closed;
    const tap:Tap=Array.isArray(i.sense)?"FBM":i.sense==="first"?"V1":"OUT";
    const command=active&&!chip;
    const canB=i.dividerSolved&&i.dividerPhysical;
    const divider=active&&!ref&&canB;
    const view=i.view==="Tm"||i.view==="Tdivider"?i.view:"Tv";
    // Earlier projects could store a plot and an unrelated export. A named
    // physical plot wins. Never silently substitute a different port for it.
    const key:Port=view!=="Tv"?view:chip?"Tdivider":ref?"Tm":
      i.plane==="divider"&&canB?"Tdivider":"Tm";
    const div=key==="Tdivider", prefix=div?"B":"A";
    const available=div?divider:command;
    const drive=div?"FBT":"VC", ret=div?tap:"VCA", signed=ref||i.phase==="studio";
    const ratio=(signed?"−":"")+ret+"/"+drive;
    const name=div?(i.opto?"Sense input":"Divider"):"Command";
    const fault=!active?"":available?"":chip?
      "The embedded controller exposes the feedback input only. Choose B or switch to the Studio reference circuit.":
      ref?"The buffered reference circuit uses A. Choose A or switch to a circuit with a feedback input.":
      "This model has no supported divider measurement at this operating point. Choose A to compare the command return.";
    return {key,view,model,modelName:circuitNames[model]||model,opto:i.opto,tap,command,divider,
      canB,closed:i.closed,active:active&&available,matched:available&&view===key,blocked:!!fault,
      fault,drive,ret,signed,ratio,prefix,name,plane:div?"divider":"command",
      fileTag:active?prefix+"_"+ret+"_"+drive+"_"+(signed?"signed":"raw"):"transient"};
  }
  export type InjectionPlan=ReturnType<typeof injectionPlan>;
  type Net={text:string;loop:string[]|null};
  type Element={ref:string;nets:string[];props:Record<string,string>};
  interface Drawing {parts:Element[];probes:Element[]}
  // Validate the generated numeric connections against the *requested* cut.
  // Checking a drawing against its source netlist alone cannot detect a
  // generator that silently moved the source before drawing the schematic.
  export function checkInjection(plan:InjectionPlan,deck:Net,read?:Drawing):void{
    if(plan.blocked)throw Error(plan.fault);
    // Model subcircuits can reuse names such as OUT. Keep top-level nodes
    // before and after every model so a second source cannot escape the check.
    let depth=0;
    const main:string[]=[];
    for(const line of deck.text.split(/\r?\n/)){
      if(/^\s*\.subckt\b/i.test(line)){depth++;continue}
      if(/^\s*\.ends\b/i.test(line)){if(depth>0)depth--;continue}
      if(depth===0)main.push(line.trimStart());
    }
    const top=main.join("\n");
    const source=Array.from(top.matchAll(/^V_INJ[ \t]+(\d+)[ \t]+(\d+)[ \t]+AC[ \t]+1[ \t]+0[ \t]*\r?$/gmi));
    const count=Array.from(top.matchAll(/^V_INJ[ \t]/gmi)).length;
    const ac=/^\.AC[ \t]/mi.test(top);
    const parts=read?.parts.filter(q=>q.ref==="V_INJ")??[];
    if(!plan.active){
      if(deck.loop||count||ac||parts.length||read?.probes.length)
        throw Error("Unexpected loop injection in a transient circuit.");
      return;
    }
    const {drive,ret}=plan;
    const nodes=new Map(Array.from(top.matchAll(/^\.NODE_MAP[ \t]+(\S+)[ \t]+(\d+)/gmi),
      m=>[m[1]!.toUpperCase(),m[2]!]));
    const src=source[0];
    if(!ac||count!==1||!src||deck.loop?.join("/")!==drive+"/"+ret||
       src[1]!==nodes.get(drive)||src[2]!==nodes.get(ret)||src[1]===src[2])
      throw Error("AC source mismatch. Expected one V_INJ from "+drive+" (+) to "+ret+" (−).");
    if(!read)return;
    const loops=read.probes.filter(q=>q.props.GRAPH_NAME==="Loop gain");
    const p=loops[0];
    if(parts.length!==1||parts[0]?.nets.join("/")!==drive+"/"+ret||
       loops.length!==1||!p||p.ref!=="PROBE_LOOP"||p.nets.join("/")!==ret+"/"+drive||
       p.props.TEXT!==plan.ratio.replace("−","-")||p.props.PHASE_VERTICAL!==(plan.signed?"1":"0")||
       p.props.PROBE_DISABLED!=="false")
      throw Error("Schematic source or probe mismatch. Expected "+plan.ratio+".");
  }
}
