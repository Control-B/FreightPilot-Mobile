import {
  db, automationRulesTable, automationEventsTable,
  loadBoardResultsTable, loadsTable, outreachAttemptsTable, activityItemsTable,
} from "@workspace/db";
import type { AutomationRule, LoadBoardResult } from "@workspace/db";
import { eq, and, isNotNull, desc, gte, inArray } from "drizzle-orm";
import { logger } from "./logger";
import { generateOutreachDraft } from "./outreach-service";
import { triggerNotificationForLoad } from "./notification-service";

export interface DryRunMatch {
  ruleId: number;
  ruleName: string;
  resultId: number;
  lane: string;
  brokerName: string | null;
  rate: number;
  counterRate: number | null;
  action: "auto_book" | "auto_counter";
  matchScore: number | null;
}

function computeRpm(rate: number, miles: number | null | undefined): number {
  const m = miles && miles > 0 ? miles : 500;
  return rate / m;
}

function ruleMatchesResult(rule: AutomationRule, result: LoadBoardResult): boolean {
  // Driver-specific rules only match loads assigned to that driver
  if (rule.driverId != null && result.matchedDriverId !== rule.driverId) return false;

  const rpm = computeRpm(result.rate, result.loadedMiles);
  if (rpm < rule.minRpm) return false;

  if (rule.maxDeadheadMiles != null && result.deadheadMiles != null) {
    if (result.deadheadMiles > rule.maxDeadheadMiles) return false;
  }

  if (rule.equipmentTypes.length > 0 && !rule.equipmentTypes.includes(result.equipmentType)) return false;
  if (rule.originStates.length > 0 && !rule.originStates.includes(result.originState)) return false;
  if (rule.destinationStates.length > 0 && !rule.destinationStates.includes(result.destinationState)) return false;

  if (rule.brokerBlacklist.length > 0) {
    // If broker name is known and matches blacklist → reject
    if (result.brokerName && rule.brokerBlacklist.some(b => result.brokerName!.toLowerCase().includes(b.toLowerCase()))) return false;
  }
  if (rule.brokerWhitelist.length > 0) {
    // Whitelist is restrictive: unknown broker name also fails when a whitelist is set
    if (!result.brokerName || !rule.brokerWhitelist.some(b => result.brokerName!.toLowerCase().includes(b.toLowerCase()))) return false;
  }

  return true;
}

