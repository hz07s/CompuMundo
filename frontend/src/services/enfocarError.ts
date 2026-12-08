/**
 * Lleva al usuario al primer campo con error (o al mensaje de error general)
 * después de que React pinte los errores. Sin esto, en un formulario largo el
 * error podía quedar fuera de la vista y parecer que el botón no hacía nada.
 */
export function enfocarPrimerError(form: HTMLFormElement | null) {
  setTimeout(() => {
    if (!form) return
    const campo = form.querySelector<HTMLElement>('[aria-invalid="true"]')
    const destino = campo ?? form.querySelector<HTMLElement>('[role="alert"]')
    destino?.scrollIntoView?.({ block: 'center' })
    campo?.focus()
  }, 0)
}
