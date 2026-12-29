<template>
 <div>
 <DistributionStatus v-if="distribution?.enabled === true" :status="distribution" :read-at="distributionReadAt"
  :loading="loading" :disabled="uploading || changing || submitting" :stale="catalogStale" @refresh="load" />
 <el-radio-group v-model="platform" :disabled="uploading || changing || submitting" aria-label="发布平台" style="margin-bottom:12px">
  <el-radio-button label="windows">Windows 电脑版</el-radio-button>
  <el-radio-button label="android">Android 安卓版</el-radio-button>
 </el-radio-group>
 <el-alert v-if="readOnly" title="当前仅可查询杭州正式版本列表，管理操作尚未开放。" type="info" :closable="false" />
 <section v-if="full" class="operation-panel" aria-label="管理操作进度" aria-live="polite">
  <div class="heading">
   <strong>{{ operation ? stageLabels[operation.stage] : operationId ? submitting ? '正在提交' : '请按原操作编号核账' : '杭州正式发行' }}</strong>
   <el-space wrap>
    <el-button v-if="operationId" :loading="checking" :disabled="submitting" @click="checkOperation">核对结果</el-button>
    <el-button v-if="!unresolved" :disabled="locked" @click="lookupOperation">按编号查询</el-button>
   </el-space>
  </div>
  <div v-if="operationId" class="hint">操作编号 {{ operationId }}</div>
  <div v-if="operation">{{ operation.class === 'pc' ? 'Windows' : 'Android' }} {{ operation.release }} · 申请耗时 {{ (operation.elapsedMS / 1000).toFixed(1) }} 秒</div>
  <div v-if="operation?.task" class="hint">原批次 {{ operation.task }} · 从原批排队至当前回执 {{ ((operation.batchElapsedMS || 0) / 1000).toFixed(1) }} 秒</div>
  <div v-if="phaseSummary" class="hint">{{ phaseSummary }}</div>
  <div v-if="operation?.action === 'publish' || operation?.stage === 'AWAITING_SIGNATURE'" class="hint">已建包只能衔接同版本、同制品的原批准批次，其他情况须按专项处理。此处仅展示进度，常规发布成绩由协调器核定。</div>
  <div v-if="operation?.artifactSHA256" class="hint">SHA-256 {{ operation.artifactSHA256 }}</div>
  <p v-if="androidReadback" role="status">正在核对 Android 正式目录。若未能确认，请在 Android 页刷新版本。确认前暂停写入。</p>
  <p v-if="operationError" role="alert" class="error">{{ operationError }}</p>
  <el-button v-if="operation?.stage === 'AWAITING_SIGNATURE'" v-auth="'api/v1/system/vvHomework/release/publish'"
    :disabled="loading || changing || submitting || checking || catalogStale || !loaded"
    type="primary" @click="change('publish', { sequence: Number(operation.release) }, operation.id)">提交正式发布</el-button>
 </section>
 <AndroidReleases v-if="platform==='android' || androidReadback" v-show="platform==='android'"
  :track="track" :write-blocked="writeBlocked" :readback="androidReadback" @confirmed="confirmAndroid" />
 <el-card v-show="platform==='windows'" shadow="never" class="release-page">
  <template #header><div class="heading"><strong>自动作业版本</strong><el-space wrap>
   <el-button v-auth="releaseCleanupPermission" :disabled="writeBlocked" @click="cleanupOpen = true">清理过期更新包</el-button>
   <el-button :loading="loading" :disabled="changing || uploading" @click="load">刷新版本</el-button>
  </el-space></div></template>
  <el-alert title="完整包先校验，再进入正式签发与验收流程。客户端按已生效的更新策略处理。" type="info" :closable="false" show-icon />
  <p v-if="error" role="alert" class="error">{{ error }}</p>
  <p v-if="cleanupRecordsUnavailable" class="hint">暂时无法读取更新包清理记录。</p>
  <div v-if="loaded" class="summary"><el-tag :type="catalog.active ? 'success' : 'info'">{{ catalog.active ? `当前发布 build ${catalog.active}` : '暂无对外发布版本' }}</el-tag><span>最高已发布 build：{{ catalog.highest || '—' }}</span><a :href="publicBase + '/index.json'" target="_blank" rel="noopener noreferrer">查看公开签名索引</a></div>
  <section v-if="loaded" class="policy-panel">
   <div class="heading">
    <h3>客户端更新策略</h3>
    <el-button v-auth="'api/v1/system/vvHomework/release/policy'" :disabled="writeBlocked" @click="openPolicy">更换更新方式</el-button>
   </div>
   <p>当前更新方式 <el-tag effect="plain">{{ currentModeLabel }}</el-tag></p>
   <p v-if="catalog.policyHistory?.length" class="hint">最近策略变更：{{ beijingTime(catalog.policyHistory[catalog.policyHistory.length - 1].at) }}，管理员 #{{ catalog.policyHistory[catalog.policyHistory.length - 1].actor }}</p>
  </section>
  <el-dialog v-model="policyDialogOpen" :title="editingBuild ? `编辑 build ${editingBuild} 的更新策略` : '编辑客户端更新策略'" width="min(560px, calc(100% - 32px))" append-to-body :close-on-click-modal="false" :close-on-press-escape="!changing" :show-close="!changing">
   <el-alert :title="policySupported ? '自动下载，手动重启：完成校验后，用户正常退出并再次打开时使用新版。空闲重启会等待作业和编辑完成。强制更新生效后，旧版停止新派发，已有回执仍可结算。' : '当前发布包未声明策略支持；请先以手动方式发布支持策略的兼容客户端。'" type="info" :closable="false" />
   <p v-if="policyError || error" role="alert" class="error">{{ policyError || error }}</p>
   <el-form class="policy-editor" label-position="top" :disabled="writeBlocked" @submit.prevent>
    <el-form-item label="更新方式">
     <el-select v-model="policy.mode" aria-label="客户端更新方式" @change="policy.mode === 'mandatory' && policy.minimumBuild === 0 && (policy.minimumBuild = editingBuild)">
      <el-option :label="modeLabels.manual" value="manual" />
      <el-option :label="modeLabels.auto_download" value="auto_download" :disabled="!autoDownloadSupported" />
      <el-option :label="modeLabels.automatic" value="automatic" :disabled="!policySupported" />
      <el-option :label="modeLabels.mandatory" value="mandatory" :disabled="!policySupported" />
     </el-select>
     <span v-if="!autoDownloadSupported" class="hint">发布支持后台下载的客户端后，可选择「自动下载，手动重启」。</span>
    </el-form-item>
    <template v-if="policy.mode === 'mandatory'">
     <el-form-item label="最低允许作业 build"><el-input-number v-model="policy.minimumBuild" :min="1" :max="editingBuild" :precision="0" :controls="false" /></el-form-item>
     <el-form-item label="生效时间"><el-checkbox v-model="scheduled">定时生效（不选为立即生效）</el-checkbox><el-date-picker v-if="scheduled" v-model="policy.effectiveAt" type="datetime" value-format="x" placeholder="选择生效时间" /><span class="hint">界面按本机时区输入；保存后由服务端时间判定。</span></el-form-item>
    </template>
    <el-form-item :label="policy.mode === 'mandatory' ? '强制更新原因（必填，展示给用户）' : '策略说明'"><el-input v-model="policy.reason" type="textarea" :rows="2" maxlength="500" show-word-limit /></el-form-item>
   </el-form>
   <p class="hint">离线设备会在下次连接或申请许可时被拦截。撤回包不会解除最低版本门槛；降低或取消门槛需要明确确认。版本状态以最后一次上报为准。</p>
   <template #footer>
    <span class="hint policy-revision">策略修订 {{ policy.revision }}</span>
    <el-button :loading="loading" :disabled="changing" title="放弃未保存策略并重新加载" @click="reloadPolicy">重新加载策略</el-button>
    <el-button :disabled="changing" @click="policyDialogOpen = false">取消</el-button>
    <el-button v-auth="'api/v1/system/vvHomework/release/policy'" type="primary" :loading="changing" :disabled="writeBlocked" @click="savePolicy">保存更新策略</el-button>
   </template>
  </el-dialog>
  <el-form label-position="top" class="upload-form" :disabled="writeBlocked">
   <el-form-item label="完整程序 ZIP（最大 48 MiB，不包含账号数据）"><input ref="fileInput" type="file" accept=".zip,application/zip" :disabled="writeBlocked" aria-label="完整更新ZIP包" @change="choose" /></el-form-item>
   <el-form-item label="更新说明"><el-input v-model="notes" type="textarea" :rows="3" maxlength="3000" show-word-limit placeholder="说明本次修复或改进" /></el-form-item>
   <el-progress v-if="uploading" :percentage="progress" :show-text="false" :indeterminate="progress < 100" :status="progress === 100 ? 'success' : undefined" /><p v-if="uploading" class="hint">{{ progress === 100 ? '已收到服务端响应，正在核对受理结果。' : '正在校验并上传完整包…' }}</p>
   <el-button v-auth="'api/v1/system/vvHomework/release/upload'" type="primary" :loading="uploading" :disabled="!file || writeBlocked" @click="upload">上传并校验</el-button>
  </el-form>
  <el-table v-loading="loading" :data="pageEntries" row-key="sequence" empty-text="暂无版本，请上传完整程序ZIP">
   <el-table-column label="版本 / build" min-width="175"><template #default="{ row }"><strong>{{ row.version }}</strong><div>{{ row.sequence }}</div></template></el-table-column>
   <el-table-column label="状态" width="130"><template #default="{ row }"><el-tag :type="row.sequence === catalog.active ? 'success' : 'info'">{{ row.sequence === catalog.active ? '当前发布' : statusNames[row.status] }}</el-tag><div class="hint" v-if="cleanupRecords[row.sequence]">{{ cleanupRecords[row.sequence].removedAt ? 'ZIP 已清理' : '清理待重试' }}</div><div class="hint" v-else>{{ row.policyProtocol === 2 ? '支持后台下载' : row.policyProtocol === 1 ? '支持更新策略' : '仅手动更新' }}</div></template></el-table-column>
   <el-table-column label="更新方式" min-width="200">
    <template #default="{ row }">
     <div v-if="row.sequence === catalog.active && row.status === 'PUBLISHED'" class="row-policy">
      <span>{{ currentModeLabel }}</span>
      <el-button v-auth="'api/v1/system/vvHomework/release/policy'" type="primary" link :disabled="writeBlocked" @click="openPolicy">更换</el-button>
     </div>
     <span v-else class="hint">—</span>
    </template>
   </el-table-column>
   <el-table-column label="更新说明" min-width="240">
    <template #default="{ row }"><div style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:88px;overflow:auto">{{ row.notes }}</div></template>
   </el-table-column>
   <el-table-column label="大小" width="100"><template #default="{ row }">{{ (row.size / 1024 / 1024).toFixed(2) }} MiB</template></el-table-column>
   <el-table-column label="上传时间 / 人员" min-width="180"><template #default="{ row }">{{ beijingTime(row.uploadedAt) }}<div>管理员 #{{ row.uploadedBy }}</div></template></el-table-column>
   <el-table-column label="包 SHA256" min-width="150" show-overflow-tooltip prop="sha256" />
   <el-table-column label="操作" width="228" fixed="right"><template #default="{ row }">
    <el-button v-auth="'api/v1/system/vvHomework/release/publish'" link type="primary" :disabled="writeBlocked" @click="editingNotes=row">{{ row.status === 'WITHDRAWN' ? '查看公告' : '编辑公告' }}</el-button>
    <el-button v-if="row.status === 'READY' && row.sequence > catalog.highest" v-auth="'api/v1/system/vvHomework/release/publish'" type="primary" link :disabled="writeBlocked" @click="change('publish', row)">发布</el-button><el-button v-if="row.status === 'PUBLISHED' && !cleanupRecords[row.sequence]?.removedAt" v-auth="'api/v1/system/vvHomework/release/withdraw'" type="danger" link :disabled="writeBlocked || protectedActive(row)" @click="change('withdraw', row)">撤回</el-button></template></el-table-column>
  </el-table>
  <el-pagination v-if="catalog.entries.length" v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[10, 20, 50]" :total="catalog.entries.length" layout="total, sizes, prev, pager, next" class="release-pagination" @size-change="page = 1" />
  <p v-if="hangzhou && catalog.active" class="hint">当前发布版本不可直接撤回。请先发布有效替代版本或完成已验证的版本回退。</p>
  <p class="hint">撤回只改变发布状态，ZIP 继续占用磁盘。清理更新包会保留发布记录。重复或倒序 build 不可发布。</p>
  <CleanupDialog v-if="cleanupOpen" :write-blocked="writeBlocked" :track="track" @close="cleanupOpen = false" @changed="load" />
  <ReleaseNotesEditor v-if="editingNotes" :write-blocked="writeBlocked" :track="track" platform="windows" :build="editingNotes.sequence" :version="editingNotes.version"
   @close="editingNotes=undefined" @saved="editingNotes=undefined; load()" />
 </el-card>
 </div>
