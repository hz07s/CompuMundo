import { Injectable, Logger } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import type { UsuarioAutenticado } from '../auth/auth.types';
import { agregarHoja, fechaExcel } from '../common/utils/excel';

/** Una hoja del respaldo: consulta y columnas (encabezado → columna SQL). */
interface HojaRespaldo {
  nombre: string;
  sql: string;
  columnas: {
    encabezado: string;
    campo: string;
    ancho: number;
    fecha?: 'dia' | 'hora';
  }[];
}

/**
 * Todas las tablas de negocio, con nombres legibles en vez de UUID donde
 * ayuda. Las contraseñas y los tokens nunca salen (RNF-02).
 */
const HOJAS: HojaRespaldo[] = [
  {
    nombre: 'Obras',
    sql: `SELECT o.id, o.titulo, array_to_string(o.autores, '; ') AS autores, o.categoria,
                 o.fecha_publicacion::text, o.anio_edicion, o.volumen, o.activo, o.creado_en,
                 c.nombre_usuario AS creado_por, o.actualizado_en, a.nombre_usuario AS actualizado_por
          FROM obras o LEFT JOIN usuarios c ON c.id = o.creado_por LEFT JOIN usuarios a ON a.id = o.actualizado_por
          ORDER BY o.creado_en, o.id`,
    columnas: [
      { encabezado: 'ID', campo: 'id', ancho: 38 },
      { encabezado: 'Título', campo: 'titulo', ancho: 42 },
      { encabezado: 'Autores', campo: 'autores', ancho: 32 },
      { encabezado: 'Categoría', campo: 'categoria', ancho: 24 },
      {
        encabezado: 'Fecha de publicación',
        campo: 'fecha_publicacion',
        ancho: 18,
        fecha: 'dia',
      },
      { encabezado: 'Año de edición', campo: 'anio_edicion', ancho: 14 },
      { encabezado: 'Volumen', campo: 'volumen', ancho: 10 },
      { encabezado: 'Activo', campo: 'activo', ancho: 8 },
      { encabezado: 'Creado el', campo: 'creado_en', ancho: 18, fecha: 'hora' },
      { encabezado: 'Creado por', campo: 'creado_por', ancho: 14 },
      {
        encabezado: 'Actualizado el',
        campo: 'actualizado_en',
        ancho: 18,
        fecha: 'hora',
      },
      { encabezado: 'Actualizado por', campo: 'actualizado_por', ancho: 14 },
    ],
  },
  {
    nombre: 'Ejemplares',
    sql: `SELECT e.id, e.codigo, e.obra_id, o.titulo, e.estado::text, e.activo, e.creado_en,
                 c.nombre_usuario AS creado_por, e.actualizado_en, a.nombre_usuario AS actualizado_por
          FROM ejemplares e JOIN obras o ON o.id = e.obra_id
          LEFT JOIN usuarios c ON c.id = e.creado_por LEFT JOIN usuarios a ON a.id = e.actualizado_por
          ORDER BY e.codigo`,
    columnas: [
      { encabezado: 'ID', campo: 'id', ancho: 38 },
      { encabezado: 'Código', campo: 'codigo', ancho: 20 },
      { encabezado: 'ID de la obra', campo: 'obra_id', ancho: 38 },
      { encabezado: 'Título', campo: 'titulo', ancho: 42 },
      { encabezado: 'Estado', campo: 'estado', ancho: 12 },
      { encabezado: 'Activo', campo: 'activo', ancho: 8 },
      { encabezado: 'Creado el', campo: 'creado_en', ancho: 18, fecha: 'hora' },
      { encabezado: 'Creado por', campo: 'creado_por', ancho: 14 },
      {
        encabezado: 'Actualizado el',
        campo: 'actualizado_en',
        ancho: 18,
        fecha: 'hora',
      },
      { encabezado: 'Actualizado por', campo: 'actualizado_por', ancho: 14 },
    ],
  },
  {
    nombre: 'Lectores',
    sql: `SELECT l.id, l.dni, l.nombres, l.apellidos, l.categoria, l.fecha_nacimiento::text,
                 l.apoderado_dni, l.apoderado_nombre, l.consentimiento_apoderado, l.activo, l.creado_en,
                 c.nombre_usuario AS creado_por, l.actualizado_en, a.nombre_usuario AS actualizado_por
          FROM lectores l LEFT JOIN usuarios c ON c.id = l.creado_por LEFT JOIN usuarios a ON a.id = l.actualizado_por
          ORDER BY l.apellidos, l.nombres`,
    columnas: [
      { encabezado: 'ID', campo: 'id', ancho: 38 },
      { encabezado: 'DNI', campo: 'dni', ancho: 10 },
      { encabezado: 'Nombres', campo: 'nombres', ancho: 22 },
      { encabezado: 'Apellidos', campo: 'apellidos', ancho: 26 },
      { encabezado: 'Categoría', campo: 'categoria', ancho: 16 },
      {
        encabezado: 'Fecha de nacimiento',
        campo: 'fecha_nacimiento',
        ancho: 18,
        fecha: 'dia',
      },
      { encabezado: 'DNI del apoderado', campo: 'apoderado_dni', ancho: 16 },
      { encabezado: 'Apoderado', campo: 'apoderado_nombre', ancho: 30 },
      {
        encabezado: 'Consentimiento',
        campo: 'consentimiento_apoderado',
        ancho: 14,
      },
      { encabezado: 'Activo', campo: 'activo', ancho: 8 },
      { encabezado: 'Creado el', campo: 'creado_en', ancho: 18, fecha: 'hora' },
      { encabezado: 'Creado por', campo: 'creado_por', ancho: 14 },
      {
        encabezado: 'Actualizado el',
        campo: 'actualizado_en',
        ancho: 18,
        fecha: 'hora',
      },
      { encabezado: 'Actualizado por', campo: 'actualizado_por', ancho: 14 },
    ],
  },
  {
    nombre: 'Préstamos',
    sql: `SELECT p.id, p.fecha_prestamo::text, e.codigo, o.titulo, p.lector_id,
                 l.apellidos || ', ' || l.nombres AS lector, p.fecha_devolucion::text, p.fecha_devuelto::text,
                 p.estado::text, p.justificacion, p.creado_en, c.nombre_usuario AS creado_por,
                 p.actualizado_en, a.nombre_usuario AS actualizado_por
          FROM prestamos p JOIN ejemplares e ON e.id = p.ejemplar_id JOIN obras o ON o.id = e.obra_id
          JOIN lectores l ON l.id = p.lector_id
          LEFT JOIN usuarios c ON c.id = p.creado_por LEFT JOIN usuarios a ON a.id = p.actualizado_por
          ORDER BY p.fecha_prestamo, p.creado_en`,
    columnas: [
      { encabezado: 'ID', campo: 'id', ancho: 38 },
      {
        encabezado: 'Fecha de préstamo',
        campo: 'fecha_prestamo',
        ancho: 16,
        fecha: 'dia',
      },
      { encabezado: 'Código', campo: 'codigo', ancho: 20 },
      { encabezado: 'Título', campo: 'titulo', ancho: 40 },
      { encabezado: 'ID del lector', campo: 'lector_id', ancho: 38 },
      { encabezado: 'Lector', campo: 'lector', ancho: 30 },
      {
        encabezado: 'Devolver hasta',
        campo: 'fecha_devolucion',
        ancho: 15,
        fecha: 'dia',
      },
      {
        encabezado: 'Devuelto el',
        campo: 'fecha_devuelto',
        ancho: 14,
        fecha: 'dia',
      },
      { encabezado: 'Estado', campo: 'estado', ancho: 11 },
      { encabezado: 'Justificación', campo: 'justificacion', ancho: 45 },
      {
        encabezado: 'Registrado el',
        campo: 'creado_en',
        ancho: 18,
        fecha: 'hora',
      },
      { encabezado: 'Registrado por', campo: 'creado_por', ancho: 14 },
      {
        encabezado: 'Actualizado el',
        campo: 'actualizado_en',
        ancho: 18,
        fecha: 'hora',
      },
      { encabezado: 'Actualizado por', campo: 'actualizado_por', ancho: 14 },
    ],
  },
  {
    nombre: 'Desbloqueos',
    sql: `SELECT d.creado_en, l.apellidos || ', ' || l.nombres AS lector, d.lector_id, d.motivo,
                 u.nombre_usuario AS administrador
          FROM desbloqueos_lector d JOIN lectores l ON l.id = d.lector_id
          JOIN usuarios u ON u.id = d.desbloqueado_por ORDER BY d.creado_en`,
    columnas: [
      { encabezado: 'Fecha', campo: 'creado_en', ancho: 18, fecha: 'hora' },
      { encabezado: 'Lector', campo: 'lector', ancho: 30 },
      { encabezado: 'ID del lector', campo: 'lector_id', ancho: 38 },
      { encabezado: 'Motivo', campo: 'motivo', ancho: 60 },
      { encabezado: 'Administrador', campo: 'administrador', ancho: 16 },
    ],
  },
  {
    nombre: 'Usuarios',
    sql: `SELECT u.nombre_usuario, u.rol::text, u.email, u.activo, u.creado_en, c.nombre_usuario AS creado_por,
                 u.actualizado_en
          FROM usuarios u LEFT JOIN usuarios c ON c.id = u.creado_por ORDER BY u.creado_en`,
    columnas: [
      { encabezado: 'Usuario', campo: 'nombre_usuario', ancho: 18 },
      { encabezado: 'Rol', campo: 'rol', ancho: 16 },
      { encabezado: 'Correo de Google', campo: 'email', ancho: 30 },
      { encabezado: 'Activo', campo: 'activo', ancho: 8 },
      { encabezado: 'Creado el', campo: 'creado_en', ancho: 18, fecha: 'hora' },
      { encabezado: 'Creado por', campo: 'creado_por', ancho: 14 },
      {
        encabezado: 'Actualizado el',
        campo: 'actualizado_en',
        ancho: 18,
        fecha: 'hora',
      },
    ],
  },
];

