// Run node Preview_13_SIMPLIS/loss136.cjs from the project root.
// All device values and traces in these tests are synthetic.
const fs=require('node:fs'), vm=require('node:vm'), A=require('node:assert/strict');
const html=fs.readFileSync('Converter_Studio_Preview_11.html','utf8'), self={};
vm.runInNewContext(html.split('<script id="loss136">')[1].split('</script>')[0],{self});
const L=self.BridgeLab.loss;
let checks=0;
function near(got,ref,abs=1e-12,rel=1e-10){
  checks++; A.ok(Number.isFinite(got)&&Math.abs(got-ref)<=abs+rel*Math.abs(ref),got+' vs '+ref);
}
// Independent integration of linear C via exact Simpson quadrature for v*C.
const points=[[0,610],[.3,470],[3,510],[8,225],[9.5,193],[12,88]];
const V=10, cap=L.curve(points,V);
function area(a,b,f){
  const knots=[a,...points.map(p=>p[0]).filter(x=>x>a&&x<b),b];
  function val(x){
    const j=points.findIndex(p=>p[0]>=x);
    if(!j)return points[0][1]*1e-12*f(x);
    const [u,p]=points[j-1], [v,q]=points[j];
    return (p*(v-x)+q*(x-u))/(v-u)*1e-12*f(x);
  }
  return knots.slice(1).reduce((sum,r,j)=>{
    const l=knots[j];
    return sum+(r-l)*(val(l)+4*val((r+l)/2)+val(r))/6;
  },0);
}
for(let i=0;i<=100;i++){
  const v=i/10;
  near(cap.q(v),area(0,v,()=>1),1e-23);
  near(cap.e(v),area(0,v,x=>x),1e-23);
  near(cap.hard(v),area(0,v,x=>x)+area(V-v,V,x=>V-x),1e-23);
}
near(cap.hard(V),V*cap.q(V),1e-23);
near(cap.c(8),225e-12,1e-23);
for(const bad of [[[0,5],[9,3]],[[0,5],[0,4],[10,3]],[[0,2],[10,-3]],
  [[0,0],[10,1]],[[1,2],[10,4]],[[0,1],[10,NaN]],[[0,1]]])
  A.throws(()=>L.curve(bad,V));
for(const bad of ['0,1,,,\n10,1','0 3\n20 1a','0 0xFF\n10 21']) A.throws(()=>L.parseCurve(bad));
A.throws(()=>cap.q(10.001));
A.throws(()=>cap.hard(-.0001));
const high=()=>({s:[1,1,2,2,0,0],i:[-2,-2,-2,4,0,0],v:[-2.04,-2.04,-.02,.04,10,10],ron:.01,r:.02,vf:2});
const low=()=>({s:[0,0,0,0,2,2],i:[0,0,0,0,3,3],v:[10,10,10,10,.03,.03],ron:.01,r:.02,vf:2});
const diode=()=>({s:[1,1,1,1,0,0],i:[4,4,4,4,0,0],v:[-.54,-.54,-.54,-.54,14,14],r:.01,vf:.5});
const B={T:100e-9,pt:{Vg:10,Io:5},t:[0,20e-9,20e-9,80e-9,80e-9,100e-9],
  dev:{QA:high(),QB:low(),QC:low(),QD:high(),DA:diode(),DB:diode()}};
const S={...L.defaults(B),tempC:25,coss:'0 1000\n10 1000',qrrRev:80};
const before=JSON.stringify(B),x=L.solve(B,S),[qa,qb,qc,qd,da,db]=x.rows;
A.equal(before,JSON.stringify(B));
near(qa.channelW,.024); // 60% times <(-2..4)^2> = 2.4 A²
near(qa.reverseW,.408); // 2 A for 10 ns after the 20 nC node transition
near(qa.clampNs,10);near(qa.residualV,0);
near(qa.ossW,0);near(qa.turnOnW,0);near(qa.turnOffW,1);near(qa.recoveryW,0);
near(qb.channelW,.018);near(qb.ossW,1);near(qb.turnOnW,.75);
near(da.rectifierW,1.728);near(da.recoveryW,.7);near(da.gateW,0);
near(x.gateW,4*.6);near(x.totalW,x.heatW+x.gateW);
near(x.heatW,2*(.024+.408+1+.018+1+.75+.75+1.728+.7));
const partial=L.solve(B,{...S,coss:'0,4000\n10,4000'}).rows[0];
near(partial.clampNs,0);near(partial.reverseW,0);near(partial.residualV,5);near(partial.ossW,1);
const warm=L.solve(B,S,{QA:125,DA:125});
near(warm.rows[0].channelW,.024*1.4);near(warm.rows[4].rectifierW,1.408);
near(warm.rows[1].channelW,qb.channelW);near(warm.gateW,x.gateW);
const free=structuredClone(B);
free.dev.QA.i[0]=0;free.dev.QA.i[1]=-4; // charge ∝ t²
const ramp=L.solve(free,S).rows[0];
near(ramp.clampNs,20*(1-Math.sqrt(.5)));
near(ramp.reverseW,.4+(.02*16*.2/3)*(1-Math.pow(.5,1.5)));
const rev=structuredClone(B);
Object.assign(rev.dev.QA,{s:[2,2,1,1,0,0],i:[0,-2,-2,-2,0,0],v:[0,-.02,-2.04,-2.04,10,10]});
const own=L.solve(rev,{...S,coss:'0 8000\n10 8000'}).rows[0];
near(own.recoveryW,8);near(own.clampNs,60);near(own.reverseW,2.448);
// Start from the opposite rail and block again before the next gate.
rev.t.unshift(0,10e-9);
rev.t[2]=10e-9;
for(const d of Object.values(rev.dev))for(const k of ['i','v','s'])d[k].unshift(d[k][0],d[k][0]);
Object.assign(rev.dev.QA,{s:[2,2,0,0,1,1,0,0],i:[0,2,0,0,-2,-2,0,0],v:[0,.02,10,10,-2.04,-2.04,10,10]});
near(L.solve(rev,S).rows[0].recoveryW,8);
near(L.solve(rev,{...S,coss:'0 8000\n10 8000'}).rows[0].recoveryW,0);
for(const change of [{qg:null},{tempC:Infinity},{ton:-1},{toff:100},{vf:-.1},{qrr:NaN},
                     {beta:-10,tempC:95},{alpha:-2,tempC:125},{floatingAB:110},{coss:'0 1\n3 1'}])
  A.throws(()=>L.solve(B,{...S,...change}));
const bad=structuredClone(B);
bad.dev.QA.i[1]=1;
A.throws(()=>L.solve(bad,S));
A.throws(()=>L.solve({...B,T:2e-6},S));
A.throws(()=>L.solve(B,S,{DB:NaN}));
const csv=L.csv(B,S,x,'00123ABC').trim().split(/\r?\n/);
A.equal(csv.length,7);A.ok(csv.every(row=>row.split(',').length===csv[0].split(',').length));
console.log('PASS bridge device losses, nonlinear matched charge, partial transitions, temperatures, polarity, gate and recovery ('+checks+' numerical checks)');
