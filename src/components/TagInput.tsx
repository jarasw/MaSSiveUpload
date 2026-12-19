import { useState } from 'react';
import { X } from 'lucide-react';

export function TagInput({ tags, onChange, placeholder, limit }: { tags: string[]; onChange(t: string[]): void; placeholder?: string; limit?: number }) {
  const [val, setVal] = useState('');
  const add = (raw: string) => {
    const parts = raw.split(',').map((s) => s.trim().replace(/^#/, '')).filter(Boolean);
    const next = [...tags];
    for (const p of parts) if (!next.includes(p)) next.push(p);
    onChange(next);
    setVal('');
  };
  const used = tags.join(',').length;
  return (
    <div className="tag-input">
      {tags.map((t) => (
        <span className="tag" key={t}>
          {t}
          <button onClick={() => onChange(tags.filter((x) => x !== t))} aria-label={`Quitar ${t}`}><X size={11} /></button>
        </span>
      ))}
      <input
        value={val}
        placeholder={tags.length ? '' : placeholder}
        onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setVal(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && val.trim()) { e.preventDefault(); add(val); }
          if (e.key === 'Backspace' && !val && tags.length) onChange(tags.slice(0, -1));
        }}
        onBlur={() => val.trim() && add(val)}
      />
      {limit && <span className={'counter' + (used > limit ? ' over' : '')}>{used}/{limit}</span>}
    </div>
  );
}
