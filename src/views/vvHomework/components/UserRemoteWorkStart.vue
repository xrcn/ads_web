<template>
	<section v-if="canView" class="work-start">
		<el-button v-if="canRequest" plain :loading="submitting && !stopping" :disabled="submitting || !!error || !status?.canRequest || !status.sessionKey"
			@click="submit(false)">帮用户开启自动作业</el-button>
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
const error = ref('');
const loading = ref(false), submitting = ref(false);
const lifetime = new AbortController();
let timer: ReturnType<typeof setTimeout>;
let readRequest: AbortController | undefined;

const states: Record<string, string> = {
	AVAILABLE: '可以开启自动作业', OFFLINE: '小助手离线', UNSUPPORTED: '当前客户端未报告远程开启能力',
	NOT_READY: '小助手尚未满足作业启动条件', PAUSED: '作业已暂停，请在小助手中核对',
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
const reasons: Record<string, string> = {
	SESSION_CHANGED: '小助手会话已变化', NOT_READY: '请检查 VV 连接、授权或更新状态',
	BUSY: '已有作业或回执正在处理', NO_TEMPLATE: '未启用自动作业文案', QUOTA: '今日剩余额度为零',
	START_REJECTED: '小助手启动检查未通过，可在客户端核对',
};
const message = computed(() => {
	if (requested.value) return stopping.value ? '正在请求停止…' : '正在请求开启…';
	if (error.value) return error.value;
	if (!status.value) return '正在读取作业开关状态';
	if (status.value.automaticEnabled && status.value.state === 'OFFLINE') return '开关已开启 · 客户端离线';
	if (status.value.activity && workActivityLabels[status.value.activity]) return workActivityLabels[status.value.activity];
	if (status.value.automaticEnabled && status.value.state === 'AVAILABLE') return '开关已开启 · 作业待恢复';
	const detail = reasons[status.value.reason || ''];
	const label = status.value.action === 'STOP' ? stopStates[status.value.state] : '';
	return (label || states[status.value.state] || '等待小助手上报') + (detail ? ` · ${detail}` : '');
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
	if (error.value || !current?.sessionKey || submitting.value || (stop ? !canStop.value || !current.canStop : !canRequest.value || !current.canRequest)) return;
	stopping.value = stop;
	readRequest?.abort();
	readRequest = undefined;
	loading.value = false;
	clearTimeout(timer);
	submitting.value = true;
	try {
		if (!stop) await ElMessageBox.confirm('确认后，小助手会用本机生效的设置和文案开启自动作业，并可能开始发送消息。', '帮用户开启自动作业', {
			type: 'warning',
			confirmButtonText: '确认开启',
			cancelButtonText: '取消',
		});
		if (lifetime.signal.aborted) return;
		try {
			requested.value = true;
			const response = await requestWorkStart(props.user, current.sessionKey, lifetime.signal, stop);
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
