import { IndexedDbSediRepository } from './database';
import type {
  ElementData,
  Incident,
  NotificationChannel,
  SediRepository,
  SediState,
  SimulatedNotification,
  TechnicalDocument,
  UnitData,
} from './models';

type DialogMode = 'simulate' | 'edit-unit' | 'edit-element' | null;

const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const formatTime = (value: string): string => new Intl.DateTimeFormat('es-ES', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
}).format(new Date(value));

const isPdf = (url: string): boolean => url.startsWith('data:application/pdf') || /\.pdf(?:$|[?#])/i.test(url);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer el archivo seleccionado.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

function getGeneralPlans(unit: UnitData): TechnicalDocument[] {
  return unit.generalPlans?.length ? unit.generalPlans : [{
    id: `${unit.id.toLowerCase()}-plan-general`,
    title: `Esquema general de control · ${unit.id}`,
    description: unit.planDescription,
    url: unit.planUrl,
  }];
}

function renderDocument(url: string, title: string): string {
  return isPdf(url)
    ? `<iframe class="document-frame" title="${escapeHtml(title)}" src="${escapeHtml(url)}"></iframe>`
    : `<img class="plan-image" src="${escapeHtml(url)}" alt="${escapeHtml(title)}" />`;
}

export async function initSedi(container: HTMLElement, repository: SediRepository = new IndexedDbSediRepository()): Promise<void> {
  let state: SediState;
  try {
    state = await repository.load();
  } catch (error) {
    container.innerHTML = `<main class="boot-error"><p class="eyebrow">SEDI · BASE LOCAL</p><h1>No se pudo abrir la base local</h1><p>${escapeHtml(error instanceof Error ? error.message : 'Error desconocido')}</p><button class="button button--primary" type="button" data-action="reload">Reintentar</button></main>`;
    container.addEventListener('click', () => window.location.reload(), { once: true });
    return;
  }

  let activeUnitId: string | null = null;
  let activeElementId: string | null = null;
  let dialog: DialogMode = null;
  let errorMessage = '';
  let toastMessage = '';
  let toastTimeout: number | undefined;

  const unit = (): UnitData | undefined => state.units.find((item) => item.id === activeUnitId);
  const selectedElement = (): ElementData | undefined => unit()?.elements.find((item) => item.id === activeElementId);
  const unitIncidents = (unitId: string): Incident[] => state.incidents
    .filter((incident) => incident.unitId === unitId)
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  const elementIncidents = (unitId: string, elementId: string): Incident[] => unitIncidents(unitId)
    .filter((incident) => incident.elementId === elementId);
  const unresolvedFor = (unitId: string, elementId?: string): Incident[] => state.incidents
    .filter((incident) => incident.unitId === unitId && !incident.resolved && (!elementId || incident.elementId === elementId));
  const currentFault = (): Incident | undefined => activeUnitId && activeElementId
    ? unresolvedFor(activeUnitId, activeElementId)[0]
    : undefined;

  const renderMenu = (): string => `<div class="app-shell app-shell--menu">
    <aside class="sidebar sidebar--menu">
      <a class="brand" href="#" aria-label="SEDI inicio"><span class="brand__mark">S</span><span>SEDI<span class="brand__accent">.</span></span></a>
      <div class="sidebar-project"><span>PROYECTO ACTIVO</span><strong>Advenion</strong><small>Simulador de mantenimiento</small></div>
      <nav class="unit-navigation" aria-label="Unidades de trabajo">
        <div class="nav-heading"><span>MANTENIMIENTO · UNIDADES</span><span>${state.units.length.toString().padStart(2, '0')}</span></div>
        ${state.units.map((item) => {
          const openCount = unresolvedFor(item.id).length;
          return `<button type="button" class="unit-nav" data-action="select-unit" data-unit="${escapeHtml(item.id)}">
            <span class="unit-nav__state ${openCount ? 'unit-nav__state--fault' : ''}"></span>
            <span class="unit-nav__identity"><strong>${escapeHtml(item.id)}</strong><small>${escapeHtml(item.title)}</small></span>
            ${openCount ? `<span class="unit-nav__count" aria-label="${openCount} incidencias abiertas">${openCount}</span>` : '<span class="unit-nav__arrow">↗</span>'}
          </button>`;
        }).join('')}
      </nav>
      <div class="sidebar-bottom"><div class="local-status"><i></i><span>Base local activa</span><span class="local-status__tag">IndexedDB</span></div><span class="sidebar-version">SEDI · MVP 0.1</span></div>
    </aside>
    <main class="main-content main-content--menu">
      <header class="topbar"><div class="breadcrumbs"><span>Advenion</span><b>/</b><strong>Mantenimiento</strong></div><span class="environment-pill"><i></i> SIMULACIÓN LOCAL</span></header>
      <section class="unit-menu-page">
        <div class="menu-welcome"><span class="menu-index">01 / SELECCIÓN DE UNIDAD</span><p class="eyebrow">SISTEMA DE MANTENIMIENTO · ADVENION</p><h1>¿En qué unidad<br />vas a trabajar?</h1><p>Selecciona una UT en el menú lateral para consultar su ubicación, componentes, planos e incidencias. La vista de cada unidad contiene únicamente su propia información.</p><div class="menu-guide"><span><i>1</i> Selecciona la UT</span><span><i>2</i> Localiza el problema</span><span><i>3</i> Sigue la diagnosis</span></div></div>
        <div class="menu-illustration"><img src="./images/installation.svg" alt="" /><span>ÁREA DE MANTENIMIENTO <b>·</b> PROYECTO ADVENION</span></div>
      </section>
      <footer class="app-footer"><span>SEDI <i>·</i> Sistema de exploración y diagnosis industrial</span><span>Selecciona una UT para comenzar</span></footer>
    </main>
  </div>`;

  const renderUnitPage = (currentUnit: UnitData): string => {
    const history = unitIncidents(currentUnit.id);
    const activeFaults = unresolvedFor(currentUnit.id);
    const generalPlans = getGeneralPlans(currentUnit);
    const faultPanel = activeFaults.length
      ? `<section class="unit-alerts" aria-labelledby="unit-alert-heading"><div class="unit-alerts__heading"><span class="alert-pulse">!</span><div><p class="eyebrow">ATENCIÓN · ESTA UT</p><h2 id="unit-alert-heading">${activeFaults.length} ${activeFaults.length === 1 ? 'incidencia activa' : 'incidencias activas'}</h2></div></div><div class="unit-alerts__list">${activeFaults.map((incident) => {
        const element = currentUnit.elements.find((item) => item.id === incident.elementId);
        return `<button type="button" class="unit-alert-row" data-action="open-element" data-element="${escapeHtml(incident.elementId)}"><span class="unit-alert-row__code">${escapeHtml(element?.tag ?? 'UT')}</span><span class="unit-alert-row__copy"><strong>${escapeHtml(incident.title)}</strong><small>${escapeHtml(element?.name ?? currentUnit.title)} · ${escapeHtml(incident.severity)}</small></span><span class="unit-alert-row__open">Abrir guía ↗</span></button>`;
      }).join('')}</div></section>`
      : `<section class="unit-clear-state"><span class="clear-state-icon">✓</span><div><strong>Sin averías simuladas en esta UT</strong><small>Puedes consultar recursos o simular una incidencia en uno de sus componentes.</small></div><button type="button" class="text-button" data-action="simulate">Simular avería ↗</button></section>`;

    return `<div class="detail-shell">
      <header class="detail-topbar"><button class="back-button" type="button" data-action="back-to-menu"><span>←</span> Listado de UT</button><div class="breadcrumbs"><span>Advenion</span><b>/</b><span>Mantenimiento</span><b>/</b><strong>${escapeHtml(currentUnit.id)}</strong></div><span class="environment-pill"><i></i> SIMULACIÓN LOCAL</span></header>
      <main class="unit-page unit-general-page">
        <section class="page-heading"><div><p class="eyebrow">NIVEL 1 · UNIDAD DE TRABAJO <span>·</span> ${escapeHtml(currentUnit.line)}</p><h1>${escapeHtml(currentUnit.id)} <span>${escapeHtml(currentUnit.title)}</span></h1><p class="page-subtitle">${escapeHtml(currentUnit.area)} <span>·</span> Información exclusiva de esta UT</p></div><div class="heading-actions"><button class="button button--quiet" type="button" data-action="edit-unit">Editar UT <span aria-hidden="true">✎</span></button><button class="button button--primary" type="button" data-action="simulate"><span class="button-plus">＋</span> Simular avería</button></div></section>
        <section class="unit-summary" aria-label="Resumen de la unidad"><div><small>ESTADO DE LA UT</small><strong class="${activeFaults.length ? 'status-text--fault' : 'status-text--ok'}"><i></i>${activeFaults.length ? 'Requiere atención' : 'Sin incidencias activas'}</strong></div><div><small>COMPONENTES</small><strong>${currentUnit.elements.length.toString().padStart(2, '0')} <span>en esta UT</span></strong></div><div><small>HISTÓRICO LOCAL</small><strong>${history.length} <span>${history.length === 1 ? 'incidencia registrada' : 'incidencias registradas'}</span></strong></div></section>
        ${faultPanel}
        <section class="guide-list" aria-label="Información general de la UT">
          <details class="guide-disclosure" open><summary><span class="guide-step">01</span><span class="guide-summary-copy"><strong>Ubicación física de la UT</strong><small>Identifica dónde se encuentra la unidad en planta</small></span><span class="disclosure-hint">Ver ubicación</span></summary><div class="guide-disclosure__body"><div class="unit-location"><div class="installation-visual"><img src="${escapeHtml(currentUnit.image)}" alt="Vista genérica de la instalación de ${escapeHtml(currentUnit.id)}" /><span class="visual-caption">IMAGEN GENÉRICA · REFERENCIA DE INSTALACIÓN</span></div><div class="detail-copy"><p class="detail-label">LOCALIZACIÓN EN PLANTA</p><h3>${escapeHtml(currentUnit.area)}</h3><p>${escapeHtml(currentUnit.location)}</p><p class="detail-note">Confirma la posición real de la UT antes de intervenir. La imagen se puede sustituir desde «Editar UT».</p></div></div></div></details>
          <details class="guide-disclosure" open><summary><span class="guide-step">02</span><span class="guide-summary-copy"><strong>Componentes de ${escapeHtml(currentUnit.id)}</strong><small>Selecciona un componente para abrir su ficha y guía de actuación</small></span><span class="disclosure-hint">${currentUnit.elements.length} componentes</span></summary><div class="guide-disclosure__body"><div class="unit-component-list">${currentUnit.elements.map((element) => {
            const elementFault = unresolvedFor(currentUnit.id, element.id)[0];
            return `<button type="button" class="unit-component" data-action="open-element" data-element="${escapeHtml(element.id)}"><span class="unit-component__image"><img src="${escapeHtml(element.image)}" alt="" /></span><span class="unit-component__identity"><strong>${escapeHtml(element.tag)} <i class="${elementFault ? 'component-state--fault' : 'component-state--ok'}"></i></strong><small>${escapeHtml(element.name)}</small></span>${elementFault ? `<span class="unit-component__alert">AVERÍA</span>` : '<span class="unit-component__arrow">Ver ficha ↗</span>'}</button>`;
          }).join('')}</div></div></details>
          <details class="guide-disclosure"><summary><span class="guide-step">03</span><span class="guide-summary-copy"><strong>Planos generales de la UT</strong><small>Documentación que aplica a toda la unidad</small></span><span class="disclosure-hint">${generalPlans.length} ${generalPlans.length === 1 ? 'plano' : 'planos'}</span></summary><div class="guide-disclosure__body"><div class="document-list">${generalPlans.map((plan) => `<details class="document-disclosure"><summary><span class="document-symbol">PDF</span><span><strong>${escapeHtml(plan.title)}</strong><small>${escapeHtml(plan.description)}</small></span><span class="document-type">${isPdf(plan.url) ? 'PDF' : 'VISTA PREVIA'}</span></summary><div class="document-preview">${renderDocument(plan.url, plan.title)}</div></details>`).join('')}</div></div></details>
          <details class="guide-disclosure"><summary><span class="guide-step">04</span><span class="guide-summary-copy"><strong>Histórico de incidencias de la UT</strong><small>Registro limitado a ${escapeHtml(currentUnit.id)}</small></span><span class="disclosure-hint">${history.length} registros</span></summary><div class="guide-disclosure__body">${renderIncidentList(history, currentUnit)}</div></details>
        </section>
        <p class="data-disclaimer">Datos e imágenes genéricos para MVP · Confirma la documentación y consignación real antes de intervenir.</p>
      </main>
    </div>`;
  };

  const renderIncidentList = (incidents: Incident[], currentUnit: UnitData, scope: 'unit' | 'component' = 'unit'): string => incidents.length
    ? `<div class="history-list">${incidents.map((incident) => {
      const element = currentUnit.elements.find((item) => item.id === incident.elementId);
      const channels = state.notifications.filter((notification) => notification.incidentId === incident.id);
      return `<article class="history-row"><span class="history-dot ${incident.resolved ? 'history-dot--resolved' : 'history-dot--active'}"></span><div class="history-row__copy"><p class="detail-label">${escapeHtml(formatTime(incident.createdAt))} · ${escapeHtml(incident.severity.toUpperCase())}</p><h3>${escapeHtml(incident.title)}</h3><p>${escapeHtml(element?.tag ?? currentUnit.id)} · ${escapeHtml(element?.name ?? currentUnit.title)} · ${escapeHtml(incident.description)}</p>${channels.length ? `<div class="incident-channels">${channels.map((notification) => `<span>${notification.channel === 'SmartLink' ? 'SL' : 'T'} · ${escapeHtml(notification.channel)} · AVISO SIMULADO</span>`).join('')}</div>` : ''}${incident.resolved ? '<span class="resolved-label">Resuelta</span>' : `<button class="text-button" type="button" data-action="open-element" data-element="${escapeHtml(incident.elementId)}">Abrir ficha del componente ↗</button>`}</div><span class="incident-state ${incident.resolved ? 'incident-state--resolved' : ''}">${incident.resolved ? 'RESUELTA' : 'ABIERTA'}</span></article>`;
    }).join('')}</div>`
    : `<p class="empty-note">${scope === 'component' ? 'Este componente todavía no tiene incidencias registradas.' : 'Esta UT todavía no tiene incidencias registradas.'}</p>`;

  const renderElementPage = (currentUnit: UnitData, element: ElementData): string => {
    const history = elementIncidents(currentUnit.id, element.id);
    const fault = currentFault();
    const schemeUrl = element.schemeUrl ?? './images/electrical-plan.svg';
    const schemeDescription = element.schemeDescription ?? `Esquema de conexiones genérico de ${element.tag}.`;
    const route = element.cable.split(' · ');
    const diagnosisSteps = element.diagnosis.split('\n').map((step) => step.replace(/^\d+\.\s*/, ''));

    return `<div class="detail-shell">
      <header class="detail-topbar"><button class="back-button" type="button" data-action="back-to-unit"><span>←</span> UT ${escapeHtml(currentUnit.id)}</button><div class="breadcrumbs"><span>Advenion</span><b>/</b><button type="button" data-action="back-to-menu">Mantenimiento</button><b>/</b><button type="button" data-action="back-to-unit">${escapeHtml(currentUnit.id)}</button><b>/</b><strong>${escapeHtml(element.tag)}</strong></div><span class="environment-pill"><i></i> GUÍA DE COMPONENTE</span></header>
      <main class="unit-page element-page">
        <section class="page-heading"><div><p class="eyebrow">NIVEL 2 · COMPONENTE DE ${escapeHtml(currentUnit.id)}</p><h1>${escapeHtml(element.tag)} <span>${escapeHtml(element.name)}</span></h1><p class="page-subtitle">${escapeHtml(currentUnit.title)} <span>·</span> ${escapeHtml(currentUnit.area)}</p></div><div class="heading-actions"><button class="button button--quiet" type="button" data-action="edit-element">Editar componente <span aria-hidden="true">✎</span></button><button class="button button--primary" type="button" data-action="simulate"><span class="button-plus">＋</span> Simular avería</button></div></section>
        ${fault ? `<section class="component-fault ${fault.severity === 'Crítica' ? 'component-fault--critical' : ''}"><span class="component-fault__icon">!</span><div><p class="detail-label">PROBLEMA DETECTADO · ${escapeHtml(fault.severity.toUpperCase())}</p><h2>${escapeHtml(fault.title)}</h2><p>${escapeHtml(fault.description)}</p><div class="incident-channels">${state.notifications.filter((notification) => notification.incidentId === fault.id).map((notification) => `<span>${notification.channel === 'SmartLink' ? 'SL' : 'T'} · ${escapeHtml(notification.channel)} · AVISO SIMULADO</span>`).join('')}</div></div><span class="fault-banner__state">SIMULADA</span></section>` : `<section class="component-ok"><i></i><span>Sin avería simulada en <strong>${escapeHtml(element.tag)}</strong></span><button class="text-button" type="button" data-action="simulate">Simular avería ↗</button></section>`}
        <div class="guide-intro"><div><span class="guide-intro__eyebrow">ASISTENTE DE INTERVENCIÓN</span><strong>Sigue estos pasos en orden</strong></div><div class="guide-progress"><span class="${fault ? 'guide-progress__active' : ''}">01 Localiza</span><i></i><span>02 Comprueba</span><i></i><span>03 Resuelve</span></div></div>
        <section class="guide-list component-guide" aria-label="Guía de actuación para el componente">
          <details class="guide-disclosure" open><summary><span class="guide-step">01</span><span class="guide-summary-copy"><strong>Ubicación física del componente</strong><small>Encuentra el elemento exacto antes de intervenir</small></span><span class="disclosure-hint">Localizar</span></summary><div class="guide-disclosure__body"><div class="element-location"><div class="element-photo"><img src="${escapeHtml(element.image)}" alt="Imagen genérica de ${escapeHtml(element.name)}" /><span>IMAGEN DE REFERENCIA · ${escapeHtml(element.tag)}</span></div><div class="detail-copy"><p class="detail-label">POSICIÓN EN ${escapeHtml(currentUnit.id)}</p><h3>${escapeHtml(element.name)}</h3><p>${escapeHtml(element.location)}</p><p class="detail-note">Confirma la etiqueta física del componente. La ilustración es genérica y se puede sustituir desde «Editar componente».</p></div></div></div></details>
          <details class="guide-disclosure"><summary><span class="guide-step">02</span><span class="guide-summary-copy"><strong>Esquema eléctrico concreto</strong><small>Consulta el circuito asociado a ${escapeHtml(element.tag)}</small></span><span class="disclosure-hint">${isPdf(schemeUrl) ? 'PDF' : 'Plano'}</span></summary><div class="guide-disclosure__body"><div class="element-scheme"><div class="document-heading"><div><p class="detail-label">PLANO DE COMPONENTE</p><h3>${escapeHtml(element.tag)} · ${escapeHtml(currentUnit.id)}</h3></div><span class="document-type">${isPdf(schemeUrl) ? 'PDF' : 'ESQUEMA GENÉRICO'}</span></div><div class="plan-viewer">${renderDocument(schemeUrl, `Esquema de ${element.tag}`)}<span class="plan-focus ${fault ? 'plan-focus--fault' : ''}">FOCO · ${escapeHtml(element.tag)}</span></div><p class="detail-note">${escapeHtml(schemeDescription)} Si tienes el plano aprobado, cárgalo en «Editar componente».</p></div></div></details>
          <details class="guide-disclosure"><summary><span class="guide-step">03</span><span class="guide-summary-copy"><strong>Fabricante, referencia y manual</strong><small>Identifica la pieza antes de solicitar o sustituir</small></span><span class="disclosure-hint">Ficha técnica</span></summary><div class="guide-disclosure__body"><div class="spec-grid"><article class="spec-card"><p class="detail-label">FABRICANTE</p><h3>${escapeHtml(element.manufacturer)}</h3><p>${escapeHtml(element.type)}</p></article><article class="spec-card"><p class="detail-label">REFERENCIA EXTERNA</p><h3 class="mono-value">${escapeHtml(element.externalReference)}</h3><p>Identificación del fabricante</p></article><article class="manual-card"><div class="manual-icon">PDF</div><div><p class="detail-label">MANUAL DEL ELEMENTO</p><h3>${element.manualUrl ? 'Manual cargado' : 'Ficha técnica genérica'}</h3><p>${escapeHtml(element.manual)}</p>${element.manualUrl ? `<button class="text-button" type="button" data-action="view-manual">Abrir manual ↗</button>` : ''}</div></article></div></div></details>
          <details class="guide-disclosure"><summary><span class="guide-step">04</span><span class="guide-summary-copy"><strong>Cableado y recorrido en cuadro</strong><small>Número de cable, bornero y recorrido orientativo</small></span><span class="disclosure-hint">${escapeHtml(route[0] ?? 'Cableado')}</span></summary><div class="guide-disclosure__body"><div class="wiring-content"><div class="wiring-number"><span>IDENTIFICACIÓN</span><strong>${escapeHtml(route[0] ?? element.cable)}</strong><small>${escapeHtml(route[1] ?? '')}</small></div><div class="wiring-route"><p class="detail-label">RECORRIDO ORIENTATIVO · ${escapeHtml(currentUnit.id)}</p><div class="route-line"><span>${escapeHtml(element.tag)}</span><i></i><span>Canaleta de campo</span><i></i><span>Cuadro ${escapeHtml(currentUnit.id)}</span></div><p class="detail-note">Numeración genérica. Confirma el cable y el borne en campo antes de desconectar.</p></div></div></div></details>
          <details class="guide-disclosure" ${fault ? 'open' : ''}><summary><span class="guide-step">05</span><span class="guide-summary-copy"><strong>Variables PLC y alarmas relacionadas</strong><small>Comprueba la señal y el estado lógico del componente</small></span><span class="disclosure-hint">PLC · Alarmas</span></summary><div class="guide-disclosure__body"><div class="plc-content"><div class="plc-variable"><span>VARIABLE PLC</span><strong>${escapeHtml(element.plcVariable)}</strong><span class="plc-value ${fault ? 'plc-value--fault' : ''}"><i></i>${fault ? 'ALARMA ACTIVA' : 'SIN ALARMA SIMULADA'}</span></div><div class="plc-alarm"><p class="detail-label">ALARMA ASOCIADA</p><h3>${escapeHtml(element.alarm.split(' · ')[0] ?? '')}</h3><p>${escapeHtml(element.alarm.split(' · ')[1] ?? element.alarm)}</p></div></div></div></details>
          <details class="guide-disclosure"><summary><span class="guide-step">06</span><span class="guide-summary-copy"><strong>Histórico de este componente</strong><small>Incidencias limitadas a ${escapeHtml(element.tag)} en ${escapeHtml(currentUnit.id)}</small></span><span class="disclosure-hint">${history.length} registros</span></summary><div class="guide-disclosure__body">${renderIncidentList(history, currentUnit, 'component')}</div></details>
          <details class="guide-disclosure guide-disclosure--diagnosis" ${fault ? 'open' : ''}><summary><span class="guide-step">07</span><span class="guide-summary-copy"><strong>Diagnosis y resolución</strong><small>Comprueba el problema de forma segura, paso a paso</small></span><span class="disclosure-hint">Procedimiento</span></summary><div class="guide-disclosure__body"><div class="diagnosis-content"><div class="diagnosis-heading"><span class="diagnosis-number">!</span><div><p class="detail-label">${fault ? 'ACTUACIÓN SOBRE LA AVERÍA' : 'PROCEDIMIENTO PRINCIPAL'}</p><h3>${fault ? escapeHtml(fault.title) : `Comprobaciones para ${escapeHtml(element.tag)}`}</h3></div></div><ol>${diagnosisSteps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol><p class="safety-note"><strong>Seguridad:</strong> aplicar los procedimientos de bloqueo y consignación del centro antes de intervenir. Esta guía genérica no sustituye la documentación oficial ni las medidas de seguridad de planta.</p>${fault ? `<div class="diagnosis-actions"><span>Una vez verificada la reparación en campo:</span><button class="button button--primary" type="button" data-action="resolve-incident" data-incident="${escapeHtml(fault.id)}">Marcar avería como resuelta ✓</button></div>` : ''}</div></div></details>
        </section>
        <p class="data-disclaimer">Ficha de ${escapeHtml(element.tag)} · ${escapeHtml(currentUnit.id)} · Datos genéricos para MVP; validar antes de intervenir.</p>
      </main>
    </div>`;
  };

  const renderDialog = (currentUnit: UnitData | undefined, currentElement: ElementData | undefined): string => {
    if (!currentUnit) return '';
    if (dialog === 'simulate') {
      const preferredElementId = currentElement?.id ?? currentUnit.elements[0]?.id;
      return `<dialog class="dialog" open aria-labelledby="simulate-heading"><button class="dialog__close" type="button" data-action="close" aria-label="Cerrar">×</button><p class="eyebrow">SIMULADOR · ${escapeHtml(currentUnit.id)}</p><h2 id="simulate-heading">Simular avería y aviso</h2><p class="dialog-intro">La incidencia y los avisos se guardarán localmente. No se conectan con SmartLink ni con Microsoft Teams reales.</p>${errorMessage ? `<p class="field-error" role="alert">${escapeHtml(errorMessage)}</p>` : ''}<form class="dialog-form" data-form="simulate"><label>Componente afectado<select name="elementId">${currentUnit.elements.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === preferredElementId ? 'selected' : ''}>${escapeHtml(item.tag)} · ${escapeHtml(item.name)}</option>`).join('')}</select></label><div class="form-grid"><label>Severidad<select name="severity"><option>Aviso</option><option>Crítica</option></select></label><label>Problema observado<input name="title" maxlength="100" value="${escapeHtml(currentElement?.alarm.split(' · ')[1] ?? 'Avería simulada')}" required /></label></div><label>Detalle<textarea name="description" rows="3" maxlength="500" required>Simulación de avería en ${escapeHtml(currentElement?.tag ?? currentUnit.elements[0]?.tag ?? 'componente')}. Verificar señal, cableado y estado del elemento.</textarea></label><fieldset class="channel-picker"><legend>Canales de aviso simulados</legend><label><input name="channels" type="checkbox" value="SmartLink" checked /><span class="channel-mark channel-mark--sl">SL</span><span><strong>SmartLink</strong><small>Vista simulada en esta app</small></span></label><label><input name="channels" type="checkbox" value="Teams" checked /><span class="channel-mark channel-mark--teams">T</span><span><strong>Microsoft Teams</strong><small>Vista previa del mensaje</small></span></label></fieldset><div class="dialog__actions"><button class="button button--quiet" type="button" data-action="close">Cancelar</button><button class="button button--primary" type="submit">Activar simulación <span aria-hidden="true">↗</span></button></div></form></dialog>`;
    }
    if (dialog === 'edit-unit') {
      return `<dialog class="dialog dialog--edit" open aria-labelledby="edit-heading"><button class="dialog__close" type="button" data-action="close" aria-label="Cerrar">×</button><p class="eyebrow">CONFIGURACIÓN · DATOS DE UT</p><h2 id="edit-heading">Editar ${escapeHtml(currentUnit.id)}</h2><p class="dialog-intro">Los cambios solo afectan a esta unidad y se guardan en la base local.</p>${errorMessage ? `<p class="field-error" role="alert">${escapeHtml(errorMessage)}</p>` : ''}<form class="dialog-form edit-form" data-form="edit-unit"><label>Nombre de UT<input name="unitTitle" maxlength="100" value="${escapeHtml(currentUnit.title)}" required /></label><label>Área / línea<input name="area" maxlength="100" value="${escapeHtml(currentUnit.area)}" required /></label><label>Ubicación física<input name="location" maxlength="180" value="${escapeHtml(currentUnit.location)}" required /></label><label>Descripción del plano general<input name="planDescription" maxlength="220" value="${escapeHtml(currentUnit.planDescription)}" required /></label><div class="form-grid"><label>Imagen de UT<input name="unitImage" type="file" accept="image/*" /></label><label>Plano general (PDF o imagen)<input name="planFile" type="file" accept="application/pdf,image/*" /></label></div><div class="dialog__actions"><button class="button button--quiet" type="button" data-action="close">Cancelar</button><button class="button button--primary" type="submit">Guardar datos de UT</button></div></form></dialog>`;
    }
    if (dialog === 'edit-element' && currentElement) {
      return `<dialog class="dialog dialog--edit" open aria-labelledby="edit-heading"><button class="dialog__close" type="button" data-action="close" aria-label="Cerrar">×</button><p class="eyebrow">CONFIGURACIÓN · COMPONENTE DE ${escapeHtml(currentUnit.id)}</p><h2 id="edit-heading">Editar ${escapeHtml(currentElement.tag)}</h2><p class="dialog-intro">Los cambios solo afectan a este componente de ${escapeHtml(currentUnit.id)}.</p>${errorMessage ? `<p class="field-error" role="alert">${escapeHtml(errorMessage)}</p>` : ''}<form class="dialog-form edit-form" data-form="edit-element"><div class="form-grid"><label>Etiqueta<input name="tag" maxlength="30" value="${escapeHtml(currentElement.tag)}" required /></label><label>Nombre<input name="elementName" maxlength="90" value="${escapeHtml(currentElement.name)}" required /></label></div><div class="form-grid"><label>Tipo<input name="type" maxlength="50" value="${escapeHtml(currentElement.type)}" required /></label><label>Fabricante<input name="manufacturer" maxlength="80" value="${escapeHtml(currentElement.manufacturer)}" required /></label></div><label>Ubicación física<input name="elementLocation" maxlength="160" value="${escapeHtml(currentElement.location)}" required /></label><div class="form-grid"><label>Referencia externa<input name="externalReference" maxlength="80" value="${escapeHtml(currentElement.externalReference)}" required /></label><label>Cableado y recorrido<input name="cable" maxlength="100" value="${escapeHtml(currentElement.cable)}" required /></label></div><div class="form-grid"><label>Variable PLC<input name="plcVariable" maxlength="80" value="${escapeHtml(currentElement.plcVariable)}" required /></label><label>Alarma asociada<input name="alarm" maxlength="120" value="${escapeHtml(currentElement.alarm)}" required /></label></div><label>Diagnosis<textarea name="diagnosis" rows="4" maxlength="700" required>${escapeHtml(currentElement.diagnosis)}</textarea></label><label>Manual de elemento<input name="manual" maxlength="400" value="${escapeHtml(currentElement.manual)}" required /></label><div class="form-grid"><label>Imagen del componente<input name="elementImage" type="file" accept="image/*" /></label><label>Esquema concreto (PDF o imagen)<input name="schemeFile" type="file" accept="application/pdf,image/*" /></label></div><label>Manual (PDF)<input name="manualFile" type="file" accept="application/pdf" /></label><label>Descripción del esquema<textarea name="schemeDescription" rows="2" maxlength="240">${escapeHtml(currentElement.schemeDescription ?? '')}</textarea></label><div class="dialog__actions"><button class="button button--quiet" type="button" data-action="close">Cancelar</button><button class="button button--primary" type="submit">Guardar componente</button></div></form></dialog>`;
    }
    return '';
  };

  const render = (): void => {
    const currentUnit = unit();
    const currentElement = selectedElement();
    if (!currentUnit) container.innerHTML = renderMenu();
    else if (activeElementId && currentElement) container.innerHTML = renderElementPage(currentUnit, currentElement);
    else container.innerHTML = renderUnitPage(currentUnit);
    container.insertAdjacentHTML('beforeend', renderDialog(currentUnit, currentElement));
    if (toastMessage) container.insertAdjacentHTML('beforeend', `<div class="toast" role="status">${escapeHtml(toastMessage)}</div>`);
  };

  const renderRoute = (): void => {
    render();
    container.ownerDocument.documentElement.scrollTop = 0;
    container.ownerDocument.body.scrollTop = 0;
    const heading = container.querySelector<HTMLElement>('.unit-menu-page h1, .unit-page h1');
    heading?.focus({ preventScroll: true });
  };

  const showToast = (message: string): void => {
    toastMessage = message;
    if (toastTimeout) window.clearTimeout(toastTimeout);
    render();
    toastTimeout = window.setTimeout(() => {
      toastMessage = '';
      render();
    }, 3200);
  };

  const saveState = async (): Promise<void> => repository.save(state);

  const updateUnit = (form: HTMLFormElement): void => {
    const currentUnit = unit();
    if (!currentUnit) throw new Error('No se encontró la UT que se va a editar.');
    const formData = new FormData(form);
    const value = (name: string): string => String(formData.get(name) ?? '').trim();
    currentUnit.title = value('unitTitle');
    currentUnit.area = value('area');
    currentUnit.location = value('location');
    currentUnit.planDescription = value('planDescription');
    const plans = getGeneralPlans(currentUnit);
    currentUnit.generalPlans = plans.map((plan, index) => index === 0
      ? { ...plan, description: currentUnit.planDescription }
      : plan);
  };

  const updateElement = (form: HTMLFormElement): void => {
    const currentElement = selectedElement();
    if (!currentElement) throw new Error('No se encontró el componente que se va a editar.');
    const formData = new FormData(form);
    const value = (name: string): string => String(formData.get(name) ?? '').trim();
    currentElement.tag = value('tag');
    currentElement.name = value('elementName');
    currentElement.type = value('type');
    currentElement.manufacturer = value('manufacturer');
    currentElement.location = value('elementLocation');
    currentElement.externalReference = value('externalReference');
    currentElement.cable = value('cable');
    currentElement.plcVariable = value('plcVariable');
    currentElement.alarm = value('alarm');
    currentElement.diagnosis = value('diagnosis');
    currentElement.manual = value('manual');
    currentElement.schemeDescription = value('schemeDescription');
  };

  container.addEventListener('click', async (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null;
    if (!target) return;
    const action = target.dataset.action;
    if (action === 'reload') {
      window.location.reload();
      return;
    }
    if (action === 'select-unit') {
      activeUnitId = target.dataset.unit ?? null;
      activeElementId = null;
      dialog = null;
      errorMessage = '';
      renderRoute();
      return;
    }
    if (action === 'back-to-menu') {
      activeUnitId = null;
      activeElementId = null;
      dialog = null;
      errorMessage = '';
      renderRoute();
      return;
    }
    if (action === 'back-to-unit') {
      activeElementId = null;
      dialog = null;
      errorMessage = '';
      renderRoute();
      return;
    }
    if (action === 'open-element') {
      const elementId = target.dataset.element;
      if (elementId && unit()?.elements.some((item) => item.id === elementId)) {
        activeElementId = elementId;
        dialog = null;
        errorMessage = '';
        renderRoute();
      }
      return;
    }
    if (action === 'simulate') {
      if (!unit()) return;
      dialog = 'simulate';
      errorMessage = '';
      render();
      return;
    }
    if (action === 'edit-unit') {
      dialog = 'edit-unit';
      errorMessage = '';
      render();
      return;
    }
    if (action === 'edit-element') {
      dialog = 'edit-element';
      errorMessage = '';
      render();
      return;
    }
    if (action === 'close') {
      dialog = null;
      errorMessage = '';
      render();
      return;
    }
    if (action === 'view-manual') {
      const manualUrl = selectedElement()?.manualUrl;
      if (manualUrl) window.open(manualUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (action === 'resolve-incident') {
      const incident = state.incidents.find((item) => item.id === target.dataset.incident);
      if (!incident) return;
      const originalState = structuredClone(state);
      incident.resolved = true;
      try {
        await saveState();
        showToast('Incidencia marcada como resuelta.');
      } catch {
        state = originalState;
        showToast('No se pudo guardar la resolución en la base local.');
      }
    }
  });

  container.addEventListener('submit', async (event) => {
    const form = event.target instanceof HTMLFormElement ? event.target : null;
    if (!form) return;
    event.preventDefault();
    const kind = form.dataset.form;
    errorMessage = '';
    if (kind === 'simulate') {
      const formData = new FormData(form);
      const currentUnit = unit();
      const targetElement = currentUnit?.elements.find((item) => item.id === String(formData.get('elementId')));
      if (!targetElement || !currentUnit) {
        errorMessage = 'Selecciona un componente válido para la simulación.';
        render();
        return;
      }
      const channels = formData.getAll('channels').filter((channel): channel is NotificationChannel => channel === 'SmartLink' || channel === 'Teams');
      if (channels.length === 0) {
        errorMessage = 'Selecciona al menos un canal para generar el aviso simulado.';
        render();
        return;
      }
      const previousState = state;
      const previousElementId = activeElementId;
      const now = new Date().toISOString();
      const incident: Incident = {
        id: crypto.randomUUID(),
        unitId: currentUnit.id,
        elementId: targetElement.id,
        severity: String(formData.get('severity')) === 'Crítica' ? 'Crítica' : 'Aviso',
        title: String(formData.get('title')).trim(),
        description: String(formData.get('description')).trim(),
        createdAt: now,
        resolved: false,
      };
      const notifications: SimulatedNotification[] = channels.map((channel) => ({
        id: crypto.randomUUID(),
        incidentId: incident.id,
        channel,
        message: `${currentUnit.id} · ${targetElement.tag}: ${incident.title}`,
        createdAt: now,
      }));
      state = structuredClone(state);
      state.incidents.unshift(incident);
      state.notifications.unshift(...notifications);
      activeElementId = targetElement.id;
      try {
        await saveState();
        dialog = null;
        renderRoute();
        showToast(`Avería activada · ${channels.join(' + ')} simulado${channels.length > 1 ? 's' : ''}.`);
      } catch (error) {
        state = previousState;
        activeElementId = previousElementId;
        errorMessage = error instanceof Error ? error.message : 'No se pudo guardar la simulación.';
        dialog = 'simulate';
        render();
      }
      return;
    }
    if (kind === 'edit-unit' || kind === 'edit-element') {
      const previousState = state;
      const formData = new FormData(form);
      state = structuredClone(state);
      try {
        if (kind === 'edit-unit') {
          updateUnit(form);
          const currentUnit = unit();
          const unitImage = formData.get('unitImage');
          const planFile = formData.get('planFile');
          if (currentUnit && unitImage instanceof File && unitImage.size > 0) {
            currentUnit.image = await readFileAsDataUrl(unitImage);
          }
          if (currentUnit && planFile instanceof File && planFile.size > 0) {
            const url = await readFileAsDataUrl(planFile);
            currentUnit.planUrl = url;
            const plans = getGeneralPlans(currentUnit);
            currentUnit.generalPlans = plans.map((plan, index) => index === 0 ? { ...plan, url } : plan);
          }
        } else {
          updateElement(form);
          const currentElement = selectedElement();
          const elementImage = formData.get('elementImage');
          const schemeFile = formData.get('schemeFile');
          const manualFile = formData.get('manualFile');
          if (currentElement && elementImage instanceof File && elementImage.size > 0) {
            currentElement.image = await readFileAsDataUrl(elementImage);
          }
          if (currentElement && schemeFile instanceof File && schemeFile.size > 0) {
            currentElement.schemeUrl = await readFileAsDataUrl(schemeFile);
          }
          if (currentElement && manualFile instanceof File && manualFile.size > 0) {
            currentElement.manualUrl = await readFileAsDataUrl(manualFile);
          }
        }
        await saveState();
        dialog = null;
        render();
        showToast(kind === 'edit-unit' ? 'Datos de UT guardados localmente.' : 'Datos del componente guardados localmente.');
      } catch (error) {
        state = previousState;
        errorMessage = error instanceof Error ? error.message : 'No se pudieron guardar los cambios.';
        dialog = kind;
        render();
      }
    }
  });

  render();
}
