import { Expense } from '../models/expense.model';

export async function exportExpensesExcel(rows: Expense[], filename = 'expenses.xlsx') {
  const mod: any = await import('exceljs'); 
  const wb = new (mod.default ?? mod).Workbook();
  const ws = wb.addWorksheet('Expenses');

  ws.columns = [
    { header: 'Date', key: 'date', width: 14, style: { numFmt: 'dd-mmm-yyyy' } },
    { header: 'Title', key: 'title', width: 28 },
    { header: 'Category', key: 'category', width: 14 },
    { header: 'Amount', key: 'amount', width: 14, style: { numFmt: '#,##0.00' } },
    { header: 'Note', key: 'note', width: 30 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  rows.forEach(e => {
    const [y, m, d] = e.date.split('-').map(Number);
    ws.addRow({ date: new Date(Date.UTC(y, m - 1, d)), title: e.title, category: e.category, amount: e.amount, note: e.note ?? '' });
  });

  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}