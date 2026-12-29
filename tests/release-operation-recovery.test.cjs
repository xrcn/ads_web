const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { parse, compileScript } = require('vue/compiler-sfc')
const ts = require('typescript')

const filename = path.resolve(__dirname,'../src/views/vvHomework/releases/index.vue')
const script = compileScript(parse(fs.readFileSync(filename,'utf8'), { filename }).descriptor, { id: 'pending' })
const storage = fs.readFileSync(path.resolve(__dirname,'../src/utils/storage.ts'),'utf8')

function evaluate(source, imports, browser) {
 const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const result = {}
 new Function('require','exports','window','localStorage','sessionStorage',js)(
  name => imports[name] || {},result,browser,browser.localStorage,browser.sessionStorage)
 return result
}

function setup() {
 const reads = [], status = [], writes = []
 const memory = new Map(), session = new Map()
 const client = entries => ({
  setItem(k,v){entries.set(k,String(v))},
  getItem(k){if(entries===memory)reads.push(k);return entries.get(k) ?? null},
  removeItem(k){entries.delete(k)},
  clear(){entries.clear()}
 })
 const browser = {sessionStorage:client(session),localStorage:client(memory)}
 const {Session} = evaluate(storage,{'js-cookie':{default:{remove(){}}}},browser)
 const login = id => Session.set('userInfo',{id,userName:'fixture'})
 const api = {
  getReleases:async()=>({data:{managementMode:'full-v1',catalog:{active:101,highest:101,entries:[]}}}),
  getReleaseOperation:async id=>{status.push(id);return progress(id,'RUNNING')}
 }
 const progress = (id,stage) => ({data:{id,class:'pc',action:'publish',stage,createdMS:1,elapsedMS:4,release:'102'}})
 const component = evaluate(script.content,{
  vue:{...require('vue'),onMounted(){},onBeforeUnmount(){}},
  '/@/api/vvHomework/releases':api,
  '/@/api/vvHomework':{homeworkError:e=>e.message}
 },browser).default
 async function page(){
  const p=component.setup({},{expose(){},emit(){}})
  assert.equal(await p.load(),true)
  return p
 }
 const submit=async id=>{writes.push(id);throw Error('disconnected')}
 login(7)
 return {page,Session,login,submit,writes,status,api,memory,reads,progress,browser}
}

test('401 清空 Session 后本人重登只沿用原号核账，终态才清除',async()=>{
 const f=setup()
 const p=await f.page()
 await assert.rejects(p.track(f.submit),/disconnected/)
 const id=f.writes[0]
 f.Session.clear()
 f.login(7)
 const back=await f.page()
 assert.equal(back.operationId.value,id)
 assert.equal(back.writeBlocked.value,true)
 await assert.rejects(back.track(f.submit))
 await back.checkOperation()
 assert.deepEqual(f.status,[id])
 assert.deepEqual(f.writes,[id])
 assert.deepEqual([...f.memory.values()],[id])
 f.api.getReleaseOperation=async key=>f.progress(key,'VERIFIED')
 await back.checkOperation()
 assert.equal(back.writeBlocked.value,false)
 assert.equal(f.memory.size,0)
})

test('换号不读取其他管理员的未决记录，原用户可单独恢复',async()=>{
 const f=setup()
 const first=await f.page()
 await assert.rejects(first.track(f.submit))
 const firstKey=[...f.memory.keys()][0]
 f.reads.length=0
 f.Session.clear()
 f.login(9)
 const second=await f.page()
 assert.equal(second.operationId.value,'')
 await second.checkOperation()
 assert.equal(f.reads.includes(firstKey),false)
 assert.deepEqual(f.status,[])
 await assert.rejects(second.track(f.submit))
 f.Session.clear()
 f.login(7)
 const back=await f.page()
 assert.equal(back.operationId.value,f.writes[0])
 assert.deepEqual(new Set(f.memory.values()),new Set(f.writes))
 assert.equal(f.memory.size,2)
})

test('已打开页面遇到换号，不以新身份查询或再次发起',async()=>{
 const f=setup()
 const p=await f.page()
 await assert.rejects(p.track(f.submit))
 const stale=await f.page()
 f.Session.clear()
 f.login(8)
 await p.checkOperation()
 await assert.rejects(stale.track(f.submit))
 assert.deepEqual(f.status,[])
 assert.equal(p.operationId.value,'')
 assert.equal(f.writes.length,1)
 assert.deepEqual([...f.memory.values()],f.writes)
})

test('同账号的另一个页面登记后，旧页面不可覆盖，旧回执也不删除新编号',async()=>{
 const f=setup()
 const a=await f.page(),b=await f.page()
 await assert.rejects(a.track(f.submit))
 await assert.rejects(b.track(f.submit))
 assert.equal(f.writes.length,1)
 const earlier=f.writes[0]
 const later=await f.page()
 f.api.getReleaseOperation=async id=>f.progress(id,'VERIFIED')
 await later.checkOperation()
 await assert.rejects(later.track(f.submit))
 await a.checkOperation()
 assert.equal(f.writes.length,2)
 assert.notEqual(f.writes[1],earlier)
 assert.deepEqual([...f.memory.values()],[f.writes[1]])
})

test('持久化失败或身份异常时不得送出写入',async()=>{
 const f=setup()
 const old=await f.page()
 f.browser.localStorage.setItem=()=>{throw Error('quota')}
 await assert.rejects(old.track(f.submit))
 assert.deepEqual(f.writes,[])
 f.login(0)
 await assert.rejects(old.track(f.submit))
 assert.deepEqual(f.writes,[])
})
