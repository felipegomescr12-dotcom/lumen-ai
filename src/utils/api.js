const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Erro HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // keep default
    }
    throw new Error(message);
  }

  return res.json();
}

export const api = {
  getStatus: () => request('/status'),
  getSettings: () => request('/settings'),
  updateSettings: (patch) => request('/settings', { method: 'PATCH', body: JSON.stringify(patch) }),

  listConversations: (query = '') =>
    request(`/conversations${query ? `?q=${encodeURIComponent(query)}` : ''}`),
  getConversation: (id) => request(`/conversations/${encodeURIComponent(id)}`),
  createConversation: (title) =>
    request('/conversations', { method: 'POST', body: JSON.stringify({ title }) }),
  updateConversation: (id, patch) =>
    request(`/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteConversation: (id) =>
    request(`/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearConversations: () => request('/conversations', { method: 'DELETE' }),

  rateMessage: (conversationId, messageId, rating) =>
    request(
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'PATCH', body: JSON.stringify({ rating }) }
    ),

  uploadFiles: async (fileList) => {
    const formData = new FormData();
    for (const file of fileList) {
      formData.append('files', file);
    }
    return request('/upload', { method: 'POST', body: formData });
  },

  exportUrl: `${API_BASE}/export`,

  /**
   * Streams chat SSE events from POST /api/chat.
   * Supports immediate cancellation via AbortSignal.
   */
  streamChat: async ({ payload, signal, onEvent }) => {
    const res = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      let msg = `Erro ao enviar mensagem (HTTP ${res.status})`;
      try {
        const err = await res.json();
        if (err?.error) msg = err.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr) continue;
          try {
            const event = JSON.parse(dataStr);
            onEvent(event);
          } catch {
            // ignore malformed frame
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },
};
