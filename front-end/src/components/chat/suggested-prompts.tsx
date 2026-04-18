'use client';

interface SuggestedPromptsProps {
  industry: string;
  onSelect: (prompt: string) => void;
}

const PROMPTS_BY_INDUSTRY: Record<string, string[]> = {
  FISHERY: [
    'Vendu 20kg de thiof à 3500/kg',
    'Quel est mon CA de la semaine ?',
    'Affiche mes produits en stock bas',
    'Top 5 clients du mois',
  ],
  PHARMACY: [
    'Vendu 2 boîtes de Doliprane 1000mg',
    'Quel est mon CA du jour ?',
    'Produits en rupture de stock',
    'Dernières ventes',
  ],
  RESTAURANT: [
    'Vendu 5 portions de poulet yassa',
    'CA de la semaine',
    'Ingrédients en stock bas',
    'Top plats vendus ce mois',
  ],
  DEFAULT: [
    'Quel est mon CA du mois ?',
    'Affiche mes produits en stock bas',
    'Dernières transactions',
    'Top produits vendus',
  ],
};

export function SuggestedPrompts({ industry, onSelect }: SuggestedPromptsProps) {
  const prompts = PROMPTS_BY_INDUSTRY[industry] ?? PROMPTS_BY_INDUSTRY.DEFAULT;

  return (
    <div className="flex flex-wrap gap-2 justify-center">
      {prompts.map((prompt) => (
        <button
          key={prompt}
          onClick={() => onSelect(prompt)}
          className="rounded-full border bg-background px-4 py-2 text-sm hover:bg-muted transition-colors"
        >
          {prompt}
        </button>
      ))}
    </div>
  );
}
