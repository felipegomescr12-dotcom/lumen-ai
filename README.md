# Lumen — Plataforma Web de Inteligência Artificial

Uma plataforma web completa de inteligência artificial inspirada na elegância, simplicidade e experiência de uso do **Google Gemini**. Desenvolvida em português com **React + Vite + Vanilla CSS** no frontend e **Node.js + Express** no backend.

## Principais Funcionalidades

- **Interface inspirada no ecossistema Google**: superfícies claras em branco e cinza suave (`#FFFFFF` / `#F0F4F9`), tema escuro nativo (`#131314` / `#1E1F20`), tipografia moderna (`DM Sans`, `Inter` e `JetBrains Mono`), bordas arredondadas e ícones SVG profissionais.
- **Chat em streaming (SSE)**: respostas progressivas com suporte completo a Markdown GFM (títulos, listas, tabelas responsivas, blocos de código com *syntax highlighting* e botão de copiar código).
- **Controles completos de conversa**: copiar resposta, avaliar (gostei / não gostei), regenerar resposta, editar mensagem e reenviar, e **interromper geração** via `AbortController`.
- **Pesquisa na Web integrada**: modo alternável diretamente no campo de conversa, exibindo fontes reais consultadas, domínios, trechos e links clicáveis acima da resposta.
- **Anexo e interpretação de arquivos**: upload com botão ou *drag & drop* para imagens (`PNG`, `JPG`, `WEBP`, `GIF`), documentos (`PDF`, `TXT`, `MD`, `CSV`, `JSON`) e arquivos de código.
- **Barra lateral estilo Gemini**: expandir/recolher suave no desktop, gaveta responsiva no mobile, nova conversa, pesquisa no histórico por título e conteúdo, conversas fixadas, agrupamento por data (Hoje / Ontem / Anteriores), renomear inline, exportar em Markdown e excluir com confirmação.
- **Configurações completas**: temas Claro, Escuro e Sistema, tamanho de fonte, densidade, modelo preferido, instruções personalizadas (*System Prompt*), status das integrações em tempo real, exportação e limpeza de histórico, e perfil do usuário.
- **Persistência e segurança**: conversas e preferências salvas localmente no backend (`server/data/store.json`). Chaves de API permanecem apenas no servidor via variáveis de ambiente (`.env`), nunca expostas ao cliente.

## Como Executar

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar variáveis de ambiente

Copie `.env.example` para `.env`:

```bash
cp .env.example .env
```

Preencha **pelo menos um** provedor de IA:

```env
# Opção 1: Google Gemini (recomendado — suporta visão, arquivos e Google Search Grounding)
GEMINI_API_KEY=sua_chave_aqui
GEMINI_MODEL=gemini-2.5-flash

# Opção 2: Qualquer API compatível com OpenAI (OpenAI, Groq, OpenRouter, DeepSeek, Ollama)
OPENAI_API_KEY=sua_chave_aqui
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini

# Pesquisa na Web dedicada (opcional)
TAVILY_API_KEY=sua_chave_tavily
BRAVE_SEARCH_API_KEY=sua_chave_brave
```

> **Transparência:** Caso nenhuma chave de API esteja configurada no `.env`, a plataforma **não simula respostas de IA com textos fixos**. Ela exibe um aviso estruturado explicando como ativar o provedor, mantendo totalmente funcionais a persistência de conversas, o processamento de arquivos enviados e a pesquisa na web (via fallback público quando acessível).

### 3. Iniciar em modo desenvolvimento

Inicia o backend Express (`http://localhost:3001`) e o frontend Vite (`http://localhost:5173`) simultaneamente:

```bash
npm run dev
```

### 4. Build e execução em produção

```bash
npm run build
npm start
```

Em produção, o servidor Express serve automaticamente o frontend compilado em `http://localhost:3001`.

## Estrutura do Projeto

```text
lumen-ai/
├── .env.example                 # Modelo documentado de variáveis de ambiente
├── index.html                   # Metadados PT-BR, favicon SVG e fontes Google
├── vite.config.js               # Proxy /api -> localhost:3001
├── server/
│   ├── index.js                 # Servidor Express, SSE /api/chat, CRUD, upload e busca
│   ├── config.js                # Carregamento seguro de .env e status público
│   ├── store.js                 # Persistência atômica em JSON
│   └── services/
│       ├── aiService.js         # Integração streaming Gemini + OpenAI-compatível
│       ├── searchService.js     # Busca real (Tavily, Brave, DuckDuckGo e Wikipédia)
│       └── fileService.js       # Validação e extração de texto/PDF/imagens
└── src/
    ├── index.css                # Design system Material 3 (Claro / Escuro)
    ├── App.jsx                  # Orquestração da aplicação e streaming
    ├── utils/
    │   ├── api.js               # Cliente API e leitor SSE com AbortController
    │   └── markdown.js          # Renderização GFM + highlight.js + DOMPurify
    └── components/
        ├── Icons.jsx            # Biblioteca uniforme de ícones SVG
        ├── Sidebar.jsx          # Barra lateral expansível e menu de contexto
        ├── TopBar.jsx           # Cabeçalho minimalista com status da API
        ├── WelcomeScreen.jsx    # Tela inicial com saudação e sugestões
        ├── Composer.jsx         # Campo de entrada estilo Gemini
        ├── MessageItem.jsx      # Mensagens, Markdown, ações e edição inline
        ├── SourcesPanel.jsx     # Cartões expansíveis de fontes da web
        ├── SettingsView.jsx     # Página completa de configurações
        ├── ConfirmDialog.jsx    # Modal acessível de confirmação
        └── Toast.jsx            # Notificações discretas
```

## Endpoints da API Backend

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/health` | Verifica disponibilidade do servidor |
| `GET` | `/api/status` | Retorna status público dos provedores (sem expor chaves) |
| `GET` / `PATCH` | `/api/settings` | Lê e atualiza preferências do usuário |
| `GET` / `POST` / `DELETE` | `/api/conversations` | Lista/busca, cria ou limpa conversas |
| `GET` / `PATCH` / `DELETE` | `/api/conversations/:id` | Obtém, renomeia/fixa ou exclui conversa |
| `PATCH` | `/api/conversations/:id/messages/:messageId` | Salva avaliação (`up`/`down`) |
| `GET` | `/api/export` | Exporta todas as conversas em JSON |
| `POST` | `/api/upload` | Valida e processa anexos (imagens, PDF, texto/código) |
| `POST` | `/api/search` | Executa pesquisa na web e retorna fontes estruturadas |
| `POST` | `/api/chat` | Streaming SSE completo (chat + busca web + persistência) |

## Atalhos de Teclado

- `Enter`: Enviar mensagem (configurável em **Configurações → Conta**)
- `Shift + Enter`: Nova linha
- `Ctrl + Shift + O` (ou `Cmd + Shift + O`): Iniciar nova conversa
- `Esc`: Fechar menus e diálogos abertos
