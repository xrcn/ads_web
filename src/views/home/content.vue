<template>
	<div class="home-container">
		<el-card v-if="permissionDenied" shadow="never"><el-empty description="暂无经营数据权限" /></el-card>
		<el-card v-else class="overview" v-loading="loading" shadow="never">
			<template #header>
				<div class="page-header">
					<div><h3>数据总览</h3><p>所有指标、趋势和排行使用同一统计周期</p></div>
					<div class="date-actions">
						<el-button :type="activePreset === 'yesterday' ? 'primary' : 'default'" :disabled="!yesterdayAvailable" @click="applyPreset('yesterday')">昨日</el-button>
						<el-button :type="activePreset === '7' ? 'primary' : 'default'" @click="applyPreset('7')">近7天</el-button>
						<el-button :type="activePreset === '30' ? 'primary' : 'default'" @click="applyPreset('30')">近30天</el-button>
						<el-date-picker v-model="dateRange" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始日期" end-placeholder="结束日期" :disabled-date="disabledDate" @change="applyCustomRange" />
					</div>
				</div>
			</template>

			<el-alert v-if="loadError" :title="loadError" type="error" :closable="false" show-icon class="overview-error"><template #default><el-button link type="primary" @click="retryOverview">重试</el-button></template></el-alert>
			<el-empty v-if="!loading && overview && !overview.window.hasData" description="暂无共同完成同步的数据" />

			<template v-if="overview?.window.hasData">
				<div class="kpi-row">
					<div class="kpi-card flow-total">
						<span><el-icon><Wallet /></el-icon>周期总流水</span>
						<strong>¥ {{ formatMoney(overview.metrics.totalFlow) }}</strong>
						<small>厅每日流水汇总</small>
					</div>
					<div class="kpi-card">
						<span><el-icon><TrendCharts /></el-icon>日均流水</span>
						<strong>¥ {{ formatMoney(overview.metrics.averageDailyFlow) }}</strong>
						<small>按已同步完整自然日计算</small>
					</div>
					<div class="kpi-card">
						<span><el-icon><Microphone /></el-icon>有流水主播</span>
						<strong>{{ overview.metrics.revenueAnchorCount }} 人</strong>
						<small>周期流水大于0，主播去重</small>
					</div>
					<div class="kpi-card">
						<span><el-icon><Odometer /></el-icon>主播活跃率</span>
						<strong>{{ overview.metrics.activeAnchorRate }}%</strong>
						<small>日均活跃主播 {{ overview.metrics.averageDailyActiveAnchorCount }} 人</small>
					</div>
				</div>
				<div class="content-row">
					<div class="panel-card chart-card"><div class="panel-header"><strong>厅流水趋势</strong><el-button v-if="canViewDaily" link type="primary" @click="openDetail('/flowData/daily')">查看每日流水 →</el-button></div><div ref="flowChartRef" class="chart"></div></div>
					<div class="panel-card"><div class="panel-header"><strong>厅流水 Top 5</strong><el-button v-if="canViewRanking" link type="primary" @click="openRanking('HALL_FLOW')">查看全部 →</el-button></div>
						<el-table :data="overview.hallFlowTop" stripe size="small"><el-table-column type="index" label="排名" width="52" /><el-table-column prop="hallName" label="厅名" min-width="110" /><el-table-column label="周期流水" width="111" align="right"><template #default="{ row }">{{ formatMoney(row.totalFlow) }}</template></el-table-column></el-table>
						<el-empty v-if="overview.hallFlowTop.length === 0" description="暂无厅流水" :image-size="60" />
					</div>
				</div>

				<div class="content-row activity">
					<div class="panel-card chart-card"><div class="panel-header"><strong>每日活跃主播趋势</strong><el-button v-if="canViewAnchorActivity" link type="primary" @click="openDetail('/flowData/anchorActivity')">查看活跃数据 →</el-button></div><div ref="activeChartRef" class="chart"></div></div>
					<div class="panel-card"><div class="panel-header"><el-radio-group v-model="anchorTopType" size="small"><el-radio-button value="ANCHOR_FLOW">主播流水榜</el-radio-button><el-radio-button value="ANCHOR_ACTIVITY">主播活跃榜</el-radio-button></el-radio-group><el-button v-if="canViewRanking" link type="primary" @click="openRanking(anchorTopType)">查看全部 →</el-button></div>
						<el-table v-if="anchorTopType === 'ANCHOR_FLOW'" :data="overview.anchorFlowTop" stripe size="small"><el-table-column type="index" label="排名" width="52" /><el-table-column prop="anchorName" label="主播" min-width="130" /><el-table-column prop="hallName" label="所属厅" min-width="120" /><el-table-column label="周期流水" width="125" align="right"><template #default="{ row }">{{ formatMoney(row.totalFlow) }}</template></el-table-column></el-table>
						<el-table v-else :data="overview.anchorActivityTop" stripe size="small"><el-table-column type="index" label="排名" width="52" /><el-table-column prop="anchorName" label="主播" min-width="120" /><el-table-column prop="hallName" label="所属厅" min-width="110" /><el-table-column prop="activeDayCount" label="活跃天数" width="90" align="right" /><el-table-column label="活跃度" width="85" align="right"><template #default="{ row }">{{ row.activityRate }}%</template></el-table-column><el-table-column prop="sayHiNum" label="打招呼人数" width="105" align="right" /></el-table>
						<el-empty v-if="currentAnchorTop.length === 0" description="暂无主播排行" :image-size="60" />
					</div>
				</div>
			</template>
		</el-card>

		<HomeRankingDrawer v-if="canViewRanking" v-model="rankingOpen" :ranking-type="rankingType" :start-date="overview?.window.startDate || ''" :end-date="overview?.window.endDate || ''" />
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Microphone, Odometer, TrendCharts, Wallet } from '@element-plus/icons-vue';
import * as echarts from 'echarts';
import { storeToRefs } from 'pinia';
import { auth } from '/@/utils/authFunction';
import { decimalStringToChartNumber, formatDecimalString } from '/@/utils/decimal';
import { useThemeConfig } from '/@/stores/themeConfig';
import { getFlowDataHomeOverview, type FlowDataHomeOverview, type FlowDataHomeOverviewQuery, type FlowDataHomeRankingType } from '/@/api/system/flowData';
import HomeRankingDrawer from './components/HomeRankingDrawer.vue';

