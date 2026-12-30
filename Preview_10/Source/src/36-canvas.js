
/* Circuit work surface. The component ids identify the same parameters used by the
   recipe. Signal flags with matching names are connections. Power rails are joined
   only at filled junctions. The drawing is a functional view, not a PCB netlist. */
(function () {
"use strict";
const U=self.UI, P=self.PCM, h=U.h, esc=U.esc, E=P.electrical;
const val=(a,u,n=3)=>Number.isFinite(a)?P.show(a,u,n):'—', ohm=a=>val(a,'Ω');
const T=(x,y,t,c='',a='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+a+'" class="cx'+c+'">'+esc(t)+'</text>';
const move=(x,y,s,r=0)=>'<g transform="translate('+x+' '+y+') rotate('+r+')">'+s+'</g>';
const W=(d,c='W')=>'<path class="cx'+c+'" d="'+d+'"/>', S=d=>W(d,'S');
const D=(x,y,r=3,c='D')=>'<circle class="cx'+c+'" cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
const rect=(x,y,w,m,c='Chip',r=4)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+m+'" rx="'+r+'" class="cx'+c+'"/>';
const part=(key,title,x,y,w,m,s)=>'<g class="cxPart" data-component="'+esc(key)+'" role="button" tabindex="-1" aria-label="'+esc(title)+'">'+rect(x,y,w,m,'Halo',6)+s+'</g>';
// Overlay only the conductor span, never the device itself. The two signal
// IDs name the electrical node and branch independently. Empty means unmodeled.
const wire=(d,v='',i='',state='')=>'<g class="w7" data-wire="'+v+'" data-amps="'+i+'" data-path="'+state+'"><path class="w7-mark" d="'+d+'"/><path class="w7-hit" d="'+d+'"/></g>';
const seg=(x1,y1,x2,y2,...args)=>wire('M'+x1+' '+y1+'L'+x2+' '+y2,...args);
const gnd=(x,y,iso=false)=>move(x,y,W(iso?'M0 0v4m-12 0h24m-16 0l-6 8m14-8l-6 8m14-8l-6 8':'M0 0v4m-11 0h22m-18 5h14m-10 5h6'));
const net=(x,y,label)=>move(x,y,W('M0 0v-9m-6 6l6-6 6 6')+T(0,-15,label,'Net'));
const tag=(x,y,s,left=false)=>move(x,y,W((left?'M0 0l-7 -10h-39v20h39Z':'M0 0l7 -10h39v20h-39Z'),'Tag')+T(left?-25:25,4.5,s,'Net'));
const R=(x,y,a=90)=>move(x,y,S('M-18 0h2l2-6 5 12 5-12 5 12 5-12 5 12 5-12 2 6h2'),a);
const C=(x,y,a=0)=>move(x,y,S('M0 -10V-3M-11 -3H11M-11 3H11M0 3V10'),a);
const coil=(x,y,a=0)=>move(x,y,S('M-24 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0'),a);
const diode=(x,y,a=0)=>move(x,y,W('M-8 -8L8 0L-8 8Z','Fill')+S('M8 -9V9'),a);
const sw=(x,y,a=0,flip=false)=>move(x,y,'<g'+(flip?' transform="scale(-1 1)"':'')+'>'+S('M0 -20V-13H-12M0 20V13H-12M-12 -17v8m0 5v8m0 5v8M-17 -14v28m-12-14h12M0 13V0H-12')+W('M-10 0l7 -3v6Z','Fill')+'</g>',a);
const pair=(x,y,a,b,an='start')=>T(x,y,a,'Ref',an)+T(x,y+17,b,'Val',an);
const L=(x,y,k,a,b)=>part(k,a+' · '+b,x-39,y-47,78,58,coil(x,y)+pair(x,y-30,a,b,'middle'));
const load=(x,y,unit,s='Io',name='RL')=>part(s,'Load · '+unit,x-11,y-26,81,52,R(x,y)+pair(x+13,y-4,name,unit));
const dot=(x,y)=>D(x,y,2.7,'Pol');
function q(x,y,ref,gate,label='switches',flip=false,id=''){
 const e=flip?-1:1;
 return part(label,ref+' · '+(id||gate||'Power switch'),x+(flip?-39:-32),y-21,72,42,sw(x,y,0,flip)+T(x+e*10,y+5,ref,'Ref',flip?'end':'start'))+(gate?W('M'+(x-e*29)+' '+y+'h'+(-e*10))+T(x-e*41,y+4,gate,'Net',flip?'start':'end'):'');
}
function vr(x,y,key,ref,value,left=false){
 return part(key,ref+' · '+value,x-(left?70:11),y-21,81,42,R(x,y)+pair(x+(left?-13:13),y-3,ref,value,left?'end':'start'));
}
function vc(x,y,key,ref,value,left=false){
 return part(key,ref+' · '+value,x-(left?75:14),y-20,89,40,C(x,y)+pair(x+(left?-15:15),y-3,ref,value,left?'end':'start'));
}
function cap(x,y,k,ref,a,b){
 return part(k,ref+' · '+a+' · '+b+' ESR',x-15,y-30,111,60,C(x,y)+pair(x+16,y-11,ref,a)+T(x+16,y+23,b,'Val','start'));
}
function inTag(x,y,pt){
 return part('Vg','Input · '+val(pt.Vg,'V'),x-23,y-34,88,31,net(x,y,'VIN')+T(x+20,y-15,val(pt.Vg,'V'),'Val','start'));
}
// Output ladder. The damping capacitor and its own resistor form one series branch.
function output(v,pt,kind,x,y,b){
 const iso=P.KIND[kind].iso&&kind!=='flybuck', m=(y+b)/2, cer=v.ncer>0, two=v.two;
 const c=x+23, next=c+(cer?113:0), f=next+122, damp=f+99, out=(two?damp:next)+111;
 const ports=[[c,'C','COUT',v.nC>1?v.nC+'×'+val(v.C/v.nC,'F'):val(v.C,'F'),ohm(v.Rc)]];
 if(cer)ports.push([next,'Ccer1','MLCC',v.ncer+'×'+val(v.Ccer1,'F'),ohm(v.Rcer)]);
 let z=W('M'+x+' '+y+'H'+(two?next+36:out)+'M'+c+' '+b+'H'+out);
 if(two){
  const [kc,kr]=P.dampOf(kind==='clamp');
  z+=L(next+60,y,'Lf','Lf',val(v.Lf,'H'))+part('Lf','Filter DCR · '+ohm(v.RLf),next+10,y+8,100,23,T(next+60,y+23,'DCR '+ohm(v.RLf),'Val'))+W('M'+(next+84)+' '+y+'H'+out)+net(c,y,'V1');
  ports.push([f,'Cf','Cf',val(v.Cf,'F'),ohm(v.Rcf)]);
  if(v[kc]>0){
   z+=D(damp,y)+D(damp,b)+W('M'+damp+' '+y+'V'+(m-44)+'M'+damp+' '+(m-8)+'V'+(m+16)+'M'+damp+' '+(m+36)+'V'+b)+vr(damp,m-26,kr,kr,ohm(v[kr]))+vc(damp,m+26,kc,kc,val(v[kc],'F'));
  }
 }
 for(const [a,k,n,s,t] of ports)z+=D(a,y)+D(a,b)+W('M'+a+' '+y+'V'+(m-10)+'M'+a+' '+(m+10)+'V'+b)+cap(a,m,k,n,s,t);
 z+=net(out,y,kind==='buckboost'?'−VOUT':'VOUT')+D(out,y)+W('M'+out+' '+y+'V'+(m-18)+'M'+out+' '+(m+18)+'V'+b)+load(out,m,val(pt.Io,'A'),'Io','Load')+T(out+12,y+20,val((kind==='buckboost'?-1:1)*(U.R.op?.c?.Vload??U.R.op?.c?.Vo??v.Vo),'V',4),'Val','start')+gnd(c,b,iso);
 const a1=two?'v1':'vo';
 const pivot=two?next+36:out;
 z+=seg(x,y,pivot,y,a1);
 if(two){
   z+=seg(next+6,y,next+36,y,'v1','iLf')+seg(next+84,y,f,y,'vo','iLf')+seg(f,y,out,y,'vo');
   if(v[P.dampOf(kind==='clamp')[0]]>0)z+=seg(damp,y+2,damp,m-44,'vo','idamp');
 }
 for(const [u,k] of ports){
   const i=k==='Cf'?'icf':k==='Ccer1'?'ic1':cer?'ic0':'icap';
   z+=seg(u,y+2,u,m-10,k==='Cf'?'vo':a1,i)+seg(u,m+10,u,b-1,'',i);
 }
 z+=seg(out,y-6,out,m-18,'vo','io')+seg(out,m+18,out,b,'','io');
 return {z,w:out+77};
}
// A pick-up around an unbroken lead represents the ideal current signal, not a resistor.
function senseTap(x,y,v,below=true){
 const ct=v.side==='ct',sh=v.side==='switch'||v.side==='low',key=ct?'Nct':sh?'Rsh':'Ri',s=ct?'1:'+v.Nct:sh?ohm(v.Rsh):val(v.Ri,'V/A'),name=ct?'CT1':sh?'Rs':'CS';
 return move(x,y,part(key,name+' · '+s,-39,below?-11:-47,78,58,(sh?R(0,0,0):W('M-18 0H18')+D(0,0,8,'Ring'))+pair(0,below?23:-30,name,s,'middle')));
}
function outputL(x,y,v,p='',sense=true){
 const wind=sense&&v.side==='winding',sh=sense&&v.side==='inductor', has=sense&&['secondary','primary'].includes(v.side);
 const a=x+32,dcr=a+82,b=dcr+(sh?94:82),end=sh?b+70:has?b+48:dcr+53,rs=dcr+34;
 const res=P.inductorDcr(U.S.design.kind,v);
 let z=W('M'+x+' '+y+'H'+(a-24)+'M'+(a+24)+' '+y+'H'+(dcr-18)+'M'+(dcr+18)+' '+y+'H'+(sh||has?b-18:end))+L(a,y,'L','L'+(p||'1'),val(v.L,'H'));
 // DCR is part of L. A winding sensor uses these same terminals with no separate sense resistor.
 z+=part('RL','Inductor DCR · '+ohm(res),dcr-39,y-47,78,58,R(dcr,y,0)+pair(dcr,y-30,'DCR',ohm(res),'middle'));
 if(sh||has)z+=(sh?part('Rsh','Sense resistor '+p+' · '+ohm(v.Rsh),b-38,y-46,76,57,R(b,y,0)+pair(b,y-30,'Rs'+p,ohm(v.Rsh),'middle')):senseTap(b,y,v,false))+W('M'+(b+18)+' '+y+'H'+end);
 if(wind||sh){
  const l=wind?x:rs,r=end-8,w=(l+r)/2-15;
  z+=D(l,y)+D(r,y)+W('M'+l+' '+y+'v43H'+(w-18)+'M'+(w+18)+' '+(y+43)+'H'+(w+32)+'M'+(w+52)+' '+(y+43)+'H'+r+'V'+y);
  if(v.Rfs>0)z+=part('Rfs','Sense filter · '+ohm(v.Rfs),w-36,y+11,58,45,R(w,y+43,0)+T(w-8,y+27,ohm(v.Rfs),'Val'));
  else z+=W('M'+(w-18)+' '+(y+43)+'h36');
  if(v.Cfs>0)z+=part('Cfs','Sense filter · '+val(v.Cfs,'F'),w+23,y+11,51,45,C(w+42,y+43,90)+T(w+48,y+27,val(v.Cfs,'F'),'Val'));
  z+=D(w+23,y+43)+D(r,y+43)+W('M'+(w+23)+' '+(y+43)+'v31M'+r+' '+(y+43)+'v31')+T(w+23,y+89,'I'+p+'+','Net')+T(r,y+89,'I'+p+'−','Net');
 }
 const kind=U.S.design.kind;
 const amps=kind==='boost'?'iL':p?'iL'+p:'iL';
 const voltage=kind==='boost'?'sw':(v.two?'v1':'vo');
 const left=kind==='boost'?'vin':kind==='buck'?'sw'+(p||'1'):p?'vrect'+p:'vrect';
 const detailed=['buck','forward1','forward2','clamp','boost'].includes(kind);
 z+=seg(x,y,a-24,y,left,amps)+seg(a+24,y,dcr-18,y,detailed?'vdcr'+(p||'1'):'',amps);
 if(sh||has)z+=seg(dcr+18,y,b-18,y,has?voltage:detailed?'vsh'+(p||'1'):'',amps)+seg(b+18,y,end,y,voltage,amps);
 else z+=seg(dcr+18,y,end,y,voltage,amps);
 return {z,end};
}
function buck(v,pt,compact,view,phase){
 const n=v.N||1, inspect=!compact&&view==='power'&&n>1&&phase>0;
 const nDraw=compact||inspect?1:n<=2||view==='power'?Math.min(12,n):1;
 const sy=nDraw===1?128:120,pitch=v.side==='inductor'||v.side==='winding'?215:233,ey=sy+pitch*(nDraw-1),driver=v.ig||'Gate driver',lo=v.side==='low',hi=v.side==='switch',di=v.rect==='diode'&&n===1;
 const primary=E.buckSense(v,'model').branch==='Q1'&&!hi;
 const needs=lo||hi, x=218, yoff=hi?40:primary?30:0;
 let lines='',outX=0;
 if(compact&&view==='power'&&!needs&&!di){
  const ap=outputL(523,96,v,n>1?'1':'',!primary),o=output(v,pt,'buck',ap.end+27,56,182);
  const ch=v.ic||'Current-mode PWM';
  let z=part('controller',ch,5,37,161,128,rect(9,44,151,113)+T(85,66,ch,'Ref')+T(150,101,'PWM','Pin','end')+T(19,101,'FB','Pin','start')+T(19,139,val(v.Fs,'Hz'),'Val','start'));
  z+=net(8,50,v.two&&v.fb==='first'?'V1':v.two&&v.fb==='split'?'Mix':'VOUT')+W('M8 50V96H9M160 96H253M379 62H420M379 130H420M379 96H523M449 28V42M449 82V110M449 150V166M'+ap.end+' 96h27V56')+D(449,96)+gnd(449,166)+inTag(449,28,pt);
  z+=part('driver',driver,246,20,144,136,rect(253,49,126,94)+T(316,39,driver,'Pin')+T(262,101,'PWM','Pin','start')+T(369,67,v.ig?'UGH/L':'GH','Pin','end')+T(369,101,v.ig?'PHS':'SW','Pin','end')+T(369,135,v.ig?'LGH/L':'GL','Pin','end'));
  z+=q(449,62,'Q1','','switches',false,v.iq||'High-side switch')+q(449,130,'Q2','','rectifiers',false,v.iq||'Low-side switch')+T(484,85,'SW','Net')+ap.z+o.z;
  if(primary)z+=D(449,35,6,'Ring')+T(462,41,'CS','Net','start');
  const signal=primary?'CS':n>1?'I1±':'I±';
  z+=part(P.shunted(v)?v.side==='winding'?'Rwi':'Rsh':'Ri','Current sense · '+val(v.Ri,'V/A'),109,116,116,33,T(151,139,'CS','Pin','end')+W('M160 134H173')+tag(173,134,signal));
  if(n>1)z+=part('N','Repeated power stage',220,148,180,39,T(316,174,n+' phases · '+val(360/n,'°')+' apart','Val'));
  return {z,w:o.w,h:204};
 }
 for(let i=0;i<nDraw;i++){
  const y=sy+i*pitch,p=inspect?phase:i+1,zc=di?0:34,ls=p*2,hs=ls-1,an=n===1?'':String(p);
  // The Renesas netlist numbers the drivers by controller pair, then PWM pin.
  // Each controller contributes two branches 180 degrees apart.
  const paired=v.ic==='ISL73847SEH'&&v.Nc*2===n,cc=Math.floor((p-1)/2),h=(p-1)%2;
  const slot=P.phaseIndex(v,p-1),angle=slot*360/n;
  const route=paired?'U'+(cc+1)+' PWM'+(h+1)+' · X'+slot:'';
  let z=part('driver',driver+' · Phase '+p+(route?' · '+route:''),16,-71,136,125,rect(21,-47,126,94)+T(84,-56,v.ig?'U'+((v.Nc||1)+p)+'  '+v.ig:driver,'Pin')+T(30,5,'PWM','Pin','start')+T(137,-zc+5,v.ig?'UGH/L':'GH','Pin','end')+(di?'':T(137,5,v.ig?'PHS':'SW','Pin','end')+T(137,39,v.ig?'LGH/L':'GL','Pin','end')));
  z+=W('M0 0H21M147 '+(-zc)+'H165V-34H'+(x-29)+(di?'':'M147 34H'+(x-29)+'M147 0H'+x))+D(x,0);
  z+=q(x,-34,'Q'+hs,'','switches',false,v.iq||'High-side switch')+W('M'+x+' -14V'+(di?26:14)+'M'+x+' -54V'+(hi?-64:primary?-104:-84))+(hi?move(x,-82,part('Rsh','Switch shunt',-12,-21,75,42,R(0,0)+pair(13,-3,'Rs',ohm(v.Rsh))))+W('M'+x+' -100V-104'):'')+inTag(x,hi||primary?-104:-84,pt);
  if(primary)z+=part('Ri','High-side switch current · '+val(v.Ri,'V/A'),x-12,-98,94,37,D(x,-79,8,'Ring')+pair(x+15,-82,'CS'+an,val(v.Ri,'V/A')));
  z+=di?part('rectifiers','D2 · Freewheel diode',x-15,14,50,42,diode(x,34,-90)+T(x+14,38,'D2','Ref','start')):q(x,34,'Q'+ls,'','rectifiers',false,v.iq||'Low-side switch');
  z+=W('M'+x+' '+(di?42:54)+'V'+(lo?62:83))+(lo?vr(x,80,'Rsh','Rs',ohm(v.Rsh))+W('M'+x+' 98v5')+gnd(x,103):gnd(x,83));
  const a=outputL(x+74,0,v,an,!lo&&!hi&&!primary);outX=a.end+5;
  z+=W('M'+x+' 0H'+(x+74)+'M'+a.end+' 0H'+outX)+T(x+37,-11,'SW'+an,'Net')+a.z;
  if(view==='power')z+=T(10,-10,'P'+p,'Net')+(route?T(84,-82,route,'Net'):'');
  if(n>1)z+=part('N','Phase count and interleaving',3,58,174,28,T(84,77,inspect?'Phase '+p+' of '+n+' · '+val(angle,'°'):nDraw===1?n+' phases · '+val(360/n,'°')+' apart':'Phase '+p+'   /   '+val(angle,'°'),'Val'));
  const high='Q'+hs,low=di?'D2':'Q'+ls;
  z+=seg(x,hi?-103:primary?-104:-84,x,hi?-100:-54,'vin','i'+high,high)
    +seg(x,-14,x,-1,'sw'+p,'i'+high,high)+seg(x,1,x,di?26:14,'sw'+p,'i'+low,low)
    +seg(x,di?42:54,x,lo?62:83,'','i'+low,low)
    +seg(x+1,0,x+74,0,'sw'+p,n>1?'iL'+p:'iL')+seg(a.end,0,outX,0,v.two?'v1':'vo',n>1?'iL'+p:'iL');
  if(!di)z+=seg(147,0,x-2,0,'sw'+p);
  if(hi)z+=seg(x,-64,x,-54,'','i'+high,high);
  lines+=move(0,y+yoff,z);
 }
 let j=nDraw===1?sy:(sy+ey)/2;
 if(nDraw>1)lines+=W('M'+outX+' '+(sy+yoff)+'V'+(ey+yoff))+D(outX,j+yoff);
 if(nDraw===1)lines+=W('M'+outX+' '+(j+yoff)+'v-35');
 lines+=seg(outX,sy+yoff,outX,nDraw>1?ey+yoff:sy+yoff-35,v.two?'v1':'vo',nDraw>1?'':n>1?'iL'+(inspect?phase:1):'iL');
 let o=output(v,pt,'buck',outX,j+yoff-(nDraw>1?0:35),j+yoff+(nDraw>1?144:109));
 if(inspect)lines+=T(18,sy+yoff+132,'All '+n+' phases share this output','Net','start');
 return {z:lines+o.z,w:o.w,h:Math.max(ey+yoff+(lo?127:107),j+yoff+(nDraw>1?171:136)),link:[sy+yoff,ey+yoff],rows:nDraw};
}
// The flybuck winding has the opposite polarity at the rectifier.
function flybuck(v,pt){
 const o=output(v,pt,'flybuck',366,198,314);
 let z=W('M99 107V138M99 178V220M99 260V314M99 198H215M263 198H366')+D(99,198)+gnd(99,314);
 z+=q(99,158,'Q1','GH')+q(99,240,'Q2','GL')+part('Lm','Coupled inductor · '+val(v.Lm,'H'),178,132,128,120,coil(239,198)+move(239,154,coil(0,0,180))+S('M207 173h64M207 179h64')+dot(210,189)+dot(267,163)+pair(239,223,'T1  '+v.Np+':'+v.Ns,val(v.Lm,'H'),'middle'));
 z+=W('M215 154H183V34H510V76M510 112V154H352M336 154H263M386 34V84M386 104V154')+D(386,34)+D(386,154)+load(510,94,val(v.I2,'A'),'I2','RL2')+cap(386,94,'C21','Caux',val(v.C21,'F'),ohm(v.Rc2))+T(447,137,'V2  '+val(v.V2t,'V'),'Net');
 z+=part('rectifiers','Flybuck output rectifier',324,116,40,51,diode(344,154,180)+T(344,137,'D2','Ref'));
 const tap=v.side==='switch'?vr(99,82,'Rsh','Rs',ohm(v.Rsh)):part('Ri','Switch current pick-up',86,62,90,40,D(99,82,8,'Ring')+pair(115,77,'CS',val(v.Ri,'V/A')));
 // Move the input flag above the switch current pick-up.
 z+=inTag(99,42,pt)+W('M99 42V'+(v.side==='switch'?64:107)+'M99 100V107')+tap;
 z+=seg(99,42,99,64,'vin','iQ1','Q1')+seg(99,100,99,138,v.side==='switch'?'':'vin','iQ1','Q1')
   +seg(99,178,99,197,'sw','iQ1','Q1')+seg(99,199,99,220,'sw','iQ2','Q2')
   +seg(99,260,99,314,'','iQ2','Q2')+seg(99,198,215,198,'sw','ip')+seg(263,198,366,198,'vo','ip')
   +seg(183,34,510,34,'v2')+seg(386,34,386,84,'v2','ic2aux')+seg(510,34,510,76,'v2','io2')
   +seg(263,154,336,154,'','iD2','D2')+seg(352,154,385,154,'','iD2','D2');
 return {z:z+o.z,w:o.w,h:347};
}
function boost(v,pt,inv){
 const y=67,b=264,sh=['inductor','winding'].includes(v.side);
 let z=inTag(48,y,pt),x;
 if(!inv){
  const a=outputL(107,y,v,'',sh);x=a.end+58;
  z+=W('M48 67H107M'+a.end+' 67H'+x)+a.z+D(x,y)+W('M'+x+' 67V106M'+x+' 146V181M'+x+' 217V264')+q(x,126,'Q1','GH')+gnd(x,b);
  z+=sh?W('M'+x+' 181V217'):v.side==='switch'?vr(x,199,'Rsh','Rs',ohm(v.Rsh)):W('M'+x+' 181V217')+part('Ri','Main switch current',x-15,180,95,43,D(x,199,8,'Ring')+pair(x+14,196,'CS',val(v.Ri,'V/A')));
 }else{
  x=329;
  z+=W('M48 67H97M133 67H199M239 67H329V88M329 136V150M329 186'+(v.side==='inductor'?'V205M329 241V264':'V264'))+(sh?W('M97 67H133'):senseTap(115,67,v))+part('switches','Q1 · Power switch',191,29,54,67,sw(219,67,-90)+T(219,53,'Q1','Ref')+T(219,112,'GH','Net'))+D(x,y)+gnd(x,b)+part('L','Inductor',315,88,96,48,coil(329,112,90)+pair(344,109,'L1',val(v.L,'H')))+vr(x,168,'RL','DCR',ohm(v.RL));
  if(sh){
   if(v.side==='inductor')z+=vr(x,223,'Rsh','Rs',ohm(v.Rsh));
   else z+=T(311,168,'ISEN','Net','end');
  }
 }
 let a=x+90;
 z+=W('M'+x+' 67H'+(a-8)+'M'+(a+8)+' 67h52')+part('rectifiers','D1 · Output rectifier',a-19,33,38,48,diode(a,67,inv?180:0)+T(a,50,'D1','Ref'));
 z+=seg(48,y,inv?97:107,y,'vin',inv?'iQ1':'iL',inv?'Q1':'');
 if(inv)z+=seg(133,67,199,67,sh?'vin':'','iQ1','Q1')+seg(239,67,329,67,'sw','iQ1','Q1')
          +seg(x,67,x,88,'sw','iL')+seg(x,136,x,150,'vdcr1','iL')
          +(v.side==='inductor'?seg(x,186,x,205,'vsh1','iL')+seg(x,241,x,264,'','iL'):seg(x,186,x,264,'','iL'));
 else z+=seg(x-58,y,x,y,'sw','iL')+seg(x,y,x,106,'sw','iQ1','Q1')+seg(x,146,x,181,'','iQ1','Q1');
 z+=seg(x+2,y,a-8,y,'sw','iD1','D1')+seg(a+8,y,a+60,y,v.two?'v1':'vo','iD1','D1');
 const o=output(v,pt,inv?'buckboost':'boost',a+60,y,b);
 return {z:z+o.z,w:o.w,h:304};
}
function srNote(kind,v){
 const skew=val(v.tsr||0,'s');
 if(['forward1','forward2','clamp'].includes(kind))return 'GF commands QF '+skew+' before the primary turns on. GW commands QW '+skew+' after primary turn-off. Gate isolation and drive circuits are implicit.';
 return 'S1 and S2 command '+Object.keys(E.gates(kind,v).secondary).join(' and ')+', respectively. The rectifier that blocks during a primary pulse turns back on '+skew+' after that pulse ends. Gate isolation and drive circuits are implicit.';
}
function isolated(v,pt,kind){
 const fly=kind==='flyback'||kind==='flyback2',two=kind==='forward2'||kind==='flyback2',clamp=kind==='clamp',pp=kind==='pushpull',bridge=kind==='bridge'||kind==='psfb',pairing=pp||bridge,sec=['inductor','winding','secondary'].includes(v.side),sr=v.rect==='sr';
 const x=bridge?383:pp?289:265,X=x+50,r=242,y=66;
 const {primary:drive,secondary:srDrive}=E.gates(kind,v);
 let z='',end;
 const src=(u,vv)=>inTag(u,vv,pt);
 function returnPath(x1){
  // Keep reset current out of a series primary sensor. Bridge and
  // push-pull controllers measure the sum of the two low-side currents.
  const pick=pairing?85:196;
  const taps=pairing&&v.side==='switch'?seg(37,261,pick-18,261,'','iRsh')+seg(pick+18,261,pp?126:117,261,'','iRsh'):'';
  return W('M'+x1+' 261H'+(pick+18)+'M'+(pick-18)+' 261H37')+gnd(37,261)+(sec?W('M'+(pick-18)+' 261h36'):senseTap(pick,261,v))+taps;
 }
 function winding(x,top,bot,name,primary=true){
  const mid=(top+bot)/2,nb=primary?-1:1,pol=E.windingSign(name,fly);
  return '<g data-winding="'+name+'" data-sign="'+pol+'">'+
    W('M'+x+' '+top+'V'+(mid-24)+'M'+x+' '+(mid+24)+'V'+bot)+coil(x,mid,primary?90:-90)+dot(x+nb*12,mid-25*pol)+'</g>';
 }
 const tt='T1   '+v.Np+':'+v.Ns;
 const nameY=pairing?29:32;
 if(two){
  z+=src(36,46)+W('M36 46H265V61M265 101V118H181a6 6 0 0 0 -12 0H129V181M129 197V261M265 182H175V93M175 77V46M265 182V202M265 242V261')+D(175,46)+D(129,261)+D(265,118)+D(265,182);
  z+=returnPath(265);
  z+=q(265,81,'Q1',drive[0])+q(265,222,'Q2',drive[0])+part('rectifiers','Two clamp diodes',110,72,80,140,diode(129,189,-90)+diode(175,85,-90)+T(114,194,'Dr1','Ref','end')+T(158,90,'Dr2','Ref','end'));
 }else if(!pairing){
  z+=src(36,46)+W('M36 46H265V118M265 182V202M265 242V261')+q(265,222,'Q1',drive[0])+returnPath(265);
  if(kind==='forward1'){
   z+=D(136,46)+W('M136 46V118M136 182V213M136 229V261')+D(136,261)+part('Np','Reset winding · Nr/Np = '+val(v.nr,''),59,107,95,85,winding(136,118,182,'WR')+pair(116,145,'Reset',val(v.nr,'')+' × Np','end'))+part('rectifiers','Reset diode',84,201,66,42,diode(136,221,-90)+T(118,226,'Dr','Ref','end'));
  }else if(clamp){
   z+=W('M162 46V79M162 99V133M162 173V186H265')+D(162,46)+D(265,186)+vc(162,89,'Ccl','Ccl',val(v.Ccl,'F'))+q(162,153,'Q2',drive[1]);
   if(v.Cd>0)z+=W('M80 46V50M80 86V99M80 119V124H162')+D(80,46)+D(162,124)+vr(80,68,'Rd','Rd',ohm(v.Rd),true)+vc(80,109,'Cd','Cd',val(v.Cd,'F'),true);
  }else if(kind==='flyback'&&v.Llk>0){
   z+=W('M99 46V71M99 107V127H160V99M160 79V46M160 127V149M160 165V187H265')+D(99,46)+D(160,46)+D(160,127)+D(265,187)+vr(99,89,'Rcl','Rcl',ohm(v.Rcl),true)+vc(160,89,'Ccl','Ccl',val(v.Ccl,'F'))+part('rectifiers','Clamp diode',112,137,64,39,diode(160,157,-90)+T(144,162,'Dc','Ref','end'));
  }
 }else if(pp){
  z+=src(38,140)+W('M38 140H120a6 6 0 0 1 12 0H289M289 76H126V195M126 235V261M289 204H220V211M220 251V261')+D(289,140)+D(126,261)+returnPath(220);
  z+=q(126,215,'QA',drive[0])+q(220,231,'QB',drive[1]);
 }else{
  const ps=kind==='psfb';
  z+=src(37,40)+W('M37 40H236V54M236 94V161H383M236 161V193M236 233V261M117 40V54M117 94V193M117 233V261M117 103H230a6 6 0 0 1 12 0H'+(ps?297:383))+D(117,40)+D(117,103)+D(117,261)+D(236,161)+returnPath(236);
  z+=q(117,74,'QA',drive[0])+q(117,213,'QB',drive[1])+q(236,74,'QC',drive[2])+q(236,213,'QD',drive[3]);
  if(ps)z+=L(321,103,'Lr','Lr',val(v.Lr,'H'))+W('M345 103H383');
 }
 const top=pairing?76:118,bot=pairing?204:182,pri=pp?winding(x,76,140,'WPA')+winding(x,140,204,'WPB'):bridge?winding(x,103,161,'WP'):winding(x,118,182,'WP');
 const a=pairing?72:118,f=pairing?208:182;
 const secw=pairing&&!v.doubler?winding(X,76,140,'WSA',false)+winding(X,140,204,'WSB',false):winding(X,top,v.doubler?176:bot,'WS',false);
 const core=S('M'+(x+22)+' '+a+'V'+f+'M'+(x+28)+' '+a+'V'+f);
 z+=part('Np','Transformer · '+tt+(pairing&&!v.doubler?' · center-tapped secondary':''),x-17,a-6,84,f-a+12,pri+secw+core+T(x+25,nameY,tt,'Ref'))+part('Lm','Magnetizing inductance',x-30,pairing?269:271,112,27,T(x+25,290,'Lm '+val(v.Lm,'H'),'Val'));
 const series=(x,y,ref,gate,below=false)=>{
  const s=sr?20:8;
  return W('M'+(x-58)+' '+y+'h'+(58-s)+'M'+(x+s)+' '+y+'h'+(58-s))+part('rectifiers',ref+' · '+(sr?'Synchronous rectifier':'Rectifier'),x-33,y-43,66,84,(sr?sw(x,y,90,!below):diode(x,y))+T(x-(ref==='QF'?12:0),y+(below?24:-13),ref,'Ref')+(sr?T(x,y+(below?-33:42),gate,'Net'):''));
 };
 const parallel=(x,y,ref,gate)=>{
  const s=sr?20:8;
  return W('M'+x+' '+y+'V'+(y+35-s)+'M'+x+' '+(y+35+s)+'V242')+part('rectifiers',ref+' · Freewheel '+(sr?'switch':'diode'),x-38,y+11,82,53,(sr?sw(x,y+35):diode(x,y+35,-90))+T(x+13,y+40,ref,'Ref','start')+(sr?T(x-32,y+39,gate,'Net','end'):''));
 };
 let Y=y,ret;
 if(!pairing){
  z+=W('M'+X+' 118V66M'+X+' 182V242')+series(X+58,y,fly?'D1':sr?'QF':'D1',srDrive.QF,sr);ret=X;
  if(fly)end=X+116;
  else{
   z+=D(X+116,y)+parallel(X+116,y,sr?'QW':'D2',srDrive.QW)+D(X+116,r)+W('M'+(X+116)+' 66h41');
   const a=outputL(X+157,y,v,'',sec);z+=a.z;end=a.end;
  }
 }else if(v.doubler){
  const m=176,t=58;
  // Leave space for the S1 flag clear of the dotted end of the secondary.
  z+=W('M'+X+' 76V58h156M'+X+' 176h60a6 6 0 0 1 12 0h84')+D(X+66,t)+D(X+132,m)+parallel(X+66,t,sr?'QS1':'D1',srDrive.QS1)+parallel(X+132,m,sr?'QS2':'D2',srDrive.QS2)+D(X+132,r);
  const a=outputL(X+156,t,v,'1',false),b=outputL(X+156,m,v,'2',false);
  z+=a.z+b.z+W('M'+b.end+' '+m+'V58')+D(a.end,t);end=a.end+4;z+=W('M'+a.end+' 58h4');Y=t;ret=X+66;
 }else{
  const m=204,t=58;
  z+=W('M'+X+' 76V58')+series(X+58,t,sr?'QSA':'DA',srDrive.QSA,sr)+series(X+58,m,sr?'QSB':'DB',srDrive.QSB,false);
  z+=W('M'+(X+116)+' 204V58h57M'+X+' 140h110a6 6 0 0 1 12 0h25V242')+D(X,140)+D(X+116,t);
  const a=outputL(X+173,t,v,'',false);z+=a.z;end=a.end;Y=t;ret=X+147;
 }
 let o=output(v,pt,kind,end,Y,r);
 z+=W('M'+ret+' 242H'+(end+23))+o.z;
 if(Object.keys(srDrive).length){
   const label=pairing?'S1 / S2 · SR timing':'GF / GW · SR timing';
   z+=part('rectifiers',srNote(kind,v),X+95,270,206,30,T(X+198,290,label+'  '+val(v.tsr||0,'s'),'Val'));
 }
 if(pp){
  z+=seg(38,140,119,140,'vin','iin')+seg(133,140,289,140,'vin','iin')
    +wire('M289 76H126V195','swa','ipa','QA')+wire('M289 204H220V211','swb','ipb','QB')
    +seg(126,235,126,261,'','iQA','QA')+seg(220,251,220,261,'','iQB','QB');
 }else if(bridge){
  z+=seg(37,40,117,40,'vin','iin')+seg(117,40,236,40,'vin','iQC','QC');
  for(const [u,j,k,id,yy] of [[117,'QA','QB','swa',103],[236,'QC','QD','swb',161]]){
   z+=seg(u,40,u,54,'vin','i'+j,j)+seg(u,94,u,yy,id,'i'+j,j)+seg(u,yy,u,193,id,'i'+k,k)+seg(u,233,u,261,'','i'+k,k);
  }
  z+=seg(117,103,229,103,'swa','ip')+seg(243,103,kind==='psfb'?297:383,103,'swa','ip')+seg(236,161,383,161,'swb','ip');
  if(kind==='psfb')z+=seg(345,103,383,103,'vpri','ip');
 }else if(two){
  z+=seg(36,46,175,46,'vin','iin')+wire('M175 46H265V61','vin','iQ1','Q1')
   +seg(265,101,265,118,'','iQ1','Q1')+seg(265,182,265,202,'','iQ2','Q2')+seg(265,242,265,261,'','iQ2','Q2')
   +wire('M265 118H181M169 118H129V181','','iDr1','Dr1')+seg(129,197,129,261,'','iDr1','Dr1')
   +wire('M265 182H175V93','','iDr2','Dr2')+seg(175,46,175,77,'vin','iDr2','Dr2');
 }else{
  const rcd=kind==='flyback'&&v.Llk>0;
  const first=kind==='forward1'?136:clamp?(v.Cd>0?80:162):rcd?99:265;
  const last=clamp?162:rcd?160:first;
  z+=seg(36,46,first,46,'vin','iin');
  if(first<last)z+=seg(first,46,last,46,'vin');
  z+=wire('M'+last+' 46H265V118','vin','ip');
  const tap=clamp?186:rcd?187:182;
  if(tap>182)z+=seg(265,182,265,tap,'sw','ip');
  z+=seg(265,tap,265,202,'sw','iQ1','Q1')+seg(265,242,265,261,'','iQ1','Q1');
  if(kind==='forward1')z+=seg(136,46,136,118,'vin','iDr','Dr')+seg(136,182,136,213,'','iDr','Dr')+seg(136,229,136,261,'','iDr','Dr');
  if(clamp)z+=seg(162,46,162,79,'vin','icl')+seg(162,99,162,123,'vcl','icl')+wire('M162 173V186H265','sw','iQ2','Q2');
  if(rcd)z+=wire('M160 165V187H265','sw','iDc','Dc')+seg(160,127,160,149,'vcl','iDc','Dc')+seg(160,99,160,127,'vcl','icl')+seg(160,46,160,79,'vin','icl');
 }
 const path=(vx,p,ref)=>seg(X,p,X+(sr?38:50),p,vx,'i'+ref,ref)+seg(X+(sr?78:66),p,X+116,p,fly?(v.two?'v1':'vo'):'vrect','i'+ref,ref);
 if(!pairing){
  const ref=fly?'D1':sr?'QF':'D1',free=sr?'QW':'D2';
  z+=path('vsec',66,ref)+seg(X,66,X,118,'vsec','i'+ref,ref);
  if(!fly)z+=seg(X+116,66,X+157,66,'vrect','iL')+seg(X+116,66,X+116,sr?81:93,'vrect','i'+free,free)+seg(X+116,sr?121:109,X+116,242,'','i'+free,free);
 }else if(v.doubler){
  for(const [i,y] of [[1,58],[2,176]]){
    const ref=(sr?'QS':'D')+i,j=X+i*66,id='vrect'+i;
    z+=seg(j,y,X+156,y,id,'iL'+i)+seg(j,y,j,y+(sr?15:27),id,'i'+ref,ref)+seg(j,y+(sr?55:43),j,242,'','i'+ref,ref);
    if(i===1)z+=seg(X,58,j,58,id);
    else z+=wire('M'+X+' 176h60m12 0h60',id);
  }
  z+=seg(end-4,58,end-4,176,v.two?'v1':'vo','iL2');
 }else{
  z+=path('vseca',58,sr?'QSA':'DA')+path('vsecb',204,sr?'QSB':'DB')+seg(X+116,204,X+116,58,'vrect',sr?'iQSB':'iDB',sr?'QSB':'DB')+seg(X+116,58,X+173,58,'vrect','iL');
 }
 return {z,w:o.w,h:324};
}
// A and B are selectable small-signal cuts. They are separate from the
// component pick list and never create a physical part or edit a design.
function probe(x,y,key,detail=false){
 const a=key==='Tm',letter=a?'A':'B',title=a?'Command':U.R.v.amp==='opto'?'Sense input':'Divider';
 const dy=a?-63:63,back=a?-1:1;
 const mark=detail?
    '<rect class="piHit" x="-78" y="'+(a?-83:17)+'" width="156" height="66"/>'+
    '<g class="piCaption"><rect class="piTag" x="-78" y="'+(dy-18)+'" width="156" height="36" rx="9"/>'+
    T(-53,dy+6,letter,'Probe')+T(13,dy+6,title,'ProbeName')+'</g>'+
    '<path class="piGuide" d="M0 '+(back*45)+'V'+(back*21)+'"/>'+
    '<circle class="piPort" r="17"/>'+
    '<path class="piShort" d="M-16 0H16"/>'+
    '<g class="piSignal"><path d="M-12 0Q-6 -17 0 0T12 0"/>'+
    T(a?24:-24,-8,'+','Polarity')+T(a?-24:24,-8,'−','Polarity')+T(0,a?40:-28,'V_INJ','Source')+'</g>':
    '<circle class="piHalo" r="21"/><circle class="piDot" r="16"/>'+T(0,7,letter,'Probe');
 return '<g class="cxProbe'+(detail?' piLarge':' piSmall')+'" data-injection="'+key+'" role="button" tabindex="0" transform="translate('+x+' '+y+')">'+mark+'</g>';
}
function paintProbes(board,state){
 if(!state)return;
 for(const item of board.querySelectorAll('[data-injection]')){
   const key=item.dataset.injection,a=key==='Tm',letter=a?'A':'B',name=a?'Command':state.opto?'Sense input':'Divider';
   const active=state.active&&key===state.key,matched=active&&state.matched,available=a?state.command:state.divider;
   const where=a?'after compensation, before the PWM':state.opto?'before the combined TL431 and LED feedback model':
    state.tap==='FBM'?'after the split feedback network, before the divider':state.tap==='V1'?'before the second LC, at the top of the divider':'at the top of the output divider';
   const desc=active?(matched?'Studio and SIMPLIS':'SIMPLIS only')+' · '+state.ratio:
    available?'Select for Studio and SIMPLIS':(state.model==='startup'?'Startup has no AC source':a&&state.model==='chips'?'Internal command is inaccessible in the IC model':'Unavailable for this circuit')+'. Select for options.';
   item.classList.toggle('piHere',!!active);
   item.classList.toggle('piMatched',!!matched);
   item.classList.toggle('piLocked',!available);
   item.setAttribute('aria-pressed',String(!!matched));
   item.dataset.exported=String(!!active);
   item.dataset.available=String(!!available);
   item.setAttribute('aria-label',letter+' · '+name+' injection '+where+'. '+desc);
 }
 // The vendor's external COMP pin is not an accessible PWM break.
 const vendor=state.model==='chips'||state.model==='startup';
 for(const [name,label] of [['return',vendor?'COMP':'VCA'],['drive',vendor?'internal':'VC'],['feedback',state.model==='startup'?'': 'FBT']]){
   const text=board.querySelector('.piMap [data-node="'+name+'"] text');
   if(text&&text.textContent!==label)text.textContent=label;
 }
 const signal=board.querySelector('.piStatus');
 if(signal)signal.textContent=state.active?(state.matched?'Studio + SIMPLIS':'SIMPLIS')+'   '+state.ratio:state.model==='startup'?'Startup · no AC source':state.blocked?'Export unavailable':'No AC injection';
}
U.refreshInjectionMarkers=()=>{
 const state=U.injectionState?.();
 for(const board of document.querySelectorAll('.cxBoard'))paintProbes(board,state);
};
// The enlarged small-signal diagram keeps the injection source and polarity
// explicit. The inactive port is a continuous wire, with no second injection.
function injections(v,kind){
 const opto=v.amp==='opto',gm=v.amp==='gm';
 const tap=U.injectionState?.()?.tap||(v.two&&v.fb==='split'?'FBM':v.two&&v.fb==='first'?'V1':'OUT');
 const split=tap==='FBM',first=tap==='V1',y=96,q=218;
 const flow=(x,y,left=false)=>move(x,y,W('M-8 -4L0 0L-8 4Z','Fill'),left?180:0);
 const mod=gm||v.amp==='gmf'?'gm':opto?'TL431 + opto':'Op amp',droop=v.RLLg>0||U.R.op?.opt?.line;
 const block=(x,y,w,title,sub,key)=>part(key,title,x,y,w,78,rect(x,y,w,78,'Chip',7)+T(x+w/2,y+33,title,'Ref')+T(x+w/2,y+55,sub,'Val'));
 let z=block(77,57,143,opto?'Feedback':'Error amplifier',mod+(droop?' + droop':''),'controller')+
   block(415,57,151,'PWM + stage','Current loop','controller')+
   W('M220 96H415M566 96H'+(v.two?662:785))+flow(415,96)+flow(601,96)+
   '<g data-node="return">'+T(255,84,'VCA','Net')+'</g><g data-node="drive">'+T(380,84,'VC','Net')+'</g>'+
   T(380,206,tap,'Net')+'<g data-node="feedback">'+T(255,206,'FBT','Net')+'</g>';
 // The divider and the LED are internal to one behavioral block for
 // optocoupled feedback. A source in series with Ru alone would differ.
 if(opto){
  z+=W('M77 96H40V218H'+(split?653:first?625:785))+flow(77,96)+flow(158,218,true)+
    T(65,204,'Feedback input','Val','start');
 }else{
  const {top,bottom}=E.divider(v);
  z+=W('M77 96H40V218H140M176 218H'+(split?653:first?625:785))+flow(77,96)+flow(116,218,true)+
    part(gm?'Rtop':'R1','Upper divider resistor',117,166,82,68,R(158,q,0)+pair(158,185,gm?'Rtop':'R1',ohm(top),'middle'))+
    T(51,158,gm&&v.ic?'VFBP':'FB','Net','start');
  if(bottom>0&&Number.isFinite(bottom))
   z+=D(40,q)+W('M40 218V238M40 274V288')+vr(40,256,gm?'Rbot':'R1',gm?'Rbot':'Rb',ohm(bottom))+gnd(40,288);
 }
 // Show both banks around Lf so a pre-filter pickoff cannot be mistaken
 // for remote sensing after the filter. The bank labels are equivalents.
 const bank=(x,key,label,Cval,left=false)=>D(x,96)+W('M'+x+' 96V148M'+x+' 168V183')+
   vc(x,158,key,label,val(Cval,'F'),left)+gnd(x,183,P.KIND[kind].iso&&kind!=='flybuck');
 if(v.two){
  z+=bank(583,'C','COUT',v.C,true)+bank(718,'Cf','Cf',v.Cf);
  z+=net(625,96,'V1')+L(686,96,'Lf','Lf',val(v.Lf,'H'))+W('M710 96H785');
  if(split){
   z+=D(625,96)+W('M625 96V147M625 167V218H653M689 218H785V96')+D(625,q)+
     vc(625,157,'Ch','Ch',val(v.Ch,'F'))+
     part('Rh','Split feedback resistor',650,197,73,80,R(671,q,0)+pair(671,246,'Rh',ohm(v.Rh),'middle'));
  }else if(first)z+=D(625,96)+W('M625 96V218');
  else z+=W('M785 96V218');
 }else z+=bank(642,'C','COUT',v.C)+W('M785 96V218');
 z+=seg(224,96,282,96,'vc')+seg(350,96,408,96,'vc');
 if(kind!=='buckboost'){
  z+=seg(566,96,v.two?662:785,96,v.two?'v1':'vo');
  if(v.two)z+=seg(712,96,785,96,'vo')+seg(718,97,718,148,'vo','icf')+seg(583,97,583,148,'v1','icap');
  else z+=seg(642,97,642,148,'vo','icap');
  if(!split)z+=seg(365,218,first?625:785,218,first?'v1':'vo');
 }
 z+=net(785,96,kind==='buckboost'?'|VOUT|':'OUT')+flow(456,q,true);
 z+=probe(318,y,'Tm',true)+probe(318,q,'Tdivider',true);
 z+='<text x="466" y="282" text-anchor="start" class="piStatus">AC injection</text>';
 return {z:'<g class="piMap">'+z+'</g>',w:821,h:312};
}


function opto(v,kind){
 const q=U.R.op?.iso,sec=P.KIND[kind].iso&&kind!=='flybuck';
 let z=net(31,45,'VOUT')+net(151,45,v.two?'V1':'VOUT')+net(246,45,'VDD')+W('M31 45V53M31 89V208M31 244V264M151 45V52M151 88V107M151 123V218M151 238V264M246 45V52M246 88V102M246 128V147M246 95H279')+gnd(31,264,sec)+gnd(151,264,sec)+gnd(246,147);
 z+=vr(31,71,'Ru','Ru',ohm(v.Ru))+vr(31,226,'Ru','Rl',ohm(q?.Rl))+vr(151,70,'RLED','RLED',ohm(v.RLED),true)+vr(246,70,'CTR','Rpu',ohm(v.Rpu),true);
 z+=W('M31 184H81M101 184H151M31 200H118V228H142M151 96H97V97M97 133V142H151')+D(31,184)+D(31,200)+D(151,96)+D(151,142)+D(151,184);
 z+=part('C1','C1 · '+val(v.C1,'F'),57,146,71,50,C(91,184,90)+pair(91,157,'C1',val(v.C1,'F'),'middle'));
 z+=part('CTR','TL431 and optocoupler',131,96,125,44,diode(151,115,90)+S('M161 110h32l-5-4m5 4l-5 4m-27 5h32l-5-4m5 4l-5 4M236 105v20M246 102v4l-10 6m0 7l10 5v4')+R(97,115)+T(86,126,'Rb','Ref','end')+T(171,164,'CTR '+val(v.CTR,''),'Val')+diode(151,228,-90)+S('M151 218v2m0 16v2M142 228h8')+T(165,251,'TL431','Ref','start'))+W('M201 18V96M201 128V149M201 169V225M201 262V277','Barrier')+D(246,95);
 // This bracket indicates a single modeled input common to both paths.
 z+=W('M31 11V-2H151V11','Barrier')+probe(91,-2,'Tdivider');
 return {w:279,z,fb:95};
}
function feedback(v,kind){
 if(v.amp==='opto')return opto(v,kind);
 const split=v.two&&v.fb==='split',gm=v.amp==='gm',name=kind==='buckboost'?'|VOUT|':v.two&&v.fb==='first'?'V1':'VOUT';
 const {top,bottom:bot}=E.divider(v);
 let z=split?net(26,-9,'VOUT')+net(130,-9,'V1')+W('M26 -9V-4M26 32V37H130V24M130 4V-9M26 37V79')+D(26,37)+vr(26,14,'Rh','Rh',ohm(v.Rh))+vc(130,14,'Ch','Ch',val(v.Ch,'F'))+T(51,61,'FBM','Net','start'):net(26,37,name)+W('M26 37V79');
 z+=probe(26,58,'Tdivider');
 const fb=133;
 z+=vr(26,97,gm?'Rtop':'R1',gm?'Rtop':'R1',ohm(top))+vr(26,164,gm?'Rbot':'R1',gm?'Rbot':'Rb',v.Vo>0&&Number.isFinite(bot)&&bot>0?ohm(bot):'Open')+D(26,fb)+W('M26 115V146M26 182v6');
 const w=gm?187:248;
 z+=W('M26 133H'+w);
 if(gm){
  z+=W('M26 188H187M26 188v5M187 216H26V222M26 258V267M26 287V297H149M90 297v4')+D(26,188)+gnd(26,193)+D(90,297)+gnd(90,301);
  z+=vr(26,240,'R2','R2',ohm(v.R2))+vc(26,277,'C1','C1',val(v.C1,'F'));
  if(v.C2>0)z+=W('M149 216V246M149 266V297')+D(149,216)+vc(149,256,'C2','C2',val(v.C2,'F'),true);
 }else{
  z+=gnd(26,188)+D(107,133)+W('M107 133V154M107 190V208M107 228V251H248')+vr(107,172,'R2','R2',ohm(v.R2))+vc(107,218,'C1','C1',val(v.C1,'F'));
  if(v.C2>0)z+=W('M178 133V181M178 201V251')+D(178,133)+D(178,251)+vc(178,191,'C2','C2',val(v.C2,'F'));
 }
 return {z,w,fb,gm};
}
function controller(v,kind,pwr,detail){
 const f=feedback(v,kind),gm=f.gm,opto=v.amp==='opto',buck=kind==='buck',a=f.w,w=181,two=pwr.rows===2;
 const top=two?60:61,below=two?430:gm?324:305;
 const at=two?76:0,name=v.ic||'Peak current PWM';
 let z=move(0,at,f.z),pins=T(a+w/2,top-30,v.Nc>1?'U1 … U'+v.Nc:'U1','Ref')+T(a+w/2,top-12,name,'Val')+T(a+9,f.fb+at+5,opto?'COMP':v.ic?'VFBP':'FB','Pin','start');
 if(gm)pins+=T(a+9,193+at,v.ic?'VFBN':'GND','Pin','start');
 if(!opto)pins+=T(a+9,(gm?221:256)+at,'COMP','Pin','start');
 const right=a+w,end=right+79,csy=two?153:174,dy=pwr.link?(below-pwr.h)/2:0,dr=pwr.link?Math.max(0,dy):0,cy=pwr.link?Math.max(0,-dy):0;
 const cs=v.side==='ct'?'CT1':v.side==='winding'?'DCR':P.shunted(v)?'Rs':'CS';
 const {primary,secondary}=E.gates(kind,v),channels=[...primary,...Object.values(secondary)];
 let links='';
 if(buck){
  for(let i=0;i<(two?2:1);i++){
   let line=pwr.link[i]+dr-cy;
   pins+=T(right-8,line+5,'PWM'+(i+1),'Pin','end');links+=W('M'+right+' '+line+'H'+(detail?right+22:end))+(detail?T(right+30,line+5,'P'+(i+1),'Net','start'):'');
   if(v.side==='primary'&&v.N>1){
    const y=(two?csy+i*52:184);
    links+=W('M'+right+' '+y+'h14')+tag(right+14,y,'CS'+(i+1));
    pins+=T(right-8,y+5,'CS'+(i+1),'Pin','end');
   }
   if(v.side==='inductor'||v.side==='winding'){
    const p=v.N>1?i+1:'';
    for(let n=0;n<2;n++){
     let y=(two?csy+i*68:176)+n*27,sign=n?'−':'+';
     links+=W('M'+right+' '+y+'h14')+tag(right+14,y,'I'+p+sign);
     pins+=T(right-8,y+5,v.ic?'ISEN'+(i+1)+(n?'N':'P'):'CS'+p+sign,'Pin','end');
    }
   }
  }
 }else{
  const srPin=Object.fromEntries(Object.entries(secondary).map(([ref,signal])=>[signal,ref]));
  channels.forEach((k,i)=>{
   const yy=(channels.length>4?79:85)+25*i,label=srPin[k]?'SR '+srPin[k].slice(1):primary.length===1?'Gate':primary.length===2?i?'OUT B':'OUT A':k;
   pins+=T(right-8,yy+5,label,'Pin','end');
   links+='<g data-drive="'+k+'">'+W('M'+right+' '+yy+'h13')+tag(right+13,yy,k)+'</g>';
  });
 }
 if(!buck&&['inductor','winding'].includes(v.side)&&kind!=='buckboost'){
  for(let n=0;n<2;n++){
   const yy=205+n*27,sign=n?'−':'+';
   links+=W('M'+right+' '+yy+'h14')+tag(right+14,yy,'I'+sign);
   pins+=T(right-8,yy+5,'CS'+sign,'Pin','end');
  }
 }else if(!buck||(!['inductor','winding'].includes(v.side)&&!(v.side==='primary'&&v.N>1))){
  const yy=two?200:channels.length>4?242:212;pins+=T(right-8,yy+5,'Sense','Pin','end');links+=part(v.side==='ct'?'Nct':P.shunted(v)?v.side==='winding'?'Rwi':'Rsh':'Ri','Current sense · '+val(v.Ri,'V/A'),right+2,yy-16,68,32,W('M'+right+' '+yy+'h13')+tag(right+13,yy,cs));
 }
 const bottom=two?382:271;
 let chip=part('controller',name+' · functional pins',a-3,top-43,w+6,bottom-top+47,rect(a,top,w,bottom-top)+pins);
 let foot=part('Fs','Switching frequency',a,bottom+3,w,27,T(a+w/2,bottom+22,val(v.Fs,'Hz',4),'Ref'));
 const sg=part('Se','Compensation ramp · '+val(v.Se,'V/s'),a+9,top+8,60,43,W('M'+(a+13)+' '+(top+28)+'l10 -14v14l10-14v14l10-14v14','Ramp')+T(a+49,top+27,'Se','Net','start'));
 // The command injection is inside the functional controller, after the
 // compensator and any level shift. The external COMP pin stays untouched.
 const ay=opto?95:117;
 z+=chip+foot+links+(!opto?sg:'');
 z+=move(a,ay,(opto?'':T(20,5,'EA','Pin'))+W((opto?'M48':'M34')+' 0H93')+W('M85 -4L93 0L85 4Z','Fill')+T(96,5,'PWM','Pin','start')+probe(opto?68:61,0,'Tm'));
 return {z,w:end,h:two?430:below};
}
// Expanded current-sense circuit, shown for one phase when interleaved.
function sensing(v,kind){
 const ct=v.side==='ct',wind=v.side==='winding',low=v.side==='low';
 const label=({ct:'Primary current',primary:kind==='buck'?'High-side switch current':P.KIND[kind].iso&&kind!=='flybuck'?'Primary current':'Switch current',secondary:'Output inductor',switch:'Switch current',inductor:'Inductor current',winding:'Winding current',low:'Low-side current'})[v.side];
 let z='',w=790;
 if(ct){
  const back=v.rst==='supply',clamp=v.rst==='clamp',syn=v.rect==='sr'&&!back;
  z+=part('Nct','CT1 · Main switch current',7,13,186,215,W('M58 44V215M106 62V106M106 154V202H190')+coil(106,130,-90)+dot(93,106)+S('M79 98v64M85 98v64')+W('M53 133h10l-5 8Z','Fill')+pair(121,126,'CT1  1:'+v.Nct,val(v.Lct,'H'))+T(58,30,'Primary','Ref'));
  z+=W('M106 62H'+(back?'447':'338')+'M190 202H'+(back?'373':'447')+'M447 62V114M447 150V202M447 62H489V119H557')+D(447,62)+vr(447,132,'Ri','Rb',ohm(v.Ri*v.Nct))+gnd(447,202);
  if(back){
   z+=W('M389 202H447M287 202V151M287 115V103')+D(287,202)+vr(287,133,'Ri','Rr',ohm(v.Rrt))+net(287,103,val(v.Vrt,'V'))+diode(381,202,180);
  }else{
   z+=D(263,62)+D(263,202);
   if(clamp)z+=part('Ri','Reset clamp · '+val(v.Vzt,'V'),247,97,87,62,rect(247,97,87,62)+W('M263 62V97M263 159V202')+pair(290,123,'Reset',val(v.Vzt,'V'),'middle'));
   else z+=W('M263 62V114M263 150V202')+vr(263,132,'Ri','Rr',ohm(v.Rrt));
   z+=syn?W('M338 62h22M400 62H447')+sw(380,62,90,true)+T(380,106,'Sync','Net'):W('M338 62h34M388 62H447')+diode(380,62);
  }
  if(v.Cwt>0)z+=D(217,62)+D(217,202)+W('M217 62V122M217 142V202')+C(217,132)+T(217,47,val(v.Cwt,'F'),'Val');
 }else if(P.shunted(v)){
  const b=wind?v.Rwi:v.Rsh;
  z+=T(18,29,label,'Net','start')+W('M21 89H112M160 89H202M238 89H298M77 89V179H132M280 89V133H354M168 179H354')+D(77,89)+D(280,89);
  z+=L(136,89,wind?'L':'Rsh',wind?'L':'Ls',val(wind?v.L:v.Lsh,'H'));
  z+=part(wind?'Rwi':'Rsh','Sense element · '+ohm(b),182,36,75,66,R(220,89,0)+pair(220,56,wind?'DCR':'Rs',ohm(b),'middle'));
  z+=W('M290 85l8 4 -8 4','Fill');
  z+=v.Rfs>0?part('Rfs','Sense filter · '+ohm(v.Rfs),118,169,64,65,R(150,179,0)+pair(150,206,'Rf',ohm(v.Rfs),'middle')):W('M132 179H168');
  if(v.Cfs>0)z+=W('M280 133H223V146M223 166V179')+C(223,156)+D(280,133)+D(223,179)+part('Cfs','Sense filter · '+val(v.Cfs,'F'),198,141,72,89,pair(223,206,'Cf',val(v.Cfs,'F'),'middle'));
  z+=part('Ri','Amplifier gain',347,98,110,139,W('M354 113V199L436 156Z','Chip')+T(366,137,'−','Ref')+T(366,184,'+','Ref')+T(386,161,'G','Ref')+T(387,221,'G = '+val(v.Ri/b,''),'Val'));
  if(low)z+=W('M436 156h18M529 156H557V119')+rect(454,130,75,52)+T(491,153,'Hold','Ref')+T(491,170,'+ ramp','Val');
  else z+=W('M436 156H557V119');
 }else{
  z+=W('M39 119H201M341 119H557')+T(45,105,label,'Net','start')+W('M194 115l7 4 -7 4','Fill');
  z+=part('Ri','Current amplifier · '+val(v.Ri,'V/A'),192,52,157,128,W('M201 65V173L341 119Z','Chip')+pair(221,110,'Ri',val(v.Ri,'V/A')));
  z+=part('Ri','Sensed current',43,151,255,39,T(45,180,'Current-to-voltage gain','Val','start'));
 }
 z+=W('M557 119H581M609 119H680M595 105V60H567M680 159H614M752 139H782')+D(595,119,14,'Chip')+T(595,124,'+','Ref');
 z+=part('Se','Compensation ramp',441,12,157,55,W('M510 60l14-20v20l14-20v20l14-20v20H567','Ramp')+T(524,29,'Se  '+val(v.Se,'V/s'),'Val'));
 z+=part('controller','Peak PWM comparator',669,83,100,119,W('M680 94V184L752 139Z','Chip')+T(692,124,'+','Ref')+T(692,164,'−','Ref')+T(719,206,'Comparator','Val'))+probe(633,159,'Tm')+T(664,149,'VC','Net')+T(761,122,'Reset','Net')+W('M775 135l7 4 -7 4','Fill');
 z+=seg(615,159,618,159,'vc')+seg(648,159,680,159,'vc')+seg(609,119,680,119,'sum')+seg(595,60,595,104,'ramp');
 if(ct)z+=seg(58,44,58,215,'','ict')+seg(447,63,447,114,'vrb','ib')+seg(447,62,489,62,'vrb');
 else if(P.shunted(v)){
   const coil=kind==='buck'&&v.N>1?'iL1':'iL';
   const common=kind==='pushpull'||kind==='bridge';
   const current=low?'iQ2':v.side==='switch'?(common?'iRsh':'iQ1'):coil;
   z+=seg(21,89,112,89,'',current)+seg(160,89,202,89,'',current)+seg(238,89,298,89,'',current);
   z+=wire('M'+(low?529:436)+' 156H557V119','cs');
 }else z+=seg(341,119,557,119,'cs');
 z+=seg(557,119,581,119,'cs');
 if(kind==='buck'){
   const note=v.side==='primary'?'Studio · +Q1 switch current during on-time. The off-time current signal is zero.':
    (low?'Studio · −Q2 current, held at the valley. ':v.side==='switch'?'Studio · +Q1 current. ':'Studio · +inductor current. ')+
    (wind?'The RC network senses the same winding DCR.':v.side==='inductor'?'The series path includes DCR and the sense resistor.':'The switch shunt contributes only to the sense signal.');
   z+=T(18,256,note,'Val','start');
 }
 if(kind!=='buck'&&P.shunted(v)){
   const note=wind?'DCR is shared by the power winding and its sense network.':
     v.side==='inductor'?'DCR and Rs both contribute to the series drop. Ls affects the sense signal only.':
     (kind==='pushpull'?'QA + QB. ':kind==='bridge'?'QB + QD. ':'')+'Switch shunt uses a signal copy. Its series loss is excluded.';
   z+=T(18,256,note,'Val','start');
 }
 return {z,w,h:kind==='buck'||P.shunted(v)?277:248};
}
function render(kind,v,pt,view,compact,phase=0){
 if(view==='injections')return injections(v,kind);
 if(view==='sense')return sensing(v,kind);
 const vm=view==='feedback'?'all':view,p=kind==='buck'?buck(v,pt,compact,vm,phase):kind==='flybuck'?flybuck(v,pt):kind==='boost'||kind==='buckboost'?boost(v,pt,kind==='buckboost'):isolated(v,pt,kind);
 if(view==='power')return p;
 const c=controller(v,kind,p,view==='feedback'), a=Math.max(c.h,p.h);
 const lift=v.two&&v.fb==='split'?38:v.amp==='opto'?20:0;
 if(view==='feedback'){
  const isGM=v.amp==='gm',t=(v.amp==='opto'?'TL431  ·  '+val(v.Vdd,'V'):isGM||v.amp==='gmf'?'gm  ·  '+val(v.gm,'S'):'Type II  ·  op amp');
  const x=c.w+52;
 
  const o=output(v,pt,kind,x,92,245);
  return {z:move(0,lift,c.z)+move(0,lift+(c.h-317)/2,W('M'+(x-17)+' 92H'+x)+T(x-17,80,'Σi','Net')+o.z+T(x+6,293,t,'Val','start')),w:o.w,h:c.h+lift};
 }
 return {z:move(0,lift+(a-c.h)/2,c.z)+move(c.w,lift+(a-p.h)/2,p.z),w:c.w+p.w,h:a+lift};
}
// Schematic camera. Every transform is expressed in the SVG's original units.
// Fit is always the complete circuit. Zoom to part targets a readable on-screen scale.
U.studioCanvas=function(options={}){
 const opt={...options},compact=!!opt.compact,views={all:'Overview',power:'Power stage',sense:'Current sense',feedback:'Feedback',injections:'Injections'};
 let mode=compact?'power':'all',phase=null,zoom=1,xc=0,yc=0,w=1,m=1,svg,src,drag,skip=false,active,library;
 const host=h('div.cxBoard'+(compact?'.cxSmall':'')),bar=h('div.cxToolbar');
 const help='Tab to A or B and press Enter to select the injection. Arrow keys move between parts. Enter inspects. F zooms to a part. + and − zoom. Shift and arrows pan. 0 fits the drawing.';
 const pane=h('div.cxPane',{tabindex:'-1',role:'group','aria-label':'Interactive schematic','aria-description':help});
 const hint=h('div.cxPeek',{hidden:true,'aria-hidden':'true'});
 host.append(bar,pane);
 const btn=(label,title,fn,k='')=>h('button.cxCtl'+k,{type:'button',title,'aria-label':title,onclick:fn},label);
 const parts=()=>Array.from(pane.querySelectorAll('[data-component]'));
 const canonical=k=>k==='Ccer1'&&!(U.R?.v?.ncer>0)?'C':({Rc:'C',Lesl:'C',nC:'C',Cone:'C',Ns:'Np',Rcer:'Ccer1',ncer:'Ccer1',Rcf:'Cf',RLf:'Lf',Ccer:'Ccer1',Cout:'C',Rone:'C',Lone:'C',Rcer1:'Ccer1',Lcer1:'Ccer1',Vg1:'Vg',Vg2:'Vg',Vo:'Io',Iom:'Io',load:'Io',Rslp:'Se',Rosc:'Fs',Lsh:'Rsh',ind:'L',gm:'controller',trafo:'Np'})[k]||k;
 const find=k=>parts().find(p=>p.dataset.component===canonical(k));
 const current=()=>active&&pane.contains(active)&&active.dataset.component===canonical(opt.selected)?active:find(opt.selected);
 const factor=()=>Math.min(pane.clientWidth/w,pane.clientHeight/m);
 const hide=()=>{hint.hidden=true};
 function cam(){
  if(!svg)return;
  const s=factor()*zoom;
  if(s>0){
   const edge=(length,screen)=>Math.max(0,(length-screen/s)/2);
   const dx=edge(w,pane.clientWidth),dy=edge(m,pane.clientHeight);
   xc=Math.max(-dx,Math.min(dx,xc));yc=Math.max(-dy,Math.min(dy,yc));
   // Prevent fine wires from disappearing when many branches share the pane.
   svg.classList.toggle('cxFine',s<.57);
  }
  const ax=w/zoom,ay=m/zoom;
  svg.setAttribute('viewBox',[(w-ax)/2+xc,(m-ay)/2+yc,ax,ay].join(' '));
  level.textContent='Fit';
  level.dataset.percent=zoom===1?'':' '+Math.round(zoom*100)+'%';
  level.setAttribute('aria-pressed',String(zoom===1));
  level.title=zoom===1?'Fitted to the panel · 0':Math.round(zoom*100)+'% · Fit schematic · 0';
  less.disabled=zoom<=1;more.disabled=zoom>=20;
  pane.classList.toggle('cxMagnified',zoom>1);
  hide();
 }
 const fit=()=>{zoom=1;xc=yc=0;cam()};
 // The halo is a stable hit box. Labels can extend beyond it on a long part name.
 function center(g){
  const halo=g.querySelector('.cxHalo')||g,b=halo.getBoundingClientRect(),matrix=svg?.getScreenCTM();
  if(!matrix||matrix.a<=0)return null;
  return new DOMPoint(b.x+b.width/2,b.y+b.height/2).matrixTransform(matrix.inverse());
 }
 function focusPart(g,read=true){
  if(!g)return false;
  const p=center(g),f=factor();if(!p||f<=0)return false;
  if(read)zoom=Math.min(20,Math.max(1.4,1.10/f));
  xc=p.x-w/2;yc=p.y-m/2;cam();
  return true;
 }
 function bump(f,e){
  const n=Math.max(1,Math.min(20,zoom*f)),matrix=svg?.getScreenCTM();
  const p=e&&matrix&&matrix.a>0?new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()):active&&center(active);
  if(p){xc+=(p.x-w/2-xc)*(1-zoom/n);yc+=(p.y-m/2-yc)*(1-zoom/n)}
  zoom=n;cam();
 }
 const level=btn('Fit','Fit schematic',fit,'.cxLevel'),less=btn('−','Zoom out',()=>bump(1/1.32),'.cxZoom'),more=btn('+','Zoom in',()=>bump(1.32),'.cxZoom');
 const reticle=h('span',{html:'<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 1v5M10 14v5M1 10h5M14 10h5M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0"/><circle cx="10" cy="10" r="1" fill="currentColor"/></svg>'});
 const locate=btn([reticle,h('span.cxReadText','Zoom to part')],'Zoom to selected part',()=>host.locate(opt.selected),'.cxRead');
 locate.title='Zoom to selected part · F';
 const about=()=>{
  const kind=U.S.design.kind,v=U.R.v;
  const msg=U.dialog('Reading the schematic',
    h('p','Choose Probe below the main drawing. Click a marked segment for voltage, Shift-click for branch current or drag between two nodes to subtract voltages. The oscilloscope follows the solved periodic waveform. Its probes leave the loop injection unchanged.'),
    h('p','Select a symbol or value to inspect it. Zoom to part centers the selection. Press Fit or 0 to see the full drawing. Drag to pan when zoomed, or hold Shift and scroll to zoom around the pointer.'),
    h('p',help),
    h('p','A marks the command from the error amplifier to the PWM. B marks the input to voltage feedback. For a TL431, the bracket groups the feedback and LED paths in the behavioral model. Use Injections for the source polarity and probe nodes. The solid marker shows a shared Studio and SIMPLIS measurement. A dashed marker requires a different export or indicates an unavailable measurement.'),
    h('p','Matching flags carry the same signal. Filled circles join wires. A ring on a wire indicates current measurement. V1 is the node ahead of an optional second LC stage, and VOUT is the load node.'),
    kind==='buck'&&v.N>1?h('p','This design has '+v.N+' interleaved phases. '+(compact?'The ribbon shows one representative phase. Open the circuit for all branches.':'Use Power stage to inspect individual phases or the entire bank. Current sense shows one phase.')):null,
    kind==='buck'||P.shunted(v)?h('p',E.senseNote(kind,v)):null,
    kind==='buck'&&v.ic?h('p','As built · '+E.senseNote(kind,v,'built')):null,
    Object.keys(E.gates(kind,v).secondary).length?h('p',srNote(kind,v)):null,
    h('p','The functional drawing shows the main power, sensing and feedback paths. Bias, protection, bypass, isolation interface and gate-drive details are simplified. Impedance calculations include the ESR and ESL entered for each supported bank.'),
    !v.ic&&v.amp!=='opto'?h('p','The generic amplifier uses an example feedback divider consistent with its gain. The bottom resistor is derived. Choose a supported controller for component-level divider settings.'):null,
    h('button.btn.main',{type:'button',onclick:()=>msg.close()},'Close'));
 };
 host.showInjections=()=>change('injections');
 const tabs=h('div.cxModes'),buttons={},viewPick=h('select.cxView',{'aria-label':'Schematic view'}),phasePick=h('select.cxPhases',{'aria-label':'Power stage phases'});
 const count=()=>!compact&&U.S.design?.kind==='buck'?(U.R?.v?.N||1):1;
 function change(k,n){
  if(k==='power'&&n!==undefined)phase=n;
  mode=k;src=null;zoom=1;xc=yc=0;host.update();
 }
 for(const [k,n] of Object.entries(views)){
  buttons[k]=btn(n,n,()=>change(k));buttons[k].setAttribute('data-canvas-view',k);tabs.append(buttons[k]);
 }
 viewPick.onchange=()=>{const [k,n]=viewPick.value.split('.');change(k,n===undefined?undefined:+n)};
 phasePick.onchange=()=>change('power',+phasePick.value);
 function refreshViews(){
  const n=count(),phased=n>1&&mode==='power';
  if(phase===null||phase>n)phase=n>2?1:0;
  if(viewPick.dataset.n!==String(n)){
   viewPick.replaceChildren();phasePick.replaceChildren();viewPick.dataset.n=n;
   for(const [k,name] of Object.entries(views)){
    if(k==='power'&&n>1){
     const group=h('optgroup',{label:'Power stage'});
     for(let i=0;i<=n;i++){
      const label=i?'Phase '+i+' of '+n:'All '+n+' phases';
      phasePick.append(new Option(label,i));group.append(new Option(label,'power.'+i));
     }
     viewPick.append(group);
    } else viewPick.append(new Option(name,k));
   }
  }
  phasePick.hidden=!phased;bar.classList.toggle('cxMultiple',phased);
  viewPick.value=phased?'power.'+phase:mode;phasePick.value=String(phase);
  for(const k in buttons)buttons[k].setAttribute('aria-pressed',String(mode===k));
 }
 bar.append(h('strong.cxTitle','Schematic'),tabs,viewPick,phasePick,h('div.cxSpacer'),less,level,more,locate);
 if(!compact&&U.wi)bar.append(btn(U.wi('expand'),'Expand or restore schematic',()=>U.W?.toggleZoom?.('circuit'),'.cxZoom.cxExpand'));
 if(!compact)bar.append(btn(h('span',{html:'<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round"><circle cx="10" cy="10" r="8"/><path d="M10 9v5M10 5.7v.4"/></svg>'}),'Reading the schematic',about,'.cxZoom.cxInfo'));
 // One chooser entry per shared design field, including fields only in a detail.
 // Collect in overview order so switching views cannot reorder a user's menu.
 function index(){
  if(library)return library;
  const list=new Map(),d=U.S.design,v=U.R?.v;
  if(!d||!v)return list;
  const labels={L:'Power inductor',RL:'Winding DCR',Rwi:'DCR sensing',C:'Output capacitor bank',Ccer1:'Parallel ceramics',Cf:'Filter capacitor',Lf:'Filter inductor',Vg:'Input voltage',Io:'Output and load',Fs:'Switching frequency',N:'Phases',controller:'Controller',driver:'Gate driver',switches:'Power switches',rectifiers:'Rectifiers',Se:'Slope compensation',Ri:'Current sensing',Rsh:'Sense resistor',Rfs:'Sense filter resistor',Cfs:'Sense filter capacitor',Nct:'Current transformer',Np:'Transformer',Lm:'Magnetizing inductance',Rtop:'Upper divider resistor',Rbot:'Lower divider resistor',R1:'Feedback divider',Rd:'Damping resistor',Cd:'Damping capacitor',Rdf:'Filter damping resistor',Cdf:'Filter damping capacitor',Ccl:'Clamp capacitor',Rcl:'Clamp resistor',C21:'Auxiliary capacitor',RLED:'Optocoupler resistor',I2:'Auxiliary load',Ru:'Optocoupler divider',CTR:'Optocoupler current transfer',Lr:'Resonant inductor',R2:'Compensation resistor',C1:'Compensation capacitor',C2:'High-frequency capacitor',Ch:'Split feedback capacitor',Rh:'Split feedback resistor'};
  for(const k of ['all','sense','power','feedback']){
   const tmp=document.createElement('template');
   tmp.innerHTML='<svg>'+render(d.kind,v,U.S.pt||{Vg:v.Vg1,Io:v.Io},k,compact).z+'</svg>';
   for(const g of tmp.content.querySelectorAll('[data-component]')){
    const key=g.dataset.component;
    const terms=[g.getAttribute('aria-label'),...[...g.querySelectorAll('text')].map(t=>t.textContent)].join(' ');
    if(list.has(key)){list.get(key).terms+=' '+terms;continue}
    const name=g.getAttribute('aria-label').split(' · ')[0],base=labels[key];
    const label=base&&name!==base&&!['Vg','Io','Fs','N','RL','Rsh','Ri','Rfs','Cfs','Nct','Se','controller','driver','rectifiers','switches','Np'].includes(key)?name+' · '+base:base||name;
    list.set(key,{key,label,view:k,terms});
   }
  }
  return library=list;
 }
 host.partList=()=>[...index().values()].map(({key,label,terms})=>({key,label,terms}));
 host.locate=k=>{
  const key=canonical(k);
  let g=current();
  if(!g||g.dataset.component!==key)g=find(key);
  if(!g){const entry=index().get(key);if(!entry)return false;change(entry.view);g=find(key)}
  if(!g)return false;
  setTarget(g);return focusPart(g);
 };
 function setTarget(g){
  if(active&&active!==g)active.setAttribute('tabindex','-1');
  active=g;
  if(active)active.setAttribute('tabindex','0');
 }
 host.update=(options={})=>{
  Object.assign(opt,options);const d=U.S.design,v=U.R?.v;
  if(!d||!v){pane.textContent='Complete the requirements to show the circuit.';svg=src=active=library=null;locate.disabled=true;return}
  if(src!==v||host._kind!==d.kind||host._pt!==JSON.stringify(U.S.pt)){
   const newKind=host._kind!==d.kind,oldN=viewPick.dataset.n;
   if(newKind||oldN!==String(count())){zoom=1;xc=yc=0;phase=null}
   src=v;host._kind=d.kind;host._pt=JSON.stringify(U.S.pt);library=null;active=null;
   refreshViews();
   const b=render(d.kind,v,U.S.pt||{Vg:v.Vg1,Io:v.Io},mode,compact,phase);
   const label=P.KIND[d.kind].name+' · '+views[mode]+(!phasePick.hidden?' · '+phasePick.selectedOptions[0].text:'');
   const hadFocus=pane.contains(document.activeElement);
   w=b.w+34;m=b.h+22;
   pane.innerHTML='<svg class="cxDrawing" role="group" aria-label="'+esc(label)+'" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">'+move(17,11,b.z)+'</svg>';
   svg=pane.firstElementChild;pane.append(hint);cam();host.onMapChange?.();
   if(hadFocus)(find(opt.selected)||parts()[0])?.focus({preventScroll:true});
  }
  paintProbes(host,U.injectionState?.());
  const key=canonical(opt.selected),all=parts();
  for(const g of all){
   const yes=key===g.dataset.component||(['RL','L'].includes(key)&&['RL','L'].includes(g.dataset.component));
   g.classList.toggle('cxOn',yes);g.setAttribute('aria-pressed',String(yes));
  }
  const target=current();
  setTarget(target||active||all[0]);
  locate.disabled=!target&&!index().has(key);
 };
 function peek(g){
  if(!g||drag)return hide();
  hint.textContent=g.getAttribute('aria-label');hint.hidden=false;
  const r=(g.querySelector('.cxHalo')||g).getBoundingClientRect(),o=pane.getBoundingClientRect(),height=hint.offsetHeight;
  const x=Math.min(o.width-hint.offsetWidth-6,Math.max(6,r.left-o.left+r.width/2-hint.offsetWidth/2));
  const y=r.top-o.top-height-8;
  hint.style.left=x+'px';hint.style.top=Math.max(4,Math.min(o.height-height-4,y>=4?y:r.bottom-o.top+8))+'px';
 }
 function pick(g){
  if(!g)return;
  if(!compact&&U.W?.zoom==='circuit')U.W.toggleZoom('circuit');
  setTarget(g);host.update({selected:g.dataset.component});
  opt.onPick?.(g.dataset.component,g.getAttribute('aria-label'));
 }
 function pickProbe(g){
  hide();U.selectInjection?.(g.dataset.injection);paintProbes(host,U.injectionState?.());
 }
 pane.addEventListener('click',e=>{
   const port=e.target.closest('[data-injection]');
   if(!skip){if(port)pickProbe(port);else pick(e.target.closest('[data-component]'))}
   skip=false;
 });
 pane.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')peek(e.target.closest('[data-injection],[data-component]'))});
 pane.addEventListener('pointerleave',hide);
 pane.addEventListener('focusout',hide);
 pane.addEventListener('focusin',e=>{
  // Keep the current magnification while tabbing or arrowing between
  // wire probes. Their tips are placed after this camera adjustment.
  const wire=e.target.closest('.w7.aim');
  if(wire){
   const r=wire.getBoundingClientRect(),o=pane.getBoundingClientRect();
   if(r.left<o.left||r.right>o.right||r.top<o.top||r.bottom>o.bottom)focusPart(wire,false);
   return;
  }
  const port=e.target.closest('[data-injection]');
  if(port){
    if(port.matches(':focus-visible')){
      const r=port.getBoundingClientRect(),o=pane.getBoundingClientRect();
      if(r.left<o.left||r.right>o.right||r.top<o.top||r.bottom>o.bottom)focusPart(port,false);
      peek(port);
    }
    return;
  }
  const g=e.target.closest('[data-component]');if(!g)return;
  setTarget(g);
  if(!drag&&g.matches(':focus-visible')){
   const r=(g.querySelector('.cxHalo')||g).getBoundingClientRect(),o=pane.getBoundingClientRect();
   if(r.left<o.left||r.right>o.right||r.top<o.top||r.bottom>o.bottom)focusPart(g,false);
   peek(g);
  }
 });
 function step(g,key){
  const all=parts(),i=all.indexOf(g),delta=['ArrowLeft','ArrowUp'].includes(key)?-1:1;
  const target=key==='Home'?all[0]:key==='End'?all.at(-1):all[(i+delta+all.length)%all.length];
  target?.focus({preventScroll:true});
 }
 pane.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const g=e.target.closest('[data-component]')||active;
  const port=e.target.closest('[data-injection]');
  if(['Enter',' '].includes(e.key)){if(port)pickProbe(port);else pick(g)}
  else if(['=','+','-','0'].includes(e.key)){if(e.key==='0')fit();else bump(e.key==='-'?1/1.32:1.32)}
  else if(e.key.toLowerCase()==='f')focusPart(port||g);
  else if(e.shiftKey&&e.key.startsWith('Arrow')){
   const d=58/(factor()*zoom||1);
   xc+=e.key==='ArrowLeft'?-d:e.key==='ArrowRight'?d:0;
   yc+=e.key==='ArrowUp'?-d:e.key==='ArrowDown'?d:0;cam();
  }
  else if(e.key.startsWith('Arrow')||['Home','End'].includes(e.key))step(g,e.key);
  else return;
  e.preventDefault();e.stopPropagation();
 });
 pane.addEventListener('wheel',e=>{if(e.shiftKey&&!e.ctrlKey){e.preventDefault();bump((e.deltaY||e.deltaX)>0?.84:1/.84,e)}},{passive:false});
 pane.addEventListener('pointerdown',e=>{
  if(!svg||e.button!==0||!e.isPrimary||e.defaultPrevented)return;
  skip=false;hide();
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,k:factor()*zoom,xc,yc};
 });
 pane.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id||!e.buttons||drag.k<=0)return;
  const a=e.clientX-drag.x,b=e.clientY-drag.y;if(!skip&&Math.hypot(a,b)<5)return;skip=true;
  if(!pane.hasPointerCapture(e.pointerId))pane.setPointerCapture(e.pointerId);
  xc=drag.xc-a/drag.k;yc=drag.yc-b/drag.k;cam()
 });
 const up=()=>{drag=null};
 pane.addEventListener('pointerup',up);pane.addEventListener('pointercancel',up);
 new ResizeObserver(cam).observe(pane);
 host.fit=fit;host.update();return host;
};
})();
