# Política de privacidade do Lazulium

*Última atualização: 28 de novembro de 2026 · vale para o Lazulium 2.6.0 e posteriores (imagens nas resenhas: 3.3.0; amigos da Steam e pedidos de amizade: 3.5.0)*

O Lazulium é um app para Windows que junta seus jogos de PC numa biblioteca só. Quem faz e responde por esta política é Lazuli Fool, de forma independente. Contato: **yungloof06@gmail.com**.

## Em resumo

- O Lazulium roda no seu computador. A conta Lazulium (amigos e feed) é opcional: sem ela, nada seu fica em servidor nosso; com ela, vai só o que você escolher mostrar, e só para seus amigos (seção 4).
- Não tem telemetria, anúncio, rastreador nem relatório de erro automático.
- O app só fala com serviços de terceiros para fazer o que você pediu (capas, conquistas, preços, backup) e manda o mínimo.
- O Google Drive só é usado se você conectar, e o Lazulium só enxerga os arquivos que ele mesmo criou.
- Seus dados não são vendidos, alugados nem repassados a ninguém.

## 1. O que fica no seu computador

Tudo o que o Lazulium guarda fica na pasta `%APPDATA%\Lazulium` do seu usuário do Windows:

- a biblioteca de jogos, horas jogadas e sessões, diário (status, notas, resenhas com as imagens que você pôs nelas e anotações), listas, lista de desejos e o perfil que você editou;
- o que você importa para o Diário (página salva do Your Gamer Profile ou do Backloggd, ou cópia do Lazulium) é lido só neste computador: o Lazulium não acessa o site do YGP nem o do Backloggd e não envia esses arquivos a lugar nenhum;
- conquistas e informações de perfil trazidas da Steam e do RetroAchievements, guardadas para funcionar sem internet;
- capas e artes baixadas, capturas de tela feitas pelo Lazulium e os backups de saves (`.zip`);
- o arquivo de diagnóstico `lazulium.log`;
- as sessões das janelas de login do SteamGridDB, do RetroAchievements e da Epic (cookies desses sites);
- as credenciais (chaves de API do SteamGridDB e do RetroAchievements, chave da Steam Web API se você informar, tokens do Google, da Epic e da conta Lazulium), cifradas pelo Windows e só abertas na memória enquanto o app usa.

Desinstalar não apaga essa pasta, para o histórico não se perder. Para apagar tudo, apague ela.

### O que o Lazulium lê no seu computador

Para achar os jogos e contar o tempo, o app lê (sem alterar):

- as pastas e arquivos de configuração e instalação da Steam, Epic Games, GOG Galaxy, Battle.net, EA App, Ubisoft Connect, Riot Games, Xbox / Microsoft Store e dos emuladores, incluindo as contas da Steam que já entraram neste PC (nome público e SteamID, para o login de um clique), as coleções locais da Steam (`cloudstorage`) quando você pedir para importar categorias, a lista de amigos que a Steam guarda no PC (`localconfig.vdf`) só se você ligar *Procurar meus amigos da Steam* (seção 4) e as capturas da Steam e da Xbox Game Bar;
- a lista de programas abertos, para saber quando um jogo da sua biblioteca começou e terminou, inclusive quando você o abre por outro launcher (dá para desligar em *Configurações → Comportamento*). O Lazulium só compara o caminho dos programas com as pastas dos seus jogos; nada disso sai do PC;
- há quanto tempo não há uso do teclado, mouse ou controle, para descontar o tempo ausente. O Lazulium não registra o que você digita nem onde clica;
- as pastas de saves dos jogos, só se você ligar o backup (na tela de boas-vindas ou em Configurações) ou escolher uma pasta.

A captura de tela por tecla (padrão Ctrl+F12) só funciona com um jogo aberto pelo Lazulium e só tira a foto quando você aperta a tecla. A imagem fica no seu PC.

## 2. O que sai do seu computador, e para onde

O Lazulium só se conecta a estes serviços (cada um tem a própria política de privacidade):

