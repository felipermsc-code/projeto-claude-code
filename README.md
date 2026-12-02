# Rede de Esgoto

Aplicação web para projeto de redes coletoras de esgoto sanitário, com
dimensionamento hidráulico conforme a **NBR 9649** e a **NBR 14486**.
Inspirada nas funções de programas de projeto de esgoto descontinuados,
reescrita do zero para rodar no navegador.

## O que já faz

- **Traçado sobre mapa** (OpenStreetMap ou satélite), em coordenadas
  SIRGAS 2000 / UTM, com busca de endereço.
- **Edição** de PVs e trechos pelo painel lateral ou por planilhas
  (cole colunas direto do Excel), com desfazer/refazer.
- **Dimensionamento automático e instantâneo** a cada alteração:
  - vazões de início e fim de plano (K1, K2, retorno, infiltração, vazões pontuais);
  - Manning ou fórmula universal (Colebrook-White), com ajuste opcional de
    rugosidade pela velocidade;
  - declividade mínima pela tensão trativa, máxima pela velocidade;
  - lâmina máxima 0,75 (0,50 acima da velocidade crítica);
  - recobrimento mínimo, concordância pela geratriz superior, degraus e tubos de queda;
  - verificação de redes existentes (diâmetro e cotas fixados).
- **Planilhas** de nós, trechos, resultados e observações; exportação para Excel (CSV).
- **Perfil longitudinal** de cada coletor, com tabela de dados; exporta SVG, PNG e DXF.
- **Quantitativos e orçamento**: larguras de vala por tabela, escavação por faixa
  de profundidade, escoramento automático, reaterro, pavimento, tubos e PVs;
  banco de custos editável e reutilizável (cole preços do Excel/SINAPI).
- **Topografia**: importa DXF com curvas de nível, ruas e pontos cotados; a cota
  de cada PV é interpolada automaticamente. Sem DXF, estima cotas pelo relevo de
  satélite (SRTM, apenas para estudo preliminar).
- **Exportação para CAD**: planta (UTM) e perfis em DXF.
- **Memorial descritivo e de cálculo** pronto para imprimir ou salvar em PDF.
- Projeto salvo automaticamente no navegador (IndexedDB) e em arquivo (`.esgoto.json`).

## Como usar

- **Traçar (T):** clique no mapa no ponto mais alto do coletor e vá clicando
  para jusante. Botão direito ou `Esc` encerra o coletor. Clicar num PV
  existente liga o coletor a ele (confluência). Clicar no último PV de um
  coletor continua o traçado.
- **Selecionar (S):** clique num PV ou trecho para editar; arraste PVs para movê-los.
  `Delete` apaga o elemento selecionado.
- Informe as **cotas do terreno** de todos os PVs (painel ou planilha Nós).
- Ajuste os **parâmetros de cálculo**; o indicador no canto superior direito
  mostra se há erros ou avisos.
- Use **Exemplo** para abrir uma rede pronta.

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm test         # testes do motor de cálculo
npm run build    # gera a versão de produção em dist/
```

O motor de cálculo fica em `src/engine/` (sem dependências de interface);
a interface em `src/app/`.
