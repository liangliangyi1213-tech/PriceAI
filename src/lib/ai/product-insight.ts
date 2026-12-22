import { isOfflinePreview } from "@/lib/testing/offline-preview";
import type { Product, ProductVariant } from "@/types/catalog";
import { scoreCatalogVariant } from "@/lib/scoring/catalog-score";
import { getScoreReadiness } from "@/lib/scoring/readiness";
import { buildCategoryAttributeFacts, observeCatalogAttributes } from "./attribute-facts";
import { classifyOfferProvenance } from "@/lib/catalog/provenance";

import { hashProductFacts } from "./facts-hash";
import type {
  ProductInsightCacheRepository,
} from "./insight-cache-repository";
import type { ProductFacts, ProductInsight } from "./types";

export const productInsightModel = "gpt-5-mini";

const insightFields = ["verdict", "pros", "cons", "suitableFor", "notSuitableFor", "buyingAdvice"] as const;

const systemPrompt = `You are PriceAI's shopping analysis assistant.
Use only the supplied product facts.
Never invent specifications, prices, ratings, sales, platform offers, scores, warranties, promotions, or other product facts.
Do not change or recalculate the supplied value score.
If information is missing, do not infer it as fact.
Respect the supplied provenance: demonstration facts are for feature demonstration, and recorded or unknown facts must not be described as verified current market facts.
The supplied algorithmInputs and scoreReadiness describe PriceAI calculation inputs. They are not platform facts: never describe the uniform after-sales baseline as a platform warranty, after-sales score, or seller promise.
最终输出必须使用简体中文。`;

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    verdict: { type: "string" },
    pros: { type: "array", items: { type: "string" } },
    cons: { type: "array", items: { type: "string" } },
    suitableFor: { type: "array", items: { type: "string" } },
    notSuitableFor: { type: "array", items: { type: "string" } },
    buyingAdvice: { type: "string" },
  },
  required: insightFields,
} as const;

type SafeOpenAIErrorDetails = {
  name: string;
  status: number | null;
  code: string | null;
  message: string;
  requestId: string | null;
};

function getStringProperty(value: Record<string, unknown>, key: string): string | null {
  return typeof value[key] === "string" ? value[key] : null;
}

function redactSecrets(message: string): string {
  return message
    .replace(/Bearer\s+[^\s,;]+/gi, "Bearer [redacted]")
    .replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]");
}

export function getSafeOpenAIErrorDetails(error: unknown): SafeOpenAIErrorDetails {
  const record = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const fallbackMessage = error instanceof Error ? error.message : "Unknown OpenAI error";
  const status = record.status;

  return {
    name: getStringProperty(record, "name") ?? "OpenAIError",
    status: typeof status === "number" ? status : null,
    code: getStringProperty(record, "code"),
    message: redactSecrets(getStringProperty(record, "message") ?? fallbackMessage),
    requestId: getStringProperty(record, "requestID") ?? getStringProperty(record, "request_id"),
  };
}

function logOpenAIFailure(stage: "configuration" | "request" | "parse", error: unknown, requestId?: string | null) {
  const details = getSafeOpenAIErrorDetails(error);

  console.error(
    `[PriceAI][OpenAI] insight generation failed ${JSON.stringify({
      stage,
      ...details,
      requestId: requestId ?? details.requestId,
    })}`,
  );
}

