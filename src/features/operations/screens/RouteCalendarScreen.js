import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import useApi from '@/hooks/useApi';
import useExportFormat from '@/hooks/useExportFormat';
import biService from '@/api/biService';
import { Screen, PageHeader, FilterBar, SearchSelect, AsyncState, StatGrid, Card } from '@/components';
import theme, { tone as toneMap } from '@/theme';
import { formatCurrency, formatCurrencyShort, formatDateShort, formatMinutes, formatNumber, formatPercent } from '@/utils/format';
import { exportTable } from '@/utils/exportData';
import DrillModal from '@/features/revenue/components/DrillModal';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parts = (s) => s.split('-').map(Number);
const toDate = (dk) => { const [y, m, d] = parts(dk); return new Date(y, m - 1, d); };
const shiftMonth = (ym, delta) => { const [y, m] = parts(ym); return isoDay(new Date(y, m - 1 + delta, 1)).slice(0, 7); };
const monthBounds = (ym) => { const [y, m] = parts(ym); return { from: `${ym}-01`, to: isoDay(new Date(y, m, 0)) }; };
const monthTitle = (ym) => toDate(`${ym}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const dayTitle = (dk) => toDate(dk).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const isWeekend = (dk) => [0, 6].includes(toDate(dk).getDay());
const utilTone = (p) => (p == null ? 'neutral' : p >= 60 ? 'success' : p >= 40 ? 'warning' : 'danger');
const shortClock = (t) => (t ? t.replace(':00 ', ' ').replace(' AM', 'a').replace(' PM', 'p') : '—');
const shortMinutes = (v) => {
  const n = Math.max(0, Math.round(Number(v) || 0));
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
};

const TILE = {
  success: { backgroundColor: theme.colors.success[50], borderColor: theme.colors.success[200] },
  warning: { backgroundColor: theme.colors.warning[50], borderColor: theme.colors.warning[200] },
  danger: { backgroundColor: theme.colors.danger[50], borderColor: theme.colors.danger[200] },
  neutral: { backgroundColor: theme.card, borderColor: theme.colors.dark[200] },
};
const UTIL_LEGEND = [
  { tone: 'success', label: '≥60%' },
  { tone: 'warning', label: '40–60%' },
  { tone: 'danger', label: '<40%' },
];
const METRIC_LEGEND = [
  { glyph: '$', label: 'Revenue' },
  { icon: 'location-outline', label: 'Stops' },
  { icon: 'time-outline', label: 'Avg time / stop' },
  { icon: 'car-outline', label: 'Travel' },
  { icon: 'log-in-outline', label: 'Opening' },
  { icon: 'log-out-outline', label: 'Closing' },
  { icon: 'speedometer-outline', label: 'Utilization' },
];

function monthWeeks(ym, withWeekend) {
  const [y, m] = parts(ym);
  const cells = Array.from({ length: (new Date(y, m - 1, 1).getDay() + 6) % 7 }, () => null);
  const count = new Date(y, m, 0).getDate();
  for (let d = 1; d <= count; d += 1) cells.push(`${ym}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + (withWeekend ? 7 : 5)));
  return weeks.filter((w) => w.some(Boolean));
}

function monthOptions(minMonth, maxMonth) {
  const floor = minMonth || shiftMonth(maxMonth, -23);
  const out = [];
  for (let ym = maxMonth; ym >= floor && out.length < 240; ym = shiftMonth(ym, -1)) out.push({ value: ym, label: monthTitle(ym) });
  return out;
}

function weekSummary(week, byDate) {
  const dates = week.filter(Boolean);
  const rows = dates.map((d) => byDate.get(d)).filter(Boolean);
  if (!rows.length) return null;
  const t = rows.reduce((a, r) => ({ stops: a.stops + r.stops, revenue: a.revenue + r.revenue, credited: a.credited + (r.creditedMinutes || 0), available: a.available + (r.availableMinutes || 0) }), { stops: 0, revenue: 0, credited: 0, available: 0 });
  return { key: dates[0], label: `${dayTitle(dates[0])} – ${dayTitle(dates[dates.length - 1])}`, days: rows.length, stops: t.stops, revenue: t.revenue, creditedMinutes: t.credited, availableMinutes: t.available, utilizationPct: t.available ? Math.round((t.credited / t.available) * 1000) / 10 : null };
}