| Serviço | Quando | O que é enviado |
|---|---|---|
| **Steam** (Valve) | Ao conectar sua conta e ao atualizar conquistas, perfil, desejos, nomes e preços | Seu SteamID (identificador público da conta) e os códigos (AppID) dos jogos. O login pelo navegador acontece no site da Steam. Se você informar uma chave da Steam Web API nas opções avançadas, ela vai junto nas consultas à Steam. |
| **SteamGridDB** (opcional) | Se você conectar a conta, ao buscar capas, logos e ícones | O nome ou o código Steam do jogo e a sua chave de API do SteamGridDB. |
| **RetroAchievements** | Ao buscar conquistas de jogos de emulador | Seu nome de usuário, sua chave de API do RetroAchievements e uma "impressão digital" (hash MD5) ou o nome do jogo, para reconhecê-lo. O arquivo do jogo nunca é enviado. |
| **Servidor do Lazulium** (Cloudflare Workers) | Gênero, ano de lançamento e série dos jogos, tempo para zerar, busca de jogos ao registrar, capas de jogos fora da Steam (sem conta do SteamGridDB) e preços em outras lojas | O nome e/ou código Steam do jogo, o texto que você digitou na busca e os códigos Steam da sua lista de desejos. Nada que identifique você. O servidor consulta o IGDB (Twitch) e o GG.deals com credenciais próprias e guarda as respostas por jogo (até 30 dias), sem relação com quem perguntou. A Cloudflare recebe o seu endereço IP, como qualquer site; o Lazulium o usa só para limitar abusos e não o guarda. |
| **Epic Games** (opcional) | Só se você clicar em *Entrar com a Epic*, e depois a cada 6 horas | O login acontece no site da Epic, numa janela do Lazulium. Depois, o Lazulium usa a autorização da sua conta para pedir à própria Epic as horas de cada jogo e a lista de jogos da conta, e ao catálogo da Epic o nome e a capa dos jogos já jogados que não estão instalados. A autorização fica cifrada no seu PC e não vai para nenhum outro lugar. |
| **Conta Lazulium** (Cloudflare Workers + D1 e VPS Oracle) | Só se você entrar na conta Lazulium (aba *Amigos*) | O que aparece para os seus amigos (e, se usar vídeo ou GIF acima de 1 MB no fundo, o arquivo enviado vai para a VPS do Lazulium). Veja a seção 4. |
| **Google** (Drive) | Só se você clicar em *Entrar com Google* | Veja a seção 3. |
| **GitHub** (atualizações) | Ao procurar versão nova (ao abrir e a cada 4 horas) | O pedido do arquivo da versão mais recente e, na versão instalada, o download do instalador novo. Nenhum dado seu vai junto. |
| **GitHub** | Só se você usar *Perfil → Publicar na web* | A página do perfil e o arquivo com os dados públicos do perfil (nome, avatar, horas, conquistas, listas e resenhas que você escolheu mostrar, com o endereço das imagens que estão nelas), enviados para um repositório seu, com o seu login do Git. Fica público na internet. Seu e-mail não vai junto. |
| **Sites de imagens** (Steam, SteamGridDB, RetroAchievements, IGDB) | Ao mostrar capas, ícones e avatares | O pedido da imagem, como em qualquer navegador. |

Links externos (lojas, perfis, páginas de ajuda) abrem no seu navegador, fora do Lazulium.

### O que nunca é enviado

- **Senhas.** Os logins acontecem nas páginas oficiais (Steam e Google no seu navegador; SteamGridDB e RetroAchievements numa janela com a página do próprio site). O Lazulium não lê nem guarda a senha: depois do login, ele só lê a chave de API na página de configurações do site.
- Seus saves, capturas, anotações e o log, a não ser que você mesmo envie (o backup no Drive manda só os saves, e só se você conectou o Drive). Do Diário, só as notas e resenhas (com as imagens que você pôs nelas) vão para os amigos, e só com a conta Lazulium e a chave *Notas e resenhas* ligadas. Uma captura só sai do PC se você mesmo a colocar numa resenha.
- Sem a conta Lazulium, nenhum dado seu chega a quem faz o Lazulium. Estatística ou relatório automático não existe, com ou sem conta.

## 3. Google Drive

O Lazulium usa o Google Drive só para guardar uma cópia dos backups dos seus saves, e só se você clicar em **Entrar com Google** e aceitar na tela do próprio Google.

