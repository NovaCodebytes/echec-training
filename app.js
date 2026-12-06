import { Chess } from './public/vendor/chess.js';

const game = new Chess();
const boardEl = document.querySelector('#board');
const chat = document.querySelector('#chat');
const statusEl = document.querySelector('#engine-status');
const eloEl = document.querySelector('#elo-display');
const eloCaption = document.querySelector('#elo-caption');
const progressEl = document.querySelector('#level-progress');
const levelEl = document.querySelector('#level-label');
const levelDesc = document.querySelector('#level-description');
const voice = document.querySelector('#voice-toggle');
const eloMode = document.querySelector('#elo-mode');
const fixedEloControls = document.querySelector('#fixed-elo-controls');
const eloNumber = document.querySelector('#elo-number');
const eloRange = document.querySelector('#elo-range');
const demoReview = new URLSearchParams(location.search).get('demo')==='review';
const glyph = { w:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}, b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'} };
let selected = null, legalTargets = [], flipped = false, busy = false, promotionPending = false;
let engine = null, ready = false, searchResolve = null, engineLines = [];
let targetElo = 1500, bestBefore = null, playedCount = 0, qualitySum = 0, history = [];
let reviewStarted = false;

function renderBoard(){
  boardEl.replaceChildren();
  const files = flipped ? 'hgfedcba' : 'abcdefgh';
  const ranks = flipped ? '12345678' : '87654321';
  const last = history.at(-1);
  for(const rank of ranks) for(const file of files){
    const square = file+rank, piece = game.get(square), button = document.createElement('button');
    button.className = `square ${((file.charCodeAt(0)-97+Number(rank))%2===0)?'light':'dark'}`;
    button.setAttribute('role','gridcell'); button.setAttribute('aria-label',`${square}${piece?`, ${piece.color==='w'?'blanc':'noir'} ${piece.type}`:''}`);
    if(selected===square)button.classList.add('selected'); if(last && (square===last.from||square===last.to))button.classList.add('last-move');
    if(legalTargets.includes(square))button.classList.add(piece?'capture':'legal');
    if(piece){const span=document.createElement('span');span.className='piece';span.textContent=glyph[piece.color][piece.type];button.append(span)}
    if((!flipped&&file==='a')||(flipped&&file==='h')||(!flipped&&rank==='1')||(flipped&&rank==='8')){const label=document.createElement('span');label.className='sq-label';label.textContent=(!flipped&&file==='a')||(flipped&&file==='h')?rank:file;button.append(label)}
    button.addEventListener('click',()=>onSquare(square));boardEl.append(button);
  }
  const turn=game.turn()==='w'?'blancs':'noirs';
  document.querySelector('#turn-label').textContent=game.isGameOver()?resultLabel():`À ${game.turn()==='w'?'toi':'moi'} de jouer, avec les ${turn}`;
}
function resultLabel(){return game.isCheckmate()?'Échec et mat — partie terminée':game.isDraw()?'Partie nulle': 'Partie terminée'}
function choosePromotion(){
  const choices=[['q','Dame'],['r','Tour'],['b','Fou'],['n','Cavalier']];
  return new Promise(resolve=>{
    const overlay=document.createElement('div');overlay.className='promotion-overlay';
    const dialog=document.createElement('section');dialog.className='promotion-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','promotion-title');
    const title=document.createElement('h2');title.id='promotion-title';title.textContent='Choisis ta promotion';dialog.append(title);
    const options=document.createElement('div');options.className='promotion-options';
    for(const [type,name] of choices){const button=document.createElement('button');button.type='button';button.className='promotion-choice';button.setAttribute('aria-label',`Promouvoir en ${name.toLowerCase()}`);button.innerHTML=`<span class="piece">${glyph.w[type]}</span><small>${name}</small>`;button.addEventListener('click',()=>{overlay.remove();resolve(type)});options.append(button)}
    dialog.append(options);overlay.append(dialog);document.body.append(overlay);options.querySelector('button').focus();
  });
}
async function onSquare(square){if(busy||promotionPending||game.isGameOver()||game.turn()!=='w')return;const p=game.get(square);
  if(selected&&legalTargets.includes(square)){
    const from=selected, moving=game.get(from), promotes=moving?.type==='p'&&square[1]==='8';
    promotionPending=promotes;
    const promotion=promotes?await choosePromotion():'q';
    promotionPending=false;
    const beforeBest=bestBefore; let move; try{move=game.move({from,to:square,promotion})}catch{}
    selected=null;legalTargets=[];if(move){history.push({from:move.from,to:move.to});renderBoard();playedCount++;if(beforeBest&&eloMode.value==='adaptive'){const good=move.from+move.to===beforeBest;qualitySum+=good?1:0;const hitRate=qualitySum/playedCount;targetElo=Math.max(400,Math.min(3190,Math.round((targetElo*.84+(400+hitRate*2790)*.16)/25)*25));updateLevel();}commentForMove(move,beforeBest);bestBefore=null;
      if(game.isGameOver()){addCoach(resultLabel()+'! Je prépare ton bilan de partie.',false);void reviewGame();return}busy=true;setTimeout(makeBotMove,100);return;}
  }
  if(p&&p.color==='w'){selected=square;legalTargets=game.moves({square,verbose:true}).map(m=>m.to)}else{selected=null;legalTargets=[]}renderBoard();
}
function configureEngineElo(elo){const safeElo=Math.max(400,Math.min(3190,Number(elo)||1500));const engineElo=Math.max(1320,safeElo);const skillLevel=safeElo<1320?Math.round((safeElo-400)*20/920):20;engine.postMessage('setoption name UCI_LimitStrength value true');engine.postMessage(`setoption name UCI_Elo value ${engineElo}`);engine.postMessage(`setoption name Skill Level value ${skillLevel}`)}
function syncEngineElo(){if(ready&&!searchResolve)configureEngineElo(targetElo)}
function updateLevel(){eloEl.textContent=`${targetElo}`;eloCaption.textContent=targetElo>=1320?'calibré CCRL Blitz':'niveau indicatif';const names=eloMode.value==='fixed'?'Elo choisi':targetElo<800?'Découverte':targetElo<1200?'Débutant':targetElo<1600?'Départ':targetElo<1900?'En progrès':targetElo<2300?'Confirmé':targetElo<2700?'Expert':'Maître';levelEl.textContent=names;progressEl.style.width=`${Math.max(2,Math.min(100,(targetElo-400)/27.9))}%`;levelDesc.textContent=eloMode.value==='fixed'?`Force réglée sur ${targetElo} Elo. Elle reste identique pendant la partie.`:`${playedCount} coup${playedCount>1?'s':''} observé${playedCount>1?'s':''} · je m’adapte à tes choix.`;syncEngineElo()}
function addCoach(html,speak=true){const row=document.createElement('div');row.className='message coach';row.innerHTML=`<span class="mini-avatar">♟</span><div class="bubble">${html}</div>`;chat.append(row);chat.scrollTop=chat.scrollHeight;if(speak&&voice.checked&&'speechSynthesis'in window){const utter=new SpeechSynthesisUtterance(row.innerText);utter.lang='fr-FR';utter.rate=.96;window.speechSynthesis.cancel();window.speechSynthesis.speak(utter)}}
function addUser(text){const row=document.createElement('div');row.className='message user';row.textContent=text;chat.append(row);chat.scrollTop=chat.scrollHeight}
function commentForMove(move,best){
  let html=`<strong>${move.san}</strong> `;
  if(best&&move.from+move.to!==best){const from=best.slice(0,2),to=best.slice(2,4);html+=`C’était jouable. J’envisageais plutôt <span class="move-notation">${from} → ${to}</span> pour améliorer ta position. `}
  else html+='Bon choix. ';
  if(move.san.includes('#'))html+='Échec et mat !';else if(move.san.includes('+'))html+='Tu mets le roi adverse en échec.';else if(move.captured)html+=`Tu prends une pièce : pense à vérifier que la tienne est protégée.`;else if(move.piece==='n'||move.piece==='b')html+='Tu développes une pièce : pense à contrôler le centre.';else if(move.piece==='p')html+='Le pion avance. Garde un œil sur les cases qu’il laisse derrière lui.';else html+='Observe les menaces autour du roi et les pièces sans défense.';
  addCoach(html);
}
function initEngine(){try{engine=new Worker(new URL('./public/engine/stockfish-19-lite-single.js',import.meta.url));engine.onmessage=({data})=>{const line=String(data);if(line==='uciok'){statusEl.textContent='Stockfish connecté · configuration…';engine.postMessage('setoption name UCI_LimitStrength value true');engine.postMessage('setoption name UCI_Elo value 1500');engine.postMessage('isready')}if(line==='readyok'){ready=true;statusEl.textContent='Moteur prêt · Stockfish 19';document.querySelector('.status-dot').classList.add('ready');if(demoReview)void reviewGame();else analyzeCurrent()}if(searchResolve){engineLines.push(line);if(line.startsWith('bestmove')){const resolve=searchResolve;searchResolve=null;resolve({best:line.split(/\s+/)[1],lines:engineLines})}}};engine.onerror=(event)=>{statusEl.textContent='Erreur de chargement du moteur';addCoach(`Stockfish ne se charge pas (${event.message||'erreur du moteur'}). Recharge la page et vérifie que le fichier du moteur est présent.`)};engine.postMessage('uci')}catch(e){statusEl.textContent='Moteur indisponible'}}
function search(fen,depth=12,elo=targetElo){return new Promise(resolve=>{if(!ready){resolve(null);return}searchResolve=resolve;engineLines=[];configureEngineElo(elo);engine.postMessage(`position fen ${fen}`);engine.postMessage(`go depth ${depth}`)})}
async function analyzeCurrent(){if(!ready||game.turn()!=='w'||game.isGameOver())return;busy=true;const result=await search(game.fen(),11);bestBefore=result?.best||null;busy=false}
function parseScore(lines){let cp=null;for(const line of lines){const match=line.match(/\bscore cp (-?\d+)/);if(match)cp=Number(match[1])}return cp}
function estimatePlayerElo(losses){if(losses.length<4)return null;const average=losses.reduce((sum,value)=>sum+value,0)/losses.length;let estimate=Math.round((2300-350*Math.log(1+average/35))/50)*50;const worst=Math.max(...losses);if(worst>=1200)estimate=Math.min(estimate,600);else if(worst>=800)estimate=Math.min(estimate,800);else if(worst>=500)estimate=Math.min(estimate,1000);return Math.max(400,Math.min(2800,estimate))}
async function makeBotMove(){if(game.turn()!=='b'||game.isGameOver()){busy=false;return}const result=await search(game.fen(),16);if(result?.best){let uci=result.best;if(targetElo<1320&&Math.random()<.82*(1320-targetElo)/920){const options=game.moves({verbose:true});const randomMove=options[Math.floor(Math.random()*options.length)];if(randomMove)uci=randomMove.from+randomMove.to+(randomMove.promotion||'')}const from=uci.slice(0,2),to=uci.slice(2,4),promo=uci[4];let move;try{move=game.move({from,to,promotion:promo||'q'})}catch{}if(move){history.push({from:move.from,to:move.to});renderBoard();if(game.isGameOver()){addCoach(`${resultLabel()} ! Je prépare ton bilan de partie.`,false);busy=false;void reviewGame();return}const remarks=move.san.includes('+')?'Échec ! Vérifie les cases de fuite de ton roi.':move.captured?`Je prends ton ${pieceName(move.captured)}. Regarde si une reprise est possible.`:'Je consolide ma position. Quel est mon prochain plan ?';addCoach(`<strong>${move.san}</strong> — ${remarks}`)} }else{addCoach('Le moteur réfléchit encore. Réessaie dans un instant.')}busy=false;analyzeCurrent()}
async function reviewGame(){
  if(reviewStarted)return;
  reviewStarted=true;
  if(!ready){addCoach('Le moteur n’est pas encore prêt pour analyser la partie.');return}
  const playerMoves=game.history({verbose:true}).filter(move=>move.color==='w');
  if(!playerMoves.length){addCoach('Partie très courte : il n’y a pas encore assez de coups pour établir un bilan.');return}
  const previousElo=targetElo, issues=[], openingPawnChoices=[], moveLosses=[];
  let analysisFailed=false;
  document.querySelector('#new-game').disabled=true;eloMode.disabled=true;eloNumber.disabled=true;eloRange.disabled=true;
  statusEl.textContent='Analyse du match…';
  addCoach('Je repasse tes coups avec Stockfish pour trouver quelques points concrets à travailler…',false);
  try{
    for(let i=0;i<playerMoves.length;i++){
      const move=playerMoves[i];
      const best=await search(move.before,10,3190);
      if(!best?.best)continue;
      const uci=best.best, playedUci=move.from+move.to+(move.promotion||'');
      if(move.piece==='p'&&i<5){const position=new Chess(move.before);const bestPiece=position.get(uci.slice(0,2));if(bestPiece&&(bestPiece.type==='n'||bestPiece.type==='b'))openingPawnChoices.push(move)}
      if(uci===playedUci){moveLosses.push(0);continue}
      const afterMove=await search(move.after,9,3190);
      const bestScore=parseScore(best.lines), playedScore=parseScore(afterMove?.lines);
      const loss=bestScore!==null&&playedScore!==null?Math.max(0,bestScore+playedScore):null;
      if(loss===null)continue;
      moveLosses.push(loss);
      if(loss<90)continue;
      const position=new Chess(move.before);let recommended;
      try{recommended=position.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||'q'})}catch{}
      if(recommended)issues.push({index:i+1,played:move.san,recommended:recommended.san,loss});
    }
  }catch{
    analysisFailed=true;
  }finally{
    engine.postMessage(`setoption name UCI_Elo value ${previousElo}`);
    statusEl.textContent='Moteur prêt · Stockfish 19';
    document.querySelector('#new-game').disabled=false;eloMode.disabled=false;eloNumber.disabled=false;eloRange.disabled=false;
  }
  if(analysisFailed){addCoach('Je n’ai pas pu terminer le bilan cette fois. Tu peux relancer une partie et réessayer après le prochain match.');return}
  const bigMistakes=issues.filter(issue=>issue.loss!==null&&issue.loss>=250).length;
  let html=`<strong>Bilan de ta partie</strong><br>`;
  if(!issues.length){
    html+='Aucune grosse perte de matériel ou d’avantage repérée dans les coups analysés. Continue à vérifier les menaces adverses avant chaque coup.';
  }else{
    html+=`J’ai repéré ${issues.length} position${issues.length>1?'s':''} à revoir${bigMistakes?`, dont ${bigMistakes} erreur${bigMistakes>1?'s':''} importante${bigMistakes>1?'s':''}`:''}. `;
    const examples=issues.slice(0,3);
    html+='<br>'+examples.map(issue=>`• <strong>Coup ${issue.index} (${issue.played})</strong> : le moteur proposait <span class="move-notation">${issue.recommended}</span> — environ ${(issue.loss/100).toFixed(1)} pion d’écart.`).join('<br>');
    html+='<br><br><strong>À travailler :</strong> compare au moins deux coups candidats et vérifie les pièces attaquées ou laissées sans défense avant de jouer.';
  }
  if(openingPawnChoices.length>=2)html+='<br><br><strong>Développement :</strong> dans l’ouverture, tes pions ont avancé alors que des cavaliers ou des fous pouvaient sortir. Développe ces pièces et contrôle le centre.';
  const estimatedElo=estimatePlayerElo(moveLosses);
  html+=estimatedElo?`<br><br><strong>Ton Elo estimé : environ ${estimatedElo}</strong> (fourchette indicative ${Math.max(400,estimatedElo-200)}–${Math.min(2800,estimatedElo+200)}). C’est une estimation très approximative basée sur cette partie, pas un classement officiel.`:'<br><br><strong>Estimation Elo :</strong> il me faut au moins quatre coups analysables pour donner une première estimation.';
  addCoach(html);
}
function pieceName(t){return ({p:'pion',n:'cavalier',b:'fou',r:'tour',q:'dame'})[t]||'pièce'}
document.querySelector('#new-game').addEventListener('click',()=>{game.reset();history=[];selected=null;legalTargets=[];busy=false;reviewStarted=false;playedCount=0;qualitySum=0;targetElo=eloMode.value==='fixed'?Number(eloNumber.value):1500;updateLevel();chat.replaceChildren();renderBoard();addCoach(eloMode.value==='fixed'?`Nouvelle partie ! Tu as les blancs. Je jouerai à ${targetElo} Elo.`:'Nouvelle partie ! Tu as les blancs. J’observe tes choix et j’ajuste mon niveau au fil du jeu.');analyzeCurrent()});
document.querySelector('#undo-btn').addEventListener('click',()=>{if(busy)return;if(game.history().length){game.undo();if(game.turn()==='b'&&game.history().length)game.undo();history=history.slice(0,Math.max(0,history.length-2));selected=null;legalTargets=[];renderBoard();addCoach('On reprend à partir de cette position. À toi de jouer.',false);analyzeCurrent()}});
document.querySelector('#flip-btn').addEventListener('click',()=>{flipped=!flipped;renderBoard()});
eloMode.addEventListener('change',()=>{fixedEloControls.hidden=eloMode.value!=='fixed';if(eloMode.value==='fixed')targetElo=Number(eloNumber.value);updateLevel()});
function chooseElo(raw){if(raw===''||!Number.isFinite(Number(raw)))return;const value=Math.round(Math.max(400,Math.min(3190,Number(raw)))/10)*10;targetElo=value;eloNumber.value=String(value);eloRange.value=String(value);updateLevel()}
eloRange.addEventListener('input',()=>chooseElo(eloRange.value));
eloNumber.addEventListener('input',()=>chooseElo(eloNumber.value));
eloNumber.addEventListener('change',()=>chooseElo(eloNumber.value||'1500'));
document.querySelector('#hint-btn').addEventListener('click',async()=>{if(!ready){addCoach('Le moteur termine son chargement. Je pourrai bientôt calculer un indice.');return}const r=await search(game.fen(),15);if(r?.best){const u=r.best;addCoach(`Indice : regarde le coup <span class="move-notation">${u.slice(0,2)} → ${u.slice(2,4)}</span>. Cherche ce qu’il menace avant de le jouer.`)}});
document.querySelector('#chat-form').addEventListener('submit',async e=>{e.preventDefault();const input=document.querySelector('#chat-input'),q=input.value.trim();if(!q)return;input.value='';addUser(q);const lower=q.toLowerCase();if(/niveau|elo|fort|difficile|adapt/.test(lower)){addCoach(eloMode.value==='fixed'?`Le niveau est réglé sur <strong>${targetElo} Elo</strong> et restera fixe pendant la partie.`:`Je joue actuellement autour de <strong>${targetElo} Elo</strong>. J’ajuste ce niveau selon la qualité de tes coups, jusqu’à 3190 Elo.`);return}if(/indice|conseil|jouer|coup|meilleur/.test(lower)){const r=await search(game.fen(),15);if(r?.best)addCoach(`Dans cette position, regarde <span class="move-notation">${r.best.slice(0,2)} → ${r.best.slice(2,4)}</span>. Essaie de repérer la menace derrière ce coup.`);else addCoach('Fin de partie. Lance une nouvelle partie pour continuer à t’entraîner.');return}if(/pourquoi|analyse|menace|position/.test(lower)){const r=await search(game.fen(),15);const cp=r?parseScore(r.lines):null;addCoach(`J’analyse la position avec Stockfish. ${cp!==null?`L’évaluation est de <strong>${(cp/100).toFixed(1)}</strong> du point de vue du camp au trait.`:'Regarde en priorité les pièces attaquées et les cases de ton roi.'} Demande-moi un <strong>indice</strong> si tu veux un coup concret.`);return}addCoach('Je peux analyser la position, donner un indice, ou te dire mon niveau Elo actuel. À toi de jouer !')});
if(demoReview){game.loadPgn('1. f3 e5 2. a3 Nc6 3. h3 Bc5 4. d3 d6 5. b3 a6 6. g4 Qh4# 0-1');const demoMoves=game.history({verbose:true});history=demoMoves.slice(-1).map(move=>({from:move.from,to:move.to}));}
renderBoard();updateLevel();addCoach(demoReview?'Partie de démonstration terminée. Je prépare ton bilan…':'Salut ! Tu as les blancs. J’analyse tes coups et je m’adapte pour te proposer un vrai défi.',false);initEngine();
