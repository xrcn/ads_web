<template>
	<div class="wechat-message-container">
		<el-card class="business-sheet" shadow="hover">
			<template #header><BusinessHeading caption="Message center" :total="loading ? undefined : total" /></template>
			<MobileRecordList :data="list" :loading="loading" row-key="id" filter-summary="当前筛选" data-mobile-view="wechat-message">
			<template #filters>
			<el-form :model="query" inline label-width="78px" class="mb15">
				<el-form-item label="接收日期">
					<el-date-picker v-model="dateRange" type="daterange" value-format="YYYY-MM-DD" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" />
				</el-form-item>
				<el-form-item label="微信群">
					<el-select v-model="query.groupId" clearable filterable placeholder="全部" style="width: 220px">
						<el-option v-for="item in groups" :key="item.id" :label="item.groupName" :value="item.id" />
					</el-select>
				</el-form-item>
				<el-form-item label="发送者">
					<el-input v-model="query.senderWxid" clearable placeholder="请输入发送者wxid" style="width: 220px" />
				</el-form-item>
				<el-form-item label="命令">
					<el-select v-model="query.commandName" clearable placeholder="全部" style="width: 170px">
						<el-option label="排麦" value="QUEUE_SELF" />
						<el-option label="当前麦序" value="CURRENT_QUEUE" />
						<el-option label="全麦" value="FULL_MIC" />
						<el-option label="全麦统计" value="FULL_MIC_STATISTICS" />
						<el-option v-if="canViewAIChat" label="AI聊天" value="AI_CHAT" />
						<el-option v-if="canViewAIChat" label="业务查询" value="AI_BUSINESS_QUERY" />
					</el-select>
				</el-form-item>
				<el-form-item label="状态">
					<el-select v-model="query.status" clearable placeholder="全部" style="width: 170px">
						<el-option v-for="status in statuses" :key="status" :label="status" :value="status" />
					</el-select>
				</el-form-item>
				<el-form-item>
					<el-button type="primary" @click="search">查询</el-button>
					<el-button @click="reset">重置</el-button>
				</el-form-item>
			</el-form>
			</template>

			<template #desktop>
			<el-table v-loading="loading" :data="list" border stripe>
				<el-table-column prop="receivedAt" label="接收时间" width="170" />
				<el-table-column prop="groupName" label="微信群" min-width="150" show-overflow-tooltip>
					<template #default="{ row }">{{ row.groupName || row.groupWxid }}</template>
				</el-table-column>
				<el-table-column prop="senderName" label="发送者昵称" min-width="150" show-overflow-tooltip />
				<el-table-column prop="content" label="消息内容" min-width="180" show-overflow-tooltip />
				<el-table-column prop="commandName" label="命令" width="130">
					<template #default="{ row }">{{ commandLabel(row.commandName) }}</template>
				</el-table-column>
				<el-table-column prop="status" label="状态" width="120">
					<template #default="{ row }"><el-tag :type="statusType(row.status)">{{ row.status }}</el-tag></template>
				</el-table-column>
				<el-table-column label="处理耗时" width="110"><template #default="{ row }">{{processingTime(row.processingMilliseconds)}}</template></el-table-column>
				<el-table-column prop="replyContent" label="回复内容" min-width="220" show-overflow-tooltip />
				<el-table-column prop="errorMessage" label="错误" min-width="180" show-overflow-tooltip />
				<el-table-column label="操作" width="90" fixed="right">
					<template #default="{ row }"><el-button text type="primary" @click="openDetail(row.id)">详情</el-button></template>
				</el-table-column>
			</el-table>
			</template>
			<template #default="{ row }">
				<div class="mobile-record-card__header"><div><h3 class="mobile-record-card__title">{{ row.receivedAt || '-' }}</h3><p class="mobile-record-card__subtitle">{{ row.groupName || row.groupWxid || '-' }}</p></div><el-tag :type="statusType(row.status)">{{ row.status || '-' }}</el-tag></div>
				<dl class="mobile-record-card__fields"><div><dt>发送者</dt><dd>{{ row.senderWxid || '-' }}</dd></div><div><dt>消息内容</dt><dd>{{ row.content || '-' }}</dd></div><div><dt>回复内容</dt><dd>{{ row.replyContent || '-' }}</dd></div></dl>
				<details class="mobile-record-card__details"><summary>查看完整信息</summary><dl class="mobile-record-card__fields"><div><dt>命令</dt><dd>{{ commandLabel(row.commandName) }}</dd></div><div><dt>处理耗时</dt><dd>{{processingTime(row.processingMilliseconds)}}</dd></div><div><dt>错误</dt><dd>{{ row.errorMessage || '-' }}</dd></div><div><dt>群 wxid</dt><dd>{{ row.groupWxid || '-' }}</dd></div></dl></details>
				<div class="mobile-record-card__actions"><el-button type="primary" @click="openDetail(row.id)">详情</el-button></div>
			</template>
			</MobileRecordList>
			<pagination v-show="total > 0" v-model:page="query.pageNum" v-model:limit="query.pageSize" :total="total" @pagination="loadList" />
		</el-card>

		<el-dialog v-model="detailVisible" title="微信消息详情" width="860px" destroy-on-close>
			<el-descriptions v-if="detail" :column="2" border>
				<el-descriptions-item label="接收时间">{{ detail.receivedAt }}</el-descriptions-item>
				<el-descriptions-item label="处理时间">{{ detail.processedAt || '-' }}</el-descriptions-item>
				<el-descriptions-item label="处理耗时">{{ processingTime(detail.processingMilliseconds) }}</el-descriptions-item>
				<el-descriptions-item label="微信群">{{ detail.groupName || detail.groupWxid }}</el-descriptions-item>
				<el-descriptions-item label="发送者">{{ detail.senderWxid }}</el-descriptions-item>
				<el-descriptions-item label="实际执行者">{{ detail.actorName || detail.actorWxid || '-' }}</el-descriptions-item>
				<el-descriptions-item label="授权来源">{{ authoritySourceLabel(detail.actorAuthoritySource) }}</el-descriptions-item>
				<el-descriptions-item label="代发">{{ detail.delegated ? '是' : '否' }}</el-descriptions-item>
				<el-descriptions-item label="消息类型">{{ detail.messageType }}</el-descriptions-item>
				<el-descriptions-item label="状态">{{ detail.status }}</el-descriptions-item>
				<el-descriptions-item label="消息内容" :span="2">{{ detail.content }}</el-descriptions-item>
			</el-descriptions>
			<div v-for="item in detail?.outbounds || []" :key="item.id">
				<div class="detail-title">出站响应（{{ item.messageType }} / {{ item.replyStage }} / {{ item.status }}）</div>
				<div>{{ item.content || '-' }}</div>
				<el-input :model-value="formatJson(item.providerResponse)" type="textarea" :rows="8" readonly />
			</div>
		</el-dialog>
	</div>
