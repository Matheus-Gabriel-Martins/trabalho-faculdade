"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { createContext, runInContext } = require("node:vm");

function carregarInterface() {
  const elementos = new Map();
  const contexto = createContext({
    document: {
      querySelector: () => null,
      getElementById(id) {
        if (!elementos.has(id)) elementos.set(id, { addEventListener() {}, value: "relevancia" });
        return elementos.get(id);
      },
    },
    window: { location: { search: "" } },
    URLSearchParams,
  });
  const ler = (arquivo) => readFileSync(join(__dirname, "..", arquivo), "utf8");
  runInContext(ler("js/api.js"), contexto);
  runInContext(`apiHelpCat.solicitar = apiHelpCat.sessao = () => new Promise(() => {});`, contexto);
  runInContext(ler("js/resultados.js"), contexto);
  return { contexto, elementos };
}

test("preço por quilo considera peso em kg e gramas e ordena pelo valor unitário", () => {
  const { contexto, elementos } = carregarInterface();
  assert.equal(runInContext('apiHelpCat.precoPorQuilo({ preco: 72.9, peso: "1,5 kg" })', contexto), 48.6);
  assert.equal(runInContext('apiHelpCat.precoPorQuilo({ preco: 12, peso: "500 g" })', contexto), 24);
  elementos.get("ordenacao-resultados").value = "menor-preco";
  const ordem = runInContext(`ordenarProdutos([
    { id: "pacote-menor", preco: 20, peso: "500 g" },
    { id: "pacote-maior", preco: 60, peso: "3 kg" },
  ]).map(p => p.id).join(",")`, contexto);
  assert.equal(ordem, "pacote-maior,pacote-menor");
});

test("filtros respeitam os limites por quilo, exibem somente secas e mantêm o intervalo informado", () => {
  const { contexto } = carregarInterface();
  const combina = (valor, faixa, tipo = "seca") => runInContext(`produtoCombina(
    { preco: ${valor}, peso: "1 kg", tipo: ${JSON.stringify(tipo)}, condicoes: [], fases: [] },
    { preco: ${JSON.stringify(faixa)}, condicoes: [], fases: [], castrado: false }
  )`, contexto);
  for (const limite of [15, 30, 40, 50]) {
    assert.equal(combina(limite, `ate-${limite}`), true);
    assert.equal(combina(limite + 0.01, `ate-${limite}`), false);
  }
  assert.equal(combina(60, "acima-60"), false);
  assert.equal(combina(60.01, "acima-60"), true);
  assert.equal(combina(55, "todos"), true);
  assert.equal(combina(55, "ate-50"), false);
  assert.equal(combina(55, "acima-60"), false);
  assert.equal(combina(12, "todos", "umida"), false);
});
