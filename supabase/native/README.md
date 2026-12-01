# Base transacional sintética da SMOOV.CO

O 10 Move Intelligence consulta o PostgreSQL do projeto Supabase existente. Após o login da organização Smoov, a aplicação carrega a versão ativa e consulta agregados para cada painel. A Vercel hospeda os arquivos estáticos da interface. A persistência e o processamento ficam no PostgreSQL.

## Dados e calibração

- A versão inicial traz 70.000 clientes, 382.644 compras e 169 posições de unidade.
- A soma dos itens preserva R$ 16.210.352,75 no universo observado. A divisão pela contagem de compras resulta em R$ 42,36, cerca de 0,56% abaixo da referência atual de R$ 42,60. O painel calcula o ticket a partir do recorte selecionado.
- Os smoothies frutados e proteinados representam 90% da receita por item. Os shakes, adicionais e acompanhamentos compõem a parcela restante.
- A geração recupera as cotas etárias aproximadas registradas no briefing anterior. As imagens do chat de origem estavam acessíveis apenas como referências a anexos, sem conteúdo visual. A distribuição financeira por idade e os pesos comerciais de unidades e produtos usam hipóteses identificadas nos parâmetros.
- O diretório usa as páginas em português e inglês da marca, os filtros oficiais por UF e as referências de catálogo e FAQ. Foram verificadas 133 identidades de lojas em 24 UFs. As outras 36 posições são sintéticas e ficam sem endereço, UF ou coordenadas. O localizador contém entradas com taxonomia geográfica conflitante, unidades internacionais e uma entrada de teste. O cadastro corrigiu os conflitos identificados e consolidou duas entradas do Parque Ibirapuera com o mesmo local de referência.
- Modelo publicado e modelo imputado permanecem em campos diferentes. As cotas operacionais se aplicam ao modelo analítico. O diretório confirma a presença na fonte consultada. A operação atual, a titularidade da unidade e o desempenho comercial exigem evidência própria.

## Modelo e acesso

O esquema privado contém versões com semente, janela, parâmetros, fontes, validação e trilha de promoção. Cada versão tem chaves próprias de cliente, unidade, produto, compra e item. Chaves estrangeiras compostas impedem relacionamentos entre versões. A view privada de consumo deriva categorias e frequência de uma mesma base.

O ponteiro por organização governa qual versão os painéis usam. As funções públicas exigem sessão e associação à Smoov. A equipe 10 Move acessa indicadores aprovados e a proteção de grupos pequenos é aplicada no servidor. O perfil técnico também recebe grupos suprimidos. As tabelas transacionais ficam sem permissão de leitura para os perfis do aplicativo. A aplicação usa a chave publicável já configurada para autenticação e RPC.

Um filtro por produto ou categoria contabiliza compras com itens correspondentes e soma apenas a receita desses itens. Sem filtro de item, a receita de pedido e o subtotal de smoothies são os totais reconciliados no encerramento da carga. O resumo usa a mesma função SQL de recorte para todos os painéis. Um conflito de versão força atualização da fonte e do recorte no navegador.

## Geração e promoção

A inicialização é administrativa e separada do boot. O comando de preparação é idempotente para os mesmos parâmetros e a versão. Para trocar os parâmetros ou a semente, informe uma nova versão. A geração preenche pedidos e itens em intervalos disjuntos, com retomada idempotente. A finalização calibra valores em centavos, reconcilia os pedidos e registra a validação. Ative a versão somente após executar a conferência independente.

Em um terminal Bash com o PostgreSQL administrativo configurado via serviço seguro do psql:

~~~bash
node supabase/native/seed.mjs prepare | psql "service=smoov_admin" -X -v ON_ERROR_STOP=1
# Use o dataset_id retornado por prepare.
dataset_id=1
for table in orders items; do
  for ((first=1; first<=382644; first+=35000)); do
    last=$((first+34999))
    if ((last>382644)); then last=382644; fi
    node supabase/native/seed.mjs "$table" "$dataset_id" "$first" "$last" \
      | psql "service=smoov_admin" -X -v ON_ERROR_STOP=1 || exit 1
  done
done
node supabase/native/seed.mjs finalize "$dataset_id" | psql "service=smoov_admin" -X -v ON_ERROR_STOP=1
psql "service=smoov_admin" -X -v ON_ERROR_STOP=1 -f supabase/native/validate.sql
node supabase/native/seed.mjs activate smoov-2026.11-v1 | psql "service=smoov_admin" -X -v ON_ERROR_STOP=1
~~~

No ambiente hospedado a mesma carga pode ser executada pelo acesso administrativo do Supabase. Nunca use uma chave administrativa no navegador. O código do gerador e os parâmetros ficam no Git. A base vive no banco, com as credenciais sob controle da infraestrutura.

## Agregados e desempenho

Os resultados do recorte nacional para os painéis do administrador Smoov e dois recortes usuais de São Paulo ficam materializados por versão. Use refresh-cache.sql depois da promoção para calcular os mesmos agregados no banco. Consultas diferentes usam os índices e as funções de agregação. O tempo limite maior é restrito à função de painel. As permissões da equipe 10 Move são avaliadas a cada consulta.

A base nativa mantém os módulos de navegação, o cadastro, o mapa para coordenadas confirmadas, os filtros e a exportação agregada. Análises avançadas do fluxo anterior que exigiam dados por cliente no navegador, como RFM, afinidade de cestas e cenários territoriais avançados, permanecem no código legado para migração metodológica posterior.

## Recuperação e backup

O arquivo nacional legado e o registro publicado de 50.634 linhas foram preservados nas fontes anteriores. A versão da aplicação que lia a planilha permanece no histórico da Vercel e do Git. Para recuperação de uma versão relacional anterior, promova novamente sua versão validada por meio de activate. A promoção atualiza um único ponteiro e registra a mudança no banco.

Use os backups gerenciados do projeto quando disponíveis no plano e um dump administrativo do esquema para recuperação externa. Armazene-o fora dos diretórios de publicação e com controle de acesso. Exemplo de exportação do esquema:

~~~bash
pg_dump "service=smoov_admin" --format=custom --schema=smoov_native --file=smoov-native.dump
~~~

O restore deve ser ensaiado em uma instância isolada com as dependências de organizações, membros e autenticação já instaladas. Antes de promover uma restauração, compare as contagens, a receita e a integridade com validate.sql.