</template>
<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { getReleaseOperation, type ReleaseOperation, type ReleaseStage, type ManagementMode, type TrackRelease, getReleases, uploadRelease, changeRelease, saveReleasePolicy, releaseCleanupPermission, type ReleaseCatalog, type ReleaseCleanupRecord, type ReleaseDistribution, type ReleaseEntry, type UpdatePolicy } from '/@/api/vvHomework/releases';
import { beijingTime, homeworkError } from '/@/api/vvHomework';
import type { RejectionLookup } from '/@/api/vvHomework/direct';
import ReleaseNotesEditor from '/@/components/vvHomework/ReleaseNotesEditor.vue';
import CleanupDialog from './cleanupDialog.vue';
import AndroidReleases from '/@/components/vvHomework/AndroidReleases.vue';
import DistributionStatus from '/@/components/vvHomework/DistributionStatus.vue';
const managementMode = ref<ManagementMode>();
const full = computed(() => managementMode.value === 'full-v1');
const readOnly = computed(() => managementMode.value !== undefined && !full.value);
let operationOwner = '', operationKey = '';
let expectation: RejectionLookup | undefined;
const operation = ref<ReleaseOperation>();
const operationId = ref(''), operationError = ref('');
const checking = ref(false), submitting = ref(false);
const stageLabels: Record<ReleaseStage, string> = {
 AWAITING_SIGNATURE: '安装包已校验，待提交正式签发',
 AWAITING_APPROVAL: '已登记，待核对原批准批次或按专项处理',
 RUNNING: '正式流程已受理，等待签名及验收回执',
 UNKNOWN: '结果未确认，请核账，勿重复提交',
 VERIFIED: '发布及业务验收已验证',
 APPLIED: '管理操作已生效',
 PARTIAL: '部分操作未完成，请核对明细',
 REJECTED: '操作已拒绝，请核对最新目录'
};
const phaseNames: Record<string, string> = {
 registering: '登记', queued: '排队', preparing: '准备', frozen: '冻结', running: '执行', admission: '准入核验',
 'oss-approval': 'OSS 审批', 'oss-activation': 'OSS 激活', pending: '等待验收', unknown: '待核账', done: '流程结束'
};
const phaseSummary = computed(() => {
 const item = operation.value;
 if (!item?.phase || !item.phaseNs || !item.bottleneck || !item.observedMS || item.stage === 'UNKNOWN') return '';
 const times = Object.entries(item.phaseNs).map(([key, ns]) => (phaseNames[key] || key) + ' ' + (ns / 1e9).toFixed(1) + ' 秒');
 return '当前阶段 ' + (phaseNames[item.phase] || item.phase) + ' · 耗时最长 ' + (phaseNames[item.bottleneck] || item.bottleneck) +
  ' · ' + times.join('、') + ' · 采样时间 ' + new Date(item.observedMS).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) + '（北京）';
});
const androidReadback = ref<ReleaseOperation>();
const pendingStage = (stage: ReleaseStage) => ['UNKNOWN', 'AWAITING_APPROVAL', 'RUNNING', 'AWAITING_SIGNATURE'].includes(stage);
const unresolved = computed(() => Boolean(androidReadback.value) ||
 Boolean(operationId.value) && (!operation.value || pendingStage(operation.value.stage)));
