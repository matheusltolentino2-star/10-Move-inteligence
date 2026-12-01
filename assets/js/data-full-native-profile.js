/* Projeção versionada do PostgreSQL para o contrato de lote do aplicativo. */
window.MI = window.MI || {};

(function (MI) {
  'use strict';

  const originalFormat = 'smoov-native-lote-v1';
  const auditedFormat = 'smoov-native-lote-v2';
  const tables = {
    clientes: 'cliente_id idade faixa_fonte genero loja_domicilio_id categoria_preferida_simulada',
    catalogo: 'product_id sku produto categoria familia tamanho_ml preco_base_centavos procedencia fonte',
    lojas: 'store_id name uf city address latitude longitude site_model analytical_model ibge_city_code procedencia fonte',
    geografia: 'ibge_city_code uf city fonte',
    pedidos: 'transaction_id customer_id store_id data hora canal total_centavos smoothie_centavos quantidade_itens',
    itens: 'transaction_id linha product_id quantidade valor_centavos',
    fontes_e_proveniencia: 'campo natureza detalhe fonte'
  };
  const auditedTables = {
    ...tables,
    lojas: tables.lojas + ' ownership verification_status point_precision point_source'
  };
  const richFormat = 'smoov-native-lote-v3';
  const richTables = {
    "clientes": "cliente_id idade faixa_fonte genero loja_domicilio_id categoria_preferida_simulada home_microterritory_id physical_activity occupation work_model income_band location_kind",
    "lojas": "store_id name uf city address latitude longitude site_model analytical_model ibge_city_code procedencia fonte ownership verification_status point_precision point_source opening_hour closing_hour production_capacity_items_hour service_capacity_orders_hour staff_count raio_m parametros_operacionais_origem",
    "geografia": "ibge_city_code uf city fonte",
    "catalogo": "product_id sku produto categoria familia tamanho_ml preco_base_centavos procedencia fonte base_cost_brl estimated_margin_rate cost_origin",
    "itens": "transaction_id linha product_id quantidade valor_centavos gross_centavos discount_centavos cogs_centavos",
    "pedidos": "transaction_id customer_id store_id data hora canal total_centavos smoothie_centavos quantidade_itens gross_centavos discount_centavos cogs_centavos simulated_origin_microterritory_id simulated_delivery_destination_id",
    "microterritorios": "microterritory_id territory_id uf city ibge_city_code district neighborhood latitude longitude covered_delivery_stores customers net_brl coordinate_kind location_source",
    "mobilidade": "customer_id home_territory_id work_territory_id sport_territory_id study_territory_id usual_leisure_territory_id predominant_transport location_basis declaration_origin",
    "recorrencia": "customer_id store_id purchase_count delivery_purchase_count net_brl",
    "contexto_social": "territory_id ibge_city_code city uf population density_km2 household_income_mean_brl household_income_median_brl income_per_capita_brl daily_people_flow_est gyms parks universities shopping_centers competitors indicator_origin indicator_reference_year is_synthetic",
    "operacao": "store_id date open_hours estimated_footfall conversion_rate average_service_minutes stockout_skus capacity_utilization_rate completed_transactions items_sold gross_revenue_brl net_revenue_brl cogs_brl gross_margin_brl contribution_margin_brl staff_cost_brl operating_expenses_brl operating_result_brl marketing_investment_brl average_ticket_brl is_synthetic origin",
    "financeiro": "store_id month completed_transactions items_sold gross_revenue_brl net_revenue_brl cogs_brl gross_margin_brl contribution_margin_brl staff_cost_brl operating_expenses_brl operating_result_brl marketing_investment_brl average_ticket_brl is_synthetic origin",
    "custos": "store_id date staff_cost_brl utilities_and_overhead_brl marketing_investment_brl cogs_brl operating_expenses_brl is_synthetic origin",
    "disponibilidade": "store_id product_id week_start week_end units_sold listed available_days stockout_days unit_cost_brl origin",
    "campanhas": "campaign_id name start_date end_date objective is_synthetic",
    "exposicoes": "campaign_id customer_id assignment_date arm is_synthetic origin",
    "pesquisas": "survey_id customer_id survey_date self_declared_reason preferred_channel perceived_value food_preference is_synthetic origin",
    "gabarito_cenarios": "id esperado resultado passou",
    "gabarito_perfis": "customer_id home_microterritory_id net_centavos is_synthetic",
    "fontes_e_proveniencia": "campo natureza detalhe fonte",
    "matriz_integracao": "funcionalidade tabelas campos regra_importacao",
    "dicionario": "tabela campo referencia observacao"
  };
  const richSizes = {
    "clientes": 70327,
    "lojas": 134,
    "geografia": 65,
    "catalogo": 47,
    "itens": 557766,
    "pedidos": 382644,
    "microterritorios": 835,
    "mobilidade": 70327,
    "recorrencia": 75180,
    "contexto_social": 65,
    "operacao": 48776,
    "financeiro": 1608,
    "custos": 48776,
    "disponibilidade": 138584,
    "campanhas": 3,
    "exposicoes": 3827,
    "pesquisas": 13741,
    "gabarito_cenarios": 8,
    "gabarito_perfis": 70327,
    "fontes_e_proveniencia": 25,
    "matriz_integracao": 6,
    "dicionario": 213
  };
  const tablesFor = format => format === originalFormat ? tables :
    format === auditedFormat ? auditedTables : format === richFormat ? richTables : null;
  const admittedOriginal = {
    formato: originalFormat, natureza: 'SIMULADO', perfil: 'native-70000', lote: 'SMOOV-NATIVA-70000-202611-V1',
    versao_fonte: 'smoov-2026.11-v1', semente: 701691, inicio: '2025-12-01', fim: '2026-11-29',
    clientes: 70000, lojas: 169, produtos: 46, pedidos: 382644, itens: 531909, unidades: 531909,
    receita_centavos: 1621035275, smoothie_centavos: 1458931748,
    bruto_centavos: 'indisponivel', desconto_centavos: 'indisponivel'
  };
  const admittedAudited = {
    formato: auditedFormat, natureza: 'SIMULADO', perfil: 'native-70327', lote: 'SMOOV-NACIONAL-70327-202612-V1',
    versao_fonte: 'smoov-sintetica-70327-2026.12-v1', semente: 703271201, inicio: '2025-12-01', fim: '2026-11-29',
    clientes: 70327, lojas: 134, produtos: 47, pedidos: 382644, itens: 557766, unidades: 564655,
    receita_centavos: 1621035275, smoothie_centavos: 1442721395,
    bruto_centavos: 'indisponivel', desconto_centavos: 'indisponivel', versao_cadastro: 'smoov-br-2026-12-01',
    lojas_com_venda: 130, lojas_referencia: 169, clientes_sem_loja: 8811, pedidos_sem_loja: 47638,
    receita_sem_loja_centavos: 203126969, meta_smoothies_pct: 89, clientes_com_compra: 70327, lojas_com_pino_exato: 38
  };
  const admittedRich = {
    "formato": "smoov-native-lote-v3",
    "natureza": "SIMULADO",
    "perfil": "native-70327-rich",
    "lote": "SMOOV-NACIONAL-70327-202612-V2",
    "versao_fonte": "smoov-sintetica-70327-2026.12-v2",
    "semente": 703271202,
    "inicio": "2025-12-01",
    "fim": "2026-11-29",
    "dias": 364,
    "clientes": 70327,
    "lojas": 134,
    "produtos": 47,
    "pedidos": 382644,
    "itens": 557766,
    "unidades": 564655,
    "receita_centavos": 1621035275,
    "smoothie_centavos": 1442721395,
    "bruto_centavos": 1651183451,
    "desconto_centavos": 30148176,
    "versao_cadastro": "smoov-br-2026-12-01",
    "lojas_com_venda": 130,
    "lojas_referencia": 169,
    "clientes_sem_loja": 8811,
    "pedidos_sem_loja": 47638,
    "receita_sem_loja_centavos": 203126969,
    "meta_smoothies_pct": 89,
    "clientes_com_compra": 70327,
    "lojas_com_pino_exato": 38,
    "cogs_centavos": 531377538,
    "microterritorios": 835,
    "areas_residenciais": 61516,
    "receita_operacao_centavos": 1417908306
  };
  const admittedOwnership = {
    ...admittedRich,
    lote: 'SMOOV-NACIONAL-70327-202612-V3',
    versao_fonte: 'smoov-sintetica-70327-2026.12-v3',
    lojas: 135, lojas_proprias: 8, lojas_franquia: 127
  };
  const ownershipSizes = {
    ...richSizes, lojas: 135, operacao: 49140, financeiro: 1620, custos: 49140, fontes_e_proveniencia: 31, dicionario: 216
  };
  const admittedStoreFormats = {
    ...admittedOwnership, lote: 'SMOOV-NACIONAL-70327-202612-V4',
    versao_fonte: 'smoov-sintetica-70327-2026.12-v4', modelos_confirmados: 15, modelos_estimados: 120
  };
  const storeFormatSizes = {...ownershipSizes, fontes_e_proveniencia:36, dicionario:223};
  const admissions = new Map([admittedOriginal, admittedAudited, admittedRich, admittedOwnership, admittedStoreFormats].map(lot => [lot.lote, lot]));
  const ownerships = ['propria','franquia','nao_informada'];
  const storeFormats = new Set(['Quiosque','Loja de Rua','Container','Store in Store','Quiosque em Shopping',
    'Quiosque Dentro de Loja','Loja em Shopping','Operação Interna','Quiosque Academia/Studio']);
  const publishedFormat = 'Confirmado em fonte pública';
  const estimatedFormat = 'Estimado pelo cenário';
  const shopStatuses = ['listada_diretorio_brasil','listada_diretorio_ingles','confirmada_anfitriao',
    'confirmada_operador','inauguracao_publicada','registro_e_guia_comercial'];
  const channels = ['Balcão','Retirada','Delivery'];
  const slug = value => MI.slug(value);
  const DAY = 86400000;
  const idOf = (prefix, width, value) => prefix + String(value).padStart(width, '0');
  const validMoney = value => Number.isSafeInteger(value) && value > 0 && value < 2147483648;
  const validSource = value => typeof value === 'string' && /^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(value);
  const integerArray = length => new Int32Array(length);

  function calendar(meta, dayNumber, assert) {
    const start = dayNumber(meta.info.get('inicio')), finish = dayNumber(meta.info.get('fim'));
    const dates = Array.from({length:finish-start+1}, (_,position) => {
      const iso = new Date((start+position)*DAY).toISOString().slice(0,10);
      const date = MI.parseDate(iso);
      return {iso,date,month:iso.slice(0,7),dow:date.getDay()};
    });
    assert(meta.info.get('dias') === dates.length, 'Quantidade de datas diferente da janela civil.');
    return {dates, dayIndex:new Map(dates.map((date,i) => [date.iso,i]))};
  }

  function validateManifest(meta, r, assert) {
    const admitted = admissions.get(meta.info.get('lote'));
    assert(admitted, 'Lote sintético nacional ainda não homologado.');
    for (const [key,value] of Object.entries(admitted)) {
      assert(meta.info.get(key) === value, 'Metadado incompatível com a versão aprovada: ' + key + '.');
    }
    for (const [sheet,field] of Object.entries({clientes:'clientes',lojas:'lojas',catalogo:'produtos',pedidos:'pedidos',itens:'itens'})) {
      assert(r.size(sheet) === admitted[field], 'Contagem divergente no manifesto: ' + sheet + '.');
    }
    const expectedSizes = admitted === admittedStoreFormats ? storeFormatSizes :
      admitted === admittedOwnership ? ownershipSizes : richSizes;
    if (admitted.formato===richFormat) for (const [name,count] of Object.entries(expectedSizes)) {
      assert(r.size(name)===count,'Contagem de linhas divergente em '+name+'.');
    }
    return admitted;
  }

  async function readDetails(r, state, assert, admitted) {
    const {shopById, territories, customers, micros, days, dailyOrders, buyerStores, weeklySales, itemCounts} = state;
    const cents = n => Math.round(n*100);
    const knownDay = key => days.has(key);
    const refs = new Set();
    const seen = new Set();
    const unique = (key, message) => { assert(!seen.has(key), message); seen.add(key); };
    const months = new Map();
    const monthlyRows = [];
    const validateSummary = (row, acc) => {
      assert(acc && row.completed_transactions === acc[0] && row.items_sold === acc[1] &&
        cents(row.net_revenue_brl) === acc[2] && cents(row.gross_revenue_brl) === acc[2]+acc[3] &&
        cents(row.cogs_brl) === acc[4], 'Resumo de faturamento divergente dos pedidos.');
      assert(cents(row.operating_result_brl) === cents(row.contribution_margin_brl)-cents(row.operating_expenses_brl),
        'Resultado operacional incoerente.');
    };
    const operations = new Map();
    await r.objects('operacao', row=>{
      const key=row.store_id+'|'+row.date;
      unique(key,'Operação diária duplicada.');
      assert(shopById.has(row.store_id) && knownDay(row.date) && row.is_synthetic===true &&
        row.open_hours>=0 && row.open_hours<=24, 'Operação diária inválida.');
      const acc=dailyOrders.get(key) || [0,0,0,0,0];
      validateSummary(row,acc);
      const month=row.store_id+'|'+row.date.slice(0,7);
      if(!months.has(month)) months.set(month,[0,0,0,0,0,0,0,0,0]);
      const m=months.get(month);
      for(let i=0;i<acc.length;i++)m[i]+=acc[i];
      for(const [index,key] of ['staff_cost_brl','operating_expenses_brl','marketing_investment_brl','operating_result_brl'].entries())m[index+5]+=cents(row[key]);
      operations.set(key,row);
    });
    assert(operations.size===shopById.size*days.size,'A cobertura de operação por loja e data está incompleta.');
    seen.clear();
    let resolvedRevenue=0;
    await r.objects('financeiro', row=>{
      const key=row.store_id+'|'+row.month;
      unique(key,'Financeiro mensal duplicado.');
      const acc=months.get(key);
      validateSummary(row, acc);
      for(const [index,field] of ['staff_cost_brl','operating_expenses_brl','marketing_investment_brl','operating_result_brl'].entries())
        assert(cents(row[field])===acc[index+5],'Financeiro mensal não fecha com a operação.');
      assert(row.is_synthetic===true,'Financeiro do cenário sem procedência.');
      resolvedRevenue+=acc[2];
      monthlyRows.push(row);
    });
    assert(seen.size===months.size && resolvedRevenue===admitted.receita_operacao_centavos,'Financeiro faltante ou divergente.');
    seen.clear();
    await r.objects('custos',row=>{
      const key=row.store_id+'|'+row.date;
      unique(key,'Custos duplicados.');
      const linked=operations.get(key);
      assert(linked && row.is_synthetic===true && ['staff_cost_brl','marketing_investment_brl','cogs_brl','operating_expenses_brl']
        .every(field=>cents(linked[field])===cents(row[field])), 'Custo diário diverge da operação.');
    });
    seen.clear();
    let units=0;
    await r.objects('disponibilidade',row=>{
      const key=row.store_id+'|'+row.product_id+'|'+Math.floor(days.get(row.week_start)/7);
      unique(key,'Disponibilidade duplicada.');
      assert(shopById.has(row.store_id) && row.product_id>=1 && row.product_id<=itemCounts &&
        knownDay(row.week_start) && knownDay(row.week_end) && row.week_end>=row.week_start && row.units_sold>0 &&
        row.units_sold===weeklySales.get(key),'Disponibilidade não acompanha as vendas vinculadas.');
      units+=row.units_sold;
    });
    assert(seen.size===weeklySales.size && units===Array.from(dailyOrders.values()).reduce((n,a)=>n+a[1],0),
      'Volume do estoque não fecha com os itens.');
    seen.clear();
    await r.objects('recorrencia',row=>{
      const key=row.customer_id+'|'+row.store_id;
      unique(key,'Recorrência duplicada.');
      const expected=buyerStores.get(key);
      assert(expected && row.purchase_count===expected[0] && row.delivery_purchase_count===expected[1] &&
        cents(row.net_brl)===expected[2], 'Recorrência diverge dos pedidos.');
    });
    assert(seen.size===buyerStores.size,'Recorrência não cobre todos os pares comprador e unidade.');
    seen.clear();
    await r.objects('mobilidade',row=>{
      unique(row.customer_id,'Cliente duplicado na mobilidade.');
      assert(customers.get(row.customer_id)?.home_microterritory_id===row.home_territory_id &&
        ['work_territory_id','sport_territory_id','study_territory_id','usual_leisure_territory_id']
        .every(key=>!row[key]||micros.has(row[key])), 'Vínculo territorial de mobilidade inválido.');
    });
    seen.clear();
    await r.objects('contexto_social',row=>{
      unique(row.ibge_city_code,'Contexto duplicado.');
      const city=territories.get(row.ibge_city_code);
      assert(city?.uf===row.uf && city.city===row.city && row.indicator_origin, 'Contexto municipal sem referência.');
    });
    await r.objects('campanhas',row=>{
      assert(row.campaign_id && !refs.has(row.campaign_id) && row.is_synthetic===true && knownDay(row.start_date) &&
        knownDay(row.end_date) && row.end_date>=row.start_date,'Cenário de campanha inválido.');
      refs.add(row.campaign_id);
    });
    seen.clear();
    await r.objects('exposicoes',row=>{
      unique(row.campaign_id+'|'+row.customer_id,'Exposição duplicada.');
      assert(refs.has(row.campaign_id) && customers.has(row.customer_id) && knownDay(row.assignment_date) &&
        ['Tratamento','Controle'].includes(row.arm) && row.is_synthetic===true, 'Exposição sem vínculo.');
    });
    seen.clear();
    await r.objects('pesquisas',row=>{
      unique(row.survey_id,'Pesquisa duplicada.');
      assert(customers.has(row.customer_id) && knownDay(row.survey_date) && row.is_synthetic===true,'Pesquisa inválida.');
    });
    seen.clear();
    await r.objects('gabarito_perfis',row=>{
      unique(row.customer_id,'Gabarito de perfil duplicado.');
      const person=customers.get(row.customer_id);
      assert(person?.home_microterritory_id===row.home_microterritory_id && row.is_synthetic===true &&
        Number.isSafeInteger(row.net_centavos),'Gabarito de perfil sem vínculo.');
    });
    await r.objects('gabarito_cenarios',row=>assert(row.id && row.esperado===row.resultado && row.passou===true,'Cenário não reconciliado.'));
    const integrations=await r.objects('matriz_integracao');
    const dictionary=await r.objects('dicionario');
    assert(integrations.every(e=>e.funcionalidade && e.tabelas && e.campos) &&
      dictionary.every(e=>r.headers[e.tabela]?.includes(e.campo)),'Documentação com referência inválida.');
    return {financeiro:monthlyRows,matriz_integracao:integrations,dicionario:dictionary};
  }


  async function prepare({r,meta,file,book,assert,dayNumber,compactItems,customerRoles,source,onProgress}) {
    const admitted = validateManifest(meta,r,assert);
    const rich = admitted.formato === richFormat;
    const audited = rich || admitted.formato === auditedFormat;
    const {dates,dayIndex} = calendar(meta,dayNumber,assert);

    const territories = new Map();
    await r.objects('geografia', row => {
      const code = row.ibge_city_code;
      const macro = /^\d{7}$/.test(code) && /^[A-Z]{2}$/.test(row.uf);
      assert(macro && row.city && row.fonte === 'assets/geo/mun-' + row.uf + '.js' && !territories.has(code),
        'Município inválido ou código IBGE repetido.');
      territories.set(code,{territory_id:code,ibge_city_code:code,city:row.city,uf:row.uf,fonte:row.fonte});
    });

    const microById = new Map();
    if (rich) await r.objects('microterritorios', row=>{
      const city=territories.get(row.ibge_city_code), point=typeof row.latitude==='number' && typeof row.longitude==='number';
      assert(row.microterritory_id && !microById.has(row.microterritory_id) && city?.city===row.city &&
        city.uf===row.uf && row.territory_id===row.ibge_city_code && row.coordinate_kind && row.location_source &&
        point && row.latitude>=-34 && row.latitude<=6 && row.longitude>=-74 && row.longitude<=-32 &&
        Number.isInteger(row.customers) && row.customers>=0, 'Microterritório inválido ou sem procedência.');
      microById.set(row.microterritory_id,row);
    });

    const shops = await r.objects('lojas');
    const shopById = new Map();
    const includesOwnership = admitted.lojas_proprias != null;
    const includesStoreFormats = admitted === admittedStoreFormats;
    const units = shops.map((shop, index) => {
      const code = shop.ibge_city_code, city = territories.get(code);
      const verified = shop.procedencia === 'real_verificada';
      const point = typeof shop.latitude === 'number' && typeof shop.longitude === 'number' &&
        shop.latitude >= -34 && shop.latitude <= 6 && shop.longitude >= -74 && shop.longitude <= -32;
      const validId = audited ? /^L[0-9]{3}$/.test(shop.store_id) && !shopById.has(shop.store_id) :
        shop.store_id === idOf('L',3,index+1);
      assert(validId && shop.name && shop.analytical_model &&
        (point || (shop.latitude === '' && shop.longitude === '')), 'Cadastro da unidade inválido.');
      const sameCity = city && city.uf === shop.uf && slug(city.city) === slug(shop.city);
      let exact = point;
      if (audited) {
        exact = shop.point_precision === 'ponto_da_unidade';
        assert(verified && validSource(shop.fonte) && ownerships.includes(shop.ownership) &&
          shopStatuses.includes(shop.verification_status), 'Procedência da unidade sem evidência pública.');
        assert(point ? validSource(shop.point_source) && (exact || shop.point_precision === 'ponto_do_endereco_ou_anfitriao') :
          !shop.point_source && shop.point_precision === 'municipio', 'Precisão ou fonte da coordenada inválida.');
        assert(sameCity, 'Município da unidade diverge da correspondência IBGE.');
      } else {
        assert(verified ? validSource(shop.fonte) && shop.city && /^[A-Z]{2}$/.test(shop.uf) :
          shop.procedencia === 'sintetica' && !shop.fonte && !shop.city && !shop.uf && !point,
          'Procedência ou geografia incompatível com o cadastro.');
        assert(!code || sameCity, 'Município da unidade diverge da correspondência IBGE.');
      }
      if (includesOwnership) {
        assert(shop.titularidade_origem && shop.titularidade_evidencia &&
          (!shop.titularidade_fonte || validSource(shop.titularidade_fonte)), 'Origem da titularidade inválida.');
      }
      const candidate = audited && MI.smoovStoreFormats?.[shop.store_id];
      const reviewed = candidate && candidate.name === shop.name && candidate.uf === shop.uf &&
        candidate.ibge_city_code === code ? candidate : null;
      const model = includesStoreFormats ? shop : reviewed || shop;
      const ownership = includesOwnership ? shop : reviewed || shop;
      if (includesStoreFormats) {
        assert(storeFormats.has(shop.analytical_model) && shop.formato_evidencia && validSource(shop.formato_fonte) &&
          [publishedFormat,estimatedFormat].includes(shop.formato_origem) &&
          (shop.formato_origem === publishedFormat ? shop.site_model === shop.analytical_model : !shop.site_model) &&
          Number.isInteger(shop.populacao_raio_estimada) && shop.populacao_raio_estimada >= 0 &&
          Number.isInteger(shop.raio_populacao_m) && shop.raio_populacao_m > 0 && shop.populacao_raio_metodo &&
          typeof shop.receita_formato_brl==='number' && shop.receita_formato_brl>=0,'Formato físico ou sinal territorial inválido.');
      }
      shopById.set(shop.store_id,index);
      return {
        id:shop.store_id,nome:shop.name,chave:shop.store_id,formato:ownership.ownership || 'nao_informado',
        formato_comercial:model.site_model || null,
        formato_analitico:model.analytical_model,municipio:city?.city || shop.city || null,uf:shop.uf || null,
        endereco:shop.address || null,ibge_city_code:code || null,latitude:point ? shop.latitude : null,
        longitude:point ? shop.longitude : null,precisao:exact ? 'exata' : city ? 'municipio' : 'ausente',
        origem:verified ? 'diretorio-publico-smoov' : source,is_synthetic:!verified,fonte_cadastro:shop.fonte || null,
        ...(audited && {situacao_publica:shop.verification_status,precisao_publicada:shop.point_precision,
          fonte_coordenada:shop.point_source || null}),
        ...(ownership.titularidade_origem && {titularidade_origem:ownership.titularidade_origem,
          titularidade_evidencia:ownership.titularidade_evidencia,titularidade_fonte:ownership.titularidade_fonte || null}),
        ...(model.formato_origem && {formato_origem:model.formato_origem,formato_evidencia:model.formato_evidencia,
          formato_fonte:model.formato_fonte,raio_populacao_m:model.raio_populacao_m,
          populacao_raio_estimada:model.populacao_raio_estimada,populacao_raio_metodo:model.populacao_raio_metodo}),
        ...(rich && {opening_hour:shop.opening_hour,closing_hour:shop.closing_hour,
          production_capacity_items_hour:shop.production_capacity_items_hour,service_capacity_orders_hour:shop.service_capacity_orders_hour,
          raio_m:exact ? shop.raio_m : null,parametros_operacionais_origem:shop.parametros_operacionais_origem})
      };
    });

    if (audited) assert(units.filter(unit=>unit.precisao === 'exata').length === admitted.lojas_com_pino_exato,
      'A quantidade de pinos exatos diverge do manifesto.');
    if (includesOwnership) {
      assert(units.filter(unit=>unit.formato === 'propria').length === admitted.lojas_proprias &&
        units.filter(unit=>unit.formato === 'franquia').length === admitted.lojas_franquia,
        'Quantidade de unidades próprias ou franqueadas diverge do manifesto.');
    }
    if (includesStoreFormats) {
      assert(units.filter(unit=>unit.formato_origem===publishedFormat).length===admitted.modelos_confirmados &&
        units.filter(unit=>unit.formato_origem===estimatedFormat).length===admitted.modelos_estimados,
        'Quantidade de formatos confirmados e estimados diverge do manifesto.');
    }

    const rawCatalog = await r.objects('catalogo');
    const skuSeen = new Set();
    rawCatalog.forEach((row,index) => {
      assert(row.product_id === index+1 && typeof row.sku === 'string' && row.sku && !skuSeen.has(row.sku) &&
        row.produto && row.categoria && ['Smoothies','Demais categorias'].includes(row.familia) &&
        validMoney(row.preco_base_centavos) && (row.tamanho_ml === '' ||
          Number.isInteger(row.tamanho_ml) && row.tamanho_ml > 0 && row.tamanho_ml <= 2000), 'SKU inválido ou repetido.');
      assert(row.procedencia === 'real_verificada' ? validSource(row.fonte) : row.procedencia === 'estimada' && !row.fonte,
        'Fonte de catálogo inválida.');
      skuSeen.add(row.sku);
      row.tamanho = row.tamanho_ml ? row.tamanho_ml + ' ml' : '';
      row.preco = row.preco_base_centavos/100;
    });

    const customerIds = new Array(admitted.clientes+1);
    const customersRaw = await r.objects('clientes');
    const ufs = new Map(), ibgeCities = new Set();
    let residencesWithCity = 0, customersWithoutUnit = 0;
    customersRaw.forEach((row,index) => {
      const id = index+1, home = units[shopById.get(row.loja_domicilio_id)];
      assert(row.cliente_id === idOf('C',6,id) && (home || audited && row.loja_domicilio_id === '') &&
        Number.isInteger(row.idade) && row.idade >= 14 && row.idade <= 90 &&
        row.genero && row.faixa_fonte && row.categoria_preferida_simulada, 'Cliente, idade ou vínculo residencial inválido.');
      customerIds[id] = row.cliente_id;
      if (!home) customersWithoutUnit++;
      row.uf = home ? home.uf : '';
      row.cidade = home ? home.municipio : '';
      row.ibge_city_code = row.home_territory_id = home ? home.ibge_city_code : '';
      if (rich) {
        const micro=microById.get(row.home_microterritory_id);
        assert(home ? micro?.ibge_city_code===home.ibge_city_code : !row.home_microterritory_id,
          'Microterritório do cliente diverge do município.');
        if(micro) {
          row.home_territory_id=micro.microterritory_id;
          row.bairro=micro.neighborhood; row.distrito=micro.district;
          row.latitude=micro.latitude; row.longitude=micro.longitude;
        }
      }
      if (row.uf) ufs.set(row.uf,(ufs.get(row.uf) || 0)+1);
      if (row.cidade) residencesWithCity++;
      if (row.ibge_city_code) ibgeCities.add(row.ibge_city_code);
    });

    if (audited) assert(customersWithoutUnit === admitted.clientes_sem_loja,
      'Vínculos residenciais divergem do manifesto.');

    const length = admitted.pedidos+1;
    const [clients,stores,days,minutes,net,smoothie,itemUnits,seenNet,seenSmoothie,seenUnits] =
      Array.from({length:10},()=>integerArray(length));
    const hours = new Uint8Array(length), channel = new Uint8Array(length);
    const ids = new Array(length);
    const [purchases,customerNet,first,last] = Array.from({length:4},()=>integerArray(customerIds.length));
    let revenueCents = 0, smoothieCents = 0, soldUnits = 0;
    const soldChannels = channels.map(() => ({orders:0,netCents:0,units:0}));
    const soldStores = units.map(() => ({orders:0,netCents:0,units:0}));
    const unlinked = {orders:0,netCents:0,units:0};
    const dailyOrders=new Map(), buyerStores=new Map(), weeklySales=new Map();
    const grossPerOrder=rich?integerArray(length):null, discounts=rich?integerArray(length):null,
      cogs=rich?integerArray(length):null, lineDiscounts=rich?integerArray(length):null, lineCogs=rich?integerArray(length):null;
    let grossCents=0, discountCents=0, cogsCents=0;
    const bump=(map,key,delta)=>{
      const acc=map.get(key)||Array(delta.length).fill(0);
      for(let i=0;i<delta.length;i++)acc[i]+=delta[i];
      map.set(key,acc);
    };
    function addSales(target,value,quantity) { target.orders++; target.netCents += value; target.units += quantity; }
    await r.scan('pedidos',c => (row,i) => {
      const order = row[c.transaction_id], customer = row[c.customer_id];
      const customerIndex = typeof customer === 'string' ? Number(customer.slice(1)) : 0;
      const storeId = row[c.store_id] ?? '', store = shopById.get(storeId), day = dayIndex.get(row[c.data]);
      const time = row[c.hora], category = channels.indexOf(row[c.canal]);
      const value = row[c.total_centavos], smooth = row[c.smoothie_centavos], qty = row[c.quantidade_itens];
      assert(order === idOf('T',7,i) && customerIndex > 0 && customerIds[customerIndex] === customer &&
        (store != null || audited && storeId === '') && day != null && typeof time === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d:00$/.test(time) && category !== -1,
        'Compra repetida, referência órfã, data, hora ou canal inválido.');
      assert(validMoney(value) && Number.isSafeInteger(smooth) && smooth >= 0 && smooth <= value &&
        Number.isInteger(qty) && qty > 0 && qty < 32768, 'Total de compra inválido.');
      ids[i]=order; clients[i]=customerIndex; stores[i]=store ?? -1; days[i]=day; channel[i]=category;
      hours[i]=Number(time.slice(0,2)); minutes[i]=hours[i]*60+Number(time.slice(3,5));
      net[i]=value; smoothie[i]=smooth; itemUnits[i]=qty;
      revenueCents+=value; smoothieCents+=smooth; soldUnits+=qty;
      addSales(soldChannels[category],value,qty); addSales(soldStores[store] || unlinked,value,qty);
      if (rich) {
        const gross=row[c.gross_centavos], discount=row[c.discount_centavos], cost=row[c.cogs_centavos];
        const origin=row[c.simulated_origin_microterritory_id], destination=row[c.simulated_delivery_destination_id];
        assert(validMoney(gross) && Number.isSafeInteger(discount) && discount>=0 && gross-discount===value &&
          Number.isSafeInteger(cost) && cost>=0 && (!origin||microById.has(origin)) &&
          (!destination||channels[category]==='Delivery' && microById.has(destination)),'Pedido financeiro ou territorial inválido.');
        grossPerOrder[i]=gross; discounts[i]=discount; cogs[i]=cost;
        grossCents+=gross; discountCents+=discount; cogsCents+=cost;
        if (store!=null) {
          bump(dailyOrders,storeId+'|'+dates[day].iso,[1,qty,value,discount,cost]);
          bump(buyerStores,customer+'|'+storeId,[1,Number(channels[category]==='Delivery'),value]);
        }
      }

      const minute = day*1440 + minutes[i]+1;
      purchases[customerIndex]++;
      customerNet[customerIndex]+=value;
      if (!first[customerIndex] || minute < first[customerIndex]) first[customerIndex]=minute;
      if (minute >= (last[customerIndex] ? days[last[customerIndex]]*1440+minutes[last[customerIndex]]+1 : 0)) {
        last[customerIndex]=i;
      }
    });
    assert(revenueCents === admitted.receita_centavos && smoothieCents === admitted.smoothie_centavos &&
      soldUnits === admitted.unidades, 'Totais de pedidos divergem da fonte relacional.');

    const storesWithOrders = soldStores.filter(store=>store.orders).length;
    if (audited) assert(unlinked.orders === admitted.pedidos_sem_loja && unlinked.netCents === admitted.receita_sem_loja_centavos &&
      storesWithOrders === admitted.lojas_com_venda, 'Vínculos de pedidos a lojas divergem do manifesto.');

    const lineCount = admitted.itens;
    const [lineOrders,lineQty,linePrice,lineNet] = Array.from({length:4},()=>integerArray(lineCount));
    const lineProducts = new Uint8Array(lineCount);
    let previousOrder=0, previousLine=0;
    await r.scan('itens',c => (row,i) => {
      const order = row[c.transaction_id], line = row[c.linha], sourceProduct = row[c.product_id];
      const quantity = row[c.quantidade], amount = row[c.valor_centavos];
      const orderIndex = typeof order === 'string' ? Number(order.slice(1)) : 0;
      assert(orderIndex > 0 && ids[orderIndex] === order && Number.isInteger(line) && line > 0 && line < 32768 &&
        (orderIndex > previousOrder || orderIndex === previousOrder && line > previousLine), 'Item repetido ou compra órfã.');
      assert(Number.isInteger(sourceProduct) && sourceProduct > 0 && sourceProduct <= rawCatalog.length &&
        Number.isInteger(quantity) && quantity > 0 && quantity < 32768 && validMoney(amount),
        'SKU, quantidade ou valor de item inválido.');

      const target = i-1, product=rawCatalog[sourceProduct-1];
      lineOrders[target]=orderIndex; lineProducts[target]=sourceProduct-1; lineQty[target]=quantity;
      linePrice[target]=Math.round(amount/quantity); lineNet[target]=amount;
      seenNet[orderIndex]+=amount; seenUnits[orderIndex]+=quantity;
      if (product.familia==='Smoothies') seenSmoothie[orderIndex]+=amount;
      assert(seenNet[orderIndex] <= net[orderIndex] && seenSmoothie[orderIndex] <= smoothie[orderIndex] &&
        seenUnits[orderIndex] <= itemUnits[orderIndex], 'Os itens excedem a receita ou a quantidade da compra.');
      if (rich) {
        const gross=row[c.gross_centavos], discount=row[c.discount_centavos], cost=row[c.cogs_centavos];
        assert(validMoney(gross) && Number.isSafeInteger(discount) && discount>=0 && gross-discount===amount &&
          Number.isSafeInteger(cost) && cost>=0,'Item financeiro inválido.');
        lineDiscounts[orderIndex]+=discount;
        lineCogs[orderIndex]+=cost;
        const store=shops[stores[orderIndex]];
        if (store) {
          const key=store.store_id+'|'+sourceProduct+'|'+Math.floor(days[orderIndex]/7);
          weeklySales.set(key,(weeklySales.get(key)||0)+quantity);
        }
      }
      previousOrder=orderIndex; previousLine=line;
    });
    for (let i=1; i<length; i++) {
      assert(net[i] === seenNet[i] && smoothie[i] === seenSmoothie[i] && itemUnits[i] === seenUnits[i],
        'Falha na reconciliação dos itens com o pedido ' + ids[i] + '.');
    }
    const sources = await r.objects('fontes_e_proveniencia');
    let docs={};
    if (rich) {
      assert(grossCents===admitted.bruto_centavos && discountCents===admitted.desconto_centavos &&
        cogsCents===admitted.cogs_centavos && residencesWithCity===admitted.areas_residenciais,'Totais analíticos não conciliados.');
      const demand=new Map();
      const amounts=new Map();
      for(let i=1;i<length;i++) {
        assert(lineDiscounts[i]===discounts[i] && lineCogs[i]===cogs[i] &&
          grossPerOrder[i]===seenNet[i]+lineDiscounts[i],'Custos ou descontos dos itens divergem do pedido.');
      }
      for(let i=0;i<customersRaw.length;i++){
        const micro=customersRaw[i].home_microterritory_id;
        if(!micro)continue;
        demand.set(micro,(demand.get(micro)||0)+1);
        amounts.set(micro,(amounts.get(micro)||0)+customerNet[i+1]);
      }
      for(const [id,micro] of microById) assert(micro.customers===(demand.get(id)||0) &&
        Math.round(micro.net_brl*100)===(amounts.get(id)||0),'Clientes ou receita do microterritório divergentes.');
      const customersById=new Map(customersRaw.map(row=>[row.cliente_id,row]));
      docs=await readDetails(r,{shopById,territories,customers:customersById,micros:microById,days:dayIndex,
        dailyOrders,buyerStores,weeklySales,itemCounts:rawCatalog.length},assert,admitted);
    }
    assert(sources.length > 0 && sources.every(row=>row.campo && row.natureza && row.detalhe), 'Procedência incompleta.');
    assert(Object.keys(r.counts).length === book.names.length-1, 'Há abas cuja integridade não foi verificada.');

    onProgress({fraction:1,phase:'Ligando clientes, catálogo e fatos comerciais…'});
    await new Promise(resolve=>setTimeout(resolve,0));
    const derived = ['uf','cidade','ibge_city_code','home_territory_id','data_primeira_compra','data_ultima_compra',
      'compras','receita','ticket','recencia_dias','hora','dia_semana'];
    if(rich) derived.push('bairro','distrito','latitude','longitude');
    customersRaw.forEach((row,index) => {
      const id = index+1, mostRecent = last[id];
      assert(purchases[id] > 0 && mostRecent && first[id], 'Cliente sem compra no cenário.');
      row.data_primeira_compra=dates[Math.floor((first[id]-1)/1440)].iso;
      row.data_ultima_compra=dates[days[mostRecent]].iso;
      row.compras=purchases[id]; row.receita=customerNet[id]/100; row.ticket=customerNet[id]/purchases[id]/100;
      row.recencia_dias=dates.length-1-days[mostRecent];
      row.hora=hours[mostRecent]; row.dia_semana=dates[days[mostRecent]].dow;
    });
    const customers=MI.importer.buildDataset({headers:r.headers.clientes.concat(derived),rows:customersRaw,headerRow:1},
      {name:audited ? 'SMOOV Nacional · 70.327 clientes simulados' : 'SMOOV Nacional · 70 mil clientes simulados',
        fileName:file.name,sheetName:'clientes'});
    customers.source=source;
    customerRoles(customers,{id:'cliente_id',idade:'idade',genero:'genero',uf:'uf',cidade:'cidade',dataEvento:'data_ultima_compra',
      recencia:'recencia_dias',frequencia:'compras',valor:'ticket',receita:'receita',hora:'hora',diaSemana:'dia_semana',
      ...(rich && {bairro:'bairro',renda:'income_band'})});
    const catalog=MI.catalog.construirDeLinhas(rawCatalog,{
      nome:'produto',sku:'sku',categoria:'categoria',tamanho:'tamanho',preco:'preco'
    },file.name);
    for (const item of catalog) item.disponivel=null;
    assert(catalog.length === admitted.produtos, 'O catálogo normalizado diverge do cadastro de SKU.');
    const items=compactItems(lineOrders,lineProducts,lineQty,linePrice,lineNet,{clients,stores,days,hours,channels:channel,ids,dates,
      customerIds,shopList:shops,productList:rawCatalog,channelList:channels,minutes});
    const micros=Array.from(microById.values());
    const geo=[...territories.values(),...micros.map(m=>({...m,territory_id:m.microterritory_id}))];
    return {
      id:admitted.lote,profile:admitted.perfil,file,book,meta,customers,catalog,items,units,geo,micros,
      docs:{...docs,fontes_e_proveniencia:sources},counts:{metadados:meta.info.size+book.names.length-1,...r.counts},
      stats:{customers:customers.rows.length,orders:length-1,items:lineCount,units:soldUnits,netCents:revenueCents,smoothieCents,
        grossCents:rich?grossCents:null,discountCents:rich?discountCents:null,cogsCents:rich?cogsCents:null,
        products:catalog.length,stores:units.length,cities:ibgeCities.size,
        ufs:Object.fromEntries(ufs),territories:territories.size,microterritories:micros.length,residencesWithCity,
        ...(audited && {storesWithOrders,customersWithoutUnit,unlinked}),
        byChannel:Object.fromEntries(channels.map((name,i)=>[name,soldChannels[i]])),
        byStore:Object.fromEntries(units.map((unit,i)=>[unit.id,soldStores[i]]))}
    };
  }

  MI.fullNativeProfile = {tables,tablesFor,prepare};
})(window.MI);
