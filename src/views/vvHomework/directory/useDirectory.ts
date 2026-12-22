import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, shallowRef, watch } from 'vue';
import { auth } from '/@/utils/authFunction';
import { useUserInfo } from '/@/stores/userInfo';
import { homeworkError } from '/@/api/vvHomework';
import {
	directoryCounts, directoryPage, type DirectoryCursor, type DirectoryQuery, type DirectorySummary, type DirectoryUser,
} from '/@/api/vvHomework/directory';

export function emptyQuery(): DirectoryQuery {
	return { anchorFilter: '', newUser: '', vipType: '', nobleId: '', id: '', nickname: '', region: '', source: '', sex: 0, order: 'seen', ascending: false, online: false, minScore: '' };
}

export const yesNo = [['', '不限'], ['yes', '是'], ['no', '否']];
export const vipItems = [
	['', '全部'], ['active', '已开通 VIP'], ['0', '未开通 VIP'], ['30', '月度会员'],
	['90', '季度会员'], ['180', '半年度会员'], ['360', '年度会员'],
];
export const nobleItems = [
	['', '全部'], ['active', '已开通贵族'], ['0', '无贵族'],
	...Array.from({ length: 6 }, (_, i) => [String(i + 1), '贵族 ' + (i + 1) + ' 级']), ['200', '神贵族'],
];
export const memberName = (list: string[][], value?: number) => list.find(([id]) => id === String(value))?.[1] || '未核验';
export const evidenceText = (value?: number, expired?: boolean) => expired ? '未核验' : value === 1 ? '是' : value === 0 ? '否' : '未核验';
export const anchorText = (value?: string, expired?: boolean) => evidenceText(value === 'SIGNED' ? 1 : value === 'NONE' ? 0 : undefined, expired);
export const refreshReason = (code: string) => ({
	missing: '部分字段未返回或未公开', unavailable: '未取得有效资料', restricted: '资料受限或身份未核实',
	timeout: '查询超时或连接异常', busy: '正常采集或作业优先，稍后重试',
} as Record<string, string>)[code] || '暂无原因';
export const refreshState = (code?: string) => ({
	pending: '等待补采', active: '补采中', done: '已完整补采', partial: '部分补齐', failed: '失败待重试', expired: '待定期复核',
} as Record<string, string>)[code || 'pending'] || '等待补采';

export const sources = [
	{ key: 'online', label: '热度列表', flag: 1 }, { key: 'gift', label: '送礼', flag: 2 },
	{ key: 'wealth', label: '豪客榜', flag: 4 }, { key: 'heart', label: '心动榜', flag: 8 },
	{ key: 'report', label: '豪客日报', flag: 16 },
];
export const numberText = (value?: string | number | null) =>
	value == null || value === '' ? '—' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
	timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
export const timeText = (value?: number) => value ? dateFormat.format(value) : '—';
export const sexText = (sex: number | null) => sex === 1 ? '男' : sex === 2 ? '女' : '未核验';
export function requestError(e: unknown) {
	const status = (e as { response?: { status?: number } })?.response?.status;
	if (status === 403) return '当前账号没有查看权限';
	return homeworkError(e);
}

