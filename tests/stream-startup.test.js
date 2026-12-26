'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {prepareAIStream}=require('../scripts/prepare-ai-stream');
test('el arranque prepara vídeo en el intérprete elegido y conserva el proveedor CUDA',()=>{
  const env={ANOTHERFACE_REQUIRE_CUDA:'1',ANOTHERFACE_PROVIDER:'cuda'},root=path.resolve(__dirname,'..');
  let call;
  assert.equal(prepareAIStream('selected-python',root,env,(...args)=>{call=args;return {status:0};}),true);
  assert.equal(call[0],'selected-python');assert.equal(call[1][0],'-u');assert.equal(call[1].at(-1),'--repair');
  assert.equal(call[2].env,env);assert.equal(call[2].env.ANOTHERFACE_PROVIDER,'cuda');assert.equal(call[2].shell,false);
});
test('el arranque rechaza reparación fallida, timeout o proceso terminado antes de tiempo',()=>{
  for(const result of [{status:1},{status:null,error:new Error('timeout')},{status:null,signal:'SIGTERM'}]){
    assert.equal(prepareAIStream('python',__dirname,{},()=>result),false);
  }
});
