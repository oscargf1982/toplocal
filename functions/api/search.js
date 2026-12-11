const SECTORS = new Set([
  "abogados", "asesorías", "arquitectos", "dentistas", "clínicas dentales",
  "electricistas", "fontaneros", "reformas y construcción", "empresas de reformas",
  "carpinteros", "cerrajeros", "clínicas veterinarias", "veterinarios",
  "restaurantes", "hoteles", "peluquerías", "talleres mecánicos",
  "fisioterapeutas", "psicólogos", "academias", "limpieza"
]);

const GALICIA_BOUNDS = {
  rectangle: {
    low: { latitude: 41.80, longitude: -9.30 },
    high: { latitude: 43.80, longitude: -6.70 }
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

// Datos deliberadamente ficticios: sirven para probar filtros y presentación,
// pero nunca deben confundirse con negocios reales ni con un ranking.
function demoResults(sector, city) {
  return [1, 2, 3, 4, 5].map((n) => ({
    placeId: null,
    name: `Empresa de demostración ${n}`,
    address: `${sector} · ${city} (dirección ficticia)`,
    rating: [4.8, 4.6, 4.5, 4.3, 4.1][n - 1],
    reviewCount: [126, 84, 63, 41, 28][n - 1],
    mapsUrl: null,
    businessStatus: null,
    attributions: [],
    demo: true
  }));
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const sector = (url.searchParams.get("sector") || "").trim().toLocaleLowerCase("es");
  const city = (url.searchParams.get("city") || "").trim();

  if (!SECTORS.has(sector)) {
    return json({ error: "Selecciona un sector válido." }, 400);
  }
  if (city.length < 2 || city.length > 80 || /[<>]/.test(city)) {
    return json({ error: "Indica una ciudad o municipio válido de Galicia." }, 400);
  }

  const apiKey = env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return json({
      mode: "demo",
      source: "TOPLOCAL · datos ficticios de demostración",
      notice: "MODO DEMOSTRACIÓN: todos los nombres, direcciones, valoraciones y opiniones que aparecen son datos inventados. No corresponden a empresas reales, no son recomendaciones y no constituyen un ranking.",
      query: `${sector} en ${city}, Galicia`,
      ordering: "Orden ficticio únicamente para probar la interfaz.",
      results: demoResults(sector, city)
    });
  }

  try {
    const googleResponse = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": [
          "places.id", "places.displayName", "places.formattedAddress",
          "places.rating", "places.userRatingCount", "places.googleMapsUri",
          "places.businessStatus", "places.attributions"
        ].join(",")
      },
      body: JSON.stringify({
        textQuery: `${sector} en ${city}, Galicia, España`,
        pageSize: 10,
        languageCode: "es",
        regionCode: "ES",
        locationRestriction: GALICIA_BOUNDS
      }),
      signal: AbortSignal.timeout(12000)
    });

    const payload = await googleResponse.json();
    if (!googleResponse.ok) {
      console.error("Google Places API error", googleResponse.status, payload?.error?.message);
      return json({ error: "Google Places no ha podido completar la búsqueda. Comprueba la clave, la API y la facturación." }, 502);
    }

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

    return json({
      mode: "google",
      source: "Google Places API (New)",
      query: `${sector} en ${city}, Galicia, España`,
      ordering: "Orden de relevancia devuelto por Google; no es un ranking TOPLOCAL.",
      results: places
    });
  } catch (error) {
    console.error("TOPLOCAL search error", error?.message || error);
    return json({ error: "No se pudo completar la búsqueda. Inténtalo de nuevo." }, 500);
  }
}
