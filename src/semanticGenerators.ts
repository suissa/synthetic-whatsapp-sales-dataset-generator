// src/semanticGenerators.ts
import {
  AgentProfile,
  CustomerProfile,
  DatasetInputs,
  PhoneEntry,
  Product,
  Region,
  Segment,
} from "./types";
import { OllamaClient } from "./ollamaClient";
import { logger, withLoggedStep } from "./logger";

export type DomainPreset =
  | "crm_saas"
  | "pharmacy"
  | "pharmacy_pbm"
  | "ecommerce_retail"
  | "infoproduct_high_ticket"
  | "legal_services";

export interface SemanticMetadataConfig {
  model: string;
  ollamaUrl?: string;
  preset: DomainPreset;
  // Optional hint for ticket distribution (used in prompts)
  desiredTicketDistribution?: Partial<Record<Product["ticket"], number>>;
}

/**
 * Helpers simples
 */
function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const REGIONS: Region[] = ["SP", "RJ", "MG", "BA", "RS", "PR", "SC", "PE", "OUTROS"];

const SEGMENTS: Segment[] = [
  "lead_frio",
  "lead_morno",
  "lead_quente",
  "cliente_ativo",
  "ex_cliente",
];

/**
 * Gera perfis de cliente usando o LLM, mas mantendo o mapeamento 1:1 com phones.
 */
export async function generateSemanticCustomerProfiles(
  cfg: SemanticMetadataConfig,
  phones: PhoneEntry[],
): Promise<CustomerProfile[]> {
  const client = new OllamaClient({ baseUrl: cfg.ollamaUrl });

  const chunkSize = 100;
  const customers: CustomerProfile[] = [];

  logger.task("Gerando perfis semânticos de clientes", {
    scope: "SEM",
    meta: {
      preset: cfg.preset,
      totalPhones: phones.length,
    },
  });

  for (let i = 0; i < phones.length; i += chunkSize) {
    const slice = phones.slice(i, i + chunkSize);

    const prompt = buildCustomerProfilesPrompt(cfg.preset, slice);
    const raw = await withLoggedStep(
      "LLM - perfis de clientes",
      () => client.generate(cfg.model, prompt),
      {
        scope: "LLM",
        meta: {
          preset: cfg.preset,
          chunkStart: i,
          chunkEnd: Math.min(i + chunkSize, phones.length),
        },
      },
    );
    const parsed = client.extractJson<{ customers: CustomerProfile[] }>(raw);

    if (!parsed.customers || !Array.isArray(parsed.customers)) {
      throw new Error("Resposta inválida do LLM para customer_profiles");
    }

    customers.push(...parsed.customers);

    logger.info("Chunk de clientes processado", {
      scope: "SEM",
      meta: {
        progresso: Math.min(i + chunkSize, phones.length),
        total: phones.length,
      },
    });
  }

  logger.success("Perfis semânticos de clientes prontos", {
    scope: "SEM",
    meta: {
      total: customers.length,
    },
  });

  return customers;
}

/**
 * Gera perfis de agentes semânticos via LLM.
 */
export async function generateSemanticAgentProfiles(
  cfg: SemanticMetadataConfig,
  count: number,
): Promise<AgentProfile[]> {
  const client = new OllamaClient({ baseUrl: cfg.ollamaUrl });

  const prompt = buildAgentProfilesPrompt(cfg.preset, count);
  const parsed = await withLoggedStep(
    "LLM - perfis de agentes",
    async () => {
      const raw = await client.generate(cfg.model, prompt);
      return client.extractJson<{ agents: AgentProfile[] }>(raw);
    },
    {
      scope: "SEM",
      meta: {
        preset: cfg.preset,
        count,
      },
    },
  );

  if (!parsed.agents || !Array.isArray(parsed.agents)) {
    throw new Error("Resposta inválida do LLM para agent_profiles");
  }

  return parsed.agents;
}

/**
 * Gera catálogo semântico de produtos/ofertas por domínio.
 */
export async function generateSemanticProductCatalog(
  cfg: SemanticMetadataConfig,
  count: number,
): Promise<Product[]> {
  const client = new OllamaClient({ baseUrl: cfg.ollamaUrl });

  const prompt = buildProductCatalogPrompt(
    cfg.preset,
    count,
    cfg.desiredTicketDistribution,
  );
  const parsed = await withLoggedStep(
    "LLM - catálogo semântico",
    async () => {
      const raw = await client.generate(cfg.model, prompt);
      return client.extractJson<{ products: Product[] }>(raw);
    },
    {
      scope: "SEM",
      meta: {
        preset: cfg.preset,
        count,
      },
    },
  );

  if (!parsed.products || !Array.isArray(parsed.products)) {
    throw new Error("Resposta inválida do LLM para product_catalog");
  }

  return parsed.products;
}

