<template>
	<div class="work-settings-entry">
		<el-button plain @click="open = true">执行配置</el-button>
		<el-dialog v-model="open" title="执行配置" width="min(720px, calc(100% - 32px))" top="5vh" append-to-body destroy-on-close
			:close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving"
			@open="load" @close="loader?.abort()" @closed="setView(null)">
			<div v-loading="loading" class="settings-content">
				<el-alert v-if="error" :title="error" type="error" :closable="false" />
				<p v-if="!loading && !view?.revision && !error" class="muted">尚未同步执行配置</p>
				<template v-if="view && draft">
					<p v-if="view.revision > 0" class="muted" role="status">{{ source }} · {{ time }} · {{ status }}</p>
					<el-form v-if="view.revision > 0 || editing" label-position="top" :disabled="!editing || saving">
						<WorkSettingsForm v-model="draft" :disabled="!editing || saving" />
					</el-form>
				</template>
			</div>
			<template #footer>
				<el-button text :disabled="loading || saving" @click="load">刷新</el-button>
				<template v-if="view && draft">
					<el-button v-if="!editing" v-auth="'api/v1/system/vvHomework/user/work-settings/edit'" :disabled="loading" @click="editing = true">{{ view.revision > 0 ? '编辑执行配置' : '新建执行配置' }}</el-button>
					<template v-else>
						<el-button :disabled="loading || saving" @click="cancel">取消</el-button>
						<el-button v-auth="'api/v1/system/vvHomework/user/work-settings/edit'" type="primary" :disabled="loading" :loading="saving" @click="save">保存执行配置</el-button>
					</template>
				</template>
			</template>
		</el-dialog>
	</div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { getHomeworkWorkSettings, homeworkError, saveHomeworkWorkSettings } from '/@/api/vvHomework';
import type { WorkSettings, WorkSettingsView } from '/@/api/vvHomework/workSettings';
import WorkSettingsForm from './WorkSettingsForm.vue';

const props = defineProps<{ userId: number; registrationId: string }>();
const open = ref(false);
const view = ref<WorkSettingsView | null>(null);
const draft = ref<WorkSettings | null>(null);
const saving = ref(false), loading = ref(false), editing = ref(false), error = ref('');
const lifetime = new AbortController();
let loader: AbortController | undefined;

const status = computed(() => view.value ? { PENDING: '待客户端同步', PARTIAL: '部分生效', APPLIED: '全部生效' }[view.value.applyState] : '');
const source = computed(() => view.value?.source === 'ADMIN' ? `管理员 ${view.value.actorId}` : view.value?.source === 'DEFAULT' ? '首次登记默认值' : '客户端');
const time = computed(() => view.value ? new Date(view.value.updatedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '');

function setView(value: WorkSettingsView | null) {
	view.value = value;
	draft.value = value ? { ...value.settings } : null;
	editing.value = false;
}

function cancel() {
	setView(view.value);
	error.value = '';
}

async function load() {
	loader?.abort();
	const current = new AbortController();
	loader = current;
	loading.value = true;
	error.value = '';
	try {
		const result = await getHomeworkWorkSettings(props.userId, current.signal);
		if (!current.signal.aborted) setView(result.data || null);
	} catch (problem) {
		if (!current.signal.aborted) error.value = homeworkError(problem);
	} finally {
		if (loader === current) loading.value = false;
	}
}

async function save() {
	if (!view.value || !draft.value || saving.value || loading.value) return;
	saving.value = true;
	error.value = '';
	try {
		const result = await saveHomeworkWorkSettings({ userId: props.userId, registrationId: props.registrationId, revision: view.value.revision, settings: draft.value }, lifetime.signal);
		if (!lifetime.signal.aborted) setView(result.data);
	} catch (problem) {
		if (!lifetime.signal.aborted) error.value = homeworkError(problem);
	} finally {
		saving.value = false;
	}
}

onBeforeUnmount(() => { loader?.abort(); lifetime.abort(); });
</script>

<style scoped>
.work-settings-entry{margin:20px 0}
.settings-content{min-height:60px;max-height:65dvh;overflow-y:auto;padding-right:8px}
.muted{color:var(--el-text-color-secondary);font-size:12px}
</style>
