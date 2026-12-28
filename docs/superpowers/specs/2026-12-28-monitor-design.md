# Monitor: documento do projeto

Data: 2026-12-28 · Status: aguardando aprovação

Itens marcados com **(proposta)** são escolhas feitas ao escrever este documento, ainda não discutidas.

## Intenção

Transformar um monitor automotivo de 10.1", ligado a um Raspberry Pi 4 Model B, em um auxiliar de mesa para o dia a dia. A primeira função é não deixar esquecer compromissos importantes. A Alexa é o controle por voz. O projeto também é uma peça de portfólio, em repositório público.

## Objetivos da primeira versão

1. Tela **calendário**: próximo compromisso em destaque com contagem regressiva, os seguintes em lista e o mês ao lado.
2. Evento adicionado por voz à agenda aparece no monitor sem intervenção.
3. Tela **relógio**, que serve também para provar a troca de telas.
4. Comandos por voz (Alexa) e pelo PC (HTTP): mostrar tela, descansar, acordar.
5. Modo demonstração, que roda em qualquer computador sem RPi, Alexa ou conta Google.
6. README em inglês com imagens, arquitetura e decisões.

## Fora da primeira versão

- Skill própria da Alexa, firmware para ESP32, relé ou tomada inteligente.
- Criar ou editar eventos pelo monitor: o RPi só lê a agenda.
- Acesso de fora da rede local.

## O que seria um fracasso

- O monitor acender sozinho durante o descanso. "Descansar" é absoluto, inclusive para eventos importantes.
- A tela mostrar dados velhos como se fossem atuais.
- Segredos ou compromissos reais no repositório.

## Abordagens consideradas

| Abordagem | Prós e contras | Decisão |
|---|---|---|
| Matter pela rede local (WiFi ou cabo) | Oficial, sem expor nada na internet; só comandos fixos | **Escolhida** |
| Skill própria | Frases livres; exige nuvem, hospedagem e ligação segura até o RPi | Possível no futuro |
| Emular Philips Hue | Local, mas não oficial e pode parar de funcionar | Descartada |

Repositório: um só, porque telas, servidor e comandos mudam juntos. Linguagem: TypeScript em tudo.

## Arquitetura

```
você → Alexa → Google Agenda ──(leitura)──┐
                                          ▼
você → Alexa ──Matter──┐          ┌──────────────┐    ┌────────────────────┐
PC ────────────HTTP────┼────────→ │ servidor RPi │ ─→ │ navegador em tela  │
                       ┘          │ estado único │    │ cheia (tela atual) │
                                  └──────┬───────┘    └────────────────────┘
                                         └─→ liga/desliga o monitor
```

```
monitor/
├── server/
│   ├── core/       estado e comandos
│   ├── http/       API, telas e atualizações ao vivo
│   ├── matter/     tomadas virtuais
│   ├── calendar/   fontes de eventos: Google e demonstração
│   └── display/    controle do monitor: real e simulado
├── screens/        uma pasta por tela
├── deploy/         serviço e instalação no RPi
├── docs/
└── .env.example
```

### Núcleo

Guarda a tela atual e se o monitor está descansando. Matter e HTTP só traduzem a entrada para um destes comandos:

| Comando | Efeito |
|---|---|
| `show(tela)` | Troca a tela e acende o monitor, se estiver descansando |
| `rest` | Desliga o monitor e lembra a tela atual |
| `wake` | Acende na última tela **(proposta)** |

O estado é salvo em disco. Se o RPi reiniciar durante o descanso, continua em descanso assim que o serviço sobe **(proposta)**. A imagem de inicialização do próprio RPi pode aparecer antes disso.

### Matter

- O RPi se apresenta como uma ponte (bridge) com uma tomada por comando: "Descansar", "Acordar" e uma por tela. Biblioteca: matter.js.
- As tomadas funcionam como botão: ao receber "ligar", executam o comando e voltam a "desligada". "Desligar" é ignorado, então "Alexa, desligar tudo" não afeta o monitor **(proposta)**.
- Cada tomada tem identificador estável, para que uma tela nova não exija parear tudo de novo.
- No app da Alexa, uma rotina liga cada frase à sua tomada. Se uma frase conflitar com um comando nativo, como "Alexa, calendário", usa-se outra, como "Alexa, mostrar calendário".

