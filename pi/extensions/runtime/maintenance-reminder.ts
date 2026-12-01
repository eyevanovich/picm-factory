import type { ConfigFailure } from "../../../shared/runtime/maintenance-config-store.ts";
import type { createMaintenanceController } from "../../../shared/runtime/maintenance-controller.ts";
import type { ScheduledMaintenancePolicy } from "../../../shared/runtime/maintenance-policy.ts";

export function createMaintenanceReminder({ controllerForWorkspace: configuredController }: {
  controllerForWorkspace?: (cwd: string) => Pick<ReturnType<typeof createMaintenanceController>, "startupProbe" | "snooze">;
} = {}) {
  if (typeof configuredController !== "function") {
    throw new Error("Maintenance reminder requires a workspace controller");
  }

  const controllerForWorkspace = configuredController;
  const seen = new Map<string, Set<string>>();

  async function offer({ cwd, mode, present }: {
    cwd: string;
    mode: string;
    present: (maintenance: ScheduledMaintenancePolicy) => Promise<string>;
  }): Promise<ConfigFailure | { ok: true; action: "none" | "run-now" | "later"; reason?: string; dueKey?: string; snoozedUntil?: string; warning?: string }> {
    if (mode !== "tui") return { ok: true, action: "none", reason: "non-tui" };
    const controller = controllerForWorkspace(cwd);
    const probe = await controller.startupProbe({ mode });
    if (!probe.ok || probe.action !== "due") return probe;
    const key = probe.maintenance.nextDueAt;
    if (seen.get(cwd)?.has(key)) return { ok: true, action: "none", reason: "already-seen", dueKey: key };

    let keys = seen.get(cwd);
    if (!keys) {
      keys = new Set();
      seen.set(cwd, keys);
    }
    keys.add(key);
    try {
      const choice = await present(probe.maintenance);
      if (choice === "snooze-day" || choice === "snooze-week") {
        const result = await controller.snooze(probe, choice === "snooze-day" ? 1 : 7);
        if (!result.ok || result.conflict) {
          keys.delete(key);
          return { ok: false, code: result.code ?? "REMINDER_SNOOZE_FAILED", message: "Reminder snooze was not saved" };
        }
        return { ok: true, action: "later", snoozedUntil: result.snoozedUntil, warning: result.warning };
      }
      return { ok: true, action: choice === "run-now" ? "run-now" : "later", dueKey: key };
    } catch (error) {
      keys.delete(key);
      throw error;
    }
  }

  function reset() {
    seen.clear();
  }

  return { offer, reset };
}
