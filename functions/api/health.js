export async function onRequestGet({ env }) {
  const configured = Boolean(env.GOOGLE_MAPS_API_KEY);
  return Response.json({
    ok: true,
    service: "TOPLOCAL Galicia",
    googleConfigured: configured
  }, {
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
  });
}
