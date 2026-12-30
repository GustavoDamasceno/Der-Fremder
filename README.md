# <img src="public/apple-touch-icon.png" width="40" height="40" alt=""> DER FREMDER

Aventura 3D no navegador (Vite + TypeScript + Three.js) ambientada num **shtetl** judeu. Você é um *fremder* (estranho) e precisa aprender **iídiche** conversando com os moradores. Cada resposta certa baixa a desconfiança; cada erro a aumenta.

Além da campanha em cinco capítulos, o jogo tem uma **escola com minigames**, uma **sinagoga** visitável, um **cavalo montável** e uma **biblioteca multiplayer** com voz por proximidade e o minigame *Chão que Cai*. O cenário é gerado por código, com materiais PBR, ciclo de dia e noite e personagens animados com roupas simuladas.

## Sumário

- [Como rodar](#como-rodar)
- [Controles](#controles)
- [Mecânicas](#mecânicas)
- [Campanha](#campanha)
- [O shtetl](#o-shtetl)
- [Escola e minigames](#escola-e-minigames)
- [Multiplayer](#multiplayer)
- [Personagens](#personagens)
- [Arquitetura](#arquitetura)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Mundo e renderização](#mundo-e-renderização)
- [Personagens 3D](#personagens-3d)
- [Interface, entrada e áudio](#interface-entrada-e-áudio)
- [Como estender o jogo](#como-estender-o-jogo)

---

## Como rodar

Requer Node.js e um navegador com WebGL.

```bash
npm install
npm run dev
```

Abra o endereço mostrado pelo Vite, normalmente `http://localhost:5173`.

| Script | Uso |
|--------|-----|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Checagem de tipos e build de produção em `dist/` (`tsc && vite build`) |
| `npm run preview` | Serve o build de produção localmente |

O projeto não usa variáveis de ambiente nem servidor próprio. O `dist/` é estático e pode ser publicado em qualquer hospedagem, como a Vercel. O microfone só funciona em `localhost` ou HTTPS.

---

## Controles

| Teclado | Controle Xbox | Ação |
|---------|---------------|------|
| WASD / setas | Stick esquerdo / D-pad | Andar |
| Shift | LB / RB | Correr ou galopar |
| E | A | Falar, interagir, entrar, sair, montar e desmontar |
| Tab | Back (View) | Abrir ou fechar o glossário |
| C | Y | Trocar a câmera |
| M | — | Ligar ou desligar o som |
| Enter | A / Menu | Avançar diálogos e telas |
| Setas | D-pad / stick, ou o joystick na tela | Destacar uma opção de diálogo |
| A–D ou 1–4 | A / B / X / Y | Escolher uma resposta no diálogo |
| ← → / A D, 1–4, Enter | D-pad / stick e A (só na escola) | Jogar os minigames |
| Esc | B | Fechar o glossário ou sair de um minigame |

### Câmera

| Modo | Descrição |
|------|-----------|
| **Padrão** | Ângulo 3/4 fixo, acompanhando o personagem |
| **Próxima** | Mesma direção, mais perto. Sobe quando há um prédio entre a câmera e o personagem |
| **Isométrica** | Visão diagonal e alta, com campo de visão estreito. Nos interiores fica perto do teto |
| **Primeira pessoa** | Visão pelos olhos. O corpo fica oculto e os braços só aparecem enquanto o personagem anda, no balanço do passo. A cavalo, a câmera sobe com o cavaleiro |

Nas câmeras externas o movimento é relativo à câmera. Na primeira pessoa, **W** e **S** andam para frente e para trás, e **A** e **D** viram o olhar. Nos interiores, a posição da câmera é limitada para não atravessar as paredes.

### Celular

Toque em **Jogar no celular** na tela inicial. O jogo entra em tela cheia e tenta travar a tela deitada. Se o navegador não permitir a trava e o celular estiver em pé, uma tela pede para virar o aparelho antes de continuar.

- **Joystick** à esquerda para andar. No diálogo, ele destaca a resposta.
- **E** para interagir, **OK** para confirmar a resposta e **☰** para o glossário.
- **Botão de status** no canto superior esquerdo. Ele abre um painel com desconfiança, saber, controles, som e câmera. Toque fora do painel para fechá-lo.
- **Botão !** no canto superior direito. Ele mostra o objetivo e as dicas do momento, sem ocupar o meio da tela. Toque de novo, ou fora do painel, para fechá-lo.

---

## Mecânicas

| Atributo | Início | Como funciona |
|----------|--------|---------------|
| **Desconfiança** | 75% | Cai com acertos e sobe com erros. Em 100% o jogo acaba |
| **Reputação** | 10 | Muda com as escolhas. Não aparece no HUD, mas conta para o final |
| **Saber** | 0% | Sobe 8 pontos por palavra nova no glossário, até 100% |

- **Glossário:** começa com *gut*, *a gutn tog* e *vos makhstu?* e cresce com conversas e minigames.
- **Diálogos da história:** avançam os capítulos.
- **Diálogos laterais:** moradores secundários ensinam vocabulário em qualquer capítulo, sem travar a trama.
- **Progresso:** fica só na memória. Recarregar a página reinicia a campanha.

---

## Campanha

Todo capítulo termina com a volta à hospedaria.

1. **Der Fremder:** fale com Rivke e consiga abrigo.
2. **A Gast:** fale com Yankev na padaria e com Tsipe sobre família.
3. **Undzer Shtetl:** ajude Tsipe e encontre Reb Shloyme no poço.
4. **Di Geheimnis:** examine a fotografia perto do poço, mostre a Rivke e depois a Shloyme.
5. **Der Emes:** ouça a verdade de Shloyme e escolha entre ficar e partir.

### Finais

| Final | Condição |
|-------|----------|
| *Du bist a fremder* (game over) | Desconfiança em 100% |
| *Er iz a gast* | Escolher partir, ou ficar sem cumprir as condições abaixo |
| *Er iz fun do* | Ficar, com reputação ≥ 30 e desconfiança ≤ 40 |
| *Mir hobn gevist* (secreto) | Ficar, com desconfiança ≤ 20, reputação ≥ 50, saber ≥ 56 e tendo conhecido os quatro personagens principais |

---

## O shtetl

A área jogável vai de −64 a +64 nos eixos X e Z. No código, +Z é chamado de norte e +X de leste.

### Ao ar livre

- **Praça central:** menorá, ruas de paralelepípedos, calçadas e lampiões.
- **Hospedaria:** onde fica Rivke e ponto de retorno entre capítulos. A interação acontece na porta.
- **Padaria** de Yankev e **casa** de Tsipe.
- **Poço:** Reb Shloyme a partir do capítulo 3 e a fotografia no capítulo 4.
- **Mercado (norte):** barracas, comerciantes e serviços do shtetl.
- **Avenida norte:** carroças em movimento com cocheiro e passageiros.
- **Celeiro e pasto (leste):** cavalos decorativos e um cavalo montável.
- **Lago (sul):** margem natural e vacas pastando em volta.

### Interiores

| Local | Onde | Tamanho | Conteúdo |
|-------|------|---------|----------|
| **Sinagoga (*shul*)** | Sudoeste da praça | 14 × 14 | Aron HaKodesh, bimá, bancos, sefarim e um miniã de 10 pessoas |
| **Escola (*kheyder*)** | Oeste | 20 × 18 | Lousa, carteiras, alunos e Reb Leyzer |
| **Biblioteca** | Sudeste, além do pasto | 32 × 28 | Salão multiplayer, sem NPCs |

Use **E** na porta para entrar e na saída para voltar.

### Cavalo

Pressione **E** perto do cavalo montável, use **Shift** para galopar e **E** de novo para descer. É preciso desmontar para entrar em prédios.

---

## Escola e minigames

Fale com **Reb Leyzer** dentro da escola. Do lado de fora, **Itsik** e **Golde** fazem quizzes de números e verbos em forma de diálogo.

| Tópico | Jogo | Vocabulário |
|--------|------|-------------|
| Pronomes | **Chão que Cai!** | *ikh, du, er, zi, mir, ir, zey, es* |
| Verbos | **Portas da Resposta!** | *zayn, hobn, geyn, kumen, redn, esn, trinken, shlofn, lernen, helfen* |
| Números | **Corrida a Cavalo!** | *eyns* a *tsen* (1–10) |

| Nível | Rodadas | Opções | Tempo |
|-------|---------|--------|-------|
| Fácil | 5 | 2 | 5,2 s |
| Médio | 6 | 3 | 3,6 s |
| Difícil | 8 | 4 | 2,4 s |

As perguntas alternam entre iídiche → português e português → iídiche. Os acertos entram no glossário.

---

## Multiplayer

O multiplayer acontece apenas dentro da biblioteca. A conexão é **ponto a ponto (WebRTC)** usando [Trystero](https://github.com/dmotz/trystero), que encontra os outros jogadores por relays públicos Nostr. Não há servidor de jogo.

### Como jogar

1. Vá até a biblioteca e pressione **E**.
2. Informe um **nome** (até 20 caracteres) e um **código de sala** (2 a 16 caracteres: letras, números, `_` e `-`).
3. Outras pessoas entram com o mesmo código. Para testar sozinho, use duas abas.
4. Clique no ícone de microfone sobre o seu personagem para falar.
5. Use o botão **Chão que Cai** no topo para abrir o lobby.

Cada sala aceita até **10 jogadores**. A música fica pausada enquanto você está lá dentro.

### Componentes

| Arquivo | Responsabilidade |
|---------|------------------|
| `src/net/LibraryRoom.ts` | Conexão, presença, voz e lógica do anfitrião da partida |
| `src/net/LibraryPresence.ts` | Avatares remotos, interpolação e etiquetas com nome e microfone |
| `src/net/libraryColors.ts` | Paleta de 12 cores de casaco e normalização do código da sala |
| `src/net/coopTypes.ts` | Formato do estado da partida e constantes de tempo |
| `src/ui/CoopFallGame.ts` | Telas de lobby, partida e resultado |
| `src/app/GameApp.ts` | Liga a sala ao mundo e publica a posição local |

### Canais de rede

A sala usa o `appId` `der-fremder.library`.

| Canal | Tipo no Trystero | Conteúdo |
|-------|------------------|----------|
| `presence` | Estado por usuário (`makeUserState`) | `name`, `coat`, `x`, `z`, `facing`, `micOn`, `moving`, `inGame` |
| `coopFall` | Estado compartilhado (`makeState`) | `CoopMatchSnapshot` ou `null` |
| `coopAnswer` | Mensagem (`makeAction`) | `{ roundIndex, roundSeq, choice }` |
| Voz | Stream de mídia (`addStream`) | Áudio do microfone |

### Entrada e presença

1. `LibraryRoom.join()` valida os dados, destrava o áudio e entra na sala.
2. Registra os canais e espera 400 ms para receber a presença de quem já está lá.
3. Sorteia uma cor de casaco livre e publica a presença inicial.
4. `GameApp` recria o personagem com essa cor e troca para o interior da biblioteca.
5. A cada 80 ms, a posição, a direção e o movimento são publicados.
6. `LibraryPresence` suaviza o movimento dos avatares remotos e desenha as etiquetas com `CSS2DRenderer`.

Ao sair, `leave()` encerra a participação na partida, para o microfone, remove os elementos de áudio e deixa a sala.

### Voz

- O microfone é pedido só quando ativado, com cancelamento de eco, supressão de ruído e ganho automático. Desativar apenas silencia a faixa.
- Quem já está com o microfone ligado reenvia o stream para cada pessoa que entra.
- Cada voz remota toca num elemento `<audio>`. Um clone do stream alimenta um analisador que anima o indicador de fala e o avatar.
- Se o navegador bloquear a reprodução, o jogo tenta de novo no próximo clique ou tecla.

| Situação | Volume |
|----------|--------|
| Os dois andando pela biblioteca | Cheio até 10 unidades, caindo até zero em 36 (`VOICE_NEAR`, `VOICE_FAR`) |
| Os dois no lobby ou na partida | Cheio, sem depender da distância |
| Um no jogo e outro fora | Mudo |

### Chão que Cai multiplayer

É um modo de eliminação. Quem abre o lobby vira o **anfitrião** (★) e é o único que pode começar. Não dá para entrar numa partida em andamento.

```mermaid
stateDiagram-v2
    [*] --> lobby
    lobby --> playing: anfitrião inicia
    playing --> resolving: tempo esgotado
    resolving --> playing: após 1,1 s, se a partida continua
    resolving --> results: fim da partida
    results --> lobby: alguém abre um novo lobby
```

1. Em `startCoopMatch()`, o anfitrião gera 40 perguntas e publica todas no estado compartilhado, junto com o prazo (`deadline`).
2. Os jogadores escolhem um piso com ← →, A/D, 1–4, Enter ou clique, e podem trocar até o fim do tempo.
3. O anfitrião valida cada resposta (rodada, sequência, jogador vivo e índice) e a grava em `answers`.
4. No fim do prazo, quem acertou ganha um ponto e quem errou ou não escolheu é eliminado. Eliminados continuam assistindo.
5. Na tela de resultado, o vocabulário das rodadas jogadas entra no glossário.

| Caso | Desfecho |
|------|----------|
| 2 ou mais jogadores | Vence o último que sobrar. Se todos caírem juntos, ninguém vence |
| Perguntas esgotadas com vários sobreviventes | Vence o de maior pontuação; no empate, o primeiro da lista |
| 1 jogador (treino) | Segue até cair ou acabarem as perguntas, sem vencedor |

| Perguntas | Tempo | Opções |
|-----------|-------|--------|
| 1–10 | 10 s | 3 |
| 11–20 | 8 s | 3 |
| 21–30 | 6 s | 4 |
| 31–40 | 4 s | 4 |

### Limitações atuais

- Se o anfitrião sair da partida, ela é encerrada para todos. Não há troca de anfitrião.
- Não há servidor TURN configurado, então redes muito restritivas podem impedir a conexão.
- O modelo confia nos clientes: as respostas certas vão no estado compartilhado e o isolamento de voz é aplicado por quem ouve.
- O minigame multiplayer não tem suporte a controle de videogame.

---

## Personagens

### História (principais)

| Personagem | Onde | Papel |
|------------|------|--------|
| **Rivke** | Hospedaria | Dona da hospedaria; porta de entrada e retorno dos capítulos |
| **Yankev** | Padaria | Padeiro; pão, trabalho e vida do shtetl |
| **Tsipe** | Casa leste | Jovem; família, amizade e pedidos de ajuda |
| **Reb Shloyme** | Poço (cap. 3+) | Ancião; segredos, verdade e o desfecho |

### Escola

| Personagem | Onde | Papel |
|------------|------|--------|
| **Reb Leyzer** | Interior da escola | Melamed; abre os minigames de prática |
| **Itsik** | Perto da escola (fora) | Quiz de números em diálogo |
| **Golde** | Perto da escola (fora) | Quiz de verbos em diálogo |

### Sinagoga (miniã — 10)

| Personagem | Papel / vocabulário |
|------------|---------------------|
| **Hazan Hersh** | Cantor na bimá — *shul*, *tallis* |
| **Reb Yankl** | Rabino com o sefer — *sefer toyre*, *heylik* |
| **Yosl** | Baal habayis no banco — *davenen* |
| **Avrom** | No banco — *toyre*, *aron* |
| **Meyer** | No banco — *minyan* |
| **Khayim** | No banco — *bime* |
| **Shmuel** | Em pé junto à bimá — *omeyn* |
| **Velvl** | Em pé junto à bimá — *siddur* |
| **Berish** | Em pé perto da entrada — *brokhe* |
| **Dovid** | Em pé no fundo — *shabes* |

### Rua e praça (ambulantes)

| Personagem | Vocabulário |
|------------|-------------|
| **Mendl** | *vaser*, *a dank*, *a gutn tog* |
| **Khaye** | cumprimentos (*shalom aleykhem*, *a gutn tog*) |
| **Berl** | *yo* / *neyn*, *vi heystu?* |
| **Sora** | *mame* / *tate*, *esn* / *trinken* |
| **Leib** | *gut* / *shlekht*, *hoyz* |
| **Dina** | *gelt*, *zayt azoy gut* |

### Norte / mercado

| Personagem | Papel / vocabulário |
|------------|---------------------|
| **Itsik der Soykher** | Comerciante — *mark*, *koyfn* (não confundir com o Itsik da escola) |
| **Rokhel** | Barraca de frutas — *frukht* |
| **Dr. Moyshe** | Feldsher — *shpitol* |
| **Reb Aron** | Melamed no mercado — *kheyder* |
| **Hershl der Shnayder** | Alfaiate — *shnayder* |
| **Freyde** | Cumprimento — *a gutn morgn* |
| **Motl** | Ajuda / comida — *helf*, *kishke* |

---

## Arquitetura

```mermaid
flowchart TD
    main[main.ts] --> app[GameApp]
    app --> input[Entrada]
    app --> player[FixedCameraPlayer]
    app --> world[ShtetlWorld]
    app --> ui[UiController]
    app --> render[SceneRenderer]
    app --> net[LibraryRoom / LibraryPresence]
    ui --> engine[DialogueEngine]
    ui --> flow[chapterFlow]
    ui --> games[Minigames]
    engine --> state[GameState]
    flow --> data[data/dialogue]
    world --> city[Cidade, lago, grama]
    world --> light[Dia e noite, luzes]
    world --> chars[characters]
```

A cada quadro, `GameApp.frame()` lê controle e toque, move o jogador, atualiza grama, moradores e cavalo, anima o personagem, trata a interação, sincroniza o multiplayer, avança o relógio e renderiza a cena e as etiquetas. `UiController` avisa o `GameApp` por callbacks.

---

## Estrutura de pastas

```text
├── index.html                  Página base, canvas e ícones
├── vite.config.ts              Libera gamepad e WebHID no servidor local
├── public/
│   ├── favicon.svg             Ícone da aba
│   ├── favicon-32.png          Ícone alternativo em PNG
│   └── apple-touch-icon.png    Ícone para a tela inicial do iOS
└── src/
    ├── main.ts                 Espera as fontes e inicia o jogo
    ├── style.css               Estilos de toda a interface
    ├── app/GameApp.ts          Loop principal e fluxo entre cenas
    ├── state/GameState.ts      Atributos, flags, glossário e finais
    ├── systems/DialogueEngine.ts   Executa diálogos e aplica efeitos
    ├── content/chapterFlow.ts  Escolhe o diálogo de cada NPC e os textos dos capítulos
    ├── data/
    │   ├── dialogue/           chapter1–5.ts e villagers.ts (diálogos laterais)
    │   └── practice.ts         Vocabulário e geração de rodadas dos minigames
    ├── ui/
    │   ├── UiController.ts     Telas, HUD, diálogos, glossário e painel da biblioteca
    │   ├── PracticeMinigame.ts Minigames da escola
    │   └── CoopFallGame.ts     Minigame multiplayer
    ├── net/                    Multiplayer (ver acima)
    ├── input/                  Controle, WebHID e toque
    ├── audio/                  Música e passos
    └── world/
        ├── ShtetlWorld.ts          Montagem do mundo, interiores, NPCs e colisões
        ├── FixedCameraPlayer.ts    Movimento e modos de câmera
        ├── FirstPersonArms.ts      Braços visíveis na câmera em primeira pessoa
        ├── cityScape.ts            Ruas, calçadas, quarteirões, lampiões e árvores
        ├── proceduralBuildings.ts  Gerador de prédios
        ├── InstancedBatch.ts       Desenho instanciado e sorteio com semente
        ├── horseCarts.ts           Carroças paradas e em movimento
        ├── cobblestone.ts          Textura e piso de paralelepípedos
        ├── DynamicGrass.ts         Chão e grama animada
        ├── lake.ts                 Lago
        ├── pbr.ts                  Materiais PBR procedurais
        ├── lighting.ts             Céu, iluminação ambiente e pós-processamento
        ├── dayNight.ts             Relógio e estado de iluminação
        ├── nightLights.ts          Luzes artificiais noturnas
        └── characters/             Personagens 3D
```

Alguns arquivos herdados de versões anteriores não são usados pelo jogo: `src/data/map/plaza.ts`, `src/data/vocab.ts`, `src/assets/`, `public/audio/` e `public/icons.svg`.

---

## Mundo e renderização

Todo o cenário é gerado em código, sem modelos ou texturas externos.

### Cenas e colisão

`ShtetlWorld` mantém o exterior e os três interiores em grupos separados na mesma cena. Ao trocar de cena, só o grupo atual fica visível e as listas de colisores e interações são substituídas. As colisões usam caixas alinhadas aos eixos e círculos, além de NPCs e animais.

Os moradores de rua seguem rotas de patrulha e desviam quando encontram obstáculos. Os parados acompanham o jogador com o olhar.

### Cidade procedural

- `CityScape` usa uma semente fixa, então o mapa é sempre o mesmo. As ruas ficam em `ROADS` e as áreas protegidas em `RESERVED`.
- `buildProceduralBuilding()` monta prédios em oito estilos. `rollBuilding()` evita vizinhos parecidos.
- `InstancedBatch` acumula peças primitivas e desenha cada formato com um único `InstancedMesh`, com cor por instância.
- O lado +Z das ruas leste–oeste fica sem árvores para não bloquear a câmera.
- `CartTraffic` move 10 carroças pela avenida norte. Há também 4 carroças estacionadas nas ruas.

### Materiais e iluminação

- `pbr.ts` define mais de 30 superfícies (tecidos, madeira, pedra, reboco, metal, vidro etc.) com relevo e rugosidade gerados no shader. `bakeSurfaces()` converte as peças marcadas em materiais finais.
- `EnvironmentLighting` gera um mapa de ambiente para cada cenário.
- `SceneRenderer` aplica oclusão de ambiente (GTAO) em meia resolução, bloom e tone mapping ACES.
- As sombras do sol cobrem uma área que acompanha o jogador.

### Dia e noite

`DayNightCycle` começa às 10h e tem duração base de 12 minutos (`cycleSeconds`); a madrugada passa mais rápido. Cores e intensidades são interpoladas entre quadros-chave.

| Período | Horário |
|---------|---------|
| Amanhecer | 4h30 – 8h |
| Dia | 8h – 16h30 |
| Entardecer | 16h30 – 20h30 |
| Noite | 20h30 – 4h30 |

O céu (`SkyDome`) tem sol, lua, estrelas e nuvens. `NightLights` acende janelas, lampiões, chamas e letreiros ao anoitecer. As luzes locais são calculadas no shader, e uma única luz real projeta sombras a partir do lampião mais próximo. Nos interiores, a luz natural diminui e as lâmpadas ganham destaque.

### Natureza

- **Grama:** ondas de vento, reação à passagem do jogador e partículas ao correr.
- **Lago:** margem irregular, profundidade gradual, ondas, reflexo do céu e vegetação esparsa.

---

## Personagens 3D

| Arquivo em `src/world/characters/` | Função |
|------------------------------------|--------|
| `cast.ts` | Aparência, roupas, acessórios e comportamento de cada personagem |
| `skeleton.ts` | Medidas do corpo e esqueleto |
| `skinBuilder.ts` | Gera uma malha única com pesos por osso |
| `body.ts` | Monta corpo, roupas, chapéus e objetos |
| `poses.ts` | 35 poses e animações procedurais, com cinemática inversa dos braços |
| `CharacterRig.ts` | Instancia o personagem (`makePerson`) e faz transições entre poses |
| `acting.ts` | Converte falas e reações dos diálogos em poses |
| `cloth.ts` | Simulação de tecidos soltos, com vento e colisão |
| `fittedCloth.ts` | Movimento secundário das roupas justas |

Há nove tipos de tecido, cada um com peso, rigidez e elasticidade próprios. A simulação só roda perto do jogador (`CLOTH_RANGE`).

---

## Interface, entrada e áudio

- **Interface:** HTML e CSS sobre o canvas, com a fonte *Press Start 2P*. `UiMode` define a tela ativa. No modo celular ou em telas de até 700 px, o HUD vira um painel recolhível e o objetivo fica no botão !.
- **Controle:** `GamepadInput` usa a Gamepad API. `XboxHidBridge` é uma alternativa via WebHID, mas a interface atual não a aciona.
- **Toque:** `TouchControls` cuida do joystick e dos botões virtuais.
- **Música:** `SoundManager` toca `src/audio/bgm.mp3` no shtetl e `src/audio/shul.mp3` na sinagoga.
- **Passos:** `Footsteps` sintetiza passos e cascos com Web Audio.

Dados salvos no `localStorage`:

| Chave | Conteúdo |
|-------|----------|
| `der-fremder-sound-on` | Som ligado ou desligado |
| `df-library-name` | Último nome usado na biblioteca |
| `df-library-code` | Último código de sala |

---

## Como estender o jogo

**Adicionar um morador**

1. Crie o visual em `CAST` (`src/world/characters/cast.ts`).
2. Escreva o diálogo em `src/data/dialogue/villagers.ts`.
3. Registre o id em `NpcId` e `SIDE_DIALOGUES` (`src/content/chapterFlow.ts`).
4. Posicione o NPC em `buildNpcs()` (`src/world/ShtetlWorld.ts`).

**Escrever um diálogo**

Um `DialogueTree` tem um `startId` e um mapa de turnos. Os tipos são `narration`, `recognition`, `response` e `choice`. Cada opção pode alterar desconfiança e reputação, ensinar palavras (`learn`), marcar flags (`setFlags`) ou abrir um minigame (`openPractice`).

```ts
q1: {
  id: 'q1',
  kind: 'recognition',
  speaker: 'Rivke',
  yiddish: 'Vos makhstu?',
  prompt: 'O que significa?',
  options: [
    {
      text: 'Como você está?',
      correct: true,
      reaction: 'Ela sorri.',
      suspicionDelta: -5,
      learn: [{ yiddish: 'vos makhstu?', portuguese: 'como você está?' }],
    },
  ],
}
```

**Outros ajustes comuns**

| O que mudar | Onde |
|-------------|------|
| Vocabulário e dificuldade dos minigames | `src/data/practice.ts` |
| Ritmo e tamanho da partida multiplayer | `src/net/coopTypes.ts` |
| Limite de jogadores e alcance da voz | `src/net/LibraryRoom.ts` |
| Duração do dia | `cycleSeconds` em `src/world/dayNight.ts` |
| Câmeras e velocidade do jogador | `src/world/FixedCameraPlayer.ts` |
| Músicas | `src/audio/bgm.mp3` e `src/audio/shul.mp3` |
