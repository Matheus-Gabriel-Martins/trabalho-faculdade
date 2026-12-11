# Help Cat

Projeto acadêmico de uma plataforma para ajudar tutores a encontrar rações adequadas para seus gatos.

**Site publicado:** [Help Cat no Render](https://helpcat-o8wu.onrender.com).

A versão publicada reúne as páginas e a API no Render, com contas, sessões, favoritos e respostas salvos no PostgreSQL do Supabase. A versão anterior no GitHub Pages foi despublicada após a verificação da nova hospedagem.

## Telas disponíveis

- apresentação pública do projeto;
- cadastro e login com e-mail e senha;
- página inicial da área do usuário;
- questionário de recomendação em três etapas, com foco em rações secas e preço médio por quilo;
- catálogo com filtros, ordenação e favoritos salvos por conta;
- página de detalhes e informações nutricionais da ração.

## Como executar

Requer Node.js 24 ou superior. O front-end usa HTML, CSS e JavaScript. O servidor usa SQLite localmente e PostgreSQL quando `DATABASE_URL` está configurada.

1. Abra um terminal na raiz do projeto, execute `npm ci` e depois `npm start`.
2. Acesse [http://127.0.0.1:4173](http://127.0.0.1:4173).
3. Use **Entrar → Cadastre-se** para criar uma conta.

O servidor cria `dados/helpcat.sqlite` e importa o catálogo inicial automaticamente. Mantenha esse arquivo para preservar contas, sessões, favoritos e respostas. A pasta `dados/` é ignorada pelo Git. O Live Server serve somente os arquivos da interface. Para usar a API e o banco, acesse o endereço do `npm start`.

Use `npm test` para testar a API e a persistência em um banco SQLite temporário. Para repetir os testes com PostgreSQL, defina `HELPCAT_TEST_DATABASE_URL` com a conexão de um banco exclusivo para testes. A suíte cria contas fictícias nesse banco. O GitHub Actions executa as duas versões.

## Hospedagem gratuita com backend

O arquivo `render.yaml` configura um **Web Service gratuito no Render**, servindo interface e API no mesmo endereço. O banco fica em um projeto gratuito do **Supabase**, separado do disco temporário do Render. Não é necessário contratar um disco persistente. As instruções abaixo permitem reproduzir essa configuração em outra publicação.

1. Crie um projeto gratuito no Supabase na organização escolhida.
2. Em **Connect**, copie a conexão **Session pooler**, compatível com IPv4, e configure a senha codificada para URL. O backend usa TLS com verificação do certificado e inclui a autoridade certificadora oficial do Supabase em `servidor/certificados/supabase-ca.crt` (origem: `https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt`, disponível em Database → Settings → SSL configuration).
3. No Render, crie um **Blueprint** a partir deste repositório e confira que o plano é **Free**.
4. Configure `DATABASE_URL` como variável secreta no Render. Nunca coloque essa conexão no GitHub nem no código do navegador.
5. Publique o serviço. O Render fornece `PORT` e `RENDER_EXTERNAL_URL` automaticamente. O backend cria as tabelas no schema privado `helpcat` e importa o catálogo inicial, sem apagar dados existentes.
6. Valide cadastro, login, questionário e favoritos no novo endereço antes de despublicar o site antigo em **GitHub → Settings → Pages → Unpublish site**.

O usuário da conexão precisa poder criar e acessar o schema `helpcat`; a conexão de proprietário do projeto atende a isso. As tabelas usam RLS e não têm acesso público pela Data API. A aplicação mantém sua autenticação com senha e cookie de sessão no backend.

O plano gratuito do Render pode suspender o serviço por inatividade; o primeiro acesso pode demorar. O Supabase também está sujeito aos limites e políticas do seu plano gratuito. Contas e favoritos ficam no PostgreSQL e não dependem de arquivos no Render. Uma publicação nova começa sem as contas de um SQLite local anterior; este projeto não migra esses dados automaticamente.

### Configurações do servidor

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL, somente no backend. Obrigatória em produção. |
| `PUBLIC_URL` | Origem HTTPS do site. No Render, pode ser omitida para usar `RENDER_EXTERNAL_URL`. |
| `HOST` | `0.0.0.0` na hospedagem; padrão local `127.0.0.1`. |
| `PORT` | Porta atribuída pela hospedagem; padrão local `4173`. |
| `HELPCAT_BANCO` | Caminho do SQLite, usado somente sem `DATABASE_URL` em desenvolvimento. |

Veja `.env.example` para os nomes das variáveis. Para carregar um `.env` local, use `node --env-file=.env servidor.cjs`. O Dockerfile é uma alternativa para servidores com Docker, usando as mesmas variáveis e PostgreSQL externo.

### Versão estática anterior

A publicação automática no GitHub Pages foi removida. O pacote estático ainda pode ser gerado manualmente com `npm run build:pages` para demonstrações sem backend. A pasta `.pages/` contém só os arquivos públicos e um catálogo gerado a partir dos dados iniciais; cadastro e login exigem o servidor.

## Organização

```text
faculdade trabalho/
├── assets/          # imagens e ícones
├── css/             # estilos separados por tela ou responsabilidade
├── js/              # comportamento, navegação e integração com a API
├── servidor/        # esquema SQLite, contas e catálogo inicial
├── servidor.cjs     # rotas da API e entrega do front-end
├── index.html       # página pública inicial
├── login.html
├── home.html
├── questionario.html
├── resultados.html
└── detalhes-racao.html
```

## Observação

O catálogo contém as 14 rações de `LISTA RAÇÕES.docx`, com preços médios por quilo, ingredientes e composição nutricional transcritos da pesquisa. Preços não são cotações em tempo real. Os filtros de condição, fase e castração incluem associações fictícias para testar a navegação. Todas as 180 combinações de uma condição, uma fase, castração e orçamento têm pelo menos um resultado no catálogo completo. As associações inventadas estão registradas em `filtrosFicticios`, identificadas nos cartões e detalhadas por produto; não representam indicações alimentares ou terapêuticas reais. Uma lista de favoritos ainda pode ficar vazia conforme os itens salvos. Não há avaliações de consumidores inventadas. Os filtros de preço usam o valor numérico, mesmo quando os símbolos `$` da pesquisa divergem das faixas solicitadas. O intervalo entre R$ 50 e R$ 60 aparece na opção de comparar todas. Ao iniciar, o servidor atualiza os produtos existentes e publica somente os IDs do catálogo atual, preservando os demais registros e favoritos antigos no banco. Qualquer pessoa pode consultar o catálogo. Ao entrar, o Help Cat guarda os favoritos e o último questionário respondido na conta. No menu do perfil, **Minhas rações favoritas** abre a lista salva. **Meu Pet** reabre o questionário com as últimas respostas.

A disponibilidade e os preços em lojas, login social e recuperação de senha estão fora desta versão.
