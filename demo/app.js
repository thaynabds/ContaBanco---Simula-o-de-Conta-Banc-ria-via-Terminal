(() => {
  'use strict';
  const CHAVE = 'contabanco-demo-v1';
  const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const hoje = () => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  let estado = carregar();
  let selecionada = estado.selecionada || null;

  function carregar() {
    try {
      const bruto = localStorage.getItem(CHAVE);
      if (bruto) return JSON.parse(bruto);
    } catch (e) { /* armazenamento indisponível: começa vazio */ }
    return { contas: {}, selecionada: null };
  }
  function salvar() {
    estado.selecionada = selecionada;
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { /* sem persistência */ }
  }

  // Valores em centavos (inteiros), para não haver erro de ponto flutuante.
  function lerValor(texto, permiteZero) {
    const limpo = String(texto || '').trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(limpo)) return { erro: 'Informe um valor válido. Exemplo: 237,48' };
    const [inteiro, decimal = ''] = limpo.split('.');
    if (decimal.length > 2) return { erro: 'Informe o valor com no máximo duas casas decimais.' };
    const centavos = parseInt(inteiro, 10) * 100 + parseInt((decimal + '00').slice(0, 2), 10);
    if (!permiteZero && centavos <= 0) return { erro: 'O valor deve ser maior que zero.' };
    return { centavos };
  }

  function validarNovaConta(dados) {
    const agencia = dados.agencia.trim();
    const numeroTexto = dados.numero.trim();
    const nome = dados.nome.trim();
    if (!agencia) return { erro: 'A agência é obrigatória.' };
    if (!/^\d+$/.test(numeroTexto) || parseInt(numeroTexto, 10) <= 0) return { erro: 'Informe um número de conta válido, maior que zero.' };
    const numero = parseInt(numeroTexto, 10);
    if (!nome) return { erro: 'O nome do cliente é obrigatório.' };
    if (nome.length < 3) return { erro: 'O nome do cliente deve ter pelo menos 3 caracteres.' };
    if (/\d/.test(nome)) return { erro: 'O nome do cliente não pode conter números.' };
    const saldo = lerValor(dados.saldo || '0', true);
    if (saldo.erro) return saldo;
    if (estado.contas[numero]) return { erro: 'Já existe uma conta com o número ' + numero + '.' };
    return { conta: { numero, agencia, nome, centavos: saldo.centavos, extrato: [] } };
  }

  function registrar(conta, tipo, centavos) {
    conta.extrato.unshift({ tipo, centavos, saldo: conta.centavos, data: hoje() });
  }

  function mostrar(id, texto, tipo) {
    const el = document.getElementById(id);
    el.textContent = texto;
    el.className = 'demo-msg ' + (tipo || '');
  }

  function desenharContas() {
    const grade = document.getElementById('contas');
    grade.replaceChildren();
    const numeros = Object.keys(estado.contas);
    document.getElementById('vazio').hidden = numeros.length > 0;
    for (const n of numeros) {
      const c = estado.contas[n];
      const cartao = document.createElement('button');
      cartao.type = 'button';
      cartao.className = 'conta';
      cartao.setAttribute('aria-pressed', String(String(c.numero) === String(selecionada)));
      const nome = document.createElement('strong'); nome.textContent = c.nome;
      const info = document.createElement('span'); info.textContent = 'Agência ' + c.agencia + ' · conta ' + c.numero;
      const saldo = document.createElement('span'); saldo.className = 'saldo-grande'; saldo.textContent = reais.format(c.centavos / 100);
      cartao.append(nome, document.createElement('br'), info, document.createElement('br'), saldo);
      cartao.addEventListener('click', () => { selecionada = c.numero; salvar(); desenharTudo(); });
      grade.append(cartao);
    }
    document.getElementById('operar').hidden = !selecionada;
  }

  function desenharExtrato() {
    const lista = document.getElementById('extrato');
    lista.replaceChildren();
    const c = estado.contas[selecionada];
    if (!c) return;
    document.getElementById('titulo-conta').textContent = c.nome + ' (conta ' + c.numero + ')';
    if (!c.extrato.length) {
      const li = document.createElement('li'); li.textContent = 'Sem movimentações.'; lista.append(li); return;
    }
    for (const m of c.extrato) {
      const li = document.createElement('li');
      const sinal = m.tipo === 'Saque' ? '−' : '+';
      li.textContent = m.data + ' · ' + m.tipo + ' ' + (m.tipo === 'Abertura' ? '' : sinal) + reais.format(m.centavos / 100) + ' · saldo ' + reais.format(m.saldo / 100);
      lista.append(li);
    }
  }

  function desenharTudo() { desenharContas(); desenharExtrato(); }

  document.getElementById('form-abrir').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const r = validarNovaConta(Object.fromEntries(f.entries()));
    if (r.erro) { mostrar('msg-abrir', r.erro, 'erro'); return; }
    const c = r.conta;
    registrar(c, 'Abertura', c.centavos);
    estado.contas[c.numero] = c;
    selecionada = c.numero;
    salvar();
    e.target.reset();
    mostrar('msg-abrir', 'Olá ' + c.nome + ', obrigado por criar uma conta em nosso banco. Agência ' + c.agencia + ', conta ' + c.numero + ', saldo ' + reais.format(c.centavos / 100) + ' já disponível para saque.', 'ok');
    desenharTudo();
  });

  document.querySelectorAll('[data-op]').forEach((botao) => {
    botao.addEventListener('click', () => {
      const c = estado.contas[selecionada];
      const op = botao.dataset.op;
      if (!c) { mostrar('msg-operacao', 'Escolha uma conta primeiro.', 'erro'); return; }
      if (op === 'saldo') { mostrar('msg-operacao', 'Saldo atual: ' + reais.format(c.centavos / 100), 'ok'); return; }
      const v = lerValor(document.getElementById('valor').value, false);
      if (v.erro) { mostrar('msg-operacao', v.erro, 'erro'); return; }
      if (op === 'depositar') {
        c.centavos += v.centavos;
        registrar(c, 'Depósito', v.centavos);
        mostrar('msg-operacao', 'Depósito realizado. Saldo atual: ' + reais.format(c.centavos / 100), 'ok');
      } else if (op === 'sacar') {
        if (c.centavos < v.centavos) {
          mostrar('msg-operacao', 'Saldo insuficiente: saldo ' + reais.format(c.centavos / 100) + ', valor solicitado ' + reais.format(v.centavos / 100) + '.', 'erro');
          return;
        }
        c.centavos -= v.centavos;
        registrar(c, 'Saque', v.centavos);
        mostrar('msg-operacao', 'Saque realizado. Saldo atual: ' + reais.format(c.centavos / 100), 'ok');
      }
      document.getElementById('valor').value = '';
      salvar();
      desenharTudo();
    });
  });

  document.getElementById('zerar').addEventListener('click', () => {
    if (!confirm('Apagar todas as contas desta demonstração neste navegador?')) return;
    estado = { contas: {}, selecionada: null };
    selecionada = null;
    salvar();
    desenharTudo();
  });

  desenharTudo();
})();
