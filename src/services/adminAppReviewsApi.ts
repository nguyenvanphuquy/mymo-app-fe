import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../config/apiConfig';
import { rejectIfUnauthorized } from './sessionGuard';
import type { AppReviewSummary } from './appReviewApi';

export async function fetchAdminAppReviews(): Promise<AppReviewSummary> {
  const token = await AsyncStorage.getItem('mymo.accessToken');
  const response = await fetch(`${API_URL}/admin/app-reviews`, {
    headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    rejectIfUnauthorized(response.status);
    throw new Error(result?.message || `Request failed (${response.status})`);
  }
  return result.data as AppReviewSummary;
}
