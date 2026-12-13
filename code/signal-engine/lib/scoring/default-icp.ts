import type { ICPConfig } from "@/lib/types";

/** Used on a live deploy until the owner saves their own ideal customer.
 *
 * Industry, size, location and funding come from a paid data provider
 * (Apollo). Without one they are all "unknown", and the usual partial
 * credit for unknown data meant no company could ever reach the
 * qualification bar, however strong its signals. So until there is data
 * to match against, this profile ranks on what we do observe: how strong
 * the signals are and how recent. Set a real profile on the Ideal customer
 * page to bring size, industry and location back into the score. */
export const SIGNALS_ONLY_ICP: ICPConfig = {
  id: "default-icp",
  name: "My ideal customer",
  target_industries: [],
  excluded_industries: [],
  min_employees: null,
  max_employees: null,
  target_geographies: [],
  min_funding_usd: null,
  target_job_titles: [],
  required_technologies: [],
  weights: { industry: 0, employee: 0, geography: 0, funding: 0, technology: 0, signal_strength: 60, signal_recency: 40 },
  qualification_threshold: 65,
  updated_at: new Date(0).toISOString(),
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only a profile saved in the database has a real id that scores can point at. */
export const isStoredIcp = (icp: ICPConfig): boolean => UUID.test(icp.id);
