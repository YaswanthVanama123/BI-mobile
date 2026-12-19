import React, { useMemo, useState } from 'react';
import useApi from '@/hooks/useApi';
import biService from '@/api/biService';
import {
  Screen, PageHeader, FilterBar, DateRangeFilter, Select, AsyncState, DataTable,
  StatGrid, StatCard, Badge, BarChartCard,
} from '@/components';
import { useFilters } from '@/context/FiltersContext';
import { formatMinutes, formatNumber, formatPercent } from '@/utils/format';

const utilTone = (p) => (p >= 60 ? 'success' : p >= 40 ? 'warning' : 'danger');

const columns = [
  { key: 'technician', header: 'Technician', width: 150 },
  { key: 'utilizationPct', header: 'Utilization', align: 'right', width: 110, render: (r) => <Badge tone={utilTone(r.utilizationPct)}>{formatPercent(r.utilizationPct)}</Badge> },
  { key: 'stops', header: 'Stops', align: 'right', width: 80, render: (r) => formatNumber(r.stops) },
  { key: 'days', header: 'Days', align: 'right', width: 70, render: (r) => formatNumber(r.days) },
  { key: 'avgStopsPerDay', header: 'Stops/day', align: 'right', width: 90, render: (r) => formatNumber(r.avgStopsPerDay) },
  { key: 'serviceMinutes', header: 'Service', align: 'right', width: 90, render: (r) => formatMinutes(r.serviceMinutes), csv: (r) => formatMinutes(r.serviceMinutes) },
  { key: 'spanMinutes', header: 'Working span', align: 'right', width: 110, render: (r) => formatMinutes(r.spanMinutes), csv: (r) => formatMinutes(r.spanMinutes) },
  { key: 'idleMinutes', header: 'Idle', align: 'right', width: 90, render: (r) => formatMinutes(r.idleMinutes), csv: (r) => formatMinutes(r.idleMinutes) },
  { key: 'avgServicePerStop', header: 'Svc/stop', align: 'right', width: 90, render: (r) => formatMinutes(r.avgServicePerStop), csv: (r) => formatMinutes(r.avgServicePerStop) },
  { key: 'hoursPerDay', header: 'Hours per day', align: 'right', width: 100, render: (r) => formatMinutes((r.availableMinutes && r.days ? r.availableMinutes / r.days : 0)), csv: (r) => formatMinutes((r.availableMinutes && r.days ? r.availableMinutes / r.days : 0)) },
  { key: 'availableMinutes', header: 'Hours counted', align: 'right', width: 110, render: (r) => formatMinutes(r.availableMinutes), csv: (r) => formatMinutes(r.availableMinutes) },
  { key: 'creditedMinutes', header: 'Service time', align: 'right', width: 120, render: (r) => formatMinutes(r.creditedMinutes), csv: (r) => formatMinutes(r.creditedMinutes) },
];

export default function TechnicianUtilizationScreen() {
  const { range, setRange } = useFilters();
  const [routeCode, setRouteCode] = useState('all');
  const { from, to } = range;

  const opts = useApi(() => biService.driveTimeOptions(), []);
  const { data, loading, error, reload } = useApi(
    () => (from && to ? biService.technicianUtilization({ from, to, routeCode }) : Promise.resolve({ data: null })),
    [from, to, routeCode],
  );

  const routeCodes = (opts.data && opts.data.routeCodes) || [];
  const k = data && data.kpis;
  const rows = (data && data.rows) || [];
  const chart = useMemo(() => rows.slice(0, 20).map((r) => ({ technician: r.technician, service: r.serviceMinutes, idle: r.idleMinutes })), [rows]);

  return (
    <Screen loading={loading || opts.loading} onRefresh={reload}>
      <PageHeader title="Technician Utilization" subtitle="On-site service time as a share of an 8-hour day, per technician (8 hours for every day worked, summed over the period)." />
      <FilterBar>
        <DateRangeFilter value={range} onChange={setRange} min={opts.data && opts.data.earliestDate} max={opts.data && opts.data.latestDate} />
        <Select label="Route" value={routeCode} onChange={setRouteCode} options={[{ value: 'all', label: 'All routes' }, ...routeCodes.map((r) => ({ value: r, label: r }))]} />
      </FilterBar>

      <AsyncState loading={loading || opts.loading} error={error} empty={!loading && !error && !k} onRetry={reload}>
        {k ? (
          <>
            <StatGrid columns={2}>
              <StatCard label="Avg utilization" value={formatPercent(k.avgUtilizationPct)} sublabel={`${formatMinutes(k.creditedMinutes)} of ${formatMinutes(k.availableMinutes)} counted (${formatMinutes(k.workdayMinutes)} × ${formatNumber(k.routeDays)} days)`} tone={k.avgUtilizationPct >= 60 ? 'success' : 'warning'} />
              <StatCard label="Technicians" value={formatNumber(k.technicians)} />
              <StatCard label="Stops" value={formatNumber(k.stops)} sublabel={`${formatNumber(k.avgStopsPerTech)}/tech`} />
              <StatCard label="Service time" value={formatMinutes(k.serviceMinutes)} tone="success" />
              <StatCard label="Idle (in span)" value={formatMinutes(k.idleMinutes)} tone="warning" />
            </StatGrid>
            <BarChartCard
              title="Service vs idle within the working day (min)"
              data={chart}
              xKey="technician"
              bars={[{ key: 'service', label: 'Service', color: '#10B981' }, { key: 'idle', label: 'Idle', color: '#F59E0B' }]}
              valueFormatter={formatMinutes}
            />
            <DataTable title="Utilization by technician" columns={columns} rows={rows} />
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}
