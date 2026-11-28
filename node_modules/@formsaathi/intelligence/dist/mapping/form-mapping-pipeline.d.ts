import type { ApprovedProfileValue, DocumentFieldRecord } from "@formsaathi/contracts";
import type { IntelligenceConfig } from "../config.js";
import { type IntelligenceLogger } from "../logging/pii-safe-logger.js";
import type { IntelligenceAiProvider } from "../providers/ai-provider.js";
import type { FormFieldCandidate, FormMappingResult, FormPageContext } from "@formsaathi/contracts";
export declare function runFormMappingPipeline(params: {
    requestId: string;
    userId: string;
    page?: FormPageContext;
    fields: FormFieldCandidate[];
    approvedValues: ApprovedProfileValue[];
    aiProvider: IntelligenceAiProvider;
    config: IntelligenceConfig;
    logger?: IntelligenceLogger;
}): Promise<FormMappingResult>;
export declare function describeFieldConflict(existing: DocumentFieldRecord, profileValue: ApprovedProfileValue): DocumentFieldRecord;
//# sourceMappingURL=form-mapping-pipeline.d.ts.map