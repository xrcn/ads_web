import request from '/@/utils/request';
import { Session } from '/@/utils/storage';

export interface HomeworkFeedback {
	id: number;
	vvAccount: string;
	content: string;
	reply: string;
	clientVersion: string;
	buildId: string;
	createdAt: string | null;
	repliedAt: string | null;
	screenshotCount?: number;
}

export interface HomeworkFeedbackQuery {
	vvAccount: string;
	status: '' | 'pending' | 'replied';
	pageNum: number;
}

interface FeedbackPage {
	list: HomeworkFeedback[];
	total: number;
	pageNum: number;
	pageSize: number;
}

const prefix = '/api/v1/system/vvHomework/feedback';

export const listHomeworkFeedback = (params: HomeworkFeedbackQuery, signal?: AbortSignal) =>
	request({ url: prefix + '/list', method: 'get', params, signal, __skipGlobalErrorMessage: true } as any) as unknown as Promise<{ data: FeedbackPage }>;

export const replyHomeworkFeedback = (data: { id: number; reply: string }, signal?: AbortSignal) =>
	request({ url: prefix + '/reply', method: 'post', data, signal, __skipGlobalErrorMessage: true } as any);

export async function getHomeworkFeedbackScreenshot(id: number, position: number, signal?: AbortSignal): Promise<Blob> {
	const token = Session.get('token');
	if (!token) throw new Error('请登录 ADS 后台后再查看截图。');
	const base = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
	const query = new URLSearchParams({ id: String(id), position: String(position) });
	const response = await fetch(`${base}${prefix}/image?${query}`, {
		headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', redirect: 'error', signal,
	});
	const type = response.headers.get('Content-Type');
	if (!response.ok || (type !== 'image/png' && type !== 'image/jpeg')) throw new Error('截图不存在或无法查看。');
	return response.blob();
}
