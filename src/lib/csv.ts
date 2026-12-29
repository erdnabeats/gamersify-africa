export function saveCsv(file: { filename: string; csv: string }) {
  // The mark at the start makes Excel read accented names correctly.
  const url = URL.createObjectURL(new Blob(['\uFEFF', file.csv], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: file.filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
