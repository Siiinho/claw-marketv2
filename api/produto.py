"""Resolve mercadologia e imagem de produto por GTIN/EAN.

A mercadologia configurada e o código de barras são a fonte de verdade. A busca de
imagem nunca altera código, preço ou setor. O Google Custom Search é apenas um
fallback opcional e exige GOOGLE_CSE_API_KEY e GOOGLE_CSE_CX na Vercel.

Segurança (04/12/2026): o catálogo mercadológico tem preço e estoque do Bengala. Ele só é
devolvido para quem manda o token do Supabase (Authorization: Bearer) de um login do mercado
dono dos dados — mesmo padrão de /api/assinatura?acao=criar. Sem esse login a resposta traz só a
imagem e o nome vindos dos catálogos públicos (Open Food Facts e afins), nunca preço nem estoque.
As respostas não vão para cache público (Cache-Control: private, no-store).
"""

from __future__ import annotations

import base64
import ipaddress
import json
import os
import re
import socket
from functools import lru_cache
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen


CATALOGO = Path(__file__).resolve().parents[1] / "src" / "data" / "catalogoMercadologiaBengala.json"
MAX_IMAGEM_BYTES = 2_500_000
USER_AGENT = "ClawMarket/1.0 (+catalogo de ofertas internas)"
# Mercado dono do catálogo mercadológico (preço e estoque) em src/data/catalogoMercadologiaBengala.json.
MERCADO_DONO_CATALOGO = "bengala"
CATALOGOS_PUBLICOS = (
    ("open-food-facts", "Open Food Facts", "world.openfoodfacts.org"),
    ("open-products-facts", "Open Products Facts", "world.openproductsfacts.org"),
    ("open-beauty-facts", "Open Beauty Facts", "world.openbeautyfacts.org"),
    ("open-pet-food-facts", "Open Pet Food Facts", "world.openpetfoodfacts.org"),
)


def somente_digitos(valor: Any) -> str:
    return re.sub(r"\D", "", str(valor or ""))


def codigo_comparavel(valor: Any) -> str:
    return somente_digitos(valor).lstrip("0") or "0"


@lru_cache(maxsize=1)
def mercadologia_por_codigo() -> dict[str, dict[str, Any]]:
    with CATALOGO.open("r", encoding="utf-8") as arquivo:
        dados = json.load(arquivo)
    return {str(item["codigoBarras"]): item for item in dados.get("produtos", [])}


def produto_bengala(codigo: str) -> dict[str, Any] | None:
    catalogo = mercadologia_por_codigo()
    return catalogo.get(codigo) or catalogo.get(codigo.zfill(13))


