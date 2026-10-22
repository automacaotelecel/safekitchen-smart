export type PlanCode = 'START' | 'PRO';

export type CommercialPlan = {
  code: PlanCode;
  name: string;
  audience: string;
  description: string;
  setupAmountCents: number;
  amountCents: number;
  currency: 'BRL';
  interval: 'MONTH';
  highlighted: boolean;
  maxUsers: number;
  maxLabelsPerMonth: number | null;
  maxAiAnalysesPerMonth: number;
  maxDevices: number;
  implementationItems: string[];
  features: string[];
};

function cents(value: number) {
  return Math.round(value * 100);
}

export function getCommercialPlans(): CommercialPlan[] {
  return [
    {
      code: 'START',
      name: 'SKS Software',
      audience: 'Software com implantação e suporte remoto inclusos',
      description: 'Implantação do SafeKitchen Smart com configuração da operação e da impressão.',
      setupAmountCents: cents(497),
      amountCents: cents(297),
      currency: 'BRL',
      interval: 'MONTH',
      highlighted: false,
      maxUsers: 5,
      maxLabelsPerMonth: 1_000,
      maxAiAnalysesPerMonth: 100,
      maxDevices: 2,
      implementationItems: [
        'Configuração inicial da operação',
        'Cadastro do estabelecimento e usuários',
        'Configuração do sistema de etiquetas',
        'Configuração da impressão pelo sistema',
        'Treinamento remoto de implantação',
      ],
      features: [
        'Etiquetas, impressão e registros digitais',
        'Controle e histórico de temperatura manual',
        'Documentos e alertas de vencimento',
        'Planilhas, IA de boas práticas, checklists e auditorias',
      ],
    },
    {
      code: 'PRO',
      name: 'SKS Kit Inicial',
      audience: 'Software + impressora Tomate M22 + um rolo de etiquetas',
      description: 'Implantação com impressora Tomate M22 e um rolo de etiquetas inicial.',
      setupAmountCents: cents(990),
      amountCents: cents(297),
      currency: 'BRL',
      interval: 'MONTH',
      highlighted: true,
      maxUsers: 25,
      maxLabelsPerMonth: null,
      maxAiAnalysesPerMonth: 1_000,
      maxDevices: 25,
      implementationItems: [
        'Fornecimento da impressora Tomate M22',
        'Fornecimento de 1 rolo de etiquetas',
        'Configuração inicial da operação',
        'Cadastro estruturado da equipe',
        'Configuração da impressão 80 × 50 mm',
        'Treinamento remoto de implantação',
      ],
      features: [
        'Tudo do SKS Software',
        'Etiquetas sem limite mensal',
        'Registro manual de temperaturas e alertas',
        'Planilhas de temperatura, checklists, auditorias e IA',
      ],
    },
  ];
}

export function getCommercialPlan(code: string) {
  const normalized = code.toUpperCase();
  const compatibilityCode =
    normalized === 'ESSENTIAL'
      ? 'START'
      : ['PROFESSIONAL', 'PREMIUM'].includes(normalized)
        ? 'PRO'
        : normalized;
  return getCommercialPlans().find((plan) => plan.code === compatibilityCode);
}

export function planForAccess(code: string) {
  if (code === 'TRIAL') return getCommercialPlan('PRO')!;
  return getCommercialPlan(code) || getCommercialPlan('START')!;
}
