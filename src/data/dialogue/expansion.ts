import type { DialogueOption, DialogueTree, DialogueTurn } from './chapter1';

type Q = {
  id: string;
  speaker: string;
  yiddish: string;
  portuguese: string;
  prompt: string;
  next?: string;
  options: DialogueOption[];
};

function turn(q: Q): DialogueTurn {
  return {
    id: q.id,
    kind: 'recognition',
    speaker: q.speaker,
    yiddish: q.yiddish,
    portuguese: q.portuguese,
    prompt: q.prompt,
    next: q.next,
    options: q.options,
  };
}

function tree(id: string, title: string, turns: Q[]): DialogueTree {
  const rec: Record<string, DialogueTurn> = {};
  for (const q of turns) rec[q.id] = turn(q);
  return { id, encounterTitle: title, startId: turns[0]!.id, turns: rec };
}

function ok(text: string, reaction: string, learn?: { yiddish: string; portuguese: string }): DialogueOption {
  return { text, correct: true, reaction, suspicionDelta: -1, learn: learn ? [learn] : undefined };
}
function no(text: string, reaction: string): DialogueOption {
  return { text, correct: false, reaction, suspicionDelta: 8 };
}

export const yanklChat = tree('yankl-side', 'Yankl quer falar com você!', [
  {
    id: 'q1', speaker: 'Yankl', yiddish: 'Di felder zaynen grin.',
    portuguese: 'Ele aponta a plantação ao lado da estrada do norte.',
    prompt: 'Qual é a cor predominante desta plantação?', next: 'q2',
    options: [ok('Verde', '“Yo. Grin vi di felder.”', { yiddish: 'grin', portuguese: 'verde' }), no('Azul', '“Bloy iz der himl… dos feld iz grin.”'), no('Vermelho', '“Royt? Neyn.”'), no('Amarelo', '“Gel kumt shpeter, in der zun.”')],
  },
  {
    id: 'q2', speaker: 'Yankl', yiddish: 'Tsi kenstu tseyln?',
    portuguese: 'Ele conta as leiras com o dedo, sem pressa.',
    prompt: 'Qual número vem depois do 5?', next: 'q3',
    options: [ok('6', '“Zeks. Gut getseylt.”', { yiddish: 'zeks', portuguese: 'seis (6)' }), no('4', '“Fir kumt far finf.”'), no('5', '“Dos iz finf aleyn.”'), no('8', '“Akht iz vayter.”')],
  },
  {
    id: 'q3', speaker: 'Yankl', yiddish: 'Di zun makht dem korn gel.',
    portuguese: 'Ele sorri e volta o olhar para o campo.',
    prompt: 'Qual destas cores combina com o trigo maduro?',
    options: [ok('Amarelo', '“Gel. Vi gold in feld.”', { yiddish: 'gel', portuguese: 'amarelo' }), no('Roxo', '“Neyn, nisht lila.”'), no('Preto', '“Shvarts iz di erd bay nakht.”'), no('Cinza', '“Gro iz der veg nokh a regn.”')],
  },
]);

export const hindeChat = tree('hinde-side', 'Hinde quer falar com você!', [
  {
    id: 'q1', speaker: 'Hinde', yiddish: 'Di ki shteyen inem tsam.',
    portuguese: 'Ela segura o jarro e olha o cercado das vacas a oeste da trilha.',
    prompt: 'Quantas vacas estão neste cercado?', next: 'q2',
    options: [ok('5', '“Finf ki. Ikh ken yede eyne.”', { yiddish: 'finf', portuguese: 'cinco (5)' }), no('2', '“Tsvey? Kuk nokh a mol.”'), no('8', '“Akht iz tsu fil.”'), no('3', '“Dray iz veyniker.”')],
  },
  {
    id: 'q2', speaker: 'Hinde', yiddish: 'Dos fel iz broyn.',
    portuguese: 'Ela acaricia o ar, como se já estivesse junto do rebanho.',
    prompt: 'Qual é a cor mais comum do pelo destas vacas?', next: 'q3',
    options: [ok('Marrom', '“Broyn. Vi di erd nokhn regn.”', { yiddish: 'broyn', portuguese: 'marrom' }), no('Azul', '“Bloy? Neyn.”'), no('Rosa', '“Dos iz nisht a kvalia.”'), no('Verde', '“Grin iz dos groz.”')],
  },
  {
    id: 'q3', speaker: 'Hinde', yiddish: 'Groz iz grin.',
    portuguese: 'Ela aponta o pasto com um gesto calmo.',
    prompt: 'Qual objeto possui a mesma cor da grama?',
    options: [ok('As folhas da plantação', '“Yo. Grin iz grin.”'), no('O jarro de barro', '“Der krug iz broyn.”'), no('O céu', '“Der himl iz bloy.”'), no('A cerca clara', '“Dos holts iz broyn.”')],
  },
]);

