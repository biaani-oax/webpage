-- Usuario de Postgres de la plataforma web DENTRO de la base del chatbot (biaani_chatbot).
-- Lee las conversaciones y solo puede AGREGAR versiones de ajustes del bot.
-- Córrelo como el dueño de la base (se puede repetir sin problema):
--   sudo -u postgres psql -d biaani_chatbot -f sql/rol-chatbot.sql
--   sudo -u postgres psql -d biaani_chatbot -c "\password biaani_web"      (solo la primera vez)
-- En plataforma/.env:
--   DATABASE_URL=postgresql://biaani_web:LA_CONTRASEÑA@127.0.0.1:5432/biaani_chatbot
-- Requiere que whatsapp-chatbot ya haya creado la tabla bot_ajustes (arranca el bot actualizado una vez).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biaani_web') THEN
    CREATE ROLE biaani_web LOGIN;   -- sin contraseña hasta que corras \password
  END IF;
END $$;

-- Pocas conexiones (alcanzan para dos copias de la plataforma), consultas cortas y todo en solo lectura salvo que el código pida escribir
ALTER ROLE biaani_web CONNECTION LIMIT 10;
ALTER ROLE biaani_web SET default_transaction_read_only = on;
ALTER ROLE biaani_web SET statement_timeout = '5s';

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM biaani_web;
GRANT CONNECT ON DATABASE biaani_chatbot TO biaani_web;
GRANT USAGE ON SCHEMA public TO biaani_web;
GRANT SELECT ON users, conversations, messages TO biaani_web;

-- Ajustes del bot: leer y agregar versiones (nunca cambiar ni borrar las anteriores)
GRANT SELECT, INSERT ON bot_ajustes TO biaani_web;
GRANT USAGE ON SEQUENCE bot_ajustes_id_seq TO biaani_web;

-- Comprobar:
--   SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE grantee = 'biaani_web';