/**
 * Gera TODO o metadata (menos phones) de forma semântica,
 * recebendo apenas os phones randômicos.
 */
export async function generateSemanticMetadataFromPhones(
  cfg: SemanticMetadataConfig,
  phones: PhoneEntry[],
  agentsCount: number,
  productsCount: number,
): Promise<Omit<DatasetInputs, "phones">> {
  logger.task("Iniciando combo semântico completo", {
    scope: "SEM",
    meta: {
      preset: cfg.preset,
    },
  });

  const customers = await generateSemanticCustomerProfiles(cfg, phones);
  const agents = await generateSemanticAgentProfiles(cfg, agentsCount);
  const products = await generateSemanticProductCatalog(cfg, productsCount);

  logger.success("Combo semântico pronto", {
    scope: "SEM",
    meta: {
      customers: customers.length,
      agents: agents.length,
      products: products.length,
    },
  });

  return {
    customers,
    agents,
    products,
  };
}

/* ===================== PROMPTS ===================== */

function describeDomain(preset: DomainPreset): string {
  switch (preset) {
    case "crm_saas":
      return `clientes de pequenos e médios negócios usando um CRM SaaS com WhatsApp, funis de vendas, automação de marketing e integrações com e-commerce.`;
    case "pharmacy":
      return `clientes de farmácias (varejo farmacêutico), comprando medicamentos isentos de prescrição (OTC), dermocosméticos, suplementos e itens de conveniência.`;
    case "pharmacy_pbm":
      return `clientes de farmácias com foco em programas de benefício em medicamentos (PBM), desconto por convênio, remédios de uso contínuo e recorrência elevada.`;
    case "ecommerce_retail":
      return `clientes de e-commerce de varejo geral (roupas, eletrônicos, casa e decoração, beleza, etc.), usando promoções sazonais e frete diferenciado.`;
    case "infoproduct_high_ticket":
      return `leads de infoprodutos de ALTO TICKET (mentorias, masterminds, consultorias premium), com forte funil de lançamento, webinários, ofertas one-shot e muita objeção de preço/confiança.`;
    case "legal_services":
      return `clientes e potenciais clientes de escritórios de advocacia (cível, trabalhista, familiar, empresarial), buscando consultoria jurídica, acompanhamento processual e serviços recorrentes de assessoria.`;
  }
}

function buildCustomerProfilesPrompt(
  preset: DomainPreset,
  phones: PhoneEntry[],
): string {
  const phonesJson = JSON.stringify(
    phones.map((p) => ({
      phone_id: p.phone_id,
      e164: p.e164,
      segment: p.segment,
      region: p.region,
    })),
    null,
    2,
  );

  const domainDesc = describeDomain(preset);

  let extraBehaviorHint = "";
  if (preset === "infoproduct_high_ticket") {
    extraBehaviorHint = `
- "lead_quente" tende a ter alto renda ou alto disposição de investimento, porém com forte "bargain_tendency" (negociação) e "patience" mediona.
- "lead_frio" costuma ter curiosidade alto, mas baixo renda ou baixo confiança, com alto chance de abandonar.`;
  } else if (preset === "pharmacy_pbm") {
    extraBehaviorHint = `
- Clientes PBM tendem a ter idade média mais alto, maior recorrência e preocupação elevada com preço e validade da receita.`;
  } else if (preset === "legal_services") {
    extraBehaviorHint = `
- Clientes jurídicos tendem a ser mais formais, com "formality" média/alto, especialmente em segmentos de maior renda.`;
  }

  return `
Você é um gerador de perfis de CLIENTE para um dataset sintético de conversas de vendas.

Domínio: ${domainDesc}
${extraBehaviorHint}

Entrada:
- Uma lista de telefones, cada um com: phone_id, e164, segment, region.

Seu trabalho:
- Para CADA telefone de entrada, gerar um perfil de cliente coerente com o domínio, segmento e região.

Saída OBRIGATÓRIA:
Um único objeto JSON:

{
  "customers": [
    {
      "phone_id": "cli_00001",
      "e164": "+5511999990001",
      "demographics": {
        "age": 18-80,
        "gender": "masculino" | "feminino" | "outro" | "nao_informado",
        "region": "SP" | "RJ" | "MG" | "BA" | "RS" | "PR" | "SC" | "PE" | "OUTROS",
        "income_level": "baixo" | "medio" | "alto"
      },
      "behavior_profile": {
        "formality": "baixo" | "medio" | "alto",
        "tech_savvy": "baixo" | "medio" | "alto",
        "patience": 0.0-1.0,
        "bargain_tendency": 0.0-1.0,
        "emoji_usage": "baixo" | "medio" | "alto"
      },
      "segment": "lead_frio" | "lead_morno" | "lead_quente" | "cliente_ativo" | "ex_cliente"
    }
  ]
}

Regras:
- NÃO invente phone_id ou e164 novos.
- Reuse exatamente os phone_id / e164 de entrada.
- Distribua idade, renda, tech_savvy, formality e emoji_usage de forma heterogênea.
- Ajuste income_level e comportamento conforme o segmento.
- Responda APENAS com JSON válido, sem comentários, sem markdown.

Telefones de entrada:

${phonesJson}
`;
}

