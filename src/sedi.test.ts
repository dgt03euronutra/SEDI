import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialState } from './data';
import { initSedi } from './sedi';
import type { SediRepository, SediState } from './models';

class MemoryRepository implements SediRepository {
  state = createInitialState();

  async load(): Promise<SediState> {
    return structuredClone(this.state);
  }

  async save(state: SediState): Promise<void> {
    this.state = structuredClone(state);
  }
}

describe('SEDI MVP', () => {
  let container: HTMLDivElement;
  let repository: MemoryRepository;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.replaceChildren(container);
    repository = new MemoryRepository();
    await initSedi(container, repository);
  });

  it('muestra solo el índice de UT hasta que se selecciona una unidad', () => {
    expect(container.querySelectorAll('.unit-nav')).toHaveLength(9);
    expect(container.querySelector('.unit-menu-page')).not.toBeNull();
    expect(container.textContent).not.toContain('SEN-01');
    container.querySelector<HTMLButtonElement>('[data-action="select-unit"][data-unit="A5401"]')?.click();
    expect(container.querySelector('.unit-page h1')?.textContent).toContain('A5401');
    expect(container.textContent).not.toContain('A5001');
    expect(container.querySelector('.unit-menu-page')).toBeNull();
  });

  it('activa una avería y registra una previsualización de cada canal elegido', async () => {
    container.querySelector<HTMLButtonElement>('[data-action="select-unit"][data-unit="A5001"]')?.click();
    container.querySelector<HTMLButtonElement>('[data-action="simulate"]')?.click();
    const form = container.querySelector<HTMLFormElement>('[data-form="simulate"]');
    expect(form).not.toBeNull();
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(repository.state.incidents.filter((incident) => !incident.resolved)).toHaveLength(2);
    expect(repository.state.notifications.slice(0, 2).map((notification) => notification.channel).sort()).toEqual(['SmartLink', 'Teams']);
    expect(container.textContent).toContain('Teams · AVISO SIMULADO');
    expect(container.textContent).toContain('SIMULADA');
  });

  it('no crea una incidencia si no se selecciona ningún canal de aviso', async () => {
    container.querySelector<HTMLButtonElement>('[data-action="select-unit"][data-unit="A5001"]')?.click();
    container.querySelector<HTMLButtonElement>('[data-action="simulate"]')?.click();
    const form = container.querySelector<HTMLFormElement>('[data-form="simulate"]');
    form?.querySelectorAll<HTMLInputElement>('input[name="channels"]').forEach((input) => { input.checked = false; });
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(repository.state.incidents).toHaveLength(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Selecciona al menos un canal');
  });

  it('persiste los cambios editados para la UT y su elemento', async () => {
    container.querySelector<HTMLButtonElement>('[data-action="select-unit"][data-unit="A5001"]')?.click();
    container.querySelector<HTMLButtonElement>('[data-action="edit-unit"]')?.click();
    const form = container.querySelector<HTMLFormElement>('[data-form="edit-unit"]');
    expect(form).not.toBeNull();
    const name = form?.querySelector<HTMLInputElement>('[name="unitTitle"]');
    if (!name) throw new Error('No se encontró el campo de nombre de UT');
    name.value = 'Transportador editado';
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(repository.state.units[0].title).toBe('Transportador editado');
    expect(container.querySelector('.unit-page h1')?.textContent).toContain('Transportador editado');
  });

  it('separa la ficha de componente del resumen de UT y guarda su edición', async () => {
    container.querySelector<HTMLButtonElement>('[data-action="select-unit"][data-unit="A5001"]')?.click();
    expect(container.querySelector('.unit-general-page')).not.toBeNull();
    container.querySelector<HTMLButtonElement>('[data-action="open-element"][data-element="a5001-mot01"]')?.click();
    expect(container.querySelector('.element-page h1')?.textContent).toContain('MOT-01');
    expect(container.querySelector('.unit-general-page')).toBeNull();
    expect(container.textContent).not.toContain('A5101');

    container.querySelector<HTMLButtonElement>('[data-action="edit-element"]')?.click();
    const form = container.querySelector<HTMLFormElement>('[data-form="edit-element"]');
    const name = form?.querySelector<HTMLInputElement>('[name="elementName"]');
    if (!name) throw new Error('No se encontró el campo de nombre del componente');
    name.value = 'Motor de prueba';
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(repository.state.units[0].elements[1].name).toBe('Motor de prueba');
    expect(container.querySelector('.element-page h1')?.textContent).toContain('Motor de prueba');
  });
});
