// Logos oficiales de las CLIs de AI detectables (archivos en src/assets/ai).
// Fuentes: @lobehub/icons-static-svg (MIT) y los repos de Aider y Crush.
// Los logos son marcas de sus respectivos dueños.
// Se inyectan con {@html}.

import antigravity from '../assets/ai/antigravity.svg?url';
import claude from '../assets/ai/claude.svg?url';
import codex from '../assets/ai/codex.svg?url';
import gemini from '../assets/ai/gemini.svg?url';
import opencode from '../assets/ai/opencode.svg?url';
import copilot from '../assets/ai/copilot.svg?url';
import cursor from '../assets/ai/cursor.svg?url';
import goose from '../assets/ai/goose.svg?url';
import kilo from '../assets/ai/kilo.svg?url';
import aider from '../assets/ai/aider.png?url';
import crush from '../assets/ai/crush.png?url';

export type AiLogo = { label: string; svg: string };

/**
 * Se referencia el archivo con <image> en vez de incrustar el SVG: así los ids
 * de gradientes y máscaras no chocan cuando el mismo logo aparece varias veces.
 */
function logo(label: string, url: string, viewBox = '0 0 24 24'): AiLogo {
  return {
    label,
    svg: `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><image href="${url}" width="24" height="24"/></svg>`,
  };
}

export const AI_LOGOS: Record<string, AiLogo> = {
  agy: logo('Antigravity', antigravity),
  antigravity: logo('Antigravity', antigravity),
  claude: logo('Claude Code', claude),
  codex: logo('Codex', codex),
  gemini: logo('Gemini CLI', gemini),
  opencode: logo('OpenCode', opencode),
  aider: logo('Aider', aider),
  kilo: logo('Kilo CLI', kilo),
  copilot: logo('GitHub Copilot', copilot),
  cursor: logo('Cursor Agent', cursor),
  goose: logo('Goose', goose),
  // el PNG original trae margen: se recorta con el viewBox
  crush: logo('Crush', crush, '2 2 20 20'),
};
