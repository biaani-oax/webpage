-- Crea la base de la plataforma (usuarios, herramientas, permisos) y su dueño. Una sola vez:
--   sudo -u postgres psql -f sql/crear-base-plataforma.sql
--   sudo -u postgres psql -c "\password biaani_plataforma"
-- En plataforma/.env:
--   PLATAFORMA_DATABASE_URL=postgresql://biaani_plataforma:LA_CONTRASEÑA@127.0.0.1:5432/biaani_plataforma
-- Las tablas las crea la app sola al arrancar (sql/plataforma.sql).

SELECT 'CREATE ROLE biaani_plataforma LOGIN CONNECTION LIMIT 10'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biaani_plataforma')\gexec

SELECT 'CREATE DATABASE biaani_plataforma OWNER biaani_plataforma ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'biaani_plataforma')\gexec

-- Que nadie más (ni el bot) pueda conectarse a esta base
REVOKE ALL ON DATABASE biaani_plataforma FROM PUBLIC;
