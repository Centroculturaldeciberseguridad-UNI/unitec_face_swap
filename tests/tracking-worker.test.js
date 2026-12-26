'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../public/tracking-worker.js'),'utf8');
function setup(role='live'){
 const calls=[],context=vm.createContext({self:{location:{href:'https://test.invalid/tracking-worker.js'}},URL,performance:{now:()=>100},mockTask:{async setOptions(options){calls.push(options.runningMode);},detect(){calls.push('detect');return {faceLandmarks:[]};},detectForVideo(_image,timestamp){calls.push(['video',timestamp]);return {faceLandmarks:[]};}}});vm.runInContext(source,context);vm.runInContext("task=mockTask;role='"+role+"';runningMode='"+(role==='live'?'VIDEO':'IMAGE')+"';backend='tasks-cpu';",context);let closed=0;const frame=extra=>context.handle({type:'frame',image:{close(){closed++;}},timestamp:10,...extra});return {frame,calls,closed:()=>closed};
}
test('el seguimiento mantiene VIDEO dentro del mismo marco y reinicia el grafo al reencuadrar',async()=>{
 const {frame,calls,closed}=setup();assert.equal((await frame({})).mode,'VIDEO');assert.equal((await frame({})).mode,'VIDEO');assert.equal(calls.filter(c=>typeof c==='string').length,0);assert.ok(calls[1][1]>calls[0][1]);
 await frame({reset:true});assert.equal(JSON.stringify(calls.slice(2,4)),JSON.stringify(['IMAGE','VIDEO']));assert.equal(closed(),3);
});
test('una foto usa IMAGE independiente y el video vuelve a seguimiento temporal después',async()=>{
 const {frame,calls}=setup();assert.equal((await frame({still:true})).mode,'IMAGE');assert.equal((await frame({})).mode,'VIDEO');assert.equal(JSON.stringify(calls.slice(0,3)),JSON.stringify(['IMAGE','detect','VIDEO']));const image=setup('image');assert.equal((await image.frame({reset:true})).mode,'IMAGE');assert.equal(JSON.stringify(image.calls),JSON.stringify(['detect']));
});
test('automático compara CPU/GPU y conserva el delegado más rápido sin recalibrar cada frame',async()=>{
 for(const [cpuMs,gpuMs,expected]of [[40,12,'tasks-gpu'],[40,80,'tasks-cpu'],[10,6,'tasks-cpu']]){
  let now=0,cpuClosed=0,gpuClosed=0,created=0;
  const cpu={detectForVideo(){now+=cpuMs;return {faceLandmarks:[]};},close(){cpuClosed++;}},gpu={detectForVideo(){now+=gpuMs;return {faceLandmarks:[]};},close(){gpuClosed++;}};
  const context=vm.createContext({self:{location:{href:'https://test.invalid/worker.js'}},URL,performance:{now:()=>now},cpu});vm.runInContext(source,context);vm.runInContext("task=cpu;role='live';runningMode='VIDEO';backend='tasks-cpu';",context);
  context.createTask=async delegate=>{assert.equal(delegate,'GPU');created++;return gpu;};
  const frame=()=>context.handle({type:'frame',timestamp:now,image:{close(){}}});const first=await frame(),second=await frame();assert.equal(first.backend,expected);assert.equal(second.backend,expected);assert.equal(created,cpuMs>25?1:0);assert.equal(cpuClosed,expected==='tasks-gpu'?1:0);assert.equal(gpuClosed,cpuMs>25&&expected==='tasks-cpu'?1:0);
 }
});