export const notehChat = tree('noteh-side', 'Noteh quer falar com você!', [
  {
    id: 'q1', speaker: 'Noteh', yiddish: 'Di ferd loyfn dort.',
    portuguese: 'Ele aponta o cercado dos cavalos a leste da trilha.',
    prompt: 'Quantos cavalos aparecem nesta área?', next: 'q2',
    options: [ok('4', '“Fir ferd. Ikh hit zey.”', { yiddish: 'fir', portuguese: 'quatro (4)' }), no('1', '“Eyns iz tsu veynik.”'), no('7', '“Zibn? Neyn.”'), no('9', '“Nayn iz tsu fil.”')],
  },
  {
    id: 'q2', speaker: 'Noteh', yiddish: 'Der ferd iz broyn.',
    portuguese: 'Ele observa um cavalo escuro junto à cerca.',
    prompt: 'Qual é a cor do cavalo?', next: 'q3',
    options: [ok('Marrom', '“Broyn, yo. A shtarker ferd.”'), no('Branco puro', '“Vays? Nisht der do.”'), no('Verde', '“A ferd iz nisht grin.”'), no('Amarelo', '“Gel iz di zun.”')],
  },
  {
    id: 'q3', speaker: 'Noteh', yiddish: 'Finf kumt nokh fir.',
    portuguese: 'Ele espera, com as mãos na cintura.',
    prompt: 'Qual número vem depois do 4?',
    options: [ok('5', '“Finf. Du kenst tseyln.”'), no('3', '“Dray kumt frier.”'), no('6', '“Zeks kumt nokh finf.”'), no('2', '“Tsvey iz tsu kleyn.”')],
  },
]);

export const pesheChat = tree('peshe-side', 'Peshe quer falar com você!', [
  {
    id: 'q1', speaker: 'Peshe', yiddish: 'Ikh gey tsvishn di shtetlekh.',
    portuguese: 'A viajante ajeita a bolsa e olha a trilha de terra.',
    prompt: 'Qual é a cor do céu durante o dia?', next: 'q2',
    options: [ok('Azul', '“Bloy. Ven di zun shaynt.”', { yiddish: 'bloy', portuguese: 'azul' }), no('Verde', '“Grin iz dos groz.”'), no('Marrom', '“Broyn iz der veg.”'), no('Preto', '“Shvarts iz di nakht.”')],
  },
  {
    id: 'q2', speaker: 'Peshe', yiddish: 'Der veg iz broyn.',
    portuguese: 'Ela bate a bota na terra batida.',
    prompt: 'De que cor é esta estrada de terra?', next: 'q3',
    options: [ok('Marrom', '“Broyn, vi ale feldvegn.”'), no('Azul', '“Bloy iz der himl.”'), no('Branco', '“Vays iz der shney… ober nisht itst.”'), no('Vermelho', '“Royt? Neyn.”')],
  },
  {
    id: 'q3', speaker: 'Peshe', yiddish: 'Akht… un vos kumt far dem?',
    portuguese: 'Ela sorri, curiosa para ver se você acompanha a conversa.',
    prompt: 'Qual número vem antes do 8?',
    options: [ok('7', '“Zibn. Rikhtik.”', { yiddish: 'zibn', portuguese: 'sete (7)' }), no('9', '“Nayn kumt nokh.”'), no('6', '“Zeks kumt far zibn.”'), no('10', '“Tsen iz vayter.”')],
  },
]);

