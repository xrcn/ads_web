import axios, { AxiosInstance } from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Session } from '/@/utils/storage';
import qs from 'qs';
import { directVVRequest, vvManagementPrefix } from '/@/api/vvHomework/direct';

// 配置新建一个 axios 实例
const service: AxiosInstance = axios.create({
	baseURL: import.meta.env.VITE_API_URL,
	timeout: 50000,
	headers: { 'Content-Type': 'application/json' },
	paramsSerializer: {
		serialize(params) {
			return qs.stringify(params, { allowDots: true,arrayFormat: 'brackets' });
		},
	},
});

let isRelogin = false;

function showLoginExpired() {
	isRelogin = true;
	ElMessageBox.alert('登录状态已过期，请重新登录', '提示', {confirmButtonText:'确定'})
		.then(() => {
			Session.clear();
			window.location.href = import.meta.env.BASE_URL;
		})
		.catch(() => {})
		.finally(() => {
			isRelogin = false;
		});
}

// 添加请求拦截器
service.interceptors.request.use(
	(config) => {
		// 只有正式版本中心使用深圳 ADS 会话。其余 VV 接口保留原有票据链路。
		const center = config.params?.operation === 'center' && (
			(config.method === 'get' && config.url === vvManagementPrefix + 'release/list') ||
			(config.method === 'post' && config.url === vvManagementPrefix + 'release/publish')
		);
		if (center && config.baseURL !== import.meta.env.VITE_API_URL) throw Error('版本管理请求地址无效');
		if (!center && config.url?.startsWith(vvManagementPrefix)) {
			// 在普通 ADS 鉴权和正文转换前分流，票据绑定的字节由直连传输一次生成。
			// 由直连层处理取消。否则 Axios 会抹去业务请求是否已送出的信息。
			const signal = config.signal;
			config.signal = undefined;
			config.adapter = input => directVVRequest({ ...input, signal });
			config.transformRequest = [];
			(config as any).__skipGlobalErrorMessage = true;
			(config as any).__retriedAfterTokenRefresh = true;
			return config;
		}
		(config as any).__requestToken = Session.get('token');
		// 在发送请求之前做些什么 token
		if (Session.get('token')) {
			config.headers!['Authorization'] = `Bearer ${Session.get('token')}`;
		}
		return config;
	},
	(error) => {
		// 对请求错误做些什么
		return Promise.reject(error);
	}
);

// 添加响应拦截器
service.interceptors.response.use(
	(response) => {
		// 对响应数据做点什么
		const res = response.data;
		const code = response.data.code
		if (code === 401) {
			const config = response.config as any;
			const requestToken = config.__requestToken;
			const currentToken = Session.get('token');
			if (requestToken && currentToken && requestToken !== currentToken && !config.__retriedAfterTokenRefresh) {
				config.__retriedAfterTokenRefresh = true;
				return service(config);
			}
			if (isRelogin) return Promise.reject(new Error('登录状态已过期'));
			showLoginExpired();
		} else if (code !== 0) {
			if (!(response.config as any).__skipGlobalErrorMessage) ElMessage.error(res.message)
			return Promise.reject(new Error(res.message))
		} else {
			return res
		}
	},
	(error) => {
		// 对响应错误做点什么
		if (error.vvLoginExpired && !isRelogin) showLoginExpired();
		if ((error.config as any)?.__skipGlobalErrorMessage) return Promise.reject(error);
		if (error.message.indexOf('timeout') != -1) {
			ElMessage.error('网络超时');
		} else if (error.message == 'Network Error') {
			ElMessage.error('网络连接错误');
		} else {
			if (error.response.data) ElMessage.error(error.response.statusText);
			else ElMessage.error('接口路径找不到');
		}
		return Promise.reject(error);
	}
);

// 导出 axios 实例
export default service;