defineOptions({ name: 'homeContent' });

type DatePreset = 'yesterday' | '7' | '30' | 'custom';

const router = useRouter();
const storesThemeConfig = useThemeConfig();
const { themeConfig } = storeToRefs(storesThemeConfig);
const canViewDaily = auth('api/v1/system/flowData/daily');
const canViewAnchorActivity = auth('api/v1/system/flowData/anchorActivity/list');
const overview = ref<FlowDataHomeOverview | null>(null);
const loading = ref(false);
const loadError = ref('');
const permissionDenied = ref(false);
const dateRange = ref<string[] | null>(null);
const lastSuccessfulRange = ref<string[] | null>(null);
const activePreset = ref<DatePreset>('7');
const lastSuccessfulPreset = ref<DatePreset>('7');
const anchorTopType = ref<'ANCHOR_FLOW' | 'ANCHOR_ACTIVITY'>('ANCHOR_ACTIVITY');
const rankingOpen = ref(false);
const rankingType = ref<FlowDataHomeRankingType>('ANCHOR_ACTIVITY');
const flowChartRef = ref<HTMLElement>();
const activeChartRef = ref<HTMLElement>();
let flowChart: echarts.ECharts | null = null;
let activeChart: echarts.ECharts | null = null;
let overviewRequestToken = 0;
let failedOverviewRequest: { params: FlowDataHomeOverviewQuery; preset: DatePreset } | null = null;

