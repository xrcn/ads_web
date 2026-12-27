<template>
	<div class="vv-authorization-container">
		<el-card shadow="hover" class="business-sheet mb15">
			<template #header>
				<BusinessHeading caption="Access control" :total="accountLoading ? undefined : accountTotal">授权账号</BusinessHeading>
			</template>
			<el-form :model="accountQuery" inline class="access-toolbar">
				<el-form-item label="授权账号">
					<el-input v-model="accountQuery.username" :prefix-icon="Search" placeholder="输入账号查询" clearable @keyup.enter="searchAccounts" />
				</el-form-item>
				<el-form-item label="状态">
					<el-select v-model="accountQuery.status" placeholder="全部状态" clearable>
						<el-option label="启用" :value="1" /><el-option label="停用" :value="0" />
					</el-select>
				</el-form-item>
				<el-form-item>
					<el-button type="primary" plain @click="searchAccounts">查询</el-button>
					<el-button :icon="RefreshRight" @click="resetAccountQuery">重置</el-button>
				</el-form-item>
				<el-button v-auth="'api/v1/system/vvRobotAuthorizedAccount/add'" class="access-create" type="primary" :icon="Plus" @click="openAdd">新增授权账号</el-button>
			</el-form>
			<el-table v-loading="accountLoading" :data="accounts">
				<el-table-column type="index" label="序号" width="54" align="center" />
				<el-table-column prop="username" label="授权账号" min-width="120" show-overflow-tooltip>
					<template #default="{ row }"><strong class="account-id">{{ row.username }}</strong></template>
				</el-table-column>
				<el-table-column prop="displayName" label="显示名称" min-width="136" show-overflow-tooltip>
					<template #default="{ row }">
						<span v-if="row.displayName" class="account-mark" :class="'tone-' + (row.id % 4)" aria-hidden="true">{{ Array.from(row.displayName)[0] }}</span>
						{{ row.displayName }}
					</template>
				</el-table-column>
				<el-table-column label="状态" width="86" align="center">
					<template #default="{ row }">
						<el-tag :type="row.status === 1 ? 'success' : 'info'" round>{{ row.status === 1 ? '启用' : '停用' }}</el-tag>
					</template>
				</el-table-column>
				<el-table-column prop="remark" label="备注" min-width="82" show-overflow-tooltip />
				<el-table-column prop="updatedAt" label="更新时间" min-width="158" class-name="event-time" />
				<el-table-column label="操作" width="145" fixed="right" align="center">
					<template #default="{ row }">
						<el-button v-auth="'api/v1/system/vvRobotAuthorizedAccount/edit'" text type="primary" :icon="EditPen" @click="openEdit(row)">编辑</el-button>
						<el-button v-auth="'api/v1/system/vvRobotAuthorizedAccount/status'" text :type="row.status === 1 ? 'danger' : 'success'" :icon="SwitchButton" @click="toggleStatus(row)">{{ row.status === 1 ? '停用' : '启用' }}</el-button>
					</template>
				</el-table-column>
			</el-table>
			<pagination v-show="accountTotal > 0" v-model:page="accountQuery.pageNum" v-model:limit="accountQuery.pageSize" :total="accountTotal" @pagination="loadAccounts" />
		</el-card>

		<el-card shadow="hover" class="access-history">
			<template #header>登录历史</template>
			<el-form :model="historyQuery" inline class="access-toolbar history-toolbar">
				<el-form-item label="授权账号"><el-input v-model="historyQuery.username" placeholder="输入账号" clearable @keyup.enter="searchHistory" /></el-form-item>
				<el-form-item label="VV账号"><el-input v-model="historyQuery.vvAccount" placeholder="输入 VV 号" clearable @keyup.enter="searchHistory" /></el-form-item>
				<el-form-item label="登录时间">
					<el-date-picker v-model="historyDateRange" type="daterange" value-format="YYYY-MM-DD" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" />
				</el-form-item>
				<el-form-item>
					<el-button type="primary" :icon="Search" @click="searchHistory">查询</el-button>
					<el-button @click="resetHistoryQuery">重置</el-button>
				</el-form-item>
			</el-form>
			<el-table v-loading="historyLoading" :data="history">
				<el-table-column type="index" label="序号" width="54" align="center" />
				<el-table-column prop="username" label="授权账号" min-width="128" show-overflow-tooltip>
					<template #default="{ row }"><strong class="account-id">{{ row.username }}</strong></template>
				</el-table-column>
				<el-table-column prop="vvAccount" label="VV账号" min-width="112" />
				<el-table-column prop="displayName" label="显示名称" min-width="120" show-overflow-tooltip />
				<el-table-column prop="loggedInAt" label="登录时间" min-width="172" class-name="event-time" />
				<el-table-column prop="clientVersion" label="登录端版本" min-width="112" show-overflow-tooltip>
					<template #default="{ row }"><span v-if="row.clientVersion" class="client-version">{{ row.clientVersion }}</span></template>
				</el-table-column>
			</el-table>
			<pagination v-show="historyTotal > 0" v-model:page="historyQuery.pageNum" v-model:limit="historyQuery.pageSize" :total="historyTotal" @pagination="loadHistory" />
		</el-card>

		<el-dialog v-model="dialogVisible" :title="dialogTitle" width="540px" destroy-on-close class="access-dialog">
			<template #header="{ titleId, titleClass }">
				<el-icon class="dialog-key" aria-hidden="true"><Key /></el-icon>
				<h2 :id="titleId" :class="titleClass">{{ dialogTitle }}</h2>
			</template>
			<el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="access-form">
				<el-form-item label="授权账号" prop="username"><el-input v-model="form.username" :prefix-icon="User" placeholder="输入授权账号" /></el-form-item>
				<el-form-item label="授权密码" prop="password"><el-input v-model="form.password" :prefix-icon="Lock" show-password :placeholder="form.id ? '留空保持原密码' : '8 到 72 个字节'" /></el-form-item>
				<el-form-item label="显示名称" prop="displayName"><el-input v-model="form.displayName" placeholder="输入显示名称" /></el-form-item>
				<el-form-item label="状态" prop="status"><el-select v-model="form.status" class="w100"><el-option label="启用" :value="1" /><el-option label="停用" :value="0" /></el-select></el-form-item>
				<el-form-item label="备注" prop="remark"><el-input v-model="form.remark" type="textarea" :rows="3" placeholder="填写账号用途或其他说明（选填）" /></el-form-item>
			</el-form>
			<template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="saveAccount">保存</el-button></template>
		</el-dialog>
	</div>
