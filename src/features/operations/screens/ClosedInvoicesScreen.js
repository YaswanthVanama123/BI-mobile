import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import useApi from '@/hooks/useApi';
import biService from '@/api/biService';
import {
  Screen, PageHeader, FilterBar, DateRangeFilter, RouteTabs, AsyncState, DataTable, Pager, Badge, Card, Button,
} from '@/components';
import theme from '@/theme';
import { formatCurrency, formatDateShort, formatNumber, statusTone } from '@/utils/format';
import InvoiceLinesModal from '@/features/revenue/components/InvoiceLinesModal';

const PAGE_SIZE = 25;

const columns = [
  { key: 'invoiceNumber', header: 'Invoice #', width: 110 },
  { key: 'dateCompleted', header: 'Completed', width: 110, render: (r) => formatDateShort(r.dateCompleted) },
  { key: 'customer', header: 'Customer', width: 170 },
  { key: 'assignedTo', header: 'Technician', width: 140 },
  { key: 'invoiceType', header: 'Type', width: 110 },
  { key: 'status', header: 'Status', width: 120, render: (r) => (r.status ? <Badge tone={statusTone(r.status)}>{r.status}</Badge> : '-') },
  { key: 'arrivalTime', header: 'Arrival', width: 90 },
  { key: 'departureTime', header: 'Departure', width: 90 },
  { key: 'elapsedTime', header: 'Elapsed', width: 90 },
  { key: 'lineItemCount', header: 'Items', align: 'right', width: 70 },
  { key: 'subtotal', header: 'Subtotal', align: 'right', width: 100, render: (r) => formatCurrency(r.subtotal) },
  { key: 'total', header: 'Total', align: 'right', width: 100, render: (r) => formatCurrency(r.total) },
];

function LineRefreshBar({ onDone }) {
  const [status, setStatus] = useState(null);
  const [note, setNote] = useState(null);
  const pollRef = useRef(null);
  const job = status && status.job;
  const health = status && status.health;
  const running = !!(job && job.running);

  const fetchStatus = useCallback(async () => {
    try { const res = await biService.invoiceRefreshStatus(); const d = (res && res.data) || null; setStatus(d); return d; }
    catch (e) { void e; return null; }
  }, []);

  useEffect(() => { fetchStatus(); }, [fetchStatus]);

  useEffect(() => {
    if (!running) return undefined;
    pollRef.current = setInterval(async () => {
      const s = await fetchStatus();
      if (s && s.job && !s.job.running) { clearInterval(pollRef.current); onDone(); }
    }, 4000);
    return () => clearInterval(pollRef.current);
  }, [running, fetchStatus, onDone]);

  const start = async () => {
    setNote(null);
    try {
      const res = await biService.refreshInvoiceLines();
      const d = (res && res.data) || {};
      if (d.busy) setNote(`RouteStar is busy with another sync (${d.busy}) — try again when it finishes.`);
      if (d.job) setStatus((s) => ({ ...(s || {}), job: d.job }));
    } catch (e) { setNote((e && e.message) || 'Could not start the refresh.'); }
  };

  let text = 'Checking invoice line items…';
  if (running) text = `Re-reading line items from RouteStar: ${formatNumber((job.refreshed || 0) + (job.failed || 0))} of ${formatNumber(job.total || 0)} done (${formatNumber(job.fixed || 0)} now match their subtotal).`;
  else if (health && health.mismatched) text = `${formatNumber(health.mismatched)} invoices have line items that don't add up to their subtotal (${formatCurrency(health.mismatchAmount)} in total). Revenue totals use the subtotal; refresh to re-read those lines from RouteStar.`;
  else if (health) text = `All invoice line items add up to their subtotal${health.refreshed ? ` (${formatNumber(health.refreshed)} re-read from RouteStar)` : ''}.`;
  const last = job && !running && job.phase === 'done' ? ` Last refresh: ${formatNumber(job.refreshed || 0)} re-read, ${formatNumber(job.failed || 0)} failed.` : '';
  const failed = job && job.phase === 'error' ? ` Last refresh failed: ${job.error}.` : '';

  return (
    <Card style={styles.refresh}>
      <Text style={styles.refreshText}>{text}{last}{failed}{note ? ` ${note}` : ''}</Text>
      <Button title={running ? 'Refreshing…' : 'Refresh stale invoice lines'} onPress={start} loading={running} disabled={running || !health || !health.pending} variant="outline" size="sm" />
    </Card>
  );
}

export default function ClosedInvoicesScreen() {
  const [q, setQ] = useState('');
  const [range, setRange] = useState({ preset: 'all_time', from: '', to: '' });
  const [route, setRoute] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const { from, to } = range;
  useEffect(() => { setPage(1); }, [q, from, to, route]);

  const opts = useApi(() => biService.checkinOptions(), []);
  const routes = (opts.data && opts.data.routes) || [];

  const { data, meta, page: pageInfo, loading, error, reload } = useApi(
    () => biService.closedInvoices({ q: q || undefined, from: from || undefined, to: to || undefined, routeCode: route !== 'all' ? route : undefined, page, pageSize: PAGE_SIZE }),
    [q, from, to, route, page],
  );

  const rows = data || [];
  const total = (pageInfo && pageInfo.total) || (meta && meta.total) || 0;
  const totalPages = (pageInfo && pageInfo.totalPages) || 1;
  const subtitle = `Read directly from RouteStar (inventory_db). ${formatNumber(total)} closed invoices. Tap a row for line items.`;

  const exportAll = async () => {
    const res = await biService.closedInvoices({ q: q || undefined, from: from || undefined, to: to || undefined, routeCode: route !== 'all' ? route : undefined, pageSize: 'all' });
    return (res && res.data) || [];
  };

  return (
    <Screen loading={loading} onRefresh={reload}>
      <PageHeader title="Closed Invoices" subtitle={subtitle} />
      <FilterBar>
        <DateRangeFilter value={range} onChange={setRange} />
      </FilterBar>
      <LineRefreshBar onDone={reload} />
      <RouteTabs routes={routes} value={route} onChange={setRoute} allLabel="All" />

      <AsyncState loading={loading} error={error} hasData={rows.length > 0} onRetry={reload}>
        <>
          <DataTable title="Closed invoices" columns={columns} rows={rows} paginated={false} onServerSearch={setQ} searchPlaceholder="Search invoice # / customer / technician…" onRowClick={(r) => setSelected(r.invoiceNumber)} onExportAll={exportAll} exportName="closed-invoices" />
          {totalPages > 1 ? (
            <Pager page={page} totalPages={totalPages} total={total} loading={loading} onPrev={() => setPage((p) => Math.max(1, p - 1))} onNext={() => setPage((p) => Math.min(totalPages, p + 1))} />
          ) : null}
        </>
      </AsyncState>

      {selected ? <InvoiceLinesModal invoiceNumber={selected} onClose={() => setSelected(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  refresh: { marginBottom: 12, gap: 10 },
  refreshText: { fontSize: 12.5, color: theme.colors.dark[600], lineHeight: 18 },
});
