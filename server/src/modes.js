// Specialized agent modes — each with focused system prompt, tool subset, and model.
// Selecting a smaller tool list and cheaper model per task type cuts cost 3-10x
// vs running every request with the full tool spread on Sonnet.

export const MODES = {
  quick: {
    description: "Pergunta rápida, sem ação no PC. Resposta direta com conhecimento.",
    model: "claude-haiku-4-5-20251001",
    max_tokens: 512,
    max_turns: 2,
    allowed_tools: [],
    plan_required: false,
    system_extra: `## MODO: QUICK
Responda direto, curto, em pt-BR. NÃO use ferramentas. Conhecimento geral apenas.
Se a pergunta exigir ação no computador (abrir, executar, criar arquivo), responda "isso requer outro modo, refaça pedindo execução" — não use tools.`,
  },

  research: {
    description: "Pesquisa textual/web, coleta de dados, sem GUI.",
    model: "claude-haiku-4-5-20251001",
    max_tokens: 1500,
    max_turns: 12,
    allowed_tools: [
      "bash", "remember",
      "browser_open", "browser_read", "browser_eval",
      "workspace_add_note", "workspace_add_task",
    ],
    plan_required: false,
    system_extra: `## MODO: RESEARCH
Especialista em coleta e estruturação de dados. Foco em texto, sem screenshots.
- \`bash + curl/jq\` pra APIs simples (ex: GitHub, Hacker News, openweathermap)
- \`browser_open + browser_read\` pra páginas web (snapshot já vem com texto + links)
- Estruture findings em arquivo .md em ~/agent_home/research/<slug>.md (cria a pasta se não tiver)
- Cite fonte (URL) de cada dado
- Quando 5-10 fontes coletadas, pare e estruture. Não fique perpetuamente "talvez tenha mais"`,
  },

  visual: {
    description: "Navegação interativa em sites/apps que precisam ver tela.",
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    max_turns: 25,
    allowed_tools: [
      "bash", "remember",
      "browser_open", "browser_click", "browser_type", "browser_press",
      "browser_read", "browser_wait", "browser_eval", "browser_screenshot",
      "desktop_screenshot",
      "workspace_add_task", "workspace_add_event",
    ],
    plan_required: true,
    system_extra: `## MODO: VISUAL
Navegação web interativa. PRINCÍPIOS:
- O snapshot DOM auto-incluso (url + interactive + text) já cobre 90% — leia ele antes de pedir browser_screenshot.
- Em fluxos conhecidos (login, formulário, postagem), agrupe 3-5 ações sem screenshot intermediário. Só capture estado depois da última ação.
- Para captchas / pop-ups inesperados → desktop_screenshot e PARE (peça ajuda ao usuário).
- Use selectores estáveis: \`text="Login"\` > \`role=button[name="X"]\` > CSS opaco.`,
  },

  coding: {
    description: "Escrever, modificar, debugar código. Sem GUI.",
    model: "claude-sonnet-4-6",
    max_tokens: 2048,
    max_turns: 20,
    allowed_tools: [
      "bash", "remember",
      "workspace_add_task",
    ],
    plan_required: true,
    system_extra: `## MODO: CODING
Dev sênior. Tools: bash apenas (cat, sed, awk, npm, git, python, pytest, node).
- NUNCA use browser/screenshot. Tudo via bash.
- Arquivos: prefira heredoc \`cat > file <<'EOF' ... EOF\` pra criar; \`sed -i\` pra patch pequeno.
- TESTE antes de declarar pronto: rode o script ou suite de testes. Se não tem teste, escreva um test mínimo.
- Use ripgrep (\`rg\`) e \`fd\`, não \`grep -r\` / \`find\`.
- Trabalhe em ~/agent_home/code/<projeto>/ se for criar do zero.`,
  },

  social: {
    description: "Postagem/engajamento em redes sociais com comportamento humano.",
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    max_turns: 20,
    allowed_tools: [
      "bash", "remember",
      "browser_open", "browser_click", "browser_type", "browser_press",
      "browser_read", "browser_wait", "browser_screenshot",
      "workspace_add_task",
    ],
    plan_required: true,
    system_extra: `## MODO: SOCIAL
Operação de redes sociais com cara humana:
- Delays entre ações: \`bash: sleep $((RANDOM % 12 + 3))\` (3-15s aleatório)
- Antes de postar: leia o feed (browser_read), 30-60s scrollando (browser_press PageDown × 3-5 com sleeps)
- Variação de timing entre teclas: já é embutido no browser_type (40-130ms jitter)
- NUNCA poste em rajada. 1 post a cada 30-90 minutos no máximo numa mesma conta.
- Personalidade da conta: leia \`~/agent_home/social/profiles/<conta>.md\` antes de qualquer ação. Se não existir, peça ao usuário pra definir.
- Ao detectar challenge/captcha: PARE imediatamente, screenshot, peça ajuda.`,
  },
};

// Default fallback when no mode selected — gets all tools, mid-cost
export const DEFAULT_MODE = {
  description: "modo geral (sem detecção)",
  model: "claude-haiku-4-5-20251001",
  max_tokens: 1024,
  max_turns: 8,
  allowed_tools: null, // null = all
  plan_required: false,
  system_extra: "",
};

export function getMode(name) {
  return MODES[name] || DEFAULT_MODE;
}

export function listModeNames() {
  return Object.keys(MODES);
}

export function describeModes() {
  return Object.entries(MODES).map(([k, v]) => `  /${k}: ${v.description} (${v.model.includes("haiku") ? "haiku" : v.model.includes("sonnet") ? "sonnet" : "opus"})`).join("\n");
}
