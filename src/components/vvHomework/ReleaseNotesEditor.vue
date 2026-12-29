<template>
 <el-dialog :model-value="true" :title="title" width="min(920px, 94vw)" append-to-body
            :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving"
            @close="emit('close')">
  <div v-loading="loading" class="notes-body">
   <el-alert v-if="error" :title="error" type="error" :closable="false" role="alert">
    <el-button type="primary" link :disabled="saving || loading" @click="load(true)">重新加载</el-button>
   </el-alert>
   <template v-if="doc">
    <p v-if="doc.active" class="notes-hint">保存后将重新签发公告。下次检查更新时生效，无需重新下载已校验的安装包。</p>
    <p v-else class="notes-hint">{{ locked ? '此版本已撤回，仅可查看记录。' : doc.status === 'READY' ? '保存不会发布这个版本。' : '仅修改此历史版本的说明，不切换当前版本。' }}</p>
    <div class="notes-grid">
     <section>
      <label class="notes-label" for="release-note-text">更新公告</label>
      <el-input id="release-note-text" v-model="draft" type="textarea" :rows="10" :disabled="locked || saving || loading"
                placeholder="每行一条更新内容，按回车换行" resize="vertical" />
      <div class="notes-meta">
       <span>{{ android ? '每行一条，手机自动添加圆点' : '使用回车换行，保留空行' }}</span>
       <span :style="{color:bytes > limit ? 'var(--el-color-danger)' : ''}">{{ bytes }} / {{ limit }} 字节</span>
      </div>
      <div v-if="problem && !locked" class="notes-invalid" role="alert">{{ problem }}</div>
     </section>
     <section>
      <div class="notes-label">{{ android ? '手机效果预览' : '电脑效果预览' }}</div>
      <div :class="['notes-preview', { 'notes-phone':android }]">
       <div class="notes-head">
        <span>{{ android ? '发现新版本' : '软件更新' }}</span>
        <span>{{ android ? 'v'+version : 'Build '+build }}</span>
       </div>
       <div class="notes-copy">
        <strong>{{ android ? '更新公告' : '更新说明' }}</strong>
        <ul v-if="android && bullets.length"><li v-for="(line,i) in bullets" :key="i">{{ line }}</li></ul>
        <div v-else class="notes-plain">{{ normalized || '在左侧输入公告内容' }}</div>
       </div>
       <div v-if="android" aria-hidden="true" class="notes-actions"><span>取消</span><span>立即安装</span></div>
      </div>
     </section>
    </div>
    <el-collapse class="notes-ledger">
     <el-collapse-item :title="'修改记录（'+doc.history.length+'）'" name="history">
      <p v-if="!doc.history.length">尚无修改记录</p>
      <article v-for="(item,i) in history" :key="item.at+'-'+i" class="notes-record">
       <b>{{ beijingTime(item.at) }} · 管理员 #{{ item.actor }}</b>
       <div class="notes-before">修改前</div><div class="notes-plain">{{ item.before || '（空）' }}</div>
       <div class="notes-before">修改后</div><div class="notes-plain">{{ item.notes }}</div>
      </article>
     </el-collapse-item>
    </el-collapse>
   </template>
  </div>
  <template #footer>
   <el-button :disabled="saving" @click="emit('close')">{{ locked ? '关闭' : '取消' }}</el-button>
   <el-button v-if="!locked" type="primary" :loading="saving" :disabled="!canSave" @click="save">保存公告</el-button>
  </template>
 </el-dialog>
</template>
<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { beijingTime, homeworkError } from '/@/api/vvHomework';
import { getAnnouncement, editAnnouncement, type TrackRelease, type Announcement, type ReleasePlatform } from '/@/api/vvHomework/releases';

