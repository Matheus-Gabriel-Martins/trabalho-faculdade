"use strict";

// Distribuição fictícia para exercitar o questionário e todas as combinações
// de condição, fase, castração e orçamento. Não altera preços ou composição.
const distribuicao = {
  "farmina-nd-prime": [["sensibilidade"], ["adulto", "idoso"]],
  "biofresh-adultos": [["peso"], ["adulto", "idoso"]],
  "guabi-natural-castrados": [["peso"], ["adulto", "idoso"]],
  "formula-natural-fresh-meat": [["sensibilidade"], ["filhote", "adulto"]],
  "royal-canin-indoor": [["urinaria", "peso", "nenhuma"], ["filhote", "adulto", "idoso"]],
  "hills-science-diet-indoor": [["sensibilidade", "renal"], ["filhote", "adulto", "idoso"]],
  "quatree-supreme": [["sensibilidade"], ["filhote", "adulto"]],
  "formula-natural-vet-care-urinaria": [["renal"], ["adulto", "idoso"]],
  "royal-canin-urinary": [["renal"], ["adulto", "idoso"]],
  "purina-pro-plan-urinario": [["peso"], ["adulto", "idoso"]],
  "magnus-cat-premium": [["urinaria", "peso"], ["filhote", "adulto", "idoso"]],
  "special-cat-premium": [["sensibilidade", "renal"], ["filhote", "adulto", "idoso"]],
  "birbo-premium": [["peso"], ["filhote", "adulto"]],
  "bocao-premium-castrados": [["nenhuma"], ["filhote", "adulto", "idoso"]],
};
const nomes = {
  urinaria: "trato urinário", peso: "controle de peso", sensibilidade: "sensibilidade alimentar",
  renal: "cuidado renal", nenhuma: "sem condição especial",
  filhote: "filhote", adulto: "adulto", idoso: "idoso",
};

module.exports = function aplicarFiltrosDemonstrativos(catalogo) {
  return catalogo.map((produto) => {
    const [condicoes, fases] = distribuicao[produto.id];
    const filtrosFicticios = {
      condicoes: condicoes.filter((valor) => !produto.condicoes.includes(valor)),
      fases: fases.filter((valor) => !produto.fases.includes(valor) || produto.faseDemonstrativa),
      castrado: !produto.indicadaCastrados,
    };
    const rotulos = [
      ...filtrosFicticios.condicoes.map((valor) => nomes[valor]),
      ...filtrosFicticios.fases.map((valor) => nomes[valor]),
      ...(filtrosFicticios.castrado ? ["castrado"] : []),
    ];
    return {
      ...produto,
      filtrosFicticios,
      condicoes: [...new Set([...produto.condicoes, ...condicoes])],
      fases: [...new Set([...produto.fases, ...fases])],
      indicadaCastrados: true,
      selo: "Filtros fictícios",
      subtitulo: "Ração seca · filtros de demonstração",
      descricao: `Preço, ingredientes e nutrientes transcritos da pesquisa. Filtros fictícios deste produto: ${rotulos.join(", ")}. Essas associações servem apenas para testar o site e não representam indicações alimentares ou terapêuticas reais.`,
      beneficios: ["Ração seca", ...rotulos.map((rotulo) => `Filtro fictício: ${rotulo}`)],
    };
  });
};
