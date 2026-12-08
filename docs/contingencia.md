# Plan de contingencia sin internet (R-07)

CompuMundo corre 100 % en la nube (API en Render, base en Neon, pantalla en Vercel). Si la Escuela se queda sin internet o el servicio no responde, la biblioteca **no se detiene**: se anota en papel y se registra después con la fecha real (ADR-022).

## Antes (preparación)

- Tener en el mostrador **5 copias impresas** de la planilla: Préstamos → «Imprima la planilla de contingencia».
- Tener a mano la lista de lectores bloqueados: Morosidad → Exportar a Excel (o PDF), al menos una vez por semana.
- Recordar que el plan gratuito de Render apaga la API tras 15 minutos sin uso: la **primera** operación del día puede tardar hasta un minuto. Eso no es una caída; espere antes de pasar a la planilla.

## Durante (sin conexión)

1. Verifique al lector como siempre: DNI físico o carné universitario.
2. Consulte la lista de bloqueados impresa. Un lector bloqueado no recibe préstamos.
3. Anote en la planilla: hora, **P** (préstamo) o **D** (devolución), código del ejemplar, título abreviado, DNI o código del lector y nombre.
4. En un préstamo, calcule la devolución a 3 días hábiles, anótela y dígasela al lector. Pida su firma.
5. No se renuevan préstamos sin sistema: el lector vuelve cuando haya conexión.

## Después (al volver la conexión)

Registre cada fila **el mismo día o, como máximo, dentro de 7 días**:

- **Préstamo:** Préstamos → verifique al lector y el ejemplar → «Registrar con otra fecha (planilla de contingencia)» → fecha real y motivo (p. ej., «Corte de internet, anotado en la planilla») → Registrar préstamo.
- **Devolución:** Devolución → busque el ejemplar → «Registrar con otra fecha» → fecha real de la entrega y motivo → Confirmar devolución.
- Registre primero los préstamos y después las devoluciones de la planilla.
- Marque cada fila como «Registrado en sistema» y archive la planilla firmada.

El sistema calcula el plazo y el atraso con la fecha real, valida las mismas reglas de siempre (RN-02, RN-08) y guarda el motivo y el usuario que lo registró en `nota_contingencia`. No se aceptan fechas futuras, de más de 7 días atrás ni devoluciones anteriores al préstamo.

## Si la caída dura más de un día

- Avise al Administrador para revisar el estado de Render y Neon.
- Si pasan más de 7 días, el registro diferido ya no los admite: regístrelos con la fecha de hoy, deje constancia de la fecha real en la planilla archivada e informe al Administrador.
- La base no se pierde: hay un respaldo cifrado diario ([`respaldos.md`](respaldos.md)).
