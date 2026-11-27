import React, { useState, useEffect, useRef } from 'react';
import { Search, X, Loader2, Sparkles, Clock, Trash2 } from 'lucide-react';

const HISTORY_KEY = 'siw_search_history';

const CURATED_PROMPTS = [
  'black dog',
  'red hat',
  'cute panda',
  'vintage camera',
  'planet saturn',
  'classic guitar',
  'cheese pizza',
  'ancient pyramid',
];

export function loadSearchHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function saveSearchHistory(query) {
  const clean = (query || '').trim();
  if (!clean) return [];
  const current = loadSearchHistory().filter((item) => item.toLowerCase() !== clean.toLowerCase());
  const updated = [clean, ...current].slice(0, 8);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function clearSearchHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
}

export function SearchBar({
  onSearch,
  isLoading = false,
  initialValue = '',
  placeholder = 'Search by name or describe an image in English (e.g. "vintage camera", "cute panda")...',
  showSuggestions = true,
  size = 'lg',
  className = '',
}) {
  const [value, setValue] = useState(initialValue);
  const [focused, setFocused] = useState(false);
  const [history, setHistory] = useState(() => loadSearchHistory());
  const inputRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    setValue(initialValue || '');
  }, [initialValue]);

  // Global "/" shortcut to focus search when not typing in another field
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const submitQuery = (q) => {
    const clean = (q || '').trim();
    if (!clean) return;
    setValue(clean);
    setHistory(saveSearchHistory(clean));
    setFocused(false);
    onSearch?.(clean);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitQuery(value);
  };

  const handleClearHistory = () => {
    clearSearchHistory();
    setHistory([]);
  };

  const isLarge = size === 'lg';

  return (
    <div ref={wrapRef} className={`w-full ${className}`}>
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <span className="absolute left-4 text-ink-muted pointer-events-none">
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin text-brand-500" />
          ) : (
            <Search className="w-5 h-5" />
          )}
        </span>

        <input
          ref={inputRef}
          type="search"
          value={value}
          onFocus={() => setFocused(true)}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          aria-label="Semantic image search"
          className={`w-full bg-surface-elevated border border-line hover:border-line-strong focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none text-ink placeholder:text-ink-muted transition-all shadow-card ${
            isLarge ? 'h-14 pl-12 pr-32 rounded-2xl text-sm sm:text-base' : 'h-11 pl-11 pr-28 rounded-xl text-sm'
          }`}
        />

        <div className="absolute right-2 flex items-center gap-1.5">
          {value ? (
            <button
              type="button"
              onClick={() => {
                setValue('');
                inputRef.current?.focus();
              }}
              aria-label="Clear query"
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono text-ink-muted bg-surface-subtle border border-line rounded-md">
              /
            </kbd>
          )}

          <button
            type="submit"
            disabled={!value.trim() || isLoading}
            className={`inline-flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-colors disabled:opacity-50 ${
              isLarge ? 'h-10 px-4 rounded-xl text-sm' : 'h-8 px-3.5 rounded-lg text-xs'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
        </div>

        {/* Recent Search History Popover */}
        {focused && history.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-2 z-30 bg-surface-elevated border border-line rounded-2xl shadow-elevated overflow-hidden animate-fade-in">
            <div className="px-4 py-2.5 border-b border-line flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-muted flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Recent searches
              </span>
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-xs text-ink-muted hover:text-rose-600 inline-flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            </div>
            <div className="py-1">
              {history.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => submitQuery(item)}
                  className="w-full px-4 py-2 text-left text-sm text-ink-secondary hover:text-ink hover:bg-surface-subtle flex items-center gap-2.5 transition-colors"
                >
                  <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  <span className="truncate">{item}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </form>

      {showSuggestions && (
        <div className="mt-3 flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-medium text-ink-muted mr-1">Popular prompts:</span>
          {CURATED_PROMPTS.map((word) => (
            <button
              key={word}
              type="button"
              onClick={() => submitQuery(word)}
              className="px-2.5 py-1 text-xs font-medium bg-surface-elevated hover:bg-brand-50 dark:hover:bg-brand-500/15 text-ink-secondary hover:text-brand-700 dark:hover:text-brand-300 border border-line hover:border-brand-300 dark:hover:border-brand-500/40 rounded-lg transition-colors"
            >
              {word}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