</template>
<script setup lang="ts">
import { EditPen, Key, Lock, Plus, RefreshRight, Search, SwitchButton, User } from '@element-plus/icons-vue';
import BusinessHeading from '/@/components/businessHeading/index.vue';
import { onMounted, reactive, ref } from 'vue';
import type { FormInstance, FormRules } from 'element-plus';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
	addAuthorizedAccount,
	changeAuthorizedAccountStatus,
	editAuthorizedAccount,
	listAuthorizedAccounts,
	listVVLoginHistory,
	type AuthorizedAccount,
	type AuthorizedAccountQuery,
	type AuthorizedAccountSave,
	type VVLoginHistory,
	type VVLoginHistoryQuery,
} from '/@/api/vvAuthorization';

defineOptions({ name: 'vvAuthorization' });

const formRef = ref<FormInstance>();
const accountLoading = ref(false);
const historyLoading = ref(false);
const saving = ref(false);
const dialogVisible = ref(false);
const dialogTitle = ref('新增授权账号');
const accounts = ref<AuthorizedAccount[]>([]);
const history = ref<VVLoginHistory[]>([]);
const accountTotal = ref(0);
const historyTotal = ref(0);
const historyDateRange = ref<string[]>([]);

const accountQuery = reactive<AuthorizedAccountQuery>({ username: '', status: '', pageNum: 1, pageSize: 10 });
const historyQuery = reactive<VVLoginHistoryQuery>({ username: '', vvAccount: '', startDate: '', endDate: '', pageNum: 1, pageSize: 10 });
let accountRequestGeneration = 0;
let historyRequestGeneration = 0;

