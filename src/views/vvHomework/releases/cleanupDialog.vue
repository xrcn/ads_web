<template>
 <el-dialog :model-value="true" title="清理过期更新包" width="min(780px, calc(100% - 32px))" append-to-body
  :close-on-click-modal="false" :close-on-press-escape="!changing" :show-close="!changing" @update:model-value="close">
  <p>保留当前版、最近 3 个可下载的历史版、待发布包及当前策略引用的包。其余包离开当前发布满 24 小时后才可清理。</p>
  <p v-if="error" role="alert" class="cleanup-error">{{ error }}</p>
  <p v-if="writeBlocked" role="alert" class="cleanup-error">版本目录尚未确认，暂不能删除。请关闭窗口并刷新版本。</p>
  <el-alert v-if="result" :type="failedBuilds.length ? 'warning' : 'success'" :closable="false"
   :title="`已删除 ${removedCount} 个包，移除 ${formatMiB(result.removedBytes)}。已清理 ${alreadyRemovedCount} 个，失败 ${failedBuilds.length} 个。`">
   <template v-if="failedBuilds.length" #default>失败 build {{ failedBuilds.join('、') }}，可刷新预览后重试。</template>
  </el-alert>
  <div v-loading="loading" class="cleanup-content">
   <template v-if="preview">
    <div class="cleanup-summary"><span>正式 ZIP 占用 <strong>{{ formatMiB(preview.managedBytes) }}</strong></span>
     <span>可清理 {{ preview.candidates.length }} 个，预计释放 <strong>{{ formatMiB(preview.reclaimableBytes) }}</strong></span></div>
    <el-table :data="visible" row-key="sequence" empty-text="暂无可清理更新包" max-height="380">
     <el-table-column width="60" label="选择"><template #default="{ row }">
      <el-checkbox :aria-label="`选择 build ${row.sequence}`" :model-value="selected.includes(row.sequence)"
       :disabled="changing || loading || selected.length >= preview.maxSelection && !selected.includes(row.sequence)"
       @change="toggle(row.sequence, Boolean($event))" />
     </template></el-table-column>
     <el-table-column label="版本 / build" min-width="170"><template #default="{ row }">{{ row.version }}<div>{{ row.sequence }}</div></template></el-table-column>
     <el-table-column label="预计释放" width="110"><template #default="{ row }">{{ formatMiB(row.size) }}</template></el-table-column>
     <el-table-column label="离开当前发布时间" min-width="170"><template #default="{ row }">{{ beijingTime(row.inactiveSince) }}</template></el-table-column>
     <el-table-column label="清理状态" width="100"><template #default="{ row }"><span>{{ row.pending ? '待重试' : '待清理' }}</span></template></el-table-column>
    </el-table>
    <div class="cleanup-summary cleanup-controls">
     <div v-if="visible.length"><el-button text :disabled="changing || loading" @click="selectPage">选择本页</el-button><el-button text :disabled="changing || loading || !selected.length" @click="selected = []">清空选择</el-button></div>
     <el-pagination v-if="preview.candidates.length > pageSize" v-model:current-page="page" :page-size="pageSize" :total="preview.candidates.length" layout="prev, pager, next" />
    </div>
   </template>
  </div>
  <template #footer>
   <span v-if="selected.length" class="cleanup-selection">已选 {{ selected.length }} 个，预计释放 {{ formatMiB(selectedBytes) }}</span>
   <el-button :loading="loading" :disabled="changing" @click="refresh">刷新预览</el-button>
   <el-button :disabled="changing" @click="close">关闭</el-button>
   <el-button type="danger" :loading="changing" :disabled="writeBlocked || loading || !preview || !selected.length" @click="removeSelected">删除选中</el-button>
  </template>
 </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElMessageBox } from 'element-plus';
