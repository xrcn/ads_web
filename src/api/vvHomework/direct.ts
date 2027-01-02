import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { Session } from '/@/utils/storage';

export const vvManagementPrefix = '/api/v1/system/vvHomework/';
const origin = 'https://ads-api.xrc666.com';
const idPattern = /^[a-f0-9]{32}$/;
const encoder = new TextEncoder();
const transport: RequestInit = { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' };

function hex(bytes: Uint8Array) {
	return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

function jsonBytes(value: unknown) {
	return Uint8Array.from(encoder.encode(JSON.stringify(value))).buffer;
}

async function digest(bytes: ArrayBuffer) {
	return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

function failure(message: string, status = 0, submitted = false, loginExpired = false) {
	// 不向错误对象附带票据、原请求或服务器原始响应。
	return Object.assign(new Error(message), {
		config: { __skipGlobalErrorMessage: true },
		response: { status, data: { message } },
		vvSubmitted: submitted,
		vvLoginExpired: loginExpired,
	});
}

async function prepare(config: InternalAxiosRequestConfig) {
	const method = (config.method || 'GET').toUpperCase();
	const path = config.url || '';
	const action = path.slice(vvManagementPrefix.length);
	const preflight = action === 'release/preparation-oss-v3';
	if (preflight && (method !== 'POST' || config.params != null)) throw failure('预检请求范围无效。');
	if (!path.startsWith(vvManagementPrefix) || (!preflight && !/^[a-z-]+(?:\/[a-z-]+)*$/.test(action)) ||
		action === 'user/delete' || action.startsWith('access/') || !['GET', 'PUT', 'POST'].includes(method)) {
		throw failure('此操作未开放。');
	}
	const serializer = config.paramsSerializer;
	const serialize = typeof serializer === 'function' ? serializer : serializer?.serialize;
	const query = config.params == null ? '' : serialize?.(config.params);
	if (typeof query !== 'string') throw failure('查询参数无效。');
	const resource = path + (query ? '?' + query : '');
	const url = new URL(resource, origin);
	if (url.origin !== origin || url.pathname + url.search !== resource) throw failure('请求地址无效。');
	const release = action.startsWith('release/');
	const write = method !== 'GET' && !action.startsWith('directory/');
	const headers: Record<string, string> = {};
	const operation = config.headers.get('x-release-operation');
	const source = config.headers.get('x-release-source');
	if (release && write) {
		if (typeof operation !== 'string' || !idPattern.test(operation)) throw failure('缺少发行操作编号。');
		headers['x-release-operation'] = operation;
	} else if (operation != null) throw failure('操作编号与请求不符。');
	if (source != null) {
		if (action !== 'release/publish' || !write || typeof source !== 'string' || !idPattern.test(source)) throw failure('来源编号与请求不符。');
		headers['x-release-source'] = source;
	}
	let operationId = headers['x-release-operation'] || hex(crypto.getRandomValues(new Uint8Array(16)));
	if (action === 'codes/generate') {
		if (typeof config.data?.requestId !== 'string' || !idPattern.test(config.data.requestId)) throw failure('授权码申请编号无效。');
		operationId = config.data.requestId;
	}
	let body: ArrayBuffer | undefined;
	if (method !== 'GET') {
		const type = config.headers.get('content-type');
		if (config.data instanceof Blob) {
			if (action !== 'release/upload' || (type !== 'application/zip' && type !== 'application/octet-stream')) throw failure('上传格式无效。');
			headers['content-type'] = type;
			body = await config.data.arrayBuffer();
		} else {
			if (!config.data || typeof config.data !== 'object') throw failure('管理请求正文无效。');
			headers['content-type'] = 'application/json';
			body = jsonBytes(config.data);
		}
	} else if (config.data != null) throw failure('查询不能携带正文。');
	const bodySHA256 = await digest(body ?? new ArrayBuffer(0));
	// 授权码表单刷新后会生成新申请号。仅本地防重复键按业务参数归并，签发仍绑定完整原文。
	const intent = action === 'codes/generate'
		? [config.data.kind, config.data.count, config.data.deadline]
		: bodySHA256;
	const preparationBody = preflight && body ? new TextDecoder('utf-8', { fatal: true }).decode(body) : undefined;
	return { scope: { method, resource, operationId, bodySHA256, headers, preparationBody }, release, write, body, intent };
}

async function issue(scope: Awaited<ReturnType<typeof prepare>>['scope'], signal: AbortSignal, token: string) {
	const issuer = new URL(String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '') + vvManagementPrefix + 'access/issue', window.location.origin);
	if (issuer.protocol !== 'https:' || issuer.origin === origin || issuer.username || issuer.password || issuer.search || issuer.hash) throw failure('管理登录地址无效。');
	const response = await fetch(issuer, {
		...transport, method: 'POST', signal, body: JSON.stringify(scope),
		headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
	});
	const grant = await response.json();
	if (response.status === 401 || grant?.code === 401) {
		throw failure('登录状态已变化，请重新登录或刷新页面。', 401, false, Session.get('token') === token);
	}
	const ticket = grant?.data?.ticket;
	if (response.status !== 200 || grant?.code !== 0 || typeof ticket !== 'string' || !/^[!-~]{1,8192}$/.test(ticket)) {
		throw failure('未取得本次操作权限，尚未提交。', response.status);
	}
	return ticket;
}

function checkPending(key: string) {
	const existing = localStorage.getItem(key);
	if (existing) {
		const number = idPattern.test(existing) ? ' ' + existing : '';
		throw failure('操作' + number + ' 的结果尚未核实，请核对原记录，勿重复提交。');
	}
}

export interface RejectionLookup {
	id: string;
	action: string;
	class: 'android' | 'pc';
	release?: string;
}

export const directVVRequest: AxiosAdapter = async config => {
	const cancellation = new AbortController();
	const stop = () => cancellation.abort();
	const signal = cancellation.signal;
	config.signal?.addEventListener?.('abort', stop);
	const timer = setTimeout(stop, config.timeout || 50000);
	let submitted = '';
	let lookup: RejectionLookup | undefined;
	try {
		const token = Session.get('token');
		const user = Session.get('userInfo')?.id;
		if (!Number.isSafeInteger(user) || user < 1 || !token) throw failure('请重新登录 ADS 管理后台。');
		const { scope, release, write, body, intent } = await prepare(config);
		const { method, resource, operationId, headers } = scope;
		// 发行管理已有按操作人保存、按原号读取的账本。普通写只在浏览器保留摘要键和编号。
		let key = '';
		if (write && !release) {
			const fingerprint = await digest(jsonBytes([method, resource, intent]));
			key = 'vv-admin-pending:' + user + ':' + fingerprint;
			checkPending(key);
		}
		const current = () => {
			if (signal.aborted || config.signal?.aborted) throw failure('已取消请求。');
			if (Session.get('userInfo')?.id !== user || Session.get('token') !== token) throw failure('登录状态已变化，请刷新页面。');
		};
		current();
		const ticket = await issue(scope, signal, token);
		current();
		if (key) {
			checkPending(key);
			localStorage.setItem(key, operationId);
			if (localStorage.getItem(key) !== operationId) throw failure('无法保存操作编号，尚未提交。');
		}
		if (write) submitted = operationId;
		const response = await fetch(origin + resource, {
			...transport, method, body, signal,
			headers: { ...headers, 'X-VV-Admin-Ticket': ticket, 'X-VV-Operation-ID': operationId },
		});
		const answer = config.responseType === 'blob' ? { code: 0, data: await response.blob() } : await response.json();
		current();
		if (response.status !== 200 || answer?.code !== 0) {
			if (!write) throw failure(response.status === 403 ? '无权查看此项内容。' : '查询未完成，请核对访问权限和服务状态。', response.status);
			// 权威端返回业务错误只能触发原号查询。它本身不能证明操作未执行。
			if (release && answer?.code === -1 && [400, 403, 409, 413].includes(response.status)) {
				const url = new URL(resource, origin);
				const action = url.searchParams.get('operation') === 'notes' ? 'notes' : url.pathname.substring(url.pathname.lastIndexOf('/') + 1);
				const build = action === 'notes' ? config.data?.build : config.data?.sequence;
				lookup = { id: operationId, action, class: url.searchParams.get('platform') === 'android' ? 'android' : 'pc' };
				if (Number.isSafeInteger(build) && build > 0) lookup.release = String(build);
			}
			throw failure('管理操作未确认。');
		}
		if (key && localStorage.getItem(key) === operationId) localStorage.removeItem(key);
		if (body && config.onUploadProgress) config.onUploadProgress({ loaded: body.byteLength, total: body.byteLength, bytes: body.byteLength, lengthComputable: true });
		return { data: answer, status: response.status, statusText: response.statusText, headers: {}, config };
	} catch (error) {
		if (submitted && config.url === vvManagementPrefix + 'release/preparation-oss-v3') {
			throw failure('预检响应未确认，请核对操作号 ' + submitted + '。', 0, true);
		}
		if (submitted) throw Object.assign(failure('操作 ' + submitted + ' 的结果尚未核实，请按原编号核账，勿重复提交。', 0, true), { vvLookup: lookup });
		if (error instanceof Error && 'vvSubmitted' in error) throw error;
		throw failure('未能完成管理请求，请检查登录状态、连接与浏览器存储。');
	} finally {
		clearTimeout(timer);
		config.signal?.removeEventListener?.('abort', stop);
	}
};