export const fayvlChat = tree('fayvl-side', 'Fayvl quer falar com você!', [
  {
    id: 'q1', speaker: 'Fayvl', yiddish: 'Kuk! A gele zun!',
    portuguese: 'O menino aponta o alto, animado, no meio da segunda vila.',
    prompt: 'Qual objeto é amarelo?', next: 'q2',
    options: [ok('O sol / a luz dourada', '“Gel! Ikh hob gezen!”', { yiddish: 'gel', portuguese: 'amarelo' }), no('A grama', '“Groz iz grin.”'), no('A terra', '“Di erd iz broyn.”'), no('O poço', '“Der brunem iz gro.”')],
  },
  {
    id: 'q2', speaker: 'Fayvl', yiddish: 'Eyns, tsvey, dray!',
    portuguese: 'Ele pula de um pé para o outro, esperando a resposta.',
    prompt: 'Qual destas opções representa o número 3?', next: 'q3',
    options: [ok('Dray', '“Dray! Du redst shoyn!”', { yiddish: 'dray', portuguese: 'três (3)' }), no('Tsvey', '“Tsvey iz 2.”'), no('Finf', '“Finf iz 5.”'), no('Eyns', '“Eyns iz 1.”')],
  },
  {
    id: 'q3', speaker: 'Fayvl', yiddish: 'Di bleter zaynen grin.',
    portuguese: 'Ele aponta uma árvore perto das casas.',
    prompt: 'Encontre algo verde nesta região.',
    options: [ok('As folhas da árvore', '“Yo! Grin!”'), no('O telhado', '“Der dakh iz nisht grin.”'), no('A estrada', '“Der veg iz broyn.”'), no('A camisa de linho', '“Dos layvn iz hel.”')],
  },
]);

export const zeldeChat = tree('zelde-side', 'Zelde quer falar com você!', [
  {
    id: 'q1', speaker: 'Zelde', yiddish: 'Zits a bisl. Kuk oybn.',
    portuguese: 'A anciã descansa perto da casa e fala com voz baixa.',
    prompt: 'Qual é a cor predominante desta árvore?', next: 'q2',
    options: [ok('Verde', '“Grin. Di blater haltn dem zumer.”'), no('Azul', '“Bloy iz nor der himl.”'), no('Amarelo', '“Gel kumt in harbst.”'), no('Branco', '“Vays iz der shney.”')],
  },
  {
    id: 'q2', speaker: 'Zelde', yiddish: 'Tsen iz a gantse zakh.',
    portuguese: 'Ela conta nos dedos, devagar.',
    prompt: 'Qual número vem depois do 9?', next: 'q3',
    options: [ok('10', '“Tsen. Gut, mayn kind.”', { yiddish: 'tsen', portuguese: 'dez (10)' }), no('8', '“Akht kumt frier.”'), no('7', '“Zibn iz nokh frier.”'), no('11', '“Elf iz nokh tsen.”')],
  },
  {
    id: 'q3', speaker: 'Zelde', yiddish: 'Mayn tikhl iz hel.',
    portuguese: 'Ela toca o lenço claro com carinho.',
    prompt: 'Qual destas roupas parece clara, quase branca?',
    options: [ok('O lenço / tichel claro', '“Vays un hel. Yo.”', { yiddish: 'vays', portuguese: 'branco' }), no('Um colete preto', '“Shvarts iz ander.”'), no('Uma saia verde', '“Grin iz dos feld.”'), no('Botas marrons', '“Di shtivl zaynen broyn.”')],
  },
]);

export const kalmenChat = tree('kalmen-side', 'Kalmen quer falar com você!', [
  {
    id: 'q1', speaker: 'Kalmen', yiddish: 'Di feldarbeit iz shver.',
    portuguese: 'O agricultor limpa a testa e aponta as leiras a leste.',
    prompt: 'Qual é a cor predominante da terra revirada?', next: 'q2',
    options: [ok('Marrom', '“Broyn. Di erd arbet mit undz.”'), no('Azul', '“Bloy iz oybn.”'), no('Rosa', '“Dos iz nisht a blum.”'), no('Branco', '“Vays iz vayt fun der akker.”')],
  },
  {
    id: 'q2', speaker: 'Kalmen', yiddish: 'Vifl beymer baym veg?',
    portuguese: 'Ele olha a fileira junto à estrada de terra.',
    prompt: 'Se você vê 2 árvores de um lado e 2 do outro, quantas são ao todo?', next: 'q3',
    options: [ok('4', '“Fir. Tsvey un tsvey.”'), no('2', '“Tsvey iz nor eyn zayt.”'), no('3', '“Dray felt eyns.”'), no('6', '“Zeks iz tsu fil do.”')],
  },
  {
    id: 'q3', speaker: 'Kalmen', yiddish: 'Royt? Neyn… grin.',
    portuguese: 'Ele aponta as plantas novas entre as leiras.',
    prompt: 'Qual é a cor das plantas novas entre as leiras?',
    options: [ok('Verde', '“Grin. Di yunge felder.”', { yiddish: 'grin', portuguese: 'verde' }), no('Vermelho', '“Royt? Ikh ze nor grin.”'), no('Azul', '“Bloy iz der himl.”'), no('Branco', '“Vays iz der shney.”')],
  },
]);

