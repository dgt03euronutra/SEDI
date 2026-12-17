import type { ElementData, Incident, SediState, UnitData } from './models';

const element = (
  id: string,
  tag: string,
  name: string,
  type: string,
  image: string,
  variable: string,
  location: string,
  alarm: string,
): ElementData => ({
  id,
  tag,
  name,
  type,
  location,
  manufacturer: 'Fabricante genérico',
  externalReference: `REF-${tag.replace(/[^A-Z0-9]/g, '-')}`,
  manual: `Ficha técnica genérica de ${name}. Verificar alimentación, conexionado y alineación antes de sustituir.`,
  cable: `C-${tag.slice(-2)} · Bornero X1:${String(Number(tag.slice(-2)) + 1).padStart(2, '0')}`,
  plcVariable: variable,
  alarm,
  diagnosis: `1. Asegurar la zona y aplicar el procedimiento de bloqueo.\n2. Comprobar alimentación y estado del cableado.\n3. Limpiar y ajustar ${name.toLowerCase()}.\n4. Verificar la señal en PLC y restablecer la máquina.`,
  image,
  schemeUrl: './images/electrical-plan.svg',
  schemeDescription: `Esquema de conexión genérico del elemento ${tag}, con punto de referencia destacado.`,
});

const makeUnit = (
  id: string,
  title: string,
  area: string,
  location: string,
  elements: ElementData[],
): UnitData => ({
  id,
  title,
  area,
  line: `Línea ${id.slice(1, 3)}`,
  location,
  planDescription: `Esquema eléctrico genérico de ${id}. La posición destacada corresponde al elemento ${elements[0].tag}.`,
  image: './images/installation.svg',
  planUrl: './images/electrical-plan.svg',
  generalPlans: [{
    id: `${id.toLowerCase()}-plan-general`,
    title: `Esquema general de control · ${id}`,
    description: `Plano general genérico de la unidad ${id}.`,
    url: './images/electrical-plan.svg',
  }],
  elements,
});

