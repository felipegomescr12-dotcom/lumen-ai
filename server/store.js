import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const DEFAULT_SETTINGS = {
  theme: 'light', // 'light' | 'dark' | 'system'
  fontSize: 'default', // 'compact' | 'default' | 'large'
  density: 'comfortable', // 'comfortable' | 'compact'
  sendWithEnter: true,
  showSuggestions: true,
  userName: 'Você',
  userEmail: '',
  model: '',
  systemPrompt: '',
};

let cache = null;
let writeQueue = Promise.resolve();

async function ensureStore() {
  if (cache) return cache;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    cache = {
      version: 1,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
    };
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('[store] Falha ao ler store.json, recriando padrão:', err.message);
    }
    cache = {
      version: 1,
      settings: { ...DEFAULT_SETTINGS },
      conversations: [],
    };
    await persist();
  }
  return cache;
}

function persist() {
  const snapshot = JSON.stringify(cache, null, 2);
  writeQueue = writeQueue
    .then(async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.tmp`;
      await fs.writeFile(tmpPath, snapshot, 'utf-8');
      await fs.rename(tmpPath, STORE_PATH);
    })
    .catch((err) => {
      console.error('[store] Erro ao persistir dados:', err);
    });
  return writeQueue;
}

function generateTitle(text) {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/^[#>*\-\s]+/, '')
    .trim();
  if (!cleaned) return 'Nova conversa';
  return cleaned.length > 52 ? `${cleaned.slice(0, 52).trim()}…` : cleaned;
}

export async function getSettings() {
  const store = await ensureStore();
  return { ...store.settings };
}

export async function updateSettings(patch) {
  const store = await ensureStore();
  const allowed = {};
  if (['light', 'dark', 'system'].includes(patch.theme)) allowed.theme = patch.theme;
  if (['compact', 'default', 'large'].includes(patch.fontSize)) allowed.fontSize = patch.fontSize;
  if (['comfortable', 'compact'].includes(patch.density)) allowed.density = patch.density;
  if (typeof patch.sendWithEnter === 'boolean') allowed.sendWithEnter = patch.sendWithEnter;
  if (typeof patch.showSuggestions === 'boolean') allowed.showSuggestions = patch.showSuggestions;
  if (typeof patch.userName === 'string') allowed.userName = patch.userName.trim().slice(0, 60) || 'Você';
  if (typeof patch.userEmail === 'string') allowed.userEmail = patch.userEmail.trim().slice(0, 120);
  if (typeof patch.model === 'string') allowed.model = patch.model.trim().slice(0, 80);
  if (typeof patch.systemPrompt === 'string') allowed.systemPrompt = patch.systemPrompt.trim().slice(0, 2000);

  store.settings = { ...store.settings, ...allowed };
  await persist();
  return { ...store.settings };
}

export async function listConversations() {
  const store = await ensureStore();
  return store.conversations
    .slice()
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    })
    .map((conv) => ({
      id: conv.id,
      title: conv.title,
      pinned: Boolean(conv.pinned),
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      messageCount: conv.messages.length,
      preview: (conv.messages[conv.messages.length - 1]?.content || '')
        .replace(/\s+/g, ' ')
        .slice(0, 100),
    }));
}

export async function getConversation(id) {
  const store = await ensureStore();
  return store.conversations.find((c) => c.id === id) || null;
}

export async function createConversation({ title = 'Nova conversa' } = {}) {
  const store = await ensureStore();
  const now = new Date().toISOString();
  const conv = {
    id: crypto.randomUUID(),
    title: generateTitle(title),
    pinned: false,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  store.conversations.unshift(conv);
  await persist();
  return conv;
}

export async function updateConversation(id, patch) {
  const store = await ensureStore();
  const conv = store.conversations.find((c) => c.id === id);
  if (!conv) return null;
  if (typeof patch.title === 'string') {
    const clean = patch.title.trim().slice(0, 100);
    if (clean) conv.title = clean;
  }
  if (typeof patch.pinned === 'boolean') {
    conv.pinned = patch.pinned;
  }
  conv.updatedAt = new Date().toISOString();
  await persist();
  return conv;
}

export async function deleteConversation(id) {
  const store = await ensureStore();
  const before = store.conversations.length;
  store.conversations = store.conversations.filter((c) => c.id !== id);
  if (store.conversations.length === before) return false;
  await persist();
  return true;
}

export async function clearConversations() {
  const store = await ensureStore();
  store.conversations = [];
  await persist();
  return true;
}

export async function appendMessage(convId, messageData) {
  const store = await ensureStore();
  const conv = store.conversations.find((c) => c.id === convId);
  if (!conv) return null;

  const message = {
    id: messageData.id || crypto.randomUUID(),
    role: messageData.role,
    content: String(messageData.content || ''),
    attachments: Array.isArray(messageData.attachments) ? messageData.attachments : [],
    sources: Array.isArray(messageData.sources) ? messageData.sources : [],
    webSearchUsed: Boolean(messageData.webSearchUsed),
    searchProvider: messageData.searchProvider || null,
    model: messageData.model || null,
    provider: messageData.provider || null,
    rating: messageData.rating || null,
    stopped: Boolean(messageData.stopped),
    error: messageData.error || null,
    notice: messageData.notice || null,
    createdAt: messageData.createdAt || new Date().toISOString(),
  };

  conv.messages.push(message);
  if (
    message.role === 'user' &&
    conv.messages.filter((m) => m.role === 'user').length === 1 &&
    (conv.title === 'Nova conversa' || !conv.title)
  ) {
    conv.title = generateTitle(message.content || message.attachments[0]?.name);
  }
  conv.updatedAt = new Date().toISOString();
  await persist();
  return { conversation: conv, message };
}

export async function updateMessage(convId, msgId, patch) {
  const store = await ensureStore();
  const conv = store.conversations.find((c) => c.id === convId);
  if (!conv) return null;
  const msg = conv.messages.find((m) => m.id === msgId);
  if (!msg) return null;

  if (patch.rating === 'up' || patch.rating === 'down' || patch.rating === null) {
    msg.rating = patch.rating;
  }
  if (typeof patch.content === 'string') msg.content = patch.content;
  if (typeof patch.stopped === 'boolean') msg.stopped = patch.stopped;
  if (Array.isArray(patch.sources)) msg.sources = patch.sources;
  if (patch.error !== undefined) msg.error = patch.error;
  if (patch.notice !== undefined) msg.notice = patch.notice;

  conv.updatedAt = new Date().toISOString();
  await persist();
  return msg;
}

export async function truncateAfterMessage(convId, msgId, includeTarget = false) {
  const store = await ensureStore();
  const conv = store.conversations.find((c) => c.id === convId);
  if (!conv) return null;
  const idx = conv.messages.findIndex((m) => m.id === msgId);
  if (idx === -1) return conv;
  conv.messages = conv.messages.slice(0, includeTarget ? idx : idx + 1);
  conv.updatedAt = new Date().toISOString();
  await persist();
  return conv;
}

export async function exportAllData() {
  const store = await ensureStore();
  return {
    exportedAt: new Date().toISOString(),
    app: 'Lumen AI',
    version: store.version,
    conversations: store.conversations,
  };
}
