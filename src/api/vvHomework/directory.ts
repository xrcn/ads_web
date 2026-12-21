import request from '/@/utils/request';

export interface DirectoryCursor {
	id: string;
	key: string;
}
export interface DirectoryQuery {
	anchorFilter: string;
	newUser: string;
	vipType: string;
	nobleId: string;
	minAge?: number;
	minAchievementLevel?: number;
	id: string;
	nickname: string;
	source: string;
	region: string;
	sex: number;
	order: 'seen' | 'online' | 'level' | 'score';
	ascending: boolean;
	online: boolean;
	minLevel?: number;
	maxLevel?: number;
	minPlatform?: number;
	maxPlatform?: number;
	minScore: string;
}
export interface DirectoryUser {
	isNew?: number;
	newExpired?: boolean;
	guildExpired?: boolean;
	newAt?: number;
	guildAt?: number;
	refreshReason?: string;
	refreshState?: string;
	checkedAt?: number;
	dueAt?: number;
	id: string;
	nickname: string;
	avatar: string;
	sex: number | null;
	region: string;
	wealth: number | null;
	level: number | null;
	sources: number;
	seenAt: number;
	onlineAt: number;
	recent: boolean;
	giftAt: number;
	giftValue: string;
	score: string;
	firstAt?: number;
	room?: string;
	age?: number;
	guild?: string;
	vip?: number;
	noble?: number;
	charm?: number;
	achievement?: number;
	signature?: string;
}
export interface DirectorySource {
	kind: string;
	room: string;
	period: string;
	start: string;
	score: string;
	rank: number | null;
	at: number;
}
export interface DirectoryCount {
	value?: number;
	state: 'ready' | 'refreshing' | 'pending' | 'failed' | 'stale';
	asOf?: number;
}
export interface RefreshProgress {
	tracked: number;
	done: number;
	partial: number;
	active: number;
	expired: number;
	failed: number;
	asOf: number;
	reasons: Record<string, number>;
}
export interface DirectorySummary {
	progress?: RefreshProgress;
	progressState?: 'ready' | 'pending' | 'failed';
	total: DirectoryCount;
	matched: DirectoryCount;
}
export interface DirectoryDetail {
	user: DirectoryUser;
	sources?: DirectorySource[];
}
interface DirectoryPage {
	list: DirectoryUser[];
	next?: DirectoryCursor;
}
function read<T>(action: 'page' | 'detail' | 'counts', data: object, signal: AbortSignal) {
	return request({
		url: '/api/v1/system/vvHomework/directory/' + action,
		method: 'post', data, signal, timeout: 8000, __skipGlobalErrorMessage: true,
	} as any) as unknown as Promise<{ data: T }>;
}

export const directoryPage = (query: DirectoryQuery, after: DirectoryCursor | undefined, signal: AbortSignal) =>
	read<DirectoryPage>('page', { ...query, after }, signal);
export const directoryCounts = (query: DirectoryQuery, refresh: boolean, signal: AbortSignal) =>
	read<DirectorySummary>('counts', { ...query, refresh }, signal);
export const directoryDetail = (id: string, signal: AbortSignal) => read<DirectoryDetail>('detail', { id }, signal);
