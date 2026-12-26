'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('la prueba local evita Render y comparte autenticación entre web y motor',()=>{
 const calls=[],token='a'.repeat(43),source=fs.readFileSync(require.resolve('../scripts/start-local-ai'),'utf8');
 const process={env:{ANOTHERFACE_AI_URL:'https://old.trycloudflare.com',ANOTHERFACE_REQUIRE_CUDA:'1'},platform:'win32',execPath:'node',on(){},exit(){throw new Error('unexpected exit');}};
 let prepared=false;
 const modules={'./prepare-ai-stream':{prepareAIStream:(python,root,env)=>{prepared=true;assert.ok(python.endsWith('Scripts/python.exe'));assert.equal(env.ANOTHERFACE_REQUIRE_CUDA,'1');return true;}},'node:child_process':{spawn:(command,args,options)=>{assert.equal(prepared,true);calls.push({command,args,options});return {on(){},exitCode:null,kill(){}};}},'node:fs':{existsSync:()=>true,readFileSync:()=>''},'node:path':path,dotenv:{parse:()=>({ANOTHERFACE_AI_TOKEN:token})},'../ai-connection':require('../ai-connection')};
 vm.runInNewContext(source,{require:n=>modules[n],__dirname:path.resolve(__dirname,'../scripts'),process,console:{log(){},error(){}}});
 assert.equal(calls.length,2);
 for(const call of calls){assert.equal(call.options.env.ANOTHERFACE_AI_URL,'http://127.0.0.1:8766');assert.equal(call.options.env.ANOTHERFACE_AI_TOKEN,token);assert.equal(call.options.env.ANOTHERFACE_REQUIRE_AUTH,'1');assert.equal(call.options.env.ANOTHERFACE_REQUIRE_CUDA,'1');}
});
test('una reparación de vídeo fallida impide abrir una web que anuncia un motor incompleto',()=>{
 const source=fs.readFileSync(require.resolve('../scripts/start-local-ai'),'utf8');let spawned=0;
 const stopped=new Error('startup stopped'),process={env:{},platform:'win32',execPath:'node',exit(code){assert.equal(code,1);throw stopped;}};
 const modules={'./prepare-ai-stream':{prepareAIStream:()=>false},'node:child_process':{spawn:()=>spawned++},'node:fs':{existsSync:()=>true,readFileSync:()=>''},'node:path':path,dotenv:{parse:()=>({})},'../ai-connection':require('../ai-connection')};
 assert.throws(()=>vm.runInNewContext(source,{require:n=>modules[n],__dirname:path.resolve(__dirname,'../scripts'),process,console:{log(){},error(){}}}),error=>error===stopped);
 assert.equal(spawned,0);
});
