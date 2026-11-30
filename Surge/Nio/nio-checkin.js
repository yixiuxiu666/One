// NIO check-in for Surge iOS. No third-party calls or credential logging.
(() => {
  const key = 'nio_checkin_local_v1';
  const endpoint = /^https:\/\/app\.nio\.com\/n\/c\/award\/v2\/checkin\/?(?:\?[^#\r\n]*)?$/i;
  const omit = /^(?:host|content-length|connection|proxy-authorization|proxy-connection|transfer-encoding|te|trailer|upgrade|keep-alive|accept-encoding|expect)$/i;
  const notice = (subtitle, body = '') => $notification.post('蔚来签到', subtitle, body);
  const finish = (subtitle, body) => { notice(subtitle, body); $done(); };
  try {
    if (typeof $request !== 'undefined' && $request) {
      if ($request.method !== 'POST' || !endpoint.test($request.url)) return $done({});
      const headers = {};
      for (const [name, value] of Object.entries($request.headers || {})) {
        if (!omit.test(name) && /^[\w-]+$/.test(name) && !/^(?:__proto__|constructor|prototype)$/i.test(name) && typeof value === 'string') headers[name] = value;
      }
      const saved = { url: $request.url, headers };
      if (typeof $request.body === 'string') saved.body = $request.body;
      if ($persistentStore.write(JSON.stringify(saved), key)) {
        notice('已保存签到请求', '请关闭「蔚来签到 · 临时采集」，再手动测试定时脚本。');
      } else {
        notice('保存失败', '请检查 Surge 脚本日志。');
      }
      return $done({});
    }
    if (typeof $argument !== 'undefined' && $argument === 'clear') {
      const ok = $persistentStore.write('', key);
      return finish(ok ? '已清除本地签到资料' : '清除失败');
    }
    const raw = $persistentStore.read(key);
    if (!raw) return finish('未保存签到请求', '请先用临时采集模块手动签到一次。');
    const saved = JSON.parse(raw);
    if (!saved || typeof saved.url !== 'string' || !endpoint.test(saved.url) || !saved.headers || typeof saved.headers !== 'object') {
      return finish('本地签到资料无效', '请重新采集。');
    }
    const options = { url: saved.url, headers: saved.headers, timeout: 15, 'auto-redirect': false };
    if (typeof saved.body === 'string') options.body = saved.body;
    $httpClient.post(options, (error, response, data) => {
      if (error || !response) return finish('签到请求失败', '未收到有效响应，请检查网络。');
      const status = Number(response.status);
      if (status === 401 || status === 403) return finish('签到请求未获授权', '请确认 App 已登录，必要时重新采集。');
      if (!(status >= 200 && status < 300)) return finish('签到未确认', `HTTP ${status || '未知'}。`);
      let result;
      try { result = JSON.parse(data); } catch (_) {}
      if (!result || typeof result !== 'object') return finish('签到未确认', '响应不是预期的 JSON。');
      if (result.result_code === 'success') return finish('签到成功');
      if (result.result_code === 'credit_limit_reached') return finish('积分已达上限', '旧版接口中通常表示今天已签到，请在 App 内核对。');
      return finish('签到未确认', '请在 App 内核对；接口或登录状态可能已变化。');
    });
  } catch (_) {
    if (typeof $request !== 'undefined' && $request) {
      notice('采集失败');
      return $done({});
    }
    return finish('签到脚本出错', '请检查本地配置，必要时重新采集。');
  }
})();
