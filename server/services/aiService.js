import { SERVER_CONFIG, resolveActiveProvider } from '../config.js';
import { buildSearchContextPrompt } from './searchService.js';

const BASE_SYSTEM_PROMPT = [
  'Você é Lumen, uma assistente de inteligência artificial moderna, precisa, clara e útil.',
  'Responda no idioma do usuário (por padrão, português do Brasil).',
  'Organize suas respostas com excelente formatação Markdown: títulos curtos quando ajudar, listas claras, tabelas comparativas quando apropriado e blocos de código com a linguagem especificada.',
  'Seja direta, didática e honesta sobre limitações.',
].join('\n');

function composeSystemPrompt(customPrompt, sources) {
  const parts = [BASE_SYSTEM_PROMPT];
  if (customPrompt && customPrompt.trim()) {
    parts.push(`INSTRUÇÕES PERSONALIZADAS DO USUÁRIO:\n${customPrompt.trim()}`);
  }
  if (sources && sources.length > 0) {
    parts.push(buildSearchContextPrompt(sources));
  }
  return parts.join('\n\n');
}

function buildTextWithAttachments(msg) {
  const chunks = [];
  if (msg.content && msg.content.trim()) {
    chunks.push(msg.content.trim());
  }
  const textAttachments = (msg.attachments || []).filter((a) => a.kind !== 'image');
  for (const file of textAttachments) {
    if (file.extractedText) {
      chunks.push(
        `\n--- Conteúdo do arquivo anexado: ${file.name} (${file.mimeType}) ---\n${file.extractedText}${file.truncated ? '\n[Conteúdo truncado devido ao limite de tamanho]' : ''}\n--- Fim do arquivo ---`
      );
    } else if (file.parseWarning) {
      chunks.push(`\n[Arquivo anexado: ${file.name} — ${file.parseWarning}]`);
    } else {
      chunks.push(`\n[Arquivo anexado: ${file.name}]`);
    }
  }
  return chunks.join('\n').trim();
}

function parseDataUrl(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function readSseStream(response, onJson, signal) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      if (signal?.aborted) break;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          await onJson(JSON.parse(payload));
        } catch {
          // Ignore partial or malformed keep-alive chunk
        }
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
}

async function streamGemini({ messages, model, systemPrompt, useNativeGrounding, signal, onEvent }) {
  const apiKey = SERVER_CONFIG.gemini.apiKey;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const contents = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => {
      const parts = [];
      const text = buildTextWithAttachments(m);
      if (text) parts.push({ text });
      for (const file of m.attachments || []) {
        if (file.kind === 'image' && file.dataUrl) {
          const parsed = parseDataUrl(file.dataUrl);
          if (parsed) {
            parts.push({
              inlineData: { mimeType: parsed.mimeType, data: parsed.data },
            });
          }
        }
      }
      if (parts.length === 0) parts.push({ text: ' ' });
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: {
      temperature: 0.7,
    },
  };

  if (useNativeGrounding) {
    body.tools = [{ google_search: {} }];
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro da API Gemini (HTTP ${res.status}): ${errText.slice(0, 260)}`);
  }

  const seenUrls = new Set();
  const groundingSources = [];

  await readSseStream(
    res,
    async (data) => {
      const candidate = data?.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      for (const part of parts) {
        if (part?.text) {
          await onEvent({ type: 'delta', text: part.text });
        }
      }

      const chunks = candidate?.groundingMetadata?.groundingChunks || [];
      for (const chunk of chunks) {
        const web = chunk?.web;
        if (web?.uri && !seenUrls.has(web.uri)) {
          seenUrls.add(web.uri);
          let domain = web.uri;
          try {
            domain = new URL(web.uri).hostname.replace(/^www\./, '');
          } catch {
            // Keep raw uri
          }
          groundingSources.push({
            index: groundingSources.length + 1,
            title: web.title || domain,
            url: web.uri,
            domain,
            snippet: '',
          });
        }
      }
    },
    signal
  );

  if (groundingSources.length > 0) {
    await onEvent({ type: 'sources', sources: groundingSources, searchProvider: 'Google Search Grounding' });
  }
}

async function streamOpenAI({ messages, model, systemPrompt, signal, onEvent }) {
  const endpoint = `${SERVER_CONFIG.openai.baseUrl}/chat/completions`;
  const formattedMessages = [{ role: 'system', content: systemPrompt }];

  for (const m of messages) {
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    const text = buildTextWithAttachments(m);
    const images = (m.attachments || []).filter((a) => a.kind === 'image' && a.dataUrl);

    if (m.role === 'user' && images.length > 0) {
      const content = [];
      if (text) content.push({ type: 'text', text });
      for (const img of images) {
        content.push({ type: 'image_url', image_url: { url: img.dataUrl } });
      }
      formattedMessages.push({ role: 'user', content });
    } else {
      formattedMessages.push({ role: m.role, content: text || ' ' });
    }
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${SERVER_CONFIG.openai.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: formattedMessages,
      stream: true,
    }),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Erro da API compatível com OpenAI (HTTP ${res.status}): ${errText.slice(0, 260)}`);
  }

  await readSseStream(
    res,
    async (data) => {
      const delta = data?.choices?.[0]?.delta?.content;
      if (delta) {
        await onEvent({ type: 'delta', text: delta });
      }
    },
    signal
  );
}

