import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LumenLogo,
  IconMenu,
  IconPlus,
  IconSearch,
  IconClose,
  IconMessage,
  IconPin,
  IconMoreVert,
  IconEdit,
  IconTrash,
  IconDownload,
  IconSettings,
} from './Icons';

function getTimeBucket(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86400000;
  const t = date.getTime();
  if (t >= startToday) return 'Hoje';
  if (t >= startYesterday) return 'Ontem';
  return 'Anteriores';
}

function getInitials(name) {
  const clean = String(name || 'Você').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function Sidebar({
  conversations,
  activeId,
  activeView,
  collapsed,
  mobileOpen,
  searchQuery,
  userName,
  userEmail,
  onToggleCollapse,
  onCloseMobile,
  onSearchChange,
  onSelectConversation,
  onNewChat,
  onTogglePin,
  onRenameConversation,
  onExportConversation,
  onRequestDelete,
  onOpenSettings,
}) {
  const [menuState, setMenuState] = useState(null); // { conv, top, left }
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuState) return;
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuState(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setMenuState(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuState]);

  const { pinned, groups } = useMemo(() => {
    const pinnedList = conversations.filter((c) => c.pinned);
    const recentList = conversations.filter((c) => !c.pinned);
    const bucketOrder = ['Hoje', 'Ontem', 'Anteriores'];
    const map = { Hoje: [], Ontem: [], Anteriores: [] };
    for (const c of recentList) {
      map[getTimeBucket(c.updatedAt)].push(c);
    }
    return {
      pinned: pinnedList,
      groups: bucketOrder
        .map((label) => ({ label, items: map[label] }))
        .filter((g) => g.items.length > 0),
    };
  }, [conversations]);

  const openMenu = (e, conv) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 184;
    const left = Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12);
    const top = Math.min(rect.bottom + 6, window.innerHeight - 210);
    setMenuState({ conv, top, left: Math.max(12, left) });
  };

  const commitRename = (convId) => {
    const clean = editingTitle.trim();
    if (clean) {
      onRenameConversation(convId, clean);
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const renderItem = (conv) => {
    const isActive = activeView === 'chat' && activeId === conv.id;
    const isEditing = editingId === conv.id;

    return (
      <div
        key={conv.id}
        className={`conv-item ${isActive ? 'active' : ''}`}
        onClick={() => {
          if (!isEditing) {
            onSelectConversation(conv.id);
            onCloseMobile();
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !isEditing) {
            onSelectConversation(conv.id);
            onCloseMobile();
          }
        }}
        title={conv.title}
      >
        <span className="conv-item-icon">
          {conv.pinned ? <IconPin size={14} /> : <IconMessage size={15} />}
        </span>

        {isEditing ? (
          <input
            className="conv-rename-input"
            value={editingTitle}
            onChange={(e) => setEditingTitle(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onBlur={() => commitRename(conv.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename(conv.id);
              if (e.key === 'Escape') {
                setEditingId(null);
                setEditingTitle('');
              }
            }}
            autoFocus
            aria-label="Renomear conversa"
          />
        ) : (
          <span className="conv-item-title">{conv.title}</span>
        )}

        {!isEditing && (
          <button
            type="button"
            className="conv-item-menu-btn"
            onClick={(e) => openMenu(e, conv)}
            aria-label={`Opções para ${conv.title}`}
            aria-expanded={menuState?.conv.id === conv.id}
          >
            <IconMoreVert size={16} />
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className={`sidebar-scrim ${mobileOpen ? 'open' : ''}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Barra lateral de navegação"
      >
        <div className="sidebar-header">
          {!collapsed && (
            <button
              type="button"
              className="sidebar-brand"
              onClick={() => {
                onNewChat();
                onCloseMobile();
              }}
            >
              <LumenLogo size={20} className="accent-icon" />
              <span>Lumen</span>
            </button>
          )}

          <button
            type="button"
            id="sidebar-toggle-btn"
            className="icon-btn desktop-collapse-btn"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
          >
            <IconMenu size={20} />
          </button>

          <button
            type="button"
            className="icon-btn mobile-menu-btn"
            onClick={onCloseMobile}
            aria-label="Fechar menu"
          >
            <IconClose size={20} />
          </button>
        </div>

        <button
          type="button"
          id="sidebar-new-chat-btn"
          className="new-chat-btn"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          title="Nova conversa"
          aria-label="Nova conversa"
        >
          <IconPlus size={18} />
          {!collapsed && <span>Nova conversa</span>}
        </button>

        {!collapsed && (
          <>
            <div className="sidebar-search">
              <span className="sidebar-search-icon">
                <IconSearch size={15} />
              </span>
              <input
                type="text"
                id="history-search-input"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar no histórico…"
                aria-label="Pesquisar no histórico de conversas"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="sidebar-search-clear"
                  onClick={() => onSearchChange('')}
                  aria-label="Limpar busca"
                >
                  <IconClose size={13} />
                </button>
              )}
            </div>

            <div className="sidebar-scroll">
              {conversations.length === 0 ? (
                <div className="sidebar-empty">
                  {searchQuery
                    ? 'Nenhuma conversa encontrada para esta busca.'
                    : 'Suas conversas aparecerão aqui automaticamente.'}
                </div>
              ) : (
                <>
                  {pinned.length > 0 && (
                    <div className="sidebar-section">
                      <div className="sidebar-section-label">Fixadas</div>
                      {pinned.map(renderItem)}
                    </div>
                  )}

                  {groups.map((group) => (
                    <div key={group.label} className="sidebar-section">
                      <div className="sidebar-section-label">{group.label}</div>
                      {group.items.map(renderItem)}
                    </div>
                  ))}
                </>
              )}
            </div>
          </>
        )}

        {collapsed && <div style={{ flex: 1 }} />}

        <div className="sidebar-footer">
          <button
            type="button"
            id="sidebar-settings-btn"
            className={`sidebar-nav-btn ${activeView === 'settings' ? 'active' : ''}`}
            onClick={() => {
              onOpenSettings('appearance');
              onCloseMobile();
            }}
            title="Configurações"
            aria-label="Configurações"
          >
            <IconSettings size={19} />
            {!collapsed && <span>Configurações</span>}
          </button>

          <button
            type="button"
            className="profile-btn"
            onClick={() => {
              onOpenSettings('account');
              onCloseMobile();
            }}
            title="Perfil e conta"
            aria-label="Perfil e conta"
          >
            <span className="avatar-circle">{getInitials(userName)}</span>
            {!collapsed && (
              <span className="profile-meta">
                <span className="profile-name">{userName || 'Você'}</span>
                <span className="profile-sub">{userEmail || 'Configurar perfil'}</span>
              </span>
            )}
          </button>
        </div>
      </aside>

      {menuState && (
        <div
          ref={menuRef}
          className="context-menu"
          style={{ top: menuState.top, left: menuState.left }}
          role="menu"
        >
          <button
            type="button"
            className="context-menu-item"
            role="menuitem"
            onClick={() => {
              onTogglePin(menuState.conv.id, !menuState.conv.pinned);
              setMenuState(null);
            }}
          >
            <IconPin size={15} />
            <span>{menuState.conv.pinned ? 'Desafixar' : 'Fixar conversa'}</span>
          </button>

          <button
            type="button"
            className="context-menu-item"
            role="menuitem"
            onClick={() => {
              setEditingId(menuState.conv.id);
              setEditingTitle(menuState.conv.title);
              setMenuState(null);
            }}
          >
            <IconEdit size={15} />
            <span>Renomear</span>
          </button>

          <button
            type="button"
            className="context-menu-item"
            role="menuitem"
            onClick={() => {
              onExportConversation(menuState.conv.id);
              setMenuState(null);
            }}
          >
            <IconDownload size={15} />
            <span>Exportar Markdown</span>
          </button>

          <button
            type="button"
            className="context-menu-item danger"
            role="menuitem"
            onClick={() => {
              onRequestDelete(menuState.conv);
              setMenuState(null);
            }}
          >
            <IconTrash size={15} />
            <span>Excluir</span>
          </button>
        </div>
      )}
    </>
  );
}
