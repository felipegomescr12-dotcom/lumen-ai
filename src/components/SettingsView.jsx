import { useState } from 'react';
import {
  IconArrowLeft,
  IconSun,
  IconMoon,
  IconMonitor,
  IconCpu,
  IconDatabase,
  IconUser,
  IconInfo,
  IconDownload,
  IconTrash,
  IconRefresh,
  LumenLogo,
} from './Icons';

const TABS = [
  { id: 'appearance', label: 'Aparência', icon: IconSun },
  { id: 'ai', label: 'Inteligência Artificial', icon: IconCpu },
  { id: 'history', label: 'Histórico e Dados', icon: IconDatabase },
  { id: 'account', label: 'Conta e Preferências', icon: IconUser },
  { id: 'about', label: 'Sobre', icon: IconInfo },
];

export function SettingsView({
  activeTab = 'appearance',
  onTabChange,
  settings,
  status,
  conversationCount,
  messageCount,
  onUpdateSettings,
  onRefreshStatus,
  onExportAll,
  onRequestClearHistory,
  onBack,
  onToast,
}) {
  const [userName, setUserName] = useState(settings.userName || 'Você');
  const [userEmail, setUserEmail] = useState(settings.userEmail || '');
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt || '');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await onUpdateSettings({ userName: userName.trim() || 'Você', userEmail: userEmail.trim() });
    onToast?.('Perfil atualizado.');
  };

  const handleSavePrompt = async (e) => {
    e.preventDefault();
    await onUpdateSettings({ systemPrompt: systemPrompt.trim() });
    onToast?.('Instruções personalizadas salvas.');
  };

  return (
    <section className="settings-view" aria-label="Configurações da Lumen">
      <div className="settings-inner">
        <div className="settings-header">
          <button
            type="button"
            className="icon-btn"
            onClick={onBack}
            aria-label="Voltar para conversa"
            title="Voltar para conversa"
          >
            <IconArrowLeft size={20} />
          </button>
          <h1>Configurações</h1>
        </div>

        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Categorias de configurações">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  id={`settings-tab-${tab.id}`}
                  className={`settings-tab ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => onTabChange(tab.id)}
                >
                  <Icon size={18} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="settings-panel">
            {activeTab === 'appearance' && (
              <>
                <div className="settings-card">
                  <h2>Tema</h2>
                  <p className="settings-card-desc">
                    Escolha a aparência visual da interface Lumen.
                  </p>
                  <div className="theme-cards">
                    <button
                      type="button"
                      id="theme-option-light"
                      className={`theme-option ${settings.theme === 'light' ? 'active' : ''}`}
                      onClick={() => onUpdateSettings({ theme: 'light' })}
                    >
                      <IconSun size={20} />
                      <span>Claro</span>
                    </button>
                    <button
                      type="button"
                      id="theme-option-dark"
                      className={`theme-option ${settings.theme === 'dark' ? 'active' : ''}`}
                      onClick={() => onUpdateSettings({ theme: 'dark' })}
                    >
                      <IconMoon size={20} />
                      <span>Escuro</span>
                    </button>
                    <button
                      type="button"
                      id="theme-option-system"
                      className={`theme-option ${settings.theme === 'system' ? 'active' : ''}`}
                      onClick={() => onUpdateSettings({ theme: 'system' })}
                    >
                      <IconMonitor size={20} />
                      <span>Sistema</span>
                    </button>
                  </div>
                </div>

                <div className="settings-card">
                  <h2>Preferências de Interface</h2>

                  <div className="setting-row">
                    <div className="setting-label">
                      <span className="setting-title">Tamanho do texto</span>
                      <span className="setting-hint">Ajuste a leitura nas conversas.</span>
                    </div>
                    <div className="segmented" role="group" aria-label="Tamanho do texto">
                      {[
                        { id: 'compact', label: 'Compacto' },
                        { id: 'default', label: 'Padrão' },
                        { id: 'large', label: 'Grande' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={settings.fontSize === opt.id ? 'active' : ''}
                          onClick={() => onUpdateSettings({ fontSize: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="setting-row">
                    <div className="setting-label">
                      <span className="setting-title">Espaçamento das mensagens</span>
                      <span className="setting-hint">Mais respiro visual ou maior densidade na tela.</span>
                    </div>
                    <div className="segmented" role="group" aria-label="Espaçamento das mensagens">
                      {[
                        { id: 'comfortable', label: 'Confortável' },
                        { id: 'compact', label: 'Compacto' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={settings.density === opt.id ? 'active' : ''}
                          onClick={() => onUpdateSettings({ density: opt.id })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="setting-row">
                    <div className="setting-label">
                      <span className="setting-title">Mostrar sugestões na tela inicial</span>
                      <span className="setting-hint">Exibe atalhos rápidos para começar uma conversa.</span>
                    </div>
                    <button
                      type="button"
                      className={`toggle-switch ${settings.showSuggestions ? 'on' : ''}`}
                      onClick={() => onUpdateSettings({ showSuggestions: !settings.showSuggestions })}
                      role="switch"
                      aria-checked={settings.showSuggestions}
                      aria-label="Mostrar sugestões na tela inicial"
                    />
                  </div>
                </div>
              </>
            )}

            {activeTab === 'ai' && (
              <>
                <div className="settings-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <h2>Status das Integrações</h2>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ height: 32, padding: '0 12px', fontSize: 12.5 }}
                      onClick={onRefreshStatus}
                    >
                      <IconRefresh size={14} />
                      <span>Atualizar</span>
                    </button>
                  </div>
                  <p className="settings-card-desc">
                    As credenciais ficam protegidas exclusivamente no servidor via variáveis de ambiente (<code>.env</code>) e nunca são enviadas ao navegador.
                  </p>

                  <div className="provider-grid">
                    <div className="provider-tile">
                      <div className="provider-tile-head">
                        <span>Google Gemini</span>
                        <span className={`badge ${status?.providers?.gemini?.configured ? 'badge-ok' : 'badge-warn'}`}>
                          {status?.providers?.gemini?.configured ? 'Ativo' : 'Pendente'}
                        </span>
                      </div>
                      <span className="setting-hint">
                        Modelo padrão: <code>{status?.providers?.gemini?.defaultModel || 'gemini-2.5-flash'}</code>
                      </span>
                    </div>

                    <div className="provider-tile">
                      <div className="provider-tile-head">
                        <span>API compatível OpenAI</span>
                        <span className={`badge ${status?.providers?.openai?.configured ? 'badge-ok' : 'badge-neutral'}`}>
                          {status?.providers?.openai?.configured ? 'Ativo' : 'Opcional'}
                        </span>
                      </div>
                      <span className="setting-hint">
                        OpenAI, Groq, OpenRouter, DeepSeek ou Ollama.
                      </span>
                    </div>

                    <div className="provider-tile">
                      <div className="provider-tile-head">
                        <span>Pesquisa na Web</span>
                        <span className="badge badge-ok">
                          {status?.search?.tavilyConfigured
                            ? 'Tavily'
                            : status?.search?.braveConfigured
                              ? 'Brave'
                              : status?.search?.geminiGroundingAvailable
                                ? 'Google Grounding'
                                : 'Fallback público'}
                        </span>
                      </div>
                      <span className="setting-hint">
                        Consulta fontes reais diretamente na conversa.
                      </span>
                    </div>

                    <div className="provider-tile">
                      <div className="provider-tile-head">
                        <span>Leitura de Arquivos</span>
                        <span className="badge badge-ok">Ativo</span>
                      </div>
                      <span className="setting-hint">
                        PDF, TXT, Markdown, CSV, JSON, código e imagens (até {status?.maxUploadMb || 10} MB).
                      </span>
                    </div>
                  </div>
                </div>

                <div className="settings-card">
                  <h2>Modelo e Instruções</h2>
                  <div className="field-group">
                    <label htmlFor="model-select">Modelo preferido</label>
                    <select
                      id="model-select"
                      className="select-input"
                      value={settings.model || ''}
                      onChange={(e) => onUpdateSettings({ model: e.target.value })}
                    >
                      <option value="">Automático (usar padrão do servidor)</option>
                      {(status?.availableModels || []).map((m) => (
                        <option key={m.id} value={m.id} disabled={!m.available}>
                          {m.name} — {m.description} {m.available ? '' : '(chave não configurada)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <form className="field-group" onSubmit={handleSavePrompt}>
                    <label htmlFor="system-prompt-input">Instruções personalizadas (System Prompt)</label>
                    <textarea
                      id="system-prompt-input"
                      className="text-area"
                      value={systemPrompt}
                      onChange={(e) => setSystemPrompt(e.target.value)}
                      placeholder="Ex.: Responda de forma concisa, priorizando exemplos práticos em TypeScript."
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                      <button type="submit" className="btn btn-primary">
                        Salvar instruções
                      </button>
                    </div>
                  </form>
                </div>

                <div className="settings-card">
                  <h2>Como ativar sua chave de API</h2>
                  <p className="settings-card-desc">
                    Copie o arquivo <code>.env.example</code> para <code>.env</code> na pasta raiz do projeto, preencha sua chave e reinicie o servidor:
                  </p>
                  <pre className="env-snippet">{`# Google Gemini (recomendado)
GEMINI_API_KEY=sua_chave_do_google_ai_studio
GEMINI_MODEL=gemini-2.5-flash

# Ou qualquer API compatível com OpenAI
OPENAI_API_KEY=sua_chave
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini

# Pesquisa na Web dedicada (opcional)
TAVILY_API_KEY=sua_chave_tavily
BRAVE_SEARCH_API_KEY=sua_chave_brave`}</pre>
                </div>
              </>
            )}

            {activeTab === 'history' && (
              <div className="settings-card">
                <h2>Gerenciamento de Histórico</h2>
                <p className="settings-card-desc">
                  Suas conversas ficam salvas localmente no backend para continuidade entre sessões.
                </p>

                <div className="stat-row">
                  <div className="stat-box">
                    <div className="stat-value">{conversationCount}</div>
                    <div className="stat-label">Conversas salvas</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-value">{messageCount}</div>
                    <div className="stat-label">Mensagens totais</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-value">JSON</div>
                    <div className="stat-label">Armazenamento local</div>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-label">
                    <span className="setting-title">Exportar todas as conversas</span>
                    <span className="setting-hint">Baixe uma cópia completa em formato JSON.</span>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={onExportAll}>
                    <IconDownload size={16} />
                    <span>Exportar</span>
                  </button>
                </div>

                <div className="setting-row">
                  <div className="setting-label">
                    <span className="setting-title">Apagar todo o histórico</span>
                    <span className="setting-hint">Remove permanentemente todas as conversas salvas.</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={onRequestClearHistory}
                    disabled={conversationCount === 0}
                  >
                    <IconTrash size={16} />
                    <span>Limpar histórico</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'account' && (
              <div className="settings-card">
                <h2>Perfil e Preferências de Uso</h2>
                <form style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={handleSaveProfile}>
                  <div className="field-group">
                    <label htmlFor="profile-name-input">Nome de exibição</label>
                    <input
                      id="profile-name-input"
                      type="text"
                      className="text-input"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="Como a Lumen deve chamar você?"
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="profile-email-input">E-mail</label>
                    <input
                      id="profile-email-input"
                      type="email"
                      className="text-input"
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn btn-primary">
                      Salvar perfil
                    </button>
                  </div>
                </form>

                <div className="setting-row" style={{ marginTop: 6 }}>
                  <div className="setting-label">
                    <span className="setting-title">Enviar mensagem com Enter</span>
                    <span className="setting-hint">
                      Quando ativado, Shift+Enter quebra linha. Quando desativado, use Ctrl+Enter para enviar.
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`toggle-switch ${settings.sendWithEnter ? 'on' : ''}`}
                    onClick={() => onUpdateSettings({ sendWithEnter: !settings.sendWithEnter })}
                    role="switch"
                    aria-checked={settings.sendWithEnter}
                    aria-label="Enviar mensagem com Enter"
                  />
                </div>
              </div>
            )}

            {activeTab === 'about' && (
              <div className="settings-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div className="welcome-mark" style={{ width: 44, height: 44, margin: 0 }}>
                    <LumenLogo size={24} />
                  </div>
                  <div>
                    <h2 style={{ marginBottom: 2 }}>Lumen AI</h2>
                    <span className="setting-hint">Versão 1.0.0 · Plataforma Web de Inteligência Artificial</span>
                  </div>
                </div>

                <p className="setting-hint" style={{ fontSize: 14, lineHeight: 1.65 }}>
                  A <strong>Lumen</strong> foi projetada com uma arquitetura modular frontend + backend para oferecer uma experiência de conversa limpa, rápida e responsiva inspirada no ecossistema Google.
                </p>

                <div className="setting-row">
                  <div className="setting-label">
                    <span className="setting-title">Segurança de credenciais</span>
                    <span className="setting-hint">
                      Chaves de API permanecem exclusivamente no servidor (<code>.env</code>) com streaming SSE protegido.
                    </span>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-label">
                    <span className="setting-title">Recursos integrados</span>
                    <span className="setting-hint">
                      Markdown GFM com tabelas e syntax highlighting, pesquisa na web com fontes, leitura de arquivos (PDF/código/imagens), regeneração, edição, avaliação e temas Claro/Escuro.
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