const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;

function valor(v: unknown, fecha?: 'dia' | 'hora'): unknown {
  if (v === null || v === undefined) return null;
  if (fecha === 'dia') return fechaExcel(v as string);
  // Excel no maneja zonas horarias: se escribe la hora de Lima (UTC-5, sin horario de verano).
  if (fecha === 'hora' && v instanceof Date) {
    return new Date(v.getTime() - DESFASE_LIMA_MS);
  }
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  return v;
}

/**
 * Respaldo completo en Excel (ADR-021): copia legible de todos los datos para
 * archivo, auditoría o migración. No reemplaza al respaldo automático de la
 * base de datos (pg_dump diario), que es el que se usa para restaurar.
 */
@Injectable()
export class RespaldosService {
  private readonly logger = new Logger(RespaldosService.name);

  constructor(private readonly dataSource: DataSource) {}

  async generar(
    usuario: UsuarioAutenticado,
    ahora: Date = new Date(),
  ): Promise<Buffer> {
    const libro = new ExcelJS.Workbook();
    libro.creator = 'CompuMundo CEDIS';
    libro.created = ahora;
    const resumen = libro.addWorksheet('Resumen');
    resumen.getColumn(1).width = 30;
    resumen.getColumn(2).width = 40;
    resumen.addRow(['Respaldo de CompuMundo CEDIS']).font = {
      bold: true,
      size: 14,
    };
    resumen.addRow([
      'Generado',
      new Intl.DateTimeFormat('es-PE', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'America/Lima',
      }).format(ahora),
    ]);
    resumen.addRow(['Generado por', usuario.nombreUsuario]);
    resumen
      .addRow([
        'Aviso',
        'Contiene datos personales (DNI de lectores y apoderados). Guárdelo en un lugar seguro (Ley 29733).',
      ])
      .getCell(2).alignment = { wrapText: true };
    resumen.addRow([]);
    resumen.addRow(['Hoja', 'Registros']).font = { bold: true };

    await this.dataSource.transaction('REPEATABLE READ', async (m) => {
      // Una sola instantánea: todas las hojas cuadran entre sí.
      for (const h of HOJAS) {
        const filas = await m.query<Record<string, unknown>[]>(h.sql);
        const hoja = agregarHoja(
          libro,
          h.nombre,
          h.columnas,
          filas.map((f) => h.columnas.map((c) => valor(f[c.campo], c.fecha))),
        );
        h.columnas.forEach((c, i) => {
          if (c.fecha) {
            hoja.getColumn(i + 1).numFmt =
              c.fecha === 'dia' ? 'dd/mm/yyyy' : 'dd/mm/yyyy hh:mm';
          }
        });
        resumen.addRow([h.nombre, filas.length]);
      }
    });

    this.logger.log(
      `Respaldo completo descargado por ${usuario.nombreUsuario}`,
    );
    return Buffer.from(await libro.xlsx.writeBuffer());
  }
}
