// src/types.ts

export type Region = "SP" | "RJ" | "MG" | "BA" | "RS" | "PR" | "SC" | "PE" | "OUTROS";

export type Segment =
  | "lead_frio"
  | "lead_morno"
  | "lead_quente"
  | "cliente_ativo"
  | "ex_cliente";

export type Ticket = "baixo" | "medio" | "alto";

export interface PhoneEntry {
  phone_id: string;
  e164: string;
  segment: Segment;
  region: Region;
  used: boolean;
  used_in_conversations: string[];
}

export interface CustomerDemographics {
  age: number;
  gender: "masculino" | "feminino" | "outro" | "nao_informado";
  region: Region;
  income_level: "baixo" | "medio" | "alto";
}

export interface CustomerBehaviorProfile {
  formality: "baixo" | "medio" | "alto";
  tech_savvy: "baixo" | "medio" | "alto";
  patience: number; // 0–1
  bargain_tendency: number; // 0–1
  emoji_usage: "baixo" | "medio" | "alto";
}

export interface CustomerProfile {
  phone_id: string;
  e164: string;
  demographics: CustomerDemographics;
  behavior_profile: CustomerBehaviorProfile;
  segment: Segment;
}

export interface AgentProfile {
  agent_id: string;
  name: string;
  style: "agressivo" | "consultivo" | "amigavel" | "robotico";
  experience_level: "junior" | "pleno" | "senior";
  /**
   * Autoridade de desconto normalizada (0.0 - 1.0).
   * 0.0 = nenhum poder de desconto
   * 1.0 = poder máximo de desconto permitido pela política comercial.
   */
  discount_power: number;
  script_adherence: number; // 0.0 - 1.0
  avg_response_speed_s: number;
  channel_specialization: ("whatsapp" | "instagram" | "site_chat")[];
}

export type ProductCategory =
  | "software_saas"
  | "servico_consultoria"
  | "addon"
  | "medicamento"
  | "dermocosmetico"
  | "suplemento"
  | "eletronico"
  | "roupa"
  | "casa_decoracao"
  | "outro";

export interface Product {
  product_id: string;
  name: string;
  category: ProductCategory;
  base_price: number;
  currency: "BRL";
  ticket: Ticket;
  complexity: "baixo" | "medio" | "alto";
  requires_consultative_sale: boolean;
  upsell_options: string[];
  cross_sell_options: string[];
  tags: string[];
}

export type ScenarioOutcome = "win" | "lose" | "follow_up" | "abandoned";

export interface Scenario {
  scenario_id: string;
  phone_id: string;
  agent_id: string;
  main_product_id: string;
  channel: "whatsapp" | "instagram" | "site_chat";
  initial_intent: string;
  desired_outcome: ScenarioOutcome;
  max_messages: number;
  max_duration_minutes: number;
  emotional_trajectory_hint?: string;
  min_messages?: number;
  base_timestamp?: string;
}


export type MessageRole = "agent" | "customer";

export interface ConversationMessage {
  message_id: string;
  role: MessageRole;
  channel: "whatsapp" | "instagram" | "site_chat";
  timestamp: string; // ISO
  text: string;
  intent?: string;
  sentiment?: string;
  funnel_stage?: string;
}

export interface Conversation {
  conversation_id: string;
  phone_id: string;
  scenario_id: string;
  started_at: string;
  messages: ConversationMessage[];
}

export interface DatasetInputs {
  phones: PhoneEntry[];
  customers: CustomerProfile[];
  agents: AgentProfile[];
  products: Product[];
  scenarios?: Scenario[];
}

export interface DatasetGenerationOptions {
  model: string;
  ollamaUrl?: string;
  numConversations: number;
  parallel?: number;
  outDir?: string;
  baseDate?: Date;
  minMessages?: number;
  maxMessages?: number;
  requestTimeoutMs?: number;
}
