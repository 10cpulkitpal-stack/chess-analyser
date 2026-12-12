import type { AnalysisResult } from './engine';

export interface HistoryItem {
  id: number;
  kind: 'pgn' | 'fen';
  input_text: string;
  depth: number;
  result?: AnalysisResult;
  created_at: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const payload = await response.json() as { detail?: string };
      if (payload.detail) message = payload.detail;
    } catch {
      // Fall back to the status message for non-JSON errors.
    }
    throw new Error(message);
  }
  return await response.json() as T;
}

export function loadAnalysisHistory(): Promise<HistoryItem[]> {
  return request<HistoryItem[]>('/api/history');
}

export function loadAnalysis(id: number): Promise<HistoryItem & { result: AnalysisResult }> {
  return request<HistoryItem & { result: AnalysisResult }>(`/api/history/${id}`);
}

export async function deleteAnalysis(id: number): Promise<void> {
  await request<{ deleted: boolean }>(`/api/history/${id}`, { method: 'DELETE' });
}
