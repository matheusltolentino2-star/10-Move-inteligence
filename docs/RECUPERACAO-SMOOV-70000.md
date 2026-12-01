# Recuperação do 10 Move Intelligence · candidata Smoov 70 mil

## Estado e origem

O branch local parte de `fb8b78c`, que a Vercel servia em produção no início da recuperação. Em `177c1d7`, o fluxo autenticado da Smoov passou a usar um renderizador próprio. A Geografia, as telas de consumo e o importador homologados continuaram no código. A recuperação volta a chamá-los pelo fluxo comum de sessão e dados. O código territorial e as malhas do checkpoint permanecem disponíveis. O PostgreSQL `smoov-2026.11-v1` continua sendo a origem da candidata.

A projeção usa as mesmas chaves lógicas, registros individuais e valores calibrados. Os fingerprints canônicos de lojas, SKUs, clientes, pedidos e itens foram comparados com os calculados no banco de origem. O arquivo foi escrito em formato XLSX com leitura incremental e valores sem fórmulas. O manifesto externo registra SHA-256 do arquivo completo, tamanho e os hashes e tamanhos dos blocos privados.

- Lote homologado `SMOOV_INTELLIGENCE_FULL_DATASET.xlsx` com 50.634 clientes, 738.426 pedidos e 43 unidades. O tamanho é 83.759.388 bytes e o SHA-256 é `779ecd9b22aafee2f4feb7ae0ab9e05287993705647fad802fc8486fb46a1f59`.
- Candidata `SMOOV_NATIVA_70000_202611_V1.xlsx` com 34.981.892 bytes, sete blocos e SHA-256 `185954de3e866088294fdc242cd90026e4604d8308f26433c7e2a0e4cb775fa8`. O perfil `smoov-native-lote-v1` usa parâmetros próprios da versão, e o perfil anterior conserva suas validações de escala e cotas.

## Mapeamento

| Fonte relacional | Contrato do lote | Uso no aplicativo |
|---|---|---|
| `customers` | `clientes.cliente_id`, idade, gênero, referência de loja do domicílio, faixa e preferência do cenário | Perfil e segmentação. Compras, recência, ticket e receita por cliente são derivados de pedidos. A primeira compra observada tem campo próprio. |
| `stores` | `lojas.store_id`, nome, endereço, UF, município, ponto publicado, modelo informado e modelo analítico | Cadastro, mapa, raios e filtro de venda por ID. Os homônimos mantêm registros distintos. |
| `products` | `catalogo.product_id`, SKU, produto, família, categoria, tamanho e preço de lista estimado | Cardápio, classificação, ranking, cesta e cruzamentos. O preço de venda vem do item. |
| `orders.purchased_at` | `pedidos.data` e `hora`, com calendário civil de 364 dias criado pelo leitor | Dia da semana, hora local, faixa horária, sazonalidade e calendários. |
| `stores.uf/city` e malha do IBGE | `geografia.ibge_city_code`, UF, município e referência da malha | União exata por UF e nome normalizado sem busca aproximada. A malha urbana do GeoSampa funciona para navegação. |
| `orders` | `pedidos.transaction_id`, cliente, loja, canal, total e subtotal de smoothies em centavos | Denominadores de pedidos, clientes com compra e ticket. O canal é comercial e pertence ao pedido. |
| `order_items` | `itens.transaction_id + linha`, relação com SKU, quantidade e valor em centavos | Consumo, mix, rankings, afinidade de cesta. O leitor concilia quantidade, receita e smoothies por pedido. |
| `datasets.parameters/sources` e validação | `metadados`, `fontes_e_proveniencia` e manifesto externo | Versão, semente, período, quantidades, limites, fonte e integridade. |
| Dados operacionais do perfil homologado | Estoque, custos, operação, finanças detalhadas, mobilidade, microterritórios, campanhas e demais abas no perfil anterior | O leitor continua validando e exibindo esses dados no lote homologado. A candidata expõe suas referências disponíveis em Fontes de dados. |

O período da candidata vai de **01/12/2025 a 29/11/2026**, na hora civil da venda. O banco contém 382.644 compras concluídas no sentido do cenário gerado, sem campo independente de cancelamento ou estorno. Há 531.909 itens e 531.909 unidades. A receita registrada soma R$ 16.210.352,75, dos quais R$ 14.589.317,48 vêm de smoothies. O ticket médio por pedido é **R$ 42,36**, frente à referência comercial de R$ 42,60. Valores em centavos, pedidos, itens e 70.000 clientes permanecem iguais entre fonte e projeção. Bruto, descontos, CMV e margem têm cobertura zero e ficam indisponíveis. Os pesos originais de loja, produto e gasto por idade mantêm a procedência já documentada no gerador.

## Cobertura e uso