async function executeRule(rule: AutomationRule, result: LoadBoardResult, workspaceId: number): Promise<void> {
  const lane = `${result.originCity}, ${result.originState} → ${result.destinationCity}, ${result.destinationState}`;
  const miles = result.loadedMiles ?? 500;
  const targetRpm = rule.counterRpmTarget ?? Math.max(2.5, computeRpm(result.rate, result.loadedMiles) * 1.18);
  const counterRate = Math.round(targetRpm * miles / 50) * 50;

  if (rule.action === "auto_book") {
    if (rule.dryRun) {
      await db.insert(automationEventsTable).values({
        workspaceId,
        ruleId: rule.id,
        ruleName: rule.name,
        loadBoardResultId: result.id,
        lane,
        rate: result.rate,
        actionTaken: "dry_run_book",
        result: "dry_run",
        notes: `Dry run: would auto-book at $${result.rate.toLocaleString()} (${computeRpm(result.rate, result.loadedMiles).toFixed(2)}/mi)`,
      });
      return;
    }

    const [newLoad] = await db.insert(loadsTable).values({
      workspaceId,
      originCity: result.originCity,
      originState: result.originState,
      destinationCity: result.destinationCity,
      destinationState: result.destinationState,
      pickupDate: result.pickupDate,
      deliveryDate: result.deliveryDate ?? undefined,
      equipmentType: result.equipmentType,
      weight: result.weight ?? undefined,
      rate: result.rate,
      loadedMiles: result.loadedMiles ?? undefined,
      deadheadMiles: result.deadheadMiles ?? undefined,
      brokerName: result.brokerName ?? undefined,
      commodity: result.commodity ?? undefined,
      driverId: result.matchedDriverId ?? undefined,
      score: result.matchScore ?? undefined,
      status: "booked",
    }).returning();

    await db.update(loadBoardResultsTable)
      .set({ status: "promoted", promotedLoadId: newLoad.id })
      .where(eq(loadBoardResultsTable.id, result.id));

    await db.insert(activityItemsTable).values({
      workspaceId,
      type: "load_booked",
      description: `Auto-booked by rule "${rule.name}": ${lane} at $${result.rate.toLocaleString()}`,
      loadId: newLoad.id,
    });

    await db.insert(automationEventsTable).values({
      workspaceId,
      ruleId: rule.id,
      ruleName: rule.name,
      loadBoardResultId: result.id,
      loadId: newLoad.id,
      driverId: result.matchedDriverId ?? undefined,
      driverName: result.matchedDriverName ?? undefined,
      lane,
      rate: result.rate,
      actionTaken: "auto_book",
      result: "booked",
      notes: `Auto-booked at $${result.rate.toLocaleString()} (${computeRpm(result.rate, result.loadedMiles).toFixed(2)}/mi)`,
    });

    await triggerNotificationForLoad(newLoad.id, workspaceId, "booked");

  } else if (rule.action === "auto_counter") {
    if (rule.dryRun) {
      await db.insert(automationEventsTable).values({
        workspaceId,
        ruleId: rule.id,
        ruleName: rule.name,
        loadBoardResultId: result.id,
        lane,
        rate: result.rate,
        counterRate,
        actionTaken: "dry_run_counter",
        result: "dry_run",
        notes: `Dry run: would counter at $${counterRate.toLocaleString()} ($${targetRpm.toFixed(2)}/mi)`,
      });
      return;
    }

    const draft = generateOutreachDraft({
      originCity: result.originCity,
      originState: result.originState,
      destinationCity: result.destinationCity,
      destinationState: result.destinationState,
      rate: result.rate,
      loadedMiles: result.loadedMiles,
      deadheadMiles: result.deadheadMiles,
      brokerName: result.brokerName,
      pickupDate: result.pickupDate,
      equipmentType: result.equipmentType,
    });

    await db.insert(outreachAttemptsTable).values({
      workspaceId,
      ruleId: rule.id,
      loadBoardResultId: result.id,
      lane,
      brokerName: result.brokerName ?? undefined,
      rate: result.rate,
      counterRate,
      counterRpm: parseFloat((counterRate / miles).toFixed(2)),
      equipmentType: result.equipmentType,
      matchScore: result.matchScore ?? undefined,
      draftSubject: draft.subject,
      draftContent: draft.content.replace(
        `Our counter:   $${draft.counterRate.toLocaleString()}`,
        `Our counter:   $${counterRate.toLocaleString()}`
      ).replace(
        `($${draft.counterRpm.toFixed(2)}/mi)`,
        `($${(counterRate / miles).toFixed(2)}/mi)`
      ),
      status: "draft",
    });

    await db.insert(activityItemsTable).values({
      workspaceId,
      type: "outreach_created",
      description: `Auto-counter queued by rule "${rule.name}": ${lane} at $${counterRate.toLocaleString()}`,
    });

    await db.insert(automationEventsTable).values({
      workspaceId,
      ruleId: rule.id,
      ruleName: rule.name,
      loadBoardResultId: result.id,
      driverId: result.matchedDriverId ?? undefined,
      driverName: result.matchedDriverName ?? undefined,
      lane,
      rate: result.rate,
      counterRate,
      actionTaken: "auto_counter",
      result: "counter_queued",
      notes: `Counter queued at $${counterRate.toLocaleString()} ($${targetRpm.toFixed(2)}/mi)`,
    });
  }
}

