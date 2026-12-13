import { schedules, task } from "@trigger.dev/sdk";
import { runIngestionPipeline } from "../lib/jobs/pipeline";

/** Scheduled: runs the full ingestion pipeline every 6 hours. Register
 * this project with `npx trigger.dev@latest dev` (free tier) — see
 * README for setup. Without Trigger.dev configured, run the same logic
 * on demand with `npm run pipeline`. */
export const scheduledIngestion = schedules.task({
  id: "scheduled-ingestion",
  cron: "0 */6 * * *",
  run: async () => {
    return runIngestionPipeline();
  },
});

/** Manually triggerable version of the same job, for a "run now" button
 * in the admin UI (see app/admin). */
export const manualIngestion = task({
  id: "manual-ingestion",
  run: async () => {
    return runIngestionPipeline();
  },
});
