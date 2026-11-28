export type UserRole = "user" | "admin";

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone_number?: string;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type DocumentCategory =
  | "identity"
  | "education"
  | "income"
  | "address"
  | "certificate"
  | "other";

export type ProcessingStatus = "pending" | "processing" | "completed" | "failed";

export interface DocumentItem {
  id: string;
  user_id: string;
  original_filename: string;
  file_type: string;
  file_size: number;
  category: DocumentCategory;
  storage_path: string;
  status: ProcessingStatus;
  quality_score?: number;
  quality_notes?: string;
  created_at: string;
  updated_at: string;
}

export interface ExtractedFact {
  id: string;
  document_id: string;
  user_id: string;
  field_name: string;
  field_label: string;
  field_value: string;
  confidence_score: number;
  is_verified: boolean;
  is_edited: boolean;
  source_page?: number;
  created_at: string;
  updated_at: string;
}

export type ApplicationStatus = "draft" | "in_progress" | "review_pending" | "submitted" | "approved" | "rejected";

export interface ApplicationItem {
  id: string;
  user_id: string;
  title: string;
  category: string;
  portal_name?: string;
  description?: string;
  status: ApplicationStatus;
  completion_percentage: number;
  deadline?: string;
  submitted_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface ApplicationField {
  id: string;
  application_id: string;
  field_key: string;
  field_label: string;
  field_type: "text" | "number" | "date" | "select" | "file";
  is_required: boolean;
  suggested_value?: string;
  final_value?: string;
  confidence_score?: number;
  source_document_id?: string;
  source_fact_id?: string;
  is_approved: boolean;
  has_conflict: boolean;
  conflict_details?: string;
}
