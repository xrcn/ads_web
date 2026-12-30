const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const moduleCode=ts.transpileModule(fs.readFileSync('src/api/vvHomework/releaseCenter.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const scope={platform:'windows',channel:'stable',revision:7}
const requestId='a'.repeat(32), id='b'.repeat(32)
const signal=new AbortController().signal
function api(data){
 const out={}
 new Function('exports','require',moduleCode)(out,()=>({default:async()=>({data})}))
 return out
}
test('核账和受理响应不得错绑同一平台的另一任务',async()=>{
 const cmd={...scope,action:'publish',candidateId:'c'.repeat(32),requestId}
 const task={id,action:'publish',status:'COMPLETED'}
 const wrong=api({...scope,enabled:true,task})
 await assert.rejects(wrong.readCenter({...scope,requestId},signal))
 await assert.rejects(wrong.sendCenter(cmd,signal))
 const right=api({...scope,enabled:true,task:{...task,requestId}})
 assert.equal((await right.readCenter({...scope,requestId},signal)).task.id,id)
 assert.equal((await right.sendCenter(cmd,signal)).task.id,id)
})
test('CDN 下载必须与所选构建、平台、授权参数严格匹配',async()=>{
 const cmd={...scope,action:'download',build:101,requestId}
 const origin='https://download.xrc666.com/'
 const path='windows/installer/101/setup.exe'
 const auth='?auth_key=1798700000-'+'a'.repeat(32)+'-0-'+'b'.repeat(32)
 for(const suffix of ['windows/installer/102/setup.exe'+auth,'android/packages/101/app.apk'+auth,path+'?signature=x',path+auth+'#extra',path+auth+'&extra=x']){
 await assert.rejects(api({url:origin+suffix}).sendCenter(cmd,signal))
 }
 const url=origin+path+auth
 assert.equal((await api({url}).sendCenter(cmd,signal)).url,url)
})
