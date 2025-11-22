// src/metaGenerators.ts
import {
  AgentProfile,
  CustomerBehaviorProfile,
  CustomerDemographics,
  CustomerProfile,
  DatasetInputs,
  PhoneEntry,
  Product,
  Region,
  Segment,
  Ticket,
} from "./types";
import { logger } from "./logger";

const REGIONS: Region[] = ["SP", "RJ", "MG", "BA", "RS", "PR", "SC", "PE", "OUTROS"];

const SEGMENTS: Segment[] = [
  "lead_frio",
  "lead_morno",
  "lead_quente",
  "cliente_ativo",
  "ex_cliente",
];

const DDDS_POR_REGIAO: Record<Region, string[]> = {
  SP: ["11", "12", "13", "14", "15", "16", "17", "18", "19"],
  RJ: ["21", "22", "24"],
  MG: ["31", "32", "33", "34", "35", "37", "38"],
  BA: ["71", "73", "74", "75", "77"],
  RS: ["51", "53", "54", "55"],
  PR: ["41", "42", "43", "44", "45", "46"],
  SC: ["47", "48", "49"],
  PE: ["81", "87"],
  OUTROS: ["61", "62", "63", "64", "65", "66", "67", "68", "69", "82", "83", "84", "85", "86", "88", "89", "91", "92", "93", "94", "95", "96", "97", "98", "99"],
};

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Builds a weighted sampler. If dist is empty or invalid, falls back to uniform.
 */
function buildWeightedSampler<T extends string>(
  domain: readonly T[],
  dist?: Partial<Record<T, number>>
): () => T {
  if (!dist || Object.keys(dist).length === 0) {
    return () => domain[Math.floor(Math.random() * domain.length)];
  }

  const weights: number[] = [];
  for (const v of domain) {
    const w = dist[v] ?? 0;
    weights.push(w < 0 ? 0 : w);
  }

  let sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    return () => domain[Math.floor(Math.random() * domain.length)];
  }

  const norm = weights.map((w) => w / sum);
  const cumulative: number[] = [];
  let acc = 0;
  for (const w of norm) {
    acc += w;
    cumulative.push(acc);
  }

  return () => {
    const r = Math.random();
    let idx = cumulative.findIndex((c) => r <= c);
    if (idx === -1) idx = domain.length - 1;
    return domain[idx];
  };
}

export interface PhoneGenerationOptions {
  countryCode?: string;
  segmentDistribution?: Partial<Record<Segment, number>>;
  regionDistribution?: Partial<Record<Region, number>>;
}

export interface ProductGenerationOptions {
  ticketDistribution?: Partial<Record<Ticket, number>>;
}

function gerarNumeroLocal(): string {
  // 9 + 8 random digits
  const digits: string[] = ["9"];
  for (let i = 0; i < 8; i++) {
    digits.push(Math.floor(Math.random() * 10).toString());
  }
  return digits.join("");
}

export function generatePhones(
  count: number,
  countryCode = "+55",
  opts: PhoneGenerationOptions = {},
): PhoneEntry[] {
  logger.task("Gerando base de telefones", {
    scope: "META",
    meta: {
      count,
      countryCode,
    },
  });

  const phones: PhoneEntry[] = [];
  const usados = new Set<string>();

  const sampleRegion = buildWeightedSampler<Region>(
    REGIONS,
    opts.regionDistribution,
  );

  const sampleSegment = buildWeightedSampler<Segment>(
    SEGMENTS,
    opts.segmentDistribution,
  );

  for (let i = 0; i < count; i++) {
    const phone_id = `cli_${(i + 1).toString().padStart(5, "0")}`;

    const region = sampleRegion();
    const ddds = DDDS_POR_REGIAO[region] ?? DDDS_POR_REGIAO["OUTROS"];
    const ddd = pickOne(ddds);

    let local: string;
    let e164: string;

    do {
      local = gerarNumeroLocal();
      e164 = `${countryCode}${ddd}${local}`;
    } while (usados.has(e164));
    usados.add(e164);

    const segment = sampleSegment();

    phones.push({
      phone_id,
      e164,
      segment,
      region,
      used: false,
      used_in_conversations: [],
    });
  }

  logger.success("Telefones gerados", {
    scope: "META",
    meta: {
      total: phones.length,
      segments: SEGMENTS.length,
    },
  });

  return phones;
}

function randomDemographics(region: Region): CustomerDemographics {
  const age = 18 + Math.floor(Math.random() * 55); // 18–72
  const genders: CustomerDemographics["gender"][] = [
    "masculino",
    "feminino",
    "outro",
    "nao_informado",
  ];
  const gender = pickOne(genders);

  const income: CustomerDemographics["income_level"][] = ["baixo", "medio", "alto"];
  const income_level = pickOne(income);

  return {
    age,
    gender,
    region,
    income_level,
  };
}

function randomBehavior(): CustomerBehaviorProfile {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const levels: Array<"baixo" | "medio" | "alto"> = ["baixo", "medio", "alto"];

  return {
    formality: pick(levels),
    tech_savvy: pick(levels),
    patience: Math.random(),
    bargain_tendency: Math.random(),
    emoji_usage: pick(levels),
  };
}

export function generateCustomerProfiles(phones: PhoneEntry[]): CustomerProfile[] {
  logger.task("Criando perfis de clientes aleatórios", {
    scope: "META",
    meta: {
      totalPhones: phones.length,
    },
  });

  const profiles = phones.map((p) => {
    const demographics = randomDemographics(p.region);
    const behavior_profile = randomBehavior();

    return {
      phone_id: p.phone_id,
      e164: p.e164,
      demographics,
      behavior_profile,
      segment: p.segment,
    };
  });

  logger.success("Perfis de clientes prontos", {
    scope: "META",
    meta: {
      total: profiles.length,
    },
  });

  return profiles;
}

