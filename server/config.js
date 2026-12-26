import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const SERVER_CONFIG = {
  port: Number(process.env.PORT) || 3001,
  maxUploadBytes: (Number(process.env.MAX_UPLOAD_MB) || 10) * 1024 * 1024,
  preferredProvider: (process.env.AI_PROVIDER || 'auto').toLowerCase(),
  gemini: {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  },
  openai: {
    apiKey: (process.env.OPENAI_API_KEY || '').trim(),
    baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
    model: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
  },
  search: {
    tavilyApiKey: (process.env.TAVILY_API_KEY || '').trim(),
    braveApiKey: (process.env.BRAVE_SEARCH_API_KEY || '').trim(),
  },
};

export const AVAILABLE_MODELS = [
  {
    id: 'gemini-2.5-flash',
    provider: 'gemini',
    name: 'Gemini 2.5 Flash',
    description: 'Rápido, versátil e ideal para o dia a dia',
  },
  {
    id: 'gemini-2.5-pro',
    provider: 'gemini',
    name: 'Gemini 2.5 Pro',
    description: 'Raciocínio profundo, código e análises longas',
  },
  {
    id: 'gpt-4o-mini',
    provider: 'openai',
    name: 'GPT-4o mini',
    description: 'Ágil e eficiente via API compatível com OpenAI',
  },
  {
    id: 'gpt-4o',
    provider: 'openai',
    name: 'GPT-4o',
    description: 'Alta capacidade multimodal via API compatível com OpenAI',
  },
];

export function resolveActiveProvider(requestedModel) {
  const hasGemini = Boolean(SERVER_CONFIG.gemini.apiKey);
  const hasOpenAI = Boolean(SERVER_CONFIG.openai.apiKey);

  if (requestedModel) {
    const matched = AVAILABLE_MODELS.find((m) => m.id === requestedModel);
    if (matched?.provider === 'gemini' && hasGemini) {
      return { provider: 'gemini', model: matched.id };
    }
    if (matched?.provider === 'openai' && hasOpenAI) {
      return { provider: 'openai', model: matched.id };
    }
  }

  if (SERVER_CONFIG.preferredProvider === 'gemini' && hasGemini) {
    return { provider: 'gemini', model: requestedModel && requestedModel.startsWith('gemini') ? requestedModel : SERVER_CONFIG.gemini.model };
  }
  if (SERVER_CONFIG.preferredProvider === 'openai' && hasOpenAI) {
    return { provider: 'openai', model: requestedModel && !requestedModel.startsWith('gemini') ? requestedModel : SERVER_CONFIG.openai.model };
  }

  if (hasGemini) {
    return { provider: 'gemini', model: SERVER_CONFIG.gemini.model };
  }
  if (hasOpenAI) {
    return { provider: 'openai', model: SERVER_CONFIG.openai.model };
  }

  return { provider: null, model: null };
}

/**
 * Returns public capability flags without exposing any secret values.
 */
export function getPublicStatus() {
  const geminiConfigured = Boolean(SERVER_CONFIG.gemini.apiKey);
  const openaiConfigured = Boolean(SERVER_CONFIG.openai.apiKey);
  const tavilyConfigured = Boolean(SERVER_CONFIG.search.tavilyApiKey);
  const braveConfigured = Boolean(SERVER_CONFIG.search.braveApiKey);
  const active = resolveActiveProvider();

  return {
    aiConfigured: geminiConfigured || openaiConfigured,
    activeProvider: active.provider,
    activeModel: active.model,
    providers: {
      gemini: {
        configured: geminiConfigured,
        defaultModel: SERVER_CONFIG.gemini.model,
      },
      openai: {
        configured: openaiConfigured,
        defaultModel: SERVER_CONFIG.openai.model,
        baseUrl: SERVER_CONFIG.openai.baseUrl,
      },
    },
    search: {
      mode: tavilyConfigured
        ? 'tavily'
        : braveConfigured
          ? 'brave'
          : geminiConfigured
            ? 'gemini-grounding'
            : 'public-fallback',
      tavilyConfigured,
      braveConfigured,
      geminiGroundingAvailable: geminiConfigured,
    },
    availableModels: AVAILABLE_MODELS.map((m) => ({
      ...m,
      available: m.provider === 'gemini' ? geminiConfigured : openaiConfigured,
    })),
    maxUploadMb: Math.round(SERVER_CONFIG.maxUploadBytes / (1024 * 1024)),
  };
}
