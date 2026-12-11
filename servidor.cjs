"use strict";

const { readFile } = require("node:fs/promises");
const { createServer } = require("node:http");
const { extname, join } = require("node:path");
const { criarContas, erroHttp } = require("./servidor/contas.cjs");

const idsCatalogo = new Set(require("./servidor/catalogo-inicial.cjs").map(({ id }) => id));

const porta = Number(process.env.PORT ?? 4173);
const enderecoEscuta = process.env.HOST || "127.0.0.1";
const origemConfigurada = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL;
const urlPublica = origemConfigurada ? new URL(origemConfigurada) : null;
if (urlPublica && (!/^https?:$/.test(urlPublica.protocol) || urlPublica.username || urlPublica.password ||
    urlPublica.pathname !== "/" || urlPublica.search || urlPublica.hash)) {
  throw new Error("PUBLIC_URL deve conter somente a origem pública, como https://helpcat.exemplo.com.");
}
if (urlPublica) process.env.PUBLIC_URL = urlPublica.origin;
const caminhoBanco = process.env.HELPCAT_BANCO || join(__dirname, "dados", "helpcat.sqlite");

async function iniciar() {
  if (process.env.NODE_ENV === "production" && !process.env.DATABASE_URL) {
    throw new Error("Configure DATABASE_URL para preservar os dados no PostgreSQL em produção.");
  }
  const banco = process.env.DATABASE_URL
    ? await require("./servidor/banco-postgres.cjs").abrirBancoPostgres(process.env.DATABASE_URL)
    : require("./servidor/banco.cjs").abrirBanco(caminhoBanco);
  const contas = criarContas(banco);

  const tipos = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
  };
  const arquivosPublicos = /^\/(?:index\.html|home\.html|login\.html|questionario\.html|resultados\.html|detalhes-racao\.html|css\/[\w-]+\.css|js\/[\w-]+\.js|assets\/(?:imagens\/)?[\w-]+\.(?:png|jpg|svg))$/;
  const opcoesPerfil = {
    idade: ["filhote", "adulto", "idoso"],
    peso: ["ate-3", "3-a-5", "5-a-7", "acima-7"],
    castracao: ["castrado", "nao-castrado"],
    condicao: ["nenhuma", "urinaria", "peso", "sensibilidade", "renal"],
    preco: ["todos", "ate-15", "ate-30", "ate-40", "ate-50", "acima-60"],
    regiao: ["centro", "norte", "sul", "leste", "oeste", "online"],
  };
  const selecionarRacoes = banco.prepare("SELECT dados FROM racoes ORDER BY posicao");
  const selecionarRacao = banco.prepare("SELECT dados FROM racoes WHERE id = ?");
  const selecionarFavoritos = banco.prepare("SELECT racao_id FROM favoritos WHERE usuario_id = ?");
  const inserirFavorito = banco.prepare("INSERT INTO favoritos VALUES (?, ?) ON CONFLICT DO NOTHING");
  const removerFavorito = banco.prepare("DELETE FROM favoritos WHERE usuario_id = ? AND racao_id = ?");
  const selecionarPerfil = banco.prepare("SELECT respostas FROM perfis_gato WHERE usuario_id = ?");
  const gravarPerfil = banco.prepare(`
    INSERT INTO perfis_gato (usuario_id, respostas) VALUES (?, ?)
    ON CONFLICT(usuario_id) DO UPDATE SET respostas = excluded.respostas
  `);

  function responderJson(resposta, dados, status = 200) {
    resposta.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    resposta.end(JSON.stringify(dados));
  }

  async function lerJson(requisicao) {
    const tipo = requisicao.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
    if (tipo !== "application/json") throw erroHttp(415, "Envie os dados em JSON.");
    const limite = 4096;
    if (Number(requisicao.headers["content-length"]) > limite) throw erroHttp(413, "Dados muito grandes.");

    const partes = [];
    let total = 0;
    for await (const parte of requisicao.iterator({ destroyOnReturn: false })) {
      total += parte.length;
      if (total > limite) throw erroHttp(413, "Dados muito grandes.");
      partes.push(parte);
    }

    try {
      const dados = JSON.parse(Buffer.concat(partes).toString("utf8"));
      if (dados && typeof dados === "object" && !Array.isArray(dados)) return dados;
    } catch {
      throw erroHttp(400, "Dados inválidos.");
    }
    throw erroHttp(400, "Dados inválidos.");
  }

  async function exigirUsuario(requisicao) {
    const usuario = await contas.usuarioDaSessao(requisicao);
    if (!usuario) throw erroHttp(401, "Entre na sua conta para continuar.");
    return usuario;
  }

  async function atenderApi(requisicao, resposta, caminho, origem) {
    const metodo = requisicao.method;
    if (metodo !== "GET" &&
        (requisicao.headers["sec-fetch-site"] === "cross-site" ||
         (requisicao.headers.origin && requisicao.headers.origin !== origem))) {
      throw erroHttp(403, "Origem da solicitação não autorizada.");
    }

    if (metodo === "POST" && ["/api/cadastro", "/api/login", "/api/sair"].includes(caminho)) {
      const dados = await lerJson(requisicao);
      if (caminho === "/api/sair") {
        await contas.encerrarSessao(requisicao, resposta);
        return responderJson(resposta, { usuario: null });
      }
      const cadastrar = caminho === "/api/cadastro";
      const usuario = await contas.autenticar(dados, cadastrar);
      await contas.iniciarSessao(requisicao, resposta, usuario);
      return responderJson(resposta, { usuario }, cadastrar ? 201 : 200);
    }

    if (metodo === "GET" && caminho === "/api/sessao") {
      return responderJson(resposta, { usuario: await contas.usuarioDaSessao(requisicao) });
    }
    if (metodo === "GET" && caminho === "/api/racoes") {
      return responderJson(resposta, (await selecionarRacoes.all()).map(({ dados }) => JSON.parse(dados)).filter(({ id }) => idsCatalogo.has(id)));
    }

    const [, idRacao] = caminho.match(/^\/api\/racoes\/([\w-]+)$/) ?? [];
    if (metodo === "GET" && idRacao) {
      const racao = await selecionarRacao.get(idRacao);
      if (!racao || !idsCatalogo.has(idRacao)) throw erroHttp(404, "Ração não encontrada.");
      return responderJson(resposta, JSON.parse(racao.dados));
    }

    if (metodo === "GET" && caminho === "/api/favoritos") {
      const usuario = await exigirUsuario(requisicao);
      return responderJson(resposta, (await selecionarFavoritos.all(usuario.id)).map(({ racao_id }) => racao_id).filter((id) => idsCatalogo.has(id)));
    }

    const [, idFavorito] = caminho.match(/^\/api\/favoritos\/([\w-]+)$/) ?? [];
    if (metodo === "PUT" && idFavorito) {
      const usuario = await exigirUsuario(requisicao);
      if (!idsCatalogo.has(idFavorito) || !await selecionarRacao.get(idFavorito)) throw erroHttp(404, "Ração não encontrada.");
      const { favorito } = await lerJson(requisicao);
      if (typeof favorito !== "boolean") throw erroHttp(400, "Informe se a ração é favorita.");
      const operacao = favorito ? inserirFavorito : removerFavorito;
      await operacao.run(usuario.id, idFavorito);
      return responderJson(resposta, { favorito });
    }

    if (caminho === "/api/perfil-gato" && ["GET", "PUT"].includes(metodo)) {
      const usuario = await exigirUsuario(requisicao);
      if (metodo === "GET") {
        const perfil = await selecionarPerfil.get(usuario.id);
        return responderJson(resposta, perfil ? JSON.parse(perfil.respostas) : null);
      }
      const dados = await lerJson(requisicao);
      const respostas = {};
      for (const [campo, opcoes] of Object.entries(opcoesPerfil)) {
        if (!opcoes.includes(dados[campo])) throw erroHttp(400, "Revise as respostas do questionário.");
        respostas[campo] = dados[campo];
      }
      await gravarPerfil.run(usuario.id, JSON.stringify(respostas));
      return responderJson(resposta, respostas);
    }

    throw erroHttp(404, "Endereço da API não encontrado.");
  }

  async function atenderPagina(requisicao, resposta, caminho) {
    const arquivo = caminho === "/" ? "/index.html" : caminho;
    if (!["GET", "HEAD"].includes(requisicao.method) || !arquivosPublicos.test(arquivo)) {
      throw erroHttp(404, "Página não encontrada.");
    }
    if (arquivo === "/home.html" && !await contas.usuarioDaSessao(requisicao)) {
      resposta.writeHead(303, { Location: "/login.html", "Cache-Control": "no-store" });
      return resposta.end();
    }

    let conteudo;
    try {
      conteudo = await readFile(join(__dirname, arquivo.slice(1)));
    } catch (erro) {
      if (erro.code === "ENOENT") throw erroHttp(404, "Arquivo não encontrado.");
      throw erro;
    }
    resposta.writeHead(200, {
      "Content-Type": tipos[extname(arquivo)],
      "Cache-Control": arquivo === "/home.html" ? "no-store" : "no-cache",
    });
    resposta.end(requisicao.method === "HEAD" ? undefined : conteudo);
  }

  const servidor = createServer(async (requisicao, resposta) => {
    resposta.setHeader("X-Content-Type-Options", "nosniff");
    resposta.setHeader("X-Frame-Options", "DENY");
    try {
      const host = requisicao.headers.host ?? "";
      const hostLocal = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(host);
      if (!hostLocal && host.toLowerCase() !== urlPublica?.host) throw erroHttp(400, "Endereço inválido.");
      const origem = urlPublica?.origin ?? `http://${host.toLowerCase()}`;
      const { pathname } = new URL(requisicao.url, origem);
      if (pathname.startsWith("/api/")) {
        await atenderApi(requisicao, resposta, pathname, origem);
      } else {
        await atenderPagina(requisicao, resposta, pathname);
      }
    } catch (erro) {
      if (!erro.status) console.error(erro);
      responderJson(resposta, { mensagem: erro.status ? erro.message : "O servidor encontrou um erro. Tente novamente." }, erro.status ?? 500);
    }
  });

  servidor.listen(porta, enderecoEscuta, () => {
    console.log(`Help Cat disponível em http://127.0.0.1:${servidor.address().port}`);
  });

  process.once("SIGTERM", () => {
    servidor.close(async () => { await banco.close(); });
  });
  }

  iniciar().catch((erro) => {
    console.error("Não foi possível iniciar o Help Cat:", erro.code || "verifique as configurações do servidor e do banco.");
    process.exitCode = 1;
  });
