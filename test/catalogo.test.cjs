"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { abrirBanco } = require("../servidor/banco.cjs");
const catalogo = require("../servidor/catalogo-inicial.cjs");

test("reinicialização atualiza o catálogo sem apagar registros antigos", () => {
  const pasta = mkdtempSync(join(tmpdir(), "helpcat-catalogo-"));
  let banco;
  try {
    const caminho = join(pasta, "teste.sqlite");
    banco = abrirBanco(caminho);
    banco.prepare("UPDATE racoes SET dados = ? WHERE id = ?").run("{}", catalogo[0].id);
    banco.prepare("INSERT INTO racoes VALUES (?, ?, ?)").run("produto-antigo", 99, "{}");
    banco.close();
    banco = abrirBanco(caminho);
    const atual = JSON.parse(banco.prepare("SELECT dados FROM racoes WHERE id = ?").get(catalogo[0].id).dados);
    assert.equal(atual.precoMedioKg, 57);
    assert.ok(banco.prepare("SELECT id FROM racoes WHERE id = ?").get("produto-antigo"));
  } finally {
    banco?.close();
    rmSync(pasta, { recursive: true, force: true });
  }
});
