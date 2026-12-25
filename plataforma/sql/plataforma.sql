-- Base de la plataforma web (biaani_plataforma). La app la crea/actualiza sola al arrancar:
-- todo es "IF NOT EXISTS", se puede correr las veces que sea sin borrar nada.
-- Está separada de la base del chatbot a propósito: el bot (que habla con un LLM)
-- nunca tiene acceso a datos de alumnos.

-- Personas que entran con Google
CREATE TABLE IF NOT EXISTS usuarios (
    id               BIGSERIAL PRIMARY KEY,
    correo           TEXT NOT NULL UNIQUE CHECK (correo = lower(correo)),
    nombre_google    TEXT,
    -- pendiente: entró pero Biaani no lo ha activado (solo ve su perfil)
    -- activo: ve Moodle y sus herramientas · pausado: membresía en pausa (solo perfil)
    -- bloqueado: no puede entrar
    estado           TEXT NOT NULL DEFAULT 'pendiente'
                     CHECK (estado IN ('pendiente', 'activo', 'pausado', 'bloqueado')),
    nombre           TEXT,
    apellidos        TEXT,
    fecha_nacimiento DATE,
    telefono         TEXT,
    tutor_nombre     TEXT,
    tutor_telefono   TEXT,
    escuela          TEXT,
    grado            TEXT,
    foto             TEXT,              -- nombre del archivo en FOTOS_DIR
    notas_admin      TEXT,              -- solo las ve administración
    creado           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ultimo_acceso    TIMESTAMPTZ
);

-- Servicios a los que se puede dar acceso (Moodle, ComfyUI, archivos, GPU…)
CREATE TABLE IF NOT EXISTS herramientas (
    id          BIGSERIAL PRIMARY KEY,
    clave       TEXT NOT NULL UNIQUE CHECK (clave ~ '^[a-z0-9-]{2,40}$'),
    nombre      TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    url         TEXT,                   -- vacío = "Próximamente"
    icono       TEXT NOT NULL DEFAULT 'chip-ia',
    -- todos: cualquier alumno activo · asignada: solo a quien se la des · admin: solo administración
    para        TEXT NOT NULL DEFAULT 'asignada' CHECK (para IN ('todos', 'asignada', 'admin')),
    orden       INT  NOT NULL DEFAULT 100,
    activa      BOOLEAN NOT NULL DEFAULT TRUE
);

-- Quién tiene qué herramienta (url_propia: p. ej. el ComfyUI de SU estación de trabajo)
CREATE TABLE IF NOT EXISTS permisos (
    usuario_id     BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    herramienta_id BIGINT NOT NULL REFERENCES herramientas(id) ON DELETE CASCADE,
    url_propia     TEXT,
    vence          DATE,               -- vacío = sin fecha de vencimiento
    creado         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (usuario_id, herramienta_id)
);

-- Pases de un solo uso para entrar a Moodle con esta cuenta (app/aula.py). Viven segundos y
-- se guarda solo su huella: leer la tabla no sirve para entrar.
CREATE TABLE IF NOT EXISTS pases_aula (
    huella     TEXT PRIMARY KEY,
    tipo       TEXT NOT NULL CHECK (tipo IN ('codigo', 'token')),
    usuario_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    vence      TIMESTAMPTZ NOT NULL
);

-- Ajustes de la plataforma que se cambian desde el panel
CREATE TABLE IF NOT EXISTS ajustes (
    clave       TEXT PRIMARY KEY,
    valor       JSONB NOT NULL,
    actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    autor       TEXT
);

-- Bitácora de cambios hechos en el panel (quién, qué, cuándo)
CREATE TABLE IF NOT EXISTS bitacora (
    id      BIGSERIAL PRIMARY KEY,
    cuando  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    correo  TEXT NOT NULL,
    accion  TEXT NOT NULL,
    detalle JSONB NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_bitacora_cuando ON bitacora (cuando DESC);

-- Asistente flotante: cuántas veces apareció o lo tocaron, por día. Son sumas: no guarda quién fue.
CREATE TABLE IF NOT EXISTS asistente_conteo (
    dia     DATE NOT NULL DEFAULT CURRENT_DATE,
    tipo    TEXT NOT NULL,              -- aparece, clic, accion
    seccion TEXT NOT NULL,
    accion  TEXT NOT NULL DEFAULT '',   -- texto del botón (solo si tipo = accion)
    n       BIGINT NOT NULL DEFAULT 1,
    PRIMARY KEY (dia, tipo, seccion, accion)
);

-- Herramientas iniciales (solo si no existen; después se editan en el panel)
INSERT INTO herramientas (clave, nombre, descripcion, icono, para, orden) VALUES
  ('moodle',       'Moodle',            'Tus cursos, guías, actividades y exámenes.',               'birrete', 'todos',    10),
  ('moodle-admin', 'Moodle · administración', 'Cursos, calificaciones y alta de alumnos.',          'robot',   'admin',    11),
  -- Easy!Appointments (agenda/README.md). URL: https://TU-AGENDA/index.php/calendar, se pone en Herramientas
  ('agenda-admin', 'Agenda · clases muestra', 'Quién agendó clase muestra, horarios y cupo.',       'calendario', 'admin', 12),
  ('comfyui',      'ComfyUI',           'Genera imágenes con IA en tu estación de trabajo.',       'camara',  'asignada', 20),
  ('anythingllm',  'AnythingLLM',       'Platica con modelos de lenguaje locales.',                 'chip-ia', 'asignada', 30),
  ('archivos',     'Mis archivos',      'Los archivos de tu estación de trabajo.',                  'conector','asignada', 40),
  ('github',       'Mis repositorios',  'Tus proyectos en GitHub.',                                 'chat',    'asignada', 50)
ON CONFLICT (clave) DO NOTHING;

INSERT INTO ajustes (clave, valor) VALUES
  ('nuevos_alumnos', '"pendiente"'),      -- 'pendiente' o 'activo'
  ('visor_refresco_seg', '5')
ON CONFLICT (clave) DO NOTHING;
