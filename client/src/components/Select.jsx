import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

// Dropdown styled like the site's menus. options: [{ value, label, image?, hint? }].
// The list is rendered in a portal with fixed positioning so scrolling panels and windows never clip it.
export default function Select({ id, value, onChange, options, placeholder = 'Choose…', required = false, ariaLabel, className = '' }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const selected = options.find((o) => String(o.value) === String(value));

  function place() {
    const r = buttonRef.current?.getBoundingClientRect();
    if (!r) return;
    const height = Math.min(300, options.length * 42 + 12);
    const below = window.innerHeight - r.bottom - 12;
    const up = below < height && r.top > below;
    setPos({ left: r.left, width: r.width, top: up ? undefined : r.bottom + 6, bottom: up ? window.innerHeight - r.top + 6 : undefined, maxHeight: Math.max(160, (up ? r.top : below) - 12) });
  }

  function openList() {
    place();
    setActive(Math.max(0, options.findIndex((o) => String(o.value) === String(value))));
    setOpen(true);
  }

  function pick(o) {
    onChange(o.value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  useLayoutEffect(() => {
    if (!open) return undefined;
    const onMove = (e) => {
      if (listRef.current?.contains(e.target)) return;
      place();
    };
    const onDown = (e) => {
      if (!listRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      document.removeEventListener('pointerdown', onDown);
    };
  });

  useEffect(() => {
    if (open && active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function onKeyDown(e) {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (options[active]) pick(options[active]);
    } else if (e.key.length === 1) {
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) setActive(i);
    }
  }

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`w-full h-11 flex items-center gap-2.5 rounded-xl bg-white/[0.09] border px-3.5 text-left text-[14.5px] transition-colors focus:outline-none ${
          open ? 'border-red-600' : 'border-white/25 hover:border-red-600/50 focus:border-red-600'
        }`}
      >
        {selected?.image && <img src={selected.image} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />}
        <span className={`flex-1 min-w-0 truncate ${selected ? 'text-white' : 'text-zinc-500'}`}>{selected ? selected.label : placeholder}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180 text-red-500' : ''}`} aria-hidden="true" />
      </button>
      {/* Lets the browser's own "please fill in" check work for required dropdowns. */}
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value ?? ''}
          onChange={() => {}}
          onFocus={() => buttonRef.current?.focus()}
          className="absolute inset-x-0 bottom-0 h-px opacity-0 pointer-events-none"
        />
      )}
      {open && pos && createPortal(
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          style={{ position: 'fixed', left: pos.left, width: Math.max(pos.width, 180), top: pos.top, bottom: pos.bottom, maxHeight: Math.min(300, pos.maxHeight) }}
          className="select-menu z-[70] overflow-y-auto overscroll-contain rounded-2xl bg-[#0a1a31] border border-white/20 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95)] p-1.5"
        >
          {options.map((o, i) => {
            const isSel = String(o.value) === String(value);
            return (
              <li
                key={String(o.value)}
                role="option"
                aria-selected={isSel}
                onPointerEnter={() => setActive(i)}
                onClick={() => pick(o)}
                className={`flex items-center gap-2.5 h-10 px-3 rounded-xl cursor-pointer text-[14px] transition-colors ${
                  i === active ? 'bg-white/[0.1] text-white' : 'text-zinc-300'
                } ${isSel ? 'font-semibold text-white' : ''}`}
              >
                {o.image !== undefined && (o.image
                  ? <img src={o.image} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
                  : <span className="w-6 h-6 rounded-full bg-zinc-700 shrink-0" />)}
                <span className="flex-1 min-w-0 truncate">{o.label}</span>
                {o.hint && <span className="text-[12px] text-zinc-500 tabular-nums">{o.hint}</span>}
                {isSel && <Check className="w-4 h-4 shrink-0 text-red-500" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>,
        document.body,
      )}
    </div>
  );
}
