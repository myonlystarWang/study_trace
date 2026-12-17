const PRESET_THEMES = {
  语文: { color: '#e11d48', bg: '#fff1f2', border: '#fecdd3', text: '#be123c' },
  数学: { color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8' },
  英语: { color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', text: '#6d28d9' },
  道法: { color: '#d97706', bg: '#fffbeb', border: '#fde68a', text: '#b45309' },
  道德与法治: { color: '#d97706', bg: '#fffbeb', border: '#fde68a', text: '#b45309' },
  政治: { color: '#d97706', bg: '#fffbeb', border: '#fde68a', text: '#b45309' },
  历史: { color: '#c2410c', bg: '#fff7ed', border: '#fed7aa', text: '#9a3412' },
  地理: { color: '#0d9488', bg: '#f0fdfa', border: '#99f6e4', text: '#0f766e' },
  生物: { color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0', text: '#15803d' },
  物理: { color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd', text: '#0369a1' },
  化学: { color: '#9333ea', bg: '#faf5ff', border: '#e9d5ff', text: '#7e22ce' }
};

const FALLBACK_PALETTE = [
  { color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8' },
  { color: '#0d9488', bg: '#f0fdfa', border: '#99f6e4', text: '#0f766e' },
  { color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', text: '#6d28d9' },
  { color: '#d97706', bg: '#fffbeb', border: '#fde68a', text: '#b45309' },
  { color: '#e11d48', bg: '#fff1f2', border: '#fecdd3', text: '#be123c' },
  { color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0', text: '#15803d' }
];

export const TOTAL_THEME = {
  color: '#0a7aff',
  bg: '#eaf3ff',
  border: '#bfdbfe',
  text: '#0056b3'
};

export function getSubjectTheme(subjectName) {
  const name = String(subjectName || '').trim();
  if (!name) return TOTAL_THEME;
  if (PRESET_THEMES[name]) return PRESET_THEMES[name];

  for (const [key, theme] of Object.entries(PRESET_THEMES)) {
    if (name.includes(key) || key.includes(name)) return theme;
  }

  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % 997;
  }
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}

export function hexToRgba(hex, alpha = 0.14) {
  const clean = String(hex || '#0a7aff').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
