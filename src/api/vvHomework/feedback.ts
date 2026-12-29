import request from '/@/utils/request';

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
	const { data } = await request({ url: prefix + '/image', method: 'get', params: { id, position }, responseType: 'blob', signal });
	if (!(data instanceof Blob) || (data.type !== 'image/png' && data.type !== 'image/jpeg')) throw new Error('截图不存在或无法查看。');
	return data;
}
