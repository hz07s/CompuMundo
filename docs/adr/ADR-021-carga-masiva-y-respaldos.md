# ADR-021 · Carga masiva del catálogo, exportaciones y respaldos

**Estado:** Aceptado por el PO el 13/12/2026, después de integrarse · **Fecha:** 09/12/2026

## Contexto

El CEDIS empieza con un inventario en cuadernos y hojas de Excel: registrar cientos de obras una por una con el formulario de HU-002 tomaría días. Además faltaban funciones que cualquier sistema de biblioteca en uso real necesita:

- buscar en el catálogo (el listado solo paginaba);
- agregar ejemplares a una obra que ya existe (el endpoint existía, pero no tenía pantalla);
- corregir erratas de una obra y dar de baja ejemplares perdidos o deteriorados;
- sacar los datos del sistema: inventario del catálogo, historial de préstamos y un respaldo completo;
- un respaldo de la base de datos que no dependa de que alguien se acuerde de hacerlo.

Sistemas como Koha o PMB resuelven la carga con importación por lotes con vista previa y los respaldos con volcados automáticos de la base de datos. Seguimos el mismo modelo, a la escala del CEDIS.

## Decisión

### Carga masiva (Bibliotecario)

- Plantilla descargable en **Excel** (con la lista de categorías en uso, validaciones e instrucciones) y en **CSV** (`;` y UTF-8 con BOM, como lo abre Excel en español).
- Se acepta `.xlsx` y `.csv` (coma, punto y coma o tabulación; UTF-8 o el ANSI de Excel en Windows), hasta 5 MB, 2000 filas y 5000 ejemplares por archivo.
- Los encabezados se reconocen sin importar tildes ni mayúsculas, con alias usuales («Autor», «Materia», «Tomo», «Copias»…), aunque haya un título encima.
- **Dos pasos:** `POST /catalogo/importacion/vista-previa` valida todo sin guardar; `POST /catalogo/importacion` vuelve a validar el mismo archivo y guarda **solo las filas válidas** en una transacción. Cada fila se valida con el mismo `CrearObraDto` y las mismas reglas de fechas del formulario.
- La fecha de publicación admite solo el año (lo habitual en una ficha bibliográfica), mes/año, `DD/MM/AAAA` o `AAAA-MM-DD`. Si falta el año de edición, se toma el de publicación. Cada ajuste se informa como aviso.
- **Sin duplicados:** una obra con el mismo título, autores, volumen y año de edición (sin mirar tildes ni mayúsculas) no se crea de nuevo; se le agregan los ejemplares. Si una fila repite otra del archivo, sus ejemplares se suman a esa obra.
- Si la categoría ya existe con otra escritura («matematica» vs «Matemática»), se usa la existente.
- Los códigos se reservan en un solo rango y son consecutivos por obra. El resultado devuelve los códigos de cada obra para imprimir las etiquetas.

### Catálogo

- `GET /obras?q=&categoria=`: busca en título, autores, categoría y código de ejemplar, sin distinguir tildes.
- `GET /obras/categorias`, `PATCH /obras/:id` (corrección de datos) y `PATCH /obras/:id/ejemplares/:ejemplarId/baja` (baja lógica, RNF-07; no se permite si el ejemplar está prestado).

### Exportaciones

- `GET /catalogo/exportacion.xlsx` (Bibliotecario): obras con disponibilidad y una hoja por ejemplar con la columna «Verificado en estante» para el inventario.
- `GET /prestamos/exportacion.xlsx` (ambos roles): el historial con los mismos filtros de la pantalla. El DNI va enmascarado (RNF-02).

### Respaldos

- **Respaldo automático (el que sirve para restaurar):** el workflow `respaldo-bd.yml` hace un `pg_dump` diario de Neon a las 00:30 de Lima, lo **cifra con AES-256** y lo guarda 30 días como artefacto de GitHub Actions. Se cifra siempre porque el repositorio es público y el volcado tiene datos personales (Ley 29733).
- **Respaldo legible (Administrador):** `GET /respaldos/completo.xlsx` exporta todas las tablas en una misma instantánea (`REPEATABLE READ`), con el DNI completo y sin contraseñas ni tokens. Sirve para archivo, auditoría o migrar a otro sistema; no para restaurar.
- Neon conserva además su historial para restaurar a un punto en el tiempo (la ventana depende del plan).
- El procedimiento de restauración está en [`docs/respaldos.md`](../respaldos.md).

## Alternativas descartadas

- **Importar sin vista previa:** un error en la fila 300 obligaría a revertir todo o dejaría el catálogo a medias. La vista previa deja corregir antes.
- **Rechazar todo el archivo si una fila falla:** obliga a corregir cientos de filas antes de cargar las buenas; importar solo las válidas y mostrar las que faltan es más práctico para el Bibliotecario.
- **Restaurar desde la aplicación:** una restauración sobrescribe la base y no se puede deshacer; se deja como procedimiento manual documentado, con `pg_restore` sobre una base nueva.

## Consecuencias

- El Bibliotecario puede cargar el inventario inicial en minutos y mantenerlo desde Excel.
- Hay que crear los secretos `NEON_DATABASE_URL` y `RESPALDO_CLAVE` en GitHub; sin ellos el workflow avisa y no hace nada. La frase de `RESPALDO_CLAVE` debe guardarse también fuera de GitHub: sin ella los respaldos no se pueden abrir.
- El respaldo en Excel contiene datos personales: su descarga queda en el log de la API con el usuario que lo pidió.
