import React from 'react';
import { Instagram, Link2, Music2, Youtube, MapPin, Globe } from 'lucide-react';

// Source badge for an idea: the platform the group shared it from. Lucide has
// no TikTok mark, so a music glyph carries it; anything unrecognized reads as a
// plain web link instead of an invented brand.
const PLATFORM = {
  instagram: { label: 'Instagram', Icon: Instagram, short: 'IG' },
  tiktok: { label: 'TikTok', Icon: Music2, short: 'TikTok' },
  youtube: { label: 'YouTube', Icon: Youtube, short: 'YT' },
  pinterest: { label: 'Pinterest', Icon: Globe, short: 'Pin' },
  maps: { label: 'Google Maps', Icon: MapPin, short: 'Maps' },
  web: { label: 'Web', Icon: Link2, short: 'Web' },
  other: { label: 'Link', Icon: Link2, short: 'Link' },
};

export default function SourceBadge({ platform, label, className = '' }) {
  const entry = PLATFORM[platform] || PLATFORM.other;
  const { Icon } = entry;
  const text = label || entry.label;
  return (
    <span
      title={text}
      className={`tt-stamp bg-foreground/5 text-ink-deep/70 border-foreground/10 !text-[0.6rem] !py-0.5 ${className}`}
    >
      <Icon className="w-2.5 h-2.5 shrink-0" />
      <span className="truncate max-w-[7.5rem]">{text}</span>
    </span>
  );
}

export { PLATFORM as SOURCE_PLATFORMS };