const currentAnchorTop = computed(() => anchorTopType.value === 'ANCHOR_FLOW' ? overview.value?.anchorFlowTop ?? [] : overview.value?.anchorActivityTop ?? []);
const formatDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const shiftDate = (value: string, days: number) => { const date = new Date(`${value}T00:00:00`); date.setDate(date.getDate() + days); return formatDate(date); };
const formatMoney = (value: string) => formatDecimalString(value, 2);
const literalYesterday = () => { const date = new Date(); date.setDate(date.getDate() - 1); return formatDate(date); };
const yesterdayAvailable = computed(() => !!overview.value?.window.hasData && literalYesterday() >= overview.value.window.availableStartDate && literalYesterday() <= overview.value.window.availableEndDate);

const disabledDate = (date: Date) => {
	if (!overview.value?.window.hasData) return true;
	const value = formatDate(date);
	return value < overview.value.window.availableStartDate || value > overview.value.window.availableEndDate;
};

const loadOverview = async (params: FlowDataHomeOverviewQuery = {}, preset: DatePreset = activePreset.value) => {
	const token = ++overviewRequestToken;
	const previousPreset = lastSuccessfulPreset.value;
	loading.value = true;
	loadError.value = '';
	try {
		const response: any = await getFlowDataHomeOverview(params);
		if (token !== overviewRequestToken) return;
		overview.value = response.data as FlowDataHomeOverview;
		permissionDenied.value = false;
		failedOverviewRequest = null;
		dateRange.value = overview.value.window.hasData ? [overview.value.window.startDate, overview.value.window.endDate] : null;
		lastSuccessfulRange.value = dateRange.value ? [...dateRange.value] : null;
		activePreset.value = preset;
		lastSuccessfulPreset.value = preset;
		await renderCharts();
	} catch (error) {
		if (token !== overviewRequestToken) return;
		const message = error instanceof Error ? error.message : '数据总览加载失败';
		permissionDenied.value = message === '没有权限';
		loadError.value = permissionDenied.value ? '' : message;
		failedOverviewRequest = { params: { ...params }, preset };
		dateRange.value = lastSuccessfulRange.value ? [...lastSuccessfulRange.value] : null;
		activePreset.value = previousPreset;
	} finally {
		if (token === overviewRequestToken) loading.value = false;
	}
};

const applyPreset = (preset: Exclude<DatePreset, 'custom'>) => {
	if (!overview.value?.window.hasData) return;
	const availableStart = overview.value.window.availableStartDate;
	const availableEnd = overview.value.window.availableEndDate;
	let start = availableEnd;
	if (preset === 'yesterday') start = literalYesterday();
	if (preset === '7') start = shiftDate(availableEnd, -6);
	if (preset === '30') start = shiftDate(availableEnd, -29);
	if (start < availableStart) start = availableStart;
	void loadOverview({ startDate: start, endDate: preset === 'yesterday' ? start : availableEnd }, preset);
};

const applyCustomRange = (range: string[] | null) => {
	if (!range || range.length !== 2) return;
	void loadOverview({ startDate: range[0], endDate: range[1] }, 'custom');
};

const retryOverview = () => {
	if (failedOverviewRequest) {
		void loadOverview(failedOverviewRequest.params, failedOverviewRequest.preset);
		return;
	}
	const [startDate, endDate] = dateRange.value ?? [];
	void loadOverview(startDate && endDate ? { startDate, endDate } : {}, activePreset.value);
};