const locked = computed(() => readOnly.value || submitting.value || checking.value || full.value && unresolved.value);

function intentKey(owner: string, hint: RejectionLookup) {
 const { action, release } = hint;
 if (!['pc', 'android'].includes(hint.class) || !['upload', 'publish', 'withdraw', 'policy', 'cleanup', 'notes'].includes(action) ||
     (['cleanup', 'policy'].includes(action) && (hint.class !== 'pc' || release !== undefined)) ||
     (release === undefined && !['cleanup', 'policy'].includes(action) && !(hint.class === 'pc' && action === 'upload')) ||
     (release !== undefined && (!/^[1-9]\d{0,15}$/.test(release) || !Number.isSafeInteger(Number(release))))) {
  throw Error('操作记录无效，请核账后再操作');
 }
 return owner + ':v1:' + hint.class + ':' + action + ':' + (release || '-');
}

function matchesExpected(item: ReleaseOperation, expected: RejectionLookup) {
 return item.id === expected.id && item.class === expected.class && item.action === expected.action &&
  (!expected.release || item.release === expected.release) && Number.isSafeInteger(item.createdMS) && item.createdMS > 0;
}

function operationStore() {
 // 登录过期时 Session.clear 会清空整个标签页。仅有稳定管理员编号时才跨登录保存操作号。
 const raw = sessionStorage.getItem('userInfo');
 let key = 'vv-release-operation:session';
 if (raw != null) {
  let actor: number;
  try { actor = JSON.parse(raw)?.id; } catch { throw Error('无法识别当前管理员，请重新登录'); }
  if (!Number.isSafeInteger(actor) || actor <= 0) throw Error('无法识别当前管理员，请重新登录');
  key = 'vv-release-operation:' + actor;
 }
 if (operationOwner && key !== operationOwner) {
  operationId.value = '';
  operation.value = undefined;
  catalogStale.value = true;
  throw Error('管理员已切换，请刷新页面后核账');
 }
 operationOwner = key;
 const storage = raw == null ? sessionStorage : localStorage;
 // 只读取当前操作者的值。旧记录仍按原键识别；出现多个未决号不能自动选取或覆盖。
 const keys = new Set([key, ...Object.keys(storage).filter(name => name.startsWith(key + ':'))]);
 if (operationKey) keys.add(operationKey);
 const occupied = [...keys].filter(name => storage.getItem(name) != null);
 if (occupied.length > 1) throw Error('发现多个本人待核账记录，请保留原编号并核对');
 const selected = occupied[0] || key;
 const id = storage.getItem(selected);
 if (id != null && !/^[a-f0-9]{32}$/.test(id)) throw Error('本人的操作记录无效，请核账后再操作');
 if (id && raw != null) {
  if (expectation?.id === id && intentKey(key, expectation) !== selected) throw Error('原操作信息已改变，不能解除保护');
  if (selected !== key) {
   const [version, platform, action, build] = selected.slice(key.length + 1).split(':');
   if (version !== 'v1' || (platform !== 'pc' && platform !== 'android')) throw Error('操作信息无效');
   const saved = { id, class: platform, action, release: build === '-' ? undefined : build } as RejectionLookup;
   if (intentKey(key, saved) !== selected) throw Error('操作信息不完整');
   if (!expectation || expectation.id === id || !unresolved.value) expectation = saved;
  }
 }
 operationKey = selected;
 return storage;
}

