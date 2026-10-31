export interface Evento {
  id: string;
  nombre: string;
  descripcion: string;
  fecha_inicio: string;
  fecha_fin: string;
  hora_inicio: string | null;
  hora_fin: string | null;
  quien: string[];
  created_at?: string;
  updated_at?: string;
}

export interface Receta {
  id: string;
  nombre: string;
  descripcion: string;
  categorias: string[];
  numero_personas: number;
  video_tipo: 'url' | 'file' | null;
  video_valor: string | null;
  foto: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ItemCompra {
  id: string;
  nombre: string;
  cantidad: string;
  comprado: boolean;
  orden: number;
  created_at?: string;
  updated_at?: string;
}

export interface LogCompra {
  id: number;
  item_nombre: string;
  accion: 'añadido' | 'borrado' | 'marcado' | 'desmarcado';
  created_at: string;
}

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export const DIAS_SEMANA_CORTO = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// Indexado como Date.getDay(): 0 = domingo
export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
