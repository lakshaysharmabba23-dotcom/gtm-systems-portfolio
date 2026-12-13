import { IEnrichmentRepository } from "./types";
import { MemoryEnrichmentRepository } from "./memory";
import { SupabaseEnrichmentRepository } from "./supabase";

const globalForRepo = globalThis as unknown as {
  enrichmentRepo?: IEnrichmentRepository;
};

export function getRepository(): IEnrichmentRepository {
  if (globalForRepo.enrichmentRepo) return globalForRepo.enrichmentRepo;

  const isDemo = process.env.DEMO_MODE === "true" || !process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (isDemo) {
    globalForRepo.enrichmentRepo = new MemoryEnrichmentRepository();
  } else {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    globalForRepo.enrichmentRepo = new SupabaseEnrichmentRepository(url, key);
  }

  return globalForRepo.enrichmentRepo;
}

export function setRepository(repo: IEnrichmentRepository): void {
  globalForRepo.enrichmentRepo = repo;
}

export * from "./types";
export * from "./memory";
export * from "./supabase";
