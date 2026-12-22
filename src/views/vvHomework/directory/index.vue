<template>
	<el-card class="directory" shadow="never">
		<template #header>
			<header class="title-line">
				<strong>采集用户列表</strong>
				<el-button v-if="canRead" :icon="Refresh" @click="search(true)">刷新</el-button>
			</header>
		</template>
		<el-result v-if="!canRead" icon="warning" title="当前账号没有查看权限" />
		<template v-else>
			<section v-if="canCount" class="totals" aria-live="polite" aria-label="用户数量">
				<div v-for="metric in metrics" :key="metric.label" class="metric">
					<span>{{ metric.label }}</span>
					<b>{{ numberText(metric.count?.value) }}</b>
					<small>{{ stateLabel(metric.count) }}</small>
				</div>
				<div v-if="countError || statsFailed" class="stat-error">
					{{ countError || '统计暂不可用' }}
					<el-button link type="primary" @click="retryCounts">重试统计</el-button>
				</div>
			</section>
			<section v-if="canCount" class="refresh-progress" aria-label="资料补采进度">
				<div class="refresh-top">
					<b>资料补采</b>
					<template v-if="progress">
						<span>已补采 <b>{{ numberText(progress.done + progress.partial) }}</b> 人</span>
						<span>已完整补齐 <b>{{ numberText(progress.done) }}</b> 人</span>
						<span title="包括已部分补齐、等待核验、处理中和重试中的用户">尚待补齐 <b>{{ numberText(outstanding) }}</b> 人</span>
						<el-progress class="refresh-bar" :percentage="percent" :stroke-width="6" />
						<small>全部可见用户 · {{ timeText(progress.asOf).slice(11) }} 更新</small>
					</template>
					<small v-else>按用户去重统计中</small>
					<el-button v-if="summary?.progressState === 'failed'" link type="danger" @click="retryCounts">补采统计失败，重试</el-button>
				</div>
				<div v-if="progress" class="refresh-bottom">
					<span>待首次补采 {{ numberText(notStarted) }}</span>
					<span>处理中 {{ numberText(progress.active) }}</span>
					<span>部分补齐 {{ numberText(progress.partial) }}</span>
					<span>失败待重试 {{ numberText(progress.failed) }}</span>
					<span title="复核前仍使用最近一次明确核验的新人和签约主播资料">待定期复核 {{ numberText(progress.expired) }}</span>
					<span v-for="(n, code) in progress.reasons" :key="code" class="exception">{{ refreshReason(String(code)) }} {{ numberText(n) }} 人</span>
				</div>
			</section>
			<el-form class="filters" @submit.prevent="search()">
				<div class="filter-grid">
					<el-input v-model.trim="draft.id" clearable maxlength="20" inputmode="numeric" placeholder="VV 号" aria-label="VV 号" />
					<el-input v-model.trim="draft.nickname" clearable maxlength="64" placeholder="昵称关键词" aria-label="昵称关键词" />
					<el-select v-model="draft.sex" aria-label="性别"><el-option v-for="(item, i) in ['全部性别', '男', '女']" :key="i" :label="item" :value="i" /></el-select>
					<el-select v-model="draft.source" placeholder="全部来源" :empty-values="[null, undefined]" aria-label="采集来源">
						<el-option value="" label="全部来源" />
						<el-option v-for="s in sources" :key="s.key" :label="s.label" :value="s.key" />
					</el-select>
					<el-input v-model.trim="draft.region" clearable maxlength="64" placeholder="地区关键词" aria-label="地区关键词" />
					<el-checkbox :model-value="draft.order === 'online' || draft.online" :disabled="draft.order === 'online'" @change="draft.online = !!$event">近 1 小时在线</el-checkbox>
				</div>
				<div v-if="expanded" class="ranges">
					<label>财富等级</label>
					<div class="range">
						<el-input-number v-model="draft.minLevel" :min="0" :max="1000000" :precision="0" :controls="false" placeholder="最低" aria-label="最低财富等级" />
						至
						<el-input-number v-model="draft.maxLevel" :min="0" :max="1000000" :precision="0" :controls="false" placeholder="最高" aria-label="最高财富等级" />
					</div>
					<label>平台等级</label>
					<div class="range">
						<el-input-number v-model="draft.minPlatform" :min="0" :max="1000000" :precision="0" :controls="false" placeholder="最低" aria-label="最低平台等级" />
						至
						<el-input-number v-model="draft.maxPlatform" :min="0" :max="1000000" :precision="0" :controls="false" placeholder="最高" aria-label="最高平台等级" />
					</div>
					<label>今日豪客贡献</label>
					<el-input v-model.trim="draft.minScore" clearable maxlength="26" placeholder="最低贡献" inputmode="numeric" aria-label="最低今日豪客贡献" />
				</div>
				<div v-if="expanded" class="ranges more-filters">
					<label>是否主播</label>
					<el-select v-model="draft.anchorFilter" aria-label="是否主播" :empty-values="[null, undefined]" placeholder="不限">
						<el-option v-for="v in yesNo" :key="v[0]" :value="v[0]" :label="v[1]" />
					</el-select>
					<label>是否新人</label>
					<el-select v-model="draft.newUser" aria-label="是否新人" :empty-values="[null, undefined]" placeholder="不限">
						<el-option v-for="v in yesNo" :key="v[0]" :value="v[0]" :label="v[1]" />
					</el-select>
					<label>VIP 类型</label>
					<el-select v-model="draft.vipType" aria-label="VIP 类型" :empty-values="[null, undefined]" placeholder="全部">
						<el-option v-for="v in vipItems" :key="v[0]" :value="v[0]" :label="v[1]" />
					</el-select>
					<label>贵族等级</label>
					<el-select v-model="draft.nobleId" aria-label="贵族等级" :empty-values="[null, undefined]" placeholder="全部">
						<el-option v-for="v in nobleItems" :key="v[0]" :value="v[0]" :label="v[1]" />
					</el-select>
					<label>最低年龄</label>
					<el-input-number v-model="draft.minAge" :controls="false" :min="0" :max="150" :precision="0" placeholder="不限" aria-label="最低年龄" />
					<label>最低成就等级</label>
					<el-input-number v-model="draft.minAchievementLevel" :controls="false" :min="0" :max="1000000" :precision="0" placeholder="不限" aria-label="最低成就等级" />
				</div>
				<div class="toolbar">
					<div class="sort">
						<el-select v-model="draft.order" aria-label="排序字段" @change="search()">
							<el-option label="最近采集" value="seen" />
							<el-option label="最近在线 · 1 小时内" value="online" />
							<el-option label="财富等级 · 已核验" value="level" />
							<el-option label="今日贡献 · 已上榜" value="score" />
						</el-select>
						<el-button :icon="draft.ascending ? SortUp : SortDown" @click="changeDirection">{{ draft.ascending ? '升序' : '降序' }}</el-button>
					</div>
					<div class="actions">
						<el-button link type="primary" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起筛选' : '更多筛选' }}</el-button>
						<el-button @click="reset">重置</el-button>
						<el-button type="primary" :icon="Search" native-type="submit">查询</el-button>
					</div>
				</div>
				<el-alert v-if="invalid" :title="invalid" type="warning" :closable="false" />
			</el-form>
			<div v-if="pageError" class="page-error" role="alert">
				<span>{{ pageError }}</span><el-button @click="reloadPage">重新加载</el-button>
			</div>
			<el-table v-else v-loading="loading" :data="rows" row-key="id" :max-height="expanded ? 'max(270px, calc(100vh - 653px))' : 'max(320px, calc(100vh - 504px))'" empty-text="没有符合条件的采集用户" stripe>
				<el-table-column label="用户 / VV 号" min-width="184" :fixed="pinIdentity">
					<template #default="{ row }">
						<div class="person">
							<el-avatar :size="36" :src="row.avatar || undefined">{{ row.nickname?.slice(0, 1) || 'VV' }}</el-avatar>
							<div class="person-text">
								<span :title="row.nickname">{{ row.nickname || '未提供昵称' }}</span><small>{{ row.id }}</small>
							</div>
						</div>
					</template>
				</el-table-column>
				<el-table-column label="性别 / 地区" min-width="110" show-overflow-tooltip>
					<template #default="{ row }">{{ sexText(row.sex) }}<small>{{ row.region || '—' }}</small></template>
				</el-table-column>
				<el-table-column label="财富 / 平台" min-width="116" align="center">
					<template #default="{ row }">{{ row.wealth ?? '—' }} / {{ row.level ?? '—' }}</template>
				</el-table-column>
				<el-table-column label="主播 / 新人" min-width="125">
					<template #default="{ row }">
					<span :title="'签约主播最近核验 ' + timeText(row.guildAt) + '，新人最近核验 ' + timeText(row.newAt)">{{ anchorText(row.guild, row.guildExpired) }} / {{ evidenceText(row.isNew, row.newExpired) }}</span>
					</template>
				</el-table-column>
				<el-table-column label="VIP / 贵族" min-width="120">
					<template #default="{ row }">{{ memberName(vipItems, row.vip) }}<small>{{ memberName(nobleItems, row.noble) }}</small></template>
				</el-table-column>
				<el-table-column label="年龄 / 成就" min-width="112" align="center">
					<template #default="{ row }">{{ row.age || '—' }} / {{ row.achievement ?? '—' }}</template>
				</el-table-column>
				<el-table-column label="采集来源" min-width="158">
					<template #default="{ row }">
						<div class="tags">
							<el-tag v-for="s in sourceList(row.sources)" :disable-transitions="true" :key="s.key" size="small" effect="plain">{{ s.label }}</el-tag>
							<span v-if="!row.sources">—</span>
						</div>
					</template>
				</el-table-column>
				<el-table-column label="今日豪客贡献" min-width="146" align="right" show-overflow-tooltip>
					<template #default="{ row }">{{ numberText(row.score) }}</template>
				</el-table-column>
				<el-table-column label="最近送礼" min-width="125">
					<template #default="{ row }">{{ numberText(row.giftValue) }}<small>{{ compactTime(row.giftAt) }}</small></template>
				</el-table-column>
				<el-table-column label="最近在线" min-width="130">
					<template #default="{ row }">
						<span :class="{ recent: row.recent }">{{ row.recent ? '近 1 小时在线' : row.onlineAt ? '历史记录' : '暂无记录' }}</span>
						<small>{{ compactTime(row.onlineAt) }}</small>
					</template>
				</el-table-column>
				<el-table-column label="最近采集（北京）" min-width="156">
					<template #default="{ row }">{{ timeText(row.seenAt).slice(0, 10) }}<small>{{ timeText(row.seenAt).slice(11) }}</small></template>
				</el-table-column>
				<el-table-column v-if="canDetail" fixed="right" label="操作" width="74" align="center">
					<template #default="{ row }"><el-button link type="primary" @click="selected = row.id">详情</el-button></template>
				</el-table-column>
			</el-table>
			<footer class="pager">
				<span>本页 {{ rows.length }} 人 · 每页 50 人</span>
				<div><el-button :disabled="page === 1 || loading" @click="load(1)">首页</el-button>
					<el-button :disabled="page === 1 || loading" @click="load(page - 1)">上一页</el-button>
					<span>第 {{ page }} 页</span>
					<el-button :disabled="!next || loading" @click="load(page + 1)">下一页</el-button></div>
			</footer>
			<DirectoryDetail v-if="canDetail" :id="selected" @close="selected = ''" />
		</template>
	</el-card>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { Refresh, Search, SortDown, SortUp } from '@element-plus/icons-vue';