import { beijingTime, homeworkError } from '/@/api/vvHomework';
import { cleanupReleasePackages, previewReleaseCleanup, type ReleaseCleanupPreview, type ReleaseCleanupResult, type TrackRelease } from '/@/api/vvHomework/releases';

const props = defineProps<{ writeBlocked: boolean; track?: TrackRelease }>();
const emit = defineEmits<{ (event: 'close'): void; (event: 'changed'): void }>();
const lifetime = new AbortController();
const preview = ref<ReleaseCleanupPreview>();
const result = ref<ReleaseCleanupResult>();
const error = ref(''), loading = ref(false), changing = ref(false);
const selected = ref<number[]>([]), page = ref(1);
const pageSize = 12;
const visible = computed(() => preview.value?.candidates.slice((page.value - 1) * pageSize, page.value * pageSize) ?? []);
const selectedBytes = computed(() => preview.value?.candidates.reduce((sum, row) => sum + (selected.value.includes(row.sequence) ? row.size : 0), 0) ?? 0);
const failedBuilds = computed(() => result.value?.files.filter(file => file.status === 'FAILED').map(file => file.sequence) ?? []);
const removedCount = computed(() => result.value?.files.filter(file => file.status === 'REMOVED').length ?? 0);
const alreadyRemovedCount = computed(() => result.value?.files.filter(file => file.status === 'ALREADY_REMOVED').length ?? 0);
const formatMiB = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MiB`;

function close() {
 if (!changing.value) emit('close');
}
function toggle(sequence: number, checked: boolean) {
 if (checked && !selected.value.includes(sequence) && selected.value.length < (preview.value?.maxSelection ?? 0)) {
  selected.value.push(sequence);
 } else if (!checked) {
  selected.value = selected.value.filter(build => build !== sequence);
 }
}
function selectPage() {
 for (const row of visible.value) toggle(row.sequence, true);
}
async function refresh() {
 if (loading.value) return;
 loading.value = true;
 error.value = '';
 try {
  const { data } = await previewReleaseCleanup(lifetime.signal);
  if (lifetime.signal.aborted) return;
  preview.value = data;
  const eligible = new Set(data.candidates.map(row => row.sequence));
  selected.value = selected.value.filter(build => eligible.has(build)).slice(0, data.maxSelection);
  page.value = Math.min(page.value, Math.max(1, Math.ceil(data.candidates.length / pageSize)));
 } catch (failure) {
  if (!lifetime.signal.aborted) error.value = homeworkError(failure);
  preview.value = undefined;
  selected.value = [];
 } finally {
  loading.value = false;
 }
}
async function removeSelected() {
 if (props.writeBlocked || loading.value || changing.value || !preview.value || !selected.value.length) return;
 const sequences = [...selected.value];
 changing.value = true;
 try {
  try {
   await ElMessageBox.confirm(`永久删除选中的 ${sequences.length} 个更新 ZIP，预计释放 ${formatMiB(selectedBytes.value)}。删除后旧包下载链接将失效，版本记录会保留。`,
    '确认删除更新包', { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' });
  } catch { return; }
  if (lifetime.signal.aborted || props.writeBlocked) return;
  error.value = '';
  result.value = undefined;
  const send = (id?: string) => cleanupReleasePackages(sequences, lifetime.signal, id);
  const { data } = props.track ? await props.track(send, undefined, { class: 'pc', action: 'cleanup' }) : await send();
  if (lifetime.signal.aborted) return;
  result.value = data;
  selected.value = [...failedBuilds.value];
  emit('changed');
  await refresh();
 } catch (failure) {
  if (!lifetime.signal.aborted) error.value = homeworkError(failure);
 } finally {
  changing.value = false;
 }
}
onMounted(refresh);
onBeforeUnmount(() => lifetime.abort());
</script>

<style scoped>
.cleanup-content{min-height:76px}.cleanup-summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:12px 0}.cleanup-selection{margin-right:12px;color:var(--el-text-color-secondary)}.cleanup-error{color:var(--el-color-danger)}
</style>
