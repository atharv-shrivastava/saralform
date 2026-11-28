export type {
  ApplicationStatus,
  CanonicalFieldCatalogItem,
  CanonicalFieldGroup,
  CanonicalFieldKey,
  ConflictResolutionAction,
  ConflictStatus,
  DataScope,
  DocumentCategory,
  DocumentStatus,
  ErrorCode,
  ExtractionReviewStatus,
  JobStatus,
  MappingStatus,
  RequirementStatus,
  SourceType,
  VerificationStatus,
} from "@contracts/index";

import type {
  ApplicationStatus,
  CanonicalFieldCatalogItem,
  CanonicalFieldKey,
  ConflictResolutionAction,
  ConflictStatus,
  DataScope,
  DocumentCategory,
  DocumentStatus,
  ExtractionReviewStatus,
  JobStatus,
  RequirementStatus,
  SourceType,
  VerificationStatus,
} from "@contracts/index";

export interface User {
  id: string;
  email: string;
  full_name: string;
  fullName?: string;
  phone_number?: string | null;
  phoneNumber?: string | null;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  session_id: string;
  user: User;
}

export interface MeSummary {
  user: {
    id: string;
    email: string;
    fullName: string;
    phoneNumber?: string | null;
    isVerified: boolean;
    createdAt: string;
  };
  profileSummary: {
    completenessPercent: number;
    filledFields: number;
    verifiedFields: number;
    totalGeneralFields: number;
  };
  counts: {
    documentsTotal: number;
    documentsProcessing: number;
    documentsPendingReview: number;
    documentsFailed: number;
    pendingReviewItems: number;
    openConflicts: number;
    activeApplications: number;
    totalApplications: number;
    missingDocumentReminders: number;
  };
  limits: {
    maxFileSizeMb: number;
    maxPdfPages: number;
    allowedFormats: string[];
    allowedMimeTypes: string[];
  };
}

export interface ProfileFieldItem {
  id: string;
  canonicalKey: CanonicalFieldKey;
  group: string;
  label: string;
  value: string | number | boolean | null;
  displayValue: string | null;
  verificationStatus: VerificationStatus;
  sourceType: SourceType;
  sourceDocumentId: string | null;
  sourceLabel: string;
  aliases: string[];
  updatedAt: string;
}

export interface DerivedSuggestion {
  canonicalKey: CanonicalFieldKey;
  suggestedValue: string;
  derivedFrom: string;
  reason: string;
}

export interface DocumentSpecificFactItem {
  id: string;
  documentId: string;
  documentTitle: string;
  canonicalKey: string | null;
  rawLabel: string;
  value: string | null;
  reviewStatus: ExtractionReviewStatus;
  scope: DataScope;
  updatedAt: string;
}

export interface ProfilePayload {
  generalProfile: {
    id: string;
    userId: string;
    fullName: string | null;
    firstName: string | null;
    middleName: string | null;
    lastName: string | null;
    email: string | null;
    phone: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    locality: string | null;
    city: string | null;
    district: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
    preferredLanguage: "en" | "hi";
    updatedAt: string;
  };
  completeness: {
    percent: number;
    filledFields: number;
    verifiedFields: number;
    totalGeneralFields: number;
  };
  fields: ProfileFieldItem[];
  canonicalCatalog: CanonicalFieldCatalogItem[];
  derivedSuggestions: DerivedSuggestion[];
  documentSpecificFacts: DocumentSpecificFactItem[];
  openConflictsCount: number;
}

export interface VaultDocument {
  id: string;
  title: string;
  originalFilename: string;
  category: DocumentCategory;
  mimeType: string;
  sizeBytes: number;
  pageCount?: number | null;
  checksum: string;
  status: DocumentStatus;
  duplicateWarning: boolean;
  duplicateOfDocumentId?: string | null;
  createdAt: string;
  updatedAt: string;
  latestJobStatus?: JobStatus | null;
  latestJobErrorCode?: string | null;
  latestJobErrorMessage?: string | null;
  candidateCount?: number;
  pendingReviewCount?: number;
  previewUrl?: string;
  previewExpiresAt?: string;
  jobs?: Array<{
    id: string;
    jobType: string;
    status: JobStatus;
    attempts: number;
    errorCode?: string | null;
    errorMessage?: string | null;
    createdAt: string;
    completedAt?: string | null;
  }>;
}