export function createInitialState(): SediState {
  const units: UnitData[] = [
    makeUnit('A5001', 'Transportador de entrada', 'Recepción · Cinta de entrada', 'Nave 1 · Zona de recepción · Bastidor norte', [
      element('a5001-sen01', 'SEN-01', 'Sensor inductivo de presencia', 'Sensor inductivo', './images/inductive-sensor.svg', 'A5001_DI_SEN01', 'Entrada de cinta, lado operador · 1,2 m', 'ALM_A5001_SEN01 · Sin detección de pieza'),
      element('a5001-mot01', 'MOT-01', 'Motorreductor de cinta', 'Motor', './images/motor.svg', 'A5001_DO_MOT01', 'Bastidor inferior, extremo de descarga', 'ALM_A5001_MOT01 · Protección de motor'),
      element('a5001-fc01', 'FC-01', 'Final de carrera de tope', 'Final de carrera', './images/limit-switch.svg', 'A5001_DI_FC01', 'Tope neumático, lateral derecho', 'ALM_A5001_FC01 · Tope fuera de posición'),
    ]),
    makeUnit('A5101', 'Dosificador de producto', 'Dosificación · Tolva 1', 'Nave 1 · Zona de proceso · Plataforma superior', [
      element('a5101-cel01', 'CEL-01', 'Célula de carga', 'Célula de carga', './images/load-cell.svg', 'A5101_AI_CEL01', 'Bajo tolva, apoyo frontal izquierdo', 'ALM_A5101_CEL01 · Señal de peso fuera de rango'),
      element('a5101-sen02', 'SEN-02', 'Fotocélula de nivel', 'Fotocélula', './images/photoeye.svg', 'A5101_DI_SEN02', 'Pared de tolva, cara de descarga', 'ALM_A5101_SEN02 · Nivel mínimo activo'),
    ]),
    makeUnit('A5102', 'Elevador de producto', 'Elevación · Transferencia', 'Nave 1 · Zona de proceso · Pasarela este', [
      element('a5102-fc02', 'FC-02', 'Final de carrera superior', 'Final de carrera', './images/limit-switch.svg', 'A5102_DI_FC02', 'Cabezal del elevador, lado motor', 'ALM_A5102_FC02 · Límite superior no alcanzado'),
      element('a5102-sen03', 'SEN-03', 'Sensor inductivo de cadena', 'Sensor inductivo', './images/inductive-sensor.svg', 'A5102_DI_SEN03', 'Retorno de cadena, guarda inferior', 'ALM_A5102_SEN03 · Cadena detenida'),
    ]),
    makeUnit('A5103', 'Tolva de acondicionamiento', 'Acondicionamiento · Tolva 2', 'Nave 1 · Zona de proceso · Plataforma superior', [
      element('a5103-tt01', 'TT-01', 'Sonda de temperatura', 'Sonda de temperatura', './images/temperature-probe.svg', 'A5103_AI_TT01', 'Pared lateral de tolva, cota media', 'ALM_A5103_TT01 · Temperatura fuera de consigna'),
      element('a5103-cel02', 'CEL-02', 'Célula de carga', 'Célula de carga', './images/load-cell.svg', 'A5103_AI_CEL02', 'Bajo tolva, apoyo posterior', 'ALM_A5103_CEL02 · Error de tara'),
    ]),
    makeUnit('A5201', 'Cinta de transferencia', 'Transferencia · Línea de envasado', 'Nave 2 · Línea de envasado · Tramo central', [
      element('a5201-sen04', 'SEN-04', 'Fotocélula de paso', 'Fotocélula', './images/photoeye.svg', 'A5201_DI_SEN04', 'Carril izquierdo, antes de estación', 'ALM_A5201_SEN04 · Acumulación de producto'),
      element('a5201-mot02', 'MOT-02', 'Motorreductor de transferencia', 'Motor', './images/motor.svg', 'A5201_DO_MOT02', 'Bastidor inferior, lado de transmisión', 'ALM_A5201_MOT02 · Sobrecarga de motor'),
    ]),
    makeUnit('A5202', 'Estación de posicionamiento', 'Posicionado · Línea de envasado', 'Nave 2 · Línea de envasado · Estación 2', [
      element('a5202-sen05', 'SEN-05', 'Sensor inductivo de posición', 'Sensor inductivo', './images/inductive-sensor.svg', 'A5202_DI_SEN05', 'Guía móvil, lado operador', 'ALM_A5202_SEN05 · Posición no confirmada'),
      element('a5202-fc03', 'FC-03', 'Final de carrera de resguardo', 'Final de carrera', './images/limit-switch.svg', 'A5202_DI_FC03', 'Puerta frontal de resguardo', 'ALM_A5202_FC03 · Resguardo abierto'),
    ]),
    makeUnit('A5401', 'Módulo de pesaje', 'Pesaje · Control de calidad', 'Nave 2 · Control de calidad · Mesa de pesaje', [
      element('a5401-cel03', 'CEL-03', 'Célula de carga de plataforma', 'Célula de carga', './images/load-cell.svg', 'A5401_AI_CEL03', 'Bajo plataforma, esquina frontal derecha', 'ALM_A5401_CEL03 · Peso inestable'),
      element('a5401-tt02', 'TT-02', 'Sonda de temperatura', 'Sonda de temperatura', './images/temperature-probe.svg', 'A5401_AI_TT02', 'Armario de control, carril superior', 'ALM_A5401_TT02 · Temperatura alta'),
    ]),
    makeUnit('A5501', 'Circuito de bombeo', 'Servicios · Bombeo de proceso', 'Nave 2 · Servicios · Skid de bombeo', [
      element('a5501-tt03', 'TT-03', 'Sonda de temperatura de proceso', 'Sonda de temperatura', './images/temperature-probe.svg', 'A5501_AI_TT03', 'Tubería de impulsión, aguas abajo', 'ALM_A5501_TT03 · Temperatura de proceso alta'),
      element('a5501-sen06', 'SEN-06', 'Sensor inductivo de acoplamiento', 'Sensor inductivo', './images/inductive-sensor.svg', 'A5501_DI_SEN06', 'Guarda de acoplamiento de bomba', 'ALM_A5501_SEN06 · Acoplamiento no detectado'),
    ]),
    makeUnit('A5901', 'Accesos y seguridad', 'Seguridad · Perímetro de línea', 'Nave 2 · Perímetro · Acceso de mantenimiento', [
      element('a5901-fc04', 'FC-04', 'Final de carrera de puerta', 'Final de carrera', './images/limit-switch.svg', 'A5901_DI_FC04', 'Puerta de acceso, marco superior', 'ALM_A5901_FC04 · Puerta de seguridad abierta'),
      element('a5901-sen07', 'SEN-07', 'Fotocélula de barrera', 'Fotocélula', './images/photoeye.svg', 'A5901_DI_SEN07', 'Perímetro de seguridad, columna norte', 'ALM_A5901_SEN07 · Barrera interrumpida'),
    ]),
  ];

  const initialIncident: Incident = {
    id: 'demo-incident-a5001',
    unitId: 'A5001',
    elementId: 'a5001-sen01',
    severity: 'Aviso',
    title: 'Simulación activa · Sin detección de pieza',
    description: 'El sensor SEN-01 no confirma el paso de producto. Incidencia de demostración editable desde el simulador.',
    createdAt: new Date().toISOString(),
    resolved: false,
  };

  return {
    units,
    incidents: [initialIncident],
    notifications: [
      {
        id: 'demo-notification-smartlink',
        incidentId: initialIncident.id,
        channel: 'SmartLink',
        message: 'A5001 · SEN-01: Sin detección de pieza (simulación de demostración)',
        createdAt: initialIncident.createdAt,
      },
    ],
  };
}
