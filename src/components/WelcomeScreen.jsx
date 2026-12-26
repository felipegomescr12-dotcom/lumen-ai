import {
  LumenLogo,
  IconCode,
  IconBook,
  IconLightbulb,
  IconGlobe,
  IconAlert,
} from './Icons';

const SUGGESTIONS = [
  {
    id: 'code',
    text: 'Crie uma API REST simples em Node.js com boas práticas e tratamento de erros',
    icon: IconCode,
    webSearch: false,
  },
  {
    id: 'explain',
    text: 'Explique computação quântica de forma clara, usando analogias do dia a dia',
    icon: IconBook,
    webSearch: false,
  },
  {
    id: 'ideas',
    text: 'Sugira 5 ideias de projetos práticos para aprender inteligência artificial',
    icon: IconLightbulb,
    webSearch: false,
  },
  {
    id: 'search',
    text: 'Quais são as principais tendências em inteligência artificial neste ano?',
    icon: IconGlobe,
    webSearch: true,
  },
];

export function WelcomeScreen({
  userName,
  showSuggestions,
  status,
  onSelectSuggestion,
  onOpenSettings,
  composerElement,
}) {
  const displayName = userName && userName !== 'Você' ? `, ${userName.split(' ')[0]}` : '';

  return (
    <section className="welcome-screen" aria-label="Boas-vindas à Lumen">
      <div className="welcome-hero">
        <div className="welcome-mark">
          <LumenLogo size={26} />
        </div>
        <h1 className="welcome-title">Olá{displayName}. Como posso ajudar hoje?</h1>
        <p className="welcome-subtitle">
          Tire dúvidas, escreva códigos, analise arquivos ou pesquise informações atualizadas na web em um só lugar.
        </p>
      </div>

      <div className="welcome-composer-wrap">{composerElement}</div>

      {status && !status.aiConfigured && (
        <div className="api-banner" role="note">
          <div className="api-banner-text">
            <IconAlert size={17} />
            <span>
              Nenhuma chave de API configurada ainda no servidor (<code>.env</code>). O envio de arquivos e a pesquisa na web já estão ativos.
            </span>
          </div>
          <button
            type="button"
            className="api-banner-btn"
            onClick={() => onOpenSettings('ai')}
          >
            Configurar API
          </button>
        </div>
      )}

      {showSuggestions && (
        <div className="suggestions-grid" aria-label="Sugestões de perguntas">
          {SUGGESTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="suggestion-card"
                onClick={() => onSelectSuggestion(item)}
              >
                <span className="suggestion-card-text">{item.text}</span>
                <span className="suggestion-card-icon">
                  <Icon size={16} />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
