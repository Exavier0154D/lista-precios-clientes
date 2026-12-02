import ExcelJS from 'exceljs';
import type { MaestroPrecio } from '../services/tarifario.service';

export async function crearExcelTarifario(rows: readonly MaestroPrecio[]) {
    const book = new ExcelJS.Workbook();
    book.creator = 'Healthy Drinks';
    const sheet = book.addWorksheet('Tarifario', { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = [
        { header: 'VENDEDOR', key: 'vendedor', width: 25 },
        { header: 'CLIENTE', key: 'cliente', width: 30 },
        { header: 'PRODUCTO', key: 'producto', width: 44 },
        { header: 'CÓDIGO DE BARRAS', key: 'cod_barra', width: 22 },
        { header: 'PVP SIN IVA', key: 'pvp_sin_iva', width: 17 },
        { header: 'PVP CON IVA', key: 'pvp_con_iva', width: 17 },
        { header: 'DESCUENTO', key: 'descuento_pct', width: 17 },
        { header: 'COSTO CLIENTE ANTES DE IVA', key: 'costo_sin_iva', width: 31 },
        { header: 'COSTO CLIENTE MAS IVA', key: 'costo_con_iva', width: 28 },
        { header: 'PRECIO AFILIADO ANTES DE IVA', key: 'precio_afiliado_antes_iva', width: 34 },
        { header: 'PRECIO AFILIADO MAS IVA', key: 'precio_afiliado_mas_iva', width: 31 },
    ];
    for (const row of rows)
        sheet.addRow({
            ...row,
            descuento_pct: row.descuento_pct === null ? null : row.descuento_pct / 100,
        });
    sheet.getColumn('cod_barra').numFmt = '@';
    sheet.getColumn('descuento_pct').numFmt = '0.00%';
    for (const key of [
        'pvp_sin_iva',
        'pvp_con_iva',
        'costo_sin_iva',
        'costo_con_iva',
        'precio_afiliado_antes_iva',
        'precio_afiliado_mas_iva',
    ])
        sheet.getColumn(key).numFmt = '"$"#,##0.00##';
    const header = sheet.getRow(1);
    header.height = 28;
    header.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7952FF' } };
        cell.alignment = { vertical: 'middle' };
    });
    sheet.autoFilter = { from: 'A1', to: `K${rows.length + 1}` };
    return book.xlsx.writeBuffer();
}
