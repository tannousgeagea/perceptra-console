import { apiFetch } from "@/services/apiClient";
// hooks/useProjectImages.ts

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authStorage } from "@/services/authService";
import { AUTH_STORAGE_KEYS } from "@/types/auth";
import { useCurrentOrganization } from "@/hooks/useAuthHelpers";
import { toast } from "sonner";
import { invalidateJobImages } from "@/hooks/useJobImages";

// ============================================
// TYPES
// ============================================

export interface ReviewImagePayload {
  approved: boolean;
  feedback?: string;
}

export interface MarkNullPayload {
  is_null: boolean;
  reason?: string;
}

export interface ReviewImageResponse {
  message: string;
  project_image_id: string;
  status: string;
  reviewed: boolean;
  reviewed_by?: string;
  reviewed_at?: string;
}

export interface MarkNullResponse {
  message: string;
  project_image_id: string;
  marked_as_null: boolean;
  status: string;
  is_active: boolean;
  metadata?: any;
}

export interface FinalizeImageResponse {
  message: string;
  project_image_id: string;
  status: string;
  finalized: boolean;
}

export interface BatchFinalizeResponse {
  message: string;
  finalized_count: number;
  invalid_ids: number[];
  total_requested: number;
}

export interface SplitDatasetRequest {
  train_ratio: number;
  val_ratio: number;
  test_ratio: number;
}

export interface SplitDatasetResponse {
  message: string;
  train_count: number;
  val_count: number;
  test_count: number;
  total_split: number;
  already_split: number;
}

// ============================================
// API FUNCTIONS
// ============================================

