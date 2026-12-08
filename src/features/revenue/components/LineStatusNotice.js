import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import theme from '@/theme';
import { formatCurrency, formatDateShort } from '@/utils/format';

export default function LineStatusNotice({ invoice }) {
  if (!invoice) return null;
  if (invoice.linesMatchSubtotal === false) {
    return (
      <View style={styles.warn}>
        <Text style={styles.warnText}>
          These line items add up to {formatCurrency(invoice.linesTotal)}, but the invoice subtotal is {formatCurrency(invoice.subtotal)}.
          The stored lines are out of date, so revenue totals use the subtotal. The nightly invoice line refresh re-reads them from RouteStar.
        </Text>
      </View>
    );
  }
  if (invoice.linesSource === 'routestar') {
    return <Text style={styles.ok}>Line items re-read from RouteStar{invoice.linesRefreshedAt ? ` on ${formatDateShort(invoice.linesRefreshedAt)}` : ''}.</Text>;
  }
  return null;
}

const styles = StyleSheet.create({
  warn: { backgroundColor: theme.colors.warning[50], borderColor: theme.colors.warning[300], borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, padding: 10, marginBottom: 10 },
  warnText: { fontSize: 12.5, color: theme.colors.warning[800], lineHeight: 18 },
  ok: { fontSize: 12, color: theme.colors.success[700], marginBottom: 8 },
});