/**
 * Generates an honest, transparent status message when no live AI API key is
 * configured yet — never pretending to be a simulated AI response.
 */
async function emitUnconfiguredNotice({ lastUserMessage, webSearch, sources, searchError, signal, onEvent }) {
  const lines = [
    '### Integração de IA ainda não configurada',
    '',
    'O servidor **Lumen** está funcionando normalmente, mas nenhuma chave de API de modelo de linguagem foi encontrada nas variáveis de ambiente (`.env`).',
    '',
    'Por transparência, esta plataforma **não simula respostas de inteligência artificial com textos fixos**. Para ativar respostas reais em streaming:',
    '',
    '1. Copie o arquivo `.env.example` para `.env` na raiz do projeto.',
    '2. Adicione sua chave de API de um provedor suportado:',
    '',
    '```env',
    '# Opção 1: Google Gemini (recomendado)',
    'GEMINI_API_KEY=sua_chave_aqui',
    'GEMINI_MODEL=gemini-2.5-flash',
    '',
    '# Opção 2: API compatível com OpenAI (OpenAI, Groq, OpenRouter, Ollama)',
    'OPENAI_API_KEY=sua_chave_aqui',
    'OPENAI_BASE_URL=https://api.openai.com/v1',
    'OPENAI_MODEL=gpt-4o-mini',
    '```',
    '',
    '3. Reinicie o servidor e consulte **Configurações → Inteligência Artificial** para confirmar o status ativo.',
  ];

  const attachments = lastUserMessage?.attachments || [];
  if (attachments.length > 0) {
    lines.push('', '#### Arquivos recebidos e validados pelo backend', '');
    for (const file of attachments) {
      if (file.kind === 'image') {
        lines.push(`- **${file.name}** — imagem carregada (${Math.round(file.size / 1024)} KB), pronta para modelos com visão.`);
      } else if (file.extractedText) {
        lines.push(`- **${file.name}** — ${file.extractedText.length.toLocaleString('pt-BR')} caracteres extraídos com sucesso.`);
      } else {
        lines.push(`- **${file.name}** — recebido (${Math.round(file.size / 1024)} KB).${file.parseWarning ? ` *${file.parseWarning}*` : ''}`);
      }
    }
  }

  if (webSearch) {
    lines.push('', '#### Resultado real da Pesquisa na Web', '');
    if (sources && sources.length > 0) {
      lines.push('As fontes abaixo foram consultadas diretamente na internet e serão enviadas como contexto ao modelo assim que a chave de API for configurada:', '');
      for (const s of sources) {
        lines.push(`${s.index}. **[${s.title}](${s.url})** — *${s.domain}*${s.snippet ? `\n   ${s.snippet}` : ''}`);
      }
    } else if (searchError) {
      lines.push(`> ${searchError}`);
    } else {
      lines.push('> Nenhum resultado retornado para esta consulta no momento.');
    }
  }

  const fullText = lines.join('\n');
  await onEvent({ type: 'notice', notice: 'api_unconfigured' });

  // Stream cleanly in small word chunks so the UI rendering pipeline can be verified smoothly
  const chunks = fullText.match(/[\s\S]{1,18}/g) || [fullText];
  for (const chunk of chunks) {
    if (signal?.aborted) break;
    await onEvent({ type: 'delta', text: chunk });
    await new Promise((r) => setTimeout(r, 12));
  }
}

export async function streamAIResponse({
  messages,
  requestedModel,
  customSystemPrompt,
  webSearch,
  sources,
  searchError,
  signal,
  onEvent,
}) {
  const { provider, model } = resolveActiveProvider(requestedModel);

  await onEvent({
    type: 'meta',
    provider: provider || 'unconfigured',
    model: model || 'Sem API configurada',
  });

  if (!provider) {
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
    await emitUnconfiguredNotice({ lastUserMessage, webSearch, sources, searchError, signal, onEvent });
    return { provider: null, model: null, notice: 'api_unconfigured' };
  }

  const systemPrompt = composeSystemPrompt(customSystemPrompt, sources);

  if (provider === 'gemini') {
    // Use native Google Search grounding if web search is requested and no external results were fetched
    const useNativeGrounding = Boolean(webSearch && (!sources || sources.length === 0));
    await streamGemini({
      messages,
      model,
      systemPrompt,
      useNativeGrounding,
      signal,
      onEvent,
    });
    return { provider, model, notice: null };
  }

  if (provider === 'openai') {
    await streamOpenAI({
      messages,
      model,
      systemPrompt,
      signal,
      onEvent,
    });
    return { provider, model, notice: null };
  }

  throw new Error(`Provedor não suportado: ${provider}`);
}
