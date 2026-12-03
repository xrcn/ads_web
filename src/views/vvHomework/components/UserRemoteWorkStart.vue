<template>
	<section v-if="canView" class="work-start">
		<el-button v-if="canRequest" plain :loading="submitting && !stopping" :disabled="submitting || !!error || !primaryAllowed || !status?.sessionKey"
			@click="submit(false)">{{ resumeMode ? '恢复自动作业' : '帮用户开启自动作业' }}</el-button>
		<el-button v-if="canStop && status?.supportsStop" plain type="danger" :loading="stopping && submitting"
			:disabled="submitting || !!error || !status?.canStop" @click="submit(true)">{{ status?.state === 'OFFLINE' ? '关闭自动作业恢复' : '帮用户停止自动作业' }}</el-button>
		<span role="status">{{ message }}</span>
		<el-button v-if="error" text type="primary" @click="load">重试读取</el-button>
	</section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElMessageBox } from 'element-plus';
import { getWorkStart, requestWorkStart, workStartPath, workActivityLabels, type WorkStartUser, type WorkStartView } from '/@/api/vvHomework/workStart';
import { auth } from '/@/utils/authFunction';

const props = defineProps<{ user: WorkStartUser }>();
const emit = defineEmits<{ changed: [] }>();
const canView = computed(() => auth(workStartPath.slice(1)));
const canRequest = computed(() => auth((workStartPath + '/request').slice(1)));
const canStop = computed(() => auth('api/v1/system/vvHomework/user/work-stop/request'));
const stopping = ref(false);
const requested = ref(false);
const status = ref<WorkStartView>();
const resumeMode = computed(() => !!status.value?.resumeState || status.value?.state === 'PAUSED' ||
	(status.value?.action === 'RESUME' && ['QUEUED', 'CLAIMED'].includes(status.value.state)));
const primaryAllowed = computed(() => resumeMode.value ? status.value?.canResume : status.value?.canRequest);
const error = ref('');
const loading = ref(false), submitting = ref(false);
const lifetime = new AbortController();
let timer: ReturnType<typeof setTimeout>;
let readRequest: AbortController | undefined;

const states: Record<string, string> = {
	AVAILABLE: '可以开启自动作业', OFFLINE: '小助手离线', UNSUPPORTED: '当前客户端未报告远程开启能力',
	NOT_READY: '小助手尚未满足作业启动条件', PAUSED: '客户端未报告远程恢复能力，可在 ADS 帮用户更新小助手',
	RESUME_READY: '作业已暂停，可以继续原轮次', PAUSE_BUSY: '请等待当前作业或消息回执收尾',
	PAUSE_NOT_READY: '当前连接或授权尚未就绪，作业保持暂停', DESIGNATED_PAUSED: '已暂停的是指定作业',
	RUN_CHANGED: '无法匹配原自动作业轮次，作业保持暂停', RESUMED: '小助手已恢复原自动作业',
	BUSY: '其他作业正在运行', STALE: '正在等待小助手上报',
	QUEUED: '等待小助手接收开启指令', CLAIMED: '小助手已接收，正在检查启动条件',
	STARTED: '小助手已开启自动作业', ALREADY_RUNNING: '自动作业开启中',
	FAILED: '开启失败', CANCELLED: '启动指令已取消', EXPIRED: '启动指令已过期',
	UNCONFIRMED: '尚未收到启动结果，请核对作业状态',
};
const stopStates: Record<string, string> = {
	QUEUED: '已请求停止，等待小助手接收', CLAIMED: '小助手正在停止作业', STOPPED: '小助手已停止自动作业',
	FAILED: '停止失败', CANCELLED: '停止指令已取消', EXPIRED: '停止指令已过期', UNCONFIRMED: '停止结果尚未确认',
};
const resumeStates: Record<string, string> = {
	QUEUED: '等待小助手接收恢复请求', CLAIMED: '正在核对并恢复原轮次', FAILED: '恢复失败',
	CANCELLED: '恢复请求已取消', EXPIRED: '恢复请求已过期', UNCONFIRMED: '尚未收到恢复结果',
};
const reasons: Record<string, string> = {
	SESSION_CHANGED: '小助手会话已变化', NOT_READY: '请检查 VV 连接、授权或更新状态',
	BUSY: '已有作业或回执正在处理', NO_TEMPLATE: '未启用自动作业文案', QUOTA: '今日剩余额度为零',
	START_REJECTED: '小助手执行检查未通过', RUN_CHANGED: '原自动作业轮次已变化', RECEIPT_CHECK: '后台授权或发送回执核对未完成，作业保持暂停',
};
const message = computed(() => {
	if (requested.value) return stopping.value ? '正在请求停止…' : resumeMode.value ? '正在请求恢复…' : '正在请求开启…';
	if (error.value) return error.value;
	if (!status.value) return '正在读取作业开关状态';
	if (status.value.automaticEnabled && status.value.state === 'OFFLINE') return '开关已开启 · 客户端离线';
	const { state, action, activity, reason, resumeState } = status.value;
	const detail = reasons[reason || ''];
	if (action === 'RESUME' && state === 'FAILED') return detail ? `恢复失败 · ${detail}` : '恢复失败';
	if (activity && workActivityLabels[activity]) return workActivityLabels[activity];
	if (status.value.automaticEnabled && state === 'AVAILABLE') return '开关已开启 · 作业待恢复';
	const label = action === 'RESUME' ? resumeStates[state] : action === 'STOP' ? stopStates[state] : '';
	if (label) return label + (detail ? ` · ${detail}` : '');
	if (resumeState && state !== 'STALE' && !['QUEUED', 'CLAIMED'].includes(state)) return states[resumeState] || '作业已暂停';
	return (states[state] || '等待小助手上报') + (detail ? ` · ${detail}` : '');
});

