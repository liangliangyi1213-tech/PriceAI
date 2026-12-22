import { isOfflinePreview } from "@/lib/testing/offline-preview";
import "server-only";

import { resolveCatalogImage } from "./resolver";
import { CatalogImageRepositoryError, SupabaseCatalogImageRepository } from "./repository";
import { resolveCatalogImageStorageUrl } from "./storage-resolver";
import { defaultCatalogImageRenderSourceRegistry, type CatalogImageRenderSourceRegistry } from "./catalog-image-render-source";
import type { CatalogStorageUrlResolver } from "./resolver";
import type { CatalogImage, CatalogImageResolution } from "./types";

function warnCatalogImageRepositoryUnavailable(): void {
  // Keep operational diagnostics free of database errors, URLs, and credentials.
  console.warn("[PriceAI][CatalogImages] repository read unavailable; using legacy/none fallback");
}

type ApprovedImageReader = {
  getApprovedPrimaries(productId: string): Promise<CatalogImage[]>;
};

type ApprovedImagesBatchReader = {
  getApprovedPrimariesForProducts(productIds: readonly string[]): Promise<CatalogImage[]>;
};

export type CatalogImageResolutionInput = Readonly<{
  productId: string;
  variantId: string | null;
  legacyImage: string | null | undefined;
}>;

export type CatalogImageResolutionResult = Readonly<{
  productId: string;
  variantId: string | null;
  resolution: CatalogImageResolution;
}>;

export async function resolveCatalogImageForProduct(
  input: {
    productId: string;
    variantId: string | null;
    legacyImage: string | null | undefined;
  },
  repository: ApprovedImageReader = new SupabaseCatalogImageRepository(),
  storageUrlForImage: CatalogStorageUrlResolver = resolveCatalogImageStorageUrl,
  sourceRegistry: CatalogImageRenderSourceRegistry = defaultCatalogImageRenderSourceRegistry,
): Promise<CatalogImageResolution> {
  if (isOfflinePreview()) return { kind: "none", source: "none", url: null, imageId: null, platform: null };
  let images: CatalogImage[];
  try {
    images = await repository.getApprovedPrimaries(input.productId);
  } catch (error) {
    if (!(error instanceof CatalogImageRepositoryError)) throw error;
    warnCatalogImageRepositoryUnavailable();
    images = [];
  }
  return resolveCatalogImage({ ...input, images, storageUrlForImage, sourceRegistry });
}

export async function resolveCatalogImagesForProducts(
  inputs: readonly CatalogImageResolutionInput[],
  repository: ApprovedImagesBatchReader = new SupabaseCatalogImageRepository(),
  storageUrlForImage: CatalogStorageUrlResolver = resolveCatalogImageStorageUrl,
  sourceRegistry: CatalogImageRenderSourceRegistry = defaultCatalogImageRenderSourceRegistry,
): Promise<CatalogImageResolutionResult[]> {
  if (isOfflinePreview()) return inputs.map(({ productId, variantId }) => ({ productId, variantId, resolution: { kind: "none", source: "none", url: null, imageId: null, platform: null } }));
  if (inputs.length === 0) return [];
  const productIds = [...new Set(inputs.map((input) => input.productId))];
  let images: CatalogImage[];
  try {
    images = await repository.getApprovedPrimariesForProducts(productIds);
  } catch (error) {
    if (!(error instanceof CatalogImageRepositoryError)) throw error;
    warnCatalogImageRepositoryUnavailable();
    images = [];
  }
  return inputs.map((input) => ({
    productId: input.productId,
    variantId: input.variantId,
    resolution: resolveCatalogImage({ ...input, images, storageUrlForImage, sourceRegistry }),
  }));
}
