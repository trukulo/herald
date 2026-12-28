/* Interruptor de la mesa cenital (se recuerda en este navegador) */
(function(){
  const KEY='herald_mesa_top';
  let on=false; try{on=localStorage.getItem(KEY)==='1'}catch(e){}
  const btn=document.createElement('button');
  btn.type='button';btn.className='btn sec sm';btn.id='jMesaTop';
  function paint(){
    document.body.classList.toggle('mesa-top',on);
    btn.textContent=on?'Mesa cenital: SÍ':'Mesa cenital: NO';
    btn.setAttribute('aria-pressed',on);
  }
  btn.onclick=()=>{on=!on;try{localStorage.setItem(KEY,on?'1':'0')}catch(e){}paint()};
  const tools=document.querySelector('.jtools'); if(tools)tools.appendChild(btn);
  paint();
})();
