import TableroIndicadores from '../features/reportes/TableroIndicadores'

/** Indicadores de la biblioteca (ADR-022). Bibliotecario y Administrador. */
export default function IndicadoresPage() {
  return (
    <main className="page">
      <h1>Indicadores</h1>
      <p className="subtitulo">
        Cómo se usa la biblioteca: préstamos por mes, obras y categorías más
        pedidas, puntualidad de las devoluciones y lectores más activos. Útil
        para el informe semestral y para decidir qué adquirir.
      </p>
      <TableroIndicadores />
    </main>
  )
}
