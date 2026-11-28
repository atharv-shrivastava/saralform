import crypto from "node:crypto";
import type {
  DocumentStorageReader,
  ExtractDocumentInput,
  ExtractionResult,
  FormMappingResult,
  IntelligenceService,
  MapFormFieldsInput,
  ProfileReader
} from "@formsaathi/contracts";
import { loadIntelligenceConfig, type IntelligenceConfig } from "./config.js";
import { runDocumentExtractionPipeline } from "./extraction/document-extraction-pipeline.js";
import { defaultPiiSafeLogger, type IntelligenceLogger } from "./logging/pii-safe-logger.js";
import { runFormMappingPipeline } from "./mapping/form-mapping-pipeline.js";
import type { DocumentByteFetcher } from "./parsers/document-fetcher.js";
import type { IntelligenceAiProvider, ProviderHealthStatus } from "./providers/ai-provider.js";
import { GeminiProviderAdapter } from "./providers/gemini-provider.js";

export interface CreateIntelligenceServiceDeps {
  profileReader: ProfileReader;
  documentStorageReader?: DocumentStorageReader;
  aiProvider?: IntelligenceAiProvider;
  byteFetcher?: DocumentByteFetcher;
  logger?: IntelligenceLogger;
  config?: Partial<IntelligenceConfig>;
}

export class FormSaathiIntelligenceService implements IntelligenceService {
  private readonly profileReader: ProfileReader;
  private readonly aiProvider: IntelligenceAiProvider;
  private readonly byteFetcher?: DocumentByteFetcher;
  private readonly logger: IntelligenceLogger;
  private readonly config: IntelligenceConfig;

  constructor(deps: CreateIntelligenceServiceDeps) {
    this.config = loadIntelligenceConfig(deps.config);
    this.logger = deps.logger ?? defaultPiiSafeLogger;
    this.profileReader = deps.profileReader;
    this.aiProvider = deps.aiProvider ?? new GeminiProviderAdapter(this.config, this.logger);
    this.byteFetcher = deps.byteFetcher;
  }

  public async extractDocument(
    input: ExtractDocumentInput,
    requestId: string = `req_${crypto.randomUUID()}`
  ): Promise<ExtractionResult> {
    return runDocumentExtractionPipeline({
      requestId,
      userId: input.userId,
      documentId: input.documentId,
      mimeType: input.mimeType,
      privateReadUrl: input.privateReadUrl,
      aiProvider: this.aiProvider,
      profileReader: this.profileReader,
      byteFetcher: this.byteFetcher,
      config: this.config,
      logger: this.logger
    });
  }

  public async mapFormFields(
    input: MapFormFieldsInput,
    requestId: string = `req_${crypto.randomUUID()}`
  ): Promise<FormMappingResult> {
    const approvedValues = await this.profileReader.getApprovedValues(input.userId);
    return runFormMappingPipeline({
      requestId,
      userId: input.userId,
      page: input.page,
      fields: input.fields,
      approvedValues,
      aiProvider: this.aiProvider,
      config: this.config,
      logger: this.logger
    });
  }

  public async healthCheck(): Promise<ProviderHealthStatus> {
    return this.aiProvider.healthCheck();
  }

  public getConfig(): Readonly<IntelligenceConfig> {
    return this.config;
  }
}

export function createIntelligenceService(
  deps: CreateIntelligenceServiceDeps
): FormSaathiIntelligenceService {
  return new FormSaathiIntelligenceService(deps);
}