export const gitlChat = tree('gitl-side', 'Gitl quer falar com você!', [
  {
    id: 'q1', speaker: 'Gitl', yiddish: 'Dos shtikl shtof…',
    portuguese: 'A artesã segura o tecido e mede com a fita.',
    prompt: 'Qual destas roupas é azul?', next: 'q2',
    options: [ok('Um colete azul', '“Bloy. Ikh ken di farb.”'), no('Um avental claro', '“Dos fartukh iz hel.”'), no('Uma saia marrom', '“Broyn iz di erd.”'), no('Um lenço amarelo', '“Gel iz di zun.”')],
  },
  {
    id: 'q2', speaker: 'Gitl', yiddish: 'Dray shtiklekh.',
    portuguese: 'Ela separa retalhos sobre o colo.',
    prompt: 'Se Gitl separa três retalhos, que número é esse?', next: 'q3',
    options: [ok('3', '“Dray. Du zeest gut.”'), no('2', '“Tsvey iz veyniker.”'), no('5', '“Finf iz mer.”'), no('1', '“Eyns iz nor eyn shtikl.”')],
  },
  {
    id: 'q3', speaker: 'Gitl', yiddish: 'Royte blumen baym hoyz.',
    portuguese: 'Ela aponta o canteiro junto à entrada da propriedade.',
    prompt: 'De que cor é a flor do canteiro junto à casa?',
    options: [ok('Vermelha', '“Royt. Vi a kleyne fayer.”', { yiddish: 'royt', portuguese: 'vermelho' }), no('Verde', '“Grin iz dos blat.”'), no('Azul', '“Bloy? Nisht di do.”'), no('Amarela', '“Gel iz der zun.”')],
  },
]);

export const yoysefChat = tree('yoysef-side', 'Yoysef quer falar com você!', [
  {
    id: 'q1', speaker: 'Yoysef', yiddish: 'Ikh tseyl di fenster!',
    portuguese: 'O menino aponta a casa de madeira perto do poço.',
    prompt: 'Se uma casa mostra 2 janelas na frente e 2 do lado, quantas você contou?', next: 'q2',
    options: [ok('4', '“Fir fenster! Ikh hob oykh getseylt.”'), no('2', '“Tsvey iz nor eyn vant.”'), no('6', '“Zeks? Kuk nokh.”'), no('1', '“Eyns iz tsu veynik.”')],
  },
  {
    id: 'q2', speaker: 'Yoysef', yiddish: 'Der dakh… vos far a farb?',
    portuguese: 'Ele protege os olhos e olha o telhado.',
    prompt: 'De que cor costuma ser o telhado escuro desta casa?', next: 'q3',
    options: [ok('Marrom / escuro', '“Broyn un tunkele. Yo.”'), no('Azul-claro', '“Bloy iz der himl.”'), no('Verde-limão', '“Grin iz dos groz.”'), no('Rosa', '“Dos iz nisht a tsatske.”')],
  },
  {
    id: 'q3', speaker: 'Yoysef', yiddish: 'Zeks kumt nokh finf.',
    portuguese: 'Ele espera, orgulhoso de já saber contar.',
    prompt: 'Se Yoysef conta 5 janelas e depois mais uma, que número aparece?',
    options: [ok('6', '“Zeks! Gut!”'), no('4', '“Fir kumt frier.”'), no('9', '“Nayn iz vayter.”'), no('5', '“Dos iz finf aleyn.”')],
  },
]);

