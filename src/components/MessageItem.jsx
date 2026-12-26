import { useMemo, useState } from 'react';
import { renderMarkdown } from '../utils/markdown';
import { SourcesPanel } from './SourcesPanel';
import {
  LumenLogo,
  IconCopy,
  IconCheck,
  IconThumbUp,
  IconThumbDown,
  IconRefresh,
  IconEdit,
  IconFile,
  IconAlert,
} from './Icons';

export function MessageItem({
  message,
  isStreaming = false,
  streamPhase = null,
  isLastAssistant = false,
  onCopy,
  onRate,
  onRegenerate,
  onEditSubmit,
  onToast,
}) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content || '');

  const renderedHtml = useMemo(
    () => (message.role === 'assistant' ? renderMarkdown(message.content) : ''),
    [message.role, message.content]
  );

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      onCopy?.();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast?.('Não foi possível copiar para a área de transferência.', 'error');
    }
  };

  // Delegate copy click for dynamically rendered code blocks
  const handleMarkdownClick = async (e) => {
    const btn = e.target.closest('[data-copy-code]');
    if (!btn) return;
    const wrapper = btn.closest('.code-block-wrapper');
    const codeEl = wrapper?.querySelector('pre code');
    if (!codeEl) return;
    try {
      await navigator.clipboard.writeText(codeEl.textContent || '');
      const labelSpan = btn.querySelector('span');
      if (labelSpan) {
        const original = labelSpan.textContent;
        labelSpan.textContent = 'Copiado!';
        setTimeout(() => {
          labelSpan.textContent = original;
        }, 1600);
      }
      onToast?.('Código copiado!');
    } catch {
      onToast?.('Não foi possível copiar o código.', 'error');
    }
  };

  if (message.role === 'user') {
    const attachments = message.attachments || [];
    return (
      <div className="message-row">
        <div className="message-user-wrap">
          {attachments.length > 0 && (
            <div className="message-user-attachments">
              {attachments.map((file) =>
                file.kind === 'image' && file.dataUrl ? (
                  <img
                    key={file.id}
                    src={file.dataUrl}
                    alt={file.name}
                    className="msg-attachment-img"
                  />
                ) : (
                  <div key={file.id} className="msg-attachment-file">
                    <IconFile size={14} />
                    <span>{file.name}</span>
                  </div>
                )
              )}
            </div>
          )}

          {isEditing ? (
            <div className="msg-edit-box">
              <textarea
                className="msg-edit-textarea"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                autoFocus
                aria-label="Editar mensagem"
              />
              <div className="msg-edit-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ height: 32, padding: '0 14px', fontSize: 13 }}
                  onClick={() => {
                    setEditValue(message.content || '');
                    setIsEditing(false);
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ height: 32, padding: '0 14px', fontSize: 13 }}
                  onClick={() => {
                    if (editValue.trim()) {
                      setIsEditing(false);
                      onEditSubmit?.(message.id, editValue.trim(), message.attachments || [], message.webSearchUsed);
                    }
                  }}
                >
                  Salvar e enviar
                </button>
              </div>
            </div>
          ) : (
            <>
              {message.content && (
                <div className="message-user-bubble">{message.content}</div>
              )}
              <div className="message-user-actions">
                <button
                  type="button"
                  className="msg-action-btn"
                  onClick={handleCopyMessage}
                  title="Copiar mensagem"
                  aria-label="Copiar mensagem"
                >
                  {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                </button>
                {onEditSubmit && (
                  <button
                    type="button"
                    className="msg-action-btn"
                    onClick={() => {
                      setEditValue(message.content || '');
                      setIsEditing(true);
                    }}
                    title="Editar e reenviar"
                    aria-label="Editar e reenviar"
                  >
                    <IconEdit size={14} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // Assistant Message
  const showThinking = isStreaming && !message.content;

  return (
    <div className="message-row">
      <div className="message-assistant">
        <div className={`assistant-avatar ${isStreaming ? 'streaming' : ''}`} aria-hidden="true">
          <LumenLogo size={17} />
        </div>

        <div className="assistant-body">
          {showThinking && (
            <div className="stream-status" role="status" aria-live="polite">
              <div className="thinking-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span>
                {streamPhase === 'searching' ? 'Pesquisando fontes na web…' : 'Gerando resposta…'}
              </span>
            </div>
          )}

          {message.sources?.length > 0 && (
            <SourcesPanel sources={message.sources} provider={message.searchProvider} />
          )}

          {message.content && (
            <div
              className={`markdown-body ${isStreaming ? 'streaming-cursor' : ''}`}
              onClick={handleMarkdownClick}
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          )}

          {message.error && (
            <div className="msg-error-box" role="alert">
              <IconAlert size={16} />
              <span>{message.error}</span>
            </div>
          )}

          {message.stopped && (
            <div className="msg-stopped-tag">Resposta interrompida pelo usuário.</div>
          )}

          {!isStreaming && (message.content || message.error) && (
            <div className="message-actions">
              {message.content && (
                <button
                  type="button"
                  className="msg-action-btn"
                  onClick={handleCopyMessage}
                  title="Copiar resposta"
                  aria-label="Copiar resposta"
                >
                  {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
                  <span>{copied ? 'Copiado' : 'Copiar'}</span>
                </button>
              )}

              <button
                type="button"
                className={`msg-action-btn ${message.rating === 'up' ? 'active-up' : ''}`}
                onClick={() => onRate?.(message.id, message.rating === 'up' ? null : 'up')}
                title="Resposta útil"
                aria-label="Avaliar positivamente"
                aria-pressed={message.rating === 'up'}
              >
                <IconThumbUp size={15} />
              </button>

              <button
                type="button"
                className={`msg-action-btn ${message.rating === 'down' ? 'active-down' : ''}`}
                onClick={() => onRate?.(message.id, message.rating === 'down' ? null : 'down')}
                title="Pode melhorar"
                aria-label="Avaliar negativamente"
                aria-pressed={message.rating === 'down'}
              >
                <IconThumbDown size={15} />
              </button>

              {isLastAssistant && onRegenerate && (
                <button
                  type="button"
                  className="msg-action-btn"
                  onClick={onRegenerate}
                  title="Gerar resposta novamente"
                  aria-label="Regenerar resposta"
                >
                  <IconRefresh size={15} />
                  <span>Regenerar</span>
                </button>
              )}

              {message.model && message.model !== 'Sem API configurada' && (
                <span className="msg-model-meta">{message.model}</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