import type { DirectoryCount } from '/@/api/vvHomework/directory';
import DirectoryDetail from './DirectoryDetail.vue';
import { anchorText, evidenceText, memberName, nobleItems, numberText, refreshReason, sexText, sources, timeText, useDirectory, vipItems, yesNo } from './useDirectory';

defineOptions({ name: 'vvHomeworkDirectory' });
const {
	draft, selected, rows, summary, loading, invalid, countError, pageError, page, next, canRead, canCount, canDetail,
	search, reset, load, retryCounts,
} = useDirectory();
const expanded = ref(false);
const wideScreen = window.matchMedia('(min-width: 800px)');
const pinIdentity = ref(wideScreen.matches);
const updatePinned = () => { pinIdentity.value = wideScreen.matches; };
wideScreen.addEventListener('change', updatePinned);
onBeforeUnmount(() => wideScreen.removeEventListener('change', updatePinned));
const progress = computed(() => summary.value?.progress);
const scopeSize = computed(() => Math.max(progress.value?.tracked ?? 0, summary.value?.total.value ?? 0));
const outstanding = computed(() => Math.max(0, scopeSize.value - (progress.value?.done ?? 0)));
const percent = computed(() => scopeSize.value ? Math.floor((progress.value?.done ?? 0) * 1000 / scopeSize.value) / 10 : 0);
const notStarted = computed(() => {
	const p = progress.value;
	return p ? Math.max(0, outstanding.value - p.active - p.partial - p.failed - p.expired) : 0;
});
const metrics = computed(() => [
	{ label: '全部用户', count: summary.value?.total },
	{ label: '筛选结果', count: summary.value?.matched },
]);
const statsFailed = computed(() => metrics.value.some(m => ['failed', 'stale'].includes(m.count?.state || '')));
const sourceList = (flags: number) => sources.filter(s => (flags & s.flag) !== 0);
const compactTime = (value: number) => value ? timeText(value).slice(5, 16) : '—';
function stateLabel(c?: DirectoryCount) {
	if (!c || c.state === 'pending') return countError.value ? '' : '统计中';
	if (c.state === 'failed') return '暂不可用';
	const label = c.state === 'refreshing' ? '更新中' : c.state === 'stale' || countError.value ? '上次统计' : '更新于';
	return label + ' ' + timeText(c.asOf).slice(11);
}
function reloadPage() { load(page.value); retryCounts(); }
function changeDirection() { draft.value.ascending = !draft.value.ascending; search(); }
</script>

