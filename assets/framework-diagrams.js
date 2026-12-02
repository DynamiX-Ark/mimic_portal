'use strict';
for (const figure of document.querySelectorAll('.framework-figure')) {
 const image = figure.querySelector('.framework-viewport img');
 const label = figure.querySelector('[data-zoom-label]');
 let zoom = 1;
 figure.querySelectorAll('button[data-diagram-action]').forEach(button => {
  button.addEventListener('click', () => {
   const action = button.dataset.diagramAction;
   if (action === 'fullscreen') { figure.requestFullscreen?.(); return; }
   zoom = action === 'reset' ? 1 : Math.max(.5, Math.min(2.5, zoom + (action === 'in' ? .25 : -.25)));
   image.style.width = `${zoom * 100}%`;
   label.textContent = `${Math.round(zoom * 100)}%`;
  });
 });
}
