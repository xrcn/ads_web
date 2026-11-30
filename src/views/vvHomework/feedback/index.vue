<template>
	<el-card shadow="never" class="homework-feedback">
		<template #header><strong>用户反馈</strong></template>
		<el-form inline @submit.prevent="search">
			<el-form-item label="VV 号"><el-input v-model="query.vvAccount" maxlength="20" clearable inputmode="numeric" /></el-form-item>
			<el-form-item label="状态">
				<el-select v-model="query.status" class="feedback-status-select">
					<el-option label="全部" value="" />
					<el-option label="待回复" value="pending" />
					<el-option label="已回复" value="replied" />
				</el-select>
			</el-form-item>
			<el-form-item><el-button type="primary" native-type="submit">查询</el-button></el-form-item>
		</el-form>
		<el-alert v-if="loadError" :title="loadError" type="error" show-icon :closable="false" class="feedback-alert" />
		<el-table v-loading="loading" :data="rows" empty-text="暂无反馈" border>
			<el-table-column prop="vvAccount" label="VV 号" width="125" />
			<el-table-column prop="content" label="反馈内容" min-width="260" show-overflow-tooltip />
			<el-table-column label="状态" width="100">
				<template #default="{ row }"><el-tag :type="row.repliedAt ? 'success' : 'warning'">{{ row.repliedAt ? '已回复' : '待回复' }}</el-tag></template>
			</el-table-column>
			<el-table-column label="客户端版本" min-width="180">
				<template #default="{ row }">{{ row.clientVersion || '—' }}<small v-if="row.buildId" class="feedback-build">build {{ row.buildId }}</small></template>
			</el-table-column>
			<el-table-column label="提交时间（北京）" width="175"><template #default="{ row }">{{ beijingTime(row.createdAt) }}</template></el-table-column>
			<el-table-column label="操作" width="85"><template #default="{ row }"><el-button link type="primary" @click="openFeedback(row)">查看</el-button></template></el-table-column>
		</el-table>
		<el-pagination v-if="total > pageSize" :current-page="query.pageNum" :page-size="pageSize" :total="total" layout="total, prev, pager, next" @current-change="changePage" />

		<el-dialog v-model="showDetail" title="反馈详情" width="560px" :close-on-click-modal="!replying" :close-on-press-escape="!replying" :show-close="!replying" @close="resetScreenshot">
			<template v-if="selected">
				<el-descriptions border :column="1">
					<el-descriptions-item label="VV 号">{{ selected.vvAccount }}</el-descriptions-item>
					<el-descriptions-item label="提交时间（北京）">{{ beijingTime(selected.createdAt) }}</el-descriptions-item>
				</el-descriptions>
				<p class="feedback-message">{{ selected.content }}</p>
				<div v-if="selected.screenshotCount" class="feedback-screenshots">
					<el-button v-for="position in selected.screenshotCount" :key="position" v-auth="'api/v1/system/vvHomework/feedback/image'" type="primary" plain size="small" @click="openScreenshot(position)">查看截图 {{ position }}</el-button>
				</div>
				<template v-if="selected.repliedAt">
					<strong>管理员回复</strong>
					<p class="feedback-message">{{ selected.reply }}</p>
					<small>{{ beijingTime(selected.repliedAt) }}</small>
				</template>
				<el-form v-else v-auth="'api/v1/system/vvHomework/feedback/reply'" label-position="top" @submit.prevent="sendReply">
					<el-form-item label="回复内容">
						<el-input v-model="reply" type="textarea" :rows="4" maxlength="4000" :disabled="replying" />
						<span class="feedback-count">{{ replyLength }} / 2000</span>
					</el-form-item>
					<el-alert v-if="replyError" :title="replyError" type="error" :closable="false" class="feedback-alert" />
					<el-button type="primary" :loading="replying" :disabled="replyLength === 0 || replyLength > 2000" native-type="submit">发送回复</el-button>
				</el-form>
			</template>
		</el-dialog>
		<el-dialog v-model="showScreenshot" :title="screenshotTitle" width="min(90vw, 1100px)" append-to-body @close="resetScreenshot">
			<p v-if="screenshotStatus" role="status">{{ screenshotStatus }}</p>
			<img v-if="screenshotURL" class="feedback-screenshot-image" :src="screenshotURL" :alt="screenshotTitle" />
		</el-dialog>
	</el-card>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { beijingTime, homeworkError } from '/@/api/vvHomework';