function forgetOperation(id: string) {
 const storage = operationStore();
 if (storage.getItem(operationKey) === id) storage.removeItem(operationKey);
}

function rememberOperation(id: string, source?: string, context?: Omit<RejectionLookup, 'id'>) {
 const storage = operationStore();
 const pending = storage.getItem(operationKey);
 if (source ? pending !== source : pending && pending !== id) {
  throw Error('当前管理员的操作记录已变化，请先刷新并核账');
 }
 const prior = expectation?.id === id ? expectation : undefined;
 const next = context ? { id, action: context.action, class: context.class, release: context.release } : prior;
 const firstBuild = prior?.class === 'pc' && prior.action === 'upload' && !prior.release &&
  next?.class === 'pc' && next.action === 'upload' && next.release;
 if (prior && next && !firstBuild && intentKey(operationOwner, prior) !== intentKey(operationOwner, next)) throw Error('操作信息不一致');
 const key = next && operationOwner !== 'vv-release-operation:session' ? intentKey(operationOwner, next) : operationOwner;
 storage.setItem(key, id);
 if (key !== operationKey && pending && storage.getItem(operationKey) === pending) storage.removeItem(operationKey);
 operationKey = key;
 expectation = next;
 operationId.value = id;
 operationError.value = '';
 operation.value = undefined;
}

