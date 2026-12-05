// Função da Vercel: GET /api/catalogo (Authorization: Bearer <token do Supabase>).
// Só um login do Bengala recebe a mercadologia da loja. Ver server/catalogo.js.
import { responderCatalogo } from '../server/catalogo.js'

export default async function handler(req, res) {
  return responderCatalogo(req, res)
}
