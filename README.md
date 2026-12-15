# Estudio CAFD · UDC

App web instalable en el móvil (PWA) para estudiar el **Grado en Ciencias de la Actividad Física y del Deporte** de la **Universidade da Coruña**.

- Asignaturas ilimitadas, organizadas de 1.º a 4.º curso. Las que crea un alumno quedan disponibles para los demás.
- Archivos ilimitados por asignatura (PDF, Word, texto y fotos de apuntes).
- Conexión con el campus virtual (udconline.udc.gal) para traer bibliografía, infografías, lecturas y archivos.
- Generación con IA (Gemini, gratis; o Claude) de **apuntes editables, test, preguntas de desarrollo, podcast y flashcards**, al nivel **aprobado, notable o matrícula de honor**.
- «Pinceladas» de artículos de divulgación o científicos, siempre con la fuente citada.
- **Profesor virtual** que responde usando tus apuntes e indica de dónde sale cada respuesta.
- Repaso espaciado de flashcards, adaptado a la fecha del examen.

## Estructura

```
web/                   App (React + Vite, PWA)
supabase/migrations/   Base de datos (modelo entidad-relación, seguridad RLS)
supabase/functions/    Funciones del servidor
  generar-material/    Crea apuntes, test, desarrollo, podcast y flashcards
  corregir/            Corrige test y preguntas de desarrollo
  profesor/            Profesor virtual
  campus/              Conexión con el campus virtual de la UDC
```

Proyecto de Supabase: **Estudio CAFD UDC** (`cpeetqdwhzfdyyrejyyy`). La base de datos y las funciones ya están desplegadas.

## Puesta en marcha (una sola vez)

### 1. Clave de la IA (obligatorio, gratis)
1. Crea una clave gratuita en https://aistudio.google.com (Get API key), sin añadir datos de pago.
2. En Supabase › proyecto *Estudio CAFD UDC* › **Edge Functions › Secrets**, añade el secreto `GEMINI_API_KEY` con esa clave.

Con Gemini gratis, las pinceladas no llevan enlaces a fuentes (la búsqueda web no está incluida en el plan gratuito) y hay un límite de uso diario. Si algún día quieres fuentes citadas, añade `ANTHROPIC_API_KEY` (de pago) y quita `GEMINI_API_KEY`.

Secretos opcionales:

| Secreto | Para qué sirve |
|---|---|
| `IA_MODEL` | Modelo de IA. Por defecto `gemini-3.8-flash`. |
| `CAMPUS_KEY` | Texto largo y aleatorio para cifrar los tokens del campus. Si no lo pones, se usa una clave derivada del proyecto. Ponlo antes de que nadie conecte su campus: si lo cambias después, habrá que volver a conectarlo. |
| `MOODLE_URL` | Dirección del campus. Por defecto `https://udconline.udc.gal`. |

### 2. Subir el código a GitHub
Crea un repositorio vacío (por ejemplo `estudio-cafd`) y, desde esta carpeta:

```bash
git init
git add .
git commit -m "Primera versión de Estudio CAFD"
git branch -M main
git remote add origin https://github.com/yaizavelo/estudio-cafd.git
git push -u origin main
```

### 3. Publicarla en Cloudflare Pages (gratis)
Cloudflare › **Workers & Pages › Create › Pages › Connect to Git** › elige el repositorio y configura:
- Root directory: `web`
- Build command: `npm run build`
- Build output directory: `dist`

Cada `git push` vuelve a publicar la app.

### 4. Enlaces de los correos de confirmación
En Supabase › **Authentication › URL Configuration**, pon en *Site URL* la dirección de Cloudflare Pages (por ejemplo `https://estudio-cafd.pages.dev`).

### 5. Instalarla en el móvil
Abre la web en el móvil y elige «Añadir a pantalla de inicio».

## Desarrollo en local

```bash
cd web
npm install
npm run dev
```

## Notas

- **Seguridad:** solo se pueden registrar correos `@udc.es` o `@udc.gal`. Cada alumno ve únicamente sus propios archivos, materiales y conversaciones (políticas RLS). La contraseña del campus nunca se guarda: se cambia por un token que se guarda cifrado y solo lo lee el servidor.
- **Campus virtual:** la conexión usa los servicios web de Moodle. Para que funcione, la UDC debe tener habilitado el servicio móvil. Si el inicio de sesión con usuario y contraseña falla (por ejemplo, por el inicio de sesión único), usa la clave de seguridad de *Preferencias › Claves de seguridad*.
- **Derechos de autor:** los materiales del campus son de los profesores. La app los usa en privado para cada alumno y no los comparte.
- **Tiempo de generación:** en el plan gratuito de Supabase, una función puede trabajar como mucho unos 150 segundos. Si unos apuntes muy largos fallan, genera por temas (menos archivos cada vez) o cambia `IA_MODEL` por un modelo más rápido.
- **PowerPoint:** expórtalo a PDF antes de subirlo.
- **Podcast:** el guion se lee con las voces del propio dispositivo, sin coste extra.
