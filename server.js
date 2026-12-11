import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GOOGLE_MAPS_API_KEY;

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"]
    }
  }
}));
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));

const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Has realizado demasiadas búsquedas. Espera un minuto." }
});

const SECTORS = new Set([
  "abogados", "asesorías", "arquitectos", "dentistas", "clínicas dentales",
  "electricistas", "fontaneros", "reformas y construcción", "empresas de reformas",
  "carpinteros", "cerrajeros", "clínicas veterinarias", "veterinarios",
  "restaurantes", "hoteles", "peluquerías", "talleres mecánicos",
  "fisioterapeutas", "psicólogos", "academias", "limpieza"
]);

// Rectángulo geográfico aproximado de Galicia. Es una restricción de búsqueda,
// no un listado exhaustivo de municipios ni una garantía de cobertura total.
const GALICIA_BOUNDS = {
  rectangle: {
    low: { latitude: 41.80, longitude: -9.30 },
    high: { latitude: 43.80, longitude: -6.70 }
  }
};

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "TOPLOCAL Galicia", googleConfigured: Boolean(API_KEY) });
});

app.get("/api/search", searchLimiter, async (req, res) => {
  try {
    if (!API_KEY) {
      return res.status(503).json({
        error: "El servidor todavía no tiene configurada la clave de Google Places API."
      });
    }

    const sector = String(req.query.sector || "").trim().toLocaleLowerCase("es");
    const city = String(req.query.city || "").trim();

    if (!SECTORS.has(sector)) {
      return res.status(400).json({ error: "Selecciona un sector válido." });
    }
    if (city.length < 2 || city.length > 80 || /[<>]/.test(city)) {
      return res.status(400).json({ error: "Indica una ciudad o municipio válido de Galicia." });
    }

    const body = {
      textQuery: `${sector} en ${city}, Galicia, España`,
      pageSize: 10,
      languageCode: "es",
      regionCode: "ES",
      locationRestriction: GALICIA_BOUNDS
    };

    const googleResponse = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": API_KEY,
        // Se solicitan solo los campos que necesita esta primera interfaz.
        // Rating y userRatingCount pertenecen a un nivel de facturación superior.
        "X-Goog-FieldMask": [
          "places.id",
          "places.displayName",
          "places.formattedAddress",
          "places.rating",
          "places.userRatingCount",
          "places.googleMapsUri",
          "places.businessStatus",
          "places.attributions"
        ].join(",")
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000)
    });

    const payload = await googleResponse.json();

    if (!googleResponse.ok) {
      console.error("Google Places API error:", googleResponse.status, payload?.error?.message);
      return res.status(502).json({
        error: "Google Places no ha podido completar la búsqueda.",
        detail: process.env.NODE_ENV === "development" ? payload?.error?.message : undefined
      });
    }

    // No guardamos en base de datos ni cacheamos contenido de Google.
    // La respuesta se entrega para su visualización inmediata en esta sesión.
    const places = (payload.places || []).map((p) => ({
      placeId: p.id || null,
      name: p.displayName?.text || "Empresa sin nombre disponible",
      address: p.formattedAddress || "",
      rating: Number.isFinite(p.rating) ? p.rating : null,
      reviewCount: Number.isFinite(p.userRatingCount) ? p.userRatingCount : null,
      mapsUrl: p.googleMapsUri || null,
      businessStatus: p.businessStatus || null,
      attributions: Array.isArray(p.attributions) ? p.attributions : []
    }));

    res.set("Cache-Control", "no-store");
    return res.json({
      source: "Google Places API (New)",
      query: `${sector} en ${city}, Galicia, España`,
      ordering: "Orden de relevancia devuelto por Google; no es un ranking TOPLOCAL.",
      results: places
    });
  } catch (error) {
    console.error("Search error:", error.message);
    return res.status(500).json({ error: "No se pudo completar la búsqueda. Inténtalo de nuevo." });
  }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => {
  console.log(`TOPLOCAL Galicia disponible en http://localhost:${PORT}`);
});
