let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.auth !== false && memoryAuthToken) {
    headers['Authorization'] = `Bearer ${memoryAuthToken}`;
  }

  const res = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
      payload?: Record<string, unknown>;
    };
    err.status = res.status;
    err.code = data.error;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export function formatNgn(amount: number): string {
  return `₦${Math.round(amount || 0).toLocaleString('en-NG')}`;
}

export function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function readFileAsBase64(file: File): Promise<{
  base64Data: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  return new Promise((resolve, reject) => {
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('File exceeds the 2 MB maximum size limit.'));
      return;
    }
    const allowed = ['application/pdf', 'image/png', 'image/jpeg'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Only PDF, PNG, or JPEG files are allowed.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        base64Data: String(reader.result || ''),
        originalName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export function readPassportPhotoAsBase64(file: File): Promise<{
  base64Data: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  return new Promise((resolve, reject) => {
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('Passport photograph exceeds the 2 MB maximum size limit.'));
      return;
    }
    const allowed = ['image/png', 'image/jpeg'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Passport photograph must be a PNG or JPEG image.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        base64Data: String(reader.result || ''),
        originalName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => reject(new Error('Could not read the selected passport photograph.'));
    reader.readAsDataURL(file);
  });
}

export function humanizeStatus(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}
