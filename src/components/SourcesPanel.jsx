import { useState } from 'react';
import { IconGlobe, IconChevronDown, IconChevronUp, IconExternal } from './Icons';

export function SourcesPanel({ sources, provider }) {
  const [expanded, setExpanded] = useState(true);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="sources-panel">
      <button
        type="button"
        className="sources-toggle"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <span className="sources-toggle-left">
          <IconGlobe size={16} />
          <span>
            {sources.length} {sources.length === 1 ? 'fonte consultada' : 'fontes consultadas'}
          </span>
          {provider && <span className="sources-provider-tag">{provider}</span>}
        </span>
        {expanded ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
      </button>

      {expanded && (
        <div className="sources-list">
          {sources.map((src, idx) => (
            <a
              key={`${src.url}-${idx}`}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="source-card"
            >
              <div className="source-card-top">
                <span className="source-index">{src.index || idx + 1}</span>
                <span className="source-domain">{src.domain}</span>
                <IconExternal size={12} />
              </div>
              <div className="source-title">{src.title}</div>
              {src.snippet && <div className="source-snippet">{src.snippet}</div>}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