export const basheChat = tree('bashe-side', 'Bashe quer falar com você!', [
  {
    id: 'q1', speaker: 'Bashe', yiddish: 'Di ferd viln heu.',
    portuguese: 'Ela segura a cesta e olha o cercado dos cavalos a leste.',
    prompt: 'Quantos cavalos há neste cercado?', next: 'q2',
    options: [ok('4', '“Fir. Ikh gib zey heu.”'), no('2', '“Tsvey iz tsu veynik.”'), no('6', '“Zeks? Neyn, fir.”'), no('1', '“Eyns aleyn volt zikh gelangvaylikt.”')],
  },
  {
    id: 'q2', speaker: 'Bashe', yiddish: 'Dos heu iz gel.',
    portuguese: 'Ela mostra um punhado de feno dourado.',
    prompt: 'De que cor é o feno que os cavalos comem?', next: 'q3',
    options: [ok('Amarelo', '“Gel heu. Di ferd libn dos.”', { yiddish: 'gel', portuguese: 'amarelo' }), no('Verde', '“Groz iz grin.”'), no('Marrom', '“Dos tsam iz broyn.”'), no('Azul', '“Bloy iz der himl.”')],
  },
  {
    id: 'q3', speaker: 'Bashe', yiddish: 'Fir un fir…',
    portuguese: 'Ela sorri, pedindo uma conta simples.',
    prompt: 'Quantos animais existem se há 4 cavalos e nenhum outro no cercado?',
    options: [ok('4', '“Fir. Nor di ferd.”'), no('8', '“Akht volt geven tsvey tsam.”'), no('2', '“Tsvey iz halb.”'), no('5', '“Finf iz eyner mer.”')],
  },
]);

export const alterChat = tree('alter-side', 'Alter quer falar com você!', [
  {
    id: 'q1', speaker: 'Alter', yiddish: 'Zits. Di bank iz gut.',
    portuguese: 'O idoso descansa no banco e observa a rua de terra.',
    prompt: 'Qual é a cor da porta da casa próxima?', next: 'q2',
    options: [ok('Marrom / madeira', '“Broyn holts. Vi in undzer shtetl.”'), no('Azul vivo', '“Bloy? Nisht di tir.”'), no('Verde-grama', '“Grin iz in feld.”'), no('Branco neve', '“Vays iz zeltn do.”')],
  },
  {
    id: 'q2', speaker: 'Alter', yiddish: 'Akht kumt far nayn.',
    portuguese: 'Ele fala devagar, como quem ensina um neto.',
    prompt: 'Que número vem logo antes do 8?', next: 'q3',
    options: [ok('7', '“Zibn. Du herst.”'), no('9', '“Nayn kumt nokh akht.”'), no('10', '“Tsen iz vayter.”'), no('5', '“Finf iz tsvey trit frier.”')],
  },
  {
    id: 'q3', speaker: 'Alter', yiddish: 'Der ovnt makht dem himl tunkele.',
    portuguese: 'Ele ergue o olhar, pensando no fim do dia.',
    prompt: 'Durante o dia, qual é a cor do céu?',
    options: [ok('Azul', '“Bloy. Bay tog.”'), no('Preto', '“Shvarts kumt bay nakht.”'), no('Verde', '“Grin iz di erd.”'), no('Amarelo', '“Gel iz di zun, nisht der himl.”')],
  },
]);

export const elyeChat = tree('elye-side', 'Elye quer falar com você!', [
  {
    id: 'q1', speaker: 'Elye', yiddish: 'Ikh arbet bay di felder.',
    portuguese: 'O agricultor do oeste apoia as mãos na cintura.',
    prompt: 'O que nesta região tem a cor da plantação?', next: 'q2',
    options: [ok('A grama e as folhas', '“Grin. Di gantse gegnt.”'), no('A estrada de terra', '“Der veg iz broyn.”'), no('O celeiro', '“Der shay er iz holts.”'), no('As botas', '“Shtivl zaynen broyn.”')],
  },
  {
    id: 'q2', speaker: 'Elye', yiddish: 'Tsvelf shteyner? Neyn… tseyl kleyn.',
    portuguese: 'Ele aponta pedras pequenas na beira do caminho.',
    prompt: 'Se você vê 3 pedras juntas no caminho, quantas são?', next: 'q3',
    options: [ok('3', '“Dray. Poshut un gut.”'), no('1', '“Eyns iz nor eyne.”'), no('5', '“Finf iz mer.”'), no('8', '“Akht iz tsu fil do.”')],
  },
  {
    id: 'q3', speaker: 'Elye', yiddish: 'Royt oder grin?',
    portuguese: 'Ele aponta uma flor junto à cerca da plantação.',
    prompt: 'A flor junto à cerca da plantação é de que cor?',
    options: [ok('Vermelha', '“Royt. Vi a tropn vayn.”', { yiddish: 'royt', portuguese: 'vermelho' }), no('Verde', '“Dos iz a blat.”'), no('Amarela', '“Heu iz gel.”'), no('Cinza', '“A shteyn iz gro.”')],
  },
]);

