import request from '/@/utils/request';
import { Session } from '/@/utils/storage';

export interface WorkOverviewUser {
	id: number;
	registrationId: string;
}

export interface WorkStatusView {
	automaticEnabled?: boolean;
	cursor?: string;
	activity?: string;
	state: 'RUNNING' | 'PAUSED' | 'STOPPED' | 'OFFLINE' | 'UNREPORTED';
	mode?: 'automatic' | 'designated';
	reportedAt?: string;
}

export interface WorkTemplateMedia {
	digest: string;
	format: string;
	size: number;
}

export interface WorkTemplateItem {
	kind: 'TEXT' | 'IMAGE' | 'VOICE';
	text?: string;
	name?: string;
	duration?: number;
	missing?: boolean;
	media?: WorkTemplateMedia;
}

export interface WorkTemplate {
	id: string;
	name: string;
	items: WorkTemplateItem[];
}

export interface WorkTemplateView {
	state: 'UNREPORTED' | 'SYNCING' | 'SYNCED';
	version?: string;
	syncedAt?: string;
	snapshot: { templates: WorkTemplate[]; disabledTemplates?: WorkTemplate[]; designated?: WorkTemplate };
}

export const workOverviewPrefix = '/api/v1/system/vvHomework/user';

const getOverview = <T>(path: string, user: WorkOverviewUser & { after?: string }, signal: AbortSignal) =>
	request({ url: workOverviewPrefix + path, method: 'get', params: user, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<{ data: T }>;

export const getWorkStatus = (user: WorkOverviewUser, signal: AbortSignal, after = '') => getOverview<WorkStatusView>('/work-status', { ...user, after }, signal);
export const getWorkTemplates = (user: WorkOverviewUser, signal: AbortSignal) => getOverview<WorkTemplateView>('/templates', user, signal);

const mediaTypes = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/bmp', 'audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/amr']);

export async function getWorkTemplateMedia(user: WorkOverviewUser, version: string, media: WorkTemplateMedia, signal: AbortSignal): Promise<Blob> {
	const token = Session.get('token');
	if (!token) throw new Error('请登录管理后台后再查看素材。');
	const base = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
	const query = new URLSearchParams({ id: String(user.id), registrationId: user.registrationId, version, digest: media.digest });
	const response = await fetch(`${base}${workOverviewPrefix}/template-media?${query}`, {
		headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error', signal,
	});
	if (!response.ok || !mediaTypes.has(response.headers.get('Content-Type') || '')) throw new Error('素材不存在或无法查看。');
	const blob = await response.blob();
	if (blob.size !== media.size) throw new Error('素材内容不完整。');
	return blob;
}
