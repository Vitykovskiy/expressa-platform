-- Представление фиксирует набор и имена прежних столбцов. PostgreSQL сохраняет
-- его связи при переименовании столбца и не включает добавленный столбец.
CREATE TEMP TABLE migration_tables (relation name PRIMARY KEY) ON COMMIT DROP;

CREATE FUNCTION pg_temp.capture_records() RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  relation_name text;
BEGIN
  FOR relation_name IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    INSERT INTO migration_tables VALUES (relation_name);
    EXECUTE format('CREATE TEMP VIEW %I AS SELECT * FROM public.%I',
                   'after_' || relation_name, relation_name);
    EXECUTE format('CREATE TEMP TABLE %I ON COMMIT DROP AS TABLE public.%I',
                   'before_' || relation_name, relation_name);
  END LOOP;
END;
$$;

CREATE FUNCTION pg_temp.confirm_records() RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  relation_name text;
  missing boolean;
BEGIN
  FOR relation_name IN SELECT relation FROM migration_tables LOOP
    EXECUTE format('SELECT EXISTS (TABLE pg_temp.%I EXCEPT ALL TABLE pg_temp.%I)',
                   'before_' || relation_name, 'after_' || relation_name) INTO missing;
    IF missing THEN
      RAISE EXCEPTION 'Migration changed preserved records in %', relation_name;
    END IF;
    EXECUTE format('DROP VIEW pg_temp.%I', 'after_' || relation_name);
    EXECUTE format('DROP TABLE pg_temp.%I', 'before_' || relation_name);
  END LOOP;
  DELETE FROM migration_tables;
END;
$$;
