"use strict";

const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { Pool } = require("pg");
const catalogoInicial = require("./catalogo-inicial.cjs");

function prepararConsulta(sql) {
  // As consultas são constantes do servidor; valores seguem como parâmetros.
  let indice = 0;
  return sql
    .replace(/\b(usuarios|sessoes|racoes|favoritos|perfis_gato)\b/g, "helpcat.$1")
    .replace(/\?/g, () => `$${++indice}`);
}

async function abrirBancoPostgres(connectionString) {
  const conexao = new URL(connectionString);
  if (/\.(?:pooler\.supabase\.com|supabase\.co)$/.test(conexao.hostname)) {
    conexao.searchParams.set("sslmode", "verify-full");
    if (!conexao.searchParams.has("sslrootcert")) {
      conexao.searchParams.set("sslrootcert", join(__dirname, "certificados", "supabase-ca.crt"));
    }
  }
  const pool = new Pool({
    connectionString: conexao.toString(),
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    query_timeout: 15000,
  });
  pool.on("error", () => console.error("Uma conexão ociosa com o PostgreSQL foi encerrada."));
  try {
    const cliente = await pool.connect();
    try {
      await cliente.query("BEGIN");
      // Evita duas inicializações simultâneas durante um deploy.
      await cliente.query("SELECT pg_advisory_xact_lock(4825167)");
      await cliente.query(readFileSync(join(__dirname, "postgres.sql"), "utf8"));
      const inserir = prepararConsulta("INSERT INTO racoes (id, posicao, dados) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET posicao = excluded.posicao, dados = excluded.dados");
      for (const [posicao, racao] of catalogoInicial.entries()) {
        await cliente.query(inserir, [racao.id, posicao, JSON.stringify(racao)]);
      }
      await cliente.query("COMMIT");
    } catch (erro) {
      await cliente.query("ROLLBACK");
      throw erro;
    } finally {
      cliente.release();
    }
  } catch (erro) {
    await pool.end();
    throw erro;
  }
  return {
    prepare(sql) {
      const text = prepararConsulta(sql);
      return {
        async get(...values) { return (await pool.query(text, values)).rows[0]; },
        async all(...values) { return (await pool.query(text, values)).rows; },
        async run(...values) { return pool.query(text, values); },
      };
    },
    close() { return pool.end(); },
  };
}

module.exports = { abrirBancoPostgres };
