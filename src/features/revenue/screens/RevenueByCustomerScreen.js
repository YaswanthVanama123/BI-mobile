import React, { useMemo, useState } from 'react';
import useApi from '@/hooks/useApi';
import biService from '@/api/biService';
import {
  Screen, PageHeader, FilterBar, DateRangeFilter, Select, AsyncState, DataTable,
  StatGrid, StatCard, Badge, BarChartCard,
} from '@/components';
import { useFilters } from '@/context/FiltersContext';
import { formatCurrency, formatNumber, formatPercent } from '@/utils/format';
import { rangeLabel } from '@/utils/dateRanges';
import CustomerRevenueModal from '@/features/revenue/components/CustomerRevenueModal';

const pctTone = (p) => (p == null ? 'neutral' : p >= 90 ? 'success' : p >= 50 ? 'warning' : 'danger');

export default function RevenueByCustomerScreen() {
  const { range, setRange } = useFilters();
  const [routeCode, setRouteCode] = useState('all');
  const [selected, setSelected] = useState(null);
  const { from, to } = range;
  const isAllTime = range.preset === 'all_time';

  const opts = useApi(() => biService.driveTimeOptions(), []);
  const { data, loading, error, reload } = useApi(() => biService.revenueByCustomer({ from, to, routeCode }), [from, to, routeCode]);
  const routeCodes = (opts.data && opts.data.routeCodes) || [];
  const k = data && data.kpis;
  const rows = (data && data.rows) || [];
  const topChart = rows.slice(0, 12);
  const columns = useMemo(() => [
    { key: 'customer', header: 'Customer', width: 180 },
    { key: 'routeCode', header: 'Route', width: 120, render: (r) => (r.routes && r.routes.length ? r.routes.join(', ') : r.routeCode) },
    ...(isAllTime ? [{ key: 'expected', header: 'Expected', align: 'right', width: 100, render: (r) => formatCurrency(r.expected) }] : []),
    { key: 'invoiced', header: 'Invoiced', align: 'right', width: 100, render: (r) => formatCurrency(r.invoiced) },
    ...(isAllTime ? [
      { key: 'remaining', header: 'Remaining', align: 'right', width: 100, render: (r) => formatCurrency(r.remaining) },
      { key: 'pct', header: 'Collected', align: 'right', width: 90, render: (r) => (r.pct != null ? <Badge tone={pctTone(r.pct)}>{formatPercent(r.pct)}</Badge> : '—') },
    ] : []),
    { key: 'invoices', header: 'Invoices', align: 'right', width: 70, render: (r) => formatNumber(r.invoices) },
  ], [isAllTime]);

  return (
    <Screen loading={loading} onRefresh={reload}>
      <PageHeader title="Revenue by Customer" subtitle="Invoiced revenue per customer for the selected period (Expected / Remaining show on All time). Tap a customer for the per-item breakdown and their invoices." />
      <FilterBar>
        <DateRangeFilter value={range} onChange={setRange} min={opts.data && opts.data.earliestDate} max={opts.data && opts.data.latestDate} />
        <Select label="Route" value={routeCode} onChange={setRouteCode} options={[{ value: 'all', label: 'All routes' }, ...routeCodes.map((r) => ({ value: r, label: r }))]} />
      </FilterBar>

      <AsyncState loading={loading} error={error} empty={!loading && !error && !k} onRetry={reload}>
        {k ? (
          <>
            <StatGrid columns={2}>
              {isAllTime ? <StatCard label="Expected (yr)" value={formatCurrency(k.expected)} tone="info" /> : null}
              <StatCard label="Invoiced" value={formatCurrency(k.invoiced)} sublabel={`${rangeLabel(range)} · before tax`} tone="success" />
              {isAllTime ? <StatCard label="Remaining" value={formatCurrency(k.remaining)} tone={k.remaining > 0 ? 'warning' : 'success'} /> : null}
              {isAllTime
                ? <StatCard label="Collected" value={k.collectedPct != null ? formatPercent(k.collectedPct) : '—'} sublabel={`${formatNumber(k.customers)} customers`} tone={pctTone(k.collectedPct)} />
                : <StatCard label="Customers" value={formatNumber(k.customers)} />}
            </StatGrid>
            <BarChartCard title="Top 12 by invoiced" data={topChart} xKey="customer"
              bars={isAllTime
                ? [{ key: 'invoiced', label: 'Invoiced', color: '#10B981' }, { key: 'remaining', label: 'Remaining', color: '#F59E0B' }]
                : [{ key: 'invoiced', label: 'Invoiced', color: '#10B981' }]} />
            <DataTable title="Customers" columns={columns} rows={rows} searchPlaceholder="Search customer / route…" onRowClick={(r) => setSelected(r)} />
          </>
        ) : null}
      </AsyncState>

      {selected ? <CustomerRevenueModal customerId={selected.customerId} customerName={selected.customer} routes={selected.routes} range={range} onClose={() => setSelected(null)} /> : null}
    </Screen>
  );
}