### Calendário

- A Alexa grava em uma agenda Google vinculada no app. O RPi lê a mesma agenda.
- Acesso por conta de serviço do Google, com a agenda compartilhada só para leitura. Evita login no RPi e renovação manual de token **(proposta)**.
- Consulta a cada 15 segundos, buscando só o que mudou **(proposta)**.
- Trata eventos de dia inteiro, recorrentes, cancelados e em andamento. Fuso definido na configuração.
- Sem conexão, mostra os últimos eventos salvos com um aviso visível, como "atualizado há 20 min".

### Telas

- Cada tela é uma página web em `screens/<id>/`, com um pequeno arquivo de descrição (id, nome e nome na Alexa). O servidor descobre as pastas ao iniciar e cria a tomada correspondente.
- As telas recebem mudanças ao vivo do servidor, sem recarregar.
- Projetadas para 1024×600, a confirmar no aparelho, e legíveis à distância de uma mesa.

```
┌───────────────────────────┬──────────────────┐
│ PRÓXIMO                   │  Dezembro        │
│ Dentista                  │  D S T Q Q S S   │
│ hoje 15:00 · em 42 min    │  ...  [28] 29 30 │
├───────────────────────────┤                  │
│ amanhã  09:00  Reunião    │                  │
│ qui     --     Pagar luz  │                  │
└───────────────────────────┴──────────────────┘
```

### Monitor

O Yieqin mostra uma tela azul de "sem sinal" quando o vídeo é cortado e não aceita comandos pelo HDMI (ver `docs/hardware-validation.md`). Por isso, no descanso o sinal continua ativo e a página fica toda preta; a luz de fundo permanece acesa. O núcleo mantém um ponto de extensão para, no futuro, cortar a energia com relé ou tomada inteligente. O sistema não pode apagar a tela sozinho.

### Segurança e privacidade

- Pedidos vindos de outro aparelho da rede exigem um token, inclusive para ver as telas **(proposta)**.
- Fora do git: `.env`, chave do Google, dados do pareamento Matter, cache de eventos e logs.
- Logs não registram títulos de eventos.
- Imagens públicas usam só o modo demonstração.

## Falhas

| Falha | Comportamento |
|---|---|
| Google fora do ar | Últimos eventos salvos, com aviso de idade |
| Matter não inicia | Telas e HTTP seguem funcionando; erro no log |
| Tela inexistente | Comando recusado; a tela atual permanece |
| Servidor cai | Reinício automático; a tela reconecta sozinha |

## Testes

- Automáticos: comandos e estado, regras do calendário (fusos, dia inteiro, recorrência, contagem), API e token, com relógio e serviços simulados.
- Manuais no RPi: pareamento, rotinas, desligamento do monitor e reinício. Ficam em uma lista em `docs/`.

## Ordem de construção

1. **Validar as incógnitas**, com testes descartáveis: resolução do monitor; se ele apaga sem sinal; se a Alexa grava no Google Agenda em português; se a Echo pareia com tomadas virtuais no RPi e se elas funcionam como botão.
2. Núcleo, HTTP, relógio e modo demonstração, tudo no PC.
3. Tela do calendário com dados fictícios, depois Google Agenda.
4. Instalação no RPi e controle do monitor.
5. Matter e rotinas da Alexa.
6. README final com imagens.

Se uma validação falhar, a parte afetada deste documento é revista antes de continuar.

## Critérios de aceite

- Evento criado por voz aparece no monitor em até 30 segundos depois de chegar ao Google Agenda.
- Comando de tela tem efeito em até 2 segundos depois de chegar ao RPi.
- Em descanso, nada acende o monitor além de `wake` ou `show`.
- Quem clona o repositório roda a demonstração só com o Node.js, seguindo o README.

## A cargo de quem constrói

Bibliotecas de interface e de testes, detalhes visuais, formato dos arquivos de descrição e mecanismo de atualização ao vivo.
