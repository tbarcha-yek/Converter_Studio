const fs=require("fs"),vm=require("vm"),assert=require("assert/strict"),self={};
vm.runInNewContext(fs.readFileSync("Converter_Studio_Preview_11.html","utf8").split('<script id="wave135">')[1].split('</script>')[0],{self});
const {parse,analyze}=self.BridgeLab.wave;
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,[a,b]);
for(const x of ["0,0,1\n1,2,2","\ufeffTime\tV\tI\r\n0\t0\t1\r\n1\t2\t2","t v i\n0 0 1\n1 2 2"]){
 const {cols:[t,v,i]}=parse(x);
 const a=analyze({t,v,i,T:1,store:{isL:true,value:1}});
 near(a.whole.mean,5/3);near(a.whole.rmsA,Math.sqrt(7/3));near(a.whole.joules,1.5)
}
for(const bad of ["0,0,1\n1,-2,", "0,1,2\n0,1e-999,2","0,2\n1,3","1,2,3\n2,4,NaN"])assert.throws(()=>parse(bad))
for(let j=1;j<501;j++){
 const t=[0,.13,.2,.5,.6,.7,1.13,1.4,2,2.19],v=t.map(x=>x*j/50),i=t.map(x=>2-x),z=analyze({t,v,i,T:1,count:1});
 near(z.whole.mean,j/75);near(z.whole.rmsA,Math.sqrt(1/3));near(z.whole.peakV,j/25);assert(z.trimmed);
}
const t=[0,.2,.2,.55,.55,1.2,1.2,1.55,1.55,2.2,2.2,2.6],g=t.map((_,j)=>[2,3,6,7,10,11].includes(j)?5:0);
const cfg={t,v:g,i:g,g,threshold:2.5,before:.1,after:.1,T:1};
let z=analyze(cfg);
near(z.hz,1);near(z.duty,.35);near(z.whole.mean,8.75);near(z.edges[0].j,2.5);assert.equal(z.edges.length,4);
assert.throws(()=>analyze({...cfg,T:2}));assert.throws(()=>analyze({...cfg,after:.3}));assert.throws(()=>analyze({...cfg,t:t.slice().reverse()}));
console.log("PASS analytic ramp integration, exact duplicate edges, duty, energy, malformed inputs, partial cycles");
