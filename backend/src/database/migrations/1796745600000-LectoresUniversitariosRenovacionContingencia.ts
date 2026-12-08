import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Release 1.1 (ADR-022): código universitario y escuela del lector,
 * renovaciones del préstamo (RN-10) y nota del registro diferido por
 * contingencia (R-07).
 */
export class LectoresUniversitariosRenovacionContingencia1796745600000 implements MigrationInterface {
  name = 'LectoresUniversitariosRenovacionContingencia1796745600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "lectores" ADD "codigo" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "lectores" ADD "escuela" character varying(100)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_lectores_codigo" ON "lectores" ("codigo") WHERE "codigo" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "prestamos" ADD "renovaciones" smallint NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "prestamos" ADD "nota_contingencia" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "prestamos" DROP COLUMN "nota_contingencia"`,
    );
    await queryRunner.query(
      `ALTER TABLE "prestamos" DROP COLUMN "renovaciones"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_lectores_codigo"`);
    await queryRunner.query(`ALTER TABLE "lectores" DROP COLUMN "escuela"`);
    await queryRunner.query(`ALTER TABLE "lectores" DROP COLUMN "codigo"`);
  }
}
