-- Usuario de Postgres SOLO LECTURA para la plataforma web (visor de chats).
-- Córrelo UNA vez en el servidor, como el dueño de biaani_db:
--   sudo -u postgres psql -d biaani_db -f sql/rol-solo-lectura.sql
--   sudo -u postgres psql -d biaani_db -c "\password biaani_web"
-- La contraseña la escribes tú en ese momento; no va en este archivo ni en el repo.
-- Después pon en plataforma/.env (en el servidor):
--   DATABASE_URL=postgresql://biaani_web:LA_CONTRASEÑA@127.0.0.1:5432/biaani_db

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biaani_web') THEN
    CREATE ROLE biaani_web LOGIN;   -- sin contraseña hasta que corras \password
  END IF;
END $$;

-- Pocas conexiones, consultas cortas y TODO en solo lectura
ALTER ROLE biaani_web CONNECTION LIMIT 5;
ALTER ROLE biaani_web SET default_transaction_read_only = on;
ALTER ROLE biaani_web SET statement_timeout = '5s';

-- Quitar cualquier permiso heredado y dar solo lo necesario
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM biaani_web;
GRANT CONNECT ON DATABASE biaani_db TO biaani_web;
GRANT USAGE ON SCHEMA public TO biaani_web;
GRANT SELECT ON users, conversations, messages TO biaani_web;

-- Comprobar (debe decir solo SELECT en las 3 tablas):
--   SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE grantee = 'biaani_web';
