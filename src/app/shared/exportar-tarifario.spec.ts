import ExcelJS from 'exceljs';
import { crearExcelTarifario } from './exportar-tarifario';
import type { MaestroPrecio } from '../services/tarifario.service';

describe('Exportación XLSX', () => {
    it('genera un Excel legible con códigos de texto, números y nulos preservados', async () => {
        const row = {
            vendedor: 'FANNY CARPIO',
            cliente: 'LIRIS',
            producto: '=Producto de prueba',
            cod_barra: '0123456789012',
            periodo: '2026-11',
            pvp_sin_iva: null,
            pvp_con_iva: 1.25,
            descuento_pct: 20,
            costo_sin_iva: 0,
            costo_con_iva: 1,
            precio_afiliado_antes_iva: 0.85,
            precio_afiliado_mas_iva: 0.98,
        } as MaestroPrecio;
        const bytes = await crearExcelTarifario([row]);
        const book = new ExcelJS.Workbook();
        await book.xlsx.load(bytes);
        const sheet = book.getWorksheet('Tarifario')!;
        expect(sheet.rowCount).toBe(2);
        expect(sheet.getCell('D2').value).toBe('0123456789012');
        expect(sheet.getCell('C2').value).toBe('=Producto de prueba');
        expect(sheet.getCell('E2').value).toBeNull();
        expect(sheet.getCell('F2').value).toBe(1.25);
        expect(sheet.getCell('G2').value).toBe(0.2);
        expect(sheet.getCell('G2').numFmt).toBe('0.00%');
        expect(sheet.getCell('H2').value).toBe(0);
        expect(sheet.getCell('J2').value).toBe(0.85);
        expect(sheet.getCell('K2').value).toBe(0.98);
    });
});
