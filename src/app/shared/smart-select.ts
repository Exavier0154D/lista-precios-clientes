import {
  Component,
  computed,
  input,
  output,
  signal,
  ElementRef,
  inject,
  HostListener,
} from '@angular/core';

let nextId = 0;
const maxVisibleOptions = 60;
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
@Component({
  selector: 'app-smart-select',
  standalone: true,
  template: `
    <label [for]="id">{{ label() }}</label>
    <div class="control" [class.open]="opened()" [class.chosen]="!!value()">
      <span class="avatar" aria-hidden="true">{{ value() ? value().slice(0, 2) : '◎' }}</span>
      <input
        #field
        [id]="id"
        role="combobox"
        autocomplete="off"
        [attr.aria-expanded]="opened()"
        [attr.aria-controls]="id + '-list'"
        aria-autocomplete="list"
        [attr.aria-activedescendant]="
          opened() && filtered().length ? id + '-option-' + active() : null
        "
        [value]="opened() ? query() : value()"
        [placeholder]="opened() ? 'Escribe para buscar…' : placeholder()"
        (focus)="open()"
        (click)="open()"
        (input)="search(field.value)"
        (keydown)="key($event)"
      />
      <button
        type="button"
        tabindex="-1"
        [attr.aria-label]="'Abrir ' + label()"
        (click)="field.focus(); open()"
      >
        <span [class.rotated]="opened()">⌄</span>
      </button>
    </div>
    @if (opened()) {
      <div class="panel">
        <div class="panel-heading">
          {{ label() }} <span>{{ filtered().length }}{{ hasMore() ? '+' : '' }} opciones</span>
        </div>
        <div role="listbox" [id]="id + '-list'" [attr.aria-label]="label()">
          @for (option of filtered(); track option; let i = $index) {
            <div
              role="option"
              [id]="id + '-option-' + i"
              [attr.aria-selected]="value() === option"
              [class.highlighted]="active() === i"
              [class.selected]="value() === option"
              (mousedown)="$event.preventDefault()"
              (click)="choose(option)"
            >
              <span class="option-icon" aria-hidden="true">{{
                option ? option.slice(0, 2) : '◎'
              }}</span>
              <span>{{ option || placeholder() }}</span><b aria-hidden="true">{{
                value() === option ? '✓' : ''
              }}</b>
            </div>
          } @empty {
            <p>No hay coincidencias.</p>
          }
        </div>
        <small>
          @if (hasMore()) {
            Escribe más para afinar la búsqueda ·
          }
          ↑ ↓ para navegar · Enter para seleccionar
        </small>
      </div>
    }
  `,
  styleUrl: './smart-select.css',
})
export class SmartSelect {
  readonly label = input.required<string>();
  readonly options = input.required<string[]>();
  readonly value = input('');
  readonly placeholder = input('Todos');
  readonly allowAll = input(true);
  readonly valueChange = output<string>();
  readonly opened = signal(false);
  readonly query = signal('');
  readonly active = signal(0);
  readonly id = `selector-${nextId++}`;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly indexedOptions = computed(() =>
    this.options().map((value) => ({ value, search: normalize(value) })),
  );
  private readonly matches = computed(() => {
    const terms = normalize(this.query().trim()).split(/\s+/).filter(Boolean);
    const matches = (text: string) => terms.every((term) => text.includes(term));
    const visible: string[] = [];
    let hasMore = false;
    if (this.allowAll() && matches(normalize(this.placeholder()))) visible.push('');
    for (const option of this.indexedOptions()) {
      if (!matches(option.search)) continue;
      if (visible.length === maxVisibleOptions) {
        hasMore = true;
        break;
      }
      visible.push(option.value);
    }
    return { visible, hasMore };
  });
  readonly filtered = computed(() => this.matches().visible);
  readonly hasMore = computed(() => this.matches().hasMore);
  open() {
    if (!this.opened()) {
      this.query.set('');
      this.active.set(0);
      this.opened.set(true);
    }
  }
  search(value: string) {
    this.query.set(value);
    this.active.set(0);
  }
  choose(value: string) {
    this.valueChange.emit(value);
    this.opened.set(false);
    this.query.set('');
  }
  key(event: KeyboardEvent) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      this.opened.set(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Enter', 'Home', 'End'].includes(event.key)) return;
    if (!this.opened() && ['Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!this.opened()) {
      this.open();
      return;
    }
    const length = this.filtered().length;
    if (!length) return;
    if (event.key === 'Enter') {
      this.choose(this.filtered()[this.active()]);
      return;
    }
    this.active.update((i) =>
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? length - 1
          : (i + (event.key === 'ArrowDown' ? 1 : -1) + length) % length,
    );
    setTimeout(() =>
      this.host.nativeElement
        .querySelector(`#${this.id}-option-${this.active()}`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
  }
  @HostListener('document:click', ['$event']) outside(event: MouseEvent) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.opened.set(false);
  }
  @HostListener('focusout', ['$event']) blur(event: FocusEvent) {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node)) this.opened.set(false);
  }
}