const props=defineProps<{ writeBlocked?:boolean; track?:TrackRelease; platform:ReleasePlatform; build:number; version:string }>();
const emit=defineEmits<{ (e:'close'):void; (e:'saved'):void }>();
const doc=ref<Announcement>(), draft=ref(''), error=ref('');
const loading=ref(false), saving=ref(false), lifetime=new AbortController();
const android=computed(()=>props.platform==='android');
const locked=computed(()=>doc.value?.status==='WITHDRAWN');
const title=computed(()=>(locked.value?'查看':'编辑')+'公告 · '+(android.value?'Android '+props.version:'Windows '+props.build));
const limit=computed(()=>android.value?4096:16000);
const normalized=computed(()=>draft.value.replace(/\r\n?/g,'\n').trim());
const bytes=computed(()=>new TextEncoder().encode(normalized.value).length);
const bullets=computed(()=>normalized.value.split(/\n+/).map(x=>x.trim().replace(/^(?:[-*•]\s+|[0-9]{1,3}(?:[.)]\s+|、\s*))/, '')).filter(Boolean));
const history=computed(()=>[...(doc.value?.history||[])].reverse());
const problem=computed(()=>!normalized.value ? '公告不能为空' : bytes.value>limit.value?'公告超出字节限制，请缩短内容':'');
const canSave=computed(()=>!props.writeBlocked && !!doc.value && !locked.value && !loading.value && !saving.value && !error.value && !problem.value && normalized.value!==doc.value.notes);
async function load(retry=false){
 if(loading.value||saving.value)return;
 if(retry && doc.value && draft.value!==doc.value.notes){
  try{await ElMessageBox.confirm('重新加载将用最新公告替换当前草稿，是否继续？','重新加载公告',{type:'warning'});}
  catch{return;}
 }
 if(lifetime.signal.aborted)return;
 loading.value=true;
 try{
  const {data}=await getAnnouncement(props.platform,props.build,lifetime.signal);
  if(lifetime.signal.aborted)return;
  if(data?.build!==props.build||data.platform!==props.platform||!data.revision||!Array.isArray(data.history))throw new Error();
  doc.value=data;draft.value=data.notes;error.value='';
 }catch(e){if(!lifetime.signal.aborted)error.value=homeworkError(e);}
 finally{loading.value=false;}
}
async function save(){
 if(!doc.value||!canSave.value)return;
 saving.value=true;
 try{
  const revision=doc.value.revision;
  const send=(id?:string)=>editAnnouncement(props.platform,props.build,revision,normalized.value,lifetime.signal,id);
  const {data}=props.track?await props.track(send,undefined,{class:props.platform==='android'?'android':'pc',action:'notes',release:String(props.build)}):await send();
  if(lifetime.signal.aborted)return;
  if(data?.build!==props.build || data.platform!==props.platform || data.notes!==normalized.value)throw new Error();
  ElMessage.success('公告已保存');
  emit('saved');
 }catch(e){if(!lifetime.signal.aborted)error.value=homeworkError(e);}
 finally{saving.value=false;}
}
onMounted(()=>load());
onBeforeUnmount(()=>lifetime.abort());
</script>
<style scoped>
.notes-body{min-height:125px;max-height:64vh;overflow:auto;padding:0 4px}
.notes-hint,.notes-meta,.notes-before{font-size:13px;color:var(--el-text-color-secondary)}
.notes-hint{margin:0 0 18px}
.notes-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}
.notes-label{display:block;font-weight:600;margin-bottom:10px}
.notes-meta{display:flex;justify-content:space-between;gap:10px;margin-top:7px;flex-wrap:wrap}
.notes-invalid{color:var(--el-color-danger);font-size:13px;margin-top:6px}
.notes-preview{background:#192433;color:#dbeaff;border-radius:13px;overflow:hidden;line-height:1.7}
.notes-phone{max-width:352px;margin:auto;border-radius:21px}
.notes-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:18px 20px;background:linear-gradient(110deg,#1b3657,#245ca2);color:white;font-size:17px;font-weight:600}
.notes-head span+span{font-size:13px;background:#ffffff16;padding:2px 8px;border-radius:7px}
.notes-copy{padding:14px 20px;max-height:210px;overflow:auto;overflow-wrap:anywhere}
.notes-copy ul{margin:7px 0;padding-left:18px}
.notes-copy li{margin:6px 0}
.notes-copy li::marker{color:#79baff}
.notes-plain{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:6px}
.notes-actions{padding:4px 18px 16px;display:flex;gap:10px;text-align:center;font-weight:600}
.notes-actions span{flex:1;padding:8px;background:#253246;border-radius:10px}
.notes-actions span+span{flex:1.4;background:#69afff;color:#061b33}
.notes-ledger{margin-top:22px}
.notes-record{padding:10px 4px;border-top:1px solid var(--el-border-color-lighter)}
.notes-before{margin-top:12px}
@media(max-width:720px){.notes-grid{grid-template-columns:minmax(0,1fr)}}
</style>
