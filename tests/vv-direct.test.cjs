const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
const axios = require('axios')
const qs = require('qs')
const root = path.resolve(__dirname, '../src')
const original = 'https://fixture-login.invalid'
const authority = 'https://ads-api.xrc666.com'
const prefix = '/api/v1/system/vvHomework/'
const grant = original + prefix + 'access/issue'
const id = 'a'.repeat(32), source = 'b'.repeat(32)
const sha = b => createHash('sha256').update(b).digest('hex')
const json = (doc,status=200) => new Response(JSON.stringify(doc),{status,headers:{'content-type':'application/json'}})

function scenario() {
 const f={legacy:[],web:[],tickets:[],owner:7,login:'fixture-login',memory:new Map(),alerts:0}
 const session={get:k=>k==='token'?f.login:k==='userInfo'?{id:f.owner}:null,clear:()=>{f.login=''}}
 const local={getItem:k=>f.memory.get(k)??null,setItem:(k,v)=>f.memory.set(k,v),removeItem:k=>f.memory.delete(k)}
 const deps={
  'qs':{default:qs},
  '/@/utils/storage':{Session:session},
  'element-plus':{ElMessageBox:{alert(){f.alerts++;return Promise.resolve()}},ElMessage:{error(){}}},
  'axios':{...axios,default:{create(opts){return axios.create({...opts,adapter:async config=>{
   f.legacy.push(config)
   return {status:200,statusText:'OK',headers:{},config,data:{code:0,data:{}}}
  }})}}}
 }
 f.issue=async()=>json({code:0,data:{ticket:'test-ticket'}})
 f.accept=async()=>json({code:0,data:{ok:true}})
 const transport=async (url,opts)=>{
  const req={url:String(url),...opts,headers:new Headers(opts.headers)}
  req.bytes=opts.body instanceof Blob?Buffer.from(await opts.body.arrayBuffer()):Buffer.from(opts.body || [])
  if(req.url===grant){f.tickets.push(req);return f.issue(req)}
  f.web.push(req)
  return f.accept(req)
 }
 function load(spec){
  if (deps[spec]) return deps[spec]
  assert.ok(spec.startsWith('/@/'),spec)
  const file=path.join(root,spec.substring(3)+'.ts')
  const raw=fs.readFileSync(file,'utf8').replaceAll('import.meta.env.VITE_API_URL',JSON.stringify(original)).replaceAll('import.meta.env.BASE_URL','"/"')
  const result=ts.transpileModule(raw,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  assert.deepEqual(result.diagnostics,[])
  const output={}
  new Function('require','exports','fetch','localStorage','window',result.outputText)(
   load,output,transport,local,{location:{origin:'https://fixture-admin.invalid'},localStorage:local})
  return deps[spec]=output
 }
 f.api=name=>load('/@/api/vvHomework/'+name)
 f.request=load('/@/utils/request').default
 return f
}

function linked(f,count=1) {
 assert.equal(f.tickets.length,count)
 assert.equal(f.web.length,count)
 assert.equal(f.legacy.length,0)
 for(let i=0;i<count;i++){
  const issued=f.tickets[i],req=f.web[i],scope=JSON.parse(issued.bytes)
  assert.equal(issued.method,'POST')
  assert.equal(issued.redirect,'error')
  assert.equal(issued.headers.get('Authorization'),'Bearer fixture-login')
  assert.equal(req.url,authority+scope.resource)
  assert.equal(req.method,scope.method)
  assert.equal(req.redirect,'error')
  assert.equal(req.cache,'no-store')
  assert.equal(req.credentials,'omit')
  assert.equal(req.headers.has('authorization'),false)
  assert.equal(req.headers.has('cookie'),false)
  assert.equal(req.headers.get('X-VV-Admin-Ticket'),'test-ticket')
  assert.equal(req.headers.get('X-VV-Operation-ID'),scope.operationId)
  assert.match(scope.operationId,/^[0-9a-f]{32}$/)
  assert.equal(scope.bodySHA256,sha(req.bytes))
  const headers=Object.fromEntries([...req.headers].filter(([k])=>!k.startsWith('x-vv-')))
  assert.deepEqual(scope.headers??{},headers)
  assert.ok(Object.keys(headers).every(k=>['content-type','x-release-operation','x-release-source'].includes(k)))
 }
}

test('普通 ADS 走原请求，VV 路径及 UTF-8 查询按发出的原字节签发',async()=>{
 const f=scenario()
 await f.request({url:'/api/v1/system/user/info'})
 assert.equal(f.legacy[0].headers.get('authorization'),'Bearer fixture-login')
 assert.equal(f.web.length,0)
 f.legacy.length=0
 await f.api('index').listHomeworkUsers({keyword:'测 +?#',pageNum:1,pageSize:20})
 linked(f)
 assert.equal(f.web[0].url,authority+prefix+'user/list?keyword=%E6%B5%8B%20%2B%3F%23&pageNum=1&pageSize=20')
 assert.equal(f.web[0].headers.has('content-type'),false)
})

test('普通写、目录读取、授权码、重连、升级及作业控制只提交一次，签发不夹带正文',async()=>{
 const f=scenario(),signal=new AbortController().signal
 const u={id:7,registrationId:'r',revision:3}
 await f.api('index').requestHomeworkVVReconnect(u,'s',signal)
 await f.api('index').viewHomeworkPassword(7,signal,'r')
 await f.api('feedback').replyHomeworkFeedback({id:1,reply:'中文内容'},signal)
 await f.api('codes').saveCodeConfig(33,signal)
 await f.api('directory').directoryCounts({keyword:'query'},false,signal)
 await f.api('workStart').requestWorkStart(u,'s',signal)
 await f.api('updateRestart').requestUpdateRestart(u,'s',signal)
 linked(f,7)
 assert.equal(f.web[2].bytes.toString(),JSON.stringify({id:1,reply:'中文内容'}))
 assert.equal(f.tickets[2].bytes.toString().includes('中文内容'),false)
 assert.equal(f.web[2].headers.get('content-type'),'application/json')
 assert.equal(new Set(f.web.map(q=>q.headers.get('X-VV-Operation-ID'))).size,7)
 assert.equal(f.memory.size,0)
})

test('截图和模板素材通过相同的受控通道，仍检查 MIME 与大小',async()=>{
 const f=scenario()
 f.accept=async()=>new Response('abc',{headers:{'Content-Type':'image/png'}})
 const image=await f.api('feedback').getHomeworkFeedbackScreenshot(7,1)
 assert.equal(image.size,3)
 const media=f.api('workOverview').getWorkTemplateMedia
 const u={id:7,registrationId:'r ?'}
 const reply=await media(u,'v1',{digest:'test',size:3},new AbortController().signal)
 assert.equal(await reply.text(),'abc')
 await assert.rejects(media(u,'v1',{digest:'test',size:4},new AbortController().signal))
 f.accept=async()=>new Response('bad',{headers:{'Content-Type':'text/html'}})
 await assert.rejects(f.api('feedback').getHomeworkFeedbackScreenshot(7,2))
 linked(f,4)
})

test('发行原编号、来源号、查询与正文摘要一致，短 ZIP 和长说明均保留逐字节内容',async()=>{
 const f=scenario(),api=f.api('releases'),signal=new AbortController().signal
 const zip=new Blob([Uint8Array.from([80,75,255,0])])
 const notes='测'.repeat(3000)
 await api.uploadRelease(zip,notes,signal,()=>{},id)
 await api.uploadRelease(zip,'短说明',signal,()=>{},'c'.repeat(32))
 await api.changeRelease('publish',103,signal,'d'.repeat(32),source)
 await api.getReleaseOperation(id,signal)
 linked(f,4)
 assert.deepEqual(f.web[0].bytes,Buffer.concat([Buffer.from(notes),Buffer.from(await zip.arrayBuffer())]))
 assert.deepEqual(f.web[1].bytes,Buffer.from(await zip.arrayBuffer()))
 assert.equal(f.web[0].headers.get('content-type'),'application/octet-stream')
 assert.equal(f.web[1].headers.get('content-type'),'application/zip')
 assert.equal(f.web[2].headers.get('x-release-source'),source)
 for(const req of f.web.slice(0,3))assert.equal(req.headers.get('x-release-operation'),req.headers.get('x-vv-operation-id'))
 assert.equal(f.web[3].url,authority+prefix+'release/list?operation=status&id='+id)
})

test('发票失败、换号、取消、删除用户与异常路径均不发送杭州请求',async()=>{
 for(const reason of ['denied','switched','cancelled','missing','expired']){
  const f=scenario(),controller=new AbortController()
  f.issue=async()=>{
   if(reason==='denied')return json({code:403},403)
   if(reason==='switched')f.owner=9
   if(reason==='cancelled')controller.abort()
   if(reason==='expired'){f.login='refreshed';return json({code:401})}
   return json({code:0,data:{ticket:reason==='missing'?'':'test-ticket'}})
  }
  await assert.rejects(f.api('index').viewHomeworkPassword(7,controller.signal,'r'))
  assert.equal(f.web.length,0)
  assert.equal(f.tickets.length,1)
  assert.equal(f.memory.size,0)
 }
 const f=scenario()
 for(const path of ['user/delete','access/issue','user/../codes/revoke','user/password#bad']){
  await assert.rejects(f.request({url:prefix+path,method:'post',data:{}}))
 }
 assert.equal(f.web.length+f.tickets.length+f.legacy.length,0)
})

test('普通写断线后按管理员和摘要保留原号，禁止刷新重发，其他账号不受其影响',async()=>{
 const f=scenario()
 f.accept=async()=>{throw Error('do not show test-ticket')}
 const send=()=>f.api('feedback').replyHomeworkFeedback({id:7,reply:'仅此一条'})
 let pending
 await assert.rejects(send(),error=>{
  pending=f.web[0].headers.get('X-VV-Operation-ID')
  assert.match(error.response.data.message,new RegExp(pending))
  assert.doesNotMatch(error.response.data.message,/test-ticket/)
  return true
 })
 await assert.rejects(send(),error=>error.response.data.message.includes(pending))
 linked(f)
 assert.deepEqual([...f.memory.values()],[pending])
 assert.doesNotMatch(JSON.stringify([...f.memory]),/仅此一条|fixture-login|test-ticket/)
 f.owner=9
 f.accept=async()=>json({code:0,data:{ok:true}})
 await send()
 linked(f,2)
 assert.deepEqual([...f.memory.values()],[pending])
})

test('发布网络错误和登录状态改变不触发任何自动写重放',async()=>{
 for(const reason of ['expired','http-error','network','malformed']){
  const f=scenario()
  f.accept=async()=>{
   if(reason==='network')throw Error('lost')
   if(reason==='malformed')return new Response('<html>')
   if(reason==='http-error')return json({message:'failure'},503)
   f.login='new'
   return json({code:401})
  }
  await assert.rejects(f.api('releases').changeRelease('publish',103,new AbortController().signal,id))
  linked(f)
 }
})

test('取消签发未送出，取消杭州响应已送出，均不得自动重试',async()=>{
 for (const sent of [false,true]) {
  const f=scenario(),controller=new AbortController()
  const abort=async()=>{
   controller.abort()
   throw Error('cancelled')
  }
  if(sent)f.accept=abort
  else f.issue=abort
  await assert.rejects(f.api('releases').changeRelease('publish',103,controller.signal,id),error=>error.vvSubmitted===sent)
  assert.equal(f.tickets.length,1)
  assert.equal(f.web.length,Number(sent))
 }
})

test('发行页只有未送出时释放编号，来源上传仍可按原编号查询',async()=>{
 const {parse,compileScript}=require('vue/compiler-sfc')
 const filename=path.join(root,'views/vvHomework/releases/index.vue')
 const script=compileScript(parse(fs.readFileSync(filename,'utf8'),{filename}).descriptor,{id:'direct'})
 const content=ts.transpileModule(script.content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const api={getReleases:async()=>({data:{catalog:{active:1,entries:[]},managementMode:'full-v1'}})}
 const imports={vue:{...require('vue'),onMounted(){},onBeforeUnmount(){}},'/@/api/vvHomework/releases':api}
 const f=scenario(),module={}
 new Function('require','exports','sessionStorage','localStorage',content)(
  name=>imports[name]||{},module,{getItem:()=>JSON.stringify({id:7})},{
   getItem:k=>f.memory.get(k)??null,setItem:(k,v)=>f.memory.set(k,v),removeItem:k=>f.memory.delete(k)
  })
 const page=module.default.setup({},{expose(){},emit(){}})
 await page.load()
 const denied=async()=>{throw Object.assign(Error('未送出'),{vvSubmitted:false,response:{status:503}})}
 await assert.rejects(page.track(denied))
 assert.equal(page.operationId.value,'')
 assert.equal(page.writeBlocked.value,false)
 const answer=await page.track(async key=>({data:{id:key,class:'pc',stage:'AWAITING_SIGNATURE',release:'103',elapsedMS:3}}))
 await assert.rejects(page.track(denied,answer.data.id))
 assert.equal(page.operationId.value,answer.data.id)
 assert.equal(page.operation.value.stage,'AWAITING_SIGNATURE')
 assert.deepEqual([...f.memory.values()],[answer.data.id])
 let submitted
 await assert.rejects(page.track(async key=>{
  submitted=key
  throw Object.assign(Error('未知'),{vvSubmitted:true,response:{status:403}})
 },answer.data.id))
 assert.equal(page.operationId.value,submitted)
 assert.equal(page.writeBlocked.value,true)
 assert.deepEqual([...f.memory.values()],[submitted])
})

test('授权码原申请号贯穿票据和提交，页面刷新产生新申请号也不能重复生成未决批次',async()=>{
 const f=scenario(),codes=f.api('codes'),signal=new AbortController().signal
 f.accept=async()=>{throw Error('lost')}
 const params={kind:'A',count:2,deadline:null}
 await assert.rejects(codes.generateCodes({...params,requestId:id},signal))
 await assert.rejects(codes.generateCodes({...params,requestId:source},signal))
 assert.equal(f.web.length,1)
 assert.equal(f.web[0].headers.get('X-VV-Operation-ID'),id)
 assert.deepEqual([...f.memory.values()],[id])
 linked(f)
})

test('预检两张票各绑定本次正文，复核只认同一候选和首查编号', async () => {
 const f=scenario()
 const checkedAt=Date.now()
 const receipt={Actor:1,Revision:353,Assets:{Candidate:id,Build:20270102052015,Deltas:1}}
 const objects=Array.from({length:9},(_,i)=>({Key:'object-'+i,Status:'matched',SHA256:sha('file'+i),Size:32}))
 const wire=JSON.stringify(receipt)
 f.accept=async req=>{
  const body=JSON.parse(req.bytes)
  const confirm=!!body.PriorOperation
  return json({code:0,data:{ID:req.headers.get('x-vv-operation-id'),Report:{
   Candidate:id,Build:receipt.Assets.Build,Revision:353,CheckedAt:checkedAt,Receipt:sha(wire),Objects:objects,
   Passed:confirm,Authorization:confirm?'current':'awaiting-management-recheck'
  }}})
 }
 const api=f.api('releaseCenter')
 const result=await api.checkPreparationOSS(wire,id,353,new AbortController().signal)
 linked(f,2)
 assert.equal(result.Passed,true)
 for(const req of f.tickets) {
  const scope=JSON.parse(req.bytes)
  assert.equal(scope.resource,prefix+'release/preparation-oss-v3')
  assert.equal(sha(scope.preparationBody),scope.bodySHA256)
  assert.equal(scope.headers['x-release-operation'],scope.operationId)
 }
 assert.notEqual(f.web[0].headers.get('x-vv-operation-id'),f.web[1].headers.get('x-vv-operation-id'))
 assert.equal(JSON.parse(f.web[1].bytes).PriorOperation,f.web[0].headers.get('x-vv-operation-id'))
 assert.deepEqual(JSON.parse(f.web[1].bytes).Receipt,receipt)
 await assert.rejects(api.checkPreparationOSS(wire,source,353,new AbortController().signal))
 assert.equal(f.tickets.length,2)
})

test('预检拒绝串批回执且不会继续取票',async()=>{
 const f=scenario()
 const wire=JSON.stringify({Actor:1,Revision:353,Assets:{Candidate:id,Build:20270102052015,Deltas:1}})
 f.accept=async req=>json({code:0,data:{ID:req.headers.get('x-vv-operation-id'),Report:{Candidate:source,Authorization:'awaiting-management-recheck'}}})
 await assert.rejects(f.api('releaseCenter').checkPreparationOSS(wire,id,353,new AbortController().signal))
 linked(f)
})
