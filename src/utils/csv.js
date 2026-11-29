export function downloadCsv(rows, name) {
  // cells starting with = + - @ are prefixed so spreadsheets do not run them as formulas
  const cell = (c) => `"${String(c ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(cell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); // BOM keeps Bangla readable in Excel
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}
