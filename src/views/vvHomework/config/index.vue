<template>
	<el-card shadow="never" class="homework-config">
		<template #header><strong>自动作业配置</strong><el-button class="reload" :loading="loading" @click="load">重新加载</el-button></template>
		<el-alert title="首次登记设置适用于新用户。离线验权时限在各账号下次成功联网验权时生效。" type="info" :closable="false" show-icon />
		<div v-if="error" class="load-error" role="alert">{{ error }}<el-button text @click="load">重试</el-button></div>
		<el-skeleton v-if="loading && !loaded" :rows="4" animated /><el-form v-if="loaded" v-loading="loading" :disabled="loading || saving" label-position="top" class="form">
			<el-form-item label="最长离线使用时间（分钟）"><el-input-number v-model="form.offlineGraceMinutes" :min="1" :max="65535" :precision="0" /><span class="hint">从上次成功验权起计算。付费授权先到期时，以付费到期时间为准。</span></el-form-item>
			<el-form-item label="允许新用户登记"><el-switch v-model="form.allowRegistration" /><span class="hint">关闭后已登记用户仍可登录。</span></el-form-item>
			<el-form-item label="首次登录自动授权"><el-switch v-model="form.autoGrant" /><span class="hint">关闭时新用户可登录VV，但不能采集或作业，由后台单独开通。</span></el-form-item>
			<el-form-item label="首次可用时长（小时）"><el-input-number v-model="form.durationHours" :min="form.autoGrant ? 1 : 0" :max="87600" :precision="0" /><span class="hint">自动授权开启时必须大于0，已有用户的到期时间不变。</span></el-form-item>
			<el-form-item label="配置说明"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="500" show-word-limit /></el-form-item>
			<el-divider content-position="left">默认执行设置</el-divider>
			<WorkSettingsForm v-if="form.defaultWorkSettings" v-model="form.defaultWorkSettings" :disabled="loading || saving" />
			<el-form-item><el-button v-auth="'api/v1/system/vvHomework/config'" type="primary" :loading="saving" @click="save">保存默认执行设置</el-button></el-form-item>
		</el-form>
	</el-card>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { getHomeworkConfig, saveHomeworkConfig, homeworkError, type HomeworkConfig } from '/@/api/vvHomework';
import WorkSettingsForm from '../components/WorkSettingsForm.vue';
defineOptions({ name: 'vvHomeworkConfig' });
const form = reactive<HomeworkConfig>({ offlineGraceMinutes: 120, allowRegistration: true, autoGrant: false, durationHours: 0, dailyLimit: 0, revision: 0, description: '' });
const loading = ref(false), saving = ref(false), loaded = ref(false), error = ref('');
let generation = 0, requestController: AbortController | undefined;
const lifetime = new AbortController();
async function load() {
	const current = ++generation; requestController?.abort(); requestController = new AbortController(); loading.value = true; error.value = '';
	try { const res = await getHomeworkConfig(requestController.signal); if (current === generation && !lifetime.signal.aborted) { Object.assign(form, res.data); loaded.value = true; } }
	catch { if (current === generation && !lifetime.signal.aborted) error.value = '配置加载失败，请检查权限和连接后重试。'; }
	finally { if (current === generation) loading.value = false; }
}
async function save() {
	if (!Number.isInteger(form.offlineGraceMinutes) || form.offlineGraceMinutes < 1 || form.offlineGraceMinutes > 65535) { ElMessage.warning('请填写 1 至 65535 之间的整数分钟'); return; }
	if (!Number.isInteger(form.durationHours)) { ElMessage.warning('请完整填写授权时长'); return; }
	if (form.autoGrant && form.durationHours <= 0) { ElMessage.warning('自动授权时请填写正数小时'); return; }
	saving.value = true;
	try { await saveHomeworkConfig({ ...form }, lifetime.signal); if (!lifetime.signal.aborted) { ElMessage.success('配置已保存'); await load(); } }
	catch (problem) { if (!lifetime.signal.aborted) error.value = homeworkError(problem) + ' 编辑内容已保留，可重新加载核对修订号。'; }
	finally { saving.value = false; }
}
onMounted(load);
onBeforeUnmount(() => { ++generation; requestController?.abort(); lifetime.abort(); });
</script>

<style scoped>
.homework-config{min-height:480px}.form{max-width:700px;margin-top:24px}.hint{color:var(--el-text-color-secondary);font-size:12px;margin-left:16px}.reload{float:right}.load-error{margin-top:16px;color:var(--el-color-danger)}
</style>
