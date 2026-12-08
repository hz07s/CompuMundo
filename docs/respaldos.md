# Respaldos y restauración

Hay tres respaldos, cada uno para algo distinto ([ADR-021](adr/ADR-021-carga-masiva-y-respaldos.md)):

| Respaldo                  | Cuándo                                        | Para qué                                               | Dónde                                                                   |
| ------------------------- | --------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| Volcado `pg_dump` cifrado | Automático, todos los días a las 00:30 (Lima) | **Restaurar** la base completa                         | GitHub → Actions → _Respaldo de la base de datos_ → artefacto (30 días) |
| Historial de Neon         | Continuo                                      | Volver a un momento exacto (p. ej., antes de un error) | Consola de Neon → _Restore_ (la ventana depende del plan)               |
| Respaldo en Excel         | Cuando el Administrador lo pide               | Archivo, auditoría, migración                          | App → _Respaldos_ → _Descargar respaldo completo_                       |

## Configurar el respaldo automático (una sola vez)

1. En GitHub: _Settings → Secrets and variables → Actions → New repository secret_:
   - `NEON_DATABASE_URL`: la cadena de conexión de Neon (la misma que usa Render).
   - `RESPALDO_CLAVE`: una frase larga (p. ej., cinco palabras al azar). **Guárdela también en un lugar seguro fuera de GitHub**: sin ella los respaldos no se pueden abrir.
2. _Actions → Respaldo de la base de datos → Run workflow_ para probarlo. Debe terminar en verde y dejar un artefacto `cedis-AAAA-MM-DD.dump.gpg`.

## Restaurar desde el volcado

Se necesita el cliente de PostgreSQL 18 (`pg_restore`) y `gpg` (viene con Git for Windows).

```bash
# 1. Descargar el artefacto del día elegido (GitHub → Actions → ejecución → Artifacts) y descomprimir el .zip.
# 2. Descifrar (pide la frase de RESPALDO_CLAVE):
gpg --output cedis.dump --decrypt cedis-2026-12-09.dump.gpg

# 3. Restaurar en una base NUEVA y revisarla antes de usarla:
createdb "postgresql://usuario:clave@host/cedis_restaurada"
pg_restore --no-owner --no-privileges \
  --dbname "postgresql://usuario:clave@host/cedis_restaurada" cedis.dump
```

4. Verificar que estén los datos (por ejemplo, contar obras, lectores y préstamos) y recién entonces apuntar `DATABASE_URL` de Render a la base restaurada.
5. Borrar `cedis.dump` del equipo cuando termine: contiene datos personales.

> No restaure encima de la base de producción: si algo sale mal no hay vuelta atrás. Con Neon lo más simple es crear una rama desde el momento deseado o una base nueva y cambiar la conexión.

## Respaldo en Excel

Solo el Administrador lo descarga. Tiene una hoja por tabla (obras, ejemplares, lectores con DNI completo, préstamos, desbloqueos y usuarios sin contraseñas), todas de la misma instantánea. Como incluye datos personales (Ley 29733):

- guárdelo en una carpeta con acceso restringido, no en el escritorio ni en USB sin cifrar;
- no lo envíe por correo ni por WhatsApp;
- cada descarga queda registrada en el log de la API con el usuario.