def obter_json(url: str, timeout: int = 8) -> dict[str, Any] | None:
    requisicao = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urlopen(requisicao, timeout=timeout) as resposta:
            if resposta.status != 200:
                return None
            return json.loads(resposta.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None


def obter_json_google(url: str, timeout: int = 10) -> tuple[dict[str, Any] | None, str]:
    requisicao = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urlopen(requisicao, timeout=timeout) as resposta:
            return json.loads(resposta.read().decode("utf-8")), "ok"
    except HTTPError as erro:
        try:
            corpo = json.loads(erro.read().decode("utf-8"))
            mensagem = corpo.get("error", {}).get("message", "")
        except (json.JSONDecodeError, UnicodeDecodeError, OSError):
            mensagem = ""
        detalhe = re.sub(r"AIza[0-9A-Za-z_-]+", "[chave-oculta]", mensagem)[:180]
        return None, f"http-{erro.code}{f': {detalhe}' if detalhe else ''}"
    except (URLError, TimeoutError, json.JSONDecodeError, OSError) as erro:
        return None, f"indisponivel-{type(erro).__name__.lower()}"


def _env(*nomes: str) -> str:
    for nome in nomes:
        valor = os.environ.get(nome, "").strip()
        if valor:
            return valor
    return ""


def mercado_do_token(cabecalho_autorizacao: str | None) -> str | None:
    """Confere o token do Supabase e devolve o mercado do login (ou None).

    Mesmo padrão de api/assinatura.js: lê o Authorization: Bearer, pergunta ao Supabase Auth quem
    é o usuário e lê o perfil dele (cm_perfis.mercado_id) com o próprio token, respeitando o RLS.
    """
    token = re.sub(r"^Bearer\s+", "", str(cabecalho_autorizacao or "").strip(), flags=re.I)
    supa = _env("SUPABASE_URL", "VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL").rstrip("/")
    anon = _env("VITE_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY")
    if not token or not supa or not anon:
        return None
    cabecalhos = {"apikey": anon, "Authorization": f"Bearer {token}", "Accept": "application/json", "User-Agent": USER_AGENT}
    try:
        with urlopen(Request(f"{supa}/auth/v1/user", headers=cabecalhos), timeout=6) as resposta:
            usuario = json.loads(resposta.read().decode("utf-8"))
        usuario_id = str(usuario.get("id") or "")
        if not re.fullmatch(r"[0-9a-fA-F-]{36}", usuario_id):
            return None
        consulta = f"{supa}/rest/v1/cm_perfis?" + urlencode({"id": f"eq.{usuario_id}", "select": "mercado_id"})
        with urlopen(Request(consulta, headers=cabecalhos), timeout=6) as resposta:
            perfis = json.loads(resposta.read().decode("utf-8"))
        if isinstance(perfis, list) and perfis:
            return str(perfis[0].get("mercado_id") or "") or None
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError, AttributeError):
        return None
    return None


def validar_url_imagem_publica(url: str) -> bool:
    """Impede que a função de imagens seja usada para acessar a rede interna."""
    try:
        analisada = urlparse(url)
        if analisada.scheme != "https" or not analisada.hostname or analisada.username or analisada.password:
            return False
        porta = analisada.port or 443
        enderecos = socket.getaddrinfo(analisada.hostname, porta, type=socket.SOCK_STREAM)
        for endereco in enderecos:
            ip = ipaddress.ip_address(endereco[4][0])
            if not ip.is_global:
                return False
        return True
    except (ValueError, OSError, socket.gaierror):
        return False