function recordProgress(id: string, item: ReleaseOperation) {
 if (!item || item.id !== id || !Object.prototype.hasOwnProperty.call(stageLabels, item.stage) ||
     !Number.isSafeInteger(item.elapsedMS) || item.elapsedMS < 0 || !['pc', 'android'].includes(item.class) ||
     (expectation?.id === id && !matchesExpected(item, expectation))) {
  throw Error('受理回执与操作编号不一致');
 }
 // 手输编号只有在服务端确认归属并核对响应后，才能替换当前记录。
 const known = expectation?.id === id ? expectation : undefined;
 const newlyBound = !known && pendingStage(item.stage) && item.action && Number.isSafeInteger(item.createdMS) && item.createdMS > 0;
 // PC 完整包的版本在校验成功后才确定。一经确认，后续拒绝和终态同样必须匹配。
 const firstBuild = item.stage === 'AWAITING_SIGNATURE' && item.class === 'pc' && item.action === 'upload' && item.release && !known?.release;
 if (newlyBound || firstBuild) {
  rememberOperation(id, undefined, { action: item.action, class: item.class, release: item.release || undefined });
 } else if (operationId.value !== id) rememberOperation(id);
 operation.value = item;
 // 核账终态可能在另一个平台显示期间到达。只有匹配本次核账的目录回读才能释放编号。
 androidReadback.value = checking.value && item.class === 'android' && !pendingStage(item.stage) ? { ...item } : undefined;
 if (!unresolved.value) forgetOperation(id);
}

function confirmAndroid(receipt: ReleaseOperation) {
 if (lifetime.signal.aborted || receipt !== androidReadback.value ||
     operationId.value !== receipt.id || operation.value?.stage !== receipt.stage) return;
 try {
  forgetOperation(receipt.id);
  androidReadback.value = undefined;
 } catch (e) {
  operationError.value = homeworkError(e);
 }
}

async function checkOperation() {
 await queryOperation(operationId.value, false);
}

async function queryOperation(id: string, manual: boolean) {
 if (!full.value || !id || checking.value || submitting.value || lifetime.signal.aborted) return;
 const previous = operationId.value;
 checking.value = true;
 operationError.value = '';
 try {
  const checkOwner = () => {
   const pending = operationStore().getItem(operationKey);
   if ((pending && pending !== id) || (unresolved.value && operationId.value !== id)) throw Error('请先核对本人的原操作编号');
  };
  checkOwner();
  const { data } = await getReleaseOperation(id, lifetime.signal);
  if (lifetime.signal.aborted || previous !== operationId.value) return;
  checkOwner();
  recordProgress(id, data);
  if (!unresolved.value || androidReadback.value) await load();
 } catch (e) {
  if (!lifetime.signal.aborted) {
   if (!manual) operation.value = undefined;
   operationError.value = homeworkError(e) + (manual ? '。请核对本人操作编号。' : '。核账失败，请保留原编号，不要再次提交。');
  }
 } finally {
  checking.value = false;
 }
}

