import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { OBJECT_CODES, findObjectCode, searchObjectCodes, suggestFromDescription } from '../utils/objectCodes.js';
import '../assets/styles/object-code.css';

const stop = (e) => e.stopPropagation(); // portals bubble to React parents

/** `value` is always the code (digits) or ''. `onChange` receives the code. */
export default function ObjectCodeField({ value, onChange, onBlur, description, disabled, ...inputProps }) {
  const [query, setQuery] = useState(null); // text being typed; null = show the selection
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [browsing, setBrowsing] = useState(false);
  const [pos, setPos] = useState(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const typedRef = useRef(''); // last code this field sent up itself

  const selected = findObjectCode(value);
  const shown = query !== null ? query : selected ? selected.name : value || '';
  const typing = query !== null && query.trim() !== '';
  const results = typing ? searchObjectCodes(query)
    : value ? [] : suggestFromDescription(description);

  // A code set from outside (auto-fill) replaces whatever was half-typed.
  useEffect(() => { if (value && value !== typedRef.current) setQuery(null); }, [value]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = inputRef.current.getBoundingClientRect();
      const width = Math.min(Math.max(r.width, 340), window.innerWidth - 16);
      const below = window.innerHeight - r.bottom - 12;
      const up = below < 220 && r.top > below;
      setPos({
        left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
        width,
        maxHeight: Math.min(320, up ? r.top - 12 : below),
        ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 })
      });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (o) => {
    onChange(o.code);
    setQuery(null);
    setOpen(false);
    setBrowsing(false);
    setActive(-1);
  };

  const type = (text) => {
    setQuery(text);
    setOpen(true);
    setActive(-1);
    // Numeric codes can still be typed or pasted by hand.
    typedRef.current = /^\d+$/.test(text.trim()) ? text.trim() : '';
    onChange(typedRef.current);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive(i => results.length ? (Math.max(i, step > 0 ? -1 : 0) + step + results.length) % results.length : -1);
    } else if (e.key === 'Enter' && open && results.length) {
      e.preventDefault();
      choose(results[Math.max(active, 0)]);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  const expanded = open && !disabled && (results.length > 0 || typing);

  return (
    <div className="oc-field">
      <input
        {...inputProps}
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        autoComplete="off"
        placeholder="Type an expense, e.g. Training"
        value={shown}
        title={selected ? selected.name : undefined}
        disabled={disabled}
        onChange={e => type(e.target.value)}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setOpen(false);
          if (value || !query?.trim()) setQuery(null);
          onBlur?.();
        }}
      />
      <div className="oc-meta">
        <span>
          {selected ? `${selected.code} (${selected.cls})`
            : typing && !value ? 'Pick an expense from the list'
            : value ? 'Code is not in the official list' : ''}
        </span>
        {!disabled && (
          <button type="button" className="oc-link" onClick={() => setBrowsing(true)}>Browse list</button>
        )}
      </div>

      {expanded && pos && createPortal(
        <ul className="oc-popup" id={listId} role="listbox" ref={listRef} style={pos}
          onMouseDown={e => { e.preventDefault(); stop(e); }} onClick={stop}>
          {!typing && <li className="oc-note">Suggested from your description</li>}
          {results.length === 0 && <li className="oc-note">No match. Try another word, or use Browse list.</li>}
          {results.map((o, i) => (
            <li key={o.code} role="option" aria-selected={i === active} className="oc-option" onClick={() => choose(o)}>
              <span>{o.name}</span>
              <small>{o.code} · {o.cls} · {o.group}</small>
            </li>
          ))}
        </ul>,
        document.body
      )}

      {browsing && createPortal(
        <BrowseDialog current={value} onChoose={choose} onClose={() => setBrowsing(false)} />,
        document.body
      )}
    </div>
  );
}

function BrowseDialog({ current, onChoose, onClose }) {
  const [filter, setFilter] = useState('');
  const [cls, setCls] = useState('All');
  const list = (filter.trim() ? searchObjectCodes(filter) : OBJECT_CODES)
    .filter(o => cls === 'All' || o.cls === cls);
  const groups = list.reduce((map, o) => {
    const key = `${o.group} (${o.cls})`;
    map.set(key, [...(map.get(key) || []), o]);
    return map;
  }, new Map());

  return (
    <div className="oc-backdrop" onClick={e => { stop(e); if (e.target === e.currentTarget) onClose(); }}
      onMouseDown={stop} onKeyDown={e => { stop(e); if (e.key === 'Escape') onClose(); }}>
      <div className="oc-dialog" role="dialog" aria-modal="true" aria-label="Object code list">
        <header>
          <h3>Object code list</h3>
          <button type="button" className="oc-link" onClick={onClose}>Close</button>
        </header>
        <div className="oc-filters">
          <input autoFocus value={filter} onChange={e => setFilter(e.target.value)}
            placeholder="Search by expense or code" aria-label="Search object codes" />
          <select value={cls} onChange={e => setCls(e.target.value)} aria-label="Budget classification">
            <option value="All">MOOE and CO</option>
            <option value="MOOE">MOOE</option>
            <option value="CO">CO</option>
          </select>
        </div>
        <div className="oc-scroll">
          {list.length === 0 && <p className="oc-note">No match. Try a shorter word.</p>}
          {[...groups].map(([group, items]) => (
            <section key={group}>
              <h4>{group}</h4>
              {items.map(o => (
                <button type="button" key={o.code} onClick={() => onChoose(o)}
                  className={`oc-option ${o.code === current ? 'oc-current' : ''}`}>
                  <span>{o.name}</span>
                  <small>{o.code}</small>
                </button>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
