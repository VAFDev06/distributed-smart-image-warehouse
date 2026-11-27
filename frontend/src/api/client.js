// Smart Image Warehouse — Frontend REST & SSE API Client

const API_BASE = '/v1';

async function request(path, options = {}) {
  const { body, headers = {}, ...rest } = options;
  const isFormData = body instanceof FormData;

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body && !isFormData && typeof body !== 'string' ? JSON.stringify(body) : body,
    ...rest,
  });

  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => null);
  } else {
    data = await res.text().catch(() => null);
  }

  if (!res.ok) {
    const err = new Error(data?.error || data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

// ---------- Discovery & Warehouse ----------

export function fetchImagesPage({
  page = 1,
  pageSize = 50,
  category = '',
  sort = 'newest',
  ext = '',
  q = '',
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
    sort,
  });
  if (category && category !== 'all') params.set('category', category);
  if (ext && ext !== 'all') params.set('ext', ext);
  if (q && q.trim()) params.set('q', q.trim());
  return request(`/images?${params.toString()}`);
}

export function fetchImageById(id) {
  return request(`/images/${encodeURIComponent(id)}`);
}

export function fetchSimilarImages(id, limit = 12) {
  return request(`/images/${encodeURIComponent(id)}/similar?limit=${limit}`);
}

export function fetchCategories() {
  return request('/categories');
}

export function fetchStats() {
  return request('/stats');
}

// ---------- Smart Semantic Search ----------

export function searchImages(query, page = 1, pageSize = 50) {
  const params = new URLSearchParams({
    q: query.trim(),
    page: String(page),
    page_size: String(pageSize),
  });
  return request(`/search?${params.toString()}`);
}

// ---------- AI Studio & Tasks ----------

export function createGenerationTask({ prompt, variations = 4, negative_prompt = '', seed = null }) {
  const payload = { prompt, variations };
  if (negative_prompt && negative_prompt.trim()) payload.negative_prompt = negative_prompt.trim();
  if (seed !== null && seed !== '') payload.seed = Number(seed);
  return request('/generate', { method: 'POST', body: payload });
}

export function fetchTasks({ status = 'all', kind = 'all', mine = false, page = 1, pageSize = 20 } = {}) {
  const params = new URLSearchParams({
    status,
    kind,
    page: String(page),
    page_size: String(pageSize),
  });
  if (mine) params.set('mine', 'true');
  return request(`/tasks?${params.toString()}`);
}

export function fetchTaskStatus(taskId) {
  return request(`/tasks/${encodeURIComponent(taskId)}`);
}

export function retryTask(taskId) {
  return request(`/tasks/${encodeURIComponent(taskId)}/retry`, { method: 'POST' });
}

export function subscribeTaskEvents(taskId, onEvent, onError) {
  const eventSource = new EventSource(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/events`);
  const events = ['connected', 'job_started', 'image_completed', 'task_completed', 'task_failed', 'job_failed'];

  for (const evt of events) {
    eventSource.addEventListener(evt, (e) => {
      try {
        const data = JSON.parse(e.data);
        onEvent(evt, data);
        if (evt === 'task_completed' || evt === 'task_failed') {
          setTimeout(() => eventSource.close(), 800);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    });
  }

  eventSource.onerror = (err) => {
    if (onError) onError(err);
    eventSource.close();
  };

  return () => eventSource.close();
}

// ---------- Authentication & Account ----------

export function fetchCurrentUser() {
  return request('/auth/me');
}

export function registerAccount({ email, password, display_name }) {
  return request('/auth/register', { method: 'POST', body: { email, password, display_name } });
}

export function loginAccount({ email, password }) {
  return request('/auth/login', { method: 'POST', body: { email, password } });
}

export function logoutAccount() {
  return request('/auth/logout', { method: 'POST' });
}

export function updateAccountProfile(payload) {
  return request('/auth/profile', { method: 'PATCH', body: payload });
}

export function changeAccountPassword({ current_password, new_password }) {
  return request('/auth/change-password', {
    method: 'POST',
    body: { current_password, new_password },
  });
}

export function fetchSessions() {
  return request('/auth/sessions');
}

export function revokeSession(sessionId) {
  return request(`/auth/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
}

export function revokeOtherSessions() {
  return request('/auth/sessions/revoke-others', { method: 'POST' });
}

// ---------- Personal Library & Collections ----------

export function fetchLibraryImages({
  q = '',
  filter = 'all',
  collectionId = '',
  sort = 'newest',
  page = 1,
  pageSize = 30,
} = {}) {
  const params = new URLSearchParams({
    filter,
    sort,
    page: String(page),
    page_size: String(pageSize),
  });
  if (q && q.trim()) params.set('q', q.trim());
  if (collectionId) params.set('collection_id', collectionId);
  return request(`/library/images?${params.toString()}`);
}

export function saveImageToLibrary(imageId, collectionId = null) {
  return request(`/library/save/${encodeURIComponent(imageId)}`, {
    method: 'POST',
    body: collectionId ? { collection_id: collectionId } : {},
  });
}

export function unsaveImageFromLibrary(imageId) {
  return request(`/library/save/${encodeURIComponent(imageId)}`, { method: 'DELETE' });
}

export function uploadLibraryImage({ file, subject, description = '', category = '', is_public = false }) {
  const form = new FormData();
  form.append('file', file);
  form.append('subject', subject);
  if (description) form.append('description', description);
  if (category) form.append('category', category);
  form.append('is_public', String(is_public));
  return request('/library/upload', { method: 'POST', body: form });
}

export function deleteLibraryImage(imageId) {
  return request(`/library/images/${encodeURIComponent(imageId)}`, { method: 'DELETE' });
}

export function bulkDeleteLibraryImages(imageIds) {
  return request('/library/images/bulk-delete', {
    method: 'POST',
    body: { image_ids: imageIds },
  });
}

export function fetchCollections() {
  return request('/library/collections');
}

export function createCollection({ name, description = '' }) {
  return request('/library/collections', { method: 'POST', body: { name, description } });
}

export function deleteCollection(collectionId) {
  return request(`/library/collections/${encodeURIComponent(collectionId)}`, { method: 'DELETE' });
}

// ---------- Administration (Admin Role Required) ----------

export function fetchAdminOverview() {
  return request('/admin/overview');
}

export function fetchAdminLogs({ limit = 100, level = 'all' } = {}) {
  const params = new URLSearchParams({ limit: String(limit), level });
  return request(`/admin/logs?${params.toString()}`);
}

export function fetchAdminTasks({ status = 'all', page = 1, pageSize = 25 } = {}) {
  const params = new URLSearchParams({
    status,
    page: String(page),
    page_size: String(pageSize),
  });
  return request(`/admin/tasks?${params.toString()}`);
}