- **Unidades.** 133 de 169 identidades publicadas, com município e código IBGE em todos esses 133 cadastros, distribuídos por 64 municípios. São 38 pontos de loja utilizáveis, 22,5% das 169 posições. As 36 posições sintéticas ficam sem localização. O cadastro separa modelo publicado de modelo estimado. João Pessoa e Pacaembu têm homônimos com endereços e IDs distintos.
- **Clientes.** 62.858 de 70.000 têm município e IBGE do domicílio sintético, 89,8%. Coordenada residencial, bairro e distrito ficam indisponíveis. Um distrito cartográfico tem limites consultáveis e indicadores apenas no nível territorial para o qual há dados.
- **Compras.** 100% têm loja de venda, canal comercial, data e hora. A UF da loja está identificada em 343.699 compras, 89,8%. Origem do pedido e destino da entrega têm cobertura zero. A modalidade Delivery permite analisar vendas desse canal. Alcance radial usa ponto de loja, raio cadastrado quando houver e 3 km como padrão. Uma área em comum é sobreposição geográfica. Compradores em comum podem ser apurados com IDs e pedidos do cenário. Efeito comercial e alcance real de delivery exigem dados próprios.
- **Decisões.** Volume por hora e mix por canal podem priorizar hipóteses no cenário sintético. Receita por canal usa a soma dos itens, e o ticket usa pedidos no mesmo recorte. As estimativas de área apoiam investigação do cadastro de lojas georreferenciadas. O desenho dos raios deixa de fora os pontos ausentes.

## Homologação local

Chrome real com PostgreSQL WASM isolado, políticas RLS vigentes e blocos gravados no sistema de arquivos privado do teste. O login foi simulado. Os tempos medem o ambiente local.

| Fluxo | Tempo observado |
|---|---:|
| Abertura do lote homologado | 36,68 s |
| Leitura e validação da candidata | 9,73 s |
| Gravação, leitura de volta e confirmação dos 7 blocos | 2,19 s |
| Restauração após recarregar | 10,79 s |
| Restauração em nova sessão | 10,12 s |

- O lote de 50.634 clientes abriu com 738.426 pedidos, 965.480 linhas de itens, 1.320.235 unidades e R$ 27.072.110,35 líquidos. A diferença entre R$ 27.453.854,16 brutos e R$ 381.743,81 de descontos fecha com o líquido. A candidata abriu com as mesmas quantidades e centavos da fonte relacional, inclusive nos três canais e nas 169 unidades.
- O Excel com compra duplicada foi recusado e a interrupção de upload preservou a base ativa. Após nova tentativa, os sete blocos gravados recompuseram o SHA-256 da candidata. Uma resposta perdida após o commit foi resolvida pela consulta do manifesto salvo.
- Faria Lima, Delivery, 12h a 12h59 no período completo. 175 clientes distintos, 182 pedidos, 236 itens e R$ 7.490,54 de receita. Ticket de R$ 41,16 por pedido. A Visão geral e o relatório global mostraram R$ 42,36 e R$ 16.210.352,75.
- Geografia no Chrome com Brasil, São Paulo, 645 municípios e 96 distritos do GeoSampa. Busca, seleção, rankings, métricas, tooltips, zoom, reset, tela cheia e retorno pela trilha foram exercitados. Com raio padrão de 3 km, a união recortada no município somou 183,10 km², com 95,87 km² de sobreposição e 1.351,87 km² descobertos. Com 2 km, a cobertura caiu para 106,82 km².
- Consumo, Cardápio & Produtos, Segmentação e relatórios CSV/PDF passaram. O lote padrão e as permissões foram promovidos e revertidos em PostgreSQL local. O teste bloqueou acesso anônimo, de outra organização e a lotes pessoais de outras contas. O Chrome abriu a candidata em uma nova sessão com viewport de 412 px.

## Aprovação e retorno

Pelas políticas vigentes, membros da organização podem ler os blocos do lote padrão e o administrador tem acesso aos seus próprios lotes individuais. O ambiente local aplica essas políticas em PostgreSQL isolado. A validação da troca usa arquivos privados de teste e contas fictícias. A publicação do branch e o uso da candidata como padrão da organização aguardam autorização.

1. Conferir a Vercel e o SHA-256 da referência organizacional. Manter o checkpoint de código `2a0fa33` e o arquivo homologado local.
2. Após a aprovação, implantar o commit da recuperação. Preparar a candidata no bucket privado `smoov-lotes-simulados` sob a organização Smoov, a conta administradora autorizada e um novo `upload_id`. Usar blocos ordenados de 5 MiB, o último com o tamanho residual. A preparação de blocos pode ocorrer com os ponteiros pessoais preservados. Baixar e verificar o SHA-256 do arquivo reconstruído.
3. Instalar o script administrativo [default-workbooks.sql](../supabase/recovery/default-workbooks.sql) na janela aprovada. Chamar `private.smoov_promote_workbook` no PostgreSQL com os IDs, o nome, o tamanho, o SHA-256 e a lista `parts` do manifesto. O parâmetro `p_previous_sha` é o SHA-256 do lote anterior. A rotina trava a referência vigente, confere tamanho e ETag de cada bloco privado, registra checkpoints e só então troca o padrão. Os ponteiros pessoais ficam preservados. Um lote pessoal distinto continua sendo a escolha daquela conta.
4. Conferir o domínio, o manifesto organizacional e a abertura para uma conta Smoov, uma conta da equipe 10 Move e o perfil técnico autorizado. Conferir acesso negado a uma conta externa no ambiente de testes.
5. Para voltar ao lote homologado, executar `private.smoov_restore_workbook(p_org, sha_50634, sha_70000)`. A rotina reconfere os blocos antigos, reativa o padrão anterior e mantém os dois checkpoints. A recuperação de código pela Vercel pode usar `2a0fa33` se a interface exigir retorno ao release homologado. Os arquivos e lotes individuais continuam no bucket privado.
