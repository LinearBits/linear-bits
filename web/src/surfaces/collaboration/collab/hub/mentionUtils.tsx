import { Fragment, useMemo, useState } from 'react';
import type { Peer } from '@/surfaces/collaboration/realtime';

export interface MentionCandidate {
  id: string;
  name: string;
}

/** Extracts active `@query` right before the end of `value`, if typing an @mention. */
export function activeMentionQuery(value: string): string | null {
  const match = /(?:^|\s)@([^\s@]{0,24})$/.exec(value);
  return match ? match[1]! : null;
}

export function applyMention(value: string, name: string): string {
  return value.replace(/(?:^|\s)@([^\s@]{0,24})$/, (full) => {
    const lead = full.startsWith(' ') || full.startsWith('\n') ? full[0] : '';
    return `${lead}@${name} `;
  });
}

/** Renders text with highlighted `@Name` tokens matched against room peers. */
export function renderMentionText(text: string, peers: readonly Pick<Peer, 'name'>[]) {
  if (!text.includes('@')) return text;
  const names = new Set(peers.map((p) => p.name.trim().toLowerCase()).filter(Boolean));
  const parts = text.split(/(@[A-Za-z0-9._-]+(?:\s[A-Za-z0-9._-]+)?)/g);
  return parts.map((part, i) => {
    if (!part.startsWith('@')) return <Fragment key={i}>{part}</Fragment>;
    const candidate = part.slice(1).trim().toLowerCase();
    const matched = names.has(candidate) || names.has(candidate.split(/\s+/)[0] ?? '');
    if (!matched) return <Fragment key={i}>{part}</Fragment>;
    return (
      <span key={i} className="collab-mention">
        {part}
      </span>
    );
  });
}

export function useMentionPicker(
  value: string,
  setValue: (next: string) => void,
  peers: readonly MentionCandidate[],
) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const query = activeMentionQuery(value);

  const matches = useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    const seen = new Set<string>();
    return peers
      .filter((p) => {
        const key = p.name.trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return key.includes(q);
      })
      .slice(0, 5);
  }, [query, peers]);

  const pick = (name: string) => {
    setValue(applyMention(value, name));
    setSelectedIndex(0);
  };

  const handleKeyDown = (e: React.KeyboardEvent): boolean => {
    if (matches.length === 0) return false;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (i + 1) % matches.length);
      return true;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (i - 1 + matches.length) % matches.length);
      return true;
    }
    if ((e.key === 'Tab' || e.key === 'Enter') && matches[selectedIndex]) {
      e.preventDefault();
      pick(matches[selectedIndex]!.name);
      return true;
    }
    return false;
  };

  return {
    matches,
    selectedIndex: Math.min(selectedIndex, Math.max(0, matches.length - 1)),
    pick,
    handleKeyDown,
  };
}
