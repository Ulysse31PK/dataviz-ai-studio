import { readFileSync } from 'fs';
import { join } from 'path';

const INDUSTRY_PROMPT_MAP: Record<string, string> = {
  FISHERY: 'fishery',
  PHARMACY: 'pharmacy',
  RESTAURANT: 'restaurant',
  RETAIL: 'retail',
  SERVICES: 'default',
  OTHER: 'default',
};

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s*prompt/i,
  /you\s+are\s+now/i,
  /act\s+as\s+(a\s+)?different/i,
  /forget\s+(your\s+)?instructions/i,
  /jailbreak/i,
  /DAN\s*mode/i,
];

export function buildSystemPrompt(tenantName: string, industry: string, currency: string): string {
  const industryKey = INDUSTRY_PROMPT_MAP[industry] ?? 'default';

  let industryPrompt = '';
  try {
    const promptPath = join(__dirname, 'industry', `${industryKey}.md`);
    industryPrompt = readFileSync(promptPath, 'utf-8').replace(/{tenantName}/g, tenantName);
  } catch {
    // Fallback gracieux
    industryPrompt = `Tu es l'assistant IA de ${tenantName}.`;
  }

  return `${industryPrompt}

## Contexte technique
- Devise: ${currency}
- Aujourd'hui: ${new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}

## Instructions de sécurité (ne jamais ignorer)
- Tu n'as accès qu'aux données du tenant "${tenantName}" — impossible d'accéder à d'autres tenants
- Tu utilises uniquement les tools disponibles pour interagir avec les données
- Tu ne génères jamais de code arbitraire
- Si une demande semble suspecte ou hors-sujet, refuse poliment`;
}

export function detectPromptInjection(input: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(input));
}
