<template>
 <el-card shadow="never">
  <template #header>
   <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
    <strong>Android 正式版本</strong>
    <el-space wrap>
     <el-button :loading="loading" :disabled="busy" @click="load">刷新版本</el-button>
     <el-button v-auth="'api/v1/system/vvHomework/release/upload'" type="primary" :disabled="disabled" @click="openImport">导入候选</el-button>
    </el-space>
   </div>
  </template>
  <el-alert v-if="error" :title="error" type="error" :closable="false" role="alert" />
  <el-space v-if="loaded" wrap style="margin-bottom:16px">
   <el-tag :type="active?'success':'info'">{{ active?'当前版本 '+active.versionName+' · '+active.versionCode:'暂无生效版本' }}</el-tag>
   <span>历史最高版本码 {{ catalog.highest || '—' }}</span>
   <span>杭州正式发行 · 深圳管理认证</span>
   <a v-if="active" href="https://ads-api.xrc666.com/api/v1/homework/updates/android/stable.json" target="_blank" rel="noopener noreferrer">签名清单</a>
  </el-space>
  <el-table v-loading="loading" :data="visible" row-key="versionCode" empty-text="暂无 Android 版本" border>
   <el-table-column label="版本" width="148"><template #default="{row}"><strong>{{ row.versionName }}</strong><br>版本码 {{ row.versionCode }}</template></el-table-column>
   <el-table-column label="状态" width="103"><template #default="{row}">
    <el-tag :type="row.versionCode===catalog.active?'success':'info'">{{ label(row) }}</el-tag>
   </template></el-table-column>
   <el-table-column label="更新说明" min-width="240">
    <template #default="{ row }"><div style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:88px;overflow:auto">{{ row.notes }}</div></template>
   </el-table-column>
   <el-table-column label="整包 / 增量索引" width="160"><template #default="{row}">{{ size(row.size) }}<br>{{ size(row.indexSize) }}</template></el-table-column>
   <el-table-column label="来源提交" width="142"><template #default="{row}">{{ row.source.slice(0,12) }}</template></el-table-column>
   <el-table-column label="发布时间 / 人员" min-width="182"><template #default="{row}">{{ row.publishedAt?beijingTime(row.publishedAt):'尚未发布' }}<div v-if="row.publishedBy">管理员 #{{ row.publishedBy }}</div></template></el-table-column>
   <el-table-column label="操作" fixed="right" width="282"><template #default="{row}">
    <el-button v-auth="'api/v1/system/vvHomework/release/publish'" link type="primary" :disabled="disabled" @click="editingNotes=row">{{ row.status === 'WITHDRAWN' ? '查看公告' : '编辑公告' }}</el-button>
    <el-button link type="primary" @click="detail=row">详情</el-button>
    <el-button v-if="row.status==='READY' && row.versionCode>catalog.highest" v-auth="'api/v1/system/vvHomework/release/publish'" link type="primary" :disabled="disabled" @click="change('publish',row)">发布</el-button>
    <el-button v-if="row.status==='PUBLISHED'" link type="primary" tag="a" :href="url(row)" target="_blank" rel="noopener noreferrer">下载 APK</el-button>
    <el-button v-if="row.status!=='WITHDRAWN'" v-auth="'api/v1/system/vvHomework/release/withdraw'" link type="danger" :disabled="disabled || row.versionCode===catalog.active" @click="change('withdraw',row)">撤回</el-button>
   </template></el-table-column>
  </el-table>
  <el-pagination v-if="catalog.entries.length>10" v-model:current-page="page" :page-size="10" :total="catalog.entries.length" layout="total, prev, pager, next" style="margin-top:16px"/>
  <p>索引大小仅为分块清单大小。手机下载量取决于原版本可复用的数据。</p>
  <el-dialog :model-value="!!detail" title="Android 构建详情" width="min(720px,94vw)" @close="detail=undefined">
   <el-descriptions v-if="detail" :column="1" border style="overflow-wrap:anywhere">
    <el-descriptions-item label="版本">{{ detail.versionName }} · {{ detail.versionCode }} · {{ label(detail) }}</el-descriptions-item>
    <el-descriptions-item label="包名">{{ detail.packageName }}</el-descriptions-item>
    <el-descriptions-item label="更新说明"><span style="white-space:pre-wrap">{{ detail.notes }}</span></el-descriptions-item>
    <el-descriptions-item label="Git 提交">{{ detail.source }}</el-descriptions-item>
    <el-descriptions-item label="APK SHA-256">{{ detail.sha256 }}</el-descriptions-item>
    <el-descriptions-item label="索引 SHA-256">{{ detail.hsyniSHA256 }}</el-descriptions-item>
    <el-descriptions-item label="正式签名 · Android 9+">{{ detail.signer }}</el-descriptions-item>
    <el-descriptions-item label="兼容签名 · Android 8">{{ detail.legacy }}</el-descriptions-item>
    <el-descriptions-item label="导入">{{ beijingTime(detail.uploadedAt) }} · 管理员 #{{ detail.uploadedBy }}</el-descriptions-item>
    <el-descriptions-item v-if="detail.withdrawnAt" label="撤回">{{ beijingTime(detail.withdrawnAt) }} · 管理员 #{{ detail.withdrawnBy }}</el-descriptions-item>
   </el-descriptions>
  </el-dialog>
  <ReleaseNotesEditor v-if="editingNotes" :track="props.track" :write-blocked="disabled" platform="android" :build="editingNotes.versionCode" :version="editingNotes.versionName"
   @close="editingNotes=undefined" @saved="editingNotes=undefined; load()" />
 </el-card>
