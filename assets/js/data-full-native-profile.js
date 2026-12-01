/* Projeção versionada do PostgreSQL para o contrato de lote do aplicativo. */
window.MI = window.MI || {};

(function (MI) {
  'use strict';

  const format = 'smoov-native-lote-v1';
  const tables = {
    clientes: 'cliente_id idade faixa_fonte genero loja_domicilio_id categoria_preferida_simulada',
    catalogo: 'product_id sku produto categoria familia tamanho_ml preco_base_centavos procedencia fonte',
    lojas: 'store_id name uf city address latitude longitude site_model analytical_model ibge_city_code procedencia fonte',
    geografia: 'ibge_city_code uf city fonte',
    pedidos: 'transaction_id customer_id store_id data hora canal total_centavos smoothie_centavos quantidade_itens',
    itens: 'transaction_id linha product_id quantidade valor_centavos',
    fontes_e_proveniencia: 'campo natureza detalhe fonte'
  };
  const admitted = {
    formato: format, natureza: 'SIMULADO', perfil: 'native-70000', lote: 'SMOOV-NATIVA-70000-202611-V1',
    versao_fonte: 'smoov-2026.11-v1', semente: 701691, inicio: '2025-12-01', fim: '2026-11-29',
    clientes: 70000, lojas: 169, produtos: 46, pedidos: 382644, itens: 531909, unidades: 531909,
    receita_centavos: 1621035275, smoothie_centavos: 1458931748,
    bruto_centavos: 'indisponivel', desconto_centavos: 'indisponivel'
  };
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
    for (const [key,value] of Object.entries(admitted)) {
      assert(meta.info.get(key) === value, 'Metadado incompatível com a versão aprovada: ' + key + '.');
    }
    for (const [sheet,field] of Object.entries({clientes:'clientes',lojas:'lojas',catalogo:'produtos',pedidos:'pedidos',itens:'itens'})) {
      assert(r.size(sheet) === admitted[field], 'Contagem divergente no manifesto: ' + sheet + '.');
    }
  }

  async function prepare({r,meta,file,book,assert,dayNumber,compactItems,customerRoles,source,onProgress}) {
    validateManifest(meta,r,assert);
    const {dates,dayIndex} = calendar(meta,dayNumber,assert);

    const territories = new Map();
    await r.objects('geografia', row => {
      const code = row.ibge_city_code;
      const macro = /^\d{7}$/.test(code) && /^[A-Z]{2}$/.test(row.uf);
      assert(macro && row.city && row.fonte === 'assets/geo/mun-' + row.uf + '.js' && !territories.has(code),
        'Município inválido ou código IBGE repetido.');
      territories.set(code,{territory_id:code,ibge_city_code:code,city:row.city,uf:row.uf,fonte:row.fonte});
    });

    const shops = await r.objects('lojas');
    const shopById = new Map();
    const units = shops.map((shop, index) => {
      const code = shop.ibge_city_code, city = territories.get(code);
      const verified = shop.procedencia === 'real_verificada';
      const point = typeof shop.latitude === 'number' && typeof shop.longitude === 'number' &&
        shop.latitude >= -34 && shop.latitude <= 6 && shop.longitude >= -74 && shop.longitude <= -32;
      assert(shop.store_id === idOf('L',3,index+1) && shop.name && shop.analytical_model &&
        (point || (shop.latitude === '' && shop.longitude === '')), 'Cadastro da unidade inválido.');
      assert(verified ? validSource(shop.fonte) && shop.city && /^[A-Z]{2}$/.test(shop.uf) :
        shop.procedencia === 'sintetica' && !shop.fonte && !shop.city && !shop.uf && !point,
        'Procedência ou geografia incompatível com o cadastro.');
      assert(!code || (city && city.uf === shop.uf && slug(city.city) === slug(shop.city)),
        'Município da unidade diverge da correspondência IBGE.');
      shopById.set(shop.store_id,index);
      return {
        id:shop.store_id,nome:shop.name,chave:shop.store_id,formato:'nao_informado',formato_comercial:shop.site_model || null,
        formato_analitico:shop.analytical_model,municipio:city?.city || shop.city || null,uf:shop.uf || null,
        endereco:shop.address || null,ibge_city_code:code || null,latitude:point ? shop.latitude : null,
        longitude:point ? shop.longitude : null,precisao:point ? 'exata' : city ? 'municipio' : 'ausente',
        origem:verified ? 'diretorio-publico-smoov' : source,is_synthetic:!verified,fonte_cadastro:shop.fonte || null
      };
    });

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
    let residencesWithCity = 0;
    customersRaw.forEach((row,index) => {
      const id = index+1, home = units[shopById.get(row.loja_domicilio_id)];
      assert(row.cliente_id === idOf('C',6,id) && home &&
        Number.isInteger(row.idade) && row.idade >= 14 && row.idade <= 90 &&
        row.genero && row.faixa_fonte && row.categoria_preferida_simulada, 'Cliente, idade ou vínculo residencial inválido.');
      customerIds[id] = row.cliente_id;
      row.uf = home.uf;
      row.cidade = home.municipio;
      row.ibge_city_code = row.home_territory_id = home.ibge_city_code;
      if (row.uf) ufs.set(row.uf,(ufs.get(row.uf) || 0)+1);
      if (row.cidade) residencesWithCity++;
      if (row.ibge_city_code) ibgeCities.add(row.ibge_city_code);
    });

    const length = admitted.pedidos+1;
    const [clients,stores,days,minutes,net,smoothie,itemUnits,seenNet,seenSmoothie,seenUnits] =
      Array.from({length:10},()=>integerArray(length));
    const hours = new Uint8Array(length), channel = new Uint8Array(length);
    const ids = new Array(length);
    const [purchases,customerNet,first,last] = Array.from({length:4},()=>integerArray(customerIds.length));
    let revenueCents = 0, smoothieCents = 0, soldUnits = 0;
    const soldChannels = channels.map(() => ({orders:0,netCents:0,units:0}));
    const soldStores = units.map(() => ({orders:0,netCents:0,units:0}));
    function addSales(target,value,quantity) { target.orders++; target.netCents += value; target.units += quantity; }
    await r.scan('pedidos',c => (row,i) => {
      const order = row[c.transaction_id], customer = row[c.customer_id];
      const customerIndex = typeof customer === 'string' ? Number(customer.slice(1)) : 0;
      const store = shopById.get(row[c.store_id]), day = dayIndex.get(row[c.data]);
      const time = row[c.hora], category = channels.indexOf(row[c.canal]);
      const value = row[c.total_centavos], smooth = row[c.smoothie_centavos], qty = row[c.quantidade_itens];
      assert(order === idOf('T',7,i) && customerIndex > 0 && customerIds[customerIndex] === customer &&
        store != null && day != null && typeof time === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d:00$/.test(time) && category !== -1,
        'Compra repetida, referência órfã, data, hora ou canal inválido.');
      assert(validMoney(value) && Number.isSafeInteger(smooth) && smooth >= 0 && smooth <= value &&
        Number.isInteger(qty) && qty > 0 && qty < 32768, 'Total de compra inválido.');
      ids[i]=order; clients[i]=customerIndex; stores[i]=store; days[i]=day; channel[i]=category;
      hours[i]=Number(time.slice(0,2)); minutes[i]=hours[i]*60+Number(time.slice(3,5));
      net[i]=value; smoothie[i]=smooth; itemUnits[i]=qty;
      revenueCents+=value; smoothieCents+=smooth; soldUnits+=qty;
      addSales(soldChannels[category],value,qty); addSales(soldStores[store],value,qty);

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
      previousOrder=orderIndex; previousLine=line;
    });
    for (let i=1; i<length; i++) {
      assert(net[i] === seenNet[i] && smoothie[i] === seenSmoothie[i] && itemUnits[i] === seenUnits[i],
        'Falha na reconciliação dos itens com o pedido ' + ids[i] + '.');
    }
    const sources = await r.objects('fontes_e_proveniencia');
    assert(sources.length > 0 && sources.every(row=>row.campo && row.natureza && row.detalhe), 'Procedência incompleta.');
    assert(Object.keys(r.counts).length === book.names.length-1, 'Há abas cuja integridade não foi verificada.');

    onProgress({fraction:1,phase:'Ligando clientes, catálogo e fatos comerciais…'});
    await new Promise(resolve=>setTimeout(resolve,0));
    const derived = ['uf','cidade','ibge_city_code','home_territory_id','data_primeira_compra','data_ultima_compra',
      'compras','receita','ticket','recencia_dias','hora','dia_semana'];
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
      {name:'SMOOV Nacional · 70 mil clientes simulados',fileName:file.name,sheetName:'clientes'});
    customers.source=source;
    customerRoles(customers,{id:'cliente_id',idade:'idade',genero:'genero',uf:'uf',cidade:'cidade',dataEvento:'data_ultima_compra',
      recencia:'recencia_dias',frequencia:'compras',valor:'ticket',receita:'receita',hora:'hora',diaSemana:'dia_semana'});
    const catalog=MI.catalog.construirDeLinhas(rawCatalog,{
      nome:'produto',sku:'sku',categoria:'categoria',tamanho:'tamanho',preco:'preco'
    },file.name);
    for (const item of catalog) item.disponivel=null;
    assert(catalog.length === admitted.produtos, 'O catálogo normalizado diverge do cadastro de SKU.');
    const items=compactItems(lineOrders,lineProducts,lineQty,linePrice,lineNet,{clients,stores,days,hours,channels:channel,ids,dates,
      customerIds,shopList:shops,productList:rawCatalog,channelList:channels,minutes});
    return {
      id:admitted.lote,profile:'native-70000',file,book,meta,customers,catalog,items,units,geo:Array.from(territories.values()),
      micros:[],docs:{fontes_e_proveniencia:sources},counts:{metadados:meta.info.size+book.names.length-1,...r.counts},
      stats:{customers:customers.rows.length,orders:length-1,items:lineCount,units:soldUnits,netCents:revenueCents,smoothieCents,
        grossCents:null,discountCents:null,cogsCents:null,products:catalog.length,stores:units.length,cities:ibgeCities.size,
        ufs:Object.fromEntries(ufs),territories:territories.size,microterritories:0,residencesWithCity,
        byChannel:Object.fromEntries(channels.map((name,i)=>[name,soldChannels[i]])),
        byStore:Object.fromEntries(units.map((unit,i)=>[unit.id,soldStores[i]]))}
    };
  }

  MI.fullNativeProfile = {format,tables,prepare};
})(window.MI);
