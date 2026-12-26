import { useEffect, useRef, useState } from 'react';
import {
  IconPaperclip,
  IconGlobe,
  IconSend,
  IconStop,
  IconClose,
  IconFile,
} from './Icons';

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  webSearch,
  onToggleWebSearch,
  attachments,
  onAttachFiles,
  onRemoveAttachment,
  isUploading,
  sendWithEnter = true,
  placeholder = 'Pergunte qualquer coisa à Lumen…',
  showDisclaimer = false,
  autoFocus = false,
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  // Auto-resize textarea height smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isUploading;

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      if (sendWithEnter && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        if (isStreaming) return;
        if (canSend) onSend();
      } else if (!sendWithEnter && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (isStreaming) return;
        if (canSend) onSend();
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files?.length) {
      onAttachFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer?.files?.length) {
      onAttachFiles(Array.from(e.dataTransfer.files));
    }
  };

  return (
    <div className="composer-dock-inner">
      <div
        className={`composer-box ${dragOver ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {(attachments.length > 0 || isUploading) && (
          <div className="attachment-strip">
            {attachments.map((file) => (
              <div key={file.id} className="attachment-chip" title={file.name}>
                {file.kind === 'image' && file.dataUrl ? (
                  <img src={file.dataUrl} alt={file.name} className="attachment-thumb" />
                ) : (
                  <span className="attachment-icon">
                    <IconFile size={15} />
                  </span>
                )}
                <span className="attachment-name">{file.name}</span>
                <button
                  type="button"
                  className="attachment-remove"
                  onClick={() => onRemoveAttachment(file.id)}
                  aria-label={`Remover ${file.name}`}
                >
                  <IconClose size={13} />
                </button>
              </div>
            ))}
            {isUploading && (
              <div className="attachment-chip">
                <span className="attachment-name">Processando arquivo…</span>
              </div>
            )}
          </div>
        )}

        <textarea
          ref={textareaRef}
          id="chat-composer-input"
          rows={1}
          className="composer-textarea"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={webSearch ? 'Pesquisar na web com a Lumen…' : placeholder}
          aria-label="Mensagem para a Lumen"
        />

        <div className="composer-toolbar">
          <div className="composer-tools-left">
            <input
              ref={fileInputRef}
              id="file-upload-input"
              type="file"
              multiple
              hidden
              accept="image/*,.pdf,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.log,.java,.go,.rs,.c,.cpp,.php"
              onChange={handleFileChange}
            />
            <button
              type="button"
              id="attach-file-btn"
              className="tool-pill"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || isStreaming}
              title="Anexar arquivo (imagens, PDF, texto ou código)"
              aria-label="Anexar arquivo"
            >
              <IconPaperclip size={17} />
              <span className="tool-pill-label">Anexar</span>
            </button>

            <button
              type="button"
              id="web-search-toggle"
              className={`tool-pill ${webSearch ? 'active' : ''}`}
              onClick={onToggleWebSearch}
              aria-pressed={webSearch}
              title={webSearch ? 'Desativar pesquisa na web' : 'Ativar pesquisa na web'}
            >
              <IconGlobe size={17} />
              <span className="tool-pill-label">Pesquisar na web</span>
            </button>
          </div>

          <div className="composer-tools-right">
            {isStreaming ? (
              <button
                type="button"
                id="stop-generation-btn"
                className="send-btn stop"
                onClick={onStop}
                title="Interromper geração"
                aria-label="Interromper geração"
              >
                <IconStop size={15} />
              </button>
            ) : (
              <button
                type="button"
                id="send-message-btn"
                className="send-btn"
                onClick={onSend}
                disabled={!canSend}
                title="Enviar mensagem"
                aria-label="Enviar mensagem"
              >
                <IconSend size={18} />
              </button>
            )}
          </div>
        </div>
      </div>

      {showDisclaimer && (
        <div className="composer-disclaimer">
          A Lumen pode cometer erros. Verifique informações importantes e fontes citadas.
        </div>
      )}
    </div>
  );
}
