type FeedbackExportItem = {
  vote: number;
  feedback: string | null;
  category: string | null;
  input: string;
  output: string;
  createdAt: string;
};

function escapeCSVField(field: string | null | number): string {
  if (field === null) return "";
  const stringValue = String(field);
  if (
    stringValue.includes(",") ||
    stringValue.includes('"') ||
    stringValue.includes("\n")
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

export function generateFeedbackCSV(data: FeedbackExportItem[]): string {
  const headers = [
    "vote",
    "feedback",
    "category",
    "input",
    "output",
    "createdAt",
  ];
  const headerRow = headers.join(",");

  const dataRows = data.map((item) =>
    [
      escapeCSVField(item.vote === 1 ? "positive" : "negative"),
      escapeCSVField(item.feedback),
      escapeCSVField(item.category),
      escapeCSVField(item.input),
      escapeCSVField(item.output),
      escapeCSVField(item.createdAt),
    ].join(",")
  );

  return [headerRow, ...dataRows].join("\n");
}

export function downloadCSV(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