export function useDirectory() {
	const prefix = 'api/v1/system/vvHomework/directory/';
	const canRead = computed(() => auth(prefix + 'page'));
	const canCount = computed(() => auth(prefix + 'counts'));
	const canDetail = computed(() => auth(prefix + 'detail'));
	const user = useUserInfo();
	const draft = ref(emptyQuery());
	const active = shallowRef(emptyQuery());
	const selected = ref('');
	const rows = shallowRef<DirectoryUser[]>([]);
	const summary = shallowRef<DirectorySummary>();
	const loading = ref(false);
	const countError = ref('');
	const pageError = ref('');
	const invalid = ref('');
	const page = ref(1);
	const next = shallowRef<DirectoryCursor>();
	const history: (DirectoryCursor | undefined)[] = [undefined];
	let pageRequest: AbortController | undefined;
	let statsRequest: AbortController | undefined;
	let timer: number | undefined;
	let running = false;
	let polls = 0;

	function pauseCounts() {
		window.clearTimeout(timer);
		statsRequest?.abort();
	}
	async function refreshCounts(force = false) {
		pauseCounts();
		if (!running || document.hidden || !canRead.value || !canCount.value) return;
		const req = statsRequest = new AbortController();
		countError.value = '';
		try {
			const { data } = await directoryCounts(active.value, force, req.signal);
			if (req.signal.aborted) return;
			summary.value = data;
			const pending = data.progressState === 'pending' || [data.total, data.matched].some(v => ['pending', 'refreshing'].includes(v.state));
			polls = pending ? polls + 1 : 0;
			if (polls > 18) {
				countError.value = '统计用时较长，请稍后重试';
				return;
			}
			const wait = pending ? Math.min(8000, polls * 2000) : 60000;
			timer = window.setTimeout(() => refreshCounts(), wait);
		} catch (e) {
			if (!req.signal.aborted) {
				if ((e as any)?.response?.status === 403) summary.value = undefined;
				countError.value = requestError(e);
			}
		}
	}
	function retryCounts() {
		polls = 0;
		refreshCounts(true);
	}
	async function load(target = 1) {
		if (!running || !canRead.value || target < 1 || target > history.length) return;
		pageRequest?.abort();
		const req = pageRequest = new AbortController();
		loading.value = true;
		pageError.value = '';
		page.value = target;
		next.value = undefined;
		rows.value = [];
		try {
			const { data } = await directoryPage(active.value, history[target - 1], req.signal);
			if (req.signal.aborted) return;
			rows.value = data.list;
			next.value = data.next;
			history.length = target;
			if (data.next) history.push(data.next);
		} catch (e) {
			if (!req.signal.aborted) {
				pageError.value = requestError(e);
				if ((e as any)?.response?.status === 403) {
					pauseCounts();
					summary.value = undefined;
					countError.value = '当前无查看权限';
				}
			}
		} finally {
			if (!req.signal.aborted) loading.value = false;
		}
	}
	function search(force = false) {
		const q = { ...draft.value };
		q.minScore = q.minScore.replace(/[,，\s]/g, '').replace(/^0+(?=\d)/, '');
		invalid.value = '';
		if (q.id && (!/^[0-9]{1,20}$/.test(q.id) || /^0+$/.test(q.id))) invalid.value = 'VV 号请输入 1 至 20 位数字';
		else if (q.minScore && (!/^\d{1,19}$/.test(q.minScore) || (q.minScore.length === 19 && q.minScore > '9223372036854775807')))
			invalid.value = '今日贡献请输入有效的非负整数';
		else if ((q.minLevel ?? 0) > (q.maxLevel ?? Infinity) || (q.minPlatform ?? 0) > (q.maxPlatform ?? Infinity))
			invalid.value = '等级下限不能高于上限';
		if (invalid.value) return;
		selected.value = '';
		if (JSON.stringify(active.value) !== JSON.stringify(q)) summary.value = undefined;
		active.value = q;
		history.length = 1;
		polls = 0;
		load();
		refreshCounts(force);
	}
	function reset() {
		draft.value = emptyQuery();
		search();
	}
	function visibilityChanged() {
		if (document.hidden) pauseCounts();
		else { polls = 0; refreshCounts(); }
	}
	function start() {
		if (running) return;
		running = true;
		document.addEventListener('visibilitychange', visibilityChanged);
		search();
	}
	function stop() {
		running = false;
		document.removeEventListener('visibilitychange', visibilityChanged);
		pageRequest?.abort();
		pauseCounts();
		selected.value = '';
		rows.value = [];
		summary.value = undefined;
		history.length = 1;
		next.value = undefined;
	}
	watch(() => [user.userInfos.id, canRead.value, canCount.value, canDetail.value], () => {
		if (running) { stop(); draft.value = emptyQuery(); start(); }
	});
	onMounted(start);
	onActivated(start);
	onDeactivated(stop);
	onBeforeUnmount(stop);
	return {
		draft, selected, rows, summary, loading, invalid, countError, pageError, page, next,
		canRead, canCount, canDetail, search, reset, load, retryCounts,
	};
}
