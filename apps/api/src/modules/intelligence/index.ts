import type {
  AuditEventRecorder,
  DocumentStorageReader,
  ExtractionReviewRepository,
  ProfileReader
} from "@formsaathi/contracts";
import {
  createIntelligenceService,
  type CreateIntelligenceServiceDeps,
  type FormSaathiIntelligenceService
} from "@formsaathi/intelligence";
import type { Router } from "express";
import { createDocumentExtractionRouter } from "./extraction.routes.js";
import { createIntelligenceRouter } from "./intelligence.routes.js";
import type { AuthenticatedUserResolver } from "./request-context.js";

export interface CreateIntelligenceModuleOptions {
  profileReader: ProfileReader;
  documentStorageReader?: DocumentStorageReader;
  extractionRepository?: ExtractionReviewRepository;
  resolveAuthenticatedUser?: AuthenticatedUserResolver;
  auditRecorder?: AuditEventRecorder;
  serviceOverrides?: Omit<
    CreateIntelligenceServiceDeps,
    "profileReader" | "documentStorageReader"
  >;
}

export interface IntelligenceModule {
  intelligenceService: FormSaathiIntelligenceService;
  /** Mount at /api/v1/intelligence */
  intelligenceRouter: Router;
  /** Mount at /api/v1/documents (when extractionRepository is supplied) */
  documentExtractionRouter?: Router;
}

/**
 * Workstream 2 module entrypoint for mounting onto Workstream 1's core Express API.
 */
export function createIntelligenceModule(
  options: CreateIntelligenceModuleOptions
): IntelligenceModule {
  const intelligenceService = createIntelligenceService({
    profileReader: options.profileReader,
    documentStorageReader: options.documentStorageReader,
    ...options.serviceOverrides
  });

  const intelligenceRouter = createIntelligenceRouter({
    intelligenceService,
    resolveAuthenticatedUser: options.resolveAuthenticatedUser,
    auditRecorder: options.auditRecorder
  });

  const documentExtractionRouter = options.extractionRepository
    ? createDocumentExtractionRouter({
        extractionRepository: options.extractionRepository,
        resolveAuthenticatedUser: options.resolveAuthenticatedUser,
        auditRecorder: options.auditRecorder
      })
    : undefined;

  return {
    intelligenceService,
    intelligenceRouter,
    documentExtractionRouter
  };
}

export * from "./intelligence.routes.js";
export * from "./extraction.routes.js";
export * from "./rate-limiter.js";
export * from "./request-context.js";