const chartTextColor = () => themeConfig.value.isIsDark ? '#9fb3cd' : '#637590';
const renderCharts = async () => {
	await nextTick();
	if (!overview.value?.window.hasData) { disposeCharts(); return; }
	const theme = themeConfig.value.isIsDark ? 'dark' : undefined;
	if (flowChartRef.value && !flowChart) {
		flowChart = echarts.init(flowChartRef.value, theme);
		chartObserver.observe(flowChartRef.value);
	}
	if (activeChartRef.value && !activeChart) {
		activeChart = echarts.init(activeChartRef.value, theme);
		chartObserver.observe(activeChartRef.value);
	}
	const flowColor = themeConfig.value.isIsDark ? '#64afff' : '#2864ea';
	const activeColor = themeConfig.value.isIsDark ? '#35d4c5' : '#008c95';
	const gridColor = themeConfig.value.isIsDark ? '#283d58' : '#e4ebf5';
	const chartOptions = (color: string, dates: string[], seriesName: string, values: (number | null)[], minInterval?: number): echarts.EChartsOption => ({
		backgroundColor: 'transparent',
		grid: { top: 18, right: 42, bottom: 6, left: 20, containLabel: true },
		xAxis: {
			type: 'category', data: dates, boundaryGap: false, axisTick: { show: false },
			axisLine: { lineStyle: { color: gridColor } },
			axisLabel: { color: chartTextColor(), hideOverlap: true, margin: 13 },
		},
		yAxis: {
			type: 'value', minInterval,
			axisLabel: { color: chartTextColor() },
			splitLine: { lineStyle: { type: 'dashed', color: gridColor } },
		},
		series: [{
			name: seriesName, type: 'line', smooth: true, data: values,
			symbol: 'circle', symbolSize: 7,
			itemStyle: { color, borderWidth: 2, borderColor: themeConfig.value.isIsDark ? '#101f35' : '#fff' },
			lineStyle: { color, width: 3 },
			areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
				{ offset: 0, color: color + '5c' }, { offset: 1, color: color + '03' },
			]) },
		}],
	});
	flowChart?.setOption({
		...chartOptions(flowColor, overview.value.flowTrend.map((item) => item.statDate), '厅流水', overview.value.flowTrend.map((item) => decimalStringToChartNumber(item.totalFlow))),
		tooltip: {
			trigger: 'axis', confine: true, formatter: (params: any) => {
				const item = Array.isArray(params) ? params[0] : params;
				const raw = overview.value?.flowTrend[item?.dataIndex]?.totalFlow ?? '0.00';
				return `${item?.axisValue ?? ''}<br/>厅流水：¥ ${formatMoney(raw)}`;
			},
		},
	}, true);
	activeChart?.setOption({
		...chartOptions(activeColor, overview.value.activeAnchorTrend.map((item) => item.statDate), '活跃主播', overview.value.activeAnchorTrend.map((item) => item.activeAnchorCount), 1),
		tooltip: { trigger: 'axis', confine: true },
	}, true);
};

const resizeCharts = () => { flowChart?.resize(); activeChart?.resize(); };
// 展开侧栏和切换网格列数都会改变画布宽度，但不一定触发窗口 resize。
const chartObserver = new ResizeObserver(resizeCharts);
const disposeCharts = () => { chartObserver.disconnect(); flowChart?.dispose(); activeChart?.dispose(); flowChart = null; activeChart = null; };
const openRanking = (type: FlowDataHomeRankingType) => { rankingType.value = type; rankingOpen.value = true; };
const openDetail = (path: string) => { if (!overview.value?.window.hasData) return; void router.push({ path, query: { startDate: overview.value.window.startDate, endDate: overview.value.window.endDate } }); };

watch(() => themeConfig.value.isIsDark, () => { disposeCharts(); void renderCharts(); });
const canViewRanking = computed(() => !!overview.value?.window.hasData && !permissionDenied.value);
onMounted(() => { void loadOverview({}, '7'); });
onActivated(resizeCharts);
onBeforeUnmount(() => { overviewRequestToken++; disposeCharts(); });
</script>