const createForm = (): AuthorizedAccountSave => ({ username: '', password: '', displayName: '', status: 1, remark: '' });
const form = reactive<AuthorizedAccountSave>(createForm());
const passwordByteLength = (value: string) => new TextEncoder().encode(value).byteLength;
const rules: FormRules = {
	username: [{ required: true, message: '授权账号不能为空', trigger: 'blur' }],
	password: [{ validator: (_rule, value, callback) => {
		const passwordValue = String(value ?? '');
		const byteLength = passwordByteLength(passwordValue);
		if ((!form.id && !passwordValue) || (passwordValue && (byteLength < 8 || byteLength > 72))) callback(new Error('授权密码必须为 8 到 72 个字节'));
		else callback();
	}, trigger: 'blur' }],
	displayName: [{ required: true, message: '显示名称不能为空', trigger: 'blur' }],
	status: [{ required: true, message: '状态不能为空', trigger: 'change' }],
};

const loadAccounts = async () => {
	const generation = ++accountRequestGeneration;
	accountLoading.value = true;
	try {
		const response = await listAuthorizedAccounts({ ...accountQuery });
		if (generation !== accountRequestGeneration) return;
		accounts.value = response.data.list ?? [];
		accountTotal.value = response.data.total ?? 0;
	} catch {
	} finally {
		if (generation === accountRequestGeneration) accountLoading.value = false;
	}
};
const searchAccounts = () => { accountQuery.pageNum = 1; void loadAccounts(); };
const loadHistory = async () => {
	const generation = ++historyRequestGeneration;
	[historyQuery.startDate, historyQuery.endDate] = historyDateRange.value || ['', ''];
	historyLoading.value = true;
	try {
		const response = await listVVLoginHistory({ ...historyQuery });
		if (generation !== historyRequestGeneration) return;
		history.value = response.data.list ?? [];
		historyTotal.value = response.data.total ?? 0;
	} catch {
	} finally {
		if (generation === historyRequestGeneration) historyLoading.value = false;
	}
};
const searchHistory = () => { historyQuery.pageNum = 1; void loadHistory(); };
const resetAccountQuery = () => { Object.assign(accountQuery, { username: '', status: '', pageNum: 1, pageSize: 10 }); void loadAccounts(); };
const resetHistoryQuery = () => { Object.assign(historyQuery, { username: '', vvAccount: '', startDate: '', endDate: '', pageNum: 1, pageSize: 10 }); historyDateRange.value = []; void loadHistory(); };
const resetForm = () => { Object.assign(form, createForm()); formRef.value?.clearValidate(); };
const openAdd = () => { resetForm(); dialogTitle.value = '新增授权账号'; dialogVisible.value = true; };
const openEdit = (row: AuthorizedAccount) => { resetForm(); Object.assign(form, row, { password: '' }); dialogTitle.value = '编辑授权账号'; dialogVisible.value = true; };
const saveAccount = async () => {
	if (!formRef.value) return;
	try {
		await formRef.value.validate();
	} catch {
		return;
	}
	saving.value = true;
	const editing = Boolean(form.id);
	const data = { ...form };
	if (data.id && !data.password) delete data.password;
	try {
		await (editing ? editAuthorizedAccount : addAuthorizedAccount)(data);
		ElMessage.success(editing ? '编辑成功' : '新增成功');
		dialogVisible.value = false;
		void loadAccounts();
	} catch {
	} finally {
		saving.value = false;
	}
};
const toggleStatus = async (row: AuthorizedAccount) => {
	const status = row.status === 1 ? 0 : 1;
	const text = status === 1 ? '启用' : '停用';
	try {
		await ElMessageBox.confirm(`确认要${text}授权账号“${row.username}”吗？`, '提示', { type: 'warning' });
		await changeAuthorizedAccountStatus(row.id, status);
		ElMessage.success(`${text}成功`);
		void loadAccounts();
	} catch {
	}
};

