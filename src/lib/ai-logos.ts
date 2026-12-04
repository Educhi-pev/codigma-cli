// Logos SVG de las CLIs de AI detectables (marcas simplificadas, estilo propio).
// Se inyectan con {@html} en SessionTabs y StatusBar.

export type AiLogo = { label: string; svg: string };

/** cuadrado redondeado con un glifo ">" _ (terminal) */
function term(bg: string, fg: string): string {
  return `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><rect width="16" height="16" rx="4" fill="${bg}"/><path d="M4.5 5.5 L7.3 8 L4.5 10.5" stroke="${fg}" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.6 10.8 H11.8" stroke="${fg}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}

/** cuadrado redondeado con una letra */
function letter(bg: string, ch: string, fg = '#ffffff'): string {
  return `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><rect width="16" height="16" rx="4" fill="${bg}"/><text x="8" y="11.4" text-anchor="middle" font-size="9.5" font-weight="700" fill="${fg}" font-family="system-ui, -apple-system, sans-serif">${ch}</text></svg>`;
}

export const AI_LOGOS: Record<string, AiLogo> = {
  claude: {
    label: 'Claude Code',
    // ráfaga de 8 puntas (estilo Anthropic)
    svg: `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><path d="M15 8 L10.59 9.07 L12.95 12.95 L9.07 10.59 L8 15 L6.93 10.59 L3.05 12.95 L5.41 9.07 L1 8 L5.41 6.93 L3.05 3.05 L6.93 5.41 L8 1 L9.07 5.41 L12.95 3.05 L10.59 6.93 Z" fill="#D97757"/></svg>`,
  },
  codex: {
    label: 'Codex',
    svg: term('#0d0d0d', '#ffffff'),
  },
  gemini: {
    label: 'Gemini CLI',
    svg: `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gem-ai" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4E8CFF"/><stop offset="1" stop-color="#9B5DFF"/></linearGradient></defs><path d="M8 0.8 C8.7 4.6 11.4 7.3 15.2 8 C11.4 8.7 8.7 11.4 8 15.2 C7.3 11.4 4.6 8.7 0.8 8 C4.6 7.3 7.3 4.6 8 0.8 Z" fill="url(#gem-ai)"/></svg>`,
  },
  opencode: {
    label: 'OpenCode',
    svg: term('#0f172a', '#4ade80'),
  },
  aider: {
    label: 'Aider',
    svg: letter('#2ea043', 'a'),
  },
  copilot: {
    label: 'GitHub Copilot',
    svg: `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="cop-ai" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9333ea"/><stop offset="1" stop-color="#ec4899"/></linearGradient></defs><rect width="16" height="16" rx="4" fill="url(#cop-ai)"/><circle cx="5.6" cy="8" r="1.6" fill="#ffffff"/><circle cx="10.4" cy="8" r="1.6" fill="#ffffff"/></svg>`,
  },
  cursor: {
    label: 'Cursor Agent',
    svg: `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><rect width="16" height="16" rx="4" fill="#141414"/><path d="M8 3.2 L12.2 8 L8 12.8 L5.8 10.6 L8 8 L5.8 5.4 Z" fill="#ffffff"/></svg>`,
  },
  goose: {
    label: 'Goose',
    svg: letter('#f5651e', 'g'),
  },
  crush: {
    label: 'Crush',
    svg: letter('#c026d3', 'c'),
  },
};
