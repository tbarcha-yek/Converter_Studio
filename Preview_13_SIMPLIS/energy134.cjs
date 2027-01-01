const fs=require("fs"),vm=require("vm"),assert=require("assert/strict"),self={};
const src=fs.readFileSync("Converter_Studio_Preview_11.html","utf8");
vm.runInNewContext(src.split('<script id="energy134">')[1].split('</script>')[0],{self});
const {assess,endpoints}=self.BridgeLab.energy;
for(let j=1;j<=500;j++){
 let S=j*.0001,p=assess(12,10,[1],[1+S],[S,-2*S]);
 assert(p.complete && Math.abs(p.rest)<1e-13 && Math.abs(p.raw+S)<1e-13);
 let k=endpoints(1e-6,1.001e-3,1e-5,[{value:1e-6,a:-j,b:2*j,reported:.0015*j*j}]);
 assert(k.whole && Math.abs(k.rows[0].gap)<1e-10);
}
assert(!endpoints(900.005e-6,.001,.00001,[]).whole);
assert.throws(()=>endpoints(1,1,1,[]));
assert(!assess(11,10,[1],[0],[null,0]).complete);
assert(!assess(11,10,[1],[null],[0]).complete);
assert.equal(assess(11,10,[1],[0],[1,undefined]).rest,0);
assert.equal(endpoints(0,1,1,[{a:3,b:1,value:.5}]).rows[0].mean,-2);
console.log('PASS signed power, missing branches, endpoint energy, partial periods');
