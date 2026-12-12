const calm = matchMedia('(prefers-reduced-motion: reduce)');
function enter(element, offset) {
  element.animate(calm.matches ? [{opacity:.6},{opacity:1}] : [{opacity:.5, transform:'translateX('+offset+'px)'},{opacity:1,transform:'translateX(0)'}], {duration:calm.matches ? 150 : 220,easing:'ease-out'});
}
// Keep native clicks for taps and keyboard use. A horizontal drag owns its release.
function horizontalDrag(element, move, finish) {
  let start, suppressClick = false;
  element.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.button !== 0 || start) return;
    suppressClick = false;
    start = {id:event.pointerId,x:event.clientX,y:event.clientY,drag:false};
    event.target.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove',event => {
    if (event.pointerId !== start?.id) return;
    const dx = event.clientX-start.x, dy = event.clientY-start.y;
    if (!start.drag && Math.abs(dy)>6 && Math.abs(dy)>Math.abs(dx)) {
      start = null;
      return;
    }
    if (!start.drag && Math.abs(dx)<6) return;
    start.drag = true;
    move(event.clientX,dx);
  });
  function end(event) {
    if (event.pointerId !== start?.id) return;
    const gesture = start;
    start = null;
    if (!gesture.drag) return;
    suppressClick = true;
    finish(event.clientX,event.clientX-gesture.x,event.type !== 'pointerup');
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) element.addEventListener(type,end);
  element.addEventListener('click',event => {
    if (suppressClick && event.detail) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
    suppressClick = false;
  },true);
}
function mountCalendar(root, selected, label, onPick, initialMonth = selected) {
  const $ = selector => root.querySelector(selector);
  root.innerHTML = `<div class="month"><h3 id="month" aria-live="polite"></h3><div><button id="prev" aria-label="Previous month">‹</button> <button id="next" aria-label="Next month">›</button></div></div>
<div class="week" aria-hidden="true"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div><div class="days" role="group" aria-labelledby="month"></div>
<div class="selection"><span data-label></span><strong id="chosen" aria-live="polite"></strong></div>`;
  $('[data-label]').textContent = label;
  let month = new Date(initialMonth.getFullYear(),initialMonth.getMonth(),1);
  const format = (date,options) => date.toLocaleDateString('en-AU',options);
  function renderMonth() {
    $('#month').textContent = format(month,{month:'long',year:'numeric'});
    $('.days').replaceChildren();
    const count = new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
    for(let n=1;n<=count;n++){
      const date = new Date(month.getFullYear(),month.getMonth(),n);
      const day = document.createElement('button');
      day.textContent = n;
      day.setAttribute('aria-label',format(date,{dateStyle:'full'}));
      day.setAttribute('aria-pressed',String(selected !== null && +date === +selected));
      day.tabIndex = -1;
      if(n===1) day.style.gridColumnStart = (date.getDay()+6)%7+1;
      day.onclick = () => {
        $('.days [aria-pressed=true]')?.setAttribute('aria-pressed','false');
        day.setAttribute('aria-pressed','true');
        rove(day);
        selected = date;
        showDate();
        onPick(selected);
      };
      $('.days').append(day);
    }
    rove($('.days [aria-pressed=true]') || $('.days button'));
  }
  function rove(day) {
    for (const b of $('.days').children) b.tabIndex = b === day ? 0 : -1;
  }
  // Arrow keys move by a day or a week, across months; Page Up/Down change month.
  $('.days').addEventListener('keydown', e => {
    const step = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    const months = {PageUp:-1,PageDown:1}[e.key];
    if (step === undefined && months === undefined) return;
    const n = Number(document.activeElement?.textContent);
    if (!n) return;
    e.preventDefault();
    const target = months === undefined ? new Date(month.getFullYear(),month.getMonth(),n+step)
      : new Date(month.getFullYear(),month.getMonth()+months,Math.min(n,new Date(month.getFullYear(),month.getMonth()+months+1,0).getDate()));
    if (target.getMonth() !== month.getMonth() || target.getFullYear() !== month.getFullYear()) moveMonth(target.getFullYear()*12+target.getMonth() > month.getFullYear()*12+month.getMonth() ? 1 : -1);
    const next = $('.days').children[target.getDate()-1];
    if (next) { rove(next); next.focus(); }
  });
  function showDate(){
    const label = selected ? format(selected,{weekday:'short',day:'numeric',month:'short',year:'numeric'}) : 'Choose a day';
    $('#chosen').textContent = label;

  }
  function moveMonth(step){
    month = new Date(month.getFullYear(),month.getMonth()+step,1);
    renderMonth();
    enter($('.days'),step*10);
  }
  const days = $('.days');
  horizontalDrag(days,(x,dx) => {
    if (!calm.matches) days.style.transform = 'translateX('+Math.max(-18,Math.min(18,dx/4))+'px)';
  },(x,dx,cancelled) => {
    days.style.transform = '';
    if (!cancelled && Math.abs(dx)>=36) moveMonth(dx<0 ? 1 : -1);
  });
  $('#prev').onclick = () => moveMonth(-1);
  $('#next').onclick = () => moveMonth(1);
  renderMonth();
  showDate();
}

document.addEventListener('click',event => {
  const field = event.target.closest('[data-pick-date]');
  if (!field) return;
  const dialog = document.createElement('dialog');
  const theme = field.closest('.dark') ? 'dark' : 'light';
  dialog.className = 'calendar '+theme;
  dialog.setAttribute('aria-label',field.dataset.label);
  document.body.append(dialog);
  const [year,month,day] = (field.dataset.pickDate || field.parentElement.querySelector('[data-pick-date]').dataset.pickDate).split('-').map(Number);
  const initialMonth = new Date(year,month-1,day);
  mountCalendar(dialog,field.dataset.pickDate ? initialMonth : null,field.dataset.label,date => {
    field.dataset.pickDate = [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
    field.classList.remove('ph');
    field.textContent = date.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'});
    dialog.close();
  },initialMonth);
  const close = document.createElement('button');
  close.textContent = 'Cancel';
  close.onclick = () => dialog.close();
  dialog.append(close);
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  (dialog.querySelector('[aria-pressed=true]') || dialog.querySelector('.days button')).focus();
});