<style scoped lang="scss">
.home-container {
	container-type: inline-size;
	> .overview {
		background: transparent;
		box-shadow: none;
		border: 0;
		overflow: visible;
		> :deep(.el-card__header) { padding: 3px 0 16px; border: 0; background: none; }
		> :deep(.el-card__body) { padding: 0; }
	}
}
.page-header, .panel-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	flex-wrap: wrap;
	gap: 10px;
}
.page-header {
	h3 { margin: 0 0 5px; font-size: 22px; letter-spacing: .02em; }
	p { color: var(--el-text-color-secondary); font-size: 12px; font-weight: 400; }
}
.date-actions {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-wrap: wrap;
	max-width: 100%;
	.el-button { margin: 0; padding-inline: 13px; }
	:deep(.el-date-editor) { width: 248px; max-width: 100%; flex-grow: 0; }
}
.overview-error { margin-bottom: 14px; }
.kpi-row, .content-row {
	display: grid;
	gap: 14px;
	margin-bottom: 14px;
}
.kpi-row { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.kpi-card, .panel-card {
	background: var(--el-bg-color);
	border: 1px solid var(--next-border-color-light);
	border-radius: var(--ads-radius);
	box-shadow: var(--ads-lift);
	padding: clamp(14px, 1.6cqw, 22px);
	min-width: 0;
}
.kpi-card {
	--accent: var(--ads-ink);
	&:nth-child(3) { --accent: #0ca697; }
	&:nth-child(4) { --accent: #8d73ec; }
	span {
		display: flex;
		align-items: center;
		justify-content: space-between;
		color: var(--el-text-color-regular);
		font-weight: 550;
	}
	.el-icon {
		order: 1;
		font-size: 17px;
		width: 30px;
		height: 30px;
		border-radius: 9px;
		color: var(--accent);
		background: color-mix(in srgb, var(--accent) 12%, transparent);
	}
	strong {
		display: block;
		margin: 6px 0;
		font-size: clamp(21px, 2.55cqw, 30px);
		letter-spacing: -.02em;
		overflow-wrap: anywhere;
	}
	small { color: var(--el-text-color-secondary); font-size: 12px; }
}
.flow-total {
	color: white;
	border-color: transparent;
	background:
		repeating-radial-gradient(ellipse 85% 130% at 105% 145%, transparent 0 10px, #98f1ff3b 11px, transparent 12px 17px),
		linear-gradient(117deg, #0a2352, #1542a7 65%, #0a91a7) border-box;
	span, small { color: #e4f4ff; }
	.el-icon { color: white; background: #ffffff26; }
}
.content-row {
	grid-template-columns: minmax(0, 1.7fr) minmax(325px, 1fr);
	&.activity { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); }
}
.panel-header {
	min-height: 30px;
	margin-bottom: 14px;
	strong {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		font-size: 16px;
		&::before {
			content: '';
			width: 4px;
			height: 15px;
			border-radius: 2px;
			background: linear-gradient(#32d6e5, var(--el-color-primary));
		}
	}
	.el-button { font-size: 13px; }
}
.chart { width: 100%; height: 254px; }
.panel-card :deep(.el-table) {
	.el-table__cell { padding-block: 9px; }
	.cell { font-size: 13px; padding-inline: 7px; }
	tr:nth-child(-n+3) > td:first-child .cell {
		margin-left: 6px;
		width: 24px;
		padding: 0;
		border-radius: 6px;
		text-align: center;
		font-weight: 650;
		background: var(--ads-tint);
		color: var(--ads-ink);
	}
	tr:first-child > td:first-child .cell { color: white; background: var(--el-color-primary); }
}
@container (max-width: 799px) {
	.kpi-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.content-row, .content-row.activity { grid-template-columns: minmax(0, 1fr); }
}
@container (max-width: 520px) {
	.kpi-row, .content-row { gap: 10px; margin-bottom: 10px; }
	.date-actions :deep(.el-date-editor) { width: 100%; }
	.kpi-card {
		padding: 12px;
		strong { font-size: clamp(16px, 4.7cqw, 21px); }
		.el-icon { width: 22px; height: 22px; font-size: 14px; }
	}
	.chart { height: 220px; }
}
@container (max-width: 330px) {
	.kpi-row { grid-template-columns: minmax(0, 1fr); }
}
</style>
