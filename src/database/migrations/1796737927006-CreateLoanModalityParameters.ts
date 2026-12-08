import { MigrationInterface, QueryRunner } from "typeorm";
export class CreateLoanModalityParameters1796737927006
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM public.loan_modality_parameters
          WHERE loan_procedure_id IS NULL
        ) THEN
          RAISE EXCEPTION  'No se puede replicar loan_modality_parameters: existen registros con loan_procedure_id NULL en public.loan_modality_parameters.';
        END IF;
        IF EXISTS (
          SELECT procedure_modality_id, loan_procedure_id
          FROM public.loan_modality_parameters
          GROUP BY procedure_modality_id, loan_procedure_id
          HAVING COUNT(*) > 1
        ) THEN
          RAISE EXCEPTION  'No se puede replicar loan_modality_parameters: existen duplicados en (procedure_modality_id, loan_procedure_id) en public.loan_modality_parameters.';
        END IF;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE SCHEMA IF NOT EXISTS loans;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS loans.loan_modality_parameters (
        procedure_modality_id BIGINT NOT NULL,
        debt_index DOUBLE PRECISION NULL,
        quantity_ballots SMALLINT NOT NULL,
        guarantors SMALLINT NOT NULL,
        max_lenders SMALLINT NOT NULL,
        min_guarantor_category DOUBLE PRECISION NULL,
        max_guarantor_category DOUBLE PRECISION NULL,
        min_lender_category DOUBLE PRECISION NULL,
        max_lender_category DOUBLE PRECISION NULL,
        max_cosigner INTEGER NOT NULL,
        personal_reference BOOLEAN NOT NULL,
        maximum_amount_modality INTEGER NULL,
        minimum_amount_modality INTEGER NULL,
        maximum_term_modality SMALLINT NULL,
        minimum_term_modality SMALLINT NULL,
        print_contract_platform BOOLEAN NOT NULL,
        print_receipt_fund_rotary BOOLEAN NOT NULL,
        print_form_qualification_platform BOOLEAN NOT NULL,
        loan_procedure_id BIGINT NOT NULL,
        max_approved_amount DOUBLE PRECISION NULL,
        guarantor_debt_index DOUBLE PRECISION NULL,
        loan_month_term DOUBLE PRECISION NOT NULL,
        coverage_percentage DOUBLE PRECISION NOT NULL,
        eval_percentage DOUBLE PRECISION NULL,
        suggested_debt_index DOUBLE PRECISION NOT NULL,
        modality_refinancing_id BIGINT NULL,
        modality_reprogramming_id BIGINT NULL,
        PRIMARY KEY (procedure_modality_id, loan_procedure_id)
      );
    `);
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION
      public.replicate_loan_modality_parameters_to_loans()
      RETURNS TRIGGER
      LANGUAGE plpgsql
      AS $$
      BEGIN
        IF TG_OP = 'INSERT' THEN
          DELETE FROM loans.loan_modality_parameters
          WHERE procedure_modality_id = NEW.procedure_modality_id
            AND loan_procedure_id = NEW.loan_procedure_id;
          INSERT INTO loans.loan_modality_parameters
          SELECT ( jsonb_populate_record( NULL::loans.loan_modality_parameters, to_jsonb(NEW) )
          ).*;
          RETURN NEW;
        ELSIF TG_OP = 'UPDATE' THEN
          DELETE FROM loans.loan_modality_parameters
          WHERE procedure_modality_id = OLD.procedure_modality_id
            AND loan_procedure_id = OLD.loan_procedure_id;
          DELETE FROM loans.loan_modality_parameters
          WHERE procedure_modality_id = NEW.procedure_modality_id
            AND loan_procedure_id = NEW.loan_procedure_id;
          INSERT INTO loans.loan_modality_parameters
          SELECT ( jsonb_populate_record( NULL::loans.loan_modality_parameters,  to_jsonb(NEW))
          ).*;
          RETURN NEW;
        ELSIF TG_OP = 'DELETE' THEN
          DELETE FROM loans.loan_modality_parameters
          WHERE procedure_modality_id = OLD.procedure_modality_id AND loan_procedure_id = OLD.loan_procedure_id;
          RETURN OLD;
        END IF;
        RETURN NULL;
      END;
      $$;
    `);
    //Trigger solamente en public.
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_replicate_loan_modality_parameters_to_loans ON public.loan_modality_parameters;
    `);
    await queryRunner.query(`
      CREATE TRIGGER
      trg_replicate_loan_modality_parameters_to_loans
      AFTER INSERT OR UPDATE OR DELETE
      ON public.loan_modality_parameters
      FOR EACH ROW
      EXECUTE FUNCTION public.replicate_loan_modality_parameters_to_loans();
    `);
    //Copiar los registros.
    await queryRunner.query(`
      INSERT INTO loans.loan_modality_parameters
      SELECT (  jsonb_populate_record(  NULL::loans.loan_modality_parameters, to_jsonb(origen)
        )
      ).*
      FROM public.loan_modality_parameters AS origen
      ON CONFLICT (procedure_modality_id, loan_procedure_id)
      DO UPDATE SET
        debt_index = EXCLUDED.debt_index,
        quantity_ballots = EXCLUDED.quantity_ballots,
        guarantors = EXCLUDED.guarantors,
        max_lenders = EXCLUDED.max_lenders,
        min_guarantor_category = EXCLUDED.min_guarantor_category,
        max_guarantor_category = EXCLUDED.max_guarantor_category,
        min_lender_category = EXCLUDED.min_lender_category,
        max_lender_category = EXCLUDED.max_lender_category,
        max_cosigner = EXCLUDED.max_cosigner,
        personal_reference = EXCLUDED.personal_reference,
        maximum_amount_modality = EXCLUDED.maximum_amount_modality,
        minimum_amount_modality = EXCLUDED.minimum_amount_modality,
        maximum_term_modality = EXCLUDED.maximum_term_modality,
        minimum_term_modality = EXCLUDED.minimum_term_modality,
        print_contract_platform = EXCLUDED.print_contract_platform,
        print_receipt_fund_rotary = EXCLUDED.print_receipt_fund_rotary,
        print_form_qualification_platform = EXCLUDED.print_form_qualification_platform,
        max_approved_amount = EXCLUDED.max_approved_amount,
        guarantor_debt_index = EXCLUDED.guarantor_debt_index,
        loan_month_term = EXCLUDED.loan_month_term,
        coverage_percentage = EXCLUDED.coverage_percentage,
        eval_percentage = EXCLUDED.eval_percentage,
        suggested_debt_index = EXCLUDED.suggested_debt_index,
        modality_refinancing_id = EXCLUDED.modality_refinancing_id,
        modality_reprogramming_id = EXCLUDED.modality_reprogramming_id;
    `);
    await queryRunner.query(`
      DELETE FROM loans.loan_modality_parameters AS destino
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.loan_modality_parameters AS origen
        WHERE origen.procedure_modality_id = destino.procedure_modality_id
          AND origen.loan_procedure_id = destino.loan_procedure_id
      );
    `);
    // que ambas tablas sean idénticas.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS ( SELECT to_jsonb(origen)
          FROM public.loan_modality_parameters AS origen
          EXCEPT ALL
          SELECT to_jsonb(destino)
          FROM loans.loan_modality_parameters AS destino
        )
        OR EXISTS (
          SELECT to_jsonb(destino)
          FROM loans.loan_modality_parameters AS destino
          EXCEPT ALL
          SELECT to_jsonb(origen)
          FROM public.loan_modality_parameters AS origen
        ) THEN
          RAISE EXCEPTION 'Migración inconsistente: public.loan_modality_parameters y loans.loan_modality_parameters tienen datos diferentes';
        END IF;
        RAISE NOTICE 'OK: ambas tablas tienen exactamente los mismos datos';
      END;
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS
      trg_replicate_loan_modality_parameters_to_loans
      ON public.loan_modality_parameters;
    `);
    await queryRunner.query(`
      DROP FUNCTION IF EXISTS
      public.replicate_loan_modality_parameters_to_loans();
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS loans.loan_modality_parameters;
    `);
  }
}