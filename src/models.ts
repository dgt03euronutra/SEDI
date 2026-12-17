export const UT_CODES = ['A5001', 'A5101', 'A5102', 'A5103', 'A5201', 'A5202', 'A5401', 'A5501', 'A5901'] as const;

export type AlertSeverity = 'Aviso' | 'Crítica';
export type NotificationChannel = 'SmartLink' | 'Teams';

export interface ElementData {
  id: string;
  tag: string;
  name: string;
  type: string;
  location: string;
  manufacturer: string;
  externalReference: string;
  manual: string;
  manualUrl?: string;
  cable: string;
  plcVariable: string;
  alarm: string;
  diagnosis: string;
  image: string;
  schemeUrl?: string;
  schemeDescription?: string;
}

export interface TechnicalDocument {
  id: string;
  title: string;
  description: string;
  url: string;
}

export interface UnitData {
  id: string;
  title: string;
  area: string;
  line: string;
  location: string;
  planDescription: string;
  image: string;
  planUrl: string;
  generalPlans?: TechnicalDocument[];
  elements: ElementData[];
}

export interface Incident {
  id: string;
  unitId: string;
  elementId: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  createdAt: string;
  resolved: boolean;
}

export interface SimulatedNotification {
  id: string;
  incidentId: string;
  channel: NotificationChannel;
  message: string;
  createdAt: string;
}

export interface SediState {
  units: UnitData[];
  incidents: Incident[];
  notifications: SimulatedNotification[];
}

export interface SediRepository {
  load(): Promise<SediState>;
  save(state: SediState): Promise<void>;
}
