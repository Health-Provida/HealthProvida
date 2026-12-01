/**
 * analyticsQueries.ts
 * ──────────────────────────────────────────────────────────────
 * Aggregate queries for the provider analytics dashboard.
 * Computes appointment trends, review trends, status breakdowns,
 * and busiest time-slots from existing tables.
 * ──────────────────────────────────────────────────────────────
 */
import { supabase } from './supabase';

export interface AnalyticsResult<T = any> {
  data: T[];
  error: any;
}

export interface AppointmentTrendPoint {
  date: string;
  total: number;
  completed: number;
  cancelled: number;
  pending: number;
  confirmed: number;
}

export interface StatusBreakdownItem {
  status: string;
  count: number;
}

export interface BusiestHourItem {
  hour: string;
  count: number;
}

export interface BusiestDayItem {
  day: string;
  count: number;
}

export interface RatingDistributionItem {
  rating: number;
  count: number;
}

export interface ReviewTrendPoint {
  month: string;
  count: number;
  totalRating: number;
  avgRating: string | null;
}

/**
 * Fetch appointment counts per day for the last N days.
 */
export async function fetchAppointmentTrend(
  clinicId: any,
  days: number = 30
): Promise<AnalyticsResult<AppointmentTrendPoint>> {
  if (!supabase || !clinicId) return { data: [], error: { message: 'Not configured' } };

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  const startStr = startDate.toISOString().split('T')[0];

  const { data, error } = await supabase
    .from('appointments')
    .select('appointment_date, status')
    .eq('clinic_id', clinicId)
    .gte('appointment_date', startStr)
    .order('appointment_date', { ascending: true });

  if (error) return { data: [], error };

  // Group by date
  const byDate: Record<string, AppointmentTrendPoint> = {};
  for (let d = new Date(startDate); d <= new Date(); d.setDate(d.getDate() + 1)) {
    const key = d.toISOString().split('T')[0];
    byDate[key] = { date: key, total: 0, completed: 0, cancelled: 0, pending: 0, confirmed: 0 };
  }

  (data || []).forEach((row: any) => {
    const key = row.appointment_date;
    if (!byDate[key]) byDate[key] = { date: key, total: 0, completed: 0, cancelled: 0, pending: 0, confirmed: 0 };
    byDate[key].total += 1;
    if (row.status === 'completed') byDate[key].completed += 1;
    else if (row.status === 'cancelled') byDate[key].cancelled += 1;
    else if (row.status === 'pending') byDate[key].pending += 1;
    else if (row.status === 'confirmed') byDate[key].confirmed += 1;
  });

  return { data: Object.values(byDate), error: null };
}

/**
 * Fetch appointment status breakdown.
 */
export async function fetchStatusBreakdown(clinicId: any): Promise<AnalyticsResult<StatusBreakdownItem>> {
  if (!supabase || !clinicId) return { data: [], error: { message: 'Not configured' } };

  const { data, error } = await supabase
    .from('appointments')
    .select('status')
    .eq('clinic_id', clinicId);

  if (error) return { data: [], error };

  const counts: Record<string, number> = {};
  (data || []).forEach((row: any) => {
    counts[row.status] = (counts[row.status] || 0) + 1;
  });

  const result = Object.entries(counts).map(([status, count]) => ({ status, count }));
  return { data: result, error: null };
}

/**
 * Fetch busiest hours (appointment_time distribution).
 */
export async function fetchBusiestHours(clinicId: any): Promise<AnalyticsResult<BusiestHourItem>> {
  if (!supabase || !clinicId) return { data: [], error: { message: 'Not configured' } };

  const { data, error } = await supabase
    .from('appointments')
    .select('appointment_time')
    .eq('clinic_id', clinicId)
    .in('status', ['completed', 'confirmed', 'pending']);

  if (error) return { data: [], error };

  const hourCounts: Record<string, number> = {};
  (data || []).forEach((row: any) => {
    if (row.appointment_time) {
      const hour = parseInt(row.appointment_time.split(':')[0], 10);
      const label = `${hour.toString().padStart(2, '0')}:00`;
      hourCounts[label] = (hourCounts[label] || 0) + 1;
    }
  });

  const result = Object.entries(hourCounts)
    .map(([hour, count]) => ({ hour, count }))
    .sort((a, b) => a.hour.localeCompare(b.hour));

  return { data: result, error: null };
}

/**
 * Fetch busiest days of the week.
 */
export async function fetchBusiestDays(clinicId: any): Promise<AnalyticsResult<BusiestDayItem>> {
  if (!supabase || !clinicId) return { data: [], error: { message: 'Not configured' } };

  const { data, error } = await supabase
    .from('appointments')
    .select('appointment_date')
    .eq('clinic_id', clinicId)
    .in('status', ['completed', 'confirmed', 'pending']);

  if (error) return { data: [], error };

  const dayOrder = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayCounts: Record<string, number> = {};
  dayOrder.forEach((d) => { dayCounts[d] = 0; });

  (data || []).forEach((row: any) => {
    if (row.appointment_date) {
      const dayName = new Date(row.appointment_date).toLocaleDateString('en-US', { weekday: 'long' });
      dayCounts[dayName] = (dayCounts[dayName] || 0) + 1;
    }
  });

  return { data: dayOrder.map((day) => ({ day: day.slice(0, 3), count: dayCounts[day] })), error: null };
}

/**
 * Fetch rating distribution (how many 1★, 2★, ... 5★).
 */
export async function fetchRatingDistribution(clinicId: any): Promise<AnalyticsResult<RatingDistributionItem>> {
  if (!supabase || !clinicId) return { data: [], error: { message: 'Not configured' } };

  const { data, error } = await supabase
    .from('reviews')
    .select('rating')
    .eq('clinic_id', clinicId);

  if (error) return { data: [], error };

  const dist: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  (data || []).forEach((row: any) => {
    if (row.rating >= 1 && row.rating <= 5) dist[row.rating] += 1;
  });

  return {
    data: [5, 4, 3, 2, 1].map((r) => ({ rating: r, count: dist[r] })),
    error: null,
  };
}

/**
 * Fetch monthly review counts for the last N months.
 */
export async function fetchReviewTrend(
  clinicId: any,
  months: number = 6
): Promise<AnalyticsResult<ReviewTrendPoint>> {
  if (!supabase || !clinicId) return { data: [], error: { message: 'Not configured' } };

  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - months);

  const { data, error } = await supabase
    .from('reviews')
    .select('created_at, rating')
    .eq('clinic_id', clinicId)
    .gte('created_at', startDate.toISOString())
    .order('created_at', { ascending: true });

  if (error) return { data: [], error };

  // Group by month
  const byMonth: Record<string, { month: string; count: number; totalRating: number }> = {};
  for (let i = 0; i < months; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() - (months - 1 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    byMonth[key] = { month: label, count: 0, totalRating: 0 };
  }

  (data || []).forEach((row: any) => {
    const d = new Date(row.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (byMonth[key]) {
      byMonth[key].count += 1;
      byMonth[key].totalRating += row.rating || 0;
    }
  });

  return {
    data: Object.values(byMonth).map((m) => ({
      ...m,
      avgRating: m.count > 0 ? (m.totalRating / m.count).toFixed(1) : null,
    })),
    error: null,
  };
}