function buildAgentProfilesPrompt(
  preset: DomainPreset,
  count: number,
): string {
  const domainDesc = (() => {
    switch (preset) {
      case "crm_saas":
        return `time de vendas B2B/B2B2C de software CRM, automação de marketing, integrações com WhatsApp e e-commerce.`;
      case "pharmacy":
        return `balconistas, atendentes de loja e operadores de WhatsApp em farmácias, lidando com demandas rápidas, dúvidas sobre medicamentos e conveniência.`;
      case "pharmacy_pbm":
        return `atendentes de farmácia especializados em PBM, convênios, controle de recorrência e remédios de uso contínuo.`;
      case "ecommerce_retail":
        return `time de vendas e atendimento de e-commerce multicanal (WhatsApp, Instagram, chat do site), com alto carga de promoções e entregas.`;
      case "infoproduct_high_ticket":
        return `closers e setters para infoprodutos de alto ticket, com foco em chamadas, qualificação de lead, quebra de objeções e fechamento em call.`;
      case "legal_services":
        return `equipe de atendimento jurídico (pré-venda, triagem, relacionamento com cliente) para escritórios de advocacia.`;
    }
  })();

  let extra = "";
  if (preset === "infoproduct_high_ticket") {
    extra = `
- Estilos "consultivo" e "amigavel" são mais comuns.
- discount_power pode ser alto (0.15-0.30), mas depende da política de cada agente.
- script_adherence varia (alguns seguem script de lançamento, outros improvisam).`;
  } else if (preset === "legal_services") {
    extra = `
- Predomínio de "style" consultivo/robotico, com "formality" alto nas mensagens.
- discount_power é mais baixo (serviços jurídicos têm menos margem pra desconto).`;
  }

  return `
Você é um gerador de perfis de VENDEDORES (agents) para um dataset de conversas de vendas.

Domínio: ${domainDesc}
${extra}

Gere exatamente ${count} agentes com o formato:

{
  "agents": [
    {
      "agent_id": "agt_001",
      "name": "nome fictício brasileiro",
      "style": "agressivo" | "consultivo" | "amigavel" | "robotico",
      "experience_level": "junior" | "pleno" | "senior",
      "discount_power": 0.05-0.30,
      "script_adherence": 0.0-1.0,
      "avg_response_speed_s": 5-120,
      "channel_specialization": ["whatsapp", "instagram", "site_chat"]
    }
  ]
}

Regras:
- Misture bem estilos (agressivo/consultivo/amigavel/robotico), respeitando o domínio.
- Misture bem experience_level.
- "discount_power" representa o DESCONTO MÁXIMO possível pelo agente.
- "script_adherence" representa o quanto o agente segue o script oficial.
- "channel_specialization" deve refletir o domínio (ex: infoproduto high-ticket tende a WhatsApp + site_chat; jurídico tende a WhatsApp + site_chat; farmácia tende a WhatsApp e telefone).
- Use IDs sequenciais: agt_001, agt_002, ...
- Responda APENAS com JSON válido, sem markdown, sem texto extra.
`;
}

