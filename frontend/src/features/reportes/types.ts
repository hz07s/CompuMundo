/** Fila del reporte de morosidad (HU-006, P-18). El DNI llega siempre enmascarado. */
export interface FilaMorosidad {
  codigoEjemplar: string
  titulo: string
  lector: string
  dni: string
  fechaPrestamo: string
  fechaDevolucion: string
  diasAtraso: number
  registradoPor: string | null
}

export interface ReporteMorosidad {
  generadoEn: string
  total: number
  filas: FilaMorosidad[]
}

/** ADR-022 · Respuesta de GET /reportes/indicadores. */
export interface Indicadores {
  desde: string
  hasta: string
  generadoEn: string
  kpis: {
    prestamos: number
    lectoresAtendidos: number
    devueltos: number
    devueltosConAtraso: number
    tasaAtraso: number | null
    promedioDiasPrestamo: number | null
    renovados: number
    activosHoy: number
    vencidosHoy: number
    usoColeccion: number | null
  }
  porMes: Array<{
    mes: string
    prestamos: number
    devueltos: number
    conAtraso: number
  }>
  porDiaSemana: Array<{ dia: number; prestamos: number }>
  obrasMasPedidas: Array<{
    id: string
    titulo: string
    autores: string
    categoria: string
    prestamos: number
    ejemplares: number
  }>
  porCategoriaObra: Array<{ categoria: string; prestamos: number }>
  porCategoriaLector: Array<{
    categoria: 'ESTUDIANTE' | 'DOCENTE' | 'ADMINISTRATIVO'
    prestamos: number
  }>
  lectoresMasActivos: Array<{
    nombre: string
    dni: string
    codigo: string | null
    categoria: 'ESTUDIANTE' | 'DOCENTE' | 'ADMINISTRATIVO'
    prestamos: number
    conAtraso: number
  }>
}

export interface PeriodoIndicadores {
  desde?: string
  hasta?: string
}