export interface ExtractedCandidateField {
  id: string;
  documentId: string;
  extractionId: string;
  canonicalKey: CanonicalFieldKey | null;
  rawLabel: string;
  rawValue: string | null;
  normalizedValue: string | null;
  confidence: number;
  evidence: {
    page?: number | null;
    sheet?: string | null;
    cell?: string | null;
    snippet?: string | null;
  };
  pageOrLocation?: string | null;
  reviewStatus: ExtractionReviewStatus;
  scope: DataScope;
  promotedAt?: string | null;
  updatedAt: string;
}

export interface DocumentExtractionPayload {
  document: VaultDocument;
  extraction: {
    id: string;
    provider: string;
    model: string | null;
    language: string | null;
    suggestedCategory: string | null;
    status: DocumentStatus;
    errorCode: string | null;
    errorMessage: string | null;
    extractedAt: string;
    quality?: {
      qualityScore: number;
      isBlurry: boolean;
      isLowResolution: boolean;
      isUnreadable: boolean;
      isEmpty: boolean;
      warnings: string[];
      pageCount: number;
      checkedEngine: string;
    } | null;
    warnings?: string[];
    textPreview?: string | null;
  } | null;
  fields: ExtractedCandidateField[];
  openConflictsCount: number;
  conflictsCreated?: Array<{ id: string; canonicalKey: string }>;
  promotedKeys?: string[];
}

export interface ConflictItem {
  id: string;
  canonicalKey: string;
  fieldLabel: string;
  currentValue: string | null;
  currentSourceType: SourceType | null;
  currentSourceDocumentId: string | null;
  currentSourceLabel: string;
  currentVerificationStatus: VerificationStatus | null;
  incomingValue: string | null;
  incomingSourceDocumentId: string | null;
  incomingSourceLabel: string;
  incomingExtractedAt: string | null;
  status: ConflictStatus;
  resolutionAction: ConflictResolutionAction | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface ApplicationRequirementItem {
  id: string;
  requirementKey: string;
  label: string;
  required: boolean;
  expectedCategory: DocumentCategory;
  status: RequirementStatus;
  userConfirmed: boolean;
  linkedDocumentId?: string | null;
  linkedDocumentTitle?: string | null;
}

export interface ApplicationRecordItem {
  id: string;
  name: string;
  portalUrl: string | null;
  status: ApplicationStatus;
  startedDate: string;
  dueDate: string | null;
  notes: string | null;
  templateKey?: string | null;
  templateDisclaimer: string;
  createdAt: string;
  updatedAt: string;
  requirements: ApplicationRequirementItem[];
  checklistSummary: {
    total: number;
    available: number;
    missing: number;
  };
}

export interface ApplicationTemplate {
  key: string;
  name: string;
  sourceNote: string;
  requirements: Array<{
    requirementKey: string;
    label: string;
    required: boolean;
    expectedCategory: DocumentCategory;
  }>;
}

export interface PrivacyOverviewPayload {
  permissions: Array<{
    id: string;
    title: string;
    granted: boolean;
    explanation: string;
  }>;
  retentionPolicy: {
    activeDeletion: string;
    backupCaveat: string;
    complianceNotice: string;
  };
  sessions: Array<{
    id: string;
    clientType: string;
    userAgent: string;
    createdAt: string;
    lastSeenAt: string;
    expiresAt: string;
    revokedAt: string | null;
    isCurrent: boolean;
    isActive: boolean;
  }>;
  auditEvents: Array<{
    id: string;
    eventType: string;
    resourceType: string;
    resourceId: string | null;
    metadataSafe: Record<string, string | number | boolean | null>;
    createdAt: string;
  }>;
}
