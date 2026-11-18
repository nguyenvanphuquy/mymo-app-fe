import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Shadows } from '../../constants/colors';
import { useI18n } from '../../i18n';
import type { AdminDashboardData, AdminRevenueTrendPoint } from '../../services/adminDashboardApi';
import type { AdminReportItem, ReportStatus } from '../../services/adminReportsApi';
import type { AdminAuditLogItem, AdminAuditLogSummary } from '../../services/adminAuditLogApi';
import type { AdminPlaceItem } from '../../services/adminPlacesApi';
import type { AdminBusinessItem } from '../../services/adminBusinessesApi';

function formatVnd(amount: number, lang: string): string {
  return `${Math.round(amount).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} ₫`;
}

function formatCompactVnd(amount: number, lang: string): string {
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `${m.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 1 })}M`;
  }
  if (amount >= 1_000) {
    const k = amount / 1_000;
    return `${k.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 0 })}K`;
  }
  return Math.round(amount).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
}

function shortDayLabel(isoDate: string, lang: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate.slice(5);
  return d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: '2-digit', month: '2-digit' });
}

function formatDateTime(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export type AdminOverviewTab =
  | 'partners'
  | 'reports'
  | 'payments'
  | 'audit'
  | 'users';

type Props = {
  data: AdminDashboardData;
  reports?: AdminReportItem[];
  auditLogs?: AdminAuditLogItem[];
  auditSummary?: AdminAuditLogSummary | null;
  pendingPlaces?: AdminPlaceItem[];
  pendingBusinesses?: AdminBusinessItem[];
  onOpenTab?: (tab: AdminOverviewTab) => void;
};

type Slice = { key: string; label: string; value: number; color: string; pct: number };

const ROLE_COLORS = {
  customers: '#7C6CF0',
  owners: Colors.primary,
  admins: '#F59E0B',
};

const STATUS_COLORS: Record<ReportStatus, string> = {
  Pending: '#F59E0B',
  Reviewed: '#6366F1',
  Resolved: Colors.activeGreen,
  Dismissed: '#94A3B8',
};

export default function AdminLiveOverview({
  data,
  reports = [],
  auditLogs = [],
  auditSummary = null,
  pendingPlaces = [],
  pendingBusinesses = [],
  onOpenTab,
}: Props) {
  const { t, lang } = useI18n();
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const { users, queues, payments, revenueTrend } = data;
  const [tipDay, setTipDay] = useState<string | null>(null);

  const roleSlices = useMemo(() => toSlices([
    { key: 'customers', label: t('admin.overviewRoleCustomers'), value: users.customers, color: ROLE_COLORS.customers },
    { key: 'owners', label: t('admin.overviewRoleOwners'), value: users.businessOwners, color: ROLE_COLORS.owners },
    { key: 'admins', label: t('admin.overviewRoleAdmins'), value: users.admins, color: ROLE_COLORS.admins },
  ]), [users.customers, users.businessOwners, users.admins, t]);

  const statusSlices = useMemo(() => toSlices([
    { key: 'active', label: t('admin.active'), value: users.active, color: Colors.activeGreen },
    { key: 'inactive', label: t('admin.inactive'), value: users.inactive, color: '#94A3B8' },
    { key: 'banned', label: t('admin.banned'), value: users.banned, color: '#E11D48' },
  ]), [users.active, users.inactive, users.banned, t]);

  const reportByStatus = useMemo(() => {
    const counts: Record<ReportStatus, number> = {
      Pending: 0,
      Reviewed: 0,
      Resolved: 0,
      Dismissed: 0,
    };
    for (const r of reports) counts[r.status] = (counts[r.status] ?? 0) + 1;
    return counts;
  }, [reports]);

  const recentReports = useMemo(
    () => [...reports].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5),
    [reports],
  );

  const recentAudit = useMemo(
    () => [...auditLogs].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 6),
    [auditLogs],
  );

  const tipPoint = useMemo(
    () => (revenueTrend ?? []).find(d => d.date === tipDay) ?? null,
    [revenueTrend, tipDay],
  );

  const kpiCards: {
    key: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    value: string;
    label: string;
    hint?: string;
    accent: string;
    tab?: AdminOverviewTab;
  }[] = [
    {
      key: 'users',
      icon: 'people-outline',
      value: String(users.total),
      label: t('admin.statTotalUsers'),
      hint: t('admin.dashKpiUsersHint'),
      accent: Colors.primary,
      tab: 'users',
    },
    {
      key: 'active',
      icon: 'checkmark-circle-outline',
      value: String(users.active),
      label: t('admin.active'),
      hint: t('admin.dashKpiActiveHint'),
      accent: Colors.activeGreen,
      tab: 'users',
    },
    {
      key: 'reports',
      icon: 'flag-outline',
      value: String(queues.pendingReports),
      label: t('admin.dashKpiPendingReports'),
      hint: t('admin.dashKpiPendingReportsHint'),
      accent: '#F59E0B',
      tab: 'reports',
    },
    {
      key: 'places',
      icon: 'location-outline',
      value: String(queues.pendingPlaces),
      label: t('admin.dashKpiPendingPlaces'),
      hint: t('admin.dashKpiPendingPlacesHint'),
      accent: '#7C6CF0',
      tab: 'partners',
    },
    {
      key: 'revenue',
      icon: 'cash-outline',
      value: formatCompactVnd(payments.successAmountVnd, lang),
      label: t('admin.overviewKpiRevenue'),
      hint: `${payments.successCount} ${t('admin.paymentsStatTxns')}`,
      accent: '#0EA5E9',
      tab: 'payments',
    },
  ];

  return (
    <View style={styles.root}>
      <View style={styles.hero}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.heroEyebrow}>{t('admin.badge')}</Text>
          <Text style={styles.heroTitle}>{t('admin.dashHeroTitle')}</Text>
          <Text style={styles.heroSub}>{t('admin.dashHeroSub')}</Text>
        </View>
      </View>

      {/* A. KPI Overview */}
      <SectionHeader title={t('admin.dashSectionKpi')} />
      <View style={[styles.kpiGrid, wide && styles.kpiGridWide]}>
        {kpiCards.map(card => (
          <KpiCard
            key={card.key}
            icon={card.icon}
            value={card.value}
            label={card.label}
            hint={card.hint}
            accent={card.accent}
            wide={wide}
            onPress={card.tab && onOpenTab ? () => onOpenTab(card.tab!) : undefined}
          />
        ))}
      </View>

      {/* Charts row: roles + status */}
      <View style={[styles.row, wide && styles.rowWide]}>
        <Panel title={t('admin.overviewUserPie')} style={styles.half}>
          <PieWithLegend slices={roleSlices} />
        </Panel>
        <Panel title={t('admin.overviewStatusPie')} style={styles.half}>
          <PieWithLegend slices={statusSlices} />
        </Panel>
      </View>

      {/* Queues + payments */}
      <View style={[styles.row, wide && styles.rowWide]}>
        <Panel
          title={t('admin.overviewQueueBar')}
          actionLabel={t('admin.tabPartners')}
          onAction={onOpenTab ? () => onOpenTab('partners') : undefined}
          style={styles.half}
        >
          <HBars
            items={[
              { label: t('admin.dashboardPendingBusiness'), value: queues.pendingBusinesses, color: '#7C6CF0' },
              { label: t('admin.dashboardPendingPlace'), value: queues.pendingPlaces, color: Colors.primary },
              { label: t('admin.reportsFilterPending'), value: queues.pendingReports, color: '#F59E0B' },
            ]}
          />
        </Panel>
        <Panel
          title={t('admin.overviewPaymentAmountBar')}
          actionLabel={t('admin.tabPayments')}
          onAction={onOpenTab ? () => onOpenTab('payments') : undefined}
          style={styles.half}
        >
          <HBars
            items={[
              {
                label: t('admin.paymentsStatPending'),
                value: Math.round(payments.pendingAmountVnd),
                color: '#D97706',
                suffix: formatCompactVnd(payments.pendingAmountVnd, lang),
              },
              {
                label: t('admin.paymentsStatCollected'),
                value: Math.round(payments.successAmountVnd),
                color: Colors.activeGreen,
                suffix: formatCompactVnd(payments.successAmountVnd, lang),
              },
            ]}
          />
          <Text style={styles.panelFoot}>
            {`${t('admin.paymentsStatPending')}: ${payments.pendingCount} · ${t('admin.paymentsStatCollected')}: ${payments.successCount}`}
          </Text>
        </Panel>
      </View>

      {/* Revenue trend (real API) — substitute for user-growth which has no API */}
      <Panel
        title={t('admin.overviewRevenueArea')}
        subtitle={t('admin.overviewRevenueAreaHint')}
        actionLabel={t('admin.tabPayments')}
        onAction={onOpenTab ? () => onOpenTab('payments') : undefined}
      >
        {(revenueTrend ?? []).length === 0 ? (
          <EmptyInline text={t('admin.dashEmptyTrend')} />
        ) : (
          <>
            <TrendChart
              days={revenueTrend}
              lang={lang}
              mode="amount"
              selected={tipDay}
              onSelect={setTipDay}
            />
            {tipPoint ? (
              <View style={styles.tooltip}>
                <Text style={styles.tooltipTitle}>{shortDayLabel(tipPoint.date, lang)}</Text>
                <Text style={styles.tooltipBody}>
                  {formatVnd(tipPoint.successAmountVnd, lang)} · {tipPoint.count} {t('admin.paymentsStatTxns')}
                </Text>
              </View>
            ) : (
              <Text style={styles.tipHint}>{t('admin.dashTapBarHint')}</Text>
            )}
          </>
        )}
      </Panel>

      <Panel
        title={t('admin.overviewTxnVolume')}
        subtitle={t('admin.overviewTxnVolumeHint')}
      >
        {(revenueTrend ?? []).length === 0 ? (
          <EmptyInline text={t('admin.dashEmptyTrend')} />
        ) : (
          <TrendChart
            days={revenueTrend}
            lang={lang}
            mode="count"
            selected={tipDay}
            onSelect={setTipDay}
          />
        )}
      </Panel>

      {/* D. Places overview — pending queues (no heatmap API) */}
      <SectionHeader
        title={t('admin.dashSectionPlaces')}
        actionLabel={t('admin.tabPartners')}
        onAction={onOpenTab ? () => onOpenTab('partners') : undefined}
      />
      <View style={[styles.row, wide && styles.rowWide]}>
        <Panel title={t('admin.partnersPlaceBox')} style={styles.half}>
          {pendingPlaces.length === 0 ? (
            <EmptyInline text={t('admin.partnersPlaceEmpty')} />
          ) : (
            pendingPlaces.slice(0, 4).map(p => (
              <View key={p.placeId} style={styles.listRow}>
                <View style={[styles.listDot, { backgroundColor: Colors.primary }]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.listTitle} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.listSub} numberOfLines={1}>
                    {p.businessName} · {formatDateTime(p.createdAt, lang)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Panel>
        <Panel title={t('admin.partnersBusinessBox')} style={styles.half}>
          {pendingBusinesses.length === 0 ? (
            <EmptyInline text={t('admin.partnersBusinessEmpty')} />
          ) : (
            pendingBusinesses.slice(0, 4).map(b => (
              <View key={b.businessId} style={styles.listRow}>
                <View style={[styles.listDot, { backgroundColor: '#7C6CF0' }]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.listTitle} numberOfLines={1}>{b.name}</Text>
                  <Text style={styles.listSub} numberOfLines={1}>
                    {b.ownerEmail} · {formatDateTime(b.createdAt, lang)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Panel>
      </View>

      {/* E. Moderation */}
      <SectionHeader
        title={t('admin.dashSectionModeration')}
        actionLabel={t('admin.tabReports')}
        onAction={onOpenTab ? () => onOpenTab('reports') : undefined}
      />
      <Panel title={t('admin.dashReportByStatus')}>
        <HBars
          items={[
            { label: t('admin.reportsStatusPending'), value: reportByStatus.Pending, color: STATUS_COLORS.Pending },
            { label: t('admin.reportsStatusReviewed'), value: reportByStatus.Reviewed, color: STATUS_COLORS.Reviewed },
            { label: t('admin.reportsStatusResolved'), value: reportByStatus.Resolved, color: STATUS_COLORS.Resolved },
            { label: t('admin.reportsStatusDismissed'), value: reportByStatus.Dismissed, color: STATUS_COLORS.Dismissed },
          ]}
        />
        {reports.length === 0 ? (
          <EmptyInline text={t('admin.dashEmptyReports')} />
        ) : null}
      </Panel>
      <Panel title={t('admin.dashRecentReports')}>
        {recentReports.length === 0 ? (
          <EmptyInline text={t('admin.dashEmptyReports')} />
        ) : (
          recentReports.map(r => (
            <TouchableOpacity
              key={r.reportId}
              style={styles.listRow}
              activeOpacity={onOpenTab ? 0.85 : 1}
              onPress={onOpenTab ? () => onOpenTab('reports') : undefined}
            >
              <View style={[styles.statusPill, { backgroundColor: `${STATUS_COLORS[r.status]}22` }]}>
                <Text style={[styles.statusPillText, { color: STATUS_COLORS[r.status] }]}>{r.status}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.listTitle} numberOfLines={1}>
                  {r.targetType} · {r.reason}
                </Text>
                <Text style={styles.listSub} numberOfLines={1}>
                  {r.reporterDisplayName ?? r.reporterId} · {formatDateTime(r.createdAt, lang)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          ))
        )}
      </Panel>

      {/* F. Recent activity (audit) */}
      <SectionHeader
        title={t('admin.dashSectionActivity')}
        actionLabel={t('admin.tabAudit')}
        onAction={onOpenTab ? () => onOpenTab('audit') : undefined}
      />
      {auditSummary ? (
        <View style={styles.auditStatRow}>
          <MiniStat label={t('admin.auditStat24h')} value={String(auditSummary.last24Hours)} />
          <MiniStat label={t('admin.auditActionCreate')} value={String(auditSummary.createCount)} />
          <MiniStat label={t('admin.auditActionUpdate')} value={String(auditSummary.updateCount)} />
          <MiniStat label={t('admin.auditActionDelete')} value={String(auditSummary.deleteCount)} />
        </View>
      ) : null}
      <Panel title={t('admin.dashRecentActivity')}>
        {recentAudit.length === 0 ? (
          <EmptyInline text={t('admin.auditEmpty')} />
        ) : (
          recentAudit.map(a => (
            <TouchableOpacity
              key={a.auditLogId}
              style={styles.listRow}
              activeOpacity={onOpenTab ? 0.85 : 1}
              onPress={onOpenTab ? () => onOpenTab('audit') : undefined}
            >
              <View style={[styles.actionBadge, actionBadgeStyle(a.action)]}>
                <Text style={styles.actionBadgeText}>{a.action}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.listTitle} numberOfLines={1}>
                  {a.entityName} · {a.actorDisplayName ?? a.actorEmail ?? a.userId}
                </Text>
                <Text style={styles.listSub} numberOfLines={1}>
                  {formatDateTime(a.createdAt, lang)}
                </Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </Panel>
    </View>
  );
}

function toSlices(
  items: { key: string; label: string; value: number; color: string }[],
): Slice[] {
  const total = items.reduce((s, x) => s + x.value, 0) || 1;
  return items.map(s => ({ ...s, pct: (s.value / total) * 100 }));
}

function actionBadgeStyle(action: string) {
  if (action === 'Create') return { backgroundColor: '#D1FAE5' };
  if (action === 'Delete') return { backgroundColor: '#FEE2E2' };
  return { backgroundColor: '#E0E7FF' };
}

function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.sectionLink} onPress={onAction} activeOpacity={0.85}>
          <Text style={styles.sectionLinkText}>{actionLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function Panel({
  title,
  subtitle,
  actionLabel,
  onAction,
  children,
  style,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
  style?: object;
}) {
  return (
    <View style={[styles.panel, style]}>
      <View style={styles.panelHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.panelTitle}>{title}</Text>
          {subtitle ? <Text style={styles.panelSub}>{subtitle}</Text> : null}
        </View>
        {actionLabel && onAction ? (
          <TouchableOpacity style={styles.sectionLink} onPress={onAction} activeOpacity={0.85}>
            <Text style={styles.sectionLinkText}>{actionLabel}</Text>
            <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
          </TouchableOpacity>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function KpiCard({
  icon,
  value,
  label,
  hint,
  accent,
  wide,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  value: string;
  label: string;
  hint?: string;
  accent: string;
  wide: boolean;
  onPress?: () => void;
}) {
  const body = (
    <>
      <View style={[styles.kpiIcon, { backgroundColor: `${accent}18` }]}>
        <Ionicons name={icon} size={18} color={accent} />
      </View>
      <Text style={[styles.kpiValue, { color: accent }]} numberOfLines={1}>{value}</Text>
      <Text style={styles.kpiLabel} numberOfLines={2}>{label}</Text>
      {hint ? <Text style={styles.kpiHint} numberOfLines={2}>{hint}</Text> : null}
    </>
  );
  if (onPress) {
    return (
      <TouchableOpacity
        style={[styles.kpiCard, wide && styles.kpiCardWide]}
        onPress={onPress}
        activeOpacity={0.88}
      >
        {body}
      </TouchableOpacity>
    );
  }
  return <View style={[styles.kpiCard, wide && styles.kpiCardWide]}>{body}</View>;
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.miniStat}>
      <Text style={styles.miniStatValue}>{value}</Text>
      <Text style={styles.miniStatLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function EmptyInline({ text }: { text: string }) {
  return (
    <View style={styles.emptyInline}>
      <Ionicons name="file-tray-outline" size={20} color={Colors.textMuted} />
      <Text style={styles.emptyInlineText}>{text}</Text>
    </View>
  );
}

function PieWithLegend({ slices }: { slices: Slice[] }) {
  return (
    <View style={styles.pieRow}>
      <PieChart slices={slices} />
      <View style={styles.legendCol}>
        {slices.map(s => (
          <View key={s.key} style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: s.color }]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.legendLabel} numberOfLines={1}>{s.label}</Text>
              <Text style={styles.legendValue}>{s.value} · {s.pct.toFixed(0)}%</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function PieChart({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (Platform.OS === 'web' && total > 0) {
    let cursor = 0;
    const stops: string[] = [];
    for (const s of slices) {
      const start = cursor;
      const end = cursor + (s.value / total) * 360;
      stops.push(`${s.color} ${start}deg ${end}deg`);
      cursor = end;
    }
    return (
      <View
        style={[
          styles.pieDisk,
          {
            // @ts-expect-error RN Web CSS
            backgroundImage: `conic-gradient(${stops.join(', ')})`,
          },
        ]}
      >
        <View style={styles.pieHole}>
          <Text style={styles.pieHoleValue}>{total}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.pieFallback}>
      <View style={styles.pieStack}>
        {slices.map(s => (
          <View
            key={s.key}
            style={[
              styles.pieStackSeg,
              {
                flex: Math.max(s.value, 0.01),
                backgroundColor: s.color,
                opacity: s.value > 0 ? 1 : 0.25,
              },
            ]}
          />
        ))}
      </View>
      <Text style={styles.pieHoleValue}>{total}</Text>
    </View>
  );
}

function HBars({
  items,
}: {
  items: { label: string; value: number; color: string; suffix?: string }[];
}) {
  const max = Math.max(...items.map(i => i.value), 1);
  return (
    <View style={styles.barBlock}>
      {items.map(item => (
        <View key={item.label} style={styles.barRow}>
          <Text style={styles.barLabel} numberOfLines={1}>{item.label}</Text>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${Math.max(item.value > 0 ? 8 : 0, (item.value / max) * 100)}%`,
                  backgroundColor: item.color,
                },
              ]}
            />
          </View>
          <Text style={[styles.barValue, item.suffix ? styles.barValueWide : null]} numberOfLines={1}>
            {item.suffix ?? String(item.value)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function TrendChart({
  days,
  lang,
  mode,
  selected,
  onSelect,
}: {
  days: AdminRevenueTrendPoint[];
  lang: string;
  mode: 'amount' | 'count';
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const values = days.map(d => (mode === 'amount' ? d.successAmountVnd : d.count));
  const max = Math.max(...values, 1);

  return (
    <View style={styles.areaPlot}>
      {days.map((d, idx) => {
        const v = mode === 'amount' ? d.successAmountVnd : d.count;
        const h = v > 0 ? Math.max(10, (v / max) * (mode === 'amount' ? 110 : 96)) : 4;
        const showLabel = idx === 0 || idx === days.length - 1 || idx % 3 === 0;
        const active = selected === d.date;
        return (
          <TouchableOpacity
            key={`${mode}-${d.date}`}
            style={styles.areaCol}
            activeOpacity={0.85}
            onPress={() => onSelect(d.date)}
          >
            <Text style={styles.areaAmount} numberOfLines={1}>
              {v > 0
                ? mode === 'amount'
                  ? formatCompactVnd(v, lang)
                  : String(v)
                : ''}
            </Text>
            <View style={[styles.areaBarSlot, { height: mode === 'amount' ? 118 : 100 }]}>
              {mode === 'amount' ? (
                <LinearGradient
                  colors={
                    v > 0
                      ? (active
                        ? (['#F0C4E4', Colors.primaryDark] as [string, string])
                        : ([Colors.primaryLight, Colors.primary] as [string, string]))
                      : (['#EDE4F0', '#EDE4F0'] as [string, string])
                  }
                  style={[styles.areaBar, { height: h }, active && styles.areaBarActive]}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                />
              ) : (
                <View
                  style={[
                    styles.txnBar,
                    {
                      height: h,
                      backgroundColor: v > 0 ? (active ? Colors.primaryDark : '#7C6CF0') : '#EDE4F0',
                    },
                  ]}
                />
              )}
            </View>
            <Text style={[styles.areaLabel, !showLabel && styles.areaLabelHidden]}>
              {showLabel ? shortDayLabel(d.date, lang) : ' '}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12, marginBottom: 12 },
  hero: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
    ...Shadows.soft,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  heroTitle: { fontSize: 20, fontWeight: '900', color: Colors.textDark, marginTop: 4 },
  heroSub: { fontSize: 12, color: Colors.textMuted, marginTop: 4, lineHeight: 17 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: Colors.textDark },
  sectionLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionLinkText: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiGridWide: {},
  kpiCard: {
    width: '47%' as unknown as number,
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
    ...Shadows.soft,
  },
  kpiCardWide: {
    width: '18%' as unknown as number,
    flexBasis: 150,
  },
  kpiIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kpiValue: { fontSize: 22, fontWeight: '900' },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: Colors.textDark, marginTop: 4 },
  kpiHint: { fontSize: 10, color: Colors.textMuted, marginTop: 3, lineHeight: 14 },
  row: { gap: 12 },
  rowWide: { flexDirection: 'row', flexWrap: 'wrap' },
  half: { flex: 1, minWidth: 260, flexBasis: 280 },
  panel: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
    gap: 12,
    ...Shadows.soft,
  },
  panelHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  panelTitle: { fontSize: 14, fontWeight: '800', color: Colors.textDark },
  panelSub: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  panelFoot: { fontSize: 11, color: Colors.textMuted, marginTop: 4 },
  pieRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pieDisk: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pieHole: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pieHoleValue: { fontSize: 16, fontWeight: '900', color: Colors.textDark },
  pieFallback: { width: 112, alignItems: 'center', gap: 8 },
  pieStack: {
    width: 112,
    height: 14,
    borderRadius: 8,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: Colors.primarySoft,
  },
  pieStackSeg: { height: '100%' },
  legendCol: { flex: 1, gap: 10, minWidth: 0 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { fontSize: 12, fontWeight: '700', color: Colors.textDark },
  legendValue: { fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  barBlock: { gap: 12 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { width: 92, fontSize: 11, fontWeight: '700', color: Colors.textMid },
  barTrack: {
    flex: 1,
    height: 10,
    borderRadius: 6,
    backgroundColor: Colors.primarySoft,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 6 },
  barValue: { width: 28, textAlign: 'right', fontSize: 12, fontWeight: '800', color: Colors.textDark },
  barValueWide: { width: 52 },
  areaPlot: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, minHeight: 140 },
  areaCol: { flex: 1, alignItems: 'center', minWidth: 0 },
  areaAmount: {
    fontSize: 8,
    fontWeight: '700',
    color: Colors.textMuted,
    marginBottom: 4,
    height: 12,
  },
  areaBarSlot: { width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  areaBar: {
    width: '72%',
    maxWidth: 18,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    opacity: 0.92,
  },
  areaBarActive: { opacity: 1 },
  txnBar: {
    width: '72%',
    maxWidth: 18,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  areaLabel: { fontSize: 9, color: Colors.textMuted, marginTop: 6, fontWeight: '600' },
  areaLabelHidden: { opacity: 0 },
  tooltip: {
    marginTop: 4,
    padding: 10,
    borderRadius: 12,
    backgroundColor: Colors.primaryTint,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
  },
  tooltipTitle: { fontSize: 12, fontWeight: '800', color: Colors.textDark },
  tooltipBody: { fontSize: 12, color: Colors.textMid, marginTop: 2 },
  tipHint: { fontSize: 11, color: Colors.textMuted },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.primarySoft,
  },
  listDot: { width: 8, height: 8, borderRadius: 4 },
  listTitle: { fontSize: 13, fontWeight: '700', color: Colors.textDark },
  listSub: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusPillText: { fontSize: 10, fontWeight: '800' },
  actionBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  actionBadgeText: { fontSize: 10, fontWeight: '800', color: Colors.textDark },
  auditStatRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  miniStat: {
    flexGrow: 1,
    minWidth: 70,
    backgroundColor: Colors.white,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
  },
  miniStatValue: { fontSize: 16, fontWeight: '900', color: Colors.textDark },
  miniStatLabel: { fontSize: 10, color: Colors.textMuted, marginTop: 2, fontWeight: '600' },
  emptyInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  emptyInlineText: { fontSize: 12, color: Colors.textMuted, flex: 1 },
});
