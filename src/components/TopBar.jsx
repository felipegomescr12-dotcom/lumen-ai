import { IconMenu, IconPlus, IconSettings, LumenLogo } from './Icons';

export function TopBar({
  status,
  activeView,
  onOpenMobileMenu,
  onNewChat,
  onOpenSettings,
}) {
  const isReady = Boolean(status?.aiConfigured);
  const statusShort = isReady ? status.activeModel || 'Conectado' : 'Configurar API';
  const statusLong = isReady ? `${status.activeModel || 'API pronta'}` : 'API não configurada';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-btn mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu lateral"
        >
          <IconMenu size={20} />
        </button>

        <button
          type="button"
          className="brand-chip"
          onClick={onNewChat}
          title="Voltar para tela inicial"
        >
          <LumenLogo size={18} />
          <span>Lumen</span>
        </button>

        {status && (
          <button
            type="button"
            id="api-status-pill"
            className="status-pill"
            onClick={() => onOpenSettings('ai')}
            title="Ver status e configuração da integração de IA"
          >
            <span className={`status-dot ${isReady ? 'ready' : 'warning'}`} />
            <span className="status-text-long">{statusLong}</span>
            <span className="status-text-short">{statusShort}</span>
          </button>
        )}
      </div>

      <div className="topbar-right">
        {activeView === 'chat' && (
          <button
            type="button"
            className="topbar-action-pill"
            onClick={onNewChat}
            title="Iniciar nova conversa"
            aria-label="Nova conversa"
          >
            <IconPlus size={18} />
            <span>Nova conversa</span>
          </button>
        )}

        <button
          type="button"
          className={`icon-btn ${activeView === 'settings' ? 'active' : ''}`}
          onClick={() => onOpenSettings('appearance')}
          title="Configurações"
          aria-label="Configurações"
        >
          <IconSettings size={19} />
        </button>
      </div>
    </header>
  );
}
