const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const ts=require('typescript')
const {parse,compileScript}=require('vue/compiler-sfc')
const axios=require('axios')
const qs=require('qs')
const read=name=>fs.readFileSync(path.resolve(__dirname,'../src',name),'utf8')
const reply=(data,status=200)=>Response.json(data,{status})

async function fixture(){
 const f={actor:1,posts:0,queries:0,memory:new Map(),reject:()=>reply({code:-1,message:'rejected'},400)}
 const local={setItem:(k,v)=>f.memory.set(k,v),getItem:k=>f.memory.get(k)??null,removeItem:k=>f.memory.delete(k)}
 const user=()=>({id:f.actor})
 const fetch=async (url,options)=>{
  if(String(url).startsWith('https://login.fixture.invalid/'))return reply({code:0,data:{ticket:'fixture'}})
  const req=new URL(url)
  if(options.method==='POST'){
   f.posts++
   f.original=options.headers['X-VV-Operation-ID']
   return f.reject()
  }
  if(req.searchParams.get('operation')==='status'){
   f.queries++
   f.readID=req.searchParams.get('id')
   return f.prove({id:f.original,action:'publish',release:'105',class:'pc',stage:'REJECTED',elapsedMS:7,createdMS:100})
  }
  return reply({code:0,data:{catalog:{active:101,highest:101,entries:[]},managementMode:'full-v1'}})
 }
 const deps={
  'vue':{...require('vue'),onMounted(){},onBeforeUnmount(){}},
  'axios':{default:{create:opts=>axios.create({...opts,adapter:async()=>{throw Error('unexpected request')}})}},
  'qs':{default:qs},
  '/@/utils/storage':{Session:{get:k=>k==='token'?'fixture':user()}},
  '/@/api/vvHomework':{homeworkError:e=>e.message}
 }
 function execute(source){
  const out={}
  const {outputText,diagnostics}=ts.transpileModule(source.replaceAll('import.meta.env.VITE_API_URL','"https://login.fixture.invalid"')
   .replaceAll('import.meta.env.BASE_URL','"/"'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  assert.deepEqual(diagnostics,[])
  new Function('require','exports','window','fetch','sessionStorage','localStorage',outputText)(
   n=>deps[n]||{},out,{location:{origin:'https://ui.fixture.invalid'}},fetch,{getItem:()=>JSON.stringify(user())},local)
  return out
 }
 for(const name of ['api/vvHomework/direct','utils/request','api/vvHomework/releases']){
  deps['/@/'+name]=execute(read(name+'.ts'))
 }
 const filename='views/vvHomework/releases/index.vue'
 const component=compileScript(parse(read(filename),{filename}).descriptor,{id:'direct'})
 f.page=execute(component.content).default.setup({},{emit(){},expose(){}})
 const api=deps['/@/api/vvHomework/releases']
 f.submit=()=>f.page.track(id=>api.changeRelease('publish',105,new AbortController().signal,id))
 f.upload=()=>f.page.track(id=>api.uploadRelease(new Blob(['bad-zip']),'notes',new AbortController().signal,()=>{},id))
 f.prove=data=>reply({code:0,data})
 assert.equal(await f.page.load(),true)
 return f
}

test('明确的业务拒绝仅在读回同号本人 REJECTED 后解锁，不重发原写',async()=>{
 for(const status of [400,403,409,413]){
  const f=await fixture()
  f.reject=()=>reply({code:-1,message:'无效候选'},status)
  await assert.rejects(f.submit())
  assert.equal(f.posts,1)
  assert.equal(f.queries,1)
  assert.equal(f.readID,f.original)
  assert.equal(f.page.operation.value.stage,'REJECTED')
  assert.equal(f.page.writeBlocked.value,false)
  assert.equal(f.memory.size,0)
 }
})

test('拒绝 ZIP 还没有合法构建号时仍按原操作号确认',async()=>{
 const f=await fixture()
 f.prove=data=>reply({code:0,data:{...data,action:'upload',release:''}})
 await assert.rejects(f.upload())
 assert.equal(f.queries,1)
 assert.equal(f.posts,1)
 assert.equal(f.page.operation.value.stage,'REJECTED')
 assert.equal(f.page.writeBlocked.value,false)
})

test('其他操作、其他平台、过期、未决与未读到本人状态均保留原号',async()=>{
 for(const mutation of ['id','class','action','release','stage','lost','absent','untrusted']){
  const f=await fixture()
  f.prove=data=>{
   if(mutation==='lost')throw Error('disconnect')
   if(mutation==='absent')return reply({code:-1},404)
   if(mutation==='untrusted')return reply({code:-1,data},403)
   return reply({code:0,data:{...data,[mutation]:{id:'f'.repeat(32),class:'android',action:'upload',release:'106',stage:'UNKNOWN'}[mutation]}})
  }
  await assert.rejects(f.submit())
  assert.equal(f.queries,1)
  assert.equal(f.readID,f.original)
  assert.equal(f.page.writeBlocked.value,true)
  assert.deepEqual([...f.memory.values()],[f.original])
  await assert.rejects(f.submit())
  assert.equal(f.posts,1)
 }
})

test('裸 HTTP 拒绝、代理错误、网络中断或更换账号不会造成解锁或重发',async()=>{
 for(const reason of ['plain','proxy','lost','switch','server']){
  const f=await fixture()
  f.reject=()=>{
   if(reason==='lost')throw Error('lost')
   if(reason==='switch'){f.actor=5;return reply({code:-1},400)}
   if(reason==='server')return reply({code:-1},503)
   if(reason==='proxy')return reply({code:403},403)
   return new Response('forbidden',{status:403})
  }
  await assert.rejects(f.submit())
  assert.equal(f.queries,0)
  assert.deepEqual([...f.memory.values()],[f.original])
  assert.equal(f.page.writeBlocked.value,true)
  assert.equal(f.posts,1)
 }
})