async function lookupOperation() {
 if (locked.value) return;
 try {
  const { value } = await ElMessageBox.prompt('填写需核对的本人操作编号', '查询操作结果', {
   inputPattern: /^[a-f0-9]{32}$/, inputErrorMessage: '请输入 32 位小写十六进制编号'
  });
  if (lifetime.signal.aborted || locked.value) return;
  await queryOperation(value, true);
 } catch { /* 取消输入 */ }
}

async function confirmRejection(id: string, hint?: RejectionLookup) {
 if (!hint || hint.id !== id || lifetime.signal.aborted || operationId.value !== id) return false;
 checking.value = true;
 try {
  if (operationStore().getItem(operationKey) !== id) return false;
  rememberOperation(id, undefined, hint);
  const { data } = await getReleaseOperation(id, lifetime.signal);
  if (lifetime.signal.aborted || operationId.value !== id || operationStore().getItem(operationKey) !== id ||
      data?.stage !== 'REJECTED' || !matchesExpected(data, hint)) return false;
  recordProgress(id, data);
  return true;
 } catch (e) {
  if (!lifetime.signal.aborted && operationId.value === id) operationError.value = homeworkError(e) + '。请按原编号核账，勿重复提交。';
  return false;
 } finally {
  checking.value = false;
 }
}