const exportColumns = [
  { key: 'date', header: 'Date' },
  { key: 'stops', header: 'Stops' },
  { key: 'avgServiceMinutes', header: 'Avg time per stop (min)' },
  { key: 'revenue', header: 'Revenue (before tax)' },
  { key: 'tax', header: 'Tax' },
  { key: 'billed', header: 'Billed incl. tax' },
  { key: 'utilizationPct', header: 'Utilization %' },
  { key: 'creditedMinutes', header: 'Service + lunch (min)' },
  { key: 'availableMinutes', header: 'Hours counted (min)' },
  { key: 'serviceMinutes', header: 'On-site (min)' },
  { key: 'spanMinutes', header: 'Day span (min)' },
  { key: 'routes', header: 'Routes' },
  { key: 'openingTime', header: 'Opening (first check-in)' },
  { key: 'closingTime', header: 'Closing (last check-out)' },
  { key: 'travelMinutes', header: 'Travel (min)' },
];

function UtilBar({ pct, color, height = 4 }) {
  const w = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <View style={[styles.barTrack, { height, borderRadius: height / 2 }]}>
      <View style={{ width: `${w}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

function Kpi({ icon, label, value, sub, tone = 'info', progress }) {
  const t = toneMap[tone] || toneMap.neutral;
  return (
    <Card style={styles.kpi}>
      <View style={styles.kpiHead}>
        <View style={[styles.kpiIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={15} color={t.solid} /></View>
        <Text style={styles.kpiLabel} numberOfLines={1}>{label}</Text>
      </View>
      <Text style={styles.kpiValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Text>
      {sub ? <Text style={styles.kpiSub} numberOfLines={1}>{sub}</Text> : null}
      {progress !== undefined ? <View style={styles.kpiBar}><UtilBar pct={progress} color={t.solid} height={5} /></View> : null}
    </Card>
  );
}

function DayBadge({ date, today, muted }) {
  const isToday = date === today;
  return (
    <View style={[styles.dayBadge, !muted && styles.dayBadgeSolid, isToday && styles.dayBadgeToday]}>
      <Text style={[styles.dayNum, muted && styles.dayNumMuted, isToday && styles.dayNumToday]}>{String(Number(date.slice(8)))}</Text>
    </View>
  );
}

function MetricLine({ icon, children }) {
  return (
    <View style={styles.metric}>
      <Ionicons name={icon} size={10} color={theme.textMuted} />
      <Text style={styles.metricText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{children}</Text>
    </View>
  );
}

function DayCell({ date, row, today, top, width, onOpen }) {
  const wrap = [styles.cellWrap, { width }];
  if (!date) return <View style={wrap}><View style={[styles.cell, styles.cellBlank]} /></View>;
  if (!row) {
    const none = date < today && !isWeekend(date);
    return (
      <View style={wrap}>
        <View style={[styles.cell, none ? styles.cellNone : styles.cellIdle]}>
          <DayBadge date={date} today={today} muted />
          {none ? <Text style={styles.noRecord} numberOfLines={2}>No record</Text> : null}
        </View>
      </View>
    );
  }
  const tone = utilTone(row.utilizationPct);
  const t = toneMap[tone];
  return (
    <View style={wrap}>
      <TouchableOpacity style={[styles.cell, TILE[tone]]} onPress={() => onOpen(row)} activeOpacity={0.7}>
        <View style={[styles.accent, { backgroundColor: t.solid }]} />
        <View style={styles.cellTop}>
          <DayBadge date={date} today={today} />
          {top ? <Ionicons name="star" size={10} color={theme.colors.warning[500]} /> : null}
        </View>
        <Text style={styles.revenue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{formatCurrencyShort(row.revenue)}</Text>
        <MetricLine icon="location-outline">{formatNumber(row.stops)}</MetricLine>
        <MetricLine icon="time-outline">{shortMinutes(row.avgServiceMinutes)}</MetricLine>
        <MetricLine icon="car-outline">{row.travelMinutes == null ? '—' : shortMinutes(row.travelMinutes)}</MetricLine>
        <MetricLine icon="log-in-outline">{shortClock(row.openingTime)}</MetricLine>
        <MetricLine icon="log-out-outline">{shortClock(row.closingTime)}</MetricLine>
        <View style={styles.utilWrap}>
          <Text style={[styles.utilText, { color: t.fg }]} numberOfLines={1}>{formatPercent(row.utilizationPct, 0)}</Text>
          <UtilBar pct={row.utilizationPct} color={t.solid} height={3} />
        </View>
      </TouchableOpacity>
    </View>
  );
}

export default function RouteCalendarScreen() {
  const opts = useApi(() => biService.checkinOptions(), []);
  const users = useApi(() => biService.routeUsers(), []);
  const exportFmt = useExportFormat();
  const [routeCode, setRouteCode] = useState('');
  const [month, setMonth] = useState(null);
  const [day, setDay] = useState(null);

  const today = isoDay(new Date());
  const earliest = opts.data && opts.data.earliestDate;
  const latest = opts.data && opts.data.latestDate;
  const latestMonth = (latest || today).slice(0, 7);
  const maxMonth = latestMonth > today.slice(0, 7) ? latestMonth : today.slice(0, 7);
  const activeMonth = month || latestMonth;
  const { from, to } = monthBounds(activeMonth);

  const [cal, setCal] = useState({ data: null, loading: true, error: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (opts.loading) return undefined;
    let alive = true;
    setCal((s) => ({ ...s, loading: true, error: null }));
    biService.routeCalendar({ from, to, routeCode })
      .then((res) => { if (alive) setCal({ data: (res && res.data) || null, loading: false, error: null }); })
      .catch((err) => { if (alive) setCal({ data: null, loading: false, error: err || { message: 'Request failed' } }); });
    return () => { alive = false; };
  }, [from, to, routeCode, opts.loading, attempt]);
  const reload = () => setAttempt((n) => n + 1);

  const { data, loading, error } = cal;
  const fresh = !!data && data.from === from && data.to === to && (data.routeCode || '') === routeCode.toUpperCase();
  const busy = loading || opts.loading || !fresh;
  const shownMonth = data ? data.from.slice(0, 7) : activeMonth;
  const userOf = useMemo(() => new Map((Array.isArray(users.data) ? users.data : []).map((u) => [u.routeCode, u.name])), [users.data]);
  const withUser = (code) => (userOf.get(code) ? `${code} · ${userOf.get(code)}` : code);
  const shownRoute = data && data.routeCode ? withUser(data.routeCode) : 'All routes';

  const routeOptions = useMemo(() => ((opts.data && opts.data.routes) || []).map((r) => ({ value: r, label: userOf.get(r) ? `${r} · ${userOf.get(r)}` : r })), [opts.data, userOf]);
  const monthChoices = useMemo(() => monthOptions(earliest ? earliest.slice(0, 7) : null, maxMonth), [earliest, maxMonth]);
  const days = useMemo(() => (data && data.days) || [], [data]);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const topDate = useMemo(() => (days.length > 1 ? days.reduce((m, d) => (d.revenue > m.revenue ? d : m)).date : null), [days]);
  const withWeekend = days.some((d) => isWeekend(d.date));
  const weeks = useMemo(() => monthWeeks(shownMonth, withWeekend), [shownMonth, withWeekend]);
  const weekRows = useMemo(() => weeks.map((w) => weekSummary(w, byDate)).filter(Boolean), [weeks, byDate]);
  const headers = WEEKDAYS.slice(0, withWeekend ? 7 : 5);
  const width = `${100 / headers.length}%`;
  const canPrev = !earliest || activeMonth > earliest.slice(0, 7);
  const canNext = activeMonth < maxMonth;
  const k = data && data.kpis;

  const onExport = async () => {
    try {
      await exportTable(exportColumns, days, `route-calendar-${data && data.routeCode ? data.routeCode : 'all-routes'}-${shownMonth}`);
    } catch (e) {
      Alert.alert('Export failed', (e && e.message) || 'Could not export the calendar.');
    }
  };

  return (
    <Screen loading={loading} onRefresh={reload}>
      <PageHeader title="Dashboard" subtitle="Route calendar — stops, avg time per stop, revenue and utilization for every day. Tap a day to see its invoices." />
      <FilterBar>
        <SearchSelect label="Route" value={routeCode} onChange={setRouteCode} options={routeOptions} placeholder="All routes" allLabel="All routes" />
        <View>
          <Text style={styles.fieldLabel}>Month</Text>
          <View style={styles.monthRow}>
            <TouchableOpacity style={[styles.navBtn, !canPrev && styles.disabled]} disabled={!canPrev} onPress={() => setMonth(shiftMonth(activeMonth, -1))} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="chevron-back" size={18} color={theme.colors.dark[700]} />
            </TouchableOpacity>
            <SearchSelect value={activeMonth} onChange={(v) => { if (v) setMonth(v); }} options={monthChoices} placeholder={monthTitle(activeMonth)} clearable={false} />
            <TouchableOpacity style={[styles.navBtn, !canNext && styles.disabled]} disabled={!canNext} onPress={() => setMonth(shiftMonth(activeMonth, 1))} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.dark[700]} />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.latestBtn, activeMonth === latestMonth && styles.disabled]} disabled={activeMonth === latestMonth} onPress={() => setMonth(null)}>
              <Text style={styles.latestText}>Latest</Text>
            </TouchableOpacity>
          </View>
        </View>
      </FilterBar>

      <AsyncState loading={!error && busy} error={error} empty={false} onRetry={reload} hasData={!!data}>
        {k ? (
          <View style={busy ? styles.dimmed : null} pointerEvents={busy ? 'none' : 'auto'}>
            <StatGrid columns={2}>
              <Kpi icon="calendar-outline" tone="info" label="Days worked" value={formatNumber(k.days)} sub={monthTitle(shownMonth)} />
              <Kpi icon="location-outline" tone="info" label="Stops" value={formatNumber(k.stops)} sub={`${formatNumber(k.avgStopsPerDay)} per day`} />
              <Kpi icon="time-outline" tone="neutral" label="Avg time / stop" value={formatMinutes(k.avgServiceMinutes)} sub={`travel ${k.travelMinutes != null ? formatMinutes(k.travelMinutes) : '—'} total`} />
              <Kpi icon="cash-outline" tone="success" label="Revenue" value={formatCurrency(k.revenue)} sub={`${formatCurrency(k.avgRevenuePerDay)} per day · before tax`} />
              <Kpi icon="speedometer-outline" tone={utilTone(k.utilizationPct)} label="Utilization" value={formatPercent(k.utilizationPct)} sub={`${formatMinutes(k.creditedMinutes)} of ${formatMinutes(k.availableMinutes)} (${formatMinutes(k.workdayMinutes)}/day)`} progress={k.utilizationPct} />
            </StatGrid>

            <Card padded={false} style={styles.calendar}>
              <View style={styles.calHead}>
                <View style={styles.calTitleRow}>
                  <Text style={styles.calTitle} numberOfLines={1}>{monthTitle(shownMonth)}</Text>
                  <View style={styles.routeChip}><Text style={styles.routeChipText} numberOfLines={1}>{shownRoute}</Text></View>
                  {busy ? <ActivityIndicator size="small" color={theme.colors.dark[400]} /> : null}
                </View>
                {days.length ? (
                  <TouchableOpacity style={styles.exportBtn} onPress={onExport} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="share-outline" size={14} color={theme.colors.primary[600]} />
                    <Text style={styles.exportText}>{exportFmt === 'csv' ? 'CSV' : 'Excel'}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <View style={styles.gridPad}>
                <View style={styles.weekRow}>
                  {headers.map((h, i) => <Text key={h} style={[styles.weekday, { width }, i > 4 && styles.weekdayEnd]}>{h}</Text>)}
                </View>
                {weeks.map((wk, wi) => (
                  <View key={`w${wi}`} style={styles.weekRow}>
                    {wk.map((date, di) => (
                      <DayCell key={date || `b${wi}-${di}`} date={date} row={date ? byDate.get(date) : null} today={today} top={date === topDate} width={width} onOpen={setDay} />
                    ))}
                  </View>
                ))}
              </View>
              <View style={styles.legend}>
                <View style={styles.legendRow}>
                  {METRIC_LEGEND.map((l) => (
                    <View key={l.label} style={styles.legendItem}>
                      {l.glyph ? <Text style={styles.legendGlyph}>{l.glyph}</Text> : <Ionicons name={l.icon} size={11} color={theme.textMuted} />}
                      <Text style={styles.legendText}>{l.label}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.legendRow}>
                  {UTIL_LEGEND.map((l) => (
                    <View key={l.tone} style={styles.legendItem}>
                      <View style={[styles.dot, { backgroundColor: toneMap[l.tone].solid }]} />
                      <Text style={styles.legendText}>{l.label}</Text>
                    </View>
                  ))}
                  <View style={styles.legendItem}><View style={[styles.swatch, styles.cellNone]} /><Text style={styles.legendText}>No record</Text></View>
                  <View style={styles.legendItem}><Ionicons name="star" size={11} color={theme.colors.warning[500]} /><Text style={styles.legendText}>Top revenue day</Text></View>
                </View>
              </View>
            </Card>

            {weekRows.length ? (
              <Card style={styles.weeks}>
                <Text style={styles.weeksTitle}>Weekly totals</Text>
                {weekRows.map((w, i) => {
                  const t = toneMap[utilTone(w.utilizationPct)];
                  return (
                    <View key={w.key} style={[styles.weekItem, i > 0 && styles.weekDivider]}>
                      <View style={styles.weekLeft}>
                        <Text style={styles.weekLabel}>{w.label}</Text>
                        <Text style={styles.weekSub}>{formatNumber(w.stops)} stops · {w.days} {w.days === 1 ? 'day' : 'days'} · {shortMinutes(w.creditedMinutes)} of {shortMinutes(w.availableMinutes)}</Text>
                      </View>
                      <View style={styles.weekRight}>
                        <Text style={styles.weekRevenue}>{formatCurrency(w.revenue)}</Text>
                        <View style={styles.weekUtil}>
                          <View style={styles.weekUtilBar}><UtilBar pct={w.utilizationPct} color={t.solid} height={4} /></View>
                          <Text style={[styles.weekPct, { color: t.fg }]}>{formatPercent(w.utilizationPct, 0)}</Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : null}
          </View>
        ) : null}
      </AsyncState>

      {day ? (
        <DrillModal
          title={`${shownRoute} · ${formatDateShort(day.date)}`}
          subtitle={`${formatNumber(day.stops)} stop(s) · ${formatCurrency(day.revenue)} revenue`}
          filter={{ routeCode: (data && data.routeCode) || 'ALL' }}
          range={{ from: day.date, to: day.date }}
          defaultTab="invoices"
          onClose={() => setDay(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { fontSize: 11, fontWeight: '700', color: theme.colors.dark[500], textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 6 },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navBtn: { width: 38, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.card, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
  latestBtn: { paddingHorizontal: 12, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary[50], borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.primary[200] },
  latestText: { fontSize: 12.5, fontWeight: '700', color: theme.colors.primary[700] },
  disabled: { opacity: 0.4 },
  dimmed: { opacity: 0.6 },
  kpi: { paddingVertical: 12, paddingHorizontal: 12 },
  kpiHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kpiIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  kpiLabel: { flex: 1, fontSize: 10.5, fontWeight: '700', color: theme.textMuted, textTransform: 'uppercase', letterSpacing: 0.3 },
  kpiValue: { fontSize: 20, fontWeight: '700', color: theme.text, marginTop: 8 },
  kpiSub: { fontSize: 11.5, color: theme.textFaint, marginTop: 2 },
  kpiBar: { marginTop: 8 },
  calendar: { marginBottom: 12, overflow: 'hidden' },
  calHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.dark[100] },
  calTitleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  calTitle: { fontSize: 15, fontWeight: '700', color: theme.colors.dark[900] },
  routeChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: theme.colors.primary[50], borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.primary[100], flexShrink: 1 },
  routeChipText: { fontSize: 11, fontWeight: '700', color: theme.colors.primary[700] },
  exportBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, backgroundColor: theme.colors.primary[50] },
  exportText: { fontSize: 12, fontWeight: '700', color: theme.colors.primary[600] },
  gridPad: { paddingHorizontal: 6, paddingTop: 8 },
  weekRow: { flexDirection: 'row' },
  weekday: { textAlign: 'center', fontSize: 10.5, fontWeight: '700', color: theme.textMuted, textTransform: 'uppercase', paddingBottom: 4 },
  weekdayEnd: { color: theme.textFaint },
  cellWrap: { padding: 2 },
  cell: { minHeight: 98, borderRadius: 8, paddingHorizontal: 4, paddingTop: 6, paddingBottom: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent', overflow: 'hidden' },
  cellBlank: { backgroundColor: theme.colors.dark[50] },
  cellIdle: { backgroundColor: theme.card, borderColor: theme.colors.dark[200] },
  cellNone: { backgroundColor: theme.colors.dark[50], borderColor: theme.colors.dark[300], borderStyle: 'dashed', borderWidth: 1 },
  accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
  cellTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 },
  dayBadge: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  dayBadgeSolid: { backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.dark[200] },
  dayBadgeToday: { backgroundColor: theme.colors.primary[600], borderColor: theme.colors.primary[600] },
  dayNum: { fontSize: 11, fontWeight: '700', color: theme.colors.dark[800] },
  dayNumMuted: { color: theme.colors.dark[400] },
  dayNumToday: { color: '#fff' },
  noRecord: { fontSize: 9, color: theme.colors.dark[400], marginTop: 'auto' },
  revenue: { fontSize: 11.5, fontWeight: '800', color: theme.colors.dark[900] },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  metricText: { flex: 1, fontSize: 10, fontWeight: '600', color: theme.colors.dark[700] },
  utilWrap: { marginTop: 'auto', paddingTop: 3, gap: 2 },
  utilText: { fontSize: 10, fontWeight: '800' },
  barTrack: { width: '100%', backgroundColor: 'rgba(17,24,39,0.08)', overflow: 'hidden' },
  legend: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12, gap: 6 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendText: { fontSize: 11, color: theme.textMuted },
  legendGlyph: { fontSize: 11, fontWeight: '800', color: theme.colors.dark[900] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  swatch: { width: 11, height: 11, borderRadius: 3 },
  weeks: { marginBottom: 12 },
  weeksTitle: { fontSize: 13.5, fontWeight: '700', color: theme.colors.dark[800], marginBottom: 4 },
  weekItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  weekDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.dark[100] },
  weekLeft: { flex: 1 },
  weekLabel: { fontSize: 13, fontWeight: '700', color: theme.text },
  weekSub: { fontSize: 11.5, color: theme.textMuted, marginTop: 2 },
  weekRight: { alignItems: 'flex-end', gap: 4 },
  weekRevenue: { fontSize: 14, fontWeight: '800', color: theme.colors.dark[900] },
  weekUtil: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  weekUtilBar: { width: 60 },
  weekPct: { fontSize: 11.5, fontWeight: '800', minWidth: 32, textAlign: 'right' },
});