function logCacheFailure(operation: "read" | "write", error: unknown) {
  if (operation === "write" && error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (record.name === "InsightCacheWriteError") {
      const attempt = typeof record.attempt === "number" ? record.attempt : 1;
      const allowedCodes = new Set(["ECONNRESET", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT"]);
      const code = typeof record.transportCode === "string" && allowedCodes.has(record.transportCode)
        ? record.transportCode
        : "non_retryable";
      console.error(
        `[PriceAI][InsightCache] write failed ${JSON.stringify({ operation, attempt, code })}`,
      );
      return;
    }
  }

  const details = getSafeOpenAIErrorDetails(error);

  console.error(
    `[PriceAI][InsightCache] ${operation} failed ${JSON.stringify(details)}`,
  );
}

export function buildProductFacts(product: Product, variant: ProductVariant): ProductFacts {
  // Product is the authoritative server Catalog target, not a detached Variant payload.
  const targets = product.variants.filter((v) => v.id === variant.id && v.productId === product.id);
  const target = targets.length === 1 && variant.productId === product.id ? targets[0] : undefined;
  const score = scoreCatalogVariant(product, target?.id);
  const readiness = score.score?.readiness ?? getScoreReadiness(variant, undefined);
  const now = new Date().toISOString();
  const evidence = target ? observeCatalogAttributes(product, target.id) ?? undefined : undefined;
  const entries = (target?.offers ?? []).map((offer) => ({ offer, assessment: buildCategoryAttributeFacts({
    categoryId: product.category === "phone" ? "phones" : product.category,
    product, variantId: target!.id, offerId: offer.id, now, evidence,
  }) }));
  const admitted = entries.filter((e) => e.assessment.facts !== null);
  const attributes = admitted.find((e) => e.assessment.attributeAdmission.allowed)?.assessment.facts?.attributes ?? [];
  const specs = Object.fromEntries(attributes.map((a) => [a.id, a.value.state === "known"
    ? a.value.kind === "quantity" ? `${a.value.amount}${a.value.unit}` : String(a.value.value) : ""]));
  const provenances = (target?.offers ?? []).map(classifyOfferProvenance);
  const trusts = new Set(provenances.map((p) => p.trust));
  const status = trusts.size > 1 ? "mixed" : provenances[0]?.trust ?? "unknown";
  const offers = admitted.map(({ offer, assessment }) => {
    const f = assessment.facts!;
    return { platform: offer.platform, price: f.offerFacts.price ? Number(f.offerFacts.price.amount) : null,
      rating: f.offerFacts.rating, sales: f.offerFacts.sales, afterSales: f.offerFacts.warranty,
      readiness: { price: f.readiness.price.allowed, rating: f.readiness.rating, sales: f.readiness.sales, afterSales: f.readiness.warranty },
      provenance: f.provenance };
  });
  const prices = offers.flatMap((o) => o.price === null ? [] : [o.price]);
  return {
    admission: { version: 2, productId: product.id, variantId: variant.id, categoryId: product.category,
      offerIds: entries.map((e) => e.offer.id).sort(),
      eligible: score.status === "supported" && score.total !== null && attributes.length > 0 && prices.length > 0,
      assessments: [...entries].sort((a,b) => a.offer.id < b.offer.id ? -1 : a.offer.id > b.offer.id ? 1 : 0).map((e) => e.assessment) },
    productName: product.name, brand: product.brand, valueScore: score.total, scoreReadiness: readiness,
    algorithmInputs: { performance: admitted[0]?.assessment.facts?.algorithmInputs.performance ?? null,
      performanceKind: "catalog_algorithm_input", afterSales: readiness.algorithmBasis.afterSales },
    specs, variant: { storage: specs["phone.storage"] ?? null, color: specs["phone.color"] ?? null,
      region: specs["phone.region"] ?? null, condition: specs["phone.condition"] ?? null },
    provenance: { status, demonstration: provenances.some((p) => p.demonstration), offerKinds: [...new Set(provenances.map((p) => p.kind))].sort() },
    offers, lowestPrice: prices.length ? Math.min(...prices) : null,
  };
}

export function fallbackInsight(facts: ProductFacts): ProductInsight {
  if (facts.admission?.eligible === false) return {
    verdict: "AI 购买建议暂不可用", pros: [], cons: [], suitableFor: [], notSuitableFor: [],
    buyingAdvice: "当前事实未通过资格或完整度检查，请先核对商品规格与报价信息。",
  };
  const valueSummary = facts.valueScore === null
    ? "当前事实不足以形成程序评分"
    : facts.valueScore >= 80 ? "综合性价比较高" : "建议结合预算谨慎比较";
  const priceSummary = facts.lowestPrice === null ? "暂无可用最低价" : "已识别当前最低价";

  return {
    verdict: `${valueSummary}。`,
    pros: [`当前可比较 ${facts.offers.filter((offer) => offer.readiness.price && offer.price !== null).length} 条已收录报价`, priceSummary],
    cons: ["分析仅基于当前已知商品信息"],
    suitableFor: ["希望比较现有平台报价的用户"],
    notSuitableFor: ["需要未提供参数或实时促销信息的用户"],
    buyingAdvice: facts.valueScore === null
      ? "当前事实来源或完整度不足，请核对规格与平台信息后再购买。"
      : `请以 ${facts.valueScore}/100 的程序评分与当前平台报价为参考，确认规格后再购买。`,
  };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** Validates model output before it is rendered by the product page. */
export function parseProductInsight(value: unknown): ProductInsight | null {
  if (!value || typeof value !== "object") return null;

  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.verdict !== "string" ||
    !isStringArray(candidate.pros) ||
    !isStringArray(candidate.cons) ||
    !isStringArray(candidate.suitableFor) ||
    !isStringArray(candidate.notSuitableFor) ||
    typeof candidate.buyingAdvice !== "string"
  ) {
    return null;
  }

  return {
    verdict: candidate.verdict,
    pros: candidate.pros,
    cons: candidate.cons,
    suitableFor: candidate.suitableFor,
    notSuitableFor: candidate.notSuitableFor,
    buyingAdvice: candidate.buyingAdvice,
  };
}

export type ProductInsightDependencies = {
  cache?: ProductInsightCacheRepository;
  generate?: (facts: ProductFacts) => Promise<ProductInsight | null>;
};

async function generateProductInsight(facts: ProductFacts): Promise<ProductInsight | null> {

  if (!process.env.OPENAI_API_KEY) {
    logOpenAIFailure("configuration", {
      name: "OpenAIConfigurationError",
      code: "missing_api_key",
      message: "OPENAI_API_KEY is not available to the server runtime.",
    });
    return null;
  }

  let response: { output_text: string; _request_id?: string | null };
  try {
    const { getOpenAIClient } = await import("./client");
    response = await getOpenAIClient().responses.create({
      model: productInsightModel,
      store: false,
      instructions: systemPrompt,
      input: JSON.stringify(facts),
      text: {
        format: { type: "json_schema", name: "product_insight", strict: true, schema },
      },
    });
  } catch (error) {
    logOpenAIFailure("request", error);
    return null;
  }

  try {
    const insight = parseProductInsight(JSON.parse(response.output_text));
    if (insight) return insight;

    logOpenAIFailure(
      "parse",
      {
        name: "StructuredOutputValidationError",
        code: "invalid_structured_output",
        message: "OpenAI API request succeeded, but the structured output did not match ProductInsight.",
      },
      response._request_id,
    );
  } catch (error) {
    logOpenAIFailure("parse", error, response._request_id);
  }

  return null;
}

async function getDefaultCacheRepository(): Promise<ProductInsightCacheRepository> {
  const { getProductInsightCacheRepository } = await import("./insight-cache-repository");
  return getProductInsightCacheRepository();
}

export async function getProductInsight(
  product: Product,
  variant: ProductVariant,
  dependencies: ProductInsightDependencies = {},
): Promise<ProductInsight> {
  const facts = buildProductFacts(product, variant);
  if (isOfflinePreview()) return fallbackInsight(facts);
  // Admission is checked before even constructing the default repository.
  if (!facts.admission?.eligible) return fallbackInsight(facts);
  const factsHash = hashProductFacts(facts);
  const cacheKey = { productId: product.id, variantId: variant.id, factsHash };
  let cache = dependencies.cache;

  if (!cache) {
    try {
      cache = await getDefaultCacheRepository();
    } catch (error) {
      logCacheFailure("read", error);
    }
  }

  if (cache) {
    try {
      const cachedInsight = await cache.get(cacheKey);
      const parsedInsight = parseProductInsight(cachedInsight);
      if (parsedInsight) return parsedInsight;

      if (cachedInsight !== null) {
        logCacheFailure("read", new Error("Cached ProductInsight has an invalid shape."));
      }
    } catch (error) {
      logCacheFailure("read", error);
    }
  }

  const insight = await (dependencies.generate ?? generateProductInsight)(facts);
  if (!insight) return fallbackInsight(facts);

  if (cache) {
    try {
      await cache.upsert({ ...cacheKey, insight, model: productInsightModel });
    } catch (error) {
      logCacheFailure("write", error);
    }
  }

  return insight;
}
