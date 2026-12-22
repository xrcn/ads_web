import request from '/@/utils/request';
import type { WorkSettings, WorkSettingsView } from './workSettings';

export interface HomeworkConfig { offlineGraceMinutes: number; allowRegistration: boolean; autoGrant: boolean; durationHours: number; dailyLimit: number; revision: number; description: string; defaultWorkSettings?: WorkSettings }
export interface Usage { day: string; confirmed: number; reserved: number; remaining: number }
export interface AdminOperation {
	state: string;
	action?: string;
	reason?: string;
	inProgress?: boolean;
	build?: number;
	updatedAt?: string;
	requestedAt?: string;
}

export interface VVReconnectStatus {
	currentState?: string;
	operation?: AdminOperation;
	sessionKey?: string; requestId?: string; expiresAt?: string; reason?: string; actorId?: number; canRequest: boolean;
	status: 'AVAILABLE' | 'OFFLINE' | 'UNSUPPORTED' | 'NOT_ALLOWED' | 'VV_READY' |
		'QUEUED' | 'CLAIMED' | 'EXPIRED' | 'BLOCKED' | 'FAILED' | 'SUCCEEDED';
}
export type CollectionMode = 'auto' | 'on' | 'off';
export interface CollectionStatus {
	mode: CollectionMode;
	revision: number;
	online: boolean;
	eligible: boolean;
	assigned: boolean;
	running: boolean;
	until?: number;
}
export interface GuardRecovery {
 status: 'waiting'|'blocked'|'ready'|'isolated'|'limited';
 reason: string;
 source?: string;
 scanned: number;
 verified: number;
 isolated: number;
 detailed?: boolean;
 syncPending?: number;
 imPending?: number;
 localPending: number;
 groupPending: number;
 groupResolved: number;
 groupConfirmed: number;
 groupNotSent: number;
 groupIsolated: number;
 groupReason?: string;
}
export interface AutoRunCheck {
 seq: number;
 phase: 'ready'|'waiting'|'blocked'|'paused'|'confirm'|'running'|'finished'|'stopped';
 reason?: string;
 failedAt?: number; lastFailure?: string; retryAt?: number;
 ads: boolean; vv: boolean; im: boolean;
 verified: boolean; incremental: boolean;
 sharing?: string; collection?: 'on'|'off';
 today: number; limit: number;
 total: number; filtered: number; directoryAt?: number;
 eligible: number; reviewedAt?: number; exclusion?: string;
}
export interface LoginTiming {
 runCheck?: AutoRunCheck;
 checkedAt?: number;
 recovery?: GuardRecovery;
	receivedAt: string;
	steps: [number,number][];
}
export interface HomeworkUser {
	localConfirmed?: number;
	localCheckedAt?: number;
	loginTiming?: LoginTiming;
	collection?: CollectionStatus;
	update?: { required: boolean; minimumBuild: number; effectiveAt: number; reason: string };
	id: number; registrationId: string; sex: number | null; vvAccount: string; nickname: string; avatarUrl: string; virtualRoleSex: number | null; profileSource: string;
	status: number; expiresAt: string | null; dailyLimit: number; revision: number; remark: string; hasPassword: boolean;
	softwareOnline: boolean; vvReady: boolean; createdAt: string; lastLoginAt: string; lastActiveAt: string | null; offlineAt: string | null; offlineReason: string;
	clientVersion: string; buildId: string; ip: string; totalSuccess: number; usage: Usage; authorization: { status: string; allowed: boolean };
	transferredTo?: { vvAccount: string; nickname: string };
	ipRegion?: string;
	vvReconnect?: VVReconnectStatus;
}
export interface Audit { id: number; actorId: number; event: string; detail: string; at: string }
interface Response<T> { code: number; message: string; data: T }
export interface UserQuery { keyword: string; status: string; online: string; authorization: string; pageNum: number; pageSize: number; sortBy?: string; sortOrder?: 'ascending' | 'descending' | '' }
const prefix = '/api/v1/system/vvHomework';
const get = <T>(path: string, params: object, signal?: AbortSignal) => request({ url: prefix + path, method: 'get', params, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<T>>;
const write = <T>(path: string, method: 'put' | 'post', data: object, signal?: AbortSignal) => request({ url: prefix + path, method, data, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<Response<T>>;
export const changeCollection = (user: HomeworkUser, mode: 'on' | 'off', signal: AbortSignal) =>
	write<CollectionStatus>('/user/collection', 'put', { userId: user.id, registrationId: user.registrationId, revision: user.collection?.revision, mode }, signal);
export const getHomeworkConfig = (signal?: AbortSignal) => get<HomeworkConfig>('/config', {}, signal);
export const saveHomeworkConfig = (data: HomeworkConfig, signal?: AbortSignal) => write('/config', 'put', data, signal);
export const listHomeworkUsers = (params: UserQuery, signal?: AbortSignal) => get<{ list: HomeworkUser[]; total: number }>('/user/list', params, signal);
export const getHomeworkUser = (id: number, signal?: AbortSignal) => get<HomeworkUser>('/user/detail', { id }, signal);
export const getHomeworkWorkSettings = (id: number, signal?: AbortSignal) => get<WorkSettingsView | null>('/user/work-settings', { id, includeDraft: true }, signal);
export const saveHomeworkWorkSettings = (data: { userId: number; registrationId: string; revision: number; settings: WorkSettings }, signal?: AbortSignal) =>
	write<WorkSettingsView>('/user/work-settings/edit', 'put', data, signal);
export const getHomeworkAudit = (id: number, pageNum: number, signal?: AbortSignal) => get<{ list: Audit[]; total: number }>('/user/audit', { id, pageNum, pageSize: 20 }, signal);
export const saveHomeworkAuthorization = (data: Pick<HomeworkUser, 'registrationId' | 'id' | 'revision' | 'status' | 'expiresAt' | 'dailyLimit' | 'remark'>, signal?: AbortSignal) => write('/user/authorization', 'put', data, signal);
export const setHomeworkStatus = (u: HomeworkUser, signal?: AbortSignal) => write('/user/status', 'put', { registrationId: u.registrationId, id: u.id, revision: u.revision, status: u.status ? 0 : 1 }, signal);
export const logoutHomeworkUser = (u: HomeworkUser, signal?: AbortSignal) => write('/user/logout', 'post', { registrationId: u.registrationId, id: u.id, revision: u.revision }, signal);
export const requestHomeworkVVReconnect = (u: HomeworkUser, sessionKey: string, signal?: AbortSignal) =>
	write<VVReconnectStatus>('/user/reconnect', 'post', { registrationId: u.registrationId, id: u.id, revision: u.revision, sessionKey }, signal);
export const viewHomeworkPassword = (id: number, signal?: AbortSignal, registrationId?: string) => write<{ password: string }>('/user/password', 'post', { id,registrationId }, signal);

export function beijingTime(value: string | null): string { return value ? new Date(value).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai', hour12: false }) : '—'; }
export const authorizationNames: Record<string, string> = { PENDING: '待授权', VALID: '有效', EXPIRED: '已到期', DISABLED: '已停用' };

export function homeworkError(error: unknown): string { const value = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message; return typeof value === 'string' ? value : '请求未完成，请检查连接后重试。'; }

export const deleteHomeworkUser = (data: { registrationId: string; id: number; revision: number; confirmationAccount: string }, signal?: AbortSignal) => write('/user/delete', 'post', data, signal);
