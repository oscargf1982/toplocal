# TOPLOCAL Galicia — versión 0.3 para GitHub + Cloudflare Pages

Esta versión permite guardar el proyecto en GitHub y desplegarlo automáticamente en Cloudflare Pages. GitHub almacena el código; Cloudflare sirve la web y ejecuta el endpoint seguro que consulta Google Places.

## Qué incluye

- Interfaz responsive en `public/index.html`.
- Endpoint serverless `functions/api/search.js` (Cloudflare Pages Functions).
- Endpoint de comprobación `functions/api/health.js`.
- La clave de Google se configura como secreto en Cloudflare; nunca va en el HTML ni en el repositorio.
- Consulta en tiempo real a Google Places API (New), sin persistir ni cachear fichas.
- Búsqueda limitada geográficamente a un rectángulo aproximado de Galicia.

## Despliegue recomendado: GitHub + Cloudflare Pages

### 1. Subir el proyecto a GitHub

1. Descarga y descomprime el ZIP.
2. En GitHub crea un repositorio nuevo, por ejemplo `toplocal-galicia`.
3. Sube **el contenido de esta carpeta** al nivel raíz del repositorio. Deben quedar visibles `public/`, `functions/`, `wrangler.toml` y `package.json`.
4. No subas `.env`, `.dev.vars` ni claves de API.

### 2. Crear el sitio en Cloudflare Pages

1. Entra en Cloudflare y abre **Workers & Pages**.
2. Selecciona **Create application → Pages → Connect to Git** (la denominación puede variar según la interfaz).
3. Autoriza GitHub y selecciona el repositorio `toplocal-galicia`.
4. Configura el despliegue:
   - Framework preset: **None**.
   - Build command: **vacío / sin comando**.
   - Build output directory: **public**.
   - Root directory: `/` (raíz del repositorio).
5. Guarda y despliega. Cloudflare detectará `functions/` y publicará `/api/search` y `/api/health` como funciones.

Cada `git push` a la rama de producción provocará un nuevo despliegue.

### 3. Añadir la clave de Google (imprescindible para búsquedas reales)

1. En Google Cloud crea/selecciona un proyecto, habilita **Places API (New)** y configura facturación.
2. Crea una API key y restringe su uso a Places API (New). Configura cuotas y alertas de gasto.
3. En Cloudflare Pages abre el proyecto → **Settings → Variables and Secrets** (o sección equivalente).
4. Añade `GOOGLE_MAPS_API_KEY` como **Secret**, no como variable pública.
5. Añádela al entorno **Production** y también a **Preview** si quieres probar ramas/PRs.
6. Vuelve a desplegar el proyecto para que la función reciba el secreto.

No pegues la clave en `index.html`, en `server.js`, en GitHub ni en mensajes públicos.

### 4. Comprobar que está funcionando

Abre estas direcciones sustituyendo el dominio por el que te asigne Cloudflare:

- `https://TU-SITIO.pages.dev/api/health` — debe devolver `ok: true` y `googleConfigured: true`.
- `https://TU-SITIO.pages.dev` — abre la web.
- Prueba una búsqueda desde el formulario, por ejemplo «restaurantes» en «Monforte de Lemos».

Si `googleConfigured` es `false`, falta configurar el secreto o volver a desplegar. Si la búsqueda falla, revisa que Places API (New) esté habilitada, que la facturación esté activa y que la clave tenga permisos.

## Probar localmente con Cloudflare

Requiere Node.js 20 o superior.

1. Ejecuta `npm install`.
2. Copia `.dev.vars.example` a `.dev.vars` y añade la clave real.
3. Ejecuta `npm run dev:cloudflare`.
4. Abre la dirección local que indique Wrangler (normalmente `http://localhost:8788`).

En Windows PowerShell:

```powershell
Copy-Item .dev.vars.example .dev.vars
npm install
npm run dev:cloudflare
```

La alternativa `npm start` conserva el servidor Express original para desarrollo local, pero el despliegue de GitHub se realiza con Cloudflare Pages Functions.

## Seguridad y control de costes

- El endpoint no almacena ni cachea los datos de Google.
- La clave se guarda como secreto en Cloudflare.
- Configura una regla de rate limiting de Cloudflare para `/api/*` desde Security/WAF/Rate limiting, por ejemplo un límite inicial conservador por IP. Ajusta el umbral tras probar el uso real; los nombres y disponibilidad de las opciones dependen del plan de Cloudflare.
- Configura cuotas y alertas de presupuesto en Google Cloud. Los campos `rating` y `userRatingCount` pueden tener coste superior.
- No publiques una clasificación propia derivada de datos de Google ni conserves esos datos sin confirmar que las condiciones aplicables lo permiten.

## Límites del prototipo

- Google Text Search no garantiza enumerar todas las empresas de un municipio; devuelve un conjunto limitado y ordenado por relevancia.
- Los resultados no son un ranking TOPLOCAL ni una certificación de calidad.
- La página mantiene `noindex,nofollow` mientras el modelo de datos y las condiciones de uso no estén definidos.
- Antes de producción comercial, revisa las condiciones vigentes de Google Maps Platform, atribución y requisitos aplicables en el Espacio Económico Europeo.
