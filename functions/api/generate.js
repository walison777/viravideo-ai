export async function onRequestPost({ request, env }) {
  const denied = checkAccess(request, env);
  if (denied) return denied;

  if (!env.RUNWAYML_API_SECRET) {
    return json({ error: "O serviço de geração ainda não foi configurado pelo administrador." }, 503);
  }

  let body;
  try { body = await request.json(); }
  catch { return json({ error: "Pedido inválido." }, 400); }

  const prompt = String(body.prompt || "").trim();
  const style = String(body.style || "Realista").trim();
  const duration = Number(body.duration);
  const ratio = String(body.ratio || "720:1280");

  if (!prompt || prompt.length > 1000) {
    return json({ error: "A descrição deve ter entre 1 e 1000 caracteres." }, 400);
  }
  if (![5, 10, 15, 30].includes(duration)) {
    return json({ error: "Escolha uma duração de 5, 10, 15 ou 30 segundos." }, 400);
  }
  if (!["720:1280", "1280:720", "960:960"].includes(ratio)) {
    return json({ error: "Formato de vídeo inválido." }, 400);
  }

  const styledPrompt = `${prompt}. Estilo visual: ${style}.`;
  try {
    const upstream = await fetch("https://api.dev.runwayml.com/v1/text_to_video", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.RUNWAYML_API_SECRET}`,
        "Content-Type": "application/json",
        "X-Runway-Version": "2024-11-06"
      },
      body: JSON.stringify({
        model: "seedance2_5",
        promptText: styledPrompt,
        ratio,
        duration
      })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return json({ error: data.error || data.message || "O provedor recusou a solicitação. Confira a configuração e os créditos da API." }, upstream.status);
    }
    return json({ id: data.id, estimatedCost: data.estimatedCost || null }, 202);
  } catch {
    return json({ error: "Falha ao conectar ao serviço de geração." }, 502);
  }
}

function checkAccess(request, env) {
  if (!env.SITE_ACCESS_CODE) return json({ error: "O código de acesso do site não foi configurado." }, 503);
  const auth = request.headers.get("Authorization") || "";
  const supplied = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (supplied.length !== env.SITE_ACCESS_CODE.length || !constantTimeEqual(supplied, env.SITE_ACCESS_CODE)) {
    return json({ error: "Código de acesso incorreto." }, 401);
  }
  return null;
}
function constantTimeEqual(a, b) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function json(data, status=200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
