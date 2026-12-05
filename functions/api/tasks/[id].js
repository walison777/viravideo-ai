export async function onRequestGet({ request, env, params }) {
  if (!env.RUNWAYML_API_SECRET || !env.SITE_ACCESS_CODE) {
    return json({ error: "O serviço ainda não foi configurado." }, 503);
  }
  const auth = request.headers.get("Authorization") || "";
  const supplied = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (supplied.length !== env.SITE_ACCESS_CODE.length || !constantTimeEqual(supplied, env.SITE_ACCESS_CODE)) {
    return json({ error: "Código de acesso incorreto." }, 401);
  }

  const id = String(params.id || "");
  if (!/^[a-f0-9-]{20,64}$/i.test(id)) return json({ error: "Identificador de tarefa inválido." }, 400);

  try {
    const upstream = await fetch(`https://api.dev.runwayml.com/v1/tasks/${encodeURIComponent(id)}`, {
      headers: {
        "Authorization": `Bearer ${env.RUNWAYML_API_SECRET}`,
        "X-Runway-Version": "2024-11-06"
      }
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return json({ error: data.error || data.message || "Não foi possível consultar a tarefa." }, upstream.status);
    return json({ id: data.id, status: data.status, output: data.output || null, failure: data.failure || null });
  } catch {
    return json({ error: "Falha ao consultar o serviço de geração." }, 502);
  }
}
function constantTimeEqual(a, b) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function json(data, status=200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
