<template>
	<section v-if="canReadStatus || canReadTemplates" class="work-overview">
		<div v-if="canReadStatus" class="work-status" role="status">
			<strong>作业状态</strong>
			<el-tag :type="status?.state === 'RUNNING' && !statusError ? 'success' : 'info'">{{ statusText }}</el-tag>
			<span v-if="status?.reportedAt" class="muted">最后上报 {{ beijingTime(status.reportedAt) }}</span>
		</div>
		<el-button v-if="canReadTemplates" plain @click="openTemplateView">文案库</el-button>
	</section>

	<el-dialog v-model="open" title="文案库" width="min(680px, calc(100vw - 32px))" append-to-body destroy-on-close @close="closeTemplateView">
		<div v-loading="templateBusy && !templates" class="template-view">
			<el-alert v-if="templateError" title="文案读取失败" type="error" :closable="false">
				<el-button text type="primary" @click="loadTemplates">重试</el-button>
			</el-alert>
			<template v-if="open && templates">
				<div class="sync-time">
					<span v-if="templates.syncedAt">最近成功同步 {{ beijingTime(templates.syncedAt) }}</span>
					<span v-else>暂无已同步文案</span>
					<el-tag v-if="templates.state === 'SYNCING'" type="warning">待同步</el-tag>
				</div>
				<p v-if="templates.state === 'SYNCING'" class="muted">
					{{ templates.syncedAt ? '当前显示最近一次同步成功的版本。' : '小助手正在同步文案和素材。' }}
				</p>
				<article v-if="templates.snapshot.designated && templates.version" :key="`designated:${templates.version}`" class="template-card">
					<h3>{{ templates.snapshot.designated.name }} <el-tag size="small">本轮指定作业</el-tag></h3>
					<TemplateContents :items="templates.snapshot.designated.items" :user="user" :version="templates.version" :can-read-media="canReadMedia" />
				</article>
				<template v-if="templates.version">
					<article v-for="{ template, enabled } in libraryTemplates" :key="`${templates.version}:${template.id}`" class="template-card">
						<h3>{{ template.name }} <el-tag size="small" :type="enabled ? 'success' : 'info'">{{ enabled ? '已启用' : '已停用' }}</el-tag></h3>
						<TemplateContents :items="template.items" :user="user" :version="templates.version" :can-read-media="canReadMedia" />
					</article>
					<p v-if="!libraryTemplates.length" class="muted">文案库暂无模板。</p>
				</template>
			</template>
		</div>
	</el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { auth } from '/@/utils/authFunction';
import { beijingTime } from '/@/api/vvHomework';
import { getWorkStatus, getWorkTemplates, type WorkOverviewUser, type WorkStatusView, type WorkTemplateView } from '/@/api/vvHomework/workOverview';
import TemplateContents from './UserTemplateContents.vue';

import { workActivityLabels } from '/@/api/vvHomework/workStart';

const props = defineProps<{ user: WorkOverviewUser }>();
const permission = 'api/v1/system/vvHomework/user/';
const canReadStatus = computed(() => auth(permission + 'work-status'));
const canReadTemplates = computed(() => auth(permission + 'templates'));
const canReadMedia = computed(() => auth(permission + 'template-media'));
const status = ref<WorkStatusView>(), templates = ref<WorkTemplateView>();
const libraryTemplates = computed(() => {
	const snapshot = templates.value?.snapshot;
	if (!snapshot) return [];
	return [
		...snapshot.templates.map(template => ({ template, enabled: true })),
		...(snapshot.disabledTemplates ?? []).map(template => ({ template, enabled: false })),
	];
});
const open = ref(false), statusError = ref(false), templateError = ref(false), templateBusy = ref(false);
const statusText = computed(() => {
	if (statusError.value) return '状态读取失败';
	if (status.value?.activity && workActivityLabels[status.value.activity]) return workActivityLabels[status.value.activity];
	switch (status.value?.state) {
		case 'RUNNING': return status.value.mode === 'automatic' ? '自动作业开启中' : '指定作业开启中';
		case 'PAUSED': return status.value.automaticEnabled ? '开关已开启 · 作业已暂停' : '已暂停';
		case 'STOPPED': return status.value.automaticEnabled ? '开关已开启 · 作业待恢复' : '已停止';
		case 'OFFLINE': return status.value.automaticEnabled ? '开关已开启 · 客户端离线' : '离线';
		case 'UNREPORTED': return status.value.automaticEnabled ? '开关已开启 · 等待客户端上报' : '未上报';
		default: return '正在读取';
	}
});

let disposed = false;
let statusTimer: ReturnType<typeof setTimeout>;
let statusRequest: AbortController | undefined;
let templateRequest: AbortController | undefined;
let timer: ReturnType<typeof setInterval> | undefined;

async function loadStatus() {
	if (!canReadStatus.value || statusRequest) return;
	const current = new AbortController();
	statusRequest = current;
	try {
		const result = await getWorkStatus(props.user, current.signal, status.value?.cursor);
		if (!current.signal.aborted) {
			status.value = result.data;
			statusError.value = false;
		}
	} catch {
		if (!current.signal.aborted) statusError.value = true;
	} finally {
		if (statusRequest === current) statusRequest = undefined;
		if (!disposed) statusTimer = setTimeout(loadStatus, statusError.value || !status.value?.cursor ? 3000 : 0);
	}
}

async function loadTemplates() {
	if (!open.value || !canReadTemplates.value || templateRequest) return;
	const current = new AbortController();
	templateRequest = current;
	templateBusy.value = true;
	try {
		const result = await getWorkTemplates(props.user, current.signal);
		if (!current.signal.aborted) {
			templates.value = result.data;
			templateError.value = false;
		}
	} catch {
		if (!current.signal.aborted) templateError.value = true;
	} finally {
		if (templateRequest === current) {
			templateRequest = undefined;
			templateBusy.value = false;
		}
	}
}

function openTemplateView() {
	open.value = true;
	void loadTemplates();
}

function closeTemplateView() {
	templateRequest?.abort();
	templateRequest = undefined;
	templates.value = undefined;
	templateBusy.value = false;
	templateError.value = false;
}

onMounted(() => {
	void loadStatus();
	timer = setInterval(() => {
		void loadTemplates();
	}, 10000);
});

onBeforeUnmount(() => {
	disposed = true;
	clearTimeout(statusTimer);
	clearInterval(timer);
	statusRequest?.abort();
	closeTemplateView();
});
</script>

<style scoped>
.work-overview, .work-status, .sync-time { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.work-overview { justify-content: space-between; margin-top: 16px; }
.work-status strong { margin-right: 4px; }
.template-view { min-height: 36px; max-height: 66vh; overflow: auto; }
.sync-time, .muted { color: var(--el-text-color-secondary); }
.template-card { margin-top: 12px; padding: 10px 12px; border: 1px solid var(--el-border-color-light); border-radius: 6px; }
.template-card h3 { margin: 0; overflow-wrap: anywhere; }
</style>
