import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Platform, StyleSheet } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import useApi from '@/hooks/useApi';
import biService from '@/api/biService';
import { Screen, PageHeader, Card, SearchInput, AsyncState } from '@/components';
import theme from '@/theme';

const c = theme.colors;
const SECTION_STYLE = {
  basics: { icon: 'cube-outline', fg: c.primary[600], bg: c.primary[50], bar: c.primary[400] },
  revenue: { icon: 'cash-outline', fg: c.success[600], bg: c.success[50], bar: c.success[500] },
  expected: { icon: 'locate-outline', fg: c.warning[600], bg: c.warning[50], bar: c.warning[400] },
  time: { icon: 'speedometer-outline', fg: c.primary[700], bg: c.primary[50], bar: c.primary[500] },
  drive: { icon: 'navigate-outline', fg: c.dark[700], bg: c.dark[100], bar: c.dark[400] },
  calendar: { icon: 'calendar-outline', fg: c.success[700], bg: c.success[50], bar: c.success[600] },
  quality: { icon: 'shield-checkmark-outline', fg: c.danger[600], bg: c.danger[50], bar: c.danger[400] },
  cost: { icon: 'wallet-outline', fg: c.warning[700], bg: c.warning[50], bar: c.warning[500] },
};
const styleOf = (key) => SECTION_STYLE[key] || SECTION_STYLE.drive;
const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const matches = (item, term) => {
  if (!term) return true;
  return [item.name, item.formula, item.plain, item.example, ...(item.where || [])].join(' ').toLowerCase().includes(term);
};

function FormulaCard({ item, st }) {
  return (
    <Card style={styles.card}>
      <Text style={styles.name}>{item.name}</Text>
      <View style={[styles.formula, { backgroundColor: st.bg, borderLeftColor: st.bar }]}>
        <Text style={styles.formulaText}>{item.formula}</Text>
      </View>
      <Text style={styles.plain}>{item.plain}</Text>
      {item.table ? (
        <View style={styles.table}>
          <View style={[styles.tr, styles.th]}>
            {item.table.columns.map((col) => <Text key={col} style={[styles.td, styles.thText]}>{col}</Text>)}
          </View>
          {item.table.rows.map((r) => (
            <View key={r[0]} style={styles.tr}>
              {r.map((v, i) => <Text key={i} style={[styles.td, i ? styles.tdStrong : null]}>{v}</Text>)}
            </View>
          ))}
        </View>
      ) : null}
      {item.example ? (
        <View style={styles.example}>
          <Ionicons name="bulb-outline" size={15} color={c.warning[500]} />
          <Text style={styles.exampleText}><Text style={styles.exampleLabel}>Example: </Text>{item.example}</Text>
        </View>
      ) : null}
      {item.where && item.where.length ? (
        <View style={styles.whereRow}>
          <Ionicons name="phone-portrait-outline" size={12} color={theme.textFaint} />
          {item.where.map((w) => <View key={w} style={styles.whereChip}><Text style={styles.whereText}>{w}</Text></View>)}
        </View>
      ) : null}
    </Card>
  );
}

