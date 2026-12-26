'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path');
function prepareAIStream(python,root,env,run=spawnSync){
  const result=run(python,['-u',path.join(root,'local-ai/stream_runtime.py'),'--repair'],{
    cwd:root,env,stdio:'inherit',shell:false,windowsHide:true,timeout:180000
  });
  if(result.error||result.status!==0){
    console.error('No se inició el motor: falta preparar el vídeo de Python. Ejecuta reparar-video-ia.bat y vuelve a iniciar.');
    if(result.error)console.error(result.error.message);
    return false;
  }
  return true;
}
module.exports={prepareAIStream};
