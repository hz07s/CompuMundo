# Decisiones y supuestos del Sprint 1

Supuestos adoptados mientras se cierran los pendientes. Cuando una decisión se confirme, actualizar la fila (y, si aplica, registrar un ADR en esta carpeta).

| Pendiente | Afecta a | Supuesto vigente | Estado |
| --- | --- | --- | --- |
| P-31 · alcance de T-001 | ST-02, ST-05, ST-10 | Backend en Render y PostgreSQL en Neon (CR-006: planes gratuitos; antes Railway); frontend en Vercel desde `main`; sin staging separado. | Actualizado en el cierre del Sprint 4 |
| P-17 · tokens | ST-07, ST-10, ST-11 | Access token en memoria del cliente; refresh token en cookie httpOnly; en BD solo su hash, rotado en cada uso y revocado en logout. | Supuesto |
| P-21 · cuentas del personal | ST-06, HU-021 | Sin autorregistro. Un seed crea el Administrador inicial (`ADMIN_USERNAME`/`ADMIN_PASSWORD`) y este crea los Bibliotecarios desde *Usuarios* (HU-021). | Aceptado por el PO el 13/12/2026 ([ADR-020](adr/ADR-020-hu-021-cuentas-personal.md)) |
| P-18 · campos de la obra | ST-12–14 | Título, categoría, autores, fecha de publicación y cantidad. Confirmar si se agregan volumen y año de edición (RF-12). | Confirmar con el bibliotecario |
| P-24 · código de ejemplar | ST-12 | `CEDIS-{AÑO}-{SECUENCIAL}`: año de alta y secuencial de 6 dígitos que se reinicia cada año (`CEDIS-2026-000001`). | Supuesto |
| ORM y pruebas | ST-01 | TypeORM con migraciones; Jest en backend, Vitest en frontend. | Adoptado en el repo |
| Permisos del Administrador sobre el catálogo | ST-08, ST-13 | El alta de obras es solo del Bibliotecario; el Administrador gestiona usuarios y roles. | Supuesto |

## ST-05 · Acuerdo de alcance de T-001

Registrar aquí lo que se decida en la Sprint Planning:

- [ ] ¿T-001 incluye desplegar el frontend en Vercel?
- [ ] ¿Habrá staging separado o solo producción?
- [ ] ¿El despliegue desde `main` es automático o manual?
- [ ] ¿El dominio .pe entra en este sprint?

## Decisiones del Sprint 3

Supuestos adoptados para no bloquear HU-005 y HU-006 (replanificación por la semana de exámenes, ver [ADR-018](adr/ADR-018-recorte-sprint-3.md)).

| ID | Pendiente | Supuesto adoptado | Estado |
| --- | --- | --- | --- |
| RN-06 | Hora del marcado diario de vencidos | 00:05, zona `America/Lima`, con `@nestjs/schedule`. Es idempotente. `POST /prestamos/vencidos/marcar` (solo Administrador) lo ejecuta a mano para pruebas y demos. | Supuesto, confirmar en la Review 3 |
| RN-06b | Servidor dormido (Render free) a esa hora | El reporte de morosidad ejecuta el marcado antes de consultar, así nunca muestra datos desactualizados. | Supuesto, confirmar en la Review 3 |
| P-18 | Columnas del reporte de morosidad | Código del ejemplar · Título de la obra · Lector (nombres y apellidos) · DNI enmascarado `****1234` · Fecha de préstamo · Fecha de devolución pactada · Días de atraso (días calendario desde la fecha pactada hasta hoy, en Lima) · Registrado por. Orden: más días de atraso primero. | Supuesto, confirmar en la Review 3 |
| HU-005 | Ubicar el préstamo en la devolución | Por el código del ejemplar: `GET /prestamos/activo?codigoEjemplar=` y luego `PATCH /prestamos/:id/devolucion`. | Supuesto, confirmar en la Review 3 |
| HU-005 | Historial de "estuvo vencido" (RN-02) | Sin columna nueva: un préstamo devuelto con atraso es aquel con `fecha_devuelto > fecha_devolucion`, el mismo criterio de `morosidad.service.ts`. | Supuesto, confirmar en la Review 3 |
| HU-006 | Roles con acceso al reporte | Bibliotecario y Administrador. El DNI va siempre enmascarado, en pantalla y en los archivos exportados (DoD-8). | Supuesto, confirmar en la Review 3 |

### Notas técnicas

1. **Versión de `@nestjs/schedule`.** Actualizada a `^12` (solo ESM) sin migrar el backend: Node 24 la carga con `require()` y Jest la transforma con `transformIgnorePatterns`. Ver [ADR-019](adr/ADR-019-nestjs-schedule-esm.md).
2. **`actualizadoPor` en el marcado masivo de vencidos (D-07, cerrado en el Sprint 4).** El `UPDATE` de `VencidosService.marcar()` lo ejecuta el sistema (cron de las 00:05, arranque o consulta previa al reporte), no una persona. Decisión del PO: el marcado deja `actualizadoPor = NULL`, que en préstamos significa «proceso automático» (toda acción de un usuario registra su id), y `actualizadoEn` guarda el momento del marcado. Así la auditoría ya no atribuye el cambio al Bibliotecario que registró el préstamo. La devolución, que sí la hace un Bibliotecario, registra `actualizadoPor`.

## Release 1.1 · biblioteca universitaria (ADR-022)

Supuestos para la biblioteca de la Escuela Profesional de Ingeniería de Sistemas (UNSA). Ver [ADR-022](adr/ADR-022-release-1-1-biblioteca-universitaria.md).

| ID | Pendiente | Supuesto adoptado | Estado |
| --- | --- | --- | --- |
| RN-10 | Renovación del préstamo | Una renovación por préstamo; nuevo plazo = día de la renovación + 3 días hábiles. Solo préstamos Vigentes y lectores no bloqueados. | Supuesto, confirmar con el PO |
| R-07 | Operación sin internet | Planilla impresa y registro diferido con la fecha real hasta 7 días atrás, con motivo obligatorio ([`contingencia.md`](contingencia.md)). | Supuesto, confirmar con el PO |
| HU-003 | Código universitario | Opcional y único; en la UNSA es el CUI de 8 dígitos. La verificación acepta DNI o código. | Supuesto, confirmar con el PO |
| HU-003 | Nómina de lectores | Un DNI ya registrado se omite al importar; los datos se corrigen con la edición (HU-011). | Supuesto, confirmar con el PO |
| Indicadores | Semestres del tablero | 2026-A de marzo a julio y 2026-B de agosto a diciembre; solo afecta a los atajos de periodo. | Supuesto, confirmar con el PO |

## Catálogo público (ADR-023)

| ID | Pendiente | Supuesto adoptado | Estado |
| --- | --- | --- | --- |
| ADR-023 | Qué muestra el catálogo público | Datos bibliográficos, ejemplares totales y disponibles, y la fecha pactada más próxima de devolución si no hay ninguno. Sin códigos ni datos de lectores. | Supuesto, confirmar con el PO |
| ADR-023 | Límite de consultas | 120 por minuto e IP. | Supuesto |
