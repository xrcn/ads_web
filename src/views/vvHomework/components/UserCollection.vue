<template>
	<div v-if="canEdit" class="collection-action">
		<el-button plain :type="enabled ? 'warning' : 'primary'" :loading="saving" :disabled="saving || !user.collection"
			:title="user.collection ? undefined : '采集状态尚未加载'" @click="toggle">
			{{ enabled ? '关闭采集' : '开启采集' }}
		</el-button>
		<small v-if="error" role="alert">{{ error }}</small>
	</div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { auth } from '/@/utils/authFunction';
import { changeCollection, homeworkError, type CollectionStatus, type HomeworkUser } from '/@/api/vvHomework';

const props = defineProps<{ user: HomeworkUser }>();
const emit = defineEmits<{ updated: [number, string, CollectionStatus]; refresh: [] }>();
const enabled = computed(() => props.user.collection?.mode === 'on');
const canEdit = computed(() => auth('api/v1/system/vvHomework/user/collection'));
const saving = ref(false), error = ref('');
const lifetime = new AbortController();
onBeforeUnmount(() => lifetime.abort());

async function toggle() {
	const user = props.user;
	if (!canEdit.value || !user.collection || saving.value) return;
	const mode = enabled.value ? 'off' : 'on';
	error.value = '';
	saving.value = true;
	try {
		const revision = user.collection.revision;
		const { data } = await changeCollection(user, mode, lifetime.signal);
		if (lifetime.signal.aborted || props.user.registrationId !== user.registrationId || props.user.id !== user.id) return;
		if (data?.mode !== mode || !Number.isSafeInteger(data.revision) || data.revision <= revision) throw new Error('采集设置回执无效');
		emit('updated', user.id, user.registrationId, data);
	} catch (problem) {
		if (lifetime.signal.aborted) return;
		error.value = homeworkError(problem);
		emit('refresh');
	} finally {
		saving.value = false;
	}
}
</script>

<style scoped>
.collection-action{display:inline-flex;align-items:center;gap:8px}
.collection-action small{color:var(--el-color-danger)}
</style>