export default function FormulasScreen() {
  const { data, loading, error, reload } = useApi(() => biService.formulas(), []);
  const [term, setTerm] = useState('');
  const [active, setActive] = useState('all');
  const q = term.trim().toLowerCase();
  const all = (data && data.sections) || [];
  const total = all.reduce((t, s) => t + s.items.length, 0);
  const sections = useMemo(() => all
    .filter((s) => active === 'all' || s.key === active)
    .map((s) => ({ ...s, items: s.items.filter((it) => matches(it, q)) }))
    .filter((s) => s.items.length > 0), [all, active, q]);

  return (
    <Screen loading={loading} onRefresh={reload}>
      <PageHeader title="Formulas" subtitle="How every number in this BI is calculated, in plain language, with an example and where you'll see it." />
      <AsyncState loading={loading} error={error} empty={false} onRetry={reload} hasData={!!data}>
        {data ? (
          <>
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <View style={styles.heroIcon}><Text style={styles.heroSigma}>Σ</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroTitle}>{total} formulas in {all.length} groups</Text>
                  <Text style={styles.heroSub}>Every screen uses these same rules, so the numbers match everywhere.</Text>
                </View>
              </View>
              <View style={styles.settings}>
                {(data.settings || []).map((s) => (
                  <View key={s.label} style={styles.setting}>
                    <Text style={styles.settingLabel}>{s.label}</Text>
                    <Text style={styles.settingValue}>{s.value}</Text>
                  </View>
                ))}
              </View>
            </View>

            <SearchInput value={term} onChangeText={setTerm} placeholder="Search — e.g. utilization, tax, stop" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {[{ key: 'all', title: 'All' }, ...all].map((s) => {
                const on = active === s.key;
                return (
                  <TouchableOpacity key={s.key} onPress={() => setActive(s.key)} style={[styles.chip, on && styles.chipOn]} activeOpacity={0.7}>
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{s.title}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {sections.length === 0 ? <Text style={styles.none}>No formula matches “{term}”.</Text> : null}

            {sections.map((s) => {
              const st = styleOf(s.key);
              return (
                <View key={s.key} style={styles.section}>
                  <View style={styles.sectionHead}>
                    <View style={[styles.sectionIcon, { backgroundColor: st.bg }]}><Ionicons name={st.icon} size={18} color={st.fg} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sectionTitle}>{s.title} <Text style={[styles.count, { color: st.fg }]}>· {s.items.length}</Text></Text>
                      <Text style={styles.sectionSummary}>{s.summary}</Text>
                    </View>
                  </View>
                  {s.items.map((it) => <FormulaCard key={it.key} item={it} st={st} />)}
                </View>
              );
            })}
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: theme.radius, overflow: 'hidden', backgroundColor: theme.card, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, marginBottom: 12, ...theme.shadow },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: c.primary[700] },
  heroIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroSigma: { color: '#fff', fontSize: 22, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  heroSub: { color: c.primary[100], fontSize: 12, marginTop: 2, lineHeight: 16 },
  settings: { flexDirection: 'row', flexWrap: 'wrap' },
  setting: { width: '50%', paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.dark[100] },
  settingLabel: { fontSize: 10, fontWeight: '700', color: theme.textFaint, textTransform: 'uppercase', letterSpacing: 0.3 },
  settingValue: { fontSize: 13, fontWeight: '700', color: theme.text, marginTop: 2 },
  chips: { gap: 8, paddingVertical: 10, paddingRight: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: c.dark[100] },
  chipOn: { backgroundColor: c.dark[800] },
  chipText: { fontSize: 12.5, fontWeight: '600', color: c.dark[600] },
  chipTextOn: { color: '#fff' },
  none: { textAlign: 'center', color: theme.textFaint, paddingVertical: 32 },
  section: { marginTop: 8, marginBottom: 6 },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  sectionIcon: { width: 36, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: c.dark[900] },
  count: { fontSize: 13, fontWeight: '700' },
  sectionSummary: { fontSize: 12.5, color: theme.textMuted, marginTop: 2, lineHeight: 17 },
  card: { marginBottom: 10, gap: 10 },
  name: { fontSize: 15, fontWeight: '700', color: c.dark[900] },
  formula: { borderLeftWidth: 4, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8 },
  formulaText: { fontFamily: MONO, fontSize: 12.5, color: c.dark[900], lineHeight: 18 },
  plain: { fontSize: 13, color: c.dark[600], lineHeight: 19 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, borderRadius: 6, overflow: 'hidden' },
  tr: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.dark[100] },
  th: { backgroundColor: c.dark[50], borderTopWidth: 0 },
  td: { flex: 1, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12.5, color: c.dark[600] },
  thText: { fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase', color: theme.textMuted },
  tdStrong: { fontWeight: '700', color: c.dark[800] },
  example: { flexDirection: 'row', gap: 8, backgroundColor: c.dark[50], borderRadius: 6, padding: 10 },
  exampleText: { flex: 1, fontSize: 12.5, color: c.dark[700], lineHeight: 18 },
  exampleLabel: { fontWeight: '700', color: c.dark[800] },
  whereRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  whereChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, backgroundColor: theme.card },
  whereText: { fontSize: 11, fontWeight: '600', color: c.dark[600] },
});
