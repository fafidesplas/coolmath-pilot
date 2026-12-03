import"./modulepreload-polyfill-P2Xu9kJm.js";/* empty css            */var e=[{title:`1 VS 1 · SIDE VIEW`,modes:[{href:`../cards/`,name:`Cards`,tag:`CARDS`,text:`Both hands face up. Play a move card against his stance card: power against stop, no dice. Make him spend his best answer before you shoot.`},{href:`../1v1/?mode=timing`,name:`Timing`,tag:`SKILL`,text:`Pick a move, then pull it off with a well-timed press. The matchup sets how wide the window is. On defense you time the answer.`},{href:`../1v1/?mode=dice`,name:`Dice`,tag:`ODDS`,text:`Same duel as Timing, but every move is rolled with its odds, shown as percentages.`}]},{title:`TEAM GAMES`,modes:[{href:`../5v5/`,name:`Playbook 5v5`,tag:`NEW`,text:`Coach a five: call a play seeing their scheme, watch it run, and pick the read at its key moment. On defense, set the scheme and choose how to react.`},{href:`../pixel/`,name:`Pixel 3x3`,tag:`LEAGUE`,text:`The pixel edition: top-down court, techniques, combos, specials and a league.`},{href:`../classic/`,name:`3D 3x3`,tag:`ORIGINAL`,text:`The first version, in 3D: turn-based possessions with exact odds.`}]},{title:`TOOLS`,modes:[{href:`../anims/`,name:`Animation viewer`,tag:`ART`,text:`Every animation of the sprite pack, listed. Pick one to watch a player do it, frame by frame if you like.`}]}];document.getElementById(`app`).innerHTML=`
  <main class="menu">
    <h1>TURN BALL</h1>
    <p class="sub">Pick a mode to try</p>
    ${e.map(e=>`
      <section>
        <h2>${e.title}</h2>
        <div class="grid">
          ${e.modes.map(e=>`<a class="mode" href="${e.href}"><span class="tag">${e.tag}</span><b>${e.name}</b><span class="txt">${e.text}</span></a>`).join(``)}
        </div>
      </section>`).join(``)}
  </main>`;