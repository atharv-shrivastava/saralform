import type { FieldScope } from "./enums.js";

/** Core-platform enums shared with the FastAPI workstream's spec.json. */
export const EXTRACTION_REVIEW_STATUSES = [
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "CORRECTED",
  "DOCUMENT_ONLY",
  "EDITED"
] as const;
export type ExtractionReviewStatus = (typeof EXTRACTION_REVIEW_STATUSES)[number];

export const DATA_SCOPES = ["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"] as const;
export type DataScope = FieldScope;

export const CONFLICT_STATUSES = ["OPEN", "RESOLVED"] as const;
export type ConflictStatus = (typeof CONFLICT_STATUSES)[number];

export const CONFLICT_RESOLUTION_ACTIONS = [
  "KEEP_CURRENT",
  "REPLACE_WITH_NEW",
  "KEEP_DOCUMENT_SPECIFIC",
  "MARK_BOTH_REVIEW"
] as const;
export type ConflictResolutionAction = (typeof CONFLICT_RESOLUTION_ACTIONS)[number];

export const REQUIREMENT_STATUSES = [
  "AVAILABLE",
  "MISSING",
  "NEEDS_UPDATE",
  "NEEDS_REVIEW"
] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const JOB_STATUSES = ["PENDING", "RUNNING", "SUCCEEDED", "FAILED"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const DOCUMENT_CATEGORIES = [
  "identity",
  "address",
  "income",
  "education",
  "bank",
  "certificate",
  "other"
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
