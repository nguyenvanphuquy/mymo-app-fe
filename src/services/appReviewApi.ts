import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../config/apiConfig';
import { rejectIfUnauthorized } from './sessionGuard';

export interface AppReview { appReviewId: string; userId: string; displayName: string; rating: number; tags: string[]; content: string | null; imageUrl: string | null; createdAt: string; updatedAt: string | null }
export interface AppReviewSummary { averageRating: number; totalCount: number; distribution: Record<string, number>; myReview: AppReview | null; reviews: AppReview[] }
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = await AsyncStorage.getItem('mymo.accessToken');
  const response = await fetch(`${API_URL}/app-reviews${path}`, {
    method, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    rejectIfUnauthorized(response.status);
    throw new Error(result?.message || `Request failed (${response.status})`);
  }
  return result.data as T;
}
export const getAppReviewSummary = () => request<AppReviewSummary>('/summary');
export const saveAppReview = (rating: number, tags: string[], content: string, imageUrl: string | null) => request<AppReview>('/me', 'PUT', { rating, tags, content, imageUrl });
export const deleteAppReview = () => request<boolean>('/me', 'DELETE');
