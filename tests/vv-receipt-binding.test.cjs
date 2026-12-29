const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const {parse,compileScript}=require('vue/compiler-sfc')
const filename=path.resolve(__dirname,'../src/views/vvHomework/releases/index.vue')
const script=compileScript(parse(fs.readFileSync(filename,'utf8'),{filename}).descriptor,{id:'bound'})
const js=ts.transpileModule(script.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText

function browser(){
 const f={actor:7,values:new Map(),reads:[],queries:[],writes:[],bad:{},target:'e'.repeat(32)}
 // Enumerate keys the same way as browser Storage, without exposing other values.
 const store=()=>new Proxy({
  getItem(k){f.reads.push(k);return f.values.get(k)??null},
  setItem(k,v){f.values.set(k,String(v))},
  removeItem(k){f.values.delete(k)},
  key:n=>[...f.values.keys()][n]??null,
  get length(){return f.values.size},
 },{ownKeys:()=>[...f.values.keys()],getOwnPropertyDescriptor:(o,k)=>f.values.has(k)?{enumerable:true,configurable:true}:undefined})
 const api={
  getReleases:async()=>({data:{managementMode:'full-v1',catalog:{active:100,highest:100,entries:[]}}}),
  getReleaseOperation:async id=>{
   f.queries.push(id)
   return {data:{id,class:'pc',action:'publish',stage:'REJECTED',release:'105',createdMS:10,elapsedMS:4,...f.bad}}
  },
  changeRelease:async(action,code,signal,id)=>{
   f.writes.push(id)
   throw Object.assign(Error('连接中断'),{vvSubmitted:true})
  }
 }
 f.open=async()=>{
  const exports={}
  const imports={vue:{...require('vue'),onMounted(){},onBeforeUnmount(){}},'/@/api/vvHomework/releases':api,
   'element-plus':{ElMessageBox:{confirm:async()=>{},prompt:async()=>({value:f.target})}},'/@/api/vvHomework':{homeworkError:e=>e.message}}
  new Function('require','exports','sessionStorage','localStorage',js)(
   n=>imports[n]||{},exports,{getItem:()=>JSON.stringify({id:f.actor})},store())
  const page=exports.default.setup({},{expose(){},emit(){}})
  await page.load()
  return page
 }
 f.send=async id=>{
  f.writes.push(id)
  throw Object.assign(Error('受理未确认'),{vvSubmitted:true,vvLookup:{id,class:'pc',action:'publish',release:'105'}})
 }
 return f
}

test('首次核账不一致，二次点击、重开与重登均保持本人原号和期望',async()=>{
 for(const bad of [{action:'upload'},{class:'android'},{release:'106'},{createdMS:0},{createdMS:-2}]){
  const f=browser()
  f.bad=bad
  const p=await f.open()
  await assert.rejects(p.track(f.send))
  const id=f.writes[0]
  assert.deepEqual([...f.values.values()],[id])
  await p.checkOperation()
  assert.equal(p.writeBlocked.value,true)
  assert.deepEqual([...f.values.values()],[id])
  const next=await f.open()
  assert.equal(next.operationId.value,id)
  await next.checkOperation()
  assert.equal(next.writeBlocked.value,true)
  assert.deepEqual([...f.values.values()],[id])
  f.bad={}
  await next.checkOperation()
  assert.equal(next.writeBlocked.value,false)
  assert.equal(next.operation.value.stage,'REJECTED')
  assert.equal(f.values.size,0)
  assert.deepEqual(f.writes,[id])
 }
})

test('发起时已知的上下文在网络中断后仍可恢复，错误成功和错误拒绝都不能解锁',async()=>{
 const f=browser(),page=await f.open()
 await page.change('publish',{sequence:105})
 assert.equal(f.writes.length,1)
 for(const bad of [{stage:'VERIFIED',action:'policy'},{stage:'REJECTED',release:'106'}]){
  const next=await f.open()
  f.bad=bad
  await next.checkOperation()
  assert.equal(next.writeBlocked.value,true)
  assert.deepEqual([...f.values.values()],f.writes)
 }
 f.bad={}
 const ok=await f.open()
 await ok.checkOperation()
 assert.equal(ok.writeBlocked.value,false)
 assert.equal(f.values.size,0)
})

test('手输或其他标签页不得绕开未决申请，也不得替换期望',async()=>{
 const f=browser(),other=await f.open()
 f.bad={release:'106'}
 const current=await f.open()
 await assert.rejects(current.track(f.send))
 const n=f.queries.length
 await current.lookupOperation()
 await other.lookupOperation()
 assert.equal(f.queries.length,n)
 assert.deepEqual([...f.values.values()],f.writes)
 await assert.rejects(other.track(f.send))
 assert.equal(f.writes.length,1)
 const [key]=f.values.keys()
 assert.match(key,/105/)
 f.values.delete(key)
 f.values.set(key.replace('105','106'),f.writes[0])
 await current.checkOperation()
 assert.equal(current.writeBlocked.value,true)
 assert.deepEqual([...f.values.values()],f.writes)
})

test('重登按管理员隔离，同一管理员多个记录拒绝覆盖且不跨账号读取',async()=>{
 const f=browser()
 f.bad={action:'withdraw'}
 const page=await f.open()
 await assert.rejects(page.track(f.send))
 const [first]=f.values.keys()
 f.reads=[]
 f.actor=8
 const next=await f.open()
 assert.equal(next.operationId.value,'')
 assert.equal(f.reads.includes(first),false)
 await assert.rejects(next.track(f.send))
 assert.equal(f.values.size,2)
 f.actor=7
 f.values.set('vv-release-operation:7','d'.repeat(32))
 const blocked=await f.open()
 assert.equal(blocked.writeBlocked.value,true)
 await assert.rejects(blocked.track(f.send))
 assert.equal(f.writes.length,2)
 assert.equal(f.values.size,3)
})

test('旧无上下文记录仍可按本人原号读取，未决时只允许原编号',async()=>{
 const f=browser()
 f.values.set('vv-release-operation:7','a'.repeat(32))
 const p=await f.open()
 assert.equal(p.operationId.value,'a'.repeat(32))
 await p.lookupOperation()
 assert.equal(f.queries.length,0)
 await p.checkOperation()
 assert.equal(p.operation.value.stage,'REJECTED')
 assert.equal(f.values.size,0)
})

test('PC 上传受理后才获知构建号，重登不能改成另一版本',async()=>{
 const f=browser(),p=await f.open()
 const result=await p.track(async id=>({data:{id,class:'pc',action:'upload',release:'105',stage:'AWAITING_SIGNATURE',createdMS:100,elapsedMS:1}}),
   undefined,{class:'pc',action:'upload'})
 const next=await f.open()
 f.bad={action:'upload',release:'106'}
 await next.checkOperation()
 assert.equal(next.writeBlocked.value,true)
 assert.deepEqual([...f.values.values()],[result.data.id])
 f.bad={action:'upload',release:'105'}
 await next.checkOperation()
 assert.equal(next.writeBlocked.value,false)
 assert.equal(f.values.size,0)
})

test('无效动作、平台、版本或空编号不能降级为无约束操作',async()=>{
 for(const [suffix,id] of [['pc:publish:-','1'.repeat(32)],['android:cleanup:-','2'.repeat(32)],
  ['pc:unrecognized:10','3'.repeat(32)],['other:publish:99','4'.repeat(32)],['pc:publish:99','']]){
  const f=browser()
  f.values.set('vv-release-operation:7:v1:'+suffix,id)
  const p=await f.open()
  assert.equal(p.writeBlocked.value,true)
  await p.checkOperation()
  await assert.rejects(p.track(f.send))
  assert.equal(f.writes.length,0)
  assert.deepEqual([...f.values.values()],[id])
 }
})

test('拒绝送出后恢复原上传号及已确认版本，手输核验过的待批也要保持上下文',async()=>{
 for(const scenario of ['source','manual']){
  const f=browser(),p=await f.open()
  if(scenario==='source'){
   const result=await p.track(async id=>({data:{id,class:'pc',action:'upload',release:'105',stage:'AWAITING_SIGNATURE',createdMS:100,elapsedMS:1}}),
    undefined,{class:'pc',action:'upload'})
   await assert.rejects(p.track(async()=>{throw Object.assign(Error('未送出'),{vvSubmitted:false})},result.data.id,
    {class:'pc',action:'publish',release:'105'}))
   f.bad={action:'upload',release:'106'}
  }else{
   f.bad={stage:'RUNNING'}
   await p.lookupOperation()
   f.bad={action:'withdraw'}
  }
  const previous=p.operationId.value
  assert.match(previous,/^[a-f0-9]{32}$/)
  const next=await f.open()
  await next.checkOperation()
  assert.equal(next.writeBlocked.value,true)
  assert.deepEqual([...f.values.values()],[previous])
 }
})
