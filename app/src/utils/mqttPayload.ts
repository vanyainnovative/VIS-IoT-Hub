export type PayloadRow = Record<string, string>;

export interface PayloadSection {
  title: string;
  columns: string[];
  rows: PayloadRow[];
}

export interface PayloadView {
  isJson: boolean;
  formattedJson: string;
  sections: PayloadSection[];
}

const DECIMAL_COLUMN = 'decimal';
const HEX_PATTERN = /^0x[\da-f]+$/i;

const isObject = (value: unknown): value is Record<string, unknown> => (
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)
);

const toText = (value: unknown): string => {
  if (value === null || value === undefined) return '-';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

export const humanizeKey = (key: string): string => {
  const words = key.replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
};

const parseJson = (rawPayload: string): { value: unknown } | null => {
  // Mobile keyboards can replace JSON quotes with typographic smart quotes.
  for (const candidate of [rawPayload, rawPayload.replace(/[“”]/g, '"')]) {
    try {
      return { value: JSON.parse(candidate) };
    } catch {
      // Try the next candidate.
    }
  }
  return null;
};

const fieldsSection = (title: string, fields: [string, unknown][]): PayloadSection => ({
  title,
  columns: ['field', 'value'],
  rows: fields.map(([key, value]) => ({ field: humanizeKey(key), value: toText(value) })),
});

const arraySection = (title: string, items: unknown[]): PayloadSection => {
  if (!items.every(isObject)) {
    return {
      title,
      columns: ['index', 'value'],
      rows: items.map((item, index) => ({ index: String(index), value: toText(item) })),
    };
  }

  const columns = Array.from(new Set(items.flatMap((item) => Object.keys(item))));
  const hasHexValue = !columns.includes(DECIMAL_COLUMN)
    && items.some((item) => HEX_PATTERN.test(toText(item.value)));
  return {
    title,
    columns: hasHexValue ? [...columns, DECIMAL_COLUMN] : columns,
    rows: items.map((item) => {
      const row: PayloadRow = {};
      columns.forEach((column) => { row[column] = toText(item[column]); });
      if (hasHexValue) {
        row[DECIMAL_COLUMN] = HEX_PATTERN.test(row.value) ? String(Number(row.value)) : '-';
      }
      return row;
    }),
  };
};

export const getPayloadView = (rawPayload: string): PayloadView => {
  const parsed = parseJson(rawPayload);
  if (!parsed) return { isJson: false, formattedJson: rawPayload, sections: [] };

  const { value } = parsed;
  const sections: PayloadSection[] = [];
  if (Array.isArray(value)) {
    if (value.length > 0) sections.push(arraySection('Items', value));
  } else if (isObject(value)) {
    const entries = Object.entries(value);
    const simpleFields = entries.filter(([, field]) => !isObject(field) && !Array.isArray(field));
    if (simpleFields.length > 0) sections.push(fieldsSection('Details', simpleFields));
    entries.forEach(([key, field]) => {
      if (Array.isArray(field) && field.length > 0) {
        sections.push(arraySection(humanizeKey(key), field));
      } else if (isObject(field) && Object.keys(field).length > 0) {
        sections.push(fieldsSection(humanizeKey(key), Object.entries(field)));
      }
    });
  } else {
    sections.push(fieldsSection('Details', [['value', value]]));
  }

  return { isJson: true, formattedJson: JSON.stringify(value, null, 2), sections };
};

export interface SummaryGroup {
  title: string | null;
  items: { label: string; value: string }[];
}

// Short name/value pairs for the log list: header bytes and registers for a frame, else simple fields.
export const getPayloadSummary = (view: PayloadView): SummaryGroup[] => {
  const frameGroups = view.sections
    .filter(({ title, columns }) => (
      ['Header', 'Registers'].includes(title) && columns.includes('name') && columns.includes('value')
    ))
    .map(({ title, rows }) => ({
      title,
      items: rows.map((row) => ({ label: row.name, value: row.value })),
    }))
    .sort((left, right) => left.title.localeCompare(right.title));
  if (frameGroups.length > 0) return frameGroups;

  const details = view.sections.find((section) => section.columns[0] === 'field');
  return details
    ? [{ title: null, items: details.rows.map((row) => ({ label: row.field, value: row.value })) }]
    : [];
};
