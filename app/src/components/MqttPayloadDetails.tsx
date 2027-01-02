import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MqttMessageLog } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { getErrorMessage } from '../utils/errors';
import { canUseJsonLinks, copyOrShareText, downloadJson, openJson } from '../utils/jsonExport';
import { getPayloadView, humanizeKey, PayloadSection } from '../utils/mqttPayload';

type Tab = 'table' | 'json' | 'raw';

const TAB_LABELS: Record<Tab, string> = { table: 'Table', json: 'JSON', raw: 'Raw' };

const getFileName = (log: MqttMessageLog): string => {
  const topic = log.topic.replace(/[^a-z\d]+/gi, '-').replace(/^-|-$/g, '');
  const time = new Date(log.receivedAt);
  const stamp = Number.isNaN(time.getTime())
    ? String(log.id)
    : time.toISOString().slice(0, 19).replace(/:/g, '-');
  return `${topic || 'mqtt'}-${stamp}.json`;
};

const SectionTable: React.FC<{ section: PayloadSection }> = ({ section }) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{section.title}</Text>
    <View style={styles.table}>
      <View style={[styles.row, styles.headingRow]}>
        {section.columns.map((column) => (
          <Text key={column} style={[styles.cell, styles.headingCell]}>{humanizeKey(column)}</Text>
        ))}
      </View>
      {section.rows.map((row, index) => (
        <View key={index} style={[styles.row, index % 2 === 1 && styles.alternateRow]}>
          {section.columns.map((column) => (
            <Text key={column} selectable style={styles.cell}>{row[column]}</Text>
          ))}
        </View>
      ))}
    </View>
  </View>
);

const MqttPayloadDetails: React.FC<{ log: MqttMessageLog }> = ({ log }) => {
  const view = useMemo(() => getPayloadView(log.rawPayload), [log.rawPayload]);
  const tabs: Tab[] = [
    ...(view.sections.length > 0 ? ['table' as const] : []),
    ...(view.isJson ? ['json' as const] : []),
    'raw',
  ];
  const [tab, setTab] = useState<Tab>(tabs[0]);
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
  const noun = view.isJson ? 'JSON' : 'text';

  const runAction = async (action: () => void | Promise<void>, success: string | null) => {
    try {
      await action();
      setNotice(success ? { text: success, failed: false } : null);
    } catch (error) {
      console.error('Error exporting MQTT payload:', getErrorMessage(error));
      setNotice({ text: `Unable to export the ${noun}. Select and copy the text instead.`, failed: true });
    }
  };

  const renderAction = (label: string, onPress: () => void) => (
    <TouchableOpacity style={styles.action} onPress={onPress} accessibilityRole="button">
      <Text style={styles.actionText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <View style={styles.tabs}>
          {tabs.map((name) => (
            <TouchableOpacity
              key={name}
              style={[styles.tab, tab === name && styles.selectedTab]}
              onPress={() => setTab(name)}
              accessibilityRole="button"
              accessibilityState={{ selected: tab === name }}
            >
              <Text style={[styles.tabText, tab === name && styles.selectedTabText]}>
                {TAB_LABELS[name]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.actions}>
          {renderAction(canUseJsonLinks ? `Copy ${noun}` : `Share ${noun}`, () => runAction(
            () => copyOrShareText(view.formattedJson),
            canUseJsonLinks ? 'Copied to clipboard.' : null
          ))}
          {canUseJsonLinks && view.isJson ? (
            <>
              {renderAction('Open JSON ↗', () => runAction(() => openJson(view.formattedJson), null))}
              {renderAction('Download', () => runAction(
                () => downloadJson(view.formattedJson, getFileName(log)),
                null
              ))}
            </>
          ) : null}
        </View>
      </View>
      {notice ? (
        <Text style={[styles.notice, notice.failed && styles.failedNotice]}>{notice.text}</Text>
      ) : null}
      <ScrollView style={styles.scroll}>
        {tab === 'table'
          ? view.sections.map((section, index) => <SectionTable key={index} section={section} />)
          : (
            <Text selectable style={styles.code}>
              {tab === 'json' ? view.formattedJson : log.rawPayload}
            </Text>
          )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flexShrink: 1, marginTop: spacing.md },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  tabs: { flexDirection: 'row', backgroundColor: colors.light, borderRadius: 8, padding: 2 },
  tab: { borderRadius: 6, paddingHorizontal: spacing.md, paddingVertical: 6 },
  selectedTab: { backgroundColor: colors.primary },
  tabText: { ...typography.tiny, color: colors.dark, fontWeight: 'bold' },
  selectedTabText: { color: colors.background },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  actionText: { ...typography.tiny, color: colors.primary, fontWeight: 'bold' },
  notice: { ...typography.tiny, color: colors.success, marginTop: spacing.sm },
  failedNotice: { color: colors.danger },
  scroll: { flexShrink: 1, marginTop: spacing.md },
  section: { marginBottom: spacing.md },
  sectionTitle: { ...typography.small, color: colors.dark, fontWeight: 'bold', marginBottom: spacing.xs },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  headingRow: { backgroundColor: colors.border },
  alternateRow: { backgroundColor: colors.light },
  cell: {
    ...typography.tiny,
    flex: 1,
    color: colors.dark,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  headingCell: { fontWeight: 'bold' },
  code: { color: colors.dark, fontFamily: 'monospace', fontSize: 12, lineHeight: 18 },
});

export default MqttPayloadDetails;
