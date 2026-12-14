# ADR-023 · Catálogo público sin sesión

**Estado:** Aceptado por el PO el 13/12/2026, después de integrarse · **Fecha:** 08/12/2026

## Contexto

Hasta la Release 1.1 solo el personal podía consultar el catálogo. Un estudiante que quería saber si un libro estaba disponible tenía que ir a la biblioteca o preguntar. Los sistemas de biblioteca suelen tener un catálogo público en línea (OPAC) para eso.

## Decisión

- Página pública **`/consulta`**, sin iniciar sesión y pensada para el celular, enlazada desde el login. La búsqueda queda en la dirección (`/consulta?q=algoritmos`) para poder compartirla.
- Endpoints `@Public()` en `GET /publico/catalogo` (con `q`, `categoria`, `disponibles`, `page` y `limit`) y `GET /publico/catalogo/categorias`.
- Busca por título, autor o categoría, sin distinguir tildes y exigiendo cada palabra. Ordena por título.
- Por obra devuelve **solo datos bibliográficos y conteos**: cuántos ejemplares hay y cuántos están disponibles. Si no hay ninguno, da la **fecha pactada más próxima de devolución** de un préstamo vigente, presentada como aproximada.
- **Nunca expone** códigos de ejemplar, lectores ni préstamos individuales. No aparecen las obras dadas de baja ni las que no tienen ejemplares activos. Una prueba e2e verifica que la respuesta no contiene el DNI, el nombre del lector ni los códigos.
- **Límite de 120 consultas por minuto e IP** (`ThrottlerGuard`, con su propio mensaje de error), para frenar el raspado automático sin molestar a una persona.

## Consecuencias

- Es la primera ruta pública con datos del negocio. Cualquier campo nuevo en `ObraPublicaDto` debe revisarse contra RNF-02 (datos personales).
- Las reservas y los avisos por correo no forman parte de esta decisión; se evaluarán con el uso real.