onMounted(() => { void loadAccounts(); void loadHistory(); });
</script>

<style scoped lang="scss">
.vv-authorization-container { container-type: inline-size; }
.access-toolbar {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 12px 16px;
	padding-bottom: 18px;
	:deep(.el-form-item) { margin: 0; }
	:deep(.el-input) { width: clamp(170px, 21cqw, 260px); }
	:deep(.el-select) { width: 128px; }
	:deep(.el-button + .el-button) { margin-left: 8px; }
	.access-create { margin-left: auto; }
}
.history-toolbar {
	:deep(.el-input) { width: clamp(125px, 14cqw, 180px); }
	:deep(.el-date-editor) { width: 244px; }
}
.access-history :deep(.el-card__header) {
	display: flex;
	gap: 12px;
	align-items: center;
	font-size: 18px;
	&::before {
		content: '';
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 2px solid var(--ads-ink);
		background:
			linear-gradient(var(--ads-ink) 0 0) 50% 28% / 2px 6px no-repeat,
			linear-gradient(35deg, transparent 34%, var(--ads-ink) 36% 60%, transparent 62%) 77% 67% / 6px 5px no-repeat;
	}
}
.account-id { font-weight: 600; color: var(--el-text-color-primary); }
.account-mark {
	--mark: #3468ec;
	display: inline-grid;
	place-content: center;
	margin-right: 5px;
	width: 28px;
	height: 28px;
	border-radius: 9px;
	font-size: 13px;
	font-weight: 600;
	color: color-mix(in srgb, var(--mark) 60%, var(--el-text-color-primary));
	background: color-mix(in srgb, var(--mark) 13%, var(--el-bg-color));
	&.tone-2 { --mark: #009c91; }
	&.tone-3 { --mark: #8859ea; }
	&.tone-0 { --mark: #db771b; }
}
:deep(td.event-time) { font-variant-numeric: tabular-nums; font-size: 13px; }
.client-version {
	display: inline-block;
	padding: 0 8px;
	font: 600 12px/21px Consolas, monospace;
	color: var(--ads-ink);
	border: 1px solid var(--ads-grid);
	background: var(--ads-tint);
	border-radius: 6px;
}
.access-form {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 140px;
	gap: 21px 16px;
	:deep(.el-form-item) {
		grid-column: 1 / -1;
		min-width: 0;
		margin-bottom: 0;
		&:nth-child(3), &:nth-child(4) { grid-column: auto; }
	}
	:deep(.el-form-item__label) {
		height: auto !important;
		line-height: 20px !important;
		margin-bottom: 7px;
	}
}
@container (max-width: 805px) {
	.access-toolbar:not(.history-toolbar) {
		column-gap: 10px;
		:deep(.el-button) { padding-inline: 10px; }
	}
}
@container (max-width: 960px) {
	.history-toolbar {
		display: grid;
		grid-template-columns: 1fr 1fr minmax(236px, 1.55fr) auto;
		align-items: end;
		gap: 12px;
		:deep(.el-form-item) { display: block; min-width: 0; }
		:deep(.el-form-item__label) { justify-content: flex-start; }
		:deep(.el-input), :deep(.el-date-editor) { width: 100%; }
	}
}
@media (max-width: 768px) {
	.access-toolbar {
		display: grid;
		gap: 10px;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		:deep(.el-form-item) { display: block; min-width: 0; }
		:deep(.el-form-item__label) { justify-content: flex-start; }
		:deep(.el-form-item__content) { flex-wrap: nowrap; }
		:deep(.el-button) { padding-inline: 9px; }
	}
	.history-toolbar :deep(.el-form-item:nth-child(n+3)) { grid-column: 1 / -1; }
}
@media (max-width: 400px) {
	.access-form { grid-template-columns: 1fr; }
}
@media (max-width: 334px) {
	.access-toolbar { grid-template-columns: minmax(0, 1fr); }
	.access-toolbar .access-create { margin-left: 0; }
}
</style>