function applyStatus(next: WorkStartView) {
	const before = status.value;
	status.value = next;
	if (before && next.requestId && (before.requestId !== next.requestId || before.state !== next.state)) emit('changed');
}

async function load() {
	if (!canView.value || lifetime.signal.aborted || loading.value || submitting.value) return;
	clearTimeout(timer);
	const current = new AbortController();
	readRequest = current;
	loading.value = true;
	try {
		const view = await getWorkStart(props.user, current.signal, status.value?.cursor);
		if (!current.signal.aborted) {
			applyStatus(view.data);
			error.value = '';
		}
	} catch {
		if (!current.signal.aborted) error.value = '作业开关状态读取失败，正在重试';
	} finally {
		if (readRequest === current) {
			loading.value = false;
			readRequest = undefined;
			if (!lifetime.signal.aborted && !submitting.value) timer = setTimeout(load, error.value || !status.value?.cursor ? 3000 : 0);
		}
	}
}

async function submit(stop: boolean) {
	const current = status.value;
	if (error.value || !current?.sessionKey || submitting.value || (stop ? !canStop.value || !current.canStop : !canRequest.value || !primaryAllowed.value)) return;
	const resume = !stop && resumeMode.value;
	stopping.value = stop;
	readRequest?.abort();
	readRequest = undefined;
	loading.value = false;
	clearTimeout(timer);
	submitting.value = true;
	try {
		if (!stop && !resume) await ElMessageBox.confirm('确认后，小助手会用本机生效的设置和文案开启自动作业，并可能开始发送消息。', '帮用户开启自动作业', {
			type: 'warning',
			confirmButtonText: '确认开启',
			cancelButtonText: '取消',
		});
		if (lifetime.signal.aborted) return;
		try {
			requested.value = true;
			const response = await requestWorkStart(props.user, current.sessionKey, lifetime.signal, stop, resume);
			if (!lifetime.signal.aborted) {
				applyStatus(response.data);
				error.value = '';
			}
		} catch {
			if (!lifetime.signal.aborted) error.value = '操作请求未确认，正在核对状态';
		}
	} catch {
		// The administrator dismissed the confirmation.
	} finally {
		requested.value = false;
		submitting.value = false;
		void load();
	}
}

onMounted(() => {
	void load();
});
onBeforeUnmount(() => {
	clearTimeout(timer);
	readRequest?.abort();
	lifetime.abort();
});
</script>

<style scoped>
.work-start { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
</style>
