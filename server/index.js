import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { SERVER_CONFIG, getPublicStatus } from './config.js';
import {
  getSettings,
  updateSettings,
  listConversations,
  getConversation,
  createConversation,
  updateConversation,
  deleteConversation,
  clearConversations,
  appendMessage,
  updateMessage,
  truncateAfterMessage,
  exportAllData,
} from './store.js';
import { processUploadedFile } from './services/fileService.js';
import { searchWeb } from './services/searchService.js';
import { streamAIResponse } from './services/aiService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false, // Allows Google Fonts, data: images, and Vite dev assets
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: SERVER_CONFIG.maxUploadBytes,
    files: 5,
  },
});

// -----------------------------------------------------------------------------
// Health & Public Status (never exposes API keys)
// -----------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/status', (_req, res) => {
  res.json(getPublicStatus());
});

// -----------------------------------------------------------------------------
// Settings
// -----------------------------------------------------------------------------
app.get('/api/settings', async (_req, res, next) => {
  try {
    const settings = await getSettings();
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/settings', async (req, res, next) => {
  try {
    const updated = await updateSettings(req.body || {});
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// Conversations CRUD
// -----------------------------------------------------------------------------
app.get('/api/conversations', async (req, res, next) => {
  try {
    const query = String(req.query.q || '').trim().toLowerCase();
    const list = await listConversations();
    if (!query) {
      return res.json(list);
    }

    // Search both titles and message contents
    const filtered = [];
    for (const item of list) {
      if (item.title.toLowerCase().includes(query)) {
        filtered.push(item);
        continue;
      }
      const full = await getConversation(item.id);
      if (full?.messages.some((m) => m.content.toLowerCase().includes(query))) {
        filtered.push(item);
      }
    }
    res.json(filtered);
  } catch (err) {
    next(err);
  }
});

app.post('/api/conversations', async (req, res, next) => {
  try {
    const conv = await createConversation({ title: req.body?.title || 'Nova conversa' });
    res.status(201).json(conv);
  } catch (err) {
    next(err);
  }
});

app.get('/api/conversations/:id', async (req, res, next) => {
  try {
    const conv = await getConversation(req.params.id);
    if (!conv) return res.status(404).json({ error: 'Conversa não encontrada.' });
    res.json(conv);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/conversations/:id', async (req, res, next) => {
  try {
    const conv = await updateConversation(req.params.id, req.body || {});
    if (!conv) return res.status(404).json({ error: 'Conversa não encontrada.' });
    res.json(conv);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/conversations/:id', async (req, res, next) => {
  try {
    const deleted = await deleteConversation(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Conversa não encontrada.' });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/conversations', async (_req, res, next) => {
  try {
    await clearConversations();
    res.json({ cleared: true });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/conversations/:id/messages/:messageId', async (req, res, next) => {
  try {
    const updated = await updateMessage(req.params.id, req.params.messageId, {
      rating: req.body?.rating,
    });
    if (!updated) return res.status(404).json({ error: 'Mensagem não encontrada.' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.get('/api/export', async (_req, res, next) => {
  try {
    const data = await exportAllData();
    res.setHeader('Content-Disposition', 'attachment; filename="lumen-conversas.json"');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// File Upload & Extraction
// -----------------------------------------------------------------------------
app.post('/api/upload', upload.array('files', 5), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    }
    const processed = [];
    for (const file of files) {
      const item = await processUploadedFile(file);
      processed.push(item);
    }
    res.json({ files: processed });
  } catch (err) {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({
        error:
          err.code === 'LIMIT_FILE_SIZE'
            ? `Arquivo excede o limite de ${Math.round(SERVER_CONFIG.maxUploadBytes / (1024 * 1024))} MB.`
            : `Erro no upload: ${err.message}`,
      });
    }
    res.status(400).json({ error: err.message || 'Erro ao processar arquivo.' });
  }
});

// -----------------------------------------------------------------------------
// Standalone Web Search
// -----------------------------------------------------------------------------
app.post('/api/search', async (req, res, next) => {
  try {
    const query = String(req.body?.query || '').trim();
    if (!query) return res.status(400).json({ error: 'Informe uma consulta para pesquisa.' });
    const result = await searchWeb(query, { maxResults: Math.min(Number(req.body?.maxResults) || 6, 10) });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// Streaming Chat (SSE)
// -----------------------------------------------------------------------------
app.post('/api/chat', async (req, res) => {
  const {
    conversationId,
    message = '',
    attachments = [],
    webSearch = false,
    regenerate = false,
    editMessageId = null,
    model = '',
  } = req.body || {};

  const trimmedMessage = String(message || '').trim();
  const safeAttachments = Array.isArray(attachments) ? attachments.slice(0, 5) : [];

  if (!regenerate && !trimmedMessage && safeAttachments.length === 0) {
    return res.status(400).json({ error: 'Digite uma mensagem ou anexe um arquivo.' });
  }

  // Configure SSE headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (payload) => {
    if (!res.writableEnded && !res.destroyed) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const abortController = new AbortController();
  const handleDisconnect = () => {
    if (!res.writableEnded && !abortController.signal.aborted) {
      abortController.abort();
    }
  };
  res.on('close', handleDisconnect);

  let conv = null;
  let fullContent = '';
  let sources = [];
  let searchProvider = null;
  let searchError = null;
  let activeProvider = null;
  let activeModel = null;
  let notice = null;
  let savedError = null;

  try {
    const settings = await getSettings();
    const requestedModel = model || settings.model || '';

    if (conversationId) {
      conv = await getConversation(conversationId);
    }
    if (!conv) {
      conv = await createConversation({ title: trimmedMessage || safeAttachments[0]?.name || 'Nova conversa' });
    }

    let userMessageObj = null;

    if (regenerate) {
      // Drop any assistant message after the last user message
      const lastUserIdx = [...conv.messages].map((m) => m.role).lastIndexOf('user');
      if (lastUserIdx === -1) {
        sendEvent({ type: 'error', error: 'Não há mensagem anterior para regenerar.' });
        return res.end();
      }
      const lastUser = conv.messages[lastUserIdx];
      await truncateAfterMessage(conv.id, lastUser.id, false);
      conv = await getConversation(conv.id);
      userMessageObj = lastUser;
    } else if (editMessageId) {
      // Replace the edited user message and truncate subsequent messages
      await truncateAfterMessage(conv.id, editMessageId, true);
      const appended = await appendMessage(conv.id, {
        role: 'user',
        content: trimmedMessage,
        attachments: safeAttachments,
        webSearchUsed: Boolean(webSearch),
      });
      conv = appended.conversation;
      userMessageObj = appended.message;
    } else {
      const appended = await appendMessage(conv.id, {
        role: 'user',
        content: trimmedMessage,
        attachments: safeAttachments,
        webSearchUsed: Boolean(webSearch),
      });
      conv = appended.conversation;
      userMessageObj = appended.message;
    }

    sendEvent({
      type: 'conversation',
      conversationId: conv.id,
      title: conv.title,
      userMessage: userMessageObj,
    });

    // Optional live web search step
    const searchQuery = userMessageObj.content.trim();
    if (webSearch && searchQuery) {
      sendEvent({ type: 'status', phase: 'searching', label: 'Pesquisando na web...' });
      try {
        const searchRes = await searchWeb(searchQuery, {
          maxResults: 6,
          signal: abortController.signal,
        });
        sources = searchRes.results || [];
        searchProvider = searchRes.provider || null;
        searchError = searchRes.error || null;
        if (sources.length > 0) {
          sendEvent({ type: 'sources', sources, searchProvider });
        }
      } catch (err) {
        if (abortController.signal.aborted) {
          throw err;
        }
        searchError = `Pesquisa na web indisponível (${err.message}).`;
      }
    }

    sendEvent({ type: 'status', phase: 'generating', label: 'Gerando resposta...' });

    const aiMeta = await streamAIResponse({
      messages: conv.messages,
      requestedModel,
      customSystemPrompt: settings.systemPrompt,
      webSearch: Boolean(webSearch),
      sources,
      searchError,
      signal: abortController.signal,
      onEvent: async (evt) => {
        if (evt.type === 'meta') {
          activeProvider = evt.provider;
          activeModel = evt.model;
          sendEvent(evt);
        } else if (evt.type === 'notice') {
          notice = evt.notice;
          sendEvent(evt);
        } else if (evt.type === 'sources') {
          sources = evt.sources;
          searchProvider = evt.searchProvider;
          sendEvent(evt);
        } else if (evt.type === 'delta') {
          fullContent += evt.text;
          sendEvent(evt);
        }
      },
    });

    activeProvider = activeProvider || aiMeta.provider;
    activeModel = activeModel || aiMeta.model;
    notice = notice || aiMeta.notice;
  } catch (err) {
    if (abortController.signal.aborted) {
      // User clicked "Stop generation" or closed tab
    } else {
      console.error('[chat] Erro na geração:', err);
      savedError = err.message || 'Ocorreu um erro ao processar sua solicitação.';
      sendEvent({ type: 'error', error: savedError });
    }
  } finally {
    res.off('close', handleDisconnect);

    if (conv && (fullContent || savedError || abortController.signal.aborted)) {
      const saved = await appendMessage(conv.id, {
        role: 'assistant',
        content: fullContent || (savedError ? '' : 'Geração interrompida.'),
        sources,
        webSearchUsed: Boolean(webSearch),
        searchProvider,
        provider: activeProvider,
        model: activeModel,
        stopped: Boolean(abortController.signal.aborted && !savedError),
        error: savedError,
        notice,
      });

      sendEvent({
        type: 'done',
        conversationId: conv.id,
        title: saved?.conversation?.title || conv.title,
        assistantMessage: saved?.message || null,
        stopped: Boolean(abortController.signal.aborted),
      });
    } else {
      sendEvent({ type: 'done', conversationId: conv?.id || null });
    }

    if (!res.writableEnded) {
      res.end();
    }
  }
});

// -----------------------------------------------------------------------------
// Static Production Frontend (after `npm run build`)
// -----------------------------------------------------------------------------
const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// -----------------------------------------------------------------------------
// Global Error Handler
// -----------------------------------------------------------------------------
app.use((err, _req, res, _next) => {
  console.error('[server]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Erro interno do servidor.',
  });
});

app.listen(SERVER_CONFIG.port, () => {
  const status = getPublicStatus();
  console.log(`\n  ✦ Lumen AI Backend rodando em http://localhost:${SERVER_CONFIG.port}`);
  console.log(
    `  ✦ Provedor de IA: ${
      status.aiConfigured ? `${status.activeProvider} (${status.activeModel})` : 'Não configurado (.env)'
    }`
  );
  console.log(`  ✦ Pesquisa na Web: ${status.search.mode}\n`);
});
