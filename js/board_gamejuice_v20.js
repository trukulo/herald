/* Herald v20 · feedback visual discreto. No mueve cartas ni ejecuta acciones de juego. */
(()=>{'use strict';
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reduce)return;
 let last=0;
 document.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   const card=e.target.closest&&e.target.closest('#jTable .bcard,#jTable .hcard');
   if(card){card.classList.remove('fx-juice-hit');void card.offsetWidth;card.classList.add('fx-juice-hit');setTimeout(()=>card.classList.remove('fx-juice-hit'),380);}
   const zone=e.target.closest&&e.target.closest('#jTable .jzone');
   if(zone){const now=performance.now();if(now-last<90)return;last=now;
     const r=document.createElement('i');r.className='fx-juice-ripple';r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';document.body.appendChild(r);r.addEventListener('animationend',()=>r.remove(),{once:true});
   }
 },{passive:true});
})();
