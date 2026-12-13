import { ContactAttribute, EnrichedAttributeResult, EnrichmentField } from "../types";

export interface FieldCandidate {
  field: EnrichmentField | string;
  value: string;
  source: string;
  confidence: number;
  verified?: boolean;
  updatedAt?: string;
  metadata?: Record<string, unknown>;
}

export interface MergeDecision {
  accepted: boolean;
  reason: string;
  winner: FieldCandidate;
}

/**
 * Deterministic Result Merging Strategy:
 * 1. Don't overwrite verified values with unverified values.
 * 2. If new value is verified and existing is not, accept new value.
 * 3. Prefer higher confidence results.
 * 4. Prefer newer values when confidence is equal.
 * 5. Retain source metadata & provider metadata.
 */
export class ResultMerger {
  /**
   * Evaluates an incoming candidate against an existing attribute.
   */
  static evaluate(
    existing: ContactAttribute | undefined,
    incoming: FieldCandidate
  ): MergeDecision {
    if (!existing) {
      return {
        accepted: true,
        reason: "Initial field discovery",
        winner: incoming,
      };
    }

    const existingCandidate: FieldCandidate = {
      field: existing.field,
      value: existing.value,
      source: existing.source,
      confidence: Number(existing.confidence),
      verified: existing.verified,
      updatedAt: existing.updated_at,
    };

    // Rule 1: Never overwrite verified with unverified
    if (existing.verified && !incoming.verified) {
      return {
        accepted: false,
        reason: "Existing value is verified; rejecting unverified incoming value",
        winner: existingCandidate,
      };
    }

    // Rule 2: If incoming is verified and existing is not, accept incoming
    if (!existing.verified && incoming.verified) {
      return {
        accepted: true,
        reason: "Incoming value is verified over unverified existing value",
        winner: incoming,
      };
    }

    // Rule 3: Prefer higher confidence
    const existingConf = Number(existing.confidence);
    const incomingConf = incoming.confidence;
    const confDiff = incomingConf - existingConf;

    if (Math.abs(confDiff) > 0.001) {
      if (incomingConf > existingConf) {
        return {
          accepted: true,
          reason: `Incoming confidence (${incomingConf.toFixed(2)}) higher than existing (${existingConf.toFixed(2)})`,
          winner: incoming,
        };
      } else {
        return {
          accepted: false,
          reason: `Existing confidence (${existingConf.toFixed(2)}) higher than incoming (${incomingConf.toFixed(2)})`,
          winner: existingCandidate,
        };
      }
    }

    // Rule 4: Prefer newer value when confidence is equal
    const existingTime = existing.updated_at ? new Date(existing.updated_at).getTime() : 0;
    const incomingTime = incoming.updatedAt ? new Date(incoming.updatedAt).getTime() : Date.now();

    if (incomingTime >= existingTime) {
      return {
        accepted: true,
        reason: "Confidence equal; incoming is newer or equivalent",
        winner: incoming,
      };
    }

    return {
      accepted: false,
      reason: "Confidence equal; existing value is newer",
      winner: existingCandidate,
    };
  }

  /**
   * Merges a batch of newly found attributes into the existing attribute map.
   */
  static mergeAttributes(
    existingAttributes: ContactAttribute[],
    newAttributes: FieldCandidate[]
  ): {
    updatedAttributes: Map<string, FieldCandidate>;
    decisions: MergeDecision[];
  } {
    const attributeMap = new Map<string, FieldCandidate>();
    const decisions: MergeDecision[] = [];

    // Pre-populate with existing
    for (const attr of existingAttributes) {
      attributeMap.set(attr.field, {
        field: attr.field,
        value: attr.value,
        source: attr.source,
        confidence: Number(attr.confidence),
        verified: attr.verified,
        updatedAt: attr.updated_at,
        metadata: attr.metadata as Record<string, unknown> || {},
      });
    }

    for (const candidate of newAttributes) {
      const existing = existingAttributes.find((a) => a.field === candidate.field);
      const decision = this.evaluate(existing, candidate);
      decisions.push(decision);

      if (decision.accepted) {
        attributeMap.set(candidate.field, decision.winner);
      }
    }

    return { updatedAttributes: attributeMap, decisions };
  }
}