import { getHomeworkFeedbackScreenshot, listHomeworkFeedback, replyHomeworkFeedback, type HomeworkFeedback, type HomeworkFeedbackQuery } from '/@/api/vvHomework/feedback';

defineOptions({ name: 'vvHomeworkFeedback' });

const query = reactive<HomeworkFeedbackQuery>({ vvAccount: '', status: '', pageNum: 1 });
const applied = { vvAccount: '', status: '' as HomeworkFeedbackQuery['status'] };
const rows = ref<HomeworkFeedback[]>([]);
const total = ref(0);
const pageSize = ref(20);
const loading = ref(false);
const loadError = ref('');
const showDetail = ref(false);
const selected = ref<HomeworkFeedback>();
const reply = ref('');
const replyLength = computed(() => [...reply.value.trim()].length);
const replying = ref(false);
const replyError = ref('');
const showScreenshot = ref(false);
const screenshotTitle = ref('');
const screenshotStatus = ref('');
const screenshotURL = ref('');
let listRequest: AbortController | undefined;
let replyRequest: AbortController | undefined;
let screenshotRequest: AbortController | undefined;

function resetScreenshot() {
	screenshotRequest?.abort();
	screenshotRequest = undefined;
	showScreenshot.value = false;
	if (screenshotURL.value) URL.revokeObjectURL(screenshotURL.value);
	screenshotURL.value = '';
}

async function openScreenshot(position: number) {
	if (!selected.value) return;
	resetScreenshot();
	const request = new AbortController();
	screenshotRequest = request;
	screenshotTitle.value = `反馈截图 ${position}`;
	screenshotStatus.value = '正在读取截图…';
	showScreenshot.value = true;
	try {
		const blob = await getHomeworkFeedbackScreenshot(selected.value.id, position, request.signal);
		if (request.signal.aborted) return;
		screenshotURL.value = URL.createObjectURL(blob);
		screenshotStatus.value = '';
	} catch (error) {
		if (!request.signal.aborted) screenshotStatus.value = error instanceof Error ? error.message : '截图读取失败';
	}
}

async function reload() {
	listRequest?.abort();
	const request = new AbortController();
	listRequest = request;
	loading.value = true;
	loadError.value = '';
	try {
		const { data } = await listHomeworkFeedback({ ...applied, pageNum: query.pageNum }, request.signal);
		if (request.signal.aborted) return;
		rows.value = data.list;
		total.value = data.total;
		pageSize.value = data.pageSize;
	} catch (error) {
		if (!request.signal.aborted) loadError.value = homeworkError(error);
	} finally {
		if (listRequest === request) loading.value = false;
	}
}

function search() {
	applied.vvAccount = query.vvAccount.trim();
	applied.status = query.status;
	changePage(1);
}

function changePage(page: number) {
	query.pageNum = page;
	void reload();
}

function openFeedback(row: HomeworkFeedback) {
	selected.value = row;
	reply.value = '';
	replyError.value = '';
	showDetail.value = true;
}

async function sendReply() {
	if (!selected.value || selected.value.repliedAt || replying.value || replyLength.value === 0 || replyLength.value > 2000) return;
	const request = new AbortController();
	replyRequest = request;
	replying.value = true;
	replyError.value = '';
	try {
		await replyHomeworkFeedback({ id: selected.value.id, reply: reply.value.trim() }, request.signal);
		if (request.signal.aborted) return;
		showDetail.value = false;
		ElMessage.success('回复已发送');
		void reload();
	} catch (error) {
		if (!request.signal.aborted) replyError.value = homeworkError(error);
	} finally {
		replying.value = false;
	}
}

onMounted(reload);
onBeforeUnmount(() => {
	listRequest?.abort();
	replyRequest?.abort();
	resetScreenshot();
});
</script>

<style scoped>
.feedback-status-select { width: 126px; }
.feedback-alert { margin-bottom: 12px; }
.feedback-build { display: block; color: var(--el-text-color-secondary); }
.feedback-message { white-space: pre-wrap; overflow-wrap: anywhere; margin: 16px 0; }
.feedback-screenshots { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0; }
.feedback-screenshot-image { display: block; max-width: 100%; max-height: 72vh; margin: auto; object-fit: contain; }
.feedback-count { margin-left: auto; color: var(--el-text-color-secondary); }
.el-pagination { margin-top: 16px; justify-content: flex-end; }
</style>
