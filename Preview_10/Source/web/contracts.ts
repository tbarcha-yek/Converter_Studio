// Contracts at the boundary with the existing switched-model and rendering modules.
namespace Studio {
  export interface Fitted extends Bag {
    Vg1:number; Vg2:number; Io:number; Iom:number; N:number; Fs:number; ck?:string;
  }
  export interface Values {
    v:Fitted|null;
    op?:OperatingPoint;
  }
  export interface Plot extends Bag {
    key?:string; error?:string; kind?:string; pm?:number; gm?:number; fx?:number;
  }
  export interface Domain {
    KIND:Record<string,{spec:Record<string,number>;name:string}>;
    SYM:Record<string,[string,string,string]>;
    SPEC:string[];
    CHOICES:Bag;
    MADE:Record<string,string[]>;
    chipsOf(lib:Chips,kind:string):unknown;
    clocksOf(id:string,n:number):[string,string][];
    clockIn(lib:Chips,n:number):string;
    bankOf(d:{kind:string;bank:string}):unknown;
    refuse(k:string,n:number):string|null;
    show(n:number,units:string,precision?:number):string;
    values(d:Inputs):Values;
    choicesOf(kind:string,key:string):unknown[];
    outside(key:string,val:number,v:Fitted):string|null;
    fixed(d:Inputs,r:Values):Inputs;
    filterOf(kind:string,r:Values,override:Bag):{auto:Bag;v:Bag}|null;
  }
  export type Restored = Partial<View> & {base?:Inputs};
  export interface Workspace {
    base:Inputs|null; bv:Fitted|null; xb:Plot|null; epoch:number;
    cache?:{id:string;x:Plot}; calcKey:string; basestate:string;
    pin:string|null; part:string; topic:string; tab:string; scopeBack?:string; channels?:string[]; cut:string; compare:boolean;
    eq:boolean; zoom:string; toggleZoom?:(part:string)=>void; redraw?:()=>void;
  }
  export interface Entry {design:string; baseline:Inputs|null;pt:Bias|null;view:View;bias?:boolean}
  export interface Editor {
    S:{design:Inputs|null;pt:Bias|null;page:string;depth:string;worst?:unknown};
    W:Workspace; R:Values; X:Plot|null; Xold:boolean; was:Plot|null; version:number;
    FORMAT:number; SLOTS:Record<string,string>; order:string[];
    past:Entry[]; future:Entry[]; simLevel:string; simExport:Settings;
    h:(label:string,...children:unknown[])=>HTMLElement;
    wbButton:(name:string,action:()=>void,css?:string,title?:string)=>HTMLButtonElement;
    dialog:(label:string,...children:HTMLElement[])=>HTMLDialogElement;
    go:(page:string,keep?:boolean)=>void; refresh:(whole?:boolean,exactOnly?:boolean)=>void;
    compute:(whole?:boolean)=>void; setDepth:(name:string)=>void;
    startWorkspace:(d:Inputs)=>void; checkWorkspace:(d?:Inputs|null)=>void;
    say:(msg:string)=>void; learnBook:(part:string)=>void;
    ready:()=>boolean; startBuck:()=>void;
    run(task:"point",job:{kind:string;v:Fitted;pt:Bias},lane:string):Promise<Plot>;
    stop:(lane:string)=>void;
    change:(fn:(d:Inputs)=>void,tag?:string|null,light?:boolean)=>void;
    set:(key:string,x:unknown,live?:boolean)=>void;
    trackManual:(d:Inputs,keys:string[],field?:"mine"|"filter")=>void;
    anew:(d:Inputs,key:string)=>void; fix:()=>void; unfix:()=>void;
    open:(d:Inputs,page?:string,pt?:Bias|null,previous?:Restored)=>void;
    fresh:(k:string,spec?:Record<string,number>,own?:Bag,name?:string,lib?:Chips,bank?:string)=>Inputs;
    example:(e:{kind:string;spec?:Record<string,number>;own?:Bag;name?:string;spreads?:Bag})=>Inputs;
    idOf:(d:Inputs)=>unknown[]; resumeDesign:(d:Inputs)=>Inputs;
    undo:(back:boolean)=>void; comparePoint:()=>void;
    rememberBias:(next:Bias,continuous:boolean)=>void;historyLabel:(back:boolean)=>string;
    readImpedance:(o:unknown)=>unknown; readDesign:(x:unknown)=>Parsed;
    load:(x:unknown)=>boolean; loadProject:(x:unknown,silent?:boolean)=>boolean;
    projectRevision:()=>string; snapshotProject:()=>Project;
    restoreView:(state?:Restored)=>void; startProject:()=>void;
    navigation:(node:HTMLElement,flags:Record<string,number>)=>void;
    openFile:()=>void; saveProject:()=>void; persistProject:()=>void; saveWorkspace:()=>void;
    keep:(k:string,x:unknown)=>boolean; kept:(k:string)=>unknown;
    save:(name:string,text:string,type?:string)=>void;
    showExamples:()=>void;
  }
  export function copy<T>(v:T):T { return JSON.parse(JSON.stringify(v)) as T; }
  export function hasOwn(o:object,k:string):boolean { return Object.prototype.hasOwnProperty.call(o,k); }
}