const track: TrackRelease = async (submit, source, expected) => {
 if (!full.value) {
  if (readOnly.value) throw Error('当前仅可读取版本列表');
  return submit();
 }
 if (checking.value || submitting.value || lifetime.signal.aborted || unresolved.value && (operation.value?.stage !== 'AWAITING_SIGNATURE' || source !== operation.value.id)) {
  throw Error('请先核对上次操作');
 }
 const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
 const previous = source ? operation.value : undefined;
 rememberOperation(id, source, expected);
 submitting.value = true;
 let replied = false;
 try {
  const result = await submit(id);
  replied = true;
  if (lifetime.signal.aborted) return result;
  operationStore();
  const data = (result as { data?: ReleaseOperation }).data;
  if (data?.stage) recordProgress(id, data);
  else {
   const status = await getReleaseOperation(id, lifetime.signal);
   if (!lifetime.signal.aborted) {
    operationStore();
    recordProgress(id, status.data);
   }
  }
  if (!lifetime.signal.aborted && (!operation.value || ['UNKNOWN', 'REJECTED'].includes(operation.value.stage))) {
   throw Error('未确认管理操作成功');
  }
  return result;
 } catch (e) {
  // 只有明确停在签发前或本地校验时才恢复原受理件。已送出的请求按原编号核账。
  const failure = e as { vvSubmitted?: boolean; vvLookup?: RejectionLookup };
  if (!replied && failure?.vvSubmitted === false) {
   forgetOperation(id);
   operationId.value = '';
   if (previous) recordProgress(previous.id, previous);
  } else if (!replied && failure?.vvSubmitted === true && await confirmRejection(id, failure.vvLookup)) {
   const message = '已按原编号核实操作被拒绝，请检查候选和正式目录。';
   throw Object.assign(new Error(message), { response: { data: { message } } });
  }
  throw e;
 } finally {
  submitting.value = false;
 }
};
const platform = ref('windows');
defineOptions({ name: 'vvHomeworkReleases' });
const editingNotes=ref<ReleaseEntry>();
const catalog = ref<ReleaseCatalog>({ active: 0, highest: 0, entries: [] });
const distribution = ref<ReleaseDistribution>();
const distributionReadAt = ref(''), catalogStale = ref(false);
const cleanupOpen = ref(false), cleanupRecordsUnavailable = ref(false);
const cleanupRecords = ref<Record<number, ReleaseCleanupRecord>>({});
const page = ref(1);
const pageSize = ref(10);
const pageEntries = computed(() => {
 const start = (page.value - 1) * pageSize.value;
 return catalog.value.entries.slice(start, start + pageSize.value);
});
watch(() => catalog.value.entries.length, total => {
 page.value = Math.min(page.value, Math.max(1, Math.ceil(total / pageSize.value)));
});
const modeLabels: Record<UpdatePolicy['mode'], string> = {
 manual: '手动更新',
 auto_download: '自动下载，手动重启',
 automatic: '自动下载，空闲重启',
 mandatory: '强制更新',
};
const currentModeLabel = computed(() => modeLabels[catalog.value.policy?.mode || 'manual']);
const policy = reactive({ mode: 'manual' as UpdatePolicy['mode'], minimumBuild: 0, effectiveAt: 0 as number | string, reason: '', revision: 0 });
const editingBuild = ref(0);
const policyDialogOpen = ref(false);
const policyError = ref('');
const scheduled = ref(false);
const activePolicyProtocol = computed(() => catalog.value.entries.find(row => row.sequence === catalog.value.active && row.status === 'PUBLISHED')?.policyProtocol);
const policySupported = computed(() => activePolicyProtocol.value === 1 || activePolicyProtocol.value === 2);
const autoDownloadSupported = computed(() => activePolicyProtocol.value === 2);
function applyPolicy() {
 Object.assign(policy, catalog.value.policy || { mode: 'manual', minimumBuild: 0, effectiveAt: 0, reason: '' });
 policy.revision = catalog.value.policyRevision || 0;
 editingBuild.value = catalog.value.active;
 scheduled.value = Number(policy.effectiveAt) > 0;
 policyError.value = '';
}
function openPolicy() {
 if (writeBlocked.value) return;
 applyPolicy();
 policyDialogOpen.value = true;
}
async function reloadPolicy() {
 policyError.value = '';
 if (await load()) applyPolicy();
}
async function savePolicy() {
 if (writeBlocked.value) return;
 const input = { mode: policy.mode, minimumBuild: policy.mode === 'mandatory' ? policy.minimumBuild : 0, effectiveAt: policy.mode === 'mandatory' && scheduled.value ? Number(policy.effectiveAt) : 0, reason: policy.reason.trim(), revision: policy.revision, confirmRelaxation: false };
 if (input.mode === 'mandatory' && (!Number.isSafeInteger(input.minimumBuild) || input.minimumBuild < 1 || input.minimumBuild > editingBuild.value || !input.reason || !Number.isSafeInteger(input.effectiveAt) || scheduled.value && !input.effectiveAt)) { policyError.value = '请填写合法的最低build、生效时间和更新原因。'; return; }
 changing.value = true;
 const relax = input.minimumBuild < (catalog.value.policy?.minimumBuild || 0);
 if (relax || input.mode === 'mandatory') { try { await ElMessageBox.confirm(relax ? '这会降低或取消最低版本限制，旧版可能重新获得作业许可。确认修改？' : `最低允许作业 build 为 ${input.minimumBuild}，${input.effectiveAt ? beijingTime(new Date(input.effectiveAt).toISOString()) + '（北京）生效' : '立即生效'}。低版本的新派发会被拒绝，已有回执仍可结算。确认启用？`, '确认更新策略', { type: 'warning', confirmButtonText: '确认策略', cancelButtonText: '取消' }); } catch { changing.value = false; return; } input.confirmRelaxation = relax; }
 policyError.value = '';
 try {
  if (lifetime.signal.aborted) return;
  await track(id => saveReleasePolicy(input, lifetime.signal, id), undefined, { class: 'pc', action: 'policy' });
  if (!lifetime.signal.aborted) {
   policyDialogOpen.value = false;
   ElMessage.success('更新策略已保存，联网客户端将在轮询后处理');
   await load();
  }
 } catch (e) {
  if (!lifetime.signal.aborted) markUnconfirmed(e);
 } finally {
  changing.value = false;
 }
}
const publicBase = ref(''), maxSize = ref(48 * 1024 * 1024), notes = ref(''), error = ref(''), progress = ref(0);
const loading = ref(false), loaded = ref(false), uploading = ref(false), changing = ref(false), file = ref<File>(), fileInput = ref<HTMLInputElement>();
const statusNames: Record<string, string> = { READY: '已校验', PUBLISHED: '历史发布', WITHDRAWN: '已撤回' };
const writeBlocked = computed(() => locked.value || !loaded.value || catalogStale.value || loading.value || uploading.value || changing.value);
const hangzhou = computed(() => publicBase.value === 'https://ads-api.xrc666.com/api/v1/homework/updates');
function protectedActive(row: Pick<ReleaseEntry, 'sequence'>) {
 return hangzhou.value && row.sequence === catalog.value.active;
}
// 写请求可能已在服务端完成。必须先读取最新目录，再决定是否重试。
function markUnconfirmed(e: unknown) {
 catalogStale.value = true;
 error.value = homeworkError(e) + '。当前显示上次读取的记录，请重新加载并核对结果后再操作。';
}
const lifetime = new AbortController(); let generation = 0, loader: AbortController | undefined;
async function load() {
 const own = ++generation;
 loader?.abort();
 loader = new AbortController();
 loading.value = true;
 error.value = '';
 try {
  const r = await getReleases(loader.signal);
  if (own !== generation || lifetime.signal.aborted) return false;
  managementMode.value = r.data.managementMode;
  if (full.value) {
   const saved = operationStore().getItem(operationKey);
   if (saved && !unresolved.value) {
    operationId.value = saved;
    operation.value = undefined;
   }
  }
  catalog.value = r.data.catalog;
  distribution.value = r.data.distribution;
  distributionReadAt.value = new Date().toISOString();
  catalogStale.value = false;
  cleanupRecords.value = r.data.cleanupRecords ?? {};
  cleanupRecordsUnavailable.value = Boolean(r.data.cleanupRecordsUnavailable);
  publicBase.value = r.data.publicBase;
  maxSize.value = r.data.maxUploadBytes;
  loaded.value = true;
  return true;
 } catch (e) {
  if (own === generation && !lifetime.signal.aborted) {
   error.value = homeworkError(e) + (loaded.value ? '。当前显示上次读取的记录，请刷新成功后再操作。' : '');
   catalogStale.value = true;
  }
  return false;
 } finally {
  if (own === generation) loading.value = false;
 }
}
function choose(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0]; if (file.value && (!file.value.name.toLowerCase().endsWith('.zip') || file.value.size > maxSize.value)) { error.value = '请选择不超过48 MiB的完整ZIP包。'; file.value = undefined; if (fileInput.value) fileInput.value.value = ''; } }
async function upload() {
 const archive = file.value;
 if (!archive || writeBlocked.value) return;
 if (!archive.size) { error.value = '不能上传空文件'; return; }
 if (!notes.value.trim() || new TextEncoder().encode(notes.value).length > 16000) {
  error.value = '更新说明不能为空且不能超过 16000 字节';
  return;
 }
 uploading.value = true;
 progress.value = 0;
 error.value = '';
 try {
  await track(id => uploadRelease(archive, notes.value, lifetime.signal, (n, total) => {
   progress.value = Math.min(100, Math.floor(n * 100 / total));
  }, id), undefined, { class: 'pc', action: 'upload' });
  if (lifetime.signal.aborted) return;
  ElMessage.success(full.value ? '已校验，待提交正式签发' : '已校验并签名，点击发布后生效');
  file.value = undefined;
  if (fileInput.value) fileInput.value.value = '';
  notes.value = '';
  await load();
 } catch (e) {
  if (!lifetime.signal.aborted) markUnconfirmed(e);
 } finally {
  uploading.value = false;
 }
}
async function change(action: 'publish' | 'withdraw', row: Pick<ReleaseEntry, 'sequence'>, source?: string) {
 if (source) {
  if (action !== 'publish' || !full.value || operation.value?.id !== source || operation.value.stage !== 'AWAITING_SIGNATURE' ||
    operation.value.release !== String(row.sequence) || !loaded.value || catalogStale.value || changing.value || checking.value || loading.value) return;
 } else if (writeBlocked.value || (action === 'withdraw' && protectedActive(row))) return;
 changing.value = true;
 const publish = action === 'publish';
 try {
  try {
   await ElMessageBox.confirm(publish ? `提交 build ${row.sequence} 正式发布？仅在签发、交付及正式审批通过后生效。` : `撤回 build ${row.sequence}？已安装版本不会自动降级，仍被依赖的版本禁止撤回。`,
    publish ? '确认发布版本' : '确认撤回版本', { type: 'warning', confirmButtonText: publish ? '发布' : '撤回', cancelButtonText: '取消' });
  } catch { return; }
  if (lifetime.signal.aborted) return;
  error.value = '';
  await track(id => changeRelease(action, row.sequence, lifetime.signal, id, source), source, { class: 'pc', action, release: String(row.sequence) });
  if (!lifetime.signal.aborted) {
   ElMessage.success(publish ? full.value ? '发布已登记，待正式审批' : '版本已发布' : '版本已撤回');
   await load();
  }
 } catch (e) {
  if (!lifetime.signal.aborted) markUnconfirmed(e);
 } finally {
  changing.value = false;
 }
}
onMounted(load); onBeforeUnmount(() => { ++generation; loader?.abort(); lifetime.abort(); });
</script>
<style scoped>
.operation-panel{border:1px solid var(--el-border-color);padding:16px;margin:0 0 14px;border-radius:8px;overflow-wrap:anywhere;line-height:1.9}.policy-panel{max-width:900px;margin:20px 0;padding:18px;border:1px solid var(--el-border-color);border-radius:8px}.policy-editor{margin-top:16px}.heading,.summary{display:flex;align-items:center;gap:20px}.heading{justify-content:space-between}.summary{margin:20px 0;flex-wrap:wrap}.upload-form{max-width:760px;margin:24px 0}.hint{color:var(--el-text-color-secondary);font-size:13px}.error{color:var(--el-color-danger)}
.policy-revision{margin-right:12px}
.row-policy{display:flex;align-items:center;gap:8px}
.release-pagination{justify-content:flex-end;flex-wrap:wrap;margin-top:16px}
</style>
