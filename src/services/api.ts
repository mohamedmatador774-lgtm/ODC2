import type { AuthUser, CostEstimateBreakdown, EgyptianManufacturer, OrderItem, Project, Quotation } from '../types';

const TOKEN_STORAGE_KEY = 'masna3ak_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data as T;
}

export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  signup: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'customer' | 'manufacturer';
    phone?: string;
    companyName?: string;
    governorate?: string;
    city?: string;
    categories?: string[];
  }) =>
    apiRequest<{ token: string; user: AuthUser }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => apiRequest<{ user: AuthUser }>('/auth/me'),

  forgotPassword: (email: string) =>
    apiRequest<{ message: string; isSimulated: boolean }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
};

export interface CopilotSuggestedAction {
  type?: 'update_estimate' | 'demo_quote';
  labelEn: string;
  labelAr: string;
  material?: string;
  quantity?: number;
  manufacturerName?: string;
  summaryText?: string;
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export const platformApi = {
  health: () => apiRequest<{ status: string; database: string; manufacturersCount: number; aiConfigured: boolean }>('/health'),
  getManufacturers: () => apiRequest<{ manufacturers: EgyptianManufacturer[] }>('/manufacturers'),
  getPendingManufacturers: () =>
    apiRequest<{ manufacturers: EgyptianManufacturer[] }>('/admin/manufacturers/pending'),
  updateManufacturerStatus: (id: string, approvalStatus: 'pending' | 'approved' | 'rejected') =>
    apiRequest<{ manufacturer: EgyptianManufacturer }>(
      `/manufacturers/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ approvalStatus }),
      }
    ),
  matchManufacturers: (payload: {
    category: string;
    material: string;
    fileFormat: string;
    quantity: number;
    estimatedUnitPriceEgp: number;
    userCoords?: { lat: number; lng: number } | null;
    userGovernorate?: string;
  }) =>
    apiRequest<{ manufacturers: EgyptianManufacturer[] }>('/manufacturers/match', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getManufacturerDetails: (id: string) =>
    apiRequest<{
      manufacturer: EgyptianManufacturer;
      reviews: Array<{ id: string; rating: number; comment: string; created_at: string; customer_name: string }>;
    }>(`/manufacturers/${encodeURIComponent(id)}`),
  getMyManufacturerProfile: () =>
    apiRequest<{ manufacturer: EgyptianManufacturer }>('/manufacturer/me'),
  updateManufacturerProfile: (payload: Record<string, unknown>) =>
    apiRequest<{ manufacturer: EgyptianManufacturer }>('/manufacturer/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateManufacturerCapabilities: (
    payload: {
      categories: string[];
      supportedFormats: string[];
      machines: Array<{ name: string; specs: string }>;
      supportedMaterials: string[];
    },
    manufacturerId?: string
  ) =>
    apiRequest<{ manufacturer: EgyptianManufacturer }>(
      `/manufacturers/${encodeURIComponent(manufacturerId || 'me')}/capabilities`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),
  createQuotationRequests: (payload: {
    projectId: string;
    manufacturerIds: string[];
    customerNotes?: string;
  }) =>
    apiRequest<{ quotations: Quotation[] }>('/quotations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  respondToQuotation: (
    quoteId: string,
    payload: {
      action: 'submit' | 'reject';
      unitPriceEgp?: number;
      durationDays?: number;
      material?: string;
      finishing?: string;
      additionalFeesEgp?: number;
      validUntil?: string;
      manufacturerNotes?: string;
    }
  ) =>
    apiRequest<{ quotation?: Quotation; status?: string }>(`/quotations/${encodeURIComponent(quoteId)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOrderStatusApi: (
    orderId: string,
    status: string,
    details?: { shippingPartner?: string; trackingCode?: string; note?: string }
  ) =>
    apiRequest<{
      id: string;
      status: string;
      statusUpdatedAt?: string;
      shippingPartner?: string;
      trackingCode?: string;
      shippedAt?: string;
      stageHistory?: Record<string, string>;
      shipmentUpdates?: OrderItem['shipmentUpdates'];
    }>(`/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...details }),
    }),
  getProjects: () => apiRequest<{ projects: Project[] }>('/projects'),
  getQuotations: () => apiRequest<{ quotations: Quotation[] }>('/quotations'),
  getOrders: () => apiRequest<{ orders: OrderItem[] }>('/orders'),

  uploadProjectWithProgress: (formData: FormData, onProgress: (pct: number) => void): Promise<{ project: Project }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/projects/upload');
      const token = getStoredToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed as { project: Project });
          } else {
            reject(new Error(parsed.error || `Upload failed with status ${xhr.status}`));
          }
        } catch {
          reject(new Error('Invalid server response during upload.'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during file upload.'));
      xhr.send(formData);
    });
  },

  recalculateEstimate: (projectId: string, payload: { material?: string; quantity?: number }) =>
    apiRequest<{ material: string; quantity: number; costEstimate: CostEstimateBreakdown }>(
      `/projects/${encodeURIComponent(projectId)}/estimate`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  fetchProjectFileBuffer: async (projectId: string): Promise<{ buffer: ArrayBuffer; contentType: string }> => {
    const token = getStoredToken();
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('Could not load binary file stream.');
    }
    const contentType = res.headers.get('Content-Type') || 'application/octet-stream';
    const buffer = await res.arrayBuffer();
    return { buffer, contentType };
  },
};

export const aiApi = {
  chat: (projectId: string, message: string, language: 'en' | 'ar', history: ChatHistoryTurn[] = []) =>
    apiRequest<{
      engineMode: 'gemini-ai' | 'deterministic-fallback';
      branch: 'ask' | 'answer' | 'act' | 'hand-off' | 'guardrail';
      reply: string;
      suggestedAction?: CopilotSuggestedAction | null;
    }>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ projectId, message, language, history }),
    }),
};
