import request from '/@/utils/request';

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
	const params = { id: user.id, registrationId: user.registrationId, version, digest: media.digest };
	const { data: blob } = await request({ url: workOverviewPrefix + '/template-media', method: 'get', params, responseType: 'blob', signal });
	if (!(blob instanceof Blob) || !mediaTypes.has(blob.type)) throw new Error('素材不存在或无法查看。');
	if (blob.size !== media.size) throw new Error('素材内容不完整。');
	return blob;
}
