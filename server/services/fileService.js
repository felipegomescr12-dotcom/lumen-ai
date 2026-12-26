import crypto from 'node:crypto';
import path from 'node:path';

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.xml', '.html', '.htm',
  '.css', '.scss', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.java',
  '.c', '.cpp', '.h', '.hpp', '.cs', '.go', '.rs', '.rb', '.php', '.sql', '.sh',
  '.yaml', '.yml', '.toml', '.ini', '.env', '.log', '.svg',
]);

const IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const MAX_EXTRACTED_CHARS = 30000;

async function extractPdfText(buffer) {
  try {
    const mod = await import('pdf-parse');
    // pdf-parse v1 exports a default function; v2 exports PDFParse class
    if (typeof mod.default === 'function') {
      const parsed = await mod.default(buffer);
      return (parsed?.text || '').trim();
    }
    if (typeof mod.PDFParse === 'function') {
      const parser = new mod.PDFParse({ data: buffer });
      const result = await parser.getText();
      if (typeof parser.destroy === 'function') await parser.destroy();
      return (result?.text || '').trim();
    }
    return '';
  } catch (err) {
    console.warn('[fileService] Não foi possível extrair texto do PDF:', err.message);
    return '';
  }
}

export async function processUploadedFile(file) {
  const originalName = path.basename(file.originalname || 'arquivo');
  const ext = path.extname(originalName).toLowerCase();
  const mimeType = file.mimetype || 'application/octet-stream';
  const id = crypto.randomUUID();

  // Image attachment (for multimodal AI APIs)
  if (IMAGE_MIME_TYPES.has(mimeType)) {
    const base64 = file.buffer.toString('base64');
    return {
      id,
      name: originalName,
      mimeType,
      size: file.size,
      kind: 'image',
      dataUrl: `data:${mimeType};base64,${base64}`,
      extractedText: '',
      truncated: false,
    };
  }

  // PDF document
  if (mimeType === 'application/pdf' || ext === '.pdf') {
    const fullText = await extractPdfText(file.buffer);
    const truncated = fullText.length > MAX_EXTRACTED_CHARS;
    return {
      id,
      name: originalName,
      mimeType: 'application/pdf',
      size: file.size,
      kind: 'document',
      extractedText: truncated ? fullText.slice(0, MAX_EXTRACTED_CHARS) : fullText,
      truncated,
      parseWarning: fullText ? null : 'Não foi possível extrair texto selecionável deste PDF.',
    };
  }

  // Text / code / structured files
  if (TEXT_EXTENSIONS.has(ext) || mimeType.startsWith('text/') || mimeType === 'application/json') {
    const fullText = file.buffer.toString('utf-8').split('\0').join('');
    const truncated = fullText.length > MAX_EXTRACTED_CHARS;
    return {
      id,
      name: originalName,
      mimeType: mimeType || 'text/plain',
      size: file.size,
      kind: 'text',
      extractedText: truncated ? fullText.slice(0, MAX_EXTRACTED_CHARS) : fullText,
      truncated,
    };
  }

  throw new Error(
    `Tipo de arquivo não suportado (${ext || mimeType}). Envie imagens, PDF, TXT, Markdown, CSV, JSON ou arquivos de código.`
  );
}
