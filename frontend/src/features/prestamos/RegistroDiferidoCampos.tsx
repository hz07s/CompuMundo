import { hoyLima } from '../../services/descargas'
import {
  DIAS_REGISTRO_DIFERIDO,
  restarDias,
  type RegistroDiferido,
} from './contingencia'

interface Props {
  /** Prefijo de los id (préstamo o devolución). */
  id: string
  operacion: 'préstamo' | 'devolución'
  valor: RegistroDiferido
  errores?: { fecha?: string; motivo?: string } | null
  disabled?: boolean
  onChange: (valor: RegistroDiferido) => void
}

/**
 * R-07 · Campos del registro diferido: para pasar al sistema una operación
 * anotada en la planilla de contingencia, con su fecha real y el motivo.
 * Plegados por defecto: el caso normal es registrar con la fecha de hoy.
 */
export default function RegistroDiferidoCampos({
  id,
  operacion,
  valor,
  errores,
  disabled,
  onChange,
}: Props) {
  const hoy = hoyLima()
  return (
    <details className="diferido" open={!!valor.fecha}>
      <summary>Registrar con otra fecha (planilla de contingencia)</summary>
      <p className="ayuda">
        Solo para operaciones anotadas a mano cuando no había internet, de los
        últimos {DIAS_REGISTRO_DIFERIDO} días. Queda registrado quién lo hizo y
        por qué.
      </p>
      <div className="fila">
        <div>
          <label htmlFor={`${id}-fecha`}>
            Fecha real{' '}
            {operacion === 'préstamo' ? 'del préstamo' : 'de la devolución'}
          </label>
          <input
            id={`${id}-fecha`}
            type="date"
            min={restarDias(hoy, DIAS_REGISTRO_DIFERIDO)}
            max={hoy}
            value={valor.fecha}
            disabled={disabled}
            aria-invalid={!!errores?.fecha}
            aria-describedby={`${id}-error-fecha`}
            onChange={(e) => onChange({ ...valor, fecha: e.target.value })}
          />
          <span id={`${id}-error-fecha`} className="error-campo">
            {errores?.fecha}
          </span>
        </div>
        <div>
          <label htmlFor={`${id}-motivo`}>Motivo</label>
          <input
            id={`${id}-motivo`}
            value={valor.motivo}
            maxLength={500}
            disabled={disabled}
            placeholder="Corte de internet, anotado en la planilla"
            aria-invalid={!!errores?.motivo}
            aria-describedby={`${id}-error-motivo`}
            onChange={(e) => onChange({ ...valor, motivo: e.target.value })}
          />
          <span id={`${id}-error-motivo`} className="error-campo">
            {errores?.motivo}
          </span>
        </div>
      </div>
      {valor.fecha && (
        <button
          type="button"
          className="boton-texto"
          disabled={disabled}
          onClick={() => onChange({ fecha: '', motivo: '' })}
        >
          Usar la fecha de hoy
        </button>
      )}
    </details>
  )
}