export const toybeChat = tree('toybe-side', 'Toybe quer falar com você!', [
  {
    id: 'q1', speaker: 'Toybe', yiddish: 'Koyfn? Kuk in mayn koysh.',
    portuguese: 'A comerciante oferece a cesta junto à entrada da propriedade.',
    prompt: 'Na cesta de Toybe, qual tecido tem a cor do céu?', next: 'q2',
    options: [ok('O tecido azul', '“Bloy. Far a sheynem tikhl.”', { yiddish: 'bloy', portuguese: 'azul' }), no('O avental claro', '“Dos fartukh iz hel.”'), no('A saia da terra', '“Broyn… neyn.”'), no('O feno', '“Heu iz gel.”')],
  },
  {
    id: 'q2', speaker: 'Toybe', yiddish: 'Eyns, tsvey…',
    portuguese: 'Ela conta duas maçãs e espera.',
    prompt: 'Quantas maçãs há se ela mostra 2?', next: 'q3',
    options: [ok('2', '“Tsvey. Du kenst koyfn un tseyln.”', { yiddish: 'tsvey', portuguese: 'dois (2)' }), no('1', '“Eyns iz nor eyne.”'), no('4', '“Fir iz mer.”'), no('3', '“Dray iz eyns mer.”')],
  },
  {
    id: 'q3', speaker: 'Toybe', yiddish: 'Dos hoyz hot a tir.',
    portuguese: 'Ela aponta a porta da casa atrás de si.',
    prompt: 'De que cor é a porta da casa?',
    options: [ok('Marrom', '“Broyn holts. Vi ale tirn do.”'), no('Azul', '“Bloy iz nisht di tir.”'), no('Verde', '“Grin iz der gortn.”'), no('Amarelo', '“Gel iz di zun.”')],
  },
]);

export const mineChat = tree('mine-side', 'Mine quer falar com você!', [
  {
    id: 'q1', speaker: 'Mine', yiddish: 'Ikh hob blumen!',
    portuguese: 'A menina mostra as flores que trouxe do quintal.',
    prompt: 'Qual destas flores é vermelha?', next: 'q2',
    options: [ok('A flor vermelha', '“Royt! Mayne libste.”'), no('A folha verde', '“Dos iz nisht keyn blum.”'), no('A flor amarela murcha', '“Gel… ober nisht royt.”'), no('A pedra', '“A shteyn hot nisht keyn farb fun blumen.”')],
  },
  {
    id: 'q2', speaker: 'Mine', yiddish: 'Dray iz mayn tsifer.',
    portuguese: 'Ela levanta três dedos, rindo.',
    prompt: 'Mine levanta três dedos. Que número ela mostrou?', next: 'q3',
    options: [ok('3', '“Dray! Du bist a khaver.”'), no('2', '“Tsvey iz veyniker.”'), no('4', '“Fir iz mer.”'), no('1', '“Eyns iz nor eyn finger.”')],
  },
  {
    id: 'q3', speaker: 'Mine', yiddish: 'Dos groz iz grin.',
    portuguese: 'Ela gira e aponta o gramado.',
    prompt: 'As folhas das árvores têm a mesma cor de quê?',
    options: [ok('Da grama', '“Grin vi dos groz!”'), no('Do telhado', '“Der dakh iz tunkele.”'), no('Da estrada', '“Der veg iz broyn.”'), no('Do céu', '“Der himl iz bloy.”')],
  },
]);