- **Permissões pedidas:** `openid` e `email` (para mostrar qual conta está conectada) e `drive.file`, que só dá acesso aos arquivos criados pelo próprio Lazulium. O app não consegue ver nem mexer em nenhum outro arquivo do seu Drive.
- **O que é guardado:** uma pasta *Lazulium Backups*, com uma subpasta por jogo e os backups (`.zip` com os arquivos de save, um manifesto com as pastas de origem e somas de verificação). Cada arquivo leva identificadores internos do jogo e do backup.
- **Para que é usado:** enviar os backups, listar os que existem, baixar um para restaurar e apagar os antigos (até 10 por jogo). Nada mais.
- **Onde fica a autorização:** o token fica cifrado no seu PC e só é mandado para o próprio Google.
- **Como desconectar:** em *Configurações*, clique em **Sair** ao lado do Google (o Lazulium revoga o acesso no Google) ou remova o Lazulium em [myaccount.google.com/permissions](https://myaccount.google.com/permissions). Os backups já enviados ficam no seu Drive até você apagá-los.

O uso e a transferência de informações recebidas das APIs do Google pelo Lazulium seguem a [Política de Dados do Usuário dos Serviços de API do Google](https://developers.google.com/terms/api-services-user-data-policy), incluindo os requisitos de Uso Limitado. Os dados do Google não são usados para anúncios, não são vendidos, não são transferidos a terceiros e não são lidos por pessoas.

## 4. Conta Lazulium (amigos e feed)

A conta é opcional e serve para você ver o que seus amigos jogam e eles verem o seu. Sem ela, nada desta seção acontece.

**Como você entra.** Pela Steam, no seu navegador. A Steam só confirma ao servidor do Lazulium qual é o seu SteamID; a senha fica na Steam. Não pedimos e-mail nem criamos senha.

**O que fica no servidor** (Cloudflare Workers + banco D1 e, para fundo animado grande, a VPS na Oracle em `147-15-123-238.sslip.io`):

- seu SteamID, o nome e o avatar públicos da sua conta Steam e, se você escolher, outro nome para os amigos;
- as suas escolhas do que mostrar (as chaves em *Configurações → Contas*);
- os eventos que vão para o feed: jogou (o jogo e quanto tempo no dia), começou, zerou, 100%, largou, conquistas do dia, nota e resenha. Cada evento leva o nome do jogo, a data e, quando existe, o endereço público da capa (Steam, IGDB ou SteamGridDB). Ficam os 2.000 mais recentes;
- o jogo aberto agora ("jogando agora"), que some sozinho 15 minutos depois do último sinal do app;
- o seu status (Disponível, Ausente, Não perturbar ou Invisível), até quando ele vale e se foi o app que pôs Ausente sozinho (PC parado ou tela bloqueada). Com Invisível, seus amigos veem você off-line e o "jogando agora" não é enviado;
- os avisos que você e seus amigos mandam um para o outro pelo app: quem mandou, para quem, quando, se já chegou ao app da outra pessoa (quem mandou vê isso enquanto espera a resposta), a resposta e se quem mandou cancelou. São apagados depois de 1 dia;
- um resumo do seu perfil: número de jogos, horas, zerados, conquistas e os 12 mais jogados;
- a vitrine do perfil (o mesmo conteúdo da página que o *Perfil → Publicar na web* gera: nome, bio, jogos e conquistas em destaque, mais jogados, suas listas e tier lists (nome, descrição e os jogos com nome e capa), nível e insígnias da Steam e, com a chave *Notas e resenhas* ligada, os jogos que você avaliou (aba *Avaliações*) e os registros do Diário (aba *Diário*, com status, datas de início e término, nota, horas e o texto da resenha, sem as anotações pessoais)) e, se você escolheu no Lazulium, o avatar, o fundo e a arte em destaque. Avatar, arte e imagens normais vão reduzidos; GIFs de até ~1,1 MB ficam no banco do servidor; e GIF maior ou vídeo de fundo (WEBM ou MP4) de até 50 MB ficam em disco na VPS (`147-15-123-238.sslip.io`), apagados ao trocar o fundo ou apagar a conta (acima de 50 MB fica só no seu PC). Seus amigos abrem a vitrine por um link que vale 30 minutos. Dá para esconder em *Vitrine do perfil*;
- um resumo de cada jogo seu com alguma atividade (horas, registro no Diário ou conquista), para a página do jogo e a aba *Comparar* dos amigos: o nome do jogo, a capa pública, o código da Steam quando é da Steam e, conforme as chaves, as horas e a última vez que jogou, o status, a nota e a resenha do Diário, e quantas conquistas tem e quais (com a data de cada uma). Só vai com a *Vitrine do perfil* ligada; desligar apaga tudo isso do servidor. Jogo oculto ou nunca aberto não vai;
- as imagens que você põe no meio das resenhas (capturas de tela ou imagens do PC), reduzidas pelo app antes de sair (WebP de até ~500 KB; GIF pequeno vai como está). Só são enviadas com a conta Lazulium e quando alguém vai vê-las: com *Vitrine do perfil* e *Notas e resenhas* ligadas (amigos e vitrine), ou com a sincronização entre PCs ligada (para o outro PC mostrar a resenha). Cada imagem tem um endereço difícil de adivinhar; quem recebe o endereço (amigos e quem abre a vitrine) consegue ver a imagem. Imagem tirada de todas as resenhas é apagada do servidor 15 dias depois; desligar as duas coisas (compartilhar as resenhas e a sincronização) tira do servidor as imagens que este PC enviou (as enviadas por outro PC ficam, porque ele ainda pode usar); e apagar a conta apaga todas. Cada conta tem até ~15 MB (até 300 imagens);
- as curtidas e os comentários que você deixa em resenhas e listas (suas ou de amigos): quem curtiu ou escreveu, o texto do comentário (até 1.000 letras), onde (o dono, o jogo ou a lista e o nome dele, para o aviso) e quando. O comentário que você deixa na resenha de um amigo é visto por ele e pelos amigos dele, mesmo quem não é seu amigo. Você apaga o seu comentário quando quiser, e o dono da resenha ou lista também pode apagar; apagar a conta apaga as curtidas e os comentários que você fez e os que recebeu;
- as listas em grupo de que você participa: nome da lista, descrição, se tem ranking, quem criou e quais amigos participam, e os jogos colocados nela (nome, capa pública, código da Steam quando houver e quem adicionou). Só quem criou e os amigos convidados enxergam e mexem na lista; se a amizade acabar ou se você sair, você deixa de vê-la. Quando quem criou apaga a lista ou a conta, a lista e as reações dela somem; quando um participante apaga a conta, o nome dele sai da lista e os jogos ficam sem autoria;
- quem abriu a vitrine de quem (pelo link de 30 minutos), para a vitrine saber em nome de quem curtir e comentar. Some quando o link vence;
- quem você silenciou em *Dar um tempo* (e até quando) e quem você bloqueou. Só você vê: a outra pessoa não recebe aviso. O silêncio com prazo some sozinho quando vence; desbloquear apaga o bloqueio;
- a lista de amigos e os códigos de convite (valem 7 dias);
- os pedidos de amizade: quem pediu, para quem e quando. Somem quando a pessoa aceita ou recusa, quando quem pediu desiste, quando um bloqueia o outro ou depois de 90 dias;
- quantas vezes você procurou seus amigos da Steam na hora atual (só o número, para limitar abusos), apagado na hora seguinte;
- a sessão de login, guardada só como uma impressão (hash) do código, que vence em 180 dias;
- **se você ligar a sincronização entre PCs** (chave própria em *Configurações → Contas*, **desligada por padrão** neste PC): uma cópia privada dos seus registros do Diário (status, nota, datas, resenha, anotações pessoais e jogos adicionados à mão no Diário com nome, plataforma, horas registradas e capa pública), das suas listas e tier lists, das suas categorias (nome, regras e jogos pelos códigos públicos) e dos seus favoritos, junto das datas de alteração e marcas de exclusão. Essa cópia fica presa à sua conta só para sincronizar seus aparelhos: **nenhum amigo vê**. Você pode apagar a cópia sincronizada no servidor a qualquer momento sem apagar sua conta nem o que está no PC.

**Amigos da Steam.** Se você ligar *Procurar meus amigos da Steam* (na aba Amigos ou em *Configurações → Contas*; **desligado por padrão**, vale só neste PC), o app lê a lista de amigos que a Steam guarda no seu PC e manda ao servidor os SteamIDs dela (até 2.000). O servidor responde quais dessas contas usam o Lazulium, com o nome e o avatar da conta Lazulium, e **não guarda a lista**. Do outro lado, quem tem você na lista de amigos da Steam e liga essa busca te vê como sugestão e pode te mandar um pedido de amizade; para não aparecer, desligue *Amigos da Steam podem me encontrar* (ligado por padrão). O servidor não tem como conferir que os SteamIDs enviados são mesmo amigos de quem perguntou, por isso cada conta só pode procurar 20 vezes por hora.

**O que nunca vai:** e-mail, senha, nome de registro, caminhos e arquivos do seu PC, saves, capturas (a não ser as que você mesmo põe numa resenha) e a lista de desejos. Para amigos, as anotações do Diário, categorias e marcações individuais de favorito nunca são mostradas.

**Quem vê.** Só as pessoas que viraram suas amigas com o seu código de convite (ou você com o delas) ou com um pedido de amizade aceito veem o que você escolher compartilhar; a sincronização entre PCs é só sua e não aparece para ninguém. Não existe perfil público nem busca de pessoas por nome; sem código, só dá para te achar pela lista de amigos da Steam (acima). Cada chave desligada some do feed e do seu perfil para os amigos na hora, e o app para de enviar aquele tipo de evento.

**Sair e apagar.** *Sair* encerra a sessão neste PC e mantém a conta. *Apagar conta Lazulium* (em *Configurações → Contas*) remove do servidor (e da VPS, se houver fundo guardado), na hora, tudo da lista acima, inclusive as amizades. Se a VPS estiver fora do ar na hora, o servidor tenta apagar de hora em hora até conseguir. O que está no seu PC continua.

**Cópia de segurança.** Para a conta de ninguém sumir se o banco der problema, Lazuli guarda, fora do servidor, cópias do banco trancadas com uma senha que só Lazuli tem. Elas servem só para recuperar o servidor e não levam a sessão de login, os códigos de convite, os links da vitrine, as imagens enviadas, os avisos entre amigos, o "jogando agora" nem a sincronização entre PCs. Ficam só as 8 cópias mais recentes, então o que você apaga sai delas conforme as cópias novas substituem as antigas.

A Cloudflare e a VPS da Oracle (`147-15-123-238.sslip.io`, usada só para guardar e servir GIFs maiores de 1 MB e vídeos de fundo) recebem o seu endereço IP na conexão HTTP, como em qualquer site; os servidores do Lazulium usam o IP só para limitar abusos e não o guardam em banco.

## 5. O log de diagnóstico

O arquivo `lazulium.log` registra erros e eventos técnicos (versões, falhas de conexão, caminhos de pastas de jogos). Não tem senhas nem chaves, e só sai do PC se você mandar para alguém, por exemplo para pedir ajuda.

## 6. Crianças

O Lazulium não é direcionado a crianças menores de 13 anos. A conta Lazulium entra pela Steam, que já exige 13 anos ou mais, e não deve ser usada por quem tem menos.

## 7. Seus direitos

Os dados ficam no seu computador, então você pode ver, exportar (Diário e Perfil exportam em JSON/CSV) e apagar tudo a qualquer momento. Na conta Lazulium, você decide o que os amigos veem e pode apagar a conta, com tudo o que está no servidor, em *Configurações → Contas*, sem precisar pedir a ninguém. Nos serviços de terceiros (Steam, Google, SteamGridDB, RetroAchievements, GitHub), os seus direitos seguem as políticas de cada um. Para dúvidas sobre esta política ou sobre a Lei Geral de Proteção de Dados (LGPD), escreva para **yungloof06@gmail.com**.

## 8. Mudanças nesta política

Se o Lazulium passar a usar dados de outro jeito, esta página será atualizada antes, com a data no topo, e a mudança aparecerá nas novidades da versão.
