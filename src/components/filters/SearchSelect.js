import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Pressable, Modal, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import theme from '@/theme';

export default function SearchSelect({ label, value, options = [], onChange, placeholder = 'All', allLabel = 'All', clearable = true }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const current = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const t = term.trim().toLowerCase();
    return (t ? options.filter((o) => String(o.label).toLowerCase().includes(t)) : options).slice(0, 300);
  }, [term, options]);

  const close = () => { setOpen(false); setTerm(''); };
  const pick = (v) => { onChange(v); close(); };
  const rows = clearable ? [{ value: '', label: allLabel }, ...filtered] : filtered;

  return (
    <View style={{ flex: 1 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TouchableOpacity style={styles.field} onPress={() => setOpen(true)} activeOpacity={0.7}>
        <Text style={[styles.value, !current && styles.placeholder]} numberOfLines={1}>{current ? current.label : placeholder}</Text>
        <Text style={styles.caret}>▾</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={[styles.backdrop, { paddingTop: insets.top + 56 }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
          <View style={styles.sheet}>
            {label ? <Text style={styles.sheetTitle}>{label}</Text> : null}
            <View style={styles.searchWrap}>
              <Ionicons name="search-outline" size={15} color={theme.textFaint} />
              <TextInput
                style={styles.searchInput}
                value={term}
                onChangeText={setTerm}
                placeholder="Search…"
                placeholderTextColor={theme.textFaint}
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
            </View>
            <ScrollView style={{ maxHeight: Math.min(340, height * 0.38) }} keyboardShouldPersistTaps="handled">
              {rows.map((o) => {
                const active = o.value === (value || '');
                return (
                  <TouchableOpacity key={String(o.value) || '__all'} style={styles.option} onPress={() => pick(o.value)}>
                    <Text style={[styles.optionText, active && styles.optionActive]} numberOfLines={1}>{o.label}</Text>
                    {active ? <Text style={styles.check}>✓</Text> : null}
                  </TouchableOpacity>
                );
              })}
              {filtered.length === 0 ? <Text style={styles.empty}>No matches</Text> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 11, fontWeight: '700', color: theme.colors.dark[500], textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 6 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.card, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  value: { fontSize: 13.5, color: theme.text, fontWeight: '600', flex: 1 },
  placeholder: { color: theme.textMuted, fontWeight: '500' },
  caret: { fontSize: 12, color: theme.textMuted, marginLeft: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 16 },
  sheet: { backgroundColor: theme.card, borderRadius: 16, padding: 16, ...theme.shadow },
  sheetTitle: { fontSize: 13, fontWeight: '700', color: theme.colors.dark[500], textTransform: 'uppercase', marginBottom: 8 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, borderRadius: 8, paddingHorizontal: 10, marginBottom: 6, backgroundColor: theme.colors.dark[50] },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 14, color: theme.text },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.dark[100] },
  optionText: { fontSize: 15, color: theme.text, flex: 1 },
  optionActive: { color: theme.colors.primary[600], fontWeight: '700' },
  check: { color: theme.colors.primary[600], fontWeight: '700', fontSize: 15, marginLeft: 8 },
  empty: { fontSize: 13, color: theme.textFaint, paddingVertical: 12, textAlign: 'center' },
});
