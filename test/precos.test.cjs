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

test("as 14 rações da pesquisa usam os preços por quilo e as indicações cadastradas", () => {
  const { contexto } = carregarInterface();
  const catalogo = require("../servidor/catalogo-inicial.cjs");
  assert.equal(catalogo.length, 14);
  assert.equal(new Set(catalogo.map(p => p.id)).size, 14);
  contexto.pesquisa = catalogo;
  const filtrar = (preco, condicoes = [], castrado = false) => JSON.parse(runInContext(`JSON.stringify(pesquisa.filter(p => produtoCombina(p, ${JSON.stringify({ preco, condicoes, castrado, fases: [] })})).map(p => p.id))`, contexto));
  assert.deepEqual(filtrar("ate-15"), ["magnus-cat-premium", "special-cat-premium", "bocao-premium-castrados"]);
  assert.deepEqual(filtrar("acima-60"), ["royal-canin-indoor", "hills-science-diet-indoor"]);
  for (const id of ["formula-natural-vet-care-urinaria", "royal-canin-urinary", "purina-pro-plan-urinario"]) {
    assert.ok(filtrar("todos", ["urinaria"]).includes(id));
  }
  assert.ok(filtrar("todos", [], true).includes("guabi-natural-castrados"));
  for (const produto of catalogo) {
    contexto.produtoPesquisa = produto;
    assert.equal(runInContext("apiHelpCat.precoPorQuilo(produtoPesquisa)", contexto), produto.precoMedioKg);
    assert.ok(produto.composicao.length > 100);
    assert.ok(produto.nutrientes.length > 0);
    assert.equal(produto.avaliacao, undefined);
  }
});

test("todas as combinações de filtros têm uma opção sem alterar os preços da pesquisa", () => {
  const { contexto } = carregarInterface();
  contexto.catalogoTeste = require("../servidor/catalogo-inicial.cjs");
  let verificadas = 0;
  for (const condicao of ["urinaria", "peso", "sensibilidade", "renal", "nenhuma"]) {
    for (const fase of ["filhote", "adulto", "idoso"]) {
      for (const castrado of [true, false]) {
        for (const preco of ["todos", "ate-15", "ate-30", "ate-40", "ate-50", "acima-60"]) {
          const filtros = { condicoes: [condicao], fases: [fase], castrado, preco };
          assert.ok(runInContext(`catalogoTeste.some(p => produtoCombina(p, ${JSON.stringify(filtros)}))`, contexto), JSON.stringify(filtros));
          verificadas++;
        }
      }
    }
  }
  assert.equal(verificadas, 180);
  for (const produto of contexto.catalogoTeste) {
    assert.ok(produto.filtrosFicticios);
    assert.match(produto.descricao, /não representam indicações/);
  }
});