export const sheyneChat = tree('sheyne-side', 'Sheyne quer falar com você!', [
  {
    id: 'q1', speaker: 'Sheyne', yiddish: 'Di ki darf vaser.',
    portuguese: 'Ela segura o jarro junto ao cercado das vacas no oeste.',
    prompt: 'Conte as vacas deste cercado do oeste.', next: 'q2',
    options: [ok('4', '“Fir ki. Ikh ken zey.”'), no('5', '“Finf iz der tsam bay tsofn.”'), no('2', '“Tsvey iz tsu veynik.”'), no('7', '“Zibn? Neyn.”')],
  },
  {
    id: 'q2', speaker: 'Sheyne', yiddish: 'Dos fel iz broyn.',
    portuguese: 'Ela olha o rebanho com calma.',
    prompt: 'Qual é a cor do pelo das vacas?', next: 'q3',
    options: [ok('Marrom', '“Broyn. Vi undzer erd.”'), no('Azul', '“Bloy? Neyn.”'), no('Verde', '“Grin iz dos groz.”'), no('Rosa', '“Dos iz nisht a khasene.”')],
  },
  {
    id: 'q3', speaker: 'Sheyne', yiddish: 'Fir ki, un keyn ferd do.',
    portuguese: 'Ela espera a conta final.',
    prompt: 'Quantos animais existem ao todo nesta plantação, se só há estas 4 vacas?',
    options: [ok('4', '“Fir. Nor di ki.”'), no('8', '“Akht volt gerekhnt ferd oykh.”'), no('3', '“Dray felt eyne.”'), no('6', '“Zeks iz tsu fil.”')],
  },
]);

export const henekhChat = tree('henekh-side', 'Henekh quer falar com você!', [
  {
    id: 'q1', speaker: 'Henekh', yiddish: 'Ikh ru zikh oys.',
    portuguese: 'O idoso senta perto da casa e ajusta os óculos.',
    prompt: 'Quantas janelas você espera ver na frente de uma casa pequena daqui?', next: 'q2',
    options: [ok('2', '“Tsvey fenster forn. Oft azoy.”'), no('8', '“Akht iz a groyse hoyz.”'), no('0', '“On fenster ken men nisht voynen.”'), no('6', '“Zeks iz tsu fil far der kleyner shtub.”')],
  },
  {
    id: 'q2', speaker: 'Henekh', yiddish: 'Der dakh hit undz.',
    portuguese: 'Ele aponta o telhado com a bengala do olhar.',
    prompt: 'De que cor é o telhado desta casa?', next: 'q3',
    options: [ok('Marrom / escuro', '“Broyn un tunkele. Gut.”'), no('Azul', '“Bloy iz der himl.”'), no('Verde', '“Grin iz dos groz.”'), no('Branco', '“Vays iz der shney.”')],
  },
  {
    id: 'q3', speaker: 'Henekh', yiddish: 'Zibn… vos kumt nokh?',
    portuguese: 'Ele sorri por trás da barba clara.',
    prompt: 'Qual número vem depois do 7?',
    options: [ok('8', '“Akht. Du lernst.”', { yiddish: 'akht', portuguese: 'oito (8)' }), no('6', '“Zeks kumt frier.”'), no('9', '“Nayn kumt nokh akht.”'), no('5', '“Finf iz frier.”')],
  },
]);

export const mortkheChat = tree('mortkhe-side', 'Mortkhe quer falar com você!', [
  {
    id: 'q1', speaker: 'Mortkhe', yiddish: 'Ikh gey oyfn mizrekh-veg.',
    portuguese: 'O viajante ajeita a bolsa na estrada de terra a leste.',
    prompt: 'Qual é a cor predominante desta estrada?', next: 'q2',
    options: [ok('Marrom', '“Broyn erd. Der veg fun di poyerim.”'), no('Azul', '“Bloy iz oybn.”'), no('Verde', '“Grin iz bay di zaytn.”'), no('Branco', '“Vays iz nisht der veg.”')],
  },
  {
    id: 'q2', speaker: 'Mortkhe', yiddish: 'Vifl parkn-tamen baym hoyz?',
    portuguese: 'Ele aponta a cerca de madeira da propriedade.',
    prompt: 'Se um lado da cerca tem 3 postes e o outro também 3, quantos postes são?', next: 'q3',
    options: [ok('6', '“Zeks. Dray un dray.”'), no('3', '“Dray iz nor eyn zayt.”'), no('5', '“Finf felt eyns.”'), no('9', '“Nayn iz tsu fil.”')],
  },
  {
    id: 'q3', speaker: 'Mortkhe', yiddish: 'Bay tog iz der himl bloy.',
    portuguese: 'Ele olha o caminho à frente, pronto para seguir.',
    prompt: 'Olhando para cima de dia, de que cor é o céu?',
    options: [ok('Azul', '“Bloy. A guter tog tsum geyn.”'), no('Preto', '“Shvarts iz di nakht.”'), no('Marrom', '“Broyn iz di erd.”'), no('Verde', '“Grin iz dos feld.”')],
  },
]);