export function generateAgentProfiles(count: number): AgentProfile[] {
  logger.task("Gerando perfis de agentes", {
    scope: "META",
    meta: { count },
  });
  const styles: AgentProfile["style"][] = [
    "agressivo",
    "consultivo",
    "amigavel",
    "robotico",
  ];
  const levels: AgentProfile["experience_level"][] = [
    "junior",
    "pleno",
    "senior",
  ];

  const agents: AgentProfile[] = [];
  for (let i = 0; i < count; i++) {
    const agent_id = `agt_${(i + 1).toString().padStart(3, "0")}`;
    const style = pickOne(styles);
    const experience_level = pickOne(levels);

    let discount_power = 0.05 + Math.random() * 0.25;
    if (experience_level === "junior") discount_power *= 0.7;

    const script_adherence = Math.random();
    const avg_response_speed_s = 5 + Math.floor(Math.random() * 90);

    const possibleChannels: AgentProfile["channel_specialization"] = [
      "whatsapp",
      "instagram",
      "site_chat",
    ];
    const shuffled = [...possibleChannels].sort(() => Math.random() - 0.5);
    const channel_specialization = shuffled.slice(
      0,
      1 + Math.floor(Math.random() * 3),
    );

    agents.push({
      agent_id,
      name: `Agent ${agent_id}`,
      style,
      experience_level,
      discount_power,
      script_adherence,
      avg_response_speed_s,
      channel_specialization,
    });
  }
  logger.success("Agentes gerados", {
    scope: "META",
    meta: { total: agents.length },
  });
  return agents;
}

export function generateProductCatalog(
  count: number = 30,
  opts: ProductGenerationOptions = {},
): Product[] {
  logger.task("Montando catálogo de produtos", {
    scope: "META",
    meta: {
      count,
    },
  });
  const baseNames = [
    "CRM Pro",
    "Sales Bot",
    "Marketing Automation",
    "Analytics Suite",
    "Onboarding Pack",
    "Premium Support",
    "Integration Hub",
    "Leads Booster",
    "OmniChat",
    "Insights AI",
  ];

  const ticketDomain: Ticket[] = ["baixo", "medio", "alto"];
  const sampleTicket = buildWeightedSampler<Ticket>(
    ticketDomain,
    opts.ticketDistribution,
  );

  const categories: Product["category"][] = [
    "software_saas",
    "servico_consultoria",
    "addon",
  ];

  const products: Product[] = [];
  let idCounter = 1;

  while (products.length < count) {
    const base = pickOne(baseNames);
    const variant = pickOne(["Mensal", "Anual", "Onboarding", "Premium", "Lite"]);

    const ticket = sampleTicket();
    const category = pickOne(categories);

    let base_price: number;
    if (ticket === "baixo") {
      base_price = 49 + Math.round(Math.random() * 100);
    } else if (ticket === "medio") {
      base_price = 197 + Math.round(Math.random() * 300);
    } else {
      base_price = 497 + Math.round(Math.random() * 1500);
    }

    const product_id = `prd_${idCounter.toString().padStart(3, "0")}`;
    idCounter++;

    const complexity: Product["complexity"] =
      ticket === "alto" ? "alto" : ticket === "medio" ? "medio" : "baixo";

    const requires_consultative_sale =
      category === "servico_consultoria" || ticket !== "baixo";

    const tags = [base.toLowerCase().replace(/\s+/g, "_"), variant.toLowerCase()];

    products.push({
      product_id,
      name: `${base} ${variant}`,
      category,
      base_price,
      currency: "BRL",
      ticket,
      complexity,
      requires_consultative_sale,
      upsell_options: [],
      cross_sell_options: [],
      tags,
    });
  }

  // basic upsell / cross-sell linking
  const byTicket: Record<Ticket, Product[]> = {
    baixo: [],
    medio: [],
    alto: [],
  };
  for (const p of products) {
    byTicket[p.ticket].push(p);
  }

  const idToProduct: Record<string, Product> = {};
  for (const p of products) idToProduct[p.product_id] = p;

  for (const p of products) {
    const sameTicket = byTicket[p.ticket].filter((x) => x.product_id !== p.product_id);
    const higherTicket =
      p.ticket === "baixo"
        ? [...byTicket["medio"], ...byTicket["alto"]]
        : p.ticket === "medio"
        ? byTicket["alto"]
        : [];

    p.cross_sell_options = sameTicket.slice(0, 3).map((x) => x.product_id);
    p.upsell_options = higherTicket.slice(0, 3).map((x) => x.product_id);
  }

  logger.success("Catálogo pronto", {
    scope: "META",
    meta: {
      total: products.length,
    },
  });
  return products;
}

export interface MetadataGenerationOptions {
  phoneOptions?: PhoneGenerationOptions;
  productOptions?: ProductGenerationOptions;
}

export function generateAllMetadata(
  phoneCount: number,
  agentCount: number,
  productCount: number,
  opts: MetadataGenerationOptions = {},
): DatasetInputs {
  logger.task("Gerando metadados completos", {
    scope: "META",
    meta: {
      phoneCount,
      agentCount,
      productCount,
    },
  });

  const phones = generatePhones(
    phoneCount,
    opts.phoneOptions?.countryCode ?? "+55",
    opts.phoneOptions,
  );

  const customers = generateCustomerProfiles(phones);
  const agents = generateAgentProfiles(agentCount);
  const products = generateProductCatalog(productCount, opts.productOptions);

  return {
    phones,
    customers,
    agents,
    products,
  };
}
