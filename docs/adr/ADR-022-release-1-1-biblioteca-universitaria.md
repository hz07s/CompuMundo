# ADR-022 · Release 1.1: biblioteca universitaria (nómina, renovación, contingencia e indicadores)

**Estado:** Aceptado por el PO el 13/12/2026, después de integrarse · **Fecha:** 08/12/2026

## Contexto

CompuMundo nació para el CEDIS y se usará primero en la biblioteca de la **Escuela Profesional de Ingeniería de Sistemas (EPIS) de la UNSA**. Más adelante podría servir a otras escuelas o universidades. En ese contexto faltaban cuatro cosas que una biblioteca universitaria usa todos los días:

1. **Cargar a los lectores de golpe.** Al inicio de cada semestre llega la nómina de matriculados en Excel; registrarla a mano lector por lector no es viable. Además, el estudiante se identifica con su carné universitario (CUI), no solo con el DNI.
2. **Renovar un préstamo.** Un estudiante que necesita el libro unos días más debía devolverlo y volver a pedirlo.
3. **Seguir trabajando sin internet (riesgo R-07).** El sistema corre 100 % en la nube (Render + Neon + Vercel). Si se cae la conexión de la Escuela o el servicio no responde, el mostrador se detiene.
4. **Indicadores.** La jefatura y la Dirección de Escuela necesitan datos para el informe semestral y para decidir qué libros adquirir.

## Decisión

### Lectores universitarios

- Columnas nuevas y opcionales en `lectores`: `codigo` (código universitario o institucional, único cuando existe, guardado en mayúsculas) y `escuela` (escuela profesional o dependencia). Son opcionales para que el sistema sirva también a otra institución o a lectores externos.
- La verificación presencial (`POST /lectores/verificacion`) acepta `{ dni }` o `{ codigo }`. Como el CUI de la UNSA también tiene 8 dígitos, un número de 8 dígitos se busca primero como DNI y, si no hay lector con ese DNI, como código. La búsqueda del listado (`GET /lectores?q=`) también encuentra por código.
- **Importación de la nómina** (`/lectores/importacion/...`, solo Bibliotecario), con el mismo flujo del catálogo (ADR-021): plantilla Excel/CSV, vista previa sin guardar y registro de las filas válidas en una transacción.
  - Cada fila pasa por las **mismas reglas del alta** (HU-003): `CrearLectorDto`, la validación de DNI inyectada (`IDniValidator`) y RN-09 para menores (apoderado y consentimiento). Si mañana se valida con RENIEC, la importación lo usa sin cambios.
  - Un DNI ya registrado **se omite sin cambios** (no se sobrescriben datos con una nómina vieja). Se detectan DNI y códigos repetidos en el archivo o ya usados por otro lector.
  - Se aceptan los encabezados habituales de una nómina («CUI», «Tipo», «Programa de estudios»…) y categorías como «Alumno», «Profesor» o «Personal administrativo». Si Excel le quitó el cero inicial al DNI, se completa y se avisa.
  - En la vista previa el DNI va enmascarado (RNF-02). Límite: 3000 filas y 5 MB.
- La lógica compartida de archivos pasó a `common/importacion/` (`lector-archivo.ts`, `esquema.ts`, `archivo-subido.ts`), lista para otras cargas masivas.

### RN-10 · Renovación del préstamo

- `PATCH /prestamos/:id/renovacion` (Bibliotecario): el nuevo plazo es **hoy + 3 días hábiles** (RN-01). Sin devolver el ejemplar.
- Solo un préstamo **Vigente** (un vencido se devuelve primero y entra a RN-02), **una vez** por préstamo (`MAX_RENOVACIONES = 1`) y si el lector **no está bloqueado** por morosidad. Si renovar hoy no amplía el plazo, se rechaza con 409 y la pantalla no ofrece el botón.
- Columna `prestamos.renovaciones`. La renovación queda auditada en `actualizado_por`.

### R-07 · Plan de contingencia sin internet

- **Planilla de contingencia imprimible** (Préstamos → «Imprima la planilla de contingencia»): hoja A4 con las instrucciones y las columnas para anotar préstamos y devoluciones a mano.
- **Registro diferido:** al volver la conexión, el préstamo (`fechaPrestamo`) o la devolución (`fechaDevuelto`) se registran con su **fecha real**, hasta **7 días** atrás y con un **motivo obligatorio** (mínimo 10 caracteres). El plazo se calcula desde la fecha real; un préstamo que ya debió volver queda Vencido. La devolución no puede ser anterior al préstamo. El motivo y quién lo registró quedan en `prestamos.nota_contingencia` y en las columnas de auditoría.
- Detalle operativo en [`docs/contingencia.md`](../contingencia.md).

### Indicadores

- `GET /reportes/indicadores?desde&hasta` y `GET /reportes/indicadores.xlsx` (ambos roles). El periodo filtra por la fecha del préstamo (por defecto, los últimos 6 meses; máximo 2 años).
- KPIs: préstamos, lectores atendidos, tasa de devoluciones tardías, duración promedio, renovados, préstamos activos y vencidos hoy, y **uso de la colección** (porcentaje de ejemplares que salieron al menos una vez).
- Series: préstamos y tasa de atraso por mes (con los meses vacíos), préstamos por día de la semana, obras más pedidas (con sus ejemplares, para decidir compras), préstamos por categoría de obra y por tipo de lector, y los 10 lectores más activos (DNI enmascarado).
- Todo se agrega en PostgreSQL. La pantalla dibuja gráficos SVG propios (sin librería nueva), de una sola serie, con vista de tabla y textos accesibles. Atajos de periodo por semestre académico.

### Datos de demostración

`seed:demo` simula ahora los semestres 2026-A y 2026-B de la EPIS: bibliografía real de la carrera (65 obras), 150 estudiantes de 17 a 26 años con CUI, 18 docentes y 5 administrativos, picos en parciales y finales, vacaciones entre semestres y renovaciones.

## Supuestos (confirmar con el PO)

| Tema                 | Supuesto                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Renovaciones         | Una por préstamo, de 3 días hábiles desde el día de la renovación.                                                                        |
| Registro diferido    | Hasta 7 días calendario atrás, con motivo de al menos 10 caracteres.                                                                      |
| Semestres            | 2026-A de marzo a julio y 2026-B de agosto a diciembre (enero y febrero cuentan con el B anterior). Solo afecta a los atajos del tablero. |
| Código universitario | Opcional, de 4 a 20 letras, dígitos o guiones. En la UNSA es el CUI de 8 dígitos.                                                         |
| Nómina               | Un DNI ya registrado no se actualiza desde la nómina; los cambios se hacen en la edición (HU-011).                                        |

## Consecuencias

- Migración `LectoresUniversitariosRenovacionContingencia1796745600000` (con `down`): `lectores.codigo` + índice único parcial, `lectores.escuela`, `prestamos.renovaciones` y `prestamos.nota_contingencia`.
- Nada cambia para quien no use las funciones nuevas: los campos son opcionales y los endpoints anteriores aceptan los mismos cuerpos.
- Para otra escuela o universidad basta registrar su escuela en los lectores; el código y la escuela no están atados a la UNSA. La lista de feriados (`date-holidays`, Perú) y los semestres del tablero serían lo único a revisar en otro país o calendario.
