import { api } from './client';
import type {
  AuditTimelineEntry,
  CompletionReadiness,
  GasType,
  Job,
  JobChecklist,
  JobStatus,
  SignatureDetail,
} from '../types/entities';

export interface ListJobsParams {
  search?: string;
  status?: JobStatus;
  branchId?: number;
  technicianId?: number;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface ListJobsResult {
  jobs: Job[];
  total: number;
  page: number;
  limit: number;
}

export async function fetchJobs(params: ListJobsParams): Promise<ListJobsResult> {
  const { data } = await api.get('/jobs', { params });
  return data;
}

export async function fetchJob(id: number): Promise<Job> {
  const { data } = await api.get(`/jobs/${id}`);
  return data.job;
}

export async function createJob(customerId: number, vehicleId: number): Promise<Job> {
  const { data } = await api.post('/jobs', { customerId, vehicleId });
  return data.job;
}

export async function startJob(id: number): Promise<Job> {
  const { data } = await api.post(`/jobs/${id}/start`);
  return data.job;
}

export async function cancelJob(id: number, reason: string): Promise<Job> {
  const { data } = await api.post(`/jobs/${id}/cancel`, { reason });
  return data.job;
}

export interface InstallationInput {
  gasType?: GasType | null;
  kit?: string | null;
  ecu?: string | null;
  cylinder?: string | null;
  note?: string | null;
}

export async function updateInstallation(id: number, input: InstallationInput): Promise<Job> {
  const { data } = await api.patch(`/jobs/${id}/installation`, input);
  return data.job;
}

// --- Job checklist ---

export async function fetchJobChecklist(jobId: number): Promise<JobChecklist | null> {
  const { data } = await api.get(`/jobs/${jobId}/checklist`);
  return data.checklist;
}

export async function assignChecklist(jobId: number, templateId: number): Promise<JobChecklist> {
  const { data } = await api.post(`/jobs/${jobId}/checklist`, { templateId });
  return data.checklist;
}

export interface CompleteStepInput {
  note?: string | null;
  /** NUMBER/BOOLEAN answers use value (BOOLEAN: 1 yes, 0 no); SELECT/TEXT use valueText. */
  measurements: { measurementId: number; value?: number | null; valueText?: string | null }[];
}

export async function completeStep(jobId: number, stepId: number, input: CompleteStepInput): Promise<JobChecklist> {
  const { data } = await api.post(`/jobs/${jobId}/checklist/steps/${stepId}/complete`, input);
  return data.checklist;
}

// --- STOP approval (§17–18) ---

export interface PendingStop {
  jobId: number;
  jobStepId: number;
  stepName: string;
  stepOrder: number;
  vehicle: { make: string | null; model: string | null; plateNumber: string | null };
  submittedByName: string;
  submittedAt: string;
  attempt: number;
  measurements: { name: string; unit: string; kind: string; value: number | null; valueText: string | null; withinRange: boolean | null }[];
  photoIds: number[];
}

/** The Master's approval inbox: STOPs this user may decide now, oldest first. */
export async function fetchPendingStops(): Promise<{ stops: PendingStop[]; total: number }> {
  const { data } = await api.get('/stops/pending');
  return data;
}

export async function approveStop(jobId: number): Promise<JobChecklist> {
  const { data } = await api.post(`/jobs/${jobId}/stop/approve`);
  return data.checklist;
}

export async function rejectStop(jobId: number, reason: string): Promise<JobChecklist> {
  const { data } = await api.post(`/jobs/${jobId}/stop/reject`, { reason });
  return data.checklist;
}

/** §3 correction: rejected STOP → rework (job back to IN_PROGRESS, step re-opens). */
export async function reworkStop(jobId: number): Promise<JobChecklist> {
  const { data } = await api.post(`/jobs/${jobId}/stop/rework`);
  return data.checklist;
}

// --- Photo evidence (§19) ---

export async function uploadStepPhoto(jobId: number, stepId: number, file: File, slotId?: number | null): Promise<void> {
  const form = new FormData();
  // Text fields before the file so the server sees them when the file arrives.
  if (slotId != null) form.append('slotId', String(slotId));
  form.append('photo', file);
  await api.post(`/jobs/${jobId}/checklist/steps/${stepId}/photos`, form);
}

export function stepPhotoUrl(jobId: number, stepId: number, photoId: number): string {
  return `${api.defaults.baseURL}/jobs/${jobId}/checklist/steps/${stepId}/photos/${photoId}/file`;
}

// --- Phase 11C: job-level photo evidence (completed-job review) ---

export type EvidenceRole = 'COMPLETED_CYCLE' | 'CURRENT' | 'SUPERSEDED_ATTEMPT' | 'HISTORICAL_UNCLASSIFIED' | 'PENDING' | 'FAILED' | 'UNVERIFIED';
export type EvidenceStatus = 'READY' | 'PENDING' | 'UNVERIFIED' | 'FAILED';

export interface JobPhoto {
  id: number;
  jobStepId: number;
  stepId: number;
  stepName: string;
  stepOrder: number;
  isStop: boolean;
  requiredPhotos: number;
  attempt: number;
  status: EvidenceStatus;
  failureReason: string | null;
  uploadedById: number;
  uploadedByName: string;
  createdAt: string;
  readyAt: string | null;
  sizeBytes: number;
  mimeType: string;
  cycle: number | null;
  cycles: number[];
  snapshotEvidence: boolean;
  role: EvidenceRole;
  downloadable: boolean;
}

export interface JobPhotosResult {
  job: { id: number; status: JobStatus; cycle: number; assignedTechnicianId: number | null; assignmentStatus: string | null };
  cycles: { cycle: number; provenance: string; createdAt: string }[];
  photos: JobPhoto[];
  total: number;
  page: number;
  limit: number;
}

export async function fetchJobPhotos(jobId: number, params: { cycle?: number; jobStepId?: number; page?: number; limit?: number } = {}): Promise<JobPhotosResult> {
  const { data } = await api.get(`/jobs/${jobId}/photos`, { params });
  return data;
}

// --- Phase 11C: responsible technicians for the completed-job list filter ---

export interface TechnicianOption { id: number; name: string }

export async function fetchTechnicians(params: { search?: string; id?: number; limit?: number } = {}): Promise<{ items: TechnicianOption[]; total: number }> {
  const { data } = await api.get('/jobs/technicians', { params });
  return data;
}

// --- Completion flow (§22–23) ---

export interface CompletionInfo {
  readiness: CompletionReadiness;
  signature: SignatureDetail | null;
  jobStatus: JobStatus;
}

export async function fetchCompletion(jobId: number): Promise<CompletionInfo> {
  const { data } = await api.get(`/jobs/${jobId}/completion`);
  return data;
}

/**
 * Phase 10D §23: the customer signs the server-built summary. The digest the UI
 * displayed is submitted so the server can reject a signature over a stale
 * summary (SIGNATURE_STALE / SUMMARY_STALE). The server recomputes the
 * authoritative digest; this value is never trusted, only compared.
 */
export interface SignatureSaved {
  signature: SignatureDetail;
  /** Set when the signature also closed the job (it is the job's last act). */
  closedAs: 'COMPLETED' | 'QUALITY_REVIEW' | null;
}

export async function uploadSignature(jobId: number, blob: Blob, summaryDigest?: string): Promise<SignatureSaved> {
  const form = new FormData();
  form.append('signature', blob, 'signature.png');
  if (summaryDigest) form.append('summaryDigest', summaryDigest);
  // The signature is the last act of a job: the server closes it right away
  // when every condition holds (and the saver performs the job).
  form.append('closeAfter', 'true');
  const { data } = await api.post(`/jobs/${jobId}/signature`, form);
  return { signature: data.signature, closedAs: data.closedAs ?? null };
}

export function signatureUrl(jobId: number): string {
  return `${api.defaults.baseURL}/jobs/${jobId}/signature/file`;
}

export async function completeJob(jobId: number): Promise<Job> {
  const { data } = await api.post(`/jobs/${jobId}/complete`);
  return data.job;
}

// --- Quality Control + reopen (§24–26) ---

export async function reopenJob(jobId: number, reason: string): Promise<Job> {
  const { data } = await api.post(`/jobs/${jobId}/reopen`, { reason });
  return data.job;
}

export async function confirmQuality(jobId: number): Promise<Job> {
  const { data } = await api.post(`/jobs/${jobId}/quality/confirm`);
  return data.job;
}

export async function fetchQualityTimeline(jobId: number): Promise<AuditTimelineEntry[]> {
  const { data } = await api.get(`/jobs/${jobId}/quality`);
  return data.timeline;
}

/** Reopen a done step for editing (job IN_PROGRESS; same attempt, values/photos stay). */
export async function editStep(jobId: number, stepId: number): Promise<JobChecklist> {
  const { data } = await api.post(`/jobs/${jobId}/checklist/steps/${stepId}/edit`);
  return data.checklist;
}

/** Remove a photo of a step still being worked on; the stored file is deleted. */
export async function removeStepPhoto(jobId: number, stepId: number, photoId: number): Promise<void> {
  await api.delete(`/jobs/${jobId}/checklist/steps/${stepId}/photos/${photoId}`);
}

export async function redoStep(jobId: number, stepId: number): Promise<JobChecklist> {
  const { data } = await api.post(`/jobs/${jobId}/checklist/steps/${stepId}/redo`);
  return data.checklist;
}
