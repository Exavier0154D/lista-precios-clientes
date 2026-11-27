import { TestBed } from '@angular/core/testing';
import { SmartSelect } from './smart-select';

describe('SmartSelect', () => {
  function setup() {
    const fixture = TestBed.createComponent(SmartSelect);
    fixture.componentRef.setInput('label', 'Vendedor');
    fixture.componentRef.setInput('options', ['FANNY CARPIO', 'JOSÉ']);
    fixture.detectChanges();
    return fixture;
  }
  it('permite buscar sin acentos y seleccionar con Enter', () => {
    const fixture = setup();
    const c = fixture.componentInstance;
    let selected = '';
    c.valueChange.subscribe(v => selected = v);
    c.open(); c.search('jose');
    expect(c.filtered()).toEqual(['JOSÉ']);
    c.key(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(selected).toBe('JOSÉ');
    expect(c.opened()).toBe(false);
  });
  it('Escape cierra sin modificar la selección', () => {
    const fixture = setup();
    fixture.componentRef.setInput('value', 'FANNY CARPIO');
    const c = fixture.componentInstance;
    c.open(); c.search('otro');
    expect(c.filtered()).toEqual([]);
    c.key(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(c.opened()).toBe(false);
    expect(c.value()).toBe('FANNY CARPIO');
  });
  it('reinicia la búsqueda al abrir y actualiza las opciones dependientes', () => {
    const fixture = setup();
    const c = fixture.componentInstance;
    c.open(); c.search('fanny'); c.choose('FANNY CARPIO'); c.open();
    fixture.componentRef.setInput('options', ['DIGNA SALTOS']);
    fixture.componentRef.setInput('allowAll', false);
    expect(c.filtered()).toEqual(['DIGNA SALTOS']);
  });
});