function buildProductCatalogPrompt(
  preset: DomainPreset,
  count: number,
  desiredTicketDistribution?: Partial<Record<Product["ticket"], number>>,
): string {
  const domainDesc = (() => {
    switch (preset) {
      case "crm_saas":
        return `produtos de software SaaS (planos de CRM, automação de marketing, bots, integrações, consultorias complementares, onboarding).`;
      case "pharmacy":
        return `produtos típicos de farmácia (medicamentos OTC, genéricos, dermocosméticos, suplementos, conveniência).`;
      case "pharmacy_pbm":
        return `portfólio de farmácia focado em PBM: medicamentos de uso contínuo, crônicos (diabetes, hipertensão, colesterol), kits de tratamento recorrente, serviços de renovação.`;
      case "ecommerce_retail":
        return `produtos de e-commerce de varejo geral (roupas, eletrônicos, itens de casa e decoração, beleza, etc.).`;
      case "infoproduct_high_ticket":
        return `ofertas de infoprodutos high-ticket: mentorias, masterminds, consultorias premium, programas de acompanhamento, upsell de imersões presenciais.`;
      case "legal_services":
        return `serviços jurídicos: consultorias pontuais, acompanhamento processual, planos de assinatura de assessoria jurídica, pacotes de defesa ou ação.`;
    }
  })();

  const categoriesExplain = `
Categorias possíveis (escolha as que fizerem sentido):
- "software_saas", "servico_consultoria", "addon"
- "medicamento", "dermocosmetico", "suplemento"
- "eletronico", "roupa", "casa_decoracao", "outro"
- para jurídico e infoproduto, use "servico_consultoria" ou "software_saas" (quando for plataforma).`;

  let priceHint = "";
  if (preset === "infoproduct_high_ticket") {
    priceHint = `
- Tickets altos na faixa de 2000 a 30000 BRL são comuns.
- Tickets médios na faixa 500-2000 BRL para cursos e acompanhamentos menores.
- Tickets baixos para e-books, entradas, "tripswire".`;
  } else if (preset === "legal_services") {
    priceHint = `
- Honorários jurídicos variam de 300 a 5000 BRL em tickets baixos/médios, podendo passar de 10000 BRL em casos complexos.
- Planos de assinatura jurídica podem ter mensalidades entre 300 e 3000 BRL.`;
  }

  let ticketHint = "";
  if (desiredTicketDistribution && Object.keys(desiredTicketDistribution).length) {
    ticketHint = `
Distribuição desejada de tickets (interprete como pesos relativos, não exatos):
${JSON.stringify(desiredTicketDistribution, null, 2)}
Tente aproximar o catálogo dessa distribuição.`;
  }

  return `
Você é um gerador de CATÁLOGO DE PRODUTOS/SERVIÇOS para um dataset sintético de conversas de vendas.

Domínio: ${domainDesc}
${categoriesExplain}
${priceHint}
${ticketHint}

Gere um catálogo com aproximadamente ${count} itens, usando o formato:

{
  "products": [
    {
      "product_id": "prd_001",
      "name": "nome do produto/oferta",
      "category": "software_saas" | "servico_consultoria" | "addon" | "medicamento" | "dermocosmetico" | "suplemento" | "eletronico" | "roupa" | "casa_decoracao" | "outro",
      "base_price": 0-100000,
      "currency": "BRL",
      "ticket": "baixo" | "medio" | "alto",
      "complexity": "baixo" | "medio" | "alto",
      "requires_consultative_sale": true | false,
      "upsell_options": ["prd_002", "prd_003"],
      "cross_sell_options": ["prd_010"],
      "tags": ["string", "string"]
    }
  ]
}

Regras:
- Use IDs sequenciais: prd_001, prd_002, ...
- Misture bem tickets (baixo/medio/alto) de forma coerente com o domínio.
- Em CRM SaaS: tickets altos → planos enterprise, consultorias grandes.
- Em farmácia/PBM: tickets baixos/medios, combos recorrentes, serviços de acompanhamento.
- Em infoproduto high-ticket: destaque 2–5 ofertas de ticket ALTO.
- Em jurídico: tickets mais altos/consultivos para casos complexos; tickets médios/baixos para consultorias pontuais.
- "requires_consultative_sale" deve ser true quando o produto exige explicação técnica ou decisão importante.
- Defina "upsell_options" como produtos de ticket maior.
- Defina "cross_sell_options" com produtos de mesma faixa de ticket porém outra categoria/complementares.
- Responda APENAS com JSON válido, sem markdown.
`;
}
