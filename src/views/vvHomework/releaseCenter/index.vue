<template>
 <section class="release-center" aria-label="版本发布中心">
  <header class="line">
   <div class="title">
    <svg viewBox="0 0 32 32" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
     <path d="m16 3 13 7-13 7L3 10l13-7ZM3 16l13 7 13-7M3 22l13 7 13-7" />
    </svg>
    <h2>版本发布中心</h2>
   </div>
   <el-radio-group :model-value="scope" aria-label="平台与渠道" :disabled="sending" @change="value => switchScope(String(value))">
    <el-radio-button value="windows:stable">Windows</el-radio-button>
    <el-radio-button value="android:manual">Android 网页下载</el-radio-button>
    <el-radio-button value="android:stable">Android 自动更新</el-radio-button>
   </el-radio-group>
   <el-button :loading="loading" :disabled="sending" @click="refresh">{{ pending ? '核对原操作' : '刷新' }}</el-button>
  </header>
  <el-empty v-if="disabled && !loading" description="当前渠道尚未启用版本发布中心" />
  <p v-if="!snapshot && loading" role="status">正在读取发布渠道…</p>
  <el-alert v-if="error" :title="error" type="error" :closable="false" />
  <p v-if="pending" class="muted">待核对的{{ pending.startsWith('taskId:') ? '任务号' : '请求号' }} {{ pending.split(':')[1] }}</p>
  <template v-if="snapshot">
   <p v-if="stale" role="alert">当前状态待核实，以下为 {{ formattedTime(lastRead) }}（北京）最后一次成功读取的数据，刷新成功前暂停操作。</p>
   <article class="summary" aria-label="当前渠道概览">
    <div>
     <span class="pointer">当前正式版</span>
     <strong class="pair primary">{{ current ? numberPair(current) : snapshot.currentBuild ? '未能核实当前版本' : '暂无正式版' }}</strong>
     <el-button v-if="current" link type="primary" @click="copy(current)">复制版本信息</el-button>
    </div>
    <div>
     <span>有效在线</span><strong>{{ snapshot.statsAvailable ? snapshot.online + ' 人' : '统计暂不可用' }}</strong>
     <small>刷新于 {{ formattedTime(snapshot.updatedAt) }}</small>
    </div>
    <div><span>最新版占比</span><strong>{{ coverage }}</strong></div>
    <div><span>更新策略</span><strong>{{ modes[snapshot.policy.mode] || '未提供' }}</strong>
     <el-button link type="primary" @click="section='policy'">查看策略</el-button>
    </div>
   </article>
   <article v-if="task" class="panel" aria-live="polite">
    <div class="line">
     <h3>当前任务</h3>
     <el-tag :type="task.status === 'COMPLETED' ? 'success' : task.status === 'FAILED' ? 'danger' : 'info'">{{ taskLabel }}</el-tag>
     <span>{{ actions[task.action] || task.action }} · {{ task.stage }} · 已用 {{ duration(task.elapsedMs) }}</span>
     <el-button link type="primary" @click="section='task'">核对本任务</el-button>
    </div>
    <p>{{ numberPair(task) }} <el-button v-if="task.build" link type="primary" @click="copy(task)">复制版本信息</el-button></p>
    <p class="muted">任务号 {{ task.id }} · {{ formattedTime(task.startedAt) }} 开始</p>
    <p v-if="task.kind">发布类型　{{ task.kind }} · {{ scrub(task.scope) }}</p>
    <p v-if="task.action === 'publish' && pc">用户需升级 PC 客户端。当前策略为{{ modes[snapshot.policy.mode] || '未提供' }}。</p>
    <p v-if="task.reason">{{ scrub(task.reason) }}</p>
    <p v-if="task.steps?.length">本批必做　{{ task.steps.join('、') }}</p>
    <details v-if="task.excluded?.length || task.evidenceId">
     <summary>查看裁剪依据与复用证据</summary>
     <p v-for="step in task.excluded" :key="step">不适用　{{ scrub(step) }}</p>
     <p v-if="task.evidenceId">证据编号 {{ scrub(task.evidenceId) }}</p>
    </details>
   </article>
   <article v-if="pc && can('publish')" class="panel">
    <h3>OSS 只读预检</h3>
    <div class="line">
     <el-input v-model.trim="preparationId" aria-label="准备候选编号" placeholder="32 位准备候选编号" maxlength="32" :disabled="sending" style="max-width: 350px" />
     <el-button :loading="checkingOSS" :disabled="blocked || !idPattern.test(preparationId)" @click="inspectOSS">核对制品</el-button>
    </div>
    <p v-if="ossError" role="alert">{{ ossError }}</p>
    <details v-if="ossReport">
     <summary>构建 {{ ossReport.Build }} · {{ ossReport.Passed ? '全部匹配' : '未通过' }} · {{ ossReport.Objects.length }} 件 · {{ formattedTime(ossReport.CheckedAt) }}</summary>
     <p v-for="file in ossReport.Objects" :key="file.Key" class="hash">{{ ossLabels[file.Status] }} · {{ file.Key }} · {{ size(file.Size) }}</p>
    </details>
   </article>
   <article v-if="can('publish')" class="panel candidates">
    <h3>Windows 正式发布</h3>
    <p v-if="!snapshot.candidates.length" class="muted">暂无已核准的候选。</p>
    <div v-for="row in snapshot.candidates" :key="row.id" class="line candidate">
     <div>
      <strong>{{ row.kind }} · {{ scrub(row.summary) }}</strong>
      <p>{{ row.build ? '已验证原包' : 'Git 候选' }}　{{ numberPair(row) }}</p>
      <small>候选 {{ row.id }} · 提交范围 {{ scrub(row.scope) }}</small>
     </div>
     <el-button type="primary" :disabled="blocked || !row.scope" @click="publish(row)">发布正式版</el-button>
    </div>
    <p v-if="snapshot.candidates.length" class="muted">普通发布沿用当前策略，不提高最低版本。</p>
   </article>
   <p v-else-if="!pc" class="muted">当前仅查看 Android 对应渠道的版本及下载资格。Android 发布沿用独立流程。</p>
   <p v-else class="muted">当前账号尚未开放 Windows 正式发布。</p>
   <article class="panel">
    <el-tabs v-model="section">
     <el-tab-pane label="版本列表" name="versions" />
     <el-tab-pane label="任务核账" name="task" />
     <el-tab-pane v-if="pc" label="升级兼容" name="compatibility" />
     <el-tab-pane label="云端交付" name="delivery" />
     <el-tab-pane label="发布日志" name="logs" />
     <el-tab-pane label="更新策略" name="policy" />
    </el-tabs>
    <div v-if="section === 'versions' || section === 'logs'" class="filters">
     <el-input v-model="filter.keyword" clearable placeholder="版本号或完整构建号" aria-label="版本号或完整构建号" />
     <template v-if="section === 'logs'">
      <el-input v-model="filter.actor" clearable placeholder="操作人编号" aria-label="操作人编号" />
      <el-select v-model="filter.status" clearable placeholder="全部结果" aria-label="日志结果">
       <el-option v-for="value in new Set(snapshot.logs.map(log => log.status))" :key="value" :value="value" :label="statusLabels[value] || value" />
      </el-select>
      <el-date-picker v-model="filter.range" type="datetimerange" value-format="x" start-placeholder="起始时间" end-placeholder="结束时间" />
     </template>
    </div>
    <template v-if="section === 'versions'">
     <el-table :data="versions.slice((page-1)*pageSize, page*pageSize)" row-key="build" empty-text="没有匹配的版本">
      <el-table-column label="版本号 / 构建号" min-width="215">
       <template #default="{ row }">
        <strong class="pair">{{ numberPair(row) }}</strong>
        <el-button link type="primary" @click="copy(row)">复制</el-button>
        <el-button link type="primary" @click="details=row.build">详情</el-button>
       </template>
      </el-table-column>
      <el-table-column label="状态" width="125">
       <template #default="{ row }">
        <el-tag :type="row.build === snapshot.currentBuild ? 'success' : 'info'">{{ row.status === 'DISABLED' ? '已禁用' :
         row.status === 'PENDING' ? '待发布' : row.build === snapshot.currentBuild ? '当前正式版' : '历史版本' }}</el-tag>
       </template>
      </el-table-column>
      <el-table-column label="在线 / VV 和 IM 就绪 / 作业" min-width="192">
       <template #default="{ row }">
        <el-button v-if="snapshot.statsAvailable" link type="primary" :aria-label="'查看构建 ' + row.build + ' 统计'" @click="details=row.build">
         {{ row.online }} / {{ row.ready }} / {{ row.jobs }}
        </el-button>
        <span v-else>统计暂不可用</span>
       </template>
      </el-table-column>
      <el-table-column label="包大小 / 发布时间（北京）" min-width="184">
       <template #default="{ row }">{{ size(row.size) }} · {{ row.actor ? '操作人 #' + row.actor : '—' }}<div>{{ formattedTime(row.publishedAt) }}</div></template>
      </el-table-column>
      <el-table-column v-if="can('download') || can('notes') || can('rollback') || can('disable')" label="操作" min-width="235">
       <template #default="{ row }">
        <el-button v-if="can('download')" link type="primary" :disabled="unavailable || !row.downloadable || row.status === 'DISABLED'" @click="download(row)">
         {{ pc ? '下载 EXE' : '下载 APK' }}
        </el-button>
        <template v-if="pc && row.status !== 'DISABLED'">
         <el-button v-if="can('notes')" link type="primary" :disabled="blocked" @click="edit('notes', row)">编辑说明</el-button>
         <template v-if="historical(row)">
          <el-button v-if="can('rollback')" link :disabled="blocked || !row.recoverable || !snapshot.statsAvailable || !current" @click="rollback(row)">回退</el-button>
          <el-button v-if="can('disable')" link type="danger" :disabled="blocked || !snapshot.statsAvailable" @click="edit('disable', row)">禁用</el-button>
         </template>
        </template>
        <small v-if="can('download') && (!row.downloadable || row.status === 'DISABLED')">当前构建不可下载，请核对原件、状态和权限。</small>
       </template>
      </el-table-column>
     </el-table>
     <el-pagination v-if="versions.length > pageSize" v-model:current-page="page" :page-size="pageSize" :total="versions.length" layout="total, prev, pager, next" />
     <p v-if="can('disable')" class="muted">禁用当前正式版前，请先切换到可用的替代版。</p>
     <p v-if="can('rollback')" class="muted">仅原件完整且通过恢复验证的历史版可回退。</p>
    </template>
    <template v-else-if="section === 'task'">
     <el-empty v-if="!task" description="当前渠道暂无任务记录" />
     <template v-else>
      <div class="line">
       <h3>{{ actions[task.action] || task.action }} · {{ taskLabel }}</h3>
       <span class="muted">{{ taskEvents.length }} 条记录 · 任务号 {{ task.id }}</span>
      </div>
      <p v-if="task.status === 'UNKNOWN'" role="alert">结果尚未核实，请刷新原任务。核实前请勿再次发起。</p>
      <p v-else-if="task.status === 'ROLLED_BACK'">已回退，请核对当前正式版及其升级路径。</p>
      <p v-else-if="task.status === 'SWITCHED'">版本已切换，仍需等待验收结果。</p>
      <el-table :data="taskEvents.slice((eventPage-1)*pageSize, eventPage*pageSize)" empty-text="本次返回的日志中暂无该任务记录">
       <el-table-column label="时间（北京）" min-width="178">
        <template #default="{ row }">{{ formattedTime(row.at) }}</template>
       </el-table-column>
       <el-table-column prop="stage" label="阶段" min-width="130" />
       <el-table-column label="本次耗时" min-width="120">
        <template #default="{ row }">{{ duration(row.durationMs) }}</template>
       </el-table-column>
       <el-table-column label="结果与说明" min-width="235">
        <template #default="{ row }">{{ resultLabel(row) }}<small>{{ scrub(row.detail) }}</small></template>
       </el-table-column>
      </el-table>
      <el-pagination v-if="taskEvents.length > pageSize" v-model:current-page="eventPage" :page-size="pageSize" :total="taskEvents.length" layout="total, prev, pager, next" />
     </template>
    </template>
    <template v-else-if="section === 'compatibility' && pc">
     <div class="line">
      <h3>直升至 {{ current ? numberPair(current) : '待核实的正式版' }}</h3>
      <span class="muted">已登记 {{ upgradePaths.length }} 条增量路径</span>
     </div>
     <p class="muted">仅列出正式版关联的增量文件。回退资格由发布中心判定，实机升级结果以验收回执为准。</p>
     <el-table :data="upgradePaths.slice((pathPage-1)*pageSize, pathPage*pageSize)" empty-text="暂无已登记的直升路径">
      <el-table-column label="起始版本" min-width="250">
       <template #default="{ row }">{{ row.source ? numberPair(row.source) : '构建号 ' + row.baseBuild }}</template>
      </el-table-column>
      <el-table-column label="目标构建号" prop="target" min-width="175" />
      <el-table-column label="增量大小" min-width="125">
       <template #default="{ row }">{{ size(row.size) }}</template>
      </el-table-column>
      <el-table-column label="起始版本的回退资格" min-width="185">
       <template #default="{ row }">{{ row.source?.recoverable === true ? '可申请回退' : row.source?.recoverable === false ? '不可回退' : '未确认' }}</template>
      </el-table-column>
     </el-table>
     <el-pagination v-if="upgradePaths.length > pageSize" v-model:current-page="pathPage" :page-size="pageSize" :total="upgradePaths.length" layout="total, prev, pager, next" />
    </template>
    <template v-else-if="section === 'delivery'">
     <div class="line">
      <h3>{{ current ? numberPair(current) : '当前正式版待核实' }}</h3>
      <span class="muted">已登记 {{ deliveryFiles.length }} 个文件</span>
     </div>
     <p class="muted">此处展示发布中心已核验的文件记录。当前云端可用性及下载授权须另行核验。</p>
     <el-table :data="deliveryFiles.slice((filePage-1)*pageSize, filePage*pageSize)" empty-text="暂无已核验的文件记录">
      <el-table-column label="制品" min-width="120">
       <template #default="{ row }">{{ fileLabels[row.fileType] || scrub(row.fileType) }}</template>
      </el-table-column>
      <el-table-column label="起始构建号" min-width="175">
       <template #default="{ row }">{{ row.baseBuild || '—' }}</template>
      </el-table-column>
      <el-table-column label="大小" min-width="120">
       <template #default="{ row }">{{ size(row.size) }}</template>
      </el-table-column>
      <el-table-column label="SHA-256" min-width="290">
       <template #default="{ row }"><span class="hash">{{ row.sha256 }}</span></template>
      </el-table-column>
     </el-table>
     <el-pagination v-if="deliveryFiles.length > pageSize" v-model:current-page="filePage" :page-size="pageSize" :total="deliveryFiles.length" layout="total, prev, pager, next" />
    </template>
    <template v-else-if="section === 'logs'">
     <el-table :data="logs.slice((logPage-1)*pageSize, logPage*pageSize)" empty-text="暂无匹配日志">
      <el-table-column label="时间（北京） / 操作人" min-width="175">
       <template #default="{ row }">{{ formattedTime(row.at) }}<div>操作人 #{{ row.actor }}</div></template>
      </el-table-column>
      <el-table-column label="版本 / 任务" min-width="215">
       <template #default="{ row }">{{ numberPair(findVersion(row.build) || row) }}<small>{{ row.taskId }}</small></template>
      </el-table-column>
      <el-table-column label="操作 / 阶段" min-width="175">
       <template #default="{ row }">{{ actions[row.action] || row.action }} · {{ row.stage }}<div>{{ duration(row.durationMs) }}</div></template>
      </el-table-column>
      <el-table-column label="结果与审计" min-width="240">
       <template #default="{ row }">{{ resultLabel(row) }}<div>{{ scrub(row.detail) }}</div></template>
      </el-table-column>
     </el-table>
     <el-pagination v-if="logs.length > pageSize" v-model:current-page="logPage" :page-size="pageSize" :total="logs.length" layout="total, prev, pager, next" />
    </template>
    <template v-else>
     <h3>{{ modes[snapshot.policy.mode] || '未提供' }} · 修订 {{ snapshot.revision }}</h3>
     <p>当前目标　{{ current ? numberPair(current) : '—' }}</p>
     <p v-if="snapshot.policy.minimumBuild">最低构建号 {{ snapshot.policy.minimumBuild }} · {{ snapshot.policy.effectiveAt ? formattedTime(snapshot.policy.effectiveAt) + '（北京）生效' : '立即生效' }}</p>
     <p>{{ snapshot.policy.reason || '暂无策略说明' }}</p>
     <el-button v-if="can('policy') && current" type="primary" :disabled="blocked || !snapshot.statsAvailable" @click="edit('policy', current)">调整更新策略</el-button>
     <p v-if="can('policy') && !snapshot.statsAvailable" class="muted">暂时无法核实影响范围，恢复统计后可调整更新策略。</p>
    </template>
   </article>
  </template>

  <el-drawer :model-value="!!selectedVersion" title="构建详情" size="min(510px, 95%)" @close="details=0">
   <template v-if="selectedVersion">
    <h3>{{ numberPair(selectedVersion) }}</h3>
    <p>Git 提交　{{ scrub(selectedVersion.scope) }}</p>
    <p>{{ impact(selectedVersion) }}</p>
    <p>更新说明</p><p class="notes">{{ selectedVersion.notes || '暂无说明' }}</p>
    <p>可恢复性　{{ selectedVersion.recoverable ? '已验证' : '未确认' }}</p>
    <details>
     <summary>文件清单及 SHA-256</summary>
     <p class="hash">{{ selectedVersion.sha256 }}</p>
     <p v-for="file in selectedVersion.files" :key="file.fileType + '-' + file.baseBuild" class="hash">
      {{ file.fileType }} · {{ file.baseBuild ? '基线 ' + file.baseBuild + ' · ' : '' }}{{ size(file.size) }}<br>{{ file.sha256 }}
     </p>
    </details>
   </template>
  </el-drawer>

  <el-dialog :model-value="!!form.action" :title="actions[form.action]" width="min(560px, 94%)" :close-on-click-modal="false"
   :show-close="!sending" :close-on-press-escape="!sending" @close="form.action=''">
   <template v-if="editing && snapshot">
    <p>{{ numberPair(editing) }} · 策略修订 {{ form.revision }}</p>
    <p v-if="form.action === 'disable'">{{ impact(editing) }}</p>
    <el-form label-position="top" :disabled="blocked" @submit.prevent>
     <el-form-item v-if="form.action === 'notes'" label="更新说明">
      <el-input v-model="form.notes" type="textarea" :rows="7" maxlength="3000" show-word-limit />
     </el-form-item>
     <el-form-item v-else-if="form.action === 'disable'" label="禁用原因">
      <el-input v-model="form.reason" type="textarea" :rows="3" maxlength="500" />
     </el-form-item>
     <template v-else-if="form.action === 'policy'">
      <el-form-item label="更新方式">
       <el-select v-model="form.policy.mode">
        <el-option v-for="(label, mode) in modes" :key="mode" :value="mode" :label="label"
         :disabled="(mode === 'mandatory' && snapshot?.mandatoryBlocked) || (mode !== 'manual' && editing.protocol !== undefined && editing.protocol < (mode === 'auto_download' ? 2 : 1))" />
       </el-select>
      </el-form-item>
      <template v-if="form.policy.mode === 'mandatory'">
       <el-form-item label="最低允许版本">
        <el-select v-model="form.policy.minimumBuild">
         <el-option v-for="row in snapshot.versions.filter(item => item.status === 'PUBLISHED' && item.build <= form.build)" :key="row.build" :value="row.build" :label="numberPair(row)" />
        </el-select>
       </el-form-item>
       <el-form-item label="生效时间（本机时区）">
        <el-date-picker v-model="form.policy.effectiveAt" type="datetime" value-format="x" placeholder="留空立即生效" />
       </el-form-item>
      </template>
      <el-form-item label="用户提示">
       <el-input v-model="form.policy.reason" type="textarea" :rows="3" maxlength="500" />
      </el-form-item>
     </template>
    </el-form>
    <p v-if="form.error || error" role="alert">{{ form.error || error }}</p>
   </template>
   <template #footer>
    <el-button :disabled="sending" @click="form.action=''">取消</el-button>
    <el-button type="primary" :loading="sending" :disabled="blocked || !editing" @click="save">{{ form.action === 'notes' ? '保存说明' : '核对影响' }}</el-button>
   </template>
  </el-dialog>
 </section>