</template>

<script setup lang="ts">
import BusinessHeading from '/@/components/businessHeading/index.vue';
import { onMounted, reactive, ref } from 'vue';
import { getWechatMessageDetail, getWechatMessageList } from '/@/api/wechatMessage';
import { getWechatRobotGroupList } from '/@/api/wechatRobotGroup';
import { auth } from '/@/utils/authFunction';

defineOptions({ name: 'wechatMessage' });
const canViewAIChat = auth('api/v1/system/wechatRobotGroup/aiChatConfig');
const statuses = ['RECEIVED', 'PROCESSING', 'PROCESSED', 'IGNORED', 'REPLY_FAILED', 'FAILED'];
const loading = ref(false);
const list = ref<any[]>([]);
const groups = ref<any[]>([]);
const total = ref(0);
const dateRange = ref<string[]>([]);
const detailVisible = ref(false);
const detail = ref<any>();
const query = reactive({ groupId: '', senderWxid: '', commandName: '', status: '', pageNum: 1, pageSize: 10 });

const loadList = () => {
	loading.value = true;
	getWechatMessageList({ ...query, startDate: dateRange.value?.[0] || '', endDate: dateRange.value?.[1] || '' })
		.then((res: any) => { list.value = res.data.list ?? []; total.value = res.data.total ?? 0; })
		.finally(() => { loading.value = false; });
};
const search = () => { query.pageNum = 1; loadList(); };
const reset = () => { Object.assign(query, { groupId: '', senderWxid: '', commandName: '', status: '', pageNum: 1, pageSize: 10 }); dateRange.value = []; loadList(); };
const openDetail = (id: number) => getWechatMessageDetail(id).then((res: any) => { detail.value = res.data; detailVisible.value = true; });
const commandLabel = (value: string) => ({ FULL_MIC_STATISTICS: '全麦统计', FULL_MIC: '全麦', QUEUE_SELF: '排麦', CURRENT_QUEUE: '当前麦序', AI_CHAT: 'AI聊天', AI_BUSINESS_QUERY: '业务查询', RESIGN_DOUBLE_BAN: '离职双封', APPROVE_ANCHOR_SIGNING: '签约', APPROVE_HALL_CHANGE: '修改所属厅' }[value] || '-');
const processingTime = (value: number) => value > 0 ? `${(value / 1000).toFixed(value >= 1000 ? 1 : 3)}秒` : '-';
const statusType = (value: string) => value === 'PROCESSED' ? 'success' : value === 'IGNORED' ? 'info' : value.includes('FAILED') ? 'danger' : 'warning';
const authoritySourceLabel = (value: string) => ({ GLOBAL_OPERATOR: '全局运维', GROUP_ALL_MEMBERS: '群内所有成员', OWNER: '群主', OFFICIAL_ADMIN: '官方管理员', PERMANENT_ADMIN: '永久管理员', MEMBER: '普通成员' }[value] || '-');
const formatJson = (value: unknown) => {
	if (value === null || value === undefined || value === '') return '-';
	try {
		return JSON.stringify(typeof value === 'string' ? JSON.parse(value) : value, null, 2);
	} catch {
		return String(value);
	}
};
onMounted(() => {
	getWechatRobotGroupList({ pageNum: 1, pageSize: 1000 }).then((res: any) => { groups.value = res.data.list ?? []; });
	loadList();
});
</script>

<style scoped>
.detail-title { margin: 18px 0 8px; font-weight: 600; }
</style>
