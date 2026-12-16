function clearSession(reason = 'expired') {
  try {
    localStorage.removeItem('lf_token');
    localStorage.removeItem('lf_user');
    window.dispatchEvent(new CustomEvent('lf:unauthorized', { detail: { reason } }));
  } catch { /* Сессия очистится при следующей загрузке страницы. */ }
}

export async function apiRequest(url, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const method = options.method || 'GET';

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      response: { ok: false, status: 0 },
      data: { message: 'Нет подключения к интернету. Проверьте сеть и повторите попытку.' },
    };
  }

  let response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      ...options,
      headers: {
        ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch (networkErr) {
    console.error(`[LightFrame API] Сетевая ошибка ${method} ${url}:`, networkErr);
    return {
      response: { ok: false, status: 0 },
      data: { message: 'Сервер недоступен или пропало соединение с интернетом. Попробуйте позже.' },
    };
  }

  const isAuthEndpoint = url === '/login' || url === '/register' || url.startsWith('/password-reset');
  if (response.status === 401 && !isAuthEndpoint) {
    clearSession('expired');
  }

  let data = {};
  try {
    data = await response.json();
  } catch (parseErr) {
    console.error(`[LightFrame API] Неожиданный ответ ${response.status} на ${method} ${url}:`, parseErr);
    if (response.status === 401) {
      data.message = 'Сессия истекла. Войдите в аккаунт заново.';
    } else if (response.status === 413) {
      data.message = 'Файл слишком большой. Уменьшите размер изображения и попробуйте снова.';
    } else {
      data.message =
        response.status >= 500
          ? 'Технические неполадки на сервере. Повторите попытку позже.'
          : 'Не удалось выполнить запрос. Повторите попытку позже.';
    }
  }

  if (response.status === 401 && !isAuthEndpoint && !data.message) {
    data.message = 'Сессия истекла. Войдите в аккаунт заново.';
  }

  if (!response.ok) {
    console.error(`[LightFrame API] Ошибка ${response.status} на ${method} ${url}:`, data?.message || '');
  }

  return { response, data };
}