class RedirecionamentoImagemSeguro(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not validar_url_imagem_publica(newurl):
            raise HTTPError(newurl, 403, "Redirecionamento de imagem não permitido", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def imagem_frontal(produto: dict[str, Any]) -> str | None:
    selecionada = produto.get("selected_images", {}).get("front", {}).get("display", {})
    url = (
        selecionada.get("pt")
        or selecionada.get("pt-br")
        or selecionada.get("en")
        or next(iter(selecionada.values()), None)
        or produto.get("image_front_url")
        or produto.get("image_url")
    )
    if not url:
        return None
    return re.sub(r"\.(?:100|200|400)\.jpg(?:\?.*)?$", ".full.jpg", url, flags=re.I)


def buscar_imagem_catalogo(codigo: str) -> dict[str, Any] | None:
    campos = ",".join((
        "code", "product_name", "product_name_pt", "brands", "brand_owner",
        "quantity", "image_front_url", "image_url", "selected_images",
    ))
    for origem, origem_nome, dominio in CATALOGOS_PUBLICOS:
        endpoint = f"https://{dominio}/api/v2/product/{codigo}.json?" + urlencode({
            "fields": campos, "lc": "pt", "cc": "br",
        })
        resposta = obter_json(endpoint)
        produto = resposta.get("product") if resposta and resposta.get("status") == 1 else None
        if not produto or codigo_comparavel(produto.get("code")) != codigo_comparavel(codigo):
            continue
        imagem = imagem_frontal(produto)
        if not imagem:
            continue
        return {
            "url": imagem,
            "paginaUrl": f"https://{dominio}/product/{codigo}",
            "origem": origem,
            "origemNome": origem_nome,
            "correspondencia": "codigo-exato",
            "nomeCatalogo": produto.get("product_name_pt") or produto.get("product_name") or "",
            "marca": (produto.get("brands") or produto.get("brand_owner") or "").split(",")[0].strip(),
            "fundoTransparente": False,
        }
    return None


def buscar_imagem_google(codigo: str, produto: dict[str, Any] | None) -> tuple[dict[str, Any] | None, str]:
    chave = os.environ.get("GOOGLE_CSE_API_KEY", "").strip()
    mecanismo = os.environ.get("GOOGLE_CSE_CX", "").strip()
    if not chave or not mecanismo:
        return None, "nao-configurado"
    nome = (produto or {}).get("nome", "")
    marca = (produto or {}).get("marca", "")
    gramagem = (produto or {}).get("gramagem", "")
    consultas = [
        " ".join(parte for parte in (nome, marca, gramagem) if parte),
        " ".join(parte for parte in (f'"{nome}"' if nome else "", marca, gramagem) if parte),
    ]
    termos_nome = [
        termo.lower() for termo in re.findall(r"[\wÀ-ÿ]+", nome)
        if len(termo) >= 4 and not termo.isdigit()
    ]
    candidatos: list[tuple[int, dict[str, Any]]] = []
    diagnosticos: list[str] = []

    for indice_consulta, consulta in enumerate(dict.fromkeys(consultas)):
        if not consulta.strip():
            continue
        endpoint = "https://customsearch.googleapis.com/customsearch/v1?" + urlencode({
            "key": chave,
            "cx": mecanismo,
            "q": consulta,
            "searchType": "image",
            "imgSize": "large",
            "safe": "active",
            "gl": "br",
            "hl": "pt-BR",
            "num": 10,
        })
        resposta, diagnostico = obter_json_google(endpoint, timeout=10)
        if diagnostico != "ok":
            diagnosticos.append(diagnostico)
        resposta = resposta or {}
        for item in resposta.get("items", []):
            url = item.get("link")
            metadados = item.get("image", {})
            contexto = metadados.get("contextLink")
            largura = int(metadados.get("width") or 0)
            altura = int(metadados.get("height") or 0)
            if not url or urlparse(url).scheme not in {"http", "https"} or max(largura, altura) < 700:
                continue
            texto = " ".join((item.get("title", ""), url, contexto or "")).lower()
            termos_encontrados = sum(1 for termo in termos_nome if termo in texto)
            # A foto é localizada pelo título comercial: nome, marca e gramagem.
            # Código interno, EAN e SKU não entram na consulta nem na pontuação.
            minimo_termos = min(2, len(termos_nome))
            if termos_encontrados < minimo_termos:
                continue
            formato = str(item.get("fileFormat") or "").lower()
            pontuacao = (
                termos_encontrados * 18
                + (25 if "png" in formato or url.lower().split("?")[0].endswith(".png") else 0)
                + min(max(largura, altura) // 100, 30)
                - indice_consulta * 4
            )
            candidatos.append((pontuacao, {
                "url": url,
                "paginaUrl": contexto,
                "origem": "google-custom-search",
                "origemNome": "Google Imagens",
                "correspondencia": "nome-marca-gramagem",
                "nomeCatalogo": item.get("title", ""),
                "marca": "",
                "fundoTransparente": True,
                "termoBusca": consulta,
                "largura": largura,
                "altura": altura,
            }))
        if candidatos:
            break

    if candidatos:
        return max(candidatos, key=lambda candidato: candidato[0])[1], "ok"
    if diagnosticos:
        return None, "; ".join(dict.fromkeys(diagnosticos))
    return None, "sem-resultados-compativeis"


def baixar_imagem(url: str) -> tuple[str | None, str | None]:
    if not validar_url_imagem_publica(url):
        return None, None
    requisicao = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "image/avif,image/webp,image/png,image/jpeg"})
    try:
        with build_opener(RedirecionamentoImagemSeguro()).open(requisicao, timeout=12) as resposta:
            tipo = resposta.headers.get_content_type()
            if tipo not in {"image/jpeg", "image/png", "image/webp", "image/avif"}:
                return None, None
            tamanho = int(resposta.headers.get("Content-Length") or 0)
            if tamanho > MAX_IMAGEM_BYTES:
                return None, None
            conteudo = resposta.read(MAX_IMAGEM_BYTES + 1)
            if not conteudo or len(conteudo) > MAX_IMAGEM_BYTES:
                return None, None
            return f"data:{tipo};base64,{base64.b64encode(conteudo).decode('ascii')}", tipo
    except (HTTPError, URLError, TimeoutError, OSError, ValueError):
        return None, None


@lru_cache(maxsize=256)
def resolver_produto(codigo: str, com_catalogo_mercado: bool = False) -> dict[str, Any]:
    # Preço, estoque e mercadologia do catálogo só entram para o login do mercado dono dos dados.
    # Sem ele, nem o nome do catálogo é usado na busca (o Google buscaria pelo nome interno).
    produto = produto_bengala(codigo) if com_catalogo_mercado else None
    # Quando o mecanismo Google está configurado, prioriza packshots grandes em
    # PNG transparente. Os catálogos exatos continuam como fallback confiável.
    imagem_google, diagnostico_google = buscar_imagem_google(codigo, produto)
    imagem = imagem_google or buscar_imagem_catalogo(codigo)
    if imagem:
        imagem_data_url, mime = baixar_imagem(imagem["url"])
        imagem["dataUrl"] = imagem_data_url
        imagem["mime"] = mime
        imagem["baixadaNoBackend"] = bool(imagem_data_url)
    return {
        "encontrado": bool(produto or imagem),
        "codigoBarras": (produto or {}).get("codigoBarras", codigo),
        "produto": produto,
        "imagem": imagem,
        "fonteMercadologia": "Catálogo mercadológico configurado" if produto else None,
        "googleConfigurado": bool(os.environ.get("GOOGLE_CSE_API_KEY") and os.environ.get("GOOGLE_CSE_CX")),
        "googleDiagnostico": diagnostico_google,
    }


class handler(BaseHTTPRequestHandler):
    def _cabecalhos(self, status: int = 200) -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        # A resposta muda conforme o login (preço e estoque só para o mercado dono): nunca em cache público.
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Vary", "Authorization")
        self.end_headers()

    def do_OPTIONS(self) -> None:
        self._cabecalhos(204)

    def do_GET(self) -> None:
        parametros = parse_qs(urlparse(self.path).query)
        codigo = somente_digitos((parametros.get("codigo") or [""])[0])
        imagem_url = (parametros.get("imagemUrl") or [""])[0].strip()
        nome = (parametros.get("nome") or [""])[0].strip()
        if imagem_url:
            if not nome and not codigo:
                self._cabecalhos(400)
                self.wfile.write(json.dumps({"error": "Informe o nome do produto."}, ensure_ascii=False).encode("utf-8"))
                return
            imagem_data_url, mime = baixar_imagem(imagem_url)
            if not imagem_data_url:
                self._cabecalhos(422)
                self.wfile.write(json.dumps({"error": "A imagem não pôde ser baixada com segurança."}, ensure_ascii=False).encode("utf-8"))
                return
            self._cabecalhos(200)
            self.wfile.write(json.dumps({
                "codigoBarras": codigo or None,
                "nome": nome or None,
                "imagem": {
                    "dataUrl": imagem_data_url,
                    "mime": mime,
                    "url": imagem_url,
                    "origem": "google-imagens-confirmado",
                    "origemNome": "Google Imagens (seleção confirmada)",
                    "correspondencia": "confirmado-manualmente",
                },
            }, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
            return
        if not 4 <= len(codigo) <= 14:
            self._cabecalhos(400)
            self.wfile.write(json.dumps({"error": "Informe um código de barras válido."}).encode("utf-8"))
            return
        try:
            autorizado = mercado_do_token(self.headers.get("Authorization")) == MERCADO_DONO_CATALOGO
            resultado = resolver_produto(codigo, autorizado)
            self._cabecalhos(200 if resultado["encontrado"] else 404)
            self.wfile.write(json.dumps(resultado, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        except Exception:
            self._cabecalhos(502)
            self.wfile.write(json.dumps({"error": "Não foi possível consultar o catálogo agora."}).encode("utf-8"))