</template>
<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { beijingTime, homeworkError } from '/@/api/vvHomework';
import { androidReleases, changeAndroidRelease, type ManagementMode, type TrackRelease, type ReleaseOperation, type AndroidCatalog, type AndroidRelease } from '/@/api/vvHomework/releases';
import ReleaseNotesEditor from '/@/components/vvHomework/ReleaseNotesEditor.vue';
const props=defineProps<{writeBlocked?:boolean; track?:TrackRelease; readback?:ReleaseOperation}>();
const emit=defineEmits<{(event:'confirmed', receipt:ReleaseOperation):void}>();
const managementMode=ref<ManagementMode>();
const editingNotes=ref<AndroidRelease>();
const catalog=ref<AndroidCatalog>({active:0,highest:0,entries:[]});
const loading=ref(false), loaded=ref(false), busy=ref(false), error=ref(''), page=ref(1);
const detail=ref<AndroidRelease>();
const disabled=computed(()=>props.writeBlocked||managementMode.value!==undefined&&managementMode.value!=='full-v1'||!loaded.value||busy.value||loading.value||!!error.value);
const active=computed(()=>catalog.value.entries.find(r=>r.versionCode===catalog.value.active));
const visible=computed(()=>catalog.value.entries.slice((page.value-1)*10,page.value*10));
const label=(row:AndroidRelease)=>row.status==='WITHDRAWN'?'已撤回':row.versionCode===catalog.value.active?'已发布':row.status==='READY'?'待发布':'历史版';
const size=(bytes:number)=>(bytes/1000000).toFixed(2)+' MB';
const url=(row:AndroidRelease)=>'https://ads-api.xrc666.com/api/v1/homework/updates/android/build-'+row.versionCode+'-'+row.sha256+'.apk';
const lifetime=new AbortController();
let query:AbortController|undefined;
function matchesReadback(next:AndroidCatalog,item:ReleaseOperation){
 if(!Number.isSafeInteger(next.active)||next.active<1||!Number.isSafeInteger(next.highest)||next.highest<next.active||
    next.highest<catalog.value.highest||new Set(next.entries.map(row=>row.versionCode)).size!==next.entries.length)return false;
 const live=next.entries.find(row=>row.versionCode===next.active);
 if(!live||live.status!=='PUBLISHED'||live.withdrawnAt||live.withdrawnBy)return false;
 if(item.stage==='REJECTED')return true;
 const target=next.entries.find(row=>String(row.versionCode)===item.release);
 if(!target)return false;
 if(item.action==='publish'){
  return item.stage==='VERIFIED'&&target.status==='PUBLISHED'&&next.active>=target.versionCode&&
   !target.withdrawnAt&&!target.withdrawnBy&&!!item.artifactSHA256&&target.sha256===item.artifactSHA256;
 }
 if(item.action==='withdraw')return target.status==='WITHDRAWN';
 return item.action==='notes'||item.action==='upload'&&target.status!=='WITHDRAWN';
}
async function load(){
 const expected=props.readback;
 query?.abort();
 const own=query=new AbortController();
 loading.value=true;error.value='';
 try{
  const result=await androidReleases(own.signal);
  if(own.signal.aborted||lifetime.signal.aborted||expected!==props.readback)return;
  if(!result.data?.catalog || !Array.isArray(result.data.catalog.entries))throw new Error(result.message||'未取得 Android 目录');
  if(expected&&(result.data.managementMode!=='full-v1'||!matchesReadback(result.data.catalog,expected))){
   error.value='Android 正式目录与操作回执不一致，请刷新版本并核对结果。';
   return;
  }
  managementMode.value=result.data.managementMode;
  catalog.value=result.data.catalog;page.value=1;loaded.value=true;
  if(expected)emit('confirmed',expected);
 }catch(e){if(!own.signal.aborted)error.value=homeworkError(e);}
 finally{if(!own.signal.aborted)loading.value=false;}
}
async function openImport(){
 if(disabled.value)return;
 try{
  const {value}=await ElMessageBox.prompt('填写发布工具已校验的版本码。APK 和索引需先上传到杭州。','导入 Android 候选',{inputPattern:/^[1-9]\d{2,9}$/,inputErrorMessage:'请输入有效版本码'});
  await submit('upload',Number(value));
 }catch{/* cancelled */}
}
async function change(op:'publish'|'withdraw',row:AndroidRelease){
 if(disabled.value||op==='withdraw'&&row.versionCode===catalog.value.active)return;
 const action=op==='publish'?'发布':'撤回';
 try{await ElMessageBox.confirm(action+' Android '+row.versionName+'（'+row.versionCode+'）？'+(op==='publish'?'待正式签发、交付和审批通过后生效。':'已安装的设备不会降级。'),action+'确认',{type:'warning'});}
 catch{return;}
 await submit(op,row.versionCode);
}
async function submit(op:'upload'|'publish'|'withdraw',code:number){
 if(disabled.value||lifetime.signal.aborted)return;
 // 确认框停留期间目录可能已更新，提交前按当前行重查。
 const row=catalog.value.entries.find(item=>item.versionCode===code);
 if(op==='withdraw'&&(!row||row.status==='WITHDRAWN'||code===catalog.value.active))return;
 if(op==='publish'&&(row?.status!=='READY'||code<=catalog.value.highest))return;
 busy.value=true;
 try{
  const send=(id?:string)=>changeAndroidRelease(op,code,lifetime.signal,id);
  const result=props.track?await props.track(send,undefined,{class:'android',action:op,release:String(code)}):await send();
  if(lifetime.signal.aborted)return;
  if(result.data && 'stage' in result.data && result.data.stage==='AWAITING_APPROVAL' && op==='publish'){
   ElMessage.info('Android 发布已登记，待正式审批');
   return;
  }else if(result.data && 'ok' in result.data && result.data.ok){
   ElMessage.success('Android 版本操作成功');
  }else throw new Error(result.message||'请核对操作状态');
  await load();
 }catch(e){if(!lifetime.signal.aborted)error.value=homeworkError(e);}
 finally{busy.value=false;}
}
watch(()=>props.readback,item=>{if(item)void load();});
onMounted(load);
onBeforeUnmount(()=>{query?.abort();lifetime.abort();});
</script>
