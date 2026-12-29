const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const Vue=require('vue')
const {parse,compileTemplate}=require('vue/compiler-sfc')
const axios=require('axios')
const qs=require('qs')
const {createHash}=require('node:crypto')
const root=path.resolve(__dirname,'../src')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
function run(text,imports,fetch) {
 const result=ts.transpileModule(text,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
 assert.deepEqual(result.diagnostics,[])
 const out={}
 new Function('require','exports','fetch','window',result.outputText)(n=>imports[n]||{},out,fetch,{location:{origin:'https://fixture.invalid'}})
 return out
}

test('短多行说明通过已验 UTF-8 前缀，单行仍保留原始 ZIP 和准确签发摘要',async()=>{
 const issued=[],sent=[]
 const fetch=async(url,r)=>{
  if(String(url).startsWith('https://fixture.invalid/')){
   issued.push(JSON.parse(r.body))
   return Response.json({code:0,data:{ticket:'offline'}})
  }
  sent.push({url:String(url),headers:new Headers(r.headers),body:Buffer.from(r.body)})
  return Response.json({code:0,data:{ok:true}})
 }
 const imports={'qs':{default:qs},axios:{default:{create:options=>axios.create({...options,adapter:async()=>{throw Error('unexpected alternate transport')}})}},
  '/@/utils/storage':{Session:{get:k=>k==='token'?'fixture':{id:7}}}}
 for(const mod of ['api/vvHomework/direct','utils/request','api/vvHomework/releases']){
  const src=read(mod+'.ts').replaceAll('import.meta.env.VITE_API_URL','"https://fixture.invalid"').replaceAll('import.meta.env.BASE_URL','"/"')
  imports['/@/'+mod]=run(src,imports,fetch)
 }
 const api=imports['/@/api/vvHomework/releases']
 const zip=Buffer.from([80,75,3,4,0,255])
 for(const notes of ['首行\n尾行','一\r二','前\r\n后','单行 + #','测'.repeat(3000)]){
  const id=crypto.randomUUID().replaceAll('-','')
  await api.uploadRelease(new Blob([zip]),notes,new AbortController().signal,()=>{},id)
  const scope=issued.at(-1),wire=sent.at(-1)
  const params=new URL(wire.url).searchParams
  const framed=notes!=='单行 + #'
  assert.equal(params.has('notes'),!framed)
  assert.equal(params.has('notesBytes'),framed)
  assert.equal(scope.operationId,id)
  assert.equal(wire.url,'https://ads-api.xrc666.com'+scope.resource)
  assert.equal(scope.headers['x-release-operation'],id)
  assert.equal(scope.headers['content-type'],framed?'application/octet-stream':'application/zip')
  assert.equal(wire.headers.get('content-type'),scope.headers['content-type'])
  assert.equal(scope.bodySHA256,createHash('sha256').update(wire.body).digest('hex'))
  if(framed){
   assert.equal(params.get('notesBytes'),String(Buffer.byteLength(notes)))
   assert.deepEqual(wire.body,Buffer.concat([Buffer.from(notes),zip]))
  }else{
   assert.equal(params.get('notes'),notes)
   assert.deepEqual(wire.body,zip)
  }
 }
})

test('用户列表保留详情、授权、状态，并且对全权限用户也不提供删除入口',()=>{
 const filename='views/vvHomework/users/index.vue'
 const result=parse(read(filename),{filename})
 assert.deepEqual(result.errors,[])
 const find=n=>n.tag==='el-table-column'&&n.props.some(p=>p.name==='label'&&p.value?.content==='操作')?n:n.children?.map(find).find(Boolean)
 const actions=find(result.descriptor.template.ast)
 assert.ok(actions)
 const slot=actions.children.find(n=>n.tag==='template')
 const fragment=slot.children.map(n=>n.loc.source).join('')
 const {code,errors}=compileTemplate({filename,id:'user-actions',source:fragment})
 assert.deepEqual(errors,[])
 const view=run(code,{vue:{...Vue,resolveComponent:()=>({}),resolveDirective:()=>({}),withDirectives:node=>node}})
 const output=view.render({row:{status:1,softwareOnline:false}},[])
 const labels=output.children.filter(node=>node.children?.default).map(node=>node.children.default()[0].children)
 assert.deepEqual(labels,['详情','授权','停用'])
})
