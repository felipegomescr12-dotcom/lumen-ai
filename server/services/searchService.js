import * as cheerio from 'cheerio';
import { SERVER_CONFIG } from '../config.js';

function getDomain(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function cleanText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function decodeDdgRedirect(href) {
  if (!href) return '';
  try {
    if (href.includes('uddg=')) {
      const url = new URL(href.startsWith('//') ? `https:${href}` : href, 'https://duckduckgo.com');
      const target = url.searchParams.get('uddg');
      if (target) return target;
    }
    if (href.startsWith('//')) return `https:${href}`;
    return href;
  } catch {
    return href;
  }
}

async function searchWithTavily(query, maxResults, signal) {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      api_key: SERVER_CONFIG.search.tavilyApiKey,
      query,
      max_results: maxResults,
      search_depth: 'basic',
      include_answer: false,
    }),
  });

  if (!res.ok) {
    throw new Error(`Tavily Search retornou HTTP ${res.status}`);
  }
  const data = await res.json();
  return (data.results || []).slice(0, maxResults).map((item, idx) => ({
    index: idx + 1,
    title: cleanText(item.title || item.url),
    url: item.url,
    domain: getDomain(item.url),
    snippet: cleanText(item.content || ''),
  }));
}

async function searchWithBrave(query, maxResults, signal) {
  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q', query);
  url.searchParams.set('count', String(maxResults));
  url.searchParams.set('search_lang', 'pt-br');

  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'X-Subscription-Token': SERVER_CONFIG.search.braveApiKey,
    },
    signal,
  });

  if (!res.ok) {
    throw new Error(`Brave Search retornou HTTP ${res.status}`);
  }
  const data = await res.json();
  return (data.web?.results || []).slice(0, maxResults).map((item, idx) => ({
    index: idx + 1,
    title: cleanText(item.title || item.url),
    url: item.url,
    domain: getDomain(item.url),
    snippet: cleanText(item.description || ''),
  }));
}

async function searchWithDuckDuckGo(query, maxResults, signal) {
  const body = new URLSearchParams({ q: query, kl: 'br-pt' });
  const res = await fetch('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Mozilla/5.0 (compatible; LumenAI/1.0; +https://localhost)',
      'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
    },
    body: body.toString(),
    signal,
  });

  if (!res.ok) {
    throw new Error(`DuckDuckGo retornou HTTP ${res.status}`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);
  const results = [];

  $('.result').each((_, el) => {
    if (results.length >= maxResults) return false;
    const linkEl = $(el).find('a.result__a').first();
    const rawHref = linkEl.attr('href');
    const url = decodeDdgRedirect(rawHref);
    if (!url || !url.startsWith('http')) return;
    const title = cleanText(linkEl.text());
    const snippet = cleanText($(el).find('.result__snippet').text());
    if (!title) return;
    results.push({
      index: results.length + 1,
      title,
      url,
      domain: getDomain(url),
      snippet,
    });
  });

  return results;
}

async function searchWithWikipedia(query, maxResults, signal) {
  const endpoints = ['pt.wikipedia.org', 'en.wikipedia.org'];
  const collected = [];

  for (const host of endpoints) {
    if (collected.length >= maxResults) break;
    const url = new URL(`https://${host}/w/api.php`);
    url.searchParams.set('action', 'query');
    url.searchParams.set('list', 'search');
    url.searchParams.set('srsearch', query);
    url.searchParams.set('srlimit', String(Math.min(4, maxResults - collected.length)));
    url.searchParams.set('format', 'json');
    url.searchParams.set('utf8', '1');

    const res = await fetch(url, {
      headers: { 'User-Agent': 'LumenAI/1.0 (Web Research Integration)' },
      signal,
    });
    if (!res.ok) continue;
    const data = await res.json();
    const items = data?.query?.search || [];
    for (const item of items) {
      const pageUrl = `https://${host}/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`;
      const snippet = cleanText(String(item.snippet || '').replace(/<[^>]+>/g, ''));
      collected.push({
        index: collected.length + 1,
        title: `${item.title} — Wikipédia`,
        url: pageUrl,
        domain: host,
        snippet,
      });
    }
  }

  return collected.slice(0, maxResults);
}

/**
 * Executes a real web search using the best configured provider, with graceful
 * public fallback when no search API key is set.
 */
export async function searchWeb(query, { maxResults = 6, signal } = {}) {
  const cleanedQuery = cleanText(query);
  if (!cleanedQuery) {
    return { provider: null, query: '', results: [], error: 'Consulta de pesquisa vazia.' };
  }

  const timeoutController = new AbortController();
  const timeout = setTimeout(() => timeoutController.abort(), 9000);
  const combinedSignal = signal
    ? AbortSignal.any([signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    if (SERVER_CONFIG.search.tavilyApiKey) {
      const results = await searchWithTavily(cleanedQuery, maxResults, combinedSignal);
      return { provider: 'Tavily Search', query: cleanedQuery, results, error: null };
    }

    if (SERVER_CONFIG.search.braveApiKey) {
      const results = await searchWithBrave(cleanedQuery, maxResults, combinedSignal);
      return { provider: 'Brave Search', query: cleanedQuery, results, error: null };
    }

    // Public zero-key fallback: try DuckDuckGo HTML, then Wikipedia API
    try {
      const ddgResults = await searchWithDuckDuckGo(cleanedQuery, maxResults, combinedSignal);
      if (ddgResults.length > 0) {
        return { provider: 'DuckDuckGo (Web)', query: cleanedQuery, results: ddgResults, error: null };
      }
    } catch {
      // Fallback silently to Wikipedia below
    }

    const wikiResults = await searchWithWikipedia(cleanedQuery, maxResults, combinedSignal);
    if (wikiResults.length > 0) {
      return { provider: 'Wikipédia (Fallback)', query: cleanedQuery, results: wikiResults, error: null };
    }

    return {
      provider: 'fallback',
      query: cleanedQuery,
      results: [],
      error: 'Nenhum resultado público retornado para esta consulta. Configure TAVILY_API_KEY ou BRAVE_SEARCH_API_KEY no arquivo .env para buscas mais completas.',
    };
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }
    return {
      provider: null,
      query: cleanedQuery,
      results: [],
      error: `Pesquisa na web indisponível no momento (${err.message}).`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function buildSearchContextPrompt(sources) {
  if (!sources || sources.length === 0) return '';
  const lines = sources.map(
    (s, i) => `[${i + 1}] ${s.title} (${s.domain})\nURL: ${s.url}\nResumo: ${s.snippet || 'Sem resumo disponível.'}`
  );
  return [
    'Use as fontes da web encontradas abaixo para fundamentar sua resposta com precisão e atualidade.',
    'Sempre cite as fontes utilizadas com referências numéricas entre colchetes, como [1], [2], e mantenha um tom claro e objetivo em português do Brasil.',
    'Se as fontes não forem suficientes para confirmar algum detalhe, deixe isso explícito.',
    '',
    'FONTES ENCONTRADAS:',
    lines.join('\n\n'),
  ].join('\n');
}
