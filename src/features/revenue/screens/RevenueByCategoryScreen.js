import React, { useMemo, useState } from 'react';
import useApi from '@/hooks/useApi';
import biService from '@/api/biService';
import {
  Screen, PageHeader, FilterBar, DateRangeFilter, Select, AsyncState, DataTable,
  StatGrid, StatCard, Badge, PieChartCard, BarChartCard,
} from '@/components';
import { useFilters } from '@/context/FiltersContext';
import { formatCurrency, formatNumber, formatPercent } from '@/utils/format';
import { rangeLabel } from '@/utils/dateRanges';
import DrillModal from '@/features/revenue/components/DrillModal';

const pctTone = (p) => (p == null ? 'neutral' : p >= 90 ? 'success' : p >= 50 ? 'warning' : 'danger');

export default function RevenueByCategoryScreen() {
  const { range, setRange } = useFilters();
  const { from, to } = range;
  const isAllTime = range.preset === 'all_time';
  const [routeCode, setRouteCode] = useState('all');
  const [selected, setSelected] = useState(null);

  const opts = useApi(() => biService.driveTimeOptions(), []);
  const { data, loading, error, reload } = useApi(() => biService.revenueByCategory({ from, to, routeCode }), [from, to, routeCode]);
  const routeCodes = (opts.data && opts.data.routeCodes) || [];
  const k = data && data.kpis;
  const rows = (data && data.rows) || [];
  const pie = rows.slice(0, 8).map((r) => ({ name: r.category, value: r.invoiced }));
  const columns = useMemo(() => [
    { key: 'category', header: 'Category', width: 180 },
    { key: 'invoiced', header: 'Invoiced', align: 'right', width: 100, render: (r) => formatCurrency(r.invoiced) },
    ...(isAllTime ? [
      { key: 'remaining', header: 'Remaining', align: 'right', width: 100, render: (r) => formatCurrency(r.remaining) },
      { key: 'pct', header: 'Collected', align: 'right', width: 90, render: (r) => (r.pct != null ? <Badge tone={pctTone(r.pct)}>{formatPercent(r.pct)}</Badge> : '—') },
    ] : []),
  ], [isAllTime]);

  return (
    <Screen loading={loading} onRefresh={reload}>
      <PageHeader title="Revenue by Category" subtitle="Invoiced revenue (before tax) per item. If an invoice's line items don't add up to its subtotal, the gap shows as “Not matched to line items”, so rows add up to the same total as other screens. Tap a row for details." />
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
              <StatCard label="Categories" value={formatNumber(k.categories)} />
            </StatGrid>
            <PieChartCard title="Invoiced share" subtitle="top 8" data={pie} nameKey="name" valueKey="value" />
            <BarChartCard title={isAllTime ? 'Invoiced vs remaining' : 'Invoiced'} data={rows.slice(0, 12)} xKey="category"
              bars={isAllTime
                ? [{ key: 'invoiced', label: 'Invoiced', color: '#10B981' }, { key: 'remaining', label: 'Remaining', color: '#F59E0B' }]
                : [{ key: 'invoiced', label: 'Invoiced', color: '#10B981' }]} />
            <DataTable title="All items" columns={columns} rows={rows} onRowClick={(r) => setSelected(r.category)} />
          </>
        ) : null}
      </AsyncState>

      {selected ? (
        <DrillModal
          title={`Category: ${selected}`}
          subtitle="Customers, invoices and items for this category in the selected period"
          filter={{ category: selected, routeCode: routeCode === 'all' ? undefined : routeCode }}
          range={range}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </Screen>
  );
}