export const reviewProjectImage = async (
  organizationId: string,
  projectId: string,
  projectImageId: number,
  payload: ReviewImagePayload
): Promise<ReviewImageResponse> => {
  const token = authStorage.get(AUTH_STORAGE_KEYS.ACCESS_TOKEN);

  if (!token) throw new Error("No authentication token found");

  const response = await apiFetch(
    `/api/v1/projects/${projectId}/images/${projectImageId}/review`,
    {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to review image' }));
    throw new Error(error.detail);
  }

  return response.json();
};

export const markImageAsNull = async (
  organizationId: string,
  projectId: string,
  projectImageId: number,
  payload: MarkNullPayload
): Promise<MarkNullResponse> => {
  const token = authStorage.get(AUTH_STORAGE_KEYS.ACCESS_TOKEN);

  if (!token) throw new Error("No authentication token found");

  const response = await apiFetch(
    `/api/v1/projects/${projectId}/images/${projectImageId}/mark-null`,
    {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to mark image' }));
    throw new Error(error.detail);
  }

  return response.json();
};

export const finalizeImage = async (
  organizationId: string,
  projectId: string,
  projectImageId: number
): Promise<FinalizeImageResponse> => {
  const token = authStorage.get(AUTH_STORAGE_KEYS.ACCESS_TOKEN);

  if (!token) throw new Error("No authentication token found");

  const response = await apiFetch(
    `/api/v1/projects/${projectId}/images/${projectImageId}/finalize`,
    {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId,
      },
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to finalize image' }));
    throw new Error(error.detail);
  }

  return response.json();
};

export const deleteProjectImage = async (
  organizationId: string,
  projectId: string,
  projectImageId: number,
  hardDelete: boolean = false
): Promise<void> => {
  const token = authStorage.get(AUTH_STORAGE_KEYS.ACCESS_TOKEN);

  if (!token) throw new Error("No authentication token found");

  const url = `/api/v1/projects/${projectId}/images/${projectImageId}${
    hardDelete ? '?hard_delete=true' : ''
  }`;

  const response = await apiFetch(url, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
      'X-Organization-ID': organizationId,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to delete image' }));
    throw new Error(error.detail);
  }
};

export const batchFinalizeImages = async (
  organizationId: string,
  projectId: string,
  projectImageIds: number[]
): Promise<BatchFinalizeResponse> => {
  const token = authStorage.get(AUTH_STORAGE_KEYS.ACCESS_TOKEN);

  if (!token) throw new Error("No authentication token found");

  const response = await apiFetch(
    `/api/v1/projects/${projectId}/images/batch-finalize`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(projectImageIds),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to batch finalize' }));
    throw new Error(error.detail);
  }

  return response.json();
};

// ============================================
// HOOKS
// ============================================

export const useReviewProjectImage = (projectId: string, options?: {
  onSuccess?: (data: ReviewImageResponse) => void;
  showToast?: boolean;
}) => {
  const queryClient = useQueryClient();
  const { currentOrganization } = useCurrentOrganization();
  const { onSuccess, showToast = true } = options || {};

  return useMutation({
    mutationFn: ({ projectImageId, payload }: { 
      projectImageId: number; 
      payload: ReviewImagePayload 
    }) => {
      if (!currentOrganization) throw new Error("No organization selected");
      return reviewProjectImage(currentOrganization.id, projectId, projectImageId, payload);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      if (showToast) toast.success(data.message);
      onSuccess?.(data);
    },
    onError: (error: Error) => {
      if (showToast) toast.error(error.message);
    },
  });
};

/**
 * The annotator fixed an image a reviewer sent back: return it to review.
 * Goes through apiFetch, so the token, organization and tab id are attached.
 */
export const useResubmitProjectImage = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (projectImageId: number): Promise<ReviewImageResponse> => {
      const response = await apiFetch(
        `/api/v1/projects/${projectId}/images/${projectImageId}/resubmit`,
        { method: 'POST' }
      );
      if (!response.ok) {
        const error = await response.json().catch(() => ({ detail: 'Failed to resubmit image' }));
        throw new Error(error.detail);
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      toast.success(data.message);
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

/**
 * A reviewer accepts an image its annotator approved ('reviewed' → 'approved').
 * The job completes once every image is accepted.
 */
export const useAcceptProjectImage = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (projectImageId: number): Promise<{ message: string; status: string }> => {
      const response = await apiFetch(
        `/api/v1/projects/${projectId}/images/${projectImageId}/accept`,
        { method: 'POST' }
      );
      if (!response.ok) {
        const error = await response.json().catch(() => ({ detail: 'Failed to accept image' }));
        throw new Error(error.detail);
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export interface BulkAcceptResponse {
  message: string;
  accepted: number;
  skipped: number;
  failed: number;
}

/** Accept the given images, or every annotator-approved image of a job. */
export const useBulkAcceptProjectImages = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: { image_ids?: number[]; job_id?: number }): Promise<BulkAcceptResponse> => {
      const response = await apiFetch(`/api/v1/projects/${projectId}/images/bulk-accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({ detail: 'Failed to accept images' }));
        throw new Error(error.detail);
      }
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      toast.success(data.skipped ? `${data.message} (${data.skipped} not yet approved by the annotator)` : data.message);
    },
    onError: (error: Error) => toast.error(error.message),
  });
};

export const useMarkImageAsNull = (projectId: string, options?: {
  onSuccess?: (data: MarkNullResponse) => void;
  showToast?: boolean;
}) => {
  const queryClient = useQueryClient();
  const { currentOrganization } = useCurrentOrganization();
  const { onSuccess, showToast = true } = options || {};

  return useMutation({
    mutationFn: ({ projectImageId, payload }: { 
      projectImageId: number; 
      payload: MarkNullPayload 
    }) => {
      if (!currentOrganization) throw new Error("No organization selected");
      return markImageAsNull(currentOrganization.id, projectId, projectImageId, payload);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      queryClient.invalidateQueries({ queryKey: ['annotations', projectId] });
      // Restoring brings annotations back; the annotator must reload them.
      queryClient.invalidateQueries({ queryKey: ['projectImageDetails'] });
      if (showToast) toast.success(data.message);
      onSuccess?.(data);
    },
    onError: (error: Error) => {
      if (showToast) toast.error(error.message);
    },
  });
};

export const useFinalizeImage = (projectId: string, options?: {
  onSuccess?: (data: FinalizeImageResponse) => void;
  showToast?: boolean;
}) => {
  const queryClient = useQueryClient();
  const { currentOrganization } = useCurrentOrganization();
  const { onSuccess, showToast = true } = options || {};

  return useMutation({
    mutationFn: (projectImageId: number) => {
      if (!currentOrganization) throw new Error("No organization selected");
      return finalizeImage(currentOrganization.id, projectId, projectImageId);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      if (showToast) toast.success(data.message);
      onSuccess?.(data);
    },
    onError: (error: Error) => {
      if (showToast) toast.error(error.message);
    },
  });
};

export const useDeleteProjectImage = (projectId: string, options?: {
  onSuccess?: () => void;
  showToast?: boolean;
}) => {
  const queryClient = useQueryClient();
  const { currentOrganization } = useCurrentOrganization();
  const { onSuccess, showToast = true } = options || {};

  return useMutation({
    mutationFn: ({ projectImageId, hardDelete = false }: { 
      projectImageId: number; 
      hardDelete?: boolean 
    }) => {
      if (!currentOrganization) throw new Error("No organization selected");
      return deleteProjectImage(currentOrganization.id, projectId, projectImageId, hardDelete);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      if (showToast) toast.success('Image deleted successfully');
      onSuccess?.();
    },
    onError: (error: Error) => {
      if (showToast) toast.error(error.message);
    },
  });
};

export const useBatchFinalizeImages = (projectId: string, options?: {
  onSuccess?: (data: BatchFinalizeResponse) => void;
  showToast?: boolean;
}) => {
  const queryClient = useQueryClient();
  const { currentOrganization } = useCurrentOrganization();
  const { onSuccess, showToast = true } = options || {};

  return useMutation({
    mutationFn: (projectImageIds: number[]) => {
      if (!currentOrganization) throw new Error("No organization selected");
      return batchFinalizeImages(currentOrganization.id, projectId, projectImageIds);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      if (showToast) toast.success(data.message);
      onSuccess?.(data);
    },
    onError: (error: Error) => {
      if (showToast) toast.error(error.message);
    },
  });
};

// ==========================================================
// Split Dataset
// ==========================================================
export const splitDataset = async (
  organizationId: string,
  projectId: string,
  data: SplitDatasetRequest
): Promise<SplitDatasetResponse> => {
  const token = authStorage.get(AUTH_STORAGE_KEYS.ACCESS_TOKEN);

  if (!token) throw new Error("No authentication token found");

  const response = await apiFetch(
    `/api/v1/projects/${projectId}/images/split`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to split dataset' }));
    throw new Error(error.detail);
  }

  return response.json();
};

export const useSplitDataset = (projectId: string, options?: {
  onSuccess?: (data: SplitDatasetResponse) => void;
  showToast?: boolean;
}) => {
  const queryClient = useQueryClient();
  const { currentOrganization } = useCurrentOrganization();
  const { onSuccess, showToast = true } = options || {};

  return useMutation({
    mutationFn: (data: SplitDatasetRequest) => {
      if (!currentOrganization) throw new Error("No organization selected");
      return splitDataset(currentOrganization.id, projectId, data);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['projectImages', projectId] });
      invalidateJobImages(queryClient);
      if (showToast) toast.success(data.message);
      onSuccess?.(data);
    },
    onError: (error: Error) => {
      if (showToast) toast.error(error.message);
    },
  });
};