</template>

<script setup lang="ts">
import { computed, ref, reactive, onMounted, onActivated, onDeactivated, onBeforeUnmount, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { auth } from '/@/utils/authFunction';
import { Session } from '/@/utils/storage';
import { beijingTime } from '/@/api/vvHomework';
import type { UpdatePolicy } from '/@/api/vvHomework/releases';
import {
 readCenter, sendCenter, checkPreparationOSS, readPreparationOSS, type OSSReport, type Candidate, type CenterAction, type CenterScope, type CenterSnapshot, type CenterVersion
} from '/@/api/vvHomework/releaseCenter';

defineOptions({ name: 'vvHomeworkReleaseCenter' });
const disabled = ref(false);
const scopes: Record<string, CenterScope> = {
 'windows:stable': { platform: 'windows', channel: 'stable' },
 'android:manual': { platform: 'android', channel: 'manual' },
 'android:stable': { platform: 'android', channel: 'stable' }
};
const modes: Record<UpdatePolicy['mode'], string> = {
 manual: '手动更新', auto_download: '自动下载', automatic: '空闲更新', mandatory: '强制更新'
};
const statusLabels: Record<string, string> = {
 ACCEPTED: '已受理', RUNNING: '执行中', SWITCHED: '已切换，待核验', COMPLETED: '发布完成',
 UNKNOWN: '待核账', FAILED: '执行失败', ROLLED_BACK: '已回退', RECOVERING: '回退复验中', ISSUED: '链接已签发，下载待确认'
};
const actions: Record<string, string> = {
 publish: '发布正式版', rollback: '回退', disable: '禁用', policy: '更新策略', notes: '编辑说明', download: '下载安装包'
};
const scope = ref('windows:stable');
const pc = computed(() => scope.value === 'windows:stable');
const snapshot = ref<CenterSnapshot>();
const lastRead = ref(0);
const current = computed(() => snapshot.value?.versions.find(row => row.build === snapshot.value?.currentBuild));
const task = computed(() => snapshot.value?.task);
function resultLabel(t: { action: string; status: string }) {
 if (t.status === 'COMPLETED' && t.action !== 'publish') return (actions[t.action] || '操作') + '已完成';
 return statusLabels[t.status] || '待核账';
}
const taskLabel = computed(() => task.value ? resultLabel(task.value) : '');
const running = computed(() => !!task.value && !['COMPLETED', 'FAILED', 'ROLLED_BACK'].includes(task.value.status));
const coverage = computed(() => {
 const data = snapshot.value;
 if (!data?.statsAvailable) return '统计暂不可用';
 if (data.online === 0) return '暂无在线用户';
 if (!current.value || data.online < current.value.online) return '统计暂不可用';
 return (100 * current.value.online / data.online).toFixed(2) + '%';
});
const loading = ref(false), sending = ref(false), stale = ref(false), error = ref(''), pending = ref('');
const manage = computed(() => auth('api/v1/system/vvHomework/release/publish'));
function can(action: CenterAction['action']) {
 return manage.value && !!snapshot.value && (pc.value || action === 'download') &&
  Object.hasOwn(actions, action) && !snapshot.value.blockedActions?.includes(action);
}
const unavailable = computed(() => !manage.value || !snapshot.value || loading.value || sending.value || stale.value);
const blocked = computed(() => unavailable.value || !pc.value || !!pending.value || running.value);
const details = ref(0);
const selectedVersion = computed(() => snapshot.value?.versions.find(item => item.build === details.value));
const section = ref('versions');
const eventPage = ref(1), pathPage = ref(1), filePage = ref(1);
const fileLabels: Record<string, string> = { package: '完整包', installer: '安装包', delta: '增量包' };
// 同一构建可以有多次发布、回退或管理操作，任务视图只接受原任务号。
const taskEvents = computed(() => {
 const id = task.value?.id;
 if (!id || !snapshot.value) return [];
 return snapshot.value.logs.filter(row => row.taskId === id).sort((a, b) => a.at - b.at);
});
const deliveryFiles = computed(() => current.value?.files ?? []);
const upgradePaths = computed(() => {
 const target = current.value?.build;
 if (!pc.value || !target || !snapshot.value) return [];
 const sources = new Map(snapshot.value.versions.map(row => [row.build, row]));
 return deliveryFiles.value.filter(file => file.fileType === 'delta' && file.baseBuild > 0)
  .map(file => ({ ...file, target, source: sources.get(file.baseBuild) }))
  .sort((a, b) => b.baseBuild - a.baseBuild);
});
watch(() => task.value?.id, () => { eventPage.value = 1; });
watch(() => current.value?.build, () => { pathPage.value = filePage.value = 1; });
watch(() => taskEvents.value.length, count => { eventPage.value = Math.min(eventPage.value, Math.max(1, Math.ceil(count / pageSize))); });
const filter = reactive({ keyword: '', actor: '', range: null as number[] | null, status: '' });
const page = ref(1), logPage = ref(1), pageSize = 10;
const numberPair = (row: { displayVersion: string; version?: string; build: number }) => {
 const value = row.displayVersion || row.version;
 return (value ? 'V' + value.replace(/^v/i, '') : '版本待分配') + ' · 构建号 ' + (row.build || '待分配');
};
const formattedTime = (value: number) => value ? beijingTime(new Date(value).toISOString()) : '—';
const duration = (value: number) => Number.isFinite(value) ? (value / 1000).toFixed(3) + ' 秒' : '—';
const size = (bytes: number) => bytes ? (bytes / 1048576).toFixed(2) + ' MiB' : '—';
function matches(build: number, version: string) {
 const term = filter.keyword.trim();
 return !term || term === String(build) || term.replace(/^v/i, '') === version?.replace(/^v/i, '');
}
const versions = computed(() => snapshot.value?.versions.filter(row => matches(row.build, row.displayVersion || row.version)) ?? []);
const logs = computed(() => snapshot.value?.logs.filter(log => {
 const row = snapshot.value?.versions.find(item => item.build === log.build);
 return matches(log.build, log.displayVersion || row?.displayVersion || row?.version || '') &&
  (!filter.actor.trim() || String(log.actor) === filter.actor.trim()) && (!filter.status || log.status === filter.status) &&
  (!filter.range || log.at >= filter.range[0] && log.at <= filter.range[1]);
}) ?? []);
watch(filter, () => { page.value = logPage.value = 1; });
function scrub(text?: string) {
 if (!text) return '—';
 if (/https?:\/\/|bearer\s|authorization|cookie|token|secret|password|signature=|-----BEGIN|凭据|私钥/i.test(text)) return '含敏感信息，已隐藏';
 return text;
}
async function copy(row: CenterVersion | Candidate | NonNullable<CenterSnapshot['task']>) {
 try {
  await navigator.clipboard.writeText(numberPair(row));
  ElMessage.success('已复制版本号和构建号');
 } catch {
  ElMessage.error('无法写入剪贴板，请直接选择编号复制');
 }
}

const owner = Session.get('userInfo')?.id;
const sameUser = () => Number.isSafeInteger(owner) && owner > 0 && Session.get('userInfo')?.id === owner && !!Session.get('token');
function clearDenied(failure: unknown) {
 const reason = failure as { response?: { status?: number; data?: { code?: number } }; message?: string; vvLoginExpired?: boolean };
 const refused = [reason?.response?.status, reason?.response?.data?.code].some(code => code === 401 || code === 403);
 // 首次业务 401 可能由全局重新登录提示消费，调用端没有可读取的响应。
 if (sameUser() && !refused && !reason?.vvLoginExpired && !(failure instanceof TypeError) &&
  !/未登录|登录状态已过期|权限已失效|无此发布权限|无权访问|权限不足|没有权限/.test(reason?.message || '')) return false;
 snapshot.value = undefined;
 details.value = lastRead.value = 0;
 stale.value = true;
 resetForm();
 error.value = '登录或权限已失效，请重新核实身份。';
 return true;
}
const key = () => 'vv-release-center:' + owner + ':' + scope.value;
const idPattern = /^[a-f0-9]{32}$/;
const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
let reader: AbortController | undefined, submission: AbortController | undefined, timer: ReturnType<typeof setTimeout> | undefined;
let inactive = false;

// 只保留本人、本平台渠道的原号。网络中断后只查原请求，直到服务端返回确切的任务号及终态。
function remember(expected: string, next: string) {
 if (!sameUser() || (localStorage.getItem(key()) || '') !== expected) throw Error('操作已变化');
 if (next) localStorage.setItem(key(), next);
 else localStorage.removeItem(key());
 pending.value = next;
}
async function refresh() {
 if (inactive || sending.value) return;
 clearTimeout(timer);
 reader?.abort();
 const controller = reader = new AbortController();
 const scopeQuery = scopes[scope.value];
 loading.value = true;
 error.value = '';
 try {
  if (!sameUser()) throw Error();
  const saved = pending.value = localStorage.getItem(key()) || '';
  if (saved && !/^(requestId|taskId):[a-f0-9]{32}$/.test(saved)) throw Error();
  const [field, id] = saved.split(':');
  const response = await readCenter({ ...scopeQuery, ...(saved ? { [field]: id } : {}) }, controller.signal);
  if (controller.signal.aborted) return;
  if (!sameUser() || saved !== (localStorage.getItem(key()) || '')) throw Error();
  disabled.value = response?.enabled === false;
  if (disabled.value) {
   snapshot.value = undefined;
   lastRead.value = 0;
   form.action = '';
   details.value = 0;
   return;
  }
  if (response?.enabled !== true || response.platform !== scopeQuery.platform || response.channel !== scopeQuery.channel ||
   !Number.isSafeInteger(response.revision) || !response.policy) throw Error();
  const result = response.task;
  if (saved) {
   if (!result || !idPattern.test(result.id) || field === 'taskId' && result.id !== id) throw Error();
   remember(saved, ['COMPLETED', 'FAILED', 'ROLLED_BACK'].includes(result.status) ? '' : 'taskId:' + result.id);
  }
  snapshot.value = { ...response, versions: response.versions ?? [], candidates: response.candidates ?? [], logs: response.logs ?? [] };
  lastRead.value = Date.now();
  stale.value = false;
  page.value = Math.min(page.value, Math.max(1, Math.ceil(versions.value.length / pageSize)));
  logPage.value = Math.min(logPage.value, Math.max(1, Math.ceil(logs.value.length / pageSize)));
  // 任务由后台继续执行。轮询只读实际阶段，切换平台、离开页面或读取失败后停止。
  schedule();
 } catch (failure) {
  if (controller.signal.aborted) return;
  stale.value = true;
  disabled.value = false;
  const status = (failure as { response?: { status?: number } })?.response?.status;
  if (clearDenied(failure)) return;
  const reason = status === 503 ? '发布库暂不可用或发行服务未就绪。' : '版本中心读取失败，请检查登录、权限和连接后刷新。';
  error.value = reason + (pending.value ? '尚未核实原操作，请按原号刷新，勿重复提交。' : '');
 } finally {
  if (reader === controller) loading.value = false;
 }
}
function schedule() {
 clearTimeout(timer);
 if (!inactive && !stale.value && running.value && task.value?.status !== 'UNKNOWN') timer = setTimeout(refresh, 4000);
}
async function switchScope(value: string) {
 if (!Object.hasOwn(scopes, value) || scope.value === value || sending.value) return;
 scope.value = value;
 lastRead.value = 0;
 disabled.value = false;
 snapshot.value = undefined;
 details.value = 0;
 pending.value = '';
 section.value = 'versions';
 form.action = '';
 Object.assign(filter, { keyword: '', actor: '', status: '', range: null });
 page.value = logPage.value = eventPage.value = pathPage.value = filePage.value = 1;
 await refresh();
}
const preparationId = ref('');
const checkingOSS = ref(false);
const ossReport = ref<OSSReport>();
const ossError = ref('');
const ossLabels: Record<string, string> = { matched: '匹配', missing: '缺失', denied: '无读取权限', mismatch: '内容冲突', unknown: '结果未知' };
watch([preparationId, scope, () => snapshot.value?.revision], () => {
 ossReport.value = undefined;
 ossError.value = '';
});
async function inspectOSS() {
 const id = preparationId.value;
 const revision = snapshot.value?.revision;
 if (!idPattern.test(id) || !revision || !sameUser() || !can('publish') || blocked.value) return;
 checkingOSS.value = sending.value = true;
 clearTimeout(timer);
 const controller = submission = new AbortController();
 ossReport.value = undefined;
 ossError.value = '';
 try {
  const wire = await readPreparationOSS(id, controller.signal);
  if (!sameUser() || controller.signal.aborted) return;
  const report = await checkPreparationOSS(wire, id, revision, controller.signal);
  if (sameUser() && !controller.signal.aborted && preparationId.value === id && snapshot.value?.revision === revision) {
   ossReport.value = report;
  }
 } catch (failure) {
  if (!controller.signal.aborted && !clearDenied(failure)) {
   ossError.value = failure instanceof Error ? scrub(failure.message) : '预检未完成，请核对候选和授权状态。';
  }
 } finally {
  checkingOSS.value = sending.value = false;
  if (!inactive) schedule();
 }
}
function pause() {
 inactive = true;
 clearTimeout(timer);
 reader?.abort();
 submission?.abort();
}
onMounted(refresh);
onDeactivated(pause);
onActivated(() => {
 if (inactive) {
  inactive = false;
  refresh();
 }
});
onBeforeUnmount(pause);

function impact(row: CenterVersion) {
 return snapshot.value?.statsAvailable ? row.online + ' 人在线，' + row.ready + ' 人就绪，' + row.jobs + ' 个运行作业' : '统计暂不可用';
}
function historical(row: CenterVersion) {
 return row.status === 'PUBLISHED' && row.build !== snapshot.value?.currentBuild;
}
function findVersion(build: number) {
 return snapshot.value?.versions.find(item => item.build === build);
}
async function submit(input: CenterAction, confirmation?: string) {
 const data = snapshot.value;
 if (!data || inactive || !sameUser() || blocked.value || !can(input.action) || input.action === 'download') return;
 sending.value = true;
 error.value = '';
 const controller = submission = new AbortController();
 let requestId = '';
 let accepted = false;
 try {
  if (confirmation) {
   try {
    await ElMessageBox.confirm(confirmation, '确认' + actions[input.action], {
     type: 'warning', confirmButtonText: '确认' + actions[input.action], cancelButtonText: '取消'
    });
   } catch { return; }
  }
  if (controller.signal.aborted || !sameUser() || !can(input.action) || data !== snapshot.value) return;
  requestId = makeId();
  remember('', 'requestId:' + requestId);
  const answer = await sendCenter({ ...scopes[scope.value], ...input, requestId, revision: data.revision }, controller.signal);
  if (controller.signal.aborted) return;
  if (!answer?.task || !idPattern.test(answer.task.id) || answer.task.action !== input.action) throw Error();
  remember('requestId:' + requestId, 'taskId:' + answer.task.id);
  data.task = answer.task;
  form.action = '';
  accepted = true;
 } catch (failure) {
  if (!controller.signal.aborted) {
   stale.value = true;
   const rejected = (failure as { response?: { data?: { data?: { rejectedRequestId?: string } } } })?.response?.data?.data;
   const confirmed = requestId && rejected?.rejectedRequestId === requestId && sameUser() && localStorage.getItem(key()) === 'requestId:' + requestId;
   if (confirmed) remember('requestId:' + requestId, '');
   if (clearDenied(failure)) return;
   if (confirmed) {
    error.value = '发布请求已被拒绝，请刷新并核对权限和当前版本。';
    return;
   }
   error.value = '提交结果未确认，请刷新并核对原操作，勿重新提交。';
  }
 } finally {
  sending.value = false;
 }
 if (accepted) await refresh();
}
async function publish(row: Candidate) {
 const candidate = snapshot.value?.candidates.find(item => item.id === row.id);
 if (!candidate?.scope || candidate.scope !== row.scope || candidate.build !== row.build) return;
 await submit({ action: 'publish', candidateId: candidate.id });
}
async function rollback(row: CenterVersion) {
 const target = findVersion(row.build);
 if (!target?.recoverable || !historical(target) || !snapshot.value?.statsAvailable || !current.value) return;
 await submit({ action: 'rollback', build: row.build, confirmed: true },
  '当前 ' + numberPair(current.value) + '，' + impact(current.value) + '。回退至 ' + numberPair(target) +
  '。核对签名、兼容性和 CDN 后调整推荐版本，已安装新版的用户不会被强制降级。');
}

const form = reactive({
 action: '' as '' | 'disable' | 'notes' | 'policy', build: 0, revision: 0, notes: '', reason: '',
 policy: { mode: 'manual', minimumBuild: 0, reason: '', effectiveAt: 0 } as UpdatePolicy, error: ''
});
const editing = computed(() => findVersion(form.build));
function resetForm() {
 Object.assign(form, { action: '', notes: '', reason: '', build: 0, revision: 0, error: '',
  policy: { mode: 'manual', minimumBuild: 0, reason: '', effectiveAt: 0 } });
}
// 功能权限可独立于策略修订收回，不能等到保存时才关闭旧表单。
watch(() => form.action && can(form.action), allowed => {
 if (form.action && !allowed) resetForm();
}, { flush: 'sync' });
function edit(action: 'disable' | 'notes' | 'policy', row: CenterVersion) {
 const data = snapshot.value, target = findVersion(row.build);
 if (!data || !target || blocked.value || !can(action) || target.status === 'DISABLED' ||
  action === 'disable' && (!historical(target) || !data.statsAvailable) ||
  action === 'policy' && data.currentBuild !== row.build) return;
 Object.assign(form, { action, build: target.build, revision: data.revision, notes: target.notes || '', reason: '', policy: { ...data.policy }, error: '' });
}
async function save() {
 const row = editing.value, data = snapshot.value;
 if (!form.action || !row || !data || blocked.value || !can(form.action) || row.status === 'DISABLED') return;
 if (form.revision !== data.revision) {
  form.error = '策略已变更，请关闭后重新选择。';
  return;
 }
 form.error = '';
 const build = row.build;
 if (form.action === 'notes') {
  if (!form.notes.trim()) { form.error = '请填写更新说明'; return; }
  await submit({ action: 'notes', build, notes: form.notes.trim() });
 } else if (form.action === 'disable') {
  if (!historical(row) || !data.statsAvailable) return;
  if (!form.reason.trim()) { form.error = '请填写禁用原因'; return; }
  await submit({ action: 'disable', build, reason: form.reason.trim(), confirmed: true },
   '禁用 ' + numberPair(row) + '，' + impact(row) + '。将停止该版本的新派发，保留在途作业和未决回执。原因为' + form.reason.trim());
 } else {
  if (build !== data.currentBuild || !data.statsAvailable) return;
  const policy = { ...form.policy, reason: (form.policy.reason || '').trim() };
  const force = policy.mode === 'mandatory';
  if (force && data.mandatoryBlocked) {
   form.error = '强制更新须单独审批。';
   return;
  }
  if (row.protocol !== undefined && policy.mode !== 'manual' && row.protocol < (policy.mode === 'auto_download' ? 2 : 1)) {
   form.error = '当前构建不支持所选更新方式。';
   return;
  }
  if (!force) policy.minimumBuild = policy.effectiveAt = 0;
  else {
   policy.effectiveAt = Number(policy.effectiveAt || 0);
   if (!policy.reason || !Number.isSafeInteger(policy.effectiveAt) || policy.effectiveAt < 0 || policy.minimumBuild > build ||
    findVersion(policy.minimumBuild)?.status !== 'PUBLISHED') {
    form.error = '请核对可用的最低版本、生效时间和提示。';
    return;
   }
  }
  const affected = data.versions.filter(item => !force || item.build < policy.minimumBuild);
  const people = affected.reduce((sum, item) => sum + item.online, 0);
  const jobs = affected.reduce((sum, item) => sum + item.jobs, 0);
  await submit({ action: 'policy', policy, confirmed: true },
   numberPair(row) + ' 将使用' + modes[policy.mode] + '。' +
   (force ? '最低构建号 ' + policy.minimumBuild + '，' + (policy.effectiveAt ? formattedTime(policy.effectiveAt) + '（北京）' : '立即') + '生效。' :
    data.policy.minimumBuild ? '将取消现有最低版本限制。' : '') +
   '涉及当前在线 ' + people + ' 人和 ' + jobs + ' 个作业。离线客户端重新连接后按生效策略处理。');
 }
}

// 短效地址只交给本次下载，不能缓存进目录、日志或错误提示。签发成功不代表已下载。
async function download(row: CenterVersion) {
 const target = findVersion(row.build), data = snapshot.value;
 if (!data || inactive || !sameUser() || unavailable.value || !can('download') || !target?.downloadable || target.status === 'DISABLED') return;
 sending.value = true;
 error.value = '';
 const controller = submission = new AbortController();
 try {
  const result = await sendCenter({ ...scopes[scope.value], action: 'download', build: target.build, requestId: makeId(), revision: data.revision }, controller.signal);
  if (controller.signal.aborted || !sameUser() || !can('download') || data !== snapshot.value) return;
  const url = new URL(result.url || '');
  if (url.protocol !== 'https:' || url.origin !== 'https://download.xrc666.com' || url.username || url.password || url.hash) throw Error();
  const link = document.createElement('a');
  link.href = url.href;
  link.rel = 'noreferrer noopener';
  link.referrerPolicy = 'no-referrer';
  link.download = '';
  link.click();
 } catch (failure) {
  if (!controller.signal.aborted && !clearDenied(failure)) error.value = '无法下载所选构建，请核对安装包、版本状态和下载权限。';
 } finally {
  sending.value = false;
  schedule();
 }
}
</script>

<style scoped>
.release-center {
 --brand: #0f766d;
 --line: var(--el-border-color-lighter);
 display: grid;
 grid-template-columns: minmax(0, 1fr);
 gap: 16px;
 padding: clamp(12px, 2vw, 24px);
 font-size: 14px;
 line-height: 1.6;
 color: var(--el-text-color-primary);
 background: var(--el-bg-color-page);
 overflow-wrap: anywhere;
 font-variant-numeric: tabular-nums;
}
h2, h3 { margin: 0; font-size: 16px; font-weight: 600; }
h2 { font-size: 21px; }
p { margin: 8px 0 0; }
.line, .title, .filters { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.line { justify-content: space-between; }
.title svg { color: var(--brand); }
.panel, .summary { border: 1px solid var(--line); border-radius: 12px; background: var(--el-bg-color); }
.panel { min-width: 0; padding: 18px 20px; }
.summary {
 display: grid;
 grid-template-columns: minmax(290px, 1.8fr) repeat(3, minmax(155px, 1fr));
 overflow: hidden;
}
.summary > div { padding: 19px 22px; }
.summary > div:not(:first-child) { border-left: 1px solid var(--line); }
.summary > div:first-child { color: white; background: linear-gradient(115deg, #124344, #106d62); }
.summary > div:first-child :deep(.el-button) { color: #adf8df; }
.summary strong { display: block; margin: 6px 0; font-size: 20px; }
.summary span { font-size: 13px; }
.summary .primary { font-size: 18px; }
.pointer::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 8px; border-radius: 50%; background: #8ae5bf; }
.muted, small { display: block; color: var(--el-text-color-secondary); font-size: 13px; }
.candidate { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 12px; }
.candidate > div { min-width: 0; flex: 1 1 250px; }
.candidate p { margin: 2px 0; }
.pair { display: block; user-select: all; }
.filters { margin-bottom: 12px; }
.filters :deep(.el-input), .filters :deep(.el-select) { width: min(240px, 100%); }
.filters :deep(.el-date-editor) { min-width: min(350px, 100%); max-width: 440px; }
.el-pagination { justify-content: end; margin-top: 14px; flex-wrap: wrap; }
.el-form { margin-top: 16px; }
summary { cursor: pointer; color: var(--el-color-primary); margin-top: 10px; }
.notes { white-space: pre-wrap; }
.hash { font-family: monospace; }
@media (max-width: 1100px) {
 .summary { grid-template-columns: 1fr 1fr; }
 .summary > div:nth-child(n+3) { border-top: 1px solid var(--line); }
}
@media (max-width: 640px) {
 .summary { grid-template-columns: 1fr; }
 .summary > div, .panel { padding: 14px; }
 .summary > div:not(:first-child) { border-left: 0; border-top: 1px solid var(--line); }
 .el-radio-group { gap: 4px; }
 .el-radio-group :deep(.el-radio-button__inner) { padding: 8px; font-size: 12px; }
}
</style>
