import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './utils/api';
import { exportConversationToMarkdown } from './utils/markdown';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Composer } from './components/Composer';
import { MessageItem } from './components/MessageItem';
import { SettingsView } from './components/SettingsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Toast } from './components/Toast';
import { IconArrowDown } from './components/Icons';

const DEFAULT_SETTINGS = {
  theme: 'light',
  fontSize: 'default',
  density: 'comfortable',
  sendWithEnter: true,
  showSuggestions: true,
  userName: 'Você',
  userEmail: '',
  model: '',
  systemPrompt: '',
};

export default function App() {
  const [status, setStatus] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [activeView, setActiveView] = useState('chat'); // 'chat' | 'settings'
  const [settingsTab, setSettingsTab] = useState('appearance');

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('lumen.sidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [prompt, setPrompt] = useState('');
  const [webSearch, setWebSearch] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [isUploading, setIsUploading] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamPhase, setStreamPhase] = useState(null); // 'searching' | 'generating'
  const abortControllerRef = useRef(null);

  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const [confirmState, setConfirmState] = useState(null);

  const viewportRef = useRef(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const shouldAutoScrollRef = useRef(true);

  const showToast = useCallback((message, variant = 'default') => {
    setToast({ message, variant });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  // Apply theme, font size & density to <html>
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      if (settings.theme === 'system') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
      } else {
        root.setAttribute('data-theme', settings.theme || 'light');
      }
    };
    applyTheme();
    root.setAttribute('data-font-size', settings.fontSize || 'default');
    root.setAttribute('data-density', settings.density || 'comfortable');

    if (settings.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
  }, [settings.theme, settings.fontSize, settings.density]);

  // Persist sidebar collapsed preference
  useEffect(() => {
    try {
      localStorage.setItem('lumen.sidebarCollapsed', String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  const refreshConversations = useCallback(async (q = searchQuery) => {
    try {
      const list = await api.listConversations(q);
      setConversations(list);
    } catch (err) {
      console.error('Erro ao listar conversas:', err);
    }
  }, [searchQuery]);

  const refreshStatus = useCallback(async () => {
    try {
      const s = await api.getStatus();
      setStatus(s);
    } catch (err) {
      console.error('Erro ao consultar status:', err);
    }
  }, []);

  // Initial load
  useEffect(() => {
    (async () => {
      try {
        const [st, cfg, convs] = await Promise.all([
          api.getStatus(),
          api.getSettings(),
          api.listConversations(),
        ]);
        setStatus(st);
        setSettings((prev) => ({ ...prev, ...cfg }));
        setConversations(convs);
      } catch (err) {
        showToast('Não foi possível conectar ao servidor backend.', 'error');
        console.error(err);
      }
    })();
  }, [showToast]);

  // Debounced history search
  useEffect(() => {
    const timer = setTimeout(() => {
      refreshConversations(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, refreshConversations]);

  const handleNewChat = useCallback(() => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    setActiveView('chat');
    setActiveConvId(null);
    setMessages([]);
    setPrompt('');
    setAttachments([]);
    setShowScrollBottom(false);
    shouldAutoScrollRef.current = true;
  }, [isStreaming]);

  // Keyboard shortcuts (Ctrl/Cmd + Shift + O for new chat)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleNewChat]);

  // Auto-scroll when streaming
  const scrollToBottom = useCallback((behavior = 'smooth') => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    if (shouldAutoScrollRef.current && messages.length > 0 && activeView === 'chat') {
      scrollToBottom(isStreaming ? 'auto' : 'smooth');
    }
  }, [messages, isStreaming, activeView, scrollToBottom]);

  const handleViewportScroll = () => {
    const el = viewportRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 120;
    shouldAutoScrollRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && messages.length > 0);
  };

  const handleUpdateSettings = async (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    try {
      const updated = await api.updateSettings(patch);
      setSettings((prev) => ({ ...prev, ...updated }));
    } catch (err) {
      showToast(err.message || 'Erro ao salvar configuração.', 'error');
    }
  };

  const handleSelectConversation = async (id) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    try {
      const conv = await api.getConversation(id);
      setActiveConvId(conv.id);
      setMessages(conv.messages || []);
      setActiveView('chat');
      shouldAutoScrollRef.current = true;
      setTimeout(() => scrollToBottom('auto'), 30);
    } catch (err) {
      showToast(err.message || 'Erro ao abrir conversa.', 'error');
    }
  };

  const handleOpenSettings = (tab = 'appearance') => {
    setSettingsTab(tab);
    setActiveView('settings');
    refreshStatus();
  };

  const handleAttachFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setIsUploading(true);
    try {
      const res = await api.uploadFiles(fileList);
      setAttachments((prev) => [...prev, ...(res.files || [])].slice(0, 5));
      showToast(
        res.files?.length === 1
          ? `Arquivo "${res.files[0].name}" anexado.`
          : `${res.files?.length || 0} arquivos anexados.`
      );
    } catch (err) {
      showToast(err.message || 'Falha ao anexar arquivo.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveAttachment = (id) => {
    setAttachments((prev) => prev.filter((f) => f.id !== id));
  };

  const handleStopGeneration = () => {
    abortControllerRef.current?.abort();
  };

  const runChatStream = async ({
    messageText,
    msgAttachments = [],
    useWebSearch = webSearch,
    regenerate = false,
    editMessageId = null,
    overrideConvId = activeConvId,
  }) => {
    if (isStreaming) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);
    setStreamPhase(useWebSearch ? 'searching' : 'generating');
    shouldAutoScrollRef.current = true;
    setActiveView('chat');

    const tempUserId = `tmp-user-${Date.now()}`;
    const tempAssistantId = `tmp-ai-${Date.now()}`;

    const placeholderAssistant = {
      id: tempAssistantId,
      role: 'assistant',
      content: '',
      sources: [],
      searchProvider: null,
      model: null,
      error: null,
      stopped: false,
      rating: null,
    };

    if (regenerate) {
      setMessages((prev) => {
        const lastUserIdx = [...prev].map((m) => m.role).lastIndexOf('user');
        const trimmed = lastUserIdx >= 0 ? prev.slice(0, lastUserIdx + 1) : prev;
        return [...trimmed, placeholderAssistant];
      });
    } else if (editMessageId) {
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === editMessageId);
        const kept = idx >= 0 ? prev.slice(0, idx) : prev;
        return [
          ...kept,
          {
            id: tempUserId,
            role: 'user',
            content: messageText,
            attachments: msgAttachments,
            webSearchUsed: useWebSearch,
          },
          placeholderAssistant,
        ];
      });
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: tempUserId,
          role: 'user',
          content: messageText,
          attachments: msgAttachments,
          webSearchUsed: useWebSearch,
        },
        placeholderAssistant,
      ]);
      setPrompt('');
      setAttachments([]);
    }

    let resolvedConvId = overrideConvId;

    try {
      await api.streamChat({
        payload: {
          conversationId: overrideConvId,
          message: messageText,
          attachments: msgAttachments,
          webSearch: useWebSearch,
          regenerate,
          editMessageId,
          model: settings.model || '',
        },
        signal: controller.signal,
        onEvent: (evt) => {
          if (evt.type === 'conversation') {
            resolvedConvId = evt.conversationId;
            setActiveConvId(evt.conversationId);
            if (!regenerate && evt.userMessage) {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempUserId ? evt.userMessage : m))
              );
            }
          } else if (evt.type === 'status') {
            setStreamPhase(evt.phase);
          } else if (evt.type === 'meta') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, model: evt.model, provider: evt.provider } : m
              )
            );
          } else if (evt.type === 'sources') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, sources: evt.sources || [], searchProvider: evt.searchProvider || null }
                  : m
              )
            );
          } else if (evt.type === 'delta') {
            setStreamPhase('generating');
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: (m.content || '') + evt.text } : m
              )
            );
          } else if (evt.type === 'error') {
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? { ...m, error: evt.error } : m))
            );
          } else if (evt.type === 'done') {
            if (evt.assistantMessage) {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempAssistantId ? evt.assistantMessage : m))
              );
            }
          }
        },
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId ? { ...m, stopped: true } : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId ? { ...m, error: err.message || 'Erro de conexão com o servidor.' } : m
          )
        );
        showToast(err.message || 'Erro ao gerar resposta.', 'error');
      }
    } finally {
      setIsStreaming(false);
      setStreamPhase(null);
      abortControllerRef.current = null;
      if (resolvedConvId) {
        refreshConversations(searchQuery);
      }
    }
  };

  const handleSend = () => {
    const text = prompt.trim();
    if (!text && attachments.length === 0) return;
    runChatStream({
      messageText: text,
      msgAttachments: attachments,
      useWebSearch: webSearch,
    });
  };

  const handleSelectSuggestion = (item) => {
    if (item.webSearch) setWebSearch(true);
    runChatStream({
      messageText: item.text,
      msgAttachments: [],
      useWebSearch: Boolean(item.webSearch),
    });
  };

  const handleRegenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser || !activeConvId) return;
    runChatStream({
      messageText: lastUser.content,
      useWebSearch: Boolean(lastUser.webSearchUsed || webSearch),
      regenerate: true,
      overrideConvId: activeConvId,
    });
  };

  const handleEditSubmit = (msgId, newText, msgAttachments, msgWebSearch) => {
    runChatStream({
      messageText: newText,
      msgAttachments,
      useWebSearch: Boolean(msgWebSearch),
      editMessageId: msgId,
      overrideConvId: activeConvId,
    });
  };

  const handleRateMessage = async (messageId, rating) => {
    if (!activeConvId) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, rating } : m))
    );
    try {
      await api.rateMessage(activeConvId, messageId, rating);
      if (rating === 'up') showToast('Obrigado pelo feedback positivo!');
      if (rating === 'down') showToast('Feedback registrado.');
    } catch (err) {
      showToast(err.message || 'Erro ao salvar avaliação.', 'error');
    }
  };

  const handleTogglePin = async (id, pinned) => {
    try {
      await api.updateConversation(id, { pinned });
      await refreshConversations(searchQuery);
      showToast(pinned ? 'Conversa fixada.' : 'Conversa desafixada.');
    } catch (err) {
      showToast(err.message || 'Erro ao atualizar conversa.', 'error');
    }
  };

  const handleRenameConversation = async (id, title) => {
    try {
      await api.updateConversation(id, { title });
      await refreshConversations(searchQuery);
      showToast('Conversa renomeada.');
    } catch (err) {
      showToast(err.message || 'Erro ao renomear conversa.', 'error');
    }
  };

  const handleExportConversation = async (id) => {
    try {
      const conv = await api.getConversation(id);
      const md = exportConversationToMarkdown(conv);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (conv.title || 'lumen-conversa')
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/(^-|-$)/g, '');
      a.download = `${safeName || 'lumen-conversa'}.md`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Conversa exportada em Markdown.');
    } catch (err) {
      showToast(err.message || 'Erro ao exportar conversa.', 'error');
    }
  };

  const handleExportAll = () => {
    window.location.href = api.exportUrl;
    showToast('Download iniciado.');
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    const action = confirmState;
    setConfirmState(null);

    if (action.type === 'delete-conv') {
      try {
        await api.deleteConversation(action.conv.id);
        if (activeConvId === action.conv.id) {
          handleNewChat();
        }
        await refreshConversations(searchQuery);
        showToast('Conversa excluída.');
      } catch (err) {
        showToast(err.message || 'Erro ao excluir conversa.', 'error');
      }
    } else if (action.type === 'clear-history') {
      try {
        await api.clearConversations();
        handleNewChat();
        setConversations([]);
        showToast('Histórico limpo com sucesso.');
      } catch (err) {
        showToast(err.message || 'Erro ao limpar histórico.', 'error');
      }
    }
  };

  const totalMessages = useMemo(
    () => conversations.reduce((acc, c) => acc + (c.messageCount || 0), 0),
    [conversations]
  );

  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  const composerEl = (
    <Composer
      value={prompt}
      onChange={setPrompt}
      onSend={handleSend}
      onStop={handleStopGeneration}
      isStreaming={isStreaming}
      webSearch={webSearch}
      onToggleWebSearch={() => setWebSearch((v) => !v)}
      attachments={attachments}
      onAttachFiles={handleAttachFiles}
      onRemoveAttachment={handleRemoveAttachment}
      isUploading={isUploading}
      sendWithEnter={settings.sendWithEnter}
      showDisclaimer={messages.length > 0}
      autoFocus={activeView === 'chat' && messages.length === 0}
    />
  );

  return (
    <div className="app-shell">
      <Sidebar
        conversations={conversations}
        activeId={activeConvId}
        activeView={activeView}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        searchQuery={searchQuery}
        userName={settings.userName}
        userEmail={settings.userEmail}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSearchChange={setSearchQuery}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onTogglePin={handleTogglePin}
        onRenameConversation={handleRenameConversation}
        onExportConversation={handleExportConversation}
        onRequestDelete={(conv) =>
          setConfirmState({
            type: 'delete-conv',
            conv,
            title: 'Excluir conversa?',
            description: `A conversa "${conv.title}" será removida permanentemente do seu histórico.`,
            confirmLabel: 'Excluir',
            danger: true,
          })
        }
        onOpenSettings={handleOpenSettings}
      />

      <main className="main-area">
        <TopBar
          status={status}
          activeView={activeView}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewChat={handleNewChat}
          onOpenSettings={handleOpenSettings}
        />

        {activeView === 'settings' ? (
          <SettingsView
            key={`${settings.userName}-${settings.userEmail}`}
            activeTab={settingsTab}
            onTabChange={setSettingsTab}
            settings={settings}
            status={status}
            conversationCount={conversations.length}
            messageCount={totalMessages}
            onUpdateSettings={handleUpdateSettings}
            onRefreshStatus={refreshStatus}
            onExportAll={handleExportAll}
            onRequestClearHistory={() =>
              setConfirmState({
                type: 'clear-history',
                title: 'Limpar todo o histórico?',
                description:
                  'Todas as conversas e mensagens salvas serão excluídas permanentemente. Esta ação não pode ser desfeita.',
                confirmLabel: 'Limpar tudo',
                danger: true,
              })
            }
            onBack={() => setActiveView('chat')}
            onToast={showToast}
          />
        ) : messages.length === 0 ? (
          <WelcomeScreen
            userName={settings.userName}
            showSuggestions={settings.showSuggestions}
            status={status}
            onSelectSuggestion={handleSelectSuggestion}
            onOpenSettings={handleOpenSettings}
            composerElement={composerEl}
          />
        ) : (
          <>
            <div
              ref={viewportRef}
              className="chat-viewport"
              onScroll={handleViewportScroll}
              role="log"
              aria-live="polite"
            >
              <div className="chat-container">
                {messages.map((msg, idx) => {
                  const isThisStreaming =
                    isStreaming && idx === messages.length - 1 && msg.role === 'assistant';
                  return (
                    <MessageItem
                      key={msg.id}
                      message={msg}
                      isStreaming={isThisStreaming}
                      streamPhase={isThisStreaming ? streamPhase : null}
                      isLastAssistant={msg.id === lastAssistantId}
                      onCopy={() => showToast('Resposta copiada!')}
                      onRate={handleRateMessage}
                      onRegenerate={handleRegenerate}
                      onEditSubmit={handleEditSubmit}
                      onToast={showToast}
                    />
                  );
                })}
              </div>
            </div>

            <div className="composer-dock">
              {showScrollBottom && (
                <button
                  type="button"
                  className="scroll-bottom-btn"
                  onClick={() => {
                    shouldAutoScrollRef.current = true;
                    scrollToBottom('smooth');
                  }}
                  aria-label="Ir para o final da conversa"
                  title="Ir para o final"
                >
                  <IconArrowDown size={18} />
                </button>
              )}
              {composerEl}
            </div>
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirmar'}
        danger={Boolean(confirmState?.danger)}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />

      <Toast toast={toast} />
    </div>
  );
}