export async function runAutomationEvaluation(workspaceId: number): Promise<void> {
  try {
    const rules = await db.select().from(automationRulesTable)
      .where(and(
        eq(automationRulesTable.workspaceId, workspaceId),
        eq(automationRulesTable.active, true),
      ));

    if (!rules.length) return;

    // Driver-specific rules take precedence over global rules (driverId=null).
    // Within each group, earlier createdAt wins (insertion order).
    rules.sort((a, b) => {
      const aSpecific = a.driverId != null ? 0 : 1;
      const bSpecific = b.driverId != null ? 0 : 1;
      if (aSpecific !== bSpecific) return aSpecific - bSpecific;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    // Exclude dry-run events: a dry-run match should not block live execution when the rule goes live
    const processed = await db.selectDistinct({ rid: automationEventsTable.loadBoardResultId })
      .from(automationEventsTable)
      .where(and(
        eq(automationEventsTable.workspaceId, workspaceId),
        isNotNull(automationEventsTable.loadBoardResultId),
        // Only real executions (auto_book / auto_counter) count as "processed"
        inArray(automationEventsTable.actionTaken, ["auto_book", "auto_counter"]),
      ));

    const processedIds = new Set(
      processed.map(p => p.rid).filter((id): id is number => id != null)
    );

    const results = await db.select().from(loadBoardResultsTable)
      .where(and(
        eq(loadBoardResultsTable.workspaceId, workspaceId),
        eq(loadBoardResultsTable.status, "new"),
      ))
      .orderBy(desc(loadBoardResultsTable.createdAt))
      .limit(50);

    const unprocessed = results.filter(r => !processedIds.has(r.id));

    for (const result of unprocessed) {
      const matchingRule = rules.find(rule => ruleMatchesResult(rule, result));
      if (!matchingRule) continue;
      await executeRule(matchingRule, result, workspaceId);
    }
  } catch (err) {
    logger.error({ err }, "Automation evaluation error");
  }
}

export async function runDryRunSimulation(
  workspaceId: number,
  ruleIds?: number[],
  windowHours = 24,
): Promise<{ totalScanned: number; matches: DryRunMatch[] }> {
  const allRules = await db.select().from(automationRulesTable)
    .where(eq(automationRulesTable.workspaceId, workspaceId));

  const rulesToCheck = ruleIds?.length
    ? allRules.filter(r => ruleIds.includes(r.id))
    : allRules.filter(r => r.active);

  if (!rulesToCheck.length) return { totalScanned: 0, matches: [] };

  const cutoff = new Date(Date.now() - windowHours * 60 * 60 * 1000);
  const results = await db.select().from(loadBoardResultsTable)
    .where(and(
      eq(loadBoardResultsTable.workspaceId, workspaceId),
      gte(loadBoardResultsTable.createdAt, cutoff),
    ))
    .orderBy(desc(loadBoardResultsTable.createdAt))
    .limit(200);

  const matches: DryRunMatch[] = [];

  for (const result of results) {
    for (const rule of rulesToCheck) {
      if (ruleMatchesResult(rule, result)) {
        const miles = result.loadedMiles ?? 500;
        const targetRpm = rule.counterRpmTarget ?? Math.max(2.5, computeRpm(result.rate, result.loadedMiles) * 1.18);
        const counterRate = rule.action === "auto_counter"
          ? Math.round(targetRpm * miles / 50) * 50
          : null;

        matches.push({
          ruleId: rule.id,
          ruleName: rule.name,
          resultId: result.id,
          lane: `${result.originCity}, ${result.originState} → ${result.destinationCity}, ${result.destinationState}`,
          brokerName: result.brokerName ?? null,
          rate: result.rate,
          counterRate,
          action: rule.action as "auto_book" | "auto_counter",
          matchScore: result.matchScore ?? null,
        });
        break;
      }
    }
  }

  return { totalScanned: results.length, matches };
}
