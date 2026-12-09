export async function onRequestGet({ env }) {
  return Response.json({
    ok: true,
    configured: Boolean(env.TALKMI_BACKEND_URL && env.TALKMI_TOKEN)
  });
}