<style scoped lang="scss">
.directory {
	font-size: 14px;
	font-variant-numeric: tabular-nums;
	:deep(.el-card__header) { padding: 12px 20px; }
	:deep(.el-card__body) { padding: 16px 20px; }
	:deep(.el-table th.el-table__cell) { background: var(--el-fill-color-light); color: var(--el-text-color-regular); }
	:deep(.el-table__cell) { padding: 10px 0; }
}
.title-line, .toolbar, .pager, .totals, .metric, .actions, .sort, .range, .person, .pager > div {
	display: flex; align-items: center;
}
.title-line, .toolbar, .pager { justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.title-line strong { font-size: 16px; }
.totals { flex-wrap: wrap; gap: 12px 32px; padding-bottom: 16px; border-bottom: 1px solid var(--el-border-color-lighter); }
.metric { gap: 10px; color: var(--el-text-color-regular); }
.metric b { font-size: 23px; color: var(--el-text-color-primary); }
.metric:nth-child(2) b { color: var(--el-color-primary); }
.stat-error { color: var(--el-color-danger); }
small { display: block; }
small, .pager { font-size: 12px; color: var(--el-text-color-secondary); }
.filter-grid { display: grid; grid-template-columns: repeat(5, minmax(110px, 1fr)) auto; align-items: center; gap: 12px; }
.filters { margin: 14px 0; }
.refresh-progress { padding: 12px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.refresh-top, .refresh-bottom { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 20px; }
.refresh-top b { font-weight: 600; }
.refresh-bar { flex: 1; min-width: 145px; max-width: 320px; }
.refresh-bottom { margin-top: 7px; font-size: 12px; color: var(--el-text-color-regular); }
.exception { color: var(--el-color-warning-dark-2); }
.more-filters .el-input-number { width: 100%; }
.ranges { display: grid; grid-template-columns: repeat(3, auto minmax(150px, 1fr)); align-items: center; gap: 10px; margin: 12px 0; }
.range, .sort, .person { gap: 10px; }
.range .el-input-number { width: 100%; min-width: 0; }
.toolbar { margin: 12px 0; }
.sort .el-select { width: 190px; }
.tags { display: flex; flex-wrap: wrap; gap: 4px; }
.person-text { min-width: 0; }
.person-text span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.person .el-avatar { flex-shrink: 0; color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.recent { color: var(--el-color-success); }
.page-error { text-align: center; padding: 40px 0; color: var(--el-text-color-secondary); }
.page-error .el-button { margin-left: 12px; }
.pager { display: flex; padding-top: 16px; }
.pager > div span { margin: 0 14px; white-space: nowrap; }
@media (max-width: 1160px) {
	.filter-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.ranges { grid-template-columns: auto minmax(0, 1fr); }
}
@media (max-width: 720px) {
	.directory :deep(.el-card__body) { padding: 12px; }
	.filter-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.sort .el-select { width: 165px; }
	.pager > div { flex-wrap: wrap; gap: 4px; }
	.pager .el-button { margin: 0; padding: 6px; }
	.pager > div span { margin: 0 3px; }
}
</style